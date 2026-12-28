"""Build checked, offline inputs for benchmark_iris.py from exported ADA manuscripts.

    python3 -B tests/benchmark_iris_plans.py --out /tmp/corpus \
        Ordinals_v12_Saturated.ada Cardinals_v15_Saturated_ADA.ada

Run against a built editor. No network, saved search recipes or publication
badges are used. The snapshot covers only the imports. The benchmark checks
the local document prefix preceding each goal. Use .labels.json for visible
numbering and .stamps.json for canonical addresses, both keyed by plan number.
"""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys

from search_separation import ROOT, runtime


# Obtain the exact plan at the point where the worker has resolved all
# citations and expanded attached proofs. Only instrument the locally built
# parser in memory. The manuscript is passed separately, strictly as data.
READ_PLAN = r"""
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {strict as assert} from 'node:assert';
const code = readFileSync('worker/declarations.mjs', 'utf8');
const marker = 'const layout=localLayout(rows,checkingPlan({meta:rows}));';
assert.equal(code.split(marker).length, 2, 'Worker layout changed');
// The worker streams each import into its context. Capture the same
// payloads in the offline benchmark without parsing the library twice.
const stream='yield JSON.stringify(readImport(item));';
assert.equal(code.split(stream).length, 2, 'Worker import stream changed');
const instrumented = code.replace('function* contextJSON(', 'const importPayload=[]; function* contextJSON(')
 .replace(stream, 'const data=readImport(item); importPayload.push(data); yield JSON.stringify(data);')
 .replace(marker, marker + `
  const stamps = Object.fromEntries(layout.units
    .map(u => [layout.plan.numbers[u.head], rows[u.claim].stamp])
    .filter(([, stamp]) => stamp));
  const {lines, numbers} = layout.plan;
  return {plan: {lines, numbers, imports: importPayload}, stamps};
`);
const worker = await import('data:text/javascript;base64,' + Buffer.from(instrumented).toString('base64'));
const lines = readFileSync(process.argv[1], 'utf8').replace(/\r\n?/g, '\n').split('\n');
const header = {};
while (lines.length) {
  const match = lines[0].match(/^\/\/ @(imports|displays|cover|proofs)(?: v1)? (.*)$/);
  if (!match) break;
  lines.shift();
  const [, key, text] = match;
  if (key === 'proofs' || key === 'cover') continue;
  const value = JSON.parse(text);
  header[key] = value.gzip ? JSON.parse(gunzipSync(Buffer.from(value.gzip, 'base64'))) : value;
}
const args = [lines.join('\n'), header.imports || [], header.displays || {}];
const {plan, stamps} = worker.publicationProofKeys(...args);
const names = new Map(worker.publicationStatements(...args, []).map(x => [x.stamp, x.visible]));
const labels = Object.fromEntries(Object.entries(stamps).map(([number, stamp]) => [number, names.get(stamp)]));
process.stdout.write(JSON.stringify({plan, labels, stamps}));
"""


def extract(path):
    data = subprocess.check_output(
        ['node', '--input-type=module', '-e', READ_PLAN, str(path.resolve())], cwd=ROOT)
    info = json.loads(data)
    plan = info['plan']
    if len(plan['lines']) != len(plan['numbers']):
        raise ValueError(f'{path} has inconsistent line numbers')
    if any(item.get('python') or item.get('useBoolean') for item in plan['imports']):
        raise ValueError('Only ordinary ADA manuscripts are supported')
    return info


def checked_context(editor, items, previous):
    # Only share prefixes verified by this process, with identical sources.
    shared = [p for p in previous if p['items'] and p['items'] == items[:len(p['items'])]]
    prior = max(shared, key=lambda p: len(p['items']), default=None)
    if prior and prior['items'] == items:
        return prior
    data = editor._prepare_document(False, items, 0, None, snapshot=prior and prior['ctx'])
    if data.get('importError'):
        raise ValueError(data['importError'])
    ctx = editor._dump_import_context(data['options'], data['entries'], items)
    return dict(items=items, ctx=ctx)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('manuscripts', type=Path, nargs='+')
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--editor', type=Path, default=ROOT / 'public/editor/index.html')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    previous = []
    with runtime(args.editor.read_text(encoding='utf8')) as editor:
        for path in args.manuscripts:
            info = extract(path)
            stem = re.sub(r'_v\d+(?:_.*)?$', '', path.stem) or path.stem
            files = {kind: args.out / (stem + suffix) for kind, suffix in (
                ('plan', '.json'), ('context', '.context.json'),
                ('labels', '.labels.json'), ('stamps', '.stamps.json'))}
            for dest in files.values():
                if dest.exists():
                    raise FileExistsError(dest)
            plan = info['plan']
            print(f"Checking {len(plan['imports'])} imports for {path.name}", file=sys.__stdout__, flush=True)
            info['context'] = checked_context(editor, plan['imports'], previous)
            previous.append(info['context'])
            for key, dest in files.items():
                with dest.open('x', encoding='utf8') as out:
                    json.dump(info[key], out, ensure_ascii=False, separators=(',', ':'))
            print(f"{len(plan['lines'])} commands in {files['plan']}", file=sys.__stdout__, flush=True)


if __name__ == '__main__':
    main()
