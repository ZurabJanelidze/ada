"""Check generated publication assets offline with PySide6.

Run from ADA_Website with python3 -B tests/context_roundtrip.py, or supply
../Ordinals_v1.ada to benchmark its embedded chain instead of the small cases.
"""
import base64
import gzip
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]


def read_chain(path):
    raw = path.read_text(encoding='utf-8-sig')
    header = next(line for line in raw.splitlines() if line.startswith('// @imports '))
    imports = json.loads(header[len('// @imports '):])
    if isinstance(imports, dict):
        imports = json.loads(gzip.decompress(base64.b64decode(imports['gzip'])))
    return {'raw': raw, 'imports': imports}


def main():
    chain = read_chain(Path(sys.argv[1])) if len(sys.argv) > 1 else None
    timeout = 1500 if chain else 240
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / 'test.html'
        scripts = ''.join(f'<script src="{(ROOT / "public/assets" / name).as_uri()}"></script>'
                          for name in ('reader-model.js', 'publication-checker.js', 'python-export.js',
                                       'python-export-v54.js', 'python-export-v55.js', 'python-export-v57.js', 'python-export-v58.js',
                                       'python-export-v59.js', 'python-export-v60.js', 'python-export-v61.js', 'python-export-v62.js', 'python-export-v63.js', 'python-export-v64.js', 'python-export-v65.js'))
        payload = json.dumps(chain).replace('<', r'\u003c')
        page.write_text('<!doctype html><meta charset="utf-8"><body>' + scripts +
                        '<script type="application/json" id="chain">' + payload + '</script>',
                        encoding='utf-8')
        env = {key: os.environ[key] for key in ('PATH', 'LANG', 'SYSTEMROOT') if key in os.environ}
        env.update(HOME=tmp, TMPDIR=tmp, TIMEOUT=str(timeout * 1000))
        return subprocess.run([sys.executable, '-B', str(ROOT / 'tools/preview_test.py'),
                               str(page), str(page.with_suffix('.png')), '410', '250',
                               str(Path(__file__).with_suffix('.js'))],
                              env=env, timeout=timeout + 20).returncode


if __name__ == '__main__':
    sys.exit(main())
