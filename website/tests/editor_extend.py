"""Check File → Extend a theory with an offline catalogue and the real editor."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def main():
    raw = '\n'.join([
        'Theory 1 (Earlier).',
        'Formulators 1.1. P(), Q(), a.',
        'Axiom 1.2. P(a).',
        'Axiom 1.3. Q(a).',
        'Theorem 1.4 (First assertion). P(a).',
        'Conclude P(a). QED.',
        'Theorem 1.5 (Second assertion). Q(a).',
        'Conclude Q(a). QED.',
    ])
    editions = {
        key: dict(id=key, title='Earlier', author='Test', version=i, latestId='second',
                  parents=[], raw=source)
        for i, (key, source) in enumerate([('first', raw), ('second', raw.replace('P(', 'R('))], 1)
    }
    editions['derived'] = dict(id='derived', title='Derived', author='Test', version=1,
                               parents=['first'], raw=raw)
    page = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'public/editor/index.html'
    html = page.read_text(encoding='utf-8')
    marker = '<script type="application/json" id="library-editions">'
    start = html.index(marker) + len(marker)
    with tempfile.TemporaryDirectory() as work:
        site = Path(work)
        (site / 'assets').symlink_to(ROOT / 'public/assets', target_is_directory=True)
        page = site / 'editor/index.html'
        page.parent.mkdir()
        page.write_text(html[:start] + json.dumps(editions) + html[html.index('</script>', start):],
                        encoding='utf-8')
        return subprocess.run([sys.executable, '-B', str(ROOT / 'tools/preview_test.py'),
                               str(page), str(site / 'result.png'), '1440', '900',
                               str(ROOT / 'tests/editor-extend.js')], timeout=80).returncode


if __name__ == '__main__':
    sys.exit(main())
