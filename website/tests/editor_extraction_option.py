"""Run with /opt/anaconda3/bin/python -B tests/editor_extraction_option.py."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

from editor_extraction_v65 import EDITOR, ROOT, independent_source, separate_files


PREVIEW = r"""
const get=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)];
const idle=()=>get('stopCompute').disabled;
const assert=(value,why)=>{if(!value)throw Error(why)};
const buttons=()=>all('.inheritLine button').filter(b=>b.textContent==='Use by extraction');
const draft=()=>{
  const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return store?.docs.find(d=>d.id===store.current)
};
await until(()=>document.querySelector('.cm-content')&&idle()&&!get('editorSplash'),45000);
for(const id of ['autoRecheck','insertSteps','nbSuggest']){
  if(get(id)?.getAttribute('aria-checked')==='true')get(id).click()
}
const picker=get('proofKernel'), limit=get('limit');
picker.value='65';picker.dispatchEvent(new Event('change'));
const input=get('upload'), files=new DataTransfer();
const imports=JSON.parse(expanded.split('\n',1)[0].slice('// @imports '.length));
const target=imports.at(-1), parent=imports.at(-2);
const directive='Extract from Theory '+target.alias+'.';
const initial=expanded.replace(directive+'\n','');
assert(initial!==expanded,'Fixture must include the extraction command');
files.items.add(new File([initial],'Examples.ada',{type:'text/plain'}));
input.files=files.files;
await input.onchange({target:input});
const cm=document.querySelector('.cm-content');
const view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
await until(()=>idle()&&source().includes(target.alias+'.Theorem '));
const before=source(), expected=before.replace('Theory (Examples).',
  'Theory (Examples).\n'+directive);
assert(!before.includes('Extract from Theory'),'Unexpected initial directive');
get('importFolder').click();
assert(buttons().length===1,'Expected exactly one extraction option');
const action=buttons()[0];
assert(action.closest('.inheritLine').querySelector('strong').textContent===target.title,
  'Extraction chose the wrong source');
assert(parent?action.title.includes(parent.title):action.title.includes('independent'),
  'Wrong parent information in '+action.title);
action.click();
await until(()=>!get('dialog').open&&source()===expected&&draft()?.source===expected);
assert(draft().imports.map(item=>item.alias).join(',')===imports.map(item=>item.alias).join(','),
  'Extraction changed the inherited snapshots');
get('importFolder').click();
assert(!buttons().length,'The command could be added twice');
assert(all('.inheritLine').at(-1).textContent.includes('Used by extraction'),
  'Manager did not reflect the new command');
document.querySelector('.importFoot .primary').click();
limit.value='0';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
get('run').click();
await until(idle,30000);
const mode=get('languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbVerdict').length===1);
const verdict=all('.nbVerdict')[0];
assert(verdict.dataset.state==='confirmed','Extraction from '+target.alias+' failed: '+verdict.title);
assert(source()===expected&&limit.value==='0','Verification changed the source or search budget');
return {source:target.alias,sharedParent:parent?.alias||null,confirmed:true,searchSeconds:0}
"""


def main():
    with tempfile.TemporaryDirectory() as folder:
        test = Path(folder) / 'extraction.js'
        for fixture in (separate_files, independent_source):
            test.write_text('const expanded=' + json.dumps(fixture()) + ';\n' + PREVIEW)
            result = subprocess.run(
                [sys.executable, '-B', ROOT / 'tools/preview_test.py', EDITOR,
                 Path(folder) / (fixture.__name__ + '.png'), '1440', '900', test], timeout=90)
            if result.returncode:
                return result.returncode
    return 0


if __name__ == '__main__':
    sys.exit(main())
