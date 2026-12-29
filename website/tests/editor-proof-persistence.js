// Run with tools/preview_test.py against either editor. Obtain genuine
// confirmations, then make edits only to copies of the downloaded file.
// The citation chain is 1.4 -> 1.5 -> 1.7. Theorem 1.6 is independent.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const idle=()=>q('#stopCompute')?.disabled;
const states=()=>all('.nbVerdict').map(n=>n.dataset.state).join();
const assert=(ok,why)=>{if(!ok)throw Error(why+' ('+states()+')')};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const mode=q('#languageMode'),upload=q('#upload'),picker=q('#proofKernel');
const source=[
 'Theory 1 (Persistence).',
 'Formulators 1.1. a, P(), Q().',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. For any t, if P(t) then Q(t).',
 'Theorem 1.4. Q(a).',
 'Proof. Conclude by Axiom 1.3 with a: Q(a).',
 'Conclude Q(a). QED.',
 'Theorem 1.5. Q(a).',
 'Proof. Conclude as in Theorem 1.4. QED.',
 'Theorem 1.6. P(a).',
 'Proof. Conclude as in Axiom 1.2. QED.',
 'Theorem 1.7. Q(a).',
 'Proof. Conclude as in Theorem 1.5. QED.'
].join('\n');
async function open(raw){
 const files=new DataTransfer();
 files.items.add(new File([raw],'Persistence.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>all('.nbVerdict').length===4&&all('.nbProofStart').length===4,30000)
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
async function useKernel(n){
 picker.value=n;picker.dispatchEvent(new Event('change',{bubbles:true}));
 await until(idle);
 assert(picker.value===n,'Could not select kernel '+n)
}
const log=/^\/\/ @proofs v1 (.+)$/m;
function record(file){
 const match=file.match(log);
 assert(match,'Missing proof record');
 return JSON.parse(match[1])
}
async function expect(stage,visible,onDisk=visible){
 const names={c:'confirmed',r:'review',d:'dependent'};
 const expected=[...visible].map(c=>names[c]).join();
 await until(()=>states()===expected,5000);
 const copy=await download();
 const proof=record(copy);
 assert(proof.codes==='----'+onDisk,stage+' saved the wrong codes '+proof.codes);
 assert(states()===expected,stage+' changed status while saving');
 return copy
}
assert(picker.value==='61','Start in a fresh profile under kernel 61');
await open('// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source);
q('#run').click();await until(idle,30000);
const saved=await expect('Run','cccc'),proof=record(saved);
assert(saved.endsWith(source),'Run changed the manuscript');
assert(proof.paperKeys?.length===proof.keys.length&&proof.paperSeal&&proof.paperSource,'No per-proof index');
const jobs=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(p,...args){
 if(typeof p?.id==='number'&&p.lines||p?.type==='leo-clauses')jobs.push(p.id??p.type);
 return post.call(this,p,...args)
};
try{
 await useKernel('60');
 await open(saved);
 const retained=await expect('Different kernel','rrrr','cccc');
 assert(q('#checkStatus').textContent.includes('Saved under ADA 61'),'Missing saved kernel explanation');
 assert(record(retained).checkContext===proof.checkContext,'Save replaced the original kernel');
 await useKernel('61');await expect('Original kernel','cccc');
 await open(retained);await expect('Reopening the copy saved under 60','cccc');

 // Older exports can still be bound to their exact writer snapshot.
 const display=JSON.parse(saved.match(/^\/\/ @displays v1 (.+)$/m)[1]);
 assert(display.writerProofs?.confirmed.length===4,'Missing writer snapshot');
 const {paperSource,paperKeys,paperSeal,...older}=proof;
 await open(saved.replace(log,()=>'// @proofs v1 '+JSON.stringify(older)));
 await expect('Writer snapshot','cccc');

 const before=source.split('\n')[4];
 await open(saved.replace(before,'# A comment before the first statement.\n'+before));
 await expect('Inserted comment','cccc');
 await open(saved.replace('Conclude Q(a). QED.','Conclude Q(a). Conclude Q(a). QED.'));
 const changed=await expect('Edited proof','rdcd');
 await open(changed);await expect('Reopening the edited proof','rdcd');
 await open(saved.replace(before,'Theorem 1.4. P(a) and Q(a).'));
 await expect('Edited statement','rrcr');
 await open(saved);await expect('Restored original','cccc');
 assert(!jobs.length,'Opening started a read or check '+jobs);
 return {kernel:true,writerSnapshot:true,comment:true,proof:'rdcd',statement:'rrcr',jobs:jobs.length}
}finally{Worker.prototype.postMessage=post}
