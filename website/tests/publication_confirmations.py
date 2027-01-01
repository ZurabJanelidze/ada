"""Exercise the editor, reader, kernel and generated Python in an isolated profile."""
from pathlib import Path
import json
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def main():
    with tempfile.TemporaryDirectory() as work:
        site = Path(work)
        (site/'assets').symlink_to(ROOT/'public/assets', target_is_directory=True)
        page = site/'editor/index.html'
        page.parent.mkdir()
        html = (ROOT/'public/editor/index.html').read_text()
        hook = """window.confirmationTest = {
  api(){publicationKernel=kernelVersion;return workspaceAPI()},
  catalogue:bundledEditions, digest:inheritedDigest,
  reset(){confirmationMemory.clear()},
  db:confirmationStorage
};
"""
        startup = 'const openingEditor=startLibraryEditor();'
        if html.count(startup) != 1:
            raise AssertionError('Expected a single editor bootstrap for the confirmation test')
        page.write_text(html.replace('<head>', '<head><script src="../assets/reader-model.js"></script>')
                        .replace(startup, hook + startup))
        result = subprocess.run([sys.executable, '-B', str(ROOT/'tools/preview_test.py'), str(page),
                                str(site/'test.png'), '1440', '920', str(ROOT/'tests/editor-confirmations.js')],
                                stdout=subprocess.PIPE, text=True, timeout=150)
        if result.returncode:
            raise AssertionError(result.stdout)
        data = json.loads(result.stdout)
        (site/'ada.py').write_text((ROOT/'src/editor/ada_v65.py').read_text())
        for label, bodies in data.items():
            print(label, '·', len(bodies), 'Python modules', flush=True)
            # Standalone grammar checks and execution both have to succeed.
            subprocess.run(['node', '--input-type=module', '-e', """
import {validateReplay} from './worker/replay.mjs';
import {readFileSync} from 'node:fs';
const bodies=JSON.parse(readFileSync(0,'utf8'));
bodies.forEach((body,i)=>validateReplay(body,i,i===bodies.length-1,'65'));
"""], input=json.dumps(bodies), text=True, cwd=ROOT, check=True)
            (site/'exercise.py').write_text('import ada\nada.notebook(printing=False)\n'+'\n'.join(bodies))
            subprocess.run([sys.executable, '-B', 'exercise.py'], cwd=site, check=True,
                           stdout=subprocess.DEVNULL, timeout=20)


if __name__ == '__main__':
    main()
