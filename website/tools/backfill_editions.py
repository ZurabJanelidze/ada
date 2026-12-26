#!/usr/bin/env python3
"""Verify existing public editions and prepare D1 UPDATEs without database access.

Run with the Python interpreter that provides PySide6:
    python3 -B tools/backfill_editions.py --url https://ada-library.pages.dev --output updates.sql
Only the public catalogue and public edition records are read. The SQL contains
proof reports and compressed public contexts, never drafts or credentials.
For a deployment snapshot, --python-output writes replay bodies separately
for the ZIP builder. Add --python-only to preserve a current report and context.
This command only checks v53 editions, including those published before kernel selection.
"""
import argparse
import base64
import binascii
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from check_editions import check, valid_counts, version

CHUNK_SIZE = 80_000
MAX_PARTS = 128


class NoRedirect(HTTPRedirectHandler):
    # The caller chose the source of truth. Do not switch origins mid-run.
    def redirect_request(self, *args):
        return None


def public_api(url):
    origin = urlsplit(url)
    if (not origin.hostname or origin.username is not None or origin.password is not None
            or origin.path not in ('', '/') or origin.query or origin.fragment
            or not (origin.scheme == 'https' or (origin.scheme == 'http'
                    and origin.hostname in ('localhost', '127.0.0.1', '::1')))):
        raise ValueError('Use the HTTPS origin of the public Mathematical Theory Lab [ADA] website.')
    endpoint = url.rstrip('/') + '/api/publications'
    client = build_opener(NoRedirect())

    def read(suffix):
        request = Request(endpoint + suffix, headers={'Accept': 'application/json'})
        try:
            with client.open(request, timeout=40) as response:
                data = json.loads(response.read().decode('utf-8'))
        except HTTPError as exc:
            raise RuntimeError(f'Publications API returned HTTP {exc.code}.') from exc
        except (OSError, ValueError) as exc:
            raise RuntimeError('Could not read the public publications API.') from exc
        if not isinstance(data, dict):
            raise ValueError('Unexpected publications API response.')
        return data
    return read


def valid_id(value):
    return isinstance(value, str) and bool(re.fullmatch(r'[a-z0-9_-]{1,64}', value))


def quote(text):
    return "'" + text.replace("'", "''") + "'"


def valid_hash(value):
    return isinstance(value, str) and re.fullmatch(r'[0-9a-f]{64}', value) is not None


def legacy_kernel(record):
    return not isinstance(record, dict) or record.get('kernel', '53') == '53'


def legacy_edition(entry):
    # The catalogue reports null for both fields on editions published
    # before proof reports were stored. They still need their first check.
    if entry.get('kernel') is None and 'proofStats' in entry and entry['proofStats'] is None:
        return True
    return legacy_kernel(entry) and legacy_kernel(entry.get('proofStats'))


def context_payload(context):
    """Keep only the import plan identity and bounded, compressed data."""
    if not isinstance(context, dict) or not valid_hash(context.get('planHash')):
        return None
    data = context.get('gzip')
    if not isinstance(data, str) or not 0 < len(data) <= CHUNK_SIZE * MAX_PARTS:
        return None
    try:
        if not base64.b64decode(data, validate=True).startswith(b'\x1f\x8b\x08'):
            return None
    except (ValueError, binascii.Error):
        return None
    return {'planHash': context['planHash'], 'gzip': data}


def verified_prefix(contexts, ancestors):
    for n in range(len(ancestors), 0, -1):
        parent = contexts.get(tuple(ancestors[:n]))
        if parent:
            return [dict(parent, length=n)]
    return []


def context_sql(where, record, context):
    # Publish the matching report last. A truncated load cannot pass the
    # API's part count, payload hash, plan and current checker checks.
    yield f'DELETE FROM publication_contexts WHERE publication_id IN (SELECT id FROM publications WHERE {where});\n'
    if context:
        data = context['gzip']
        parts = (len(data) + CHUNK_SIZE - 1) // CHUNK_SIZE
        for part in range(parts):
            chunk = data[part * CHUNK_SIZE:(part + 1) * CHUNK_SIZE]
            yield ('INSERT INTO publication_contexts '
                   '(publication_id,checker_version,source_hash,ancestors,plan_hash,payload_hash,part,parts,gzip) '
                   f"SELECT id,{quote(record['version'])},{quote(record['sourceHash'])},ancestors,"
                   f"{quote(record['planHash'])},{quote(record['contextHash'])},{part},{parts},{quote(chunk)} "
                   f'FROM publications WHERE {where};\n')
    encoded = json.dumps(record, separators=(',', ':'))
    if len(encoded) > 95000:
        raise ValueError('Proof results exceed the storage limit.')
    # The proof report can change independently of the public edition's
    # retained import digests and per-proof attribution. Preserve only the
    # Worker's own metadata, never state supplied by the catalogue reader.
    yield (f"UPDATE publications SET proof_stats=json_patch({quote(encoded)},"
           "CASE WHEN json_type(proof_stats,'$.editionState')='object' "
           "THEN json_object('editionState',json_extract(proof_stats,'$.editionState')) "
           f"ELSE '{{}}' END) WHERE {where};\n")


