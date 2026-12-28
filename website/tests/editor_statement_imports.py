"""Exercise cold open in an empty browser, with inherited proof replay forbidden."""
from pathlib import Path
import json
import sys
import tempfile
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def main():
    with tempfile.TemporaryDirectory() as work:
        site = Path(work)
        (site/'assets').symlink_to(ROOT/'public/assets', target_is_directory=True)
        page = site/'editor/index.html'
        page.parent.mkdir()
        html = (ROOT/'public/editor/index.html').read_text()
        hook = """window.openTest = {
  state:()=>inheritanceJob, catalogue:bundledEditions,
  api(){publicationKernel=kernelVersion;return workspaceAPI()},
  plan:()=>publicDeclarations(inheritanceJob,inheritanceJob.identities)
};"""
        marker = 'def _verify_import(src, item, base, B, refs, named, origins, seconds, report, history, progress=None, language_imports=None):'
        assert marker in html
        html = html.replace(marker,marker+'\n    raise AssertionError("Inherited proofs ran!")')
        page.write_text(html.replace('<head>', '<head><script src="../assets/reader-model.js"></script>')
                        .replace('\nstartLibraryEditor()', '\n'+hook+'\nstartLibraryEditor()'))
        script = (ROOT/'tests/editor-statement-imports.js').read_text()
        if len(sys.argv)>1:
            raw=Path(sys.argv[1]).read_text()
            body=raw[raw.index('Theory 1 ('):]
            script=script.replace('const large=null,', 'const large='+json.dumps(body)+',')
        if len(sys.argv)>2:
            replay = json.loads(Path(sys.argv[2]).read_text())['body']
            modules = subprocess.check_output(['node','--input-type=module','-e',"""
import {pythonArchive} from './worker/python.mjs';
import {importedPython} from './worker/python-imports.mjs';
import {readFileSync} from 'node:fs';
const zip=await pythonArchive([{title:'Principles',id:'principles',version:'v1'}],
  {kernel:'60',bodies:[readFileSync(0,'utf8')]},false,'60');
const bytes=Buffer.concat(zip.parts.map(p=>Buffer.from(p,'base64')));
console.log(JSON.stringify(await importedPython(bytes,1,'60')));"""],input=replay,text=True,cwd=ROOT)
            script=script.replace('archive=null;', 'archive='+modules.strip()+';')
        (site/'open.js').write_text(script)
        result = subprocess.run([sys.executable, '-B', str(ROOT/'tools/preview_test.py'), str(page),
                                str(site/'test.png'), '1440', '920', str(site/'open.js')],
                                stdout=subprocess.PIPE, text=True, timeout=135)
        if not result.returncode:
            data=json.loads(result.stdout)
            cases=data['relative']
            if len(sys.argv)>2:
                cases.append(dict(kernel='60',bodies=data['bodies']))
            for example in cases:
                kernel=example["kernel"]
                subprocess.run(['node','--input-type=module','-e',"""
import {validateReplay} from './worker/replay.mjs';
import {readFileSync} from 'node:fs';
const {kernel,bodies}=JSON.parse(readFileSync(0,'utf8'));
bodies.forEach((body,i)=>validateReplay(body,i,i===bodies.length-1,kernel));
"""],input=json.dumps(example),text=True,cwd=ROOT,check=True)
                (site/'ada.py').write_text((ROOT/f'src/editor/ada_v{kernel}.py').read_text())
                (site/'replay.py').write_text('import ada\nada.notebook(printing=False)\n'+'\n'.join(example['bodies']))
                subprocess.run([sys.executable,'-B','replay.py'],cwd=site,check=True,timeout=50,stdout=subprocess.DEVNULL)
            print('Published chains replayed successfully',len(cases),data['calls'])
        else:
            print(result.stdout[:1200],flush=True)
        return result.returncode


if __name__ == '__main__':
    sys.exit(main())
