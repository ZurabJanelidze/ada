"""Compare automatic engines on each ordinary claim of a checked manuscript.

Run in ADA_Website with trusted local checking plans and matching context snapshots.
The helper tests/benchmark_iris_plans.py can also map the internal addresses to
public theorem numbers in an optional PLAN.labels.json sidecar.

    PYTHONHASHSEED=0 python3 -B tests/benchmark_iris.py \
        --plan Ordinals.json Ordinals.context.json \
        --plan Cardinals.json Cardinals.context.json \
        --seconds 1 --cache /tmp/iris-cache --out /tmp/iris.jsonl

Use --compressed-only for an isolated Iris v2 run. This disables all other
engines and fails the benchmark if a legacy matcher or tree parser is called.
Use --prepare first to build a shared prefix cache. Then run --shard 0/4
through --shard 3/4 with different output paths to divide the paired trials.
A trial sees the goal and earlier established conclusions. The engine receives
no source proof, strategy advice, author metadata or later statements. Its
recipe must replay again on a fresh argument without proof search.

Each JSON line records the shared budget, outcome and elapsed_ms (the editor's
search call including validation). On success ms is proposal time as measured
by the editor. check_ms is the separate replay and discharge time. Deadlines
are cooperative, exactly as in the editor. No parallel search lanes or Milo.
"""
import argparse
import ast
import gzip
import hashlib
import importlib
import json
import math
import os
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from time import monotonic

from search_separation import ROOT, runtime, source


ENGINES = ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris')


def log(*args):
    print(*args, file=sys.__stdout__, flush=True)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checker_key(html):
    # The proof-free editor dispatch can change between candidate engines.
    # Match all of the kernel and the rest of the language implementation.
    tree = ast.parse(source(html, 'language-source'))
    search = {'_search_goal_body', '_search_policy', '_uniform_target', '_proposal_scope'}
    tree.body = [node for node in tree.body
                 if not (isinstance(node, ast.FunctionDef) and node.name in search)]
    return digest((source(html, 'ada-source') + ast.dump(tree)).encode())


def checked_scopes(editor, plan, snapshot, title):
    lines, numbers = plan['lines'], list(map(str, plan['numbers']))
    if len(lines) != len(numbers) or snapshot['items'] != plan['imports']:
        raise ValueError(f'{title}: mismatched line numbers or imports')
    editor.ada._Exp, editor.ada._notebook, editor.ada._expNo = {}, [], 0
    data = editor._prepare_document(False, plan['imports'], 0, None, snapshot=snapshot['ctx'])
    if data.get('importError') or data['reused'] != len(plan['imports']):
        raise ValueError(f'{title}: not all imports restored from trusted snapshot')
    run = editor._Run(data['options'])
    targets = [i for i, (n, line) in enumerate(zip(numbers, lines))
               if n.isdigit() and re.match(r'^\s*Theorem\s+', line, re.I)]
    if not targets:
        raise ValueError(f'{title}: no theorem claims')
    goals = []
    # Resume the strict editor pass only up to (and including) each new
    # heading. Its pending statement cannot be used as evidence for itself.
    # The original proof is checked with search off before the next heading.
    previous = 0
    for i in targets + [len(lines)]:
        rows, _, frame = editor._run_lines(
            lines[:i+1], numbers[:i+1], resume=run, seconds=0, report=None,
            expand=False, **data['options'])
        for j in range(previous, i):
            r = rows[j]
            if (r['status'] in ('error', 'miss', 'open') or r.get('pending')
                    or r.get('provisional') or r.get('dependencies') or r.get('borrowed')):
                raise ValueError(f"{title} @{numbers[j]}: unchecked context: {r['message']}")
        if i == len(lines):
            break
        previous = i
        n, row = numbers[i], rows[i]
        if (not frame or frame.parent or frame.bad or set(frame.pending) != {n}
                or row['kind'] != 'theorem' or not row.get('pending') or not row.get('targetValue')):
            raise ValueError(f'{title} @{n}: expected one pending claim in a verified theory')
        # JSON freezes copies. No mutable proof records, expression registry
        # or hidden subproofs are ever transferred to the search process.
        scope = editor._dump_import_scope(frame.arg)
        goals.append(dict(number=n, goal=row['targetValue'], scope=scope, index=i))
        if len(goals) % 50 == 0:
            log(title, 'checked prefixes', len(goals), '/', len(targets))
    return goals


