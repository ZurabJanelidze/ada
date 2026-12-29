// Run with tools/preview_test.py. Write a complete argument without a
// theorem, then ask for its first check from the argument heading.
const q=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType');
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const paired=()=>['.nbProofStart','.nbProofSquare'].every(s=>document.querySelectorAll('.nbPaper '+s).length===1);
const verdict=()=>q('.nbRight[data-line="1"] .nbVerdict');
const all=s=>[...document.querySelectorAll(s)],mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbPaper'));
all('button').find(n=>n.textContent==='New').click();
await until(()=>focused(1)&&source()==='');
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost typing focus at '+c+' in '+source())
}
function press(key){
 const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
 field().dispatchEvent(event);
 assert(event.defaultPrevented,'Notebook did not handle '+key)
}
const jobs=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 if(packet?.type==='leo-clauses'||packet?.id==='structure'||packet?.id==='languages'||
    typeof packet?.id==='number'&&Array.isArray(packet.lines))
   jobs.push(packet.type||packet.id);
 return post.call(this,packet,...rest)
};
try{
 type('Argument.');press('Enter');
 await until(()=>focused(2)&&paired());
 type('Suppose that x, P(x). Thus P(x). QED.');
 await until(()=>focused(3)&&paired());
 field().blur();
 await until(()=>!field()&&verdict());
 const written=source();
 assert(written.startsWith('Argument 1.\nProof. Suppose that x, P(x). Thus P(x). QED.'),'Wrong source '+written);
 const saved=await download();
 assert(saved.endsWith(written),'Download lost the argument');
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([saved],'Argument.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>paired()&&verdict());
 await wait(540);
 assert(!jobs.length,'Auto read '+jobs.join(', '));
 verdict().click();
 await until(()=>idle()&&verdict()?.dataset.state==='confirmed',20000);
 assert(source()===written&&paired(),'Check changed words or squares');
 const hit=q('.nbHit[data-line="2"]');
 hit.click();await until(()=>focused(2));
 const at=field().textContent.lastIndexOf('P(');
 getSelection().setBaseAndExtent(field().firstChild,at,field().firstChild,at+1);
 const count=jobs.length;
 type('Q');field().blur();
 await until(()=>verdict()?.dataset.state==='unchecked');
 await wait(420);
 assert(jobs.length===count,'Editing triggered another check');
 verdict().click();
 await until(()=>idle()&&verdict()?.dataset.state==='invalid',20000);
 assert(source().includes('Thus Q(x).'),'Rejected conclusion was altered');
 return {blank:true,plainHeading:true,prose:true,reopened:true,confirmed:true,invalidated:true,rejected:true}
}finally{
 Worker.prototype.postMessage=post
}
