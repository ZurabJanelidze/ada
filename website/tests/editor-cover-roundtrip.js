// Verify the cover while opening, downloading, reopening and exporting a manuscript.
const get=s=>document.querySelector(s), click=id=>get('#'+id).click();
const idle=()=>get('#stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const cover=text=>JSON.parse(text.split('\n').find(l=>l.startsWith('// @cover v1 ')).slice(13));
const raw='// @cover v1 {"title":"Sample","author":"Example","address":"Example","abstract":"A note.","msc":"00A00","acknowledgements":"Credit for the discussion."}\nTheory 1 (Sample).\n';
const expected=cover(raw).acknowledgements;
await until(()=>get('.cm-content')&&idle());
if(get('#autoRecheck').getAttribute('aria-checked')==='true')click('autoRecheck');
async function openFile(text){
 const tr=new DataTransfer(),input=get('#upload');
 tr.items.add(new File([text],'Test.ada',{type:'text/plain'}));input.files=tr.files;
 await input.onchange({target:input});await until(idle,60000);
 click('editCover');
 assert([...document.querySelectorAll('#dialog textarea')].some(e=>e.value===expected),'Missing cover credits');
 click('close')
}
let files={};
const original=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){
 files[this.download.split('.').pop()]=fetch(this.href).then(r=>r.arrayBuffer())
};
try{
 await openFile(raw);
 const download=async()=>{
  delete files.ada;click('file');[...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
  await until(()=>files.ada);
  return new TextDecoder().decode(await files.ada)
 };
 const first=await download();
 assert(cover(first).acknowledgements===expected,'Lost acknowledgements');
 await openFile(first);
 const again=await download();
 assert(cover(again).acknowledgements===expected,'Lost credits after reopening');
 const history=t=>t.split('\n').find(l=>l.startsWith('// @proofs v1 '));
 assert(history(again)===history(first),'History changed after reopening');
 click('exportLatex');await until(()=>files.tex);
 const tex=new TextDecoder().decode(await files.tex);
 assert(tex.includes('\\begin{adaacknowledgements}')&&tex.includes(expected.slice(0,18)),'Missing credits in TeX');
 click('exportPDF');await until(()=>files.pdf||get('.importError'),80000);
 assert(files.pdf,get('.importError')?.innerText||'PDF failed');
 const bytes=new Uint8Array(await files.pdf);
 assert(new TextDecoder().decode(bytes.slice(0,5))==='%PDF-','Bad PDF');
 return {first:first.length,again:again.length,pdf:bytes.length,tex:tex.length,cover:cover(again),proofs:!!history(again)}
}finally{HTMLAnchorElement.prototype.click=original}
