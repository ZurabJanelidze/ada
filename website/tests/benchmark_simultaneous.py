"""Paired search timing from two trusted local [ADA] v60 editors.

    PYTHONHASHSEED=0 python3 -B tests/benchmark_simultaneous.py \
        --baseline old-editor.html --candidate public/editor/index.html --out results.json

The original seven isolated goals use Leo and Jake, as in the v59/v60 comparison.
Four additional groups exercise the original six engines on independent results,
local assumptions, dependencies and independent premises of a single result.
Select --engines tess explicitly for paired editors that both include Tess.
No proof, hint or author data is supplied.
Each version has its own module instances in a shared Python process.
Only one search is active at a time. The engine timer excludes setup,
rendering and independent source replay.
Summary totals add the medians for each engine and goal on matched successes.
The report keeps the generated steps, unsuccessful attempts and timing spread.
"""
import argparse
from collections import Counter, defaultdict
from contextlib import ExitStack, contextmanager
from hashlib import sha256
import importlib
import json
import math
import os
from pathlib import Path
import re
from statistics import median
import sys
from time import perf_counter
from unittest.mock import patch

from benchmark_jake import ENGINES, ISOLATED, prefix
from benchmark_uniform_search import numbers
from search_separation import ROOT, runtime, source


UNARY = (
    'Theory Examples',
    'Formulators P(), Q(), R(), S(), T(), a, b, c, d',
    'Axiom For any x, if P(x) then Q(x)',
    'Axiom For any x, if P(x) then R(x)',
    'Axiom P(a)', 'Axiom P(b)', 'Axiom P(c)', 'Axiom P(d)',
)
RELATION = (
    'Theory Examples', 'Formulators E(,), a, b, c',
    'Axiom [x][y][E[x][y]]:[E[y][x]]', 'Axiom E(a,b)', 'Axiom E(a,c)',
)
CHAIN = 'Axiom For any x, if Q(x) then S(x)'
JOIN = 'Axiom For any x, if Q(x), R(x) then S(x)'
GROUPS = {
    'previous': ISOLATED,
    'independent': {
        'two-laws': (*UNARY, 'Theorem Q(a), R(b)'),
        'with-citation': (*UNARY, 'Theorem Q(a), R(b), P(a)'),
        'four-instances': (*UNARY, 'Theorem Q(a), Q(b), Q(c), Q(d)'),
        'repeat-and-order': (*UNARY, 'Theorem Q(a), P(b), Q(a), R(a)'),
        'projection': (*UNARY[:2], 'Axiom [x][P[x]]:[Q[x]][R[x]]', *UNARY[4:6],
                       'Theorem R(b), Q(a), P(a)'),
        'two-reversals': (*RELATION, 'Theorem E(b,a), E(a,b), E(c,a)'),
    },
    'conditional': {
        'local-assumption': (*UNARY[:4], 'Theorem [x][P[x]]:[Q[x]][R[x]]'),
    },
    'dependent': {
        'chain': (*UNARY, CHAIN, 'Theorem Q(a), S(a)'),
        'two-chains': (*UNARY, CHAIN, 'Axiom For any x, if R(x) then T(x)', 'Theorem S(a), T(b)'),
        'relation': (*RELATION, 'Axiom [x][y][z][E[x][y]][E[y][z]]:[E[x][z]]',
                     'Theorem E(b,c), E(a,b), E(c,b)'),
    },
    'converging': {
        'single-result': (*UNARY, JOIN, 'Theorem S(a)'),
        'conditional-result': (*UNARY[:4], JOIN, 'Theorem [x][P[x]]:[S[x]]'),
    },
}


