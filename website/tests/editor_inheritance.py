"""Exercise edition changes and shared prerequisites with an offline catalogue."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def main():
    parent = '\n'.join([
        'Theory 1 (Earlier).',
        'Formulators 1.1. P(), Q(), R(), a.',
        'Axiom 1.2. P(a).',
        'Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
        'Axiom 1.4 (raising). For any x, if P(x) then R(x).',
    ])
    # A new comment moves the still-valid rule from @Earlier.4 to @Earlier.5.
    # Reversing the other rule breaks a proof that needs R(a).
    moved = parent.replace('Axiom 1.3', '# A new comment.\nAxiom 1.3')
    moved = moved.replace('if P(x) then R(x)', 'if R(x) then P(x)')
    editions = {
        key: dict(id=key, title='Earlier', author='Test', version=i, latestId='second',
                  parents=[], raw=raw, manuscriptHash=sha256(raw.encode()).hexdigest())
        for i, (key, raw) in enumerate([('first', parent), ('second', moved)], 1)
    }
    editions['other'] = dict(id='other', title='Earlier', author='Namesake', version=1,
                             parents=[], raw=parent + '\n# Different publication.')
    old = dict(title='Earlier', filename='Earlier.ada', alias='Earlier', inherited=True,
               publicationId='first', parents=[], source=parent)
    for key, rule, result in [('sibling', 'lifting', 'Q'), ('incompatible', 'raising', 'R')]:
        title = key.capitalize()
        source = '\n'.join([
            f'Theory 3 ({title}).',
            f'Theorem 3.1. {result}(a).',
            f'Conclude by {rule} with a: {result}(a). QED.',
        ])
        editions[key] = dict(id=key, title=title, author='Test', version=1,
                             parents=['first'], ancestors=['first'],
                             raw='// @imports ' + json.dumps([old]) + '\n' + source,
                             manuscriptHash=sha256(source.encode()).hexdigest())
    html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
    marker = '<script type="application/json" id="library-editions">'
    start = html.index(marker) + len(marker)
    with tempfile.TemporaryDirectory() as work:
        site = Path(work)
        (site / 'assets').symlink_to(ROOT / 'public/assets', target_is_directory=True)
        page = site / 'editor/index.html'
        page.parent.mkdir()
        page.write_text(html[:start] + json.dumps(editions) + html[html.index('</script>', start):],
                        encoding='utf-8')
        test = ROOT / 'tests/editor-inheritance.js'
        return subprocess.run([sys.executable, '-B', str(ROOT / 'tools/preview_test.py'),
                               str(page), str(site / 'result.png'), '1440', '900', str(test)],
                              timeout=80).returncode


if __name__ == '__main__':
    sys.exit(main())
