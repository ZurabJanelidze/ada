"""Run with /opt/anaconda3/bin/python -B tests/editor_argument_persistence.py."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile


ROOT = Path(__file__).resolve().parents[1]
EDITOR = os.getenv('EDITOR65', ROOT / 'public/editor/index.html')


TEST = r"""
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const idle=()=>q('#stopCompute')?.disabled;
const states=()=>all('.nbVerdict').map(b=>b.dataset.state);
const assert=(ok,msg)=>{if(!ok)throw Error(msg+' ('+states()+')')};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),45000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const picker=q('#proofKernel'),mode=q('#languageMode'),upload=q('#upload');
assert(picker.value==='65','Expected ADA 65');
const header='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
const mixed=[
 'Theory (Results).','Formulators 1. P(), Q(), a.',
 'Section (Premises).','Subsection (Consequences).','Axiom A1.1. P(a).',
 'Argument A1.2.','Proof. Conclude P(a) as in Axiom A1.1. QED.',
 'Argument A1.3.','Proof. Conclude P(a) as in Argument A1.2. QED.',
 'Argument A1.4.','Proof. Assume nothing. Conclude nothing by citation. QED.',
 'Theorem A1.5. [:].','Proof of Theorem A1.5 is given by Argument A1.4.'
].join('\n');
const single=['Theory (Alone).','Section (First).','Subsection (One).',
 'Argument A1.1.','Proof. Assume nothing. Conclude nothing by citation. QED.'].join('\n');
async function open(file,count){
 const files=new DataTransfer();
 files.items.add(new File([file],'Arguments.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>idle()&&states().length===count)
}
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 try{
   HTMLAnchorElement.prototype.click=function(){
     if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
     else click.call(this)
   };
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
const confirmed=s=>s==='confirmed';
if(!saved){
 await open(header+mixed,4);
 q('#run').click();
 await until(()=>idle()&&states().length===4&&states().every(confirmed),30000);
 const results=await download();
 await open(header+single,1);
 q('.nbVerdict').click();
 await until(()=>idle()&&confirmed(states()[0]),30000);
 const alone=await download();
 assert(results.endsWith(mixed)&&alone.endsWith(single),'Checking changed manuscript text');
 await open(header+'Argument 1.\nProof. Suppose that x, P(x). Thus P(x). QED.',1);
 q('.nbVerdict').click();
 await until(()=>idle()&&confirmed(states()[0]),30000);
 return {results,alone,root:await download()}
}
// In the clean profile no worker check can account for any restored badge.
const post=Worker.prototype.postMessage,jobs=[];
Worker.prototype.postMessage=function(p,...rest){
 if(typeof p?.id==='number'&&p.lines)jobs.push(p.id);
 return post.call(this,p,...rest)
};
try{
 await open(saved.results,4);
 const restored=states();
 // Restored checks must still depend on the axiom during live edits.
 const before='Axiom A1.1. P(a).',after='Axiom A1.1. Q(a).';
 async function editAxiom(insert,length){
   const from=view.state.doc.toString().indexOf(before);
   assert(from>=0,'Missing axiom in the reopened document');
   view.dispatch({changes:{from,to:from+length,insert},userEvent:'input.notebook'});
   await wait(350)
 }
 await editAxiom('# Context for these arguments.\n',0);
 assert(states().join()===restored.join(),'A comment cleared saved confirmations');
 await editAxiom(after,before.length);
 const invalidated=()=>states().length===4&&!states().slice(0,2).some(confirmed);
 assert(invalidated(),'Editing the axiom left dependent arguments confirmed');
 await open(saved.alone,1);
 const alone=states()[0];
 await open(saved.root,1);
 assert(confirmed(states()[0]),'An argument outside a theory lost its confirmation');
 await open(saved.root.replace('Thus P(x).','Thus Q(x).'),1);
 assert(!confirmed(states()[0]),'An edited argument retained a previous confirmation');
 // An invalid argument record must not damage the separate theorem verdict.
 const malformed=saved.results.replace(/^\/\/ @proofs v1 (.+)$/m,(_,data)=>{
   const record=JSON.parse(data);
   record.argumentMarks={entries:[null],seal:'broken'};
   return '// @proofs v1 '+JSON.stringify(record)
 });
 await open(malformed,4);
 assert(invalidated()&&states().slice(2).every(confirmed),'Malformed marks affected saved verdicts');
 await open(header+single,1);
 assert(!confirmed(states()[0]),'An unchecked copy borrowed an earlier verdict');
 await open(saved.results.replace(before,after),4);
 assert(invalidated(),'Opening an altered axiom left dependent arguments confirmed');
 picker.value='64';picker.dispatchEvent(new Event('change',{bubbles:true}));
 await open(saved.alone,1);
 assert(picker.value==='64'&&!confirmed(states()[0]),'ADA 64 used an ADA 65 confirmation');
 picker.value='65';picker.dispatchEvent(new Event('change',{bubbles:true}));
 await until(()=>idle()&&confirmed(states()[0]),3000);
 assert(!jobs.length,'Reopening launched verification');
 assert(restored.every(confirmed)&&confirmed(alone),
   'Saved verdicts did not survive. Mixed theory '+restored+', argument-only theory '+alone);
 return {restored:true,argumentOnly:true,comment:true,dependency:true,malformed:true,kernel:true}
}finally{Worker.prototype.postMessage=post}
"""


def main():
    # Use different Chromium processes so the saved file is the only state shared.
    with tempfile.TemporaryDirectory() as folder:
        script = Path(folder) / 'arguments.js'
        saved = None
        for stage in ('save', 'reopen'):
            script.write_text('const saved=' + json.dumps(saved) + ';\n' + TEST)
            run = subprocess.run([sys.executable, '-B', ROOT / 'tools/preview_test.py',
                                  EDITOR, Path(folder) / f'{stage}.png', '1440', '900', script],
                                 text=True, stdout=subprocess.PIPE, timeout=90)
            if run.returncode:
                print(run.stdout)
                return run.returncode
            saved = json.loads(run.stdout)
        print(saved)


if __name__ == '__main__':
    sys.exit(main())
