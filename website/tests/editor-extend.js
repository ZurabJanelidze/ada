// Run with tests/editor_extend.py. Only the published editions are fixtures.
const get=id=>document.getElementById(id),q=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>get('stopCompute').disabled;
function draft(){
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
}
function upload(input,text){
 const dt=new DataTransfer();
 dt.items.add(new File([text],'Local.ada',{type:'text/plain'}));
 input.files=dt.files;
 return input.onchange({target:input})
}
const warning=()=>q('.extendPanel .importError')?.textContent;
async function pick(){
 get('file').click();
 const item=[...document.querySelectorAll('#pop button')].find(n=>n.textContent.includes('Extend a theory'));
 assert(item,'Missing File command');item.click();
 await until(()=>q('.extendPicker input[value="second"]')||q('#body .importError')?.textContent);
 assert(!q('#body .importError')?.textContent,q('#body .importError')?.textContent)
}
async function choose(id){
 q('.extendPicker input[value="'+id+'"]').click();q('.extendPicker .primary').click();
 await until(()=>q('.extendReview')||warning())
}
function preview(){return q('.extendPreview')?.textContent}
function target(number){
 const select=q('.extendReview select');
 select.value=number;select.dispatchEvent(new Event('change'));
 assert(!warning(),warning())
}
async function insertAndCheck(){
 const expected=preview();
 q('.extendReview .primary').click();
 await until(()=>!get('dialog').open||warning());
 assert(!get('dialog').open,warning());
 await until(()=>draft().source.includes(expected));
 assert(!draft().imports?.length,'The extension created an import');
 assert(!/^Axiom\b/m.test(draft().source),'The extension added an axiom');
 get('run').click();await until(idle,30000);await wait(200);
 assert(/^-*c-*$/.test(draft().proofs?.codes),get('checkStatus').textContent+' '+
   [...document.querySelectorAll('.diagnostic')].map(n=>n.textContent).join(' '));
}
await until(()=>q('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
 if(get(id).getAttribute('aria-checked')==='true')get(id).click()
}
// The destination already uses names belonging to the source theory.
const before='Theory 7 (Application).\nFormulators 7.1. P(), a.';
await upload(get('upload'),before);
await until(()=>idle()&&draft()?.source===before);
await pick();
assert(!q('.extendPicker input[value="first"]'),'Earlier editions should be opt-in');
assert(q('.extendPicker .primary').disabled,'A source should be required');
await choose('derived');
assert(warning()?.includes('prerequisites'),'Accepted a publication with parents');
q('.extendPicker input[type=checkbox]').click();
await choose('first');
assert(q('.extendReview'),warning());
assert(q('.extendReview select').value==='1.5','Expected the last theorem by default');
assert(preview().includes('[first] 1.5')&&preview().includes('Earlier v1'),'Wrong edition');
assert(q('.extendReview code').textContent.includes('P()'),'Used the latest source instead of the chosen edition');
target('1.4');
const name=q('.extendReview input');name.value='Application lemma';name.dispatchEvent(new Event('input'));
await until(()=>!q('.extendReview .primary').disabled);
assert(draft().source===before,'Preview changed the manuscript');
assert(preview().includes('[first] 1.4')&&preview().includes('Theorem 7.2 (Application lemma).'),preview());
await insertAndCheck();
await pick();
const local=JSON.parse(get('library-editions').textContent).second.raw;
upload(q('.extendPicker input[type=file]'),local);
await until(()=>q('.extendReview')||warning());
assert(preview()?.includes('Theorem 7.3'),warning()||preview());
// Simulate a document edit while the modal remains open.
get('undo').click();await until(()=>draft().source===before);
q('.extendReview .primary').click();await until(()=>warning());
assert(warning().includes('changed')&&draft().source===before,'Stale preview was inserted');
get('close').click();
await pick();
upload(q('.extendPicker input[type=file]'),local);
await until(()=>q('.extendReview')||warning());
target('all');
assert(preview().includes('Local extension')&&preview().includes(' and '),preview());
await insertAndCheck();
get('undo').click();await until(()=>draft().source===before);
// The only valid insertion point in a completed theory precedes its closing QED.
const closed=before+'\nQED.\n# footer';
await upload(get('upload'),closed);
await until(()=>idle()&&draft()?.source===closed);
await pick();await choose('second');
const finalPreview=preview();
await insertAndCheck();
assert(draft().source===before+'\n\n'+finalPreview+'\n\nQED.\n# footer','Changed the closing lines');
return {exactEdition:true,wholeTheory:true,localFile:true,staleGuard:true,undo:true,closedTheory:true,verified:3};