def measure(editor, lines, engine, seconds):
    """Fresh prefixes on each side of the search/check boundary."""
    editor.ada.notebook(printing=False, mode='console')
    labels = list(numbers(lines))
    goal = lines[-1], list(lines), labels, [], None
    search, replay = prefix(editor, goal), prefix(editor, goal)
    start = perf_counter()
    row = search(['Prove @' + labels[-1]], seconds, engine)[-1]
    elapsed = (perf_counter() - start) * 1000
    if row.get('reusedProof'):
        raise RuntimeError('Unexpected proof reuse')
    if row['status'] == 'miss':
        return dict(outcome='miss', elapsed_ms=elapsed, message=row.get('message'))
    score, proof = row.get('economy', {}), row.get('sourceSteps')
    if row['status'] != 'ok' or not proof or score.get('engine') != engine:
        return dict(outcome='error', elapsed_ms=elapsed, message=row.get('message') or str(score))
    result = dict(ms=score['searchMillis'], elapsed_ms=elapsed, strategy=score.get('strategy'),
                  deductions=score['selected_count'], source=proof,
                  conclusion_lines=sum(s.startswith('Conclude ') for s in proof),
                  simultaneous_lines=sum(bool(re.search(r'\band (?:by|as in)\b', s, re.I)) for s in proof))
    start = perf_counter()
    checked = replay(proof, seconds=0)
    result['replay_ms'] = (perf_counter() - start) * 1000
    for step in checked:
        if (step['status'] in ('error', 'miss', 'open') or step.get('pending') or
                step.get('deferred') or step.get('provisional') or step.get('uniformity')):
            return dict(result, outcome='invalid', message=step.get('uniformity') or step.get('message'))
    return dict(result, outcome='checked')


@contextmanager
def interpreter(path, engines):
    """Keep both sets of modules loaded and switch before starting either timer."""
    html = path.read_text(encoding='utf-8')
    if 'tess' in engines and '<script id="tess-source"' not in html:
        raise ValueError(f'{path} has no Tess engine. Both editors must include Tess for this comparison.')
    kernel = source(html, 'ada-source-v60')
    with runtime(html.replace(source(html, 'ada-source'), kernel, 1)) as editor:
        if editor.ada.__version__ != '60':
            raise RuntimeError('Expected [ADA] v60')
        for engine in engines:
            importlib.import_module('ada_search' if engine == 'leo' else 'ada_' + engine)
        info = dict(editor_sha256=sha256(html.encode()).hexdigest(),
                    kernel_sha256=sha256(kernel.encode()).hexdigest())
        search_path = list(sys.path)

        def modules():
            return {k: v for k, v in sys.modules.items()
                    if k == 'ada' or k.lower().startswith('ada_')}

        loaded = modules()

        def request(*args):
            # A lazy import must see the current editor, kernel and filesystem.
            with patch.dict(sys.modules), patch.object(sys, 'path', search_path):
                for name in modules():
                    del sys.modules[name]
                sys.modules.update(loaded)
                if (sys.modules['ada_editor_engine'] is not editor or
                        sys.modules['ada'] is not editor.ada or
                        sys.modules['ada_search'].ada is not editor.ada):
                    raise RuntimeError('Crossed editor runtimes')
                score = measure(editor, *args)
                loaded.update(modules())
                return score

        yield info, request


def summary(rows):
    """Sum task medians on matched successful trials only. Count all failures."""
    pairs = defaultdict(dict)
    for row in rows:
        if row['outcome'] == 'checked':
            pairs[row['case'], row['engine'], row['repeat']][row['build']] = row
    matched = [p for p in pairs.values() if len(p) == 2]
    result = dict(pairs=len(matched))
    for build in ('baseline', 'candidate'):
        times = defaultdict(list)
        for pair in matched:
            r = pair[build]
            times[r['case'], r['engine']].append(r)
        result[build] = dict(
            outcomes=dict(Counter(r['outcome'] for r in rows if r['build'] == build)),
            jobs=len(times),
            **{metric: round(sum(median(r[metric] for r in job) for job in times.values()), 5)
               for metric in ('ms', 'elapsed_ms', 'replay_ms', 'deductions',
                              'conclusion_lines', 'simultaneous_lines')})
    if matched:
        result['faster'] = sum(p['candidate']['ms'] < p['baseline']['ms'] for p in matched)
        rounds = defaultdict(lambda: Counter())
        for pair in matched:
            for build, row in pair.items():
                rounds[row['repeat']][build] += row['ms']
        result['ms_change_by_repeat_pct'] = [
            round(100 * (totals['candidate'] / totals['baseline'] - 1), 2)
            if totals['baseline'] else None for _, totals in sorted(rounds.items())]
        for metric in ('ms', 'elapsed_ms', 'replay_ms'):
            old = result['baseline'][metric]
            if old:
                result[metric + '_change_pct'] = round(100 * (result['candidate'][metric] / old - 1), 2)
    return result