def updates(read, *, certified=None, force=False, emit_python=None, python_only=False):
    """Match the checked edition by ID, publication time, lineage and source."""
    build = version()
    entries = read('?history=1').get('publications')
    if not isinstance(entries, list):
        raise ValueError('Missing public edition list.')
    if emit_python is not None and len(entries) != 1:
        raise ValueError('Python output requires exactly one publication snapshot.')
    # Reuse only results produced by this invocation or a separately
    # authenticated D1 read. Never load contexts from public API input.
    seen, checked, contexts = set(), {}, {}
    if certified:
        prior = context_payload(certified)
        if (prior and legacy_kernel(certified) and certified.get('version') == build
                and certified.get('provenance') == 'library'
                and valid_id(certified.get('id')) and isinstance(certified.get('ancestors'), list)
                and all(map(valid_id, certified['ancestors']))):
            contexts[(*certified['ancestors'], certified['id'])] = prior
    entries = sorted(entries, key=lambda row: len(row['ancestors']) if isinstance(row, dict)
                     and isinstance(row.get('ancestors'), list) else 0)
    for position, entry in enumerate(entries, 1):
        if not isinstance(entry, dict):
            raise ValueError('Invalid public catalogue record.')
        if entry.get('builtin') is True:
            continue
        if not legacy_edition(entry):
            if force or emit_python is not None:
                raise ValueError('This backfill only supports kernel 53.')
            continue
        key, published = entry.get('id'), entry.get('publishedAt')
        if not valid_id(key) or key in seen:
            raise ValueError('Missing, invalid or duplicate public edition ID.')
        seen.add(key)
        if not isinstance(published, str) or not re.fullmatch(
                r'\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z', published):
            raise ValueError(f'Invalid publication time for {key}.')
        stats = entry.get('proofStats')
        if (not force and valid_counts(stats) and stats.get('version') == build and
                stats.get('provenance') == 'library' and (stats.get('complete') is False or
                (stats.get('complete') is True and valid_hash(stats.get('contextHash')) and
                 valid_hash(stats.get('planHash'))))):
            continue
        if len(entries) > 1:
            print(f'Checking public edition {position} of {len(entries)}…', file=sys.stderr, flush=True)
        item = read('/' + key).get('publication')
        if (not isinstance(item, dict) or item.get('id') != key or item.get('publishedAt') != published
                or item.get('builtin') or not isinstance(item.get('raw'), str)):
            raise ValueError(f'Public snapshot did not match the catalogue for {key}.')
        if not legacy_edition(item):
            raise ValueError(f'Unexpected kernel for {key}. This backfill only supports kernel 53.')
        # The public download reflects editorial corrections. Reports must
        # always hash the original, checked snapshot held in D1.
        if item.get('coverRevision'):
            raise ValueError(f'Edited cover on {key}. Use original D1 snapshots for an offline check.')
        raw, ancestors = item['raw'], item.get('ancestors')
        if (not raw.strip() or not isinstance(ancestors, list) or not all(map(valid_id, ancestors))
                or len(ancestors) > 30 or key in ancestors or len(set(ancestors)) != len(ancestors)
                or ('ancestors' in entry and entry['ancestors'] != ancestors)):
            raise ValueError(f'Invalid public manuscript or inherited edition list for {key}.')
        digest = hashlib.sha256(raw.encode('utf-8')).hexdigest()
        identity = (digest, tuple(ancestors))
        if identity not in checked:
            try:
                checked[identity] = check(raw, ancestors, produce_context=not python_only,
                                          contexts=verified_prefix(contexts, ancestors),
                                          produce_python=emit_python is not None)
            except RuntimeError as exc:
                raise RuntimeError(f'Could not verify public edition {key}. {exc}') from exc
        result = checked[identity].copy()
        snapshot = result.pop('context', None)
        replay = result.pop('python', None)
        if not all(map(legacy_kernel, (result, replay, snapshot))):
            raise ValueError('Unexpected kernel in version 53 checker output.')
        complete = result.get('complete') is True and result['confirmed'] == result['theorems']
        result['complete'] = complete
        print(f"{key}: {result['confirmed']}/{result['theorems']} confirmed", file=sys.stderr, flush=True)
        if emit_python is not None:
            if not complete or not replay:
                print(f'Warning: no complete Python replay for {key}.', file=sys.stderr, flush=True)
            emit_python(replay if complete else None)
        if python_only:
            continue
        context = context_payload(snapshot) if complete else None
        record = dict(version=build, sourceHash=digest, **result, provenance='library')
        # The catalogue can display v53 even when the original report
        # was untagged. Preserve the stored tag, including its absence.
        if isinstance(stats, dict) and 'kernel' in stats:
            record['kernel'] = '53'
        if context:
            contexts[(*ancestors, key)] = context
            record['planHash'] = context['planHash']
            record['contextHash'] = hashlib.sha256(context['gzip'].encode('ascii')).hexdigest()
            if emit_python is not None and replay:
                # This context also carries the canonical Python bodies for future imports.
                record['pythonImports'] = 1
        elif complete:
            print(f'Warning: no reusable context for {key}. Inheritance will check its source.',
                  file=sys.stderr, flush=True)
        lineage = json.dumps(ancestors, separators=(',', ':'))
        # An in-place update preserves both ID and publication date.
        where = (f'id={quote(key)} AND published_at={quote(published)} '
                 f'AND json(ancestors)={quote(lineage)} '
                 "AND (json_type(proof_stats,'$.kernel') IS NULL OR json_extract(proof_stats,'$.kernel')='53') "
                 f"AND COALESCE(json_extract(proof_stats,'$.sourceHash'),{quote(digest)})={quote(digest)}")
        yield from context_sql(where, record, context)
    if version() != build:
        raise RuntimeError('Checker assets changed during verification. Run again.')


