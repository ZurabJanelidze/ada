// Extend a local draft from a self-contained .ada file, without catalogue access.
const q=s=>document.querySelector(s);
const assert=(ok,note)=>{if(!ok)throw Error(note+' '+q('.importError')?.textContent)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
async function upload(input,text){
 const dt=new DataTransfer();
 dt.items.add(new File([text],'Local.ada',{type:'text/plain'}));input.files=dt.files;
 await input.onchange({target:input})
}
const before='Theory 7 (Application).\nFormulators 7.1. P(), a.';
await upload(q('#upload'),before);
q('#file').click();
[...document.querySelectorAll('#pop button')].find(n=>n.textContent.includes('Extend a theory')).click();
await upload(q('.extendPicker input[type=file]'),'Theory 1 (Base).\nFormulators 1.1. P(), a.\nAxiom 1.2. P(a).\nTheorem 1.3. P(a).\nConclude P(a). QED.');
await until(()=>q('.extendReview')||q('.importError')?.textContent);
const text=q('.extendPreview')?.textContent;
assert(text?.includes('Theorem 7.2 (Extension of Local).'),'No extension preview');
assert(view.state.doc.toString()===before,'Preview edited draft');
q('.extendReview .primary').click();
await until(()=>!q('#dialog').open);
assert(view.state.doc.toString().includes(text),'Insertion differs from preview');
q('#run').click();await until(idle,30000);
assert(q('#editor .proofBadge')?.dataset.state==='confirmed','Unconfirmed extension');
q('#undo').click();
await until(()=>view.state.doc.toString()===before);
return {extended:true,confirmed:true,undo:true}
