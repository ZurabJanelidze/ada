"""Validate a complete six-engine comparison and build an offline results explorer.

    python3 -B tests/benchmark_iris_report.py --corpus /tmp/iris-corpus \
      --out /tmp/Iris_Comparison.html /tmp/iris-final/*.jsonl

Expects the two exported manuscripts, checking plans and .labels.json files
produced by benchmark_iris_plans.py in the corpus directory.
"""
import argparse
from base64 import b64encode
from collections import Counter
from hashlib import sha256
from pathlib import Path
import json
import re

from benchmark_iris import ENGINES


def prepare(corpus, trials):
    editions = {}
    cases = {}
    for title in ('Ordinals', 'Cardinals'):
        sources = list(corpus.glob(title + '_v*_Saturated*.ada'))
        if len(sources) != 1:
            raise ValueError('Expected exactly one saturated manuscript for ' + title)
        src = sources[0]
        version = src.name.split('_')[1]
        editions[title] = dict(version=version, file=src.name, sha256=sha256(src.read_bytes()).hexdigest())
        plan = json.loads((corpus / f'{title}.json').read_text())
        labels = json.loads((corpus / f'{title}.labels.json').read_text())
        for number, line in zip(plan['numbers'], plan['lines']):
            number = str(number)
            if not (number.isdigit() and re.match(r'^\s*Theorem\s+', line, re.I)):
                continue
            cases[title, number] = dict(theory=title, number=number, label=labels[number],
                                        text=line.partition(' ')[2], results={})
    settings = set()
    iris_versions = set()
    for path in trials:
        for line in path.read_text().splitlines():
            row = json.loads(line)
            settings.add(tuple(row[k] for k in ('kernel', 'build', 'seconds', 'seed')))
            case = cases[row['title'], row['number']]
            name = row['engine']
            if name == 'iris' and row.get('version') is not None:
                version = row['version']
                if type(version) is not int or version not in (1, 2):
                    raise ValueError('Unknown Iris version')
                iris_versions.add(version)
            if (name in case['results'] or case['label'] != row['label'] or row['repeat'] != 0
                    or row['outcome'] not in ('checked', 'miss', 'error', 'invalid')):
                raise ValueError(f'Unexpected result for {row}')
            if row['outcome'] == 'checked' and not (
                    row['check_ms'] >= 0 and row['ms'] >= 0 and row['deductions'] >= 0):
                raise ValueError('Invalid measurement')
            if editions[row['title']].setdefault('context', row['context']) != row['context']:
                raise ValueError('Two different contexts for one manuscript')
            case['results'][name] = {k: row[k] for k in (
                'outcome', 'elapsed_ms', 'ms', 'check_ms', 'strategy', 'deductions', 'message') if k in row}
    if len(iris_versions) > 1:
        raise ValueError('Different Iris versions in the same run')
    if len(settings) != 1:
        raise ValueError('Different benchmark settings')
    if any(set(c['results']) != set(ENGINES) for c in cases.values()):
        raise ValueError('Incomplete engine comparison')
    kernel, build, seconds, seed = settings.pop()
    totals = Counter(r['outcome'] for c in cases.values() for r in c['results'].values())
    print(len(cases), 'goals', totals)
    return dict(kernel=kernel, build=build, seconds=seconds, seed=seed, editions=editions,
                irisVersion=next(iter(iris_versions), None),
                engines=ENGINES, cases=list(cases.values()), workers=len(trials))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--corpus', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('trials', nargs='+', type=Path)
    args = parser.parse_args()
    data = prepare(args.corpus, args.trials)
    template = Path(__file__).with_suffix('.html').read_text()
    # Legacy misses carry no version. Leave the version blank if there is
    # no recorded Iris proposal from which to infer it.
    version = data['irisVersion']
    template = template.replace('{{IRIS}}', f'Iris v{version}' if version else 'Iris')
    raw = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c')
    portrait = Path(__file__).resolve().parents[1] / 'public/assets/portraits/iris-sm.webp'
    html = template.replace('{{PORTRAIT}}', b64encode(portrait.read_bytes()).decode('ascii')).replace('/*DATA*/', raw)
    with args.out.open('x', encoding='utf-8') as out:
        out.write(html)


if __name__ == '__main__':
    main()