def write_updates(read, output, *, python_output=None, python_only=False, **options):
    # Emit complete files only after the immutable snapshot has been checked.
    if python_only and python_output is None:
        raise ValueError('--python-only requires --python-output.')
    if python_output is not None and python_output.resolve() == output.resolve():
        raise ValueError('The SQL and Python output paths must differ.')
    replays = []
    temps = {}
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=output.parent,
                                         delete=False) as stream:
            temps[output] = Path(stream.name)
            stream.writelines(updates(read, emit_python=replays.append if python_output else None,
                                      python_only=python_only, **options))
        if python_output is not None:
            if len(replays) != 1:
                raise ValueError('Expected one publication snapshot for Python output.')
            with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=python_output.parent,
                                             delete=False) as stream:
                temps[python_output] = Path(stream.name)
                json.dump(replays[0], stream, ensure_ascii=False, separators=(',', ':'))
        for path, temp in temps.items():
            os.replace(temp, path)
    finally:
        for temp in temps.values():
            temp.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--url', help='Public Lab origin')
    source.add_argument('--snapshot', type=Path, help='A public catalogue entry and its frozen publication')
    parser.add_argument('--certified', type=Path, help='Trusted parent context from the deployment D1 connection')
    parser.add_argument('--output', type=Path, required=True, help='Destination SQL file')
    parser.add_argument('--python-output', type=Path, help='Separate JSON replay for the deployment ZIP builder')
    parser.add_argument('--python-only', action='store_true', help='Preserve existing proof reports and contexts')
    args = parser.parse_args()
    if (args.python_output or args.python_only) and not args.snapshot:
        parser.error('Python generation requires a deployment --snapshot.')
    if args.python_only and not args.python_output:
        parser.error('--python-only requires --python-output.')
    try:
        if args.snapshot:
            packet = json.loads(args.snapshot.read_text(encoding='utf-8'))
            if not isinstance(packet, dict):
                raise ValueError('Invalid public edition file.')
            def read_snapshot(suffix):
                if suffix == '?history=1':
                    return {'publications': [packet.get('entry')]}
                return {'publication': packet.get('publication')}
            certified = json.loads(args.certified.read_text(encoding='utf-8')) if args.certified else None
            write_updates(read_snapshot, args.output, certified=certified, force=True,
                          python_output=args.python_output, python_only=args.python_only)
        else:
            if args.certified:
                raise ValueError('--certified requires a trusted deployment snapshot.')
            write_updates(public_api(args.url), args.output)
    except (ValueError, RuntimeError, OSError) as exc:
        sys.exit(f'Publication backfill failed. {exc}')