def corpus(editor, checker, paths, directory):
    plan_path, snapshot_path = paths
    p, s = plan_path.read_bytes(), snapshot_path.read_bytes()
    key = digest(('iris-1' + checker + digest(p) + digest(s)).encode())
    plan, snapshot = json.loads(p), json.loads(s)
    title = plan['lines'][0].partition(':')[2].strip() or plan_path.stem
    path = directory / (key + '.json.gz') if directory else None
    if path and path.exists():
        with gzip.open(path, 'rt', encoding='utf-8') as stream:
            content = json.load(stream)
        if content['key'] != key:
            raise ValueError(f'Incompatible cache at {path}')
        goals = content['goals']
    else:
        log(title, 'preparing checked scopes', key[:12])
        goals = checked_scopes(editor, plan, snapshot, title)
        if path:
            directory.mkdir(exist_ok=True, parents=True)
            with NamedTemporaryFile(dir=directory, delete=False) as stream:
                with gzip.open(stream, 'wt', compresslevel=1, encoding='utf-8') as archive:
                    json.dump(dict(key=key, goals=goals), archive, ensure_ascii=False)
            os.replace(stream.name, path)
    log(title, len(goals), 'goals', key[:12])
    return title, key, goals, snapshot['ctx']['scopes']


def restore(editor, imports, goal):
    """Open precisely the lexical scopes saved at this heading."""
    # The editor normally assigns a separate registry to every document.
    # Isolate these trials from any source verification in this process.
    editor.ada._Exp, editor.ada._notebook, editor.ada._expNo = {}, [], 0
    editor.ada.notebook(printing=False, mode='console')
    parent = None
    for scope in [*imports, goal['scope']]:
        parent = editor._restore_import_scope(scope, parent)
    return parent


def replay(editor, parent, claim, goal, outputs, recipe):
    # Mirror the editor's closure and discharge in the original context,
    # but run no proof finder or text renderer during the independent check.
    proof = parent._branch()
    child = editor.ada.argument(proof, theme='fitch', dialect='original')
    if not recipe or not editor._reuse_proof(child, goal, recipe):
        raise ValueError('Operation replay failed')
    child.end()
    value = proof.conclude(child)
    if outputs:
        value = proof._apply(editor.ada.components(goal)[0], full_only=True, outputs=outputs)
    elif value != claim:
        value = proof.restate(claim)
    if value != claim:
        raise ValueError('Replay established a different claim')


def trial(editor, parent, heading, engine, seconds):
    ada = editor.ada
    row = {}
    report = editor._DocumentBudget(None)
    report.memory = editor.DocumentCache()
    report.memory.uniform_search = True
    report.memory.search_engine = engine
    claim = ada.exp(heading['goal'])
    outputs = ada.contextTokens(claim)
    goal = ada.exp('[:' + claim + ']') if outputs else claim
    child = ada.argument(parent._branch(), theme='fitch', dialect='original')
    started = monotonic()
    score = {}
    try:
        found = editor._search_goal(child, goal, (), row, seconds, heading['number'],
                                    report, False, None, True)
    except editor._TimedOut as exc:
        found = None
        score['message'] = str(exc)
    except Exception as exc:
        return dict(outcome='error', elapsed_ms=round(1000*(monotonic()-started), 3),
                    message=f'{type(exc).__name__}: {exc}')
    score['elapsed_ms'] = round(1000*(monotonic()-started), 3)
    if not found:
        return dict(score, outcome='miss')
    info = row.get('economy', {})
    if (row.get('reusedProof') or info.get('engine') != engine
            or found != goal or 'searchMillis' not in info):
        raise RuntimeError(f'Unexpected search dispatch or result from {engine}')
    if 'representation' in info:
        score['representation'] = info['representation']
    recipe = row.get('checkedSteps')
    score.update(ms=info['searchMillis'], strategy=info.get('strategy'),
                 version=info.get('engineVersion'), deductions=info.get('selected_count'))
    start = monotonic()
    try:
        replay(editor, parent, claim, goal, outputs, recipe)
    except Exception as exc:
        return dict(score, outcome='invalid', message=f'{type(exc).__name__}: {exc}')
    return dict(score, outcome='checked', check_ms=round(1000*(monotonic()-start), 3))


def isolate_iris(editor):
    """Only for a fresh runtime() context, which restores sys.modules."""
    for name in ('jake', 'anna', 'cole', 'lisa', 'milo'):
        sys.modules['ada_' + name] = None
    shared = importlib.import_module('ada_search')

    def forbidden(*args, **kwargs):
        raise AssertionError('Iris attempted an uncompressed search path')

    editor._guided_compute = forbidden
    for name in ('propose', '_search_anonymous', '_tree_read', '_plain_scope',
                 '_net_parse', '_r_read', '_h_read', '_definition_proposals',
                 '_LocalPlans', '_WithTheorems', '_EquationTransfer'):
        getattr(shared, name)
        setattr(shared, name, forbidden)


