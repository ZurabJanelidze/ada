// Run with TIMEOUT=300000 and tools/preview_test.py against a fresh editor.
// The independent proofs of 1.11 and 1.12 each cost 0.06² = 0.0036.
// A one-step proof of 1.11 via 1.10 wins only after 1.10 is revised
// (0.0048 → 0.0032). The one-step proof of 1.12 via 1.11 still costs
// 0.0048 and must be discarded even though its proof expression is smaller.
// The complexity-only pass should consequently offer all three changes.
const id=name=>document.getElementById(name), q=selector=>document.querySelector(selector);
const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
const idle=()=>id('stopCompute').disabled;
function set(name,value){
 const field=id(name);
 assert(field&&!field.disabled,'Disabled '+name);
 field.value=value;
 for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
}
function draft(){
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
}
const original=[
 'Theory 1 (Revision).',
 'Formulators 1.1. P(), Q(), R(), S(), T(), U(), a.',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if Q(x) then R(x).',
 'Axiom 1.5. For any x, if R(x) then T(x).',
 'Axiom 1.6. For any x, if P(x) then S(x).',
 'Axiom 1.7. For any x, if S(x) then R(x).',
 'Axiom 1.8. For any x, if P(x) then U(x).',
 'Axiom 1.9. For any x, if U(x) then T(x).',
 'Theorem 1.10. Q(a).',
 'Conclude P(a).',
 'Conclude by Axiom 1.3 with a: Q(a).',
 'Conclude Q(a). QED.',
 'Theorem 1.11. R(a).',
 'Conclude by Axiom 1.6 with a: S(a). Conclude by Axiom 1.7 with a: R(a). QED.',
 'Theorem 1.12. T(a).',
 'Conclude by Axiom 1.8 with a: U(a). Conclude by Axiom 1.9 with a: T(a). QED.'
].join('\n');
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')id(key).click();
if(id('proofKernel').value!=='60')set('proofKernel','60');
const cm=q('.cm-content');
const view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const input=id('upload'),transfer=new DataTransfer();
transfer.items.add(new File([original],'Revision.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(()=>idle()&&source()===original);
set('searchEngine','leo');
async function replay(){
 set('limit',0);
 id('run').click();
 await until(idle,30000);
 const states=[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state);
 assert(states.join()==='confirmed,confirmed,confirmed','Independent replay failed '+states.join());
 set('limit',30)
}
const revised=original
 .replace('Conclude P(a).\n','')
 .replace('Conclude Q(a). QED.','QED.')
 .replace('Conclude by Axiom 1.6 with a: S(a). Conclude by Axiom 1.7 with a: R(a). QED.',
          'Conclude by Axiom 1.4 with a: R(a). QED.');
const expectedBefore=['0.08/0.08/0.0064','0.06/0.06/0.0036','0.06/0.06/0.0036'];
const expectedAfter=['0.04/0.04/0.0016','0.04/0.08/0.0032','0.06/0.06/0.0036'];
async function measure(expected){
 id('theoryMenu').click();
 id('theoryComplexity').click();
 await until(()=>id('am-chart')?.open&&!id('am-chart-total').textContent.includes('Measuring'),30000);
 q('#am-chart [data-metric=substantialityUnits]').click();
 const rows=[...q('#am-chart tbody').rows];
 const scores=expected.map((_,i)=>{
   const row=rows.find(r=>r.cells[1].textContent==='Theorem 1.'+(10+i));
   return [...row.cells].slice(2,5).map(c=>c.title||c.textContent).join('/')
 });
 id('am-chart-close').click();
 assert(scores.join()===expected.join(),'Wrong proof complexity, depth or substantiality '+scores.join());
}
const engines=[...id('searchEngine').options].filter(o=>!o.disabled).map(o=>o.value).sort();
const searches=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
 if(String(packet.id).startsWith('compare-')&&packet.seconds>0&&packet.searchLines?.length)
   searches.push({engine:packet.searchEngine,lines:packet.searchLines});
 return post.call(this,packet,...args)
};
async function review(metric='Substantiality'){
 const before=source();
 searches.length=0;
 // Starting at the last claim must still search the entire theory in order.
 view.dispatch({selection:{anchor:before.indexOf('Theorem 1.12')}});
 if(id('proofOptionsPanel').hidden)id('proofOptions').click();
 const control=q('#proofOptionsPanel #reviseAllProofs:enabled');
 assert(control,'Missing Revise all proofs control');
 control.click();
 await until(()=>id('dialog').open&&id('startRevision'));
 const product=id('reviseSubstantiality'),complexity=id('reviseComplexity');
 assert(product?.checked&&complexity&&!complexity.checked&&!searches.length,
   'Expected a choice before search with Substantiality selected');
 if(metric==='Proof complexity')complexity.click();
 assert((metric==='Proof complexity')===complexity.checked&&complexity.checked!==product.checked,
   'Cannot select '+metric);
 id('startRevision').click();
 await until(()=>idle()&&id('dialog').open&&id('shorterSummary'),90000);
 const report=id('dialog').innerText;
 assert(source()===before&&draft().source===before,'Review edited the manuscript');
 assert(id('shorterSummary').textContent.toLowerCase().includes(metric.toLowerCase()),
   'Review should identify '+metric+' '+report);
 assert(engines.length>1&&searches.length===3*engines.length,'Expected all engines on all three goals '+report);
 let previous=0;
 for(let i=0;i<3;i++){
   const jobs=searches.slice(i*engines.length,(i+1)*engines.length);
   const line=jobs[0].lines[0],address=Number(String(line).split('.')[0]);
   assert(address>previous&&jobs.every(job=>job.lines.length===1&&job.lines[0]===line)&&
          jobs.map(job=>job.engine).sort().join()===engines.join(),
          'Unexpected goal or engine order '+JSON.stringify(searches));
   previous=address;
 }
 assert(id('searchEngine').value==='leo','Revision changed the selected engine');
 return report
}
try{
 await replay();
 await measure(expectedBefore);
 const report=await review();
 assert(q('#applyShorter:enabled')&&report.includes('1.10')&&report.includes('1.11')&&
        report.includes('0.0016')&&report.includes('0.0032'),'Missing strict improvements '+report);
 id('applyShorter').click();
 await until(()=>idle()&&!id('dialog').open&&source()!==original&&draft().source===source(),30000);
 assert(source()===revised,'Wrong revised text or unrelated edit '+source());
 await replay();
 await measure(expectedAfter);
 const repeat=await review();
 assert(!id('applyShorter')&&id('cancelShorter'),'Tie or worse alternative offered '+repeat);
 id('cancelShorter').click();
 await until(()=>!id('dialog').open);
 id('undo').click();
 await until(()=>idle()&&source()===original&&draft().source===original);
 await replay();
 const byComplexity=await review('Proof complexity');
 assert(q('#applyShorter:enabled')&&['1.10','1.11','1.12'].every(n=>byComplexity.includes('Theorem '+n)),
   'Complexity should also select the smaller proof of 1.12 '+byComplexity);
 id('cancelShorter').click();
 await until(()=>idle()&&!id('dialog').open);
 assert(source()===original&&draft().source===original,'Cancellation changed the manuscript');
 await measure(expectedBefore);
 return {proofs:3,engines:engines.length,improved:2,kept:1,undo:true,complexityOffered:3,cancelled:true}
}finally{
 Worker.prototype.postMessage=post
}
