"""Run the tutorial's actual reader and proof checker offline with PySide6.

From ADA_Website, run python3 -B tests/tutorial.py.
"""
import os
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public' / 'assets'
SCRIPTS = ('tutorial-logic.js', 'tutorial-project.js', 'tutorial-course.js',
           'tutorial-check.js', 'reader-model.js', 'publication-checker.js')


def main():
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / 'test.html'
        scripts = ''.join(f'<script src="{(ASSETS / name).as_uri()}"></script>'
                          for name in SCRIPTS)
        page.write_text('<!doctype html><meta charset="utf-8"><body>' + scripts,
                        encoding='utf-8')
        env = {key: os.environ[key] for key in ('PATH', 'LANG', 'SYSTEMROOT') if key in os.environ}
        env.update(HOME=tmp, TMPDIR=tmp, TIMEOUT='240000')
        return subprocess.run([sys.executable, '-B', str(ROOT / 'tools/preview_test.py'),
                               str(page), str(page.with_suffix('.png')), '410', '250',
                               str(Path(__file__).with_suffix('.js'))],
                              env=env, timeout=260).returncode


if __name__ == '__main__':
    sys.exit(main())
