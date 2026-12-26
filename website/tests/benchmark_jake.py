"""Paired, single-process comparisons using the built editor's search timer.

    PYTHONHASHSEED=0 python3 -B tests/benchmark_jake.py --repeats 3 --seconds 2
    python3 -B tests/benchmark_jake.py --plan plan.json context.json --json run.json

Each --plan pair selects the first ordinary theorem after the declarations in a
trusted editor checking plan. Supply a matching import snapshot. Engine order
rotates between trials. No target proof, advice or author hints are supplied.
Search times exclude document setup, text insertion and independent verification.
"""
import argparse
import hashlib
import importlib
import json
import math
import os
from pathlib import Path
from statistics import median
import sys
import time

from benchmark_uniform_search import CASES, numbers
from search_separation import ROOT, runtime


ENGINES = ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris')
ISOLATED = dict(CASES)
ISOLATED['witnesses'] = (
    'Theory Examples',
    'Theorem For any R(), a, b, if ∃(x)(R(x) ∧ ∀(y)(R(y) ⇒ (y = x))), R(a), R(b) then a = b',
)


def emit(*args):
    print(*args, file=sys.__stdout__, flush=True)


def cases(args):
    for name in args.cases or (() if args.plan else ISOLATED):
        lines = list(ISOLATED[name])
        yield name, lines, list(numbers(lines)), [], None
    for plan_path, context_path in args.plan:
        plan = json.loads(plan_path.read_text(encoding='utf-8'))
        snapshot = json.loads(context_path.read_text(encoding='utf-8'))
        if snapshot['items'] != plan['imports']:
            raise ValueError(f'Import list mismatch between {plan_path} and {context_path}')
        lines, labels = plan['lines'], list(map(str, plan['numbers']))
        if len(lines) != len(labels):
            raise ValueError(f'Line numbers do not match {plan_path}')
        target = next((i for i, line in enumerate(lines)
                       if labels[i].isdigit() and line.lstrip().lower().startswith('theorem ')), None)
        if target is None:
            raise ValueError(f'No ordinary theorem in {plan_path}')
        title = lines[0].partition(':')[2].strip() or plan_path.stem
        yield (title, lines[:target+1], labels[:target+1], plan['imports'], snapshot['ctx'])


def prefix(editor, goal):
    """Retain only verified input preceding the goal. Start each attempt at the goal."""
    title, lines, labels, imports, snapshot = goal
    cache = editor.DocumentCache()
    cache.strict_insertion = cache.uniform_search = True
    cache.export_python = False
    cache.import_snapshot = snapshot
    cache.restart_at = len(lines) - 1

    def run(extra, seconds=0, engine=None):
        if engine:
            cache.search_engine = engine
        suffix = []
        for number in numbers(extra):
            top, dot, rest = number.partition('.')
            suffix.append(str(int(labels[-1]) + int(top)) + dot + rest)
        result = editor.run_document(lines + extra, labels + suffix, imports=imports,
                                     seconds=seconds, cache=cache)
        if result.get('importError'):
            raise ValueError(f'{title} {result["importError"]}')
        if extra and cache.reused != cache.restart_at:
            raise RuntimeError(f'{title} unexpected reuse of prior rows')
        return result['rows']

    rows = run([])
    if (rows[-1]['kind'] != 'theorem' or not rows[-1].get('pending')
            or any(r['status'] in ('error', 'miss', 'open') or r.get('pending')
                   or r.get('provisional') for r in rows[:-1])
            or any(r.get('uniformity') for r in rows)):
        raise ValueError(f'{title} requires a checked uniform prefix and a fresh goal')
    return run


def trial(search, replay, number, engine, seconds):
    row = search(['Prove @' + number], seconds, engine)[-1]
    if row.get('reusedProof'):
        raise RuntimeError('A cached proof cannot count as a new search')
    if row['status'] == 'miss':
        return dict(outcome='miss', message=row.get('message', ''))
    economy, proof = row.get('economy', {}), row.get('sourceSteps')
    if row['status'] != 'ok' or not proof or economy.get('engine') != engine:
        raise RuntimeError((engine, row['status'], row.get('message'), economy.get('engine')))
    score = dict(ms=economy['searchMillis'], strategy=economy.get('strategy'),
                 deductions=economy.get('selected_count'))
    # The second document receives only the generated text, with no search budget.
    for step in replay(proof):
        if (step['status'] in ('error', 'miss', 'open') or step.get('pending')
                or step.get('provisional') or step.get('deferred') or step.get('uniformity')):
            return dict(score, outcome='invalid', message=step.get('uniformity') or step.get('message'))
    return dict(score, outcome='checked')