def benchmark(args, stream):
    html = args.editor.read_text(encoding='utf-8')
    checker = checker_key(html)
    build = digest(html.encode())
    shard, shards = args.shard
    failed = False
    with runtime(html) as editor:
        if not args.prepare:
            if args.compressed_only:
                isolate_iris(editor)
            for name in args.engines:
                importlib.import_module('ada_search' if name == 'leo' else 'ada_' + name)
        for paths in args.plan:
            title, key, goals, imports = corpus(editor, checker, paths, args.cache)
            if args.prepare:
                continue
            labels = paths[0].with_suffix('.labels.json')
            display = json.loads(labels.read_bytes()) if labels.exists() else {}
            indexes = list(range(len(goals)))
            if args.numbers:
                indexes = [i for i in indexes if goals[i]['number'] in args.numbers]
                if not indexes:
                    raise ValueError(f'No matching internal theorem numbers in {title}')
            if args.sample and args.sample < len(indexes):
                indexes = [indexes[(2*i+1)*len(indexes)//(2*args.sample)]
                           for i in range(args.sample)]
            for pos, i in enumerate(indexes):
                if pos % shards != shard:
                    continue
                heading = goals[i]
                number = heading['number']
                # All trials for one heading branch from exactly this parent.
                # Neither search nor replay commits changes to that parent.
                parent = restore(editor, imports, heading)
                for repeat in range(args.repeats):
                    # Rotate the first engine across trials to spread warm caches.
                    offset = (pos // shards + shard + repeat) % len(args.engines)
                    for engine in args.engines[offset:] + args.engines[:offset]:
                        result = trial(editor, parent, heading, engine, args.seconds)
                        if args.compressed_only and result['outcome'] == 'checked':
                            if (result.get('version') != 2 or
                                    result.get('representation') != 'compressed'):
                                raise RuntimeError('Expected an Iris v2 compressed search certificate')
                        item = dict(title=title, number=number, label=display.get(number),
                                    index=i, repeat=repeat, engine=engine, seconds=args.seconds,
                                    kernel=getattr(editor.ada, '__version__', '53'),
                                    build=build, context=key, seed=os.getenv('PYTHONHASHSEED'),
                                    **result)
                        print(json.dumps(item, ensure_ascii=False), file=stream, flush=True)
                        if item['outcome'] in ('invalid', 'error'):
                            failed = True
                            log(title, number, engine, item['outcome'], item['message'])
    return int(failed)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--editor', type=Path, default=ROOT / 'public/editor/index.html')
    parser.add_argument('--plan', nargs=2, action='append', type=Path, required=True,
                        metavar=('PLAN', 'CONTEXT'))
    parser.add_argument('--cache', type=Path, help='Trusted local directory of verified scopes')
    parser.add_argument('--prepare', action='store_true', help='Build checked scope cache and exit')
    parser.add_argument('--out', type=Path, help='New JSON Lines results file')
    parser.add_argument('--seconds', type=float, default=1.0)
    parser.add_argument('--repeats', type=int, default=1)
    parser.add_argument('--sample', type=int, help='Use evenly spaced goals, per theory')
    parser.add_argument('--numbers', nargs='+', help='Restrict to internal plan numbers')
    parser.add_argument('--compressed-only', action='store_true',
                        help='Run only Iris v2 and forbid legacy matchers and tree parsers')
    parser.add_argument('--engines', nargs='+', choices=ENGINES)
    parser.add_argument('--shard', default='0/1', help='Zero-based worker index/count (e.g. 0/6)')
    args = parser.parse_args()
    if args.compressed_only and args.engines and args.engines != ['iris']:
        parser.error('--compressed-only requires Iris alone')
    if args.engines is None:
        args.engines = ('iris',) if args.compressed_only else ENGINES
    if not re.fullmatch(r'\d+/\d+', args.shard):
        parser.error('Invalid shard index/count')
    args.shard = tuple(map(int, args.shard.split('/')))
    if args.shard[0] >= args.shard[1]:
        parser.error('Use a zero-based shard index below the shard count')
    if not math.isfinite(args.seconds) or args.seconds <= 0 or args.repeats < 1:
        parser.error('Use a positive finite search time and at least one repeat')
    if args.sample is not None and args.sample < 1 or len(args.engines) != len(set(args.engines)):
        parser.error('Use a positive sample size and distinct engines')
    if args.prepare:
        if not args.cache:
            parser.error('--prepare requires --cache')
        return benchmark(args, None)
    if not args.out:
        parser.error('Specify a new --out JSON Lines path')
    with args.out.open('x', encoding='utf-8') as stream:
        return benchmark(args, stream)


if __name__ == '__main__':
    raise SystemExit(main())
