"""Run the Leo proof-reading regressions against a freshly built editor.

    python -B tools/build_editor.py
    python -B tests/leo_regression.py

Use --suite notebook --editor PATH for a separate standalone build.
Run the UI cases serially, each in a fresh, isolated preview.
"""
import argparse
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
COMMANDS = (
    'argument-regulations', 'leo-reading', 'leo-reasons', 'leo-compounds', 'leo-manuscripts',
    'expression-model', 'argument-model', 'named-subproofs', 'standard-proof-lines',
    'standard-specialisation', 'structure-badges', 'structure-grades-v60',
    'argument-complexity',
)
WORKER = (
    'editor_implicit_publication', 'editor_leo_rewrites', 'editor_leo_math', 'editor_leo_structure',
    'editor_leo_discharge', 'editor_implicit_subproofs', 'editor_leo_observations',
    'editor_equality_substitution', 'editor_local_definitions', 'editor_argument_expressions', 'editor_goal_entries',
    'search_observation_context', 'search_result_kinds',
)
NOTEBOOK = (
    'leo-on-demand', 'leo-passive', 'leo-complexity',
    'leo-discharge', 'notebook-fitch-views', 'leo-sequencing', 'leo-implicit',
    'leo-equality', 'leo-local-definitions', 'find-proof-written', 'proof-isolation', 'proof-replay', 'proof-exit',
    'leo-observation-search', 'leo-compounds', 'notebook-this-shows',
    'notebook-proof-commands', 'notebook-goals-insert', 'notebook-depth-aliases',
    'leo-expression-reading', 'leo-authored', 'notebook-leo-ink', 'leo-fast-proof',
    'notebook-local-update', 'notebook-wordmark', 'notebook-hint-check',
    'selective-confirmations', 'proof-persistence', 'notebook-authored-clipboard', 'notebook-manual-lines',
    'notebook-unindent', 'latex-view', 'notebook-round-labels',
    'notebook-input-latency', 'notebook-blank-qed', 'notebook-undo', 'suggestions',
)


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--suite', choices=['commands', 'worker', 'notebook'], action='append')
    ap.add_argument('--editor', type=Path, default=ROOT / 'public/editor/index.html')
    args = ap.parse_args()
    suites = args.suite or ['commands', 'worker', 'notebook']
    failed = []

    def check(label, command):
        print('Running', label, flush=True)
        result = subprocess.run(command, cwd=ROOT, env={**os.environ, 'TIMEOUT': '100000'})
        if result.returncode:
            failed.append(label)

    if 'commands' in suites:
        check('reader and rewrite', ['node', '--test', '--test-concurrency=1',
                                     *(f'tests/{name}.test.mjs' for name in COMMANDS)])
    if 'worker' in suites:
        for name in WORKER:
            check(name, [sys.executable, '-B', f'tests/{name}.py'])
    if 'notebook' in suites:
        with TemporaryDirectory() as folder:
            for name in NOTEBOOK:
                check(name, [sys.executable, '-B', 'tools/preview_test.py', str(args.editor.resolve()),
                             f'{folder}/{name}.png', '1440', '900', f'tests/editor-{name}.js'])
    if failed:
        sys.exit('Failed suites: '+', '.join(failed))
    print('Passed', ', '.join(suites))


if __name__ == '__main__':
    main()