def summary(rows, engines):
    times = {engine: {} for engine in engines}
    results, paired = {}, {}
    for row in rows:
        if row['outcome'] == 'checked':
            times[row['engine']][row['goal'], row['repeat']] = row['ms']
    common = set.intersection(*(set(t) for t in times.values()))
    for engine, measured in times.items():
        attempts = [row['outcome'] for row in rows if row['engine'] == engine]
        results[engine] = dict(attempts=len(attempts), found=len(attempts) - attempts.count('miss'),
                               checked=len(measured), common_ms=sum(measured[k] for k in common))
        if engine == 'jake' or 'jake' not in times:
            continue
        jake = times['jake']
        keys = jake.keys() & measured.keys()
        base, test = sum(measured[k] for k in keys), sum(jake[k] for k in keys)
        paired[engine] = dict(pairs=len(keys), baseline_ms=base, jake_ms=test,
                              wins=sum(jake[k] < measured[k] for k in keys),
                              losses=sum(jake[k] > measured[k] for k in keys),
                              ties=sum(jake[k] == measured[k] for k in keys),
                              change_pct=100 * (test / base - 1) if base else None)
    return dict(common_trials=len(common), engines=results, jake_vs=paired)


def benchmark(editor, args):
    for name in args.engines:
        importlib.import_module('ada_search' if name == 'leo' else 'ada_' + name)
    rows = []
    emit('Median checked search time in ms, with successful replays / attempts')
    emit(f'{"Goal":22}', *(f'{e:>15}' for e in args.engines))
    for i, goal in enumerate(cases(args)):
        title, _, labels, _, _ = goal
        editor.ada.notebook(printing=False, mode='console')
        search, replay = prefix(editor, goal), prefix(editor, goal)
        times = {e: [] for e in args.engines}
        for repeat in range(args.repeats):
            shift = (i + repeat) % len(args.engines)
            for engine in args.engines[shift:] + args.engines[:shift]:
                score = trial(search, replay, labels[-1], engine, args.seconds)
                rows.append(dict(goal=i, title=title, number=labels[-1], repeat=repeat,
                                 engine=engine, **score))
                if score['outcome'] == 'checked':
                    times[engine].append(score['ms'])
                else:
                    emit(title, engine, score['outcome'], score.get('message'))
                time.sleep(args.pause)
        emit(f'{title:22}', *(f'{median(t):9.2f} {len(t):2}/{args.repeats:<2}' if t else f'{"-":>15}'
                              for t in times.values()))
        del search, replay
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--editor', type=Path, default=ROOT / 'public/editor/index.html')
    parser.add_argument('--engines', nargs='+', choices=ENGINES, default=ENGINES)
    parser.add_argument('--cases', nargs='+', choices=ISOLATED,
                        help='Default to all isolated cases unless --plan is supplied')
    parser.add_argument('--plan', nargs=2, type=Path, action='append', default=[],
                        metavar=('PLAN', 'CONTEXT'), help='Add a pair of local JSON files. Repeatable.')
    parser.add_argument('--seconds', type=float, default=2)
    parser.add_argument('--repeats', type=int, default=1)
    parser.add_argument('--pause', type=float, default=.08, help='Rest between trials in seconds')
    parser.add_argument('--json', type=Path, help='Create a new results file')
    args = parser.parse_args()
    if not math.isfinite(args.seconds) or args.seconds <= 0 or args.repeats < 1:
        parser.error('Use a positive search time and at least one trial')
    if args.pause < 0 or not math.isfinite(args.pause) or len(set(args.engines)) != len(args.engines):
        parser.error('Use a nonnegative pause and distinct engines')
    if args.json and args.json.exists():
        parser.error(f'{args.json} already exists')
    html = args.editor.read_text(encoding='utf-8')
    with runtime(html) as editor:
        rows = benchmark(editor, args)
    report = summary(rows, args.engines)
    emit('Total ms on', report['common_trials'], 'trials verified for all selected engines')
    for engine, result in report['engines'].items():
        emit(f"{engine:6} {result['common_ms']:10.2f} ms   found {result['found']}/{result['attempts']}"
             f"   checked {result['checked']}/{result['attempts']}")
    for engine, pair in report['jake_vs'].items():
        pct = pair['change_pct']
        change = 'n/a' if pct is None else f'{pct:+.2f}%'
        emit(f"Jake vs {engine:5} {pair['pairs']:3} pairs   {pair['wins']} wins   "
             f"{pair['losses']} losses   {pair['ties']} ties   search time {change}")
    if args.json:
        report.update(trials=rows, seconds=args.seconds, repeats=args.repeats, uniform=True,
                      hash_seed=os.getenv('PYTHONHASHSEED'), python=sys.version,
                      editor_sha256=hashlib.sha256(html.encode()).hexdigest())
        with args.json.open('x', encoding='utf-8') as out:
            json.dump(report, out, indent=2, ensure_ascii=False)
    return int(any(row['outcome'] == 'invalid' for row in rows))


if __name__ == '__main__':
    raise SystemExit(main())
