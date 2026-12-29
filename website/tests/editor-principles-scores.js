// Run with tools/preview_test.py against the editor. The first three
// Principles proofs exercise a written citation with no replay metadata,
// a dependent result and an independent result.
const id=name=>document.getElementById(name),q=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>id('stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')id(key).click();
const original=[
 'Theory 1 (Principles).',
 '# Equality.',
 'Theorem (reflexivity of equality) 1.1. For any x we have x = x.',
 'Let x be arbitrary.',
 '# A comment inside a proof.',
 'Assume we are given F(x). Conclude F(x) by citation. We have shown x = x. We have shown that for any x, we have x = x. QED.',
 'Theorem (symmetry of equality) 1.2. For any x, y if x = y then y = x.',
 '[1.2.1] Assume we are given x=y. Conclude by Theorem 1.1 with x: x=x. Conclude by [1.2.1] with (t) ↦ (t = x): y = x. QED.',
 'Theorem (transitivity of equality) 1.3. For any x, y, z if x = y, y = z then x = z.',
 '[1.3.1] Let x, y, z be such that x = y, y = z. Conclude by [1.3.1]#5 with [F[]][F[x]]:[F[]]: x = z. We have shown that for any x, y, z, if x = y and y = z then x = z. QED.'
].join('\n');
async function load(raw){
 const transfer=new DataTransfer(),input=id('upload');
 transfer.items.add(new File([raw],'Test.ada',{type:'text/plain'}));
 input.files=transfer.files;await input.onchange({target:input});await until(idle);
 const mode=id('languageMode');mode.value='source';mode.dispatchEvent(new Event('change'))
}
async function download(){
 let file;
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   id('file').click();[...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
async function chart(){
 id('theoryMenu').click();id('theoryComplexity').click();
 await until(()=>id('am-chart')?.open&&id('am-class-confirm')&&!id('am-chart-total').textContent.includes('Measuring'),30000);
 const list=[...document.querySelectorAll('#am-chart tbody tr')];
 return [1,2,3].map(i=>{
   const row=list.find(r=>r.cells[1].textContent.includes('1.'+i+' '));
   return [...row.cells].slice(2,4).map(c=>c.textContent==='Unscored'?c.textContent:c.title||c.textContent).join('/')
 }).join()
}
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const workers=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(request,...rest){
 if(request.plan?.stepUses)workers.push(this);
 return post.call(this,request,...rest)
};
try{
 await load(original);
 const expected='0.27/0.27,0.45/0.72,0.56/0.56';
 assert(await chart()===expected,'A written citation or its dependent did not measure');
 for(const [i,value] of ['0.30','0.50','0.60'].entries()){
   const field=id('am-class-cut-'+i);field.value=value;field.dispatchEvent(new Event('input'))
 }
 id('am-class-confirm').click();
 await until(()=>!id('am-chart')?.open&&cm.textContent.includes('Observation (reflexivity'));
 function abridged(){
   assert(!cm.textContent.includes('by citation')&&!cm.textContent.includes('with x: x=x')&&
     cm.textContent.includes('Lemma (symmetry')&&cm.textContent.includes('Proposition (transitivity'),
     'Classification or omission changed '+cm.textContent)
 }
 abridged();
 const edit=(from,to,insert)=>view.dispatch({changes:{from,to,insert},userEvent:'input.type',selection:{anchor:0}});
 const note=view.state.doc.line(2);
 edit(note.to,note.to,' Revised.');
 assert(await chart()===expected,'Comment edit affected scores');id('am-chart-close').click();
 const start=view.state.doc.line(2).from;
 edit(start,start,'# Extra note.\n');
 assert(await chart()===expected,'Moved claims or citations lost scores');id('am-chart-close').click();
 await wait(600);abridged();
 assert(workers.length===1,'Remeasured unchanged commands');
 const saved=await download();
 const display=JSON.parse(saved.match(/^\/\/ @displays v1 (.*)$/m)[1]);
 assert(display.depthClasses.classes==='012'&&display.observationUses.steps.some(([step,stamp])=>
    step.startsWith('9.')&&stamp==='1.1'),'Saved omission addresses did not move');
 const at=view.state.doc.toString().indexOf('Conclude F(x) by citation');
 edit(at,at+'Conclude F(x) by citation'.length,'Conclude F(y) by citation');
 const broken=await chart();
 assert(broken==='Unscored/Unscored,Unscored/Unscored,0.56/0.56','Incorrect scores for missing premise '+broken);
 id('am-chart-close').click();
 edit(at,at+'Conclude F(y) by citation'.length,'Conclude F(x) by citation');
 assert(await chart()===expected,'Recovered proof still pending');id('am-chart-close').click();
 assert(workers.length===3&&new Set(workers).size===1,'Warm reader was not reused');
 await load(saved);assert(await chart()===expected,'Reopened scores changed');id('am-chart-close').click();
 abridged();
 assert(workers.length===4&&workers.at(-1)!==workers[0],'Reused a worker across manuscripts');
 assert(saved.endsWith(view.state.doc.toString()),'Presentation changed the source');
 return {scores:expected,comments:true,invalidCitationRejected:true,reopened:true}
}finally{Worker.prototype.postMessage=post}