def benchmark(args):
    engines = args.engines or ENGINES
    jobs = [(group, name, lines, engine) for group in args.groups
            for name, lines in GROUPS[group].items()
            for engine in (args.engines or (('leo', 'jake') if group == 'previous' else engines))]
    with ExitStack() as stack:
        builds = {'baseline': args.baseline, 'candidate': args.candidate}
        readers = {name: stack.enter_context(interpreter(path, engines)) for name, path in builds.items()}
        info = {name: pair[0] for name, pair in readers.items()}
        if len({data['kernel_sha256'] for data in info.values()}) != 1:
            raise RuntimeError('Both editors must use the same v60 kernel.')
        report = dict(info=info, python=sys.version, hash_seed=0, uniform=True, seconds=args.seconds,
                      repeats=args.repeats, goals={n: lines for _, n, lines, _ in jobs}, rows=[])
        # Exclude lazy imports, first-use compilation and proof-independent setup.
        for _, request in readers.values():
            for engine in sorted({e for *_, e in jobs}):
                request(ISOLATED['symmetry'], engine, args.seconds)
        for i, (group, title, lines, engine) in enumerate(jobs):
            for r in range(args.repeats):
                order = list(readers)
                if (r + i) % 2:
                    order.reverse()
                for build in order:
                    row = readers[build][1](lines, engine, args.seconds)
                    report['rows'].append(dict(build=build, case=title, group=group,
                                               engine=engine, repeat=r, **row))
                    if row['outcome'] != 'checked':
                        print(build, title, engine, row['outcome'], row.get('message'), flush=True)
            sample = summary(report['rows'][-2 * args.repeats:])
            print(group, title, engine, sample['pairs'], sample['baseline']['ms'],
                  sample['candidate']['ms'], sample.get('ms_change_pct'), flush=True)
    rows = report['rows']
    groups = {group: [r for r in rows if r['group'] == group] for group in args.groups}
    groups['all'] = rows
    report['summary'] = {g: summary(rs) for g, rs in groups.items()}
    report['per_engine'] = {g: {e: summary([r for r in rs if r['engine'] == e])
                                for e in sorted({r['engine'] for r in rs})} for g, rs in groups.items()}
    args.out.write_text(json.dumps(report, indent=1, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(report['summary'], indent=2))
    return int(any(r['outcome'] not in ('checked', 'miss') for r in rows))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--baseline', type=Path, required=True)
    parser.add_argument('--candidate', type=Path, default=ROOT / 'public/editor/index.html')
    parser.add_argument('--groups', nargs='+', choices=tuple(GROUPS), default=list(GROUPS))
    parser.add_argument('--engines', nargs='+', choices=(*ENGINES, 'tess'),
                        help='Override the engine selection. Tess requires two Tess-enabled editors.')
    parser.add_argument('--seconds', type=float, default=2.)
    parser.add_argument('--repeats', type=int, default=8)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    if os.getenv('PYTHONHASHSEED') != '0':
        parser.error('Run with PYTHONHASHSEED=0 for reproducible iteration order.')
    if args.repeats < 1 or not math.isfinite(args.seconds) or args.seconds <= 0:
        parser.error('Set positive repeats and a positive search budget.')
    if len(set(args.groups)) != len(args.groups) or len(set(args.engines or [])) != len(args.engines or []):
        parser.error('Supply each group and engine only once.')
    return benchmark(args)


if __name__ == '__main__':
    sys.exit(main())
