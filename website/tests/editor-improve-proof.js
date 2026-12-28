// Run with TIMEOUT=180000 and tools/preview_test.py against a fresh editor.
// Both proofs of Q(a) have exactly one deduction. Only expression complexity
// distinguishes the two extra restatements in the original proof.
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
const direct='Conclude by Axiom 1.4 with a: Q(a).';
const longer='Conclude P(a). '+direct+' Conclude Q(a). QED.';
const original=[
 'Theory 1 (Improve).',
 'Formulators 1.1. P(), Q(), a, b.',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. P(b).',
 'Axiom 1.4. For any x, if P(x) then Q(x).',
 'Theorem 1.5. Q(a).',
 longer,
 'Theorem 1.6. Q(b).',
 'Conclude by Axiom 1.4 with b: Q(b). QED.'
].join('\n');
const improved=original.replace(longer,direct+' QED.');
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')id(key).click();
if(id('proofKernel').value!=='60')set('proofKernel','60');
const cm=q('.cm-content');
const view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const input=id('upload'),transfer=new DataTransfer();
transfer.items.add(new File([original],'Improve.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(()=>idle()&&source()===original);
set('searchEngine','leo');
async function replay(){
 set('limit',0);
 id('run').click();
 await until(idle,30000);
 const states=[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state);
 assert(states.join()==='confirmed,confirmed','Independent replay failed '+states.join());
 set('limit',30)
}
const searches=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
 if(String(packet.id).startsWith('compare-')&&packet.seconds>0&&packet.searchLines?.length){
   searches.push({engine:packet.searchEngine,lines:packet.searchLines})
 }
 return post.call(this,packet,...args)
};
async function review(at){
 const before=source();
 searches.length=0;
 view.dispatch({selection:{anchor:before.indexOf(at)}});
 if(id('proofOptionsPanel').hidden)id('proofOptions').click();
 assert(q('#improveProof:enabled'),'Missing Improve proof control');
 id('improveProof').click();
 await until(()=>idle()&&id('dialog').open&&id('shorterSummary'),60000);
 const report=id('dialog').innerText;
 assert(source()===before&&draft().source===before,'Review edited the manuscript');
 const engines=[...id('searchEngine').options].filter(o=>!o.disabled).map(o=>o.value);
 assert(engines.length>1&&engines.every(e=>searches.some(s=>s.engine===e)),
   'Expected the available engines to try the proof '+report);
 assert(searches.every(s=>s.lines.length===1&&s.lines[0]===searches[0].lines[0]),'Search ran on an unrelated goal');
 assert(id('searchEngine').value==='leo','Comparison changed the preferred engine');
 return report
}
try{
 await replay();
 const offered=await review('Conclude P(a)');
 assert(q('#applyShorter:enabled')&&id('shorterSummary').textContent.includes('0.08 → 0.04'),
   'Expected a smaller proof with the same deduction count '+offered);
 id('applyShorter').click();
 await until(()=>idle()&&!id('dialog').open&&source()!==original&&draft().source===source(),30000);
 assert(source()===improved,'Unexpected proof or change outside the selected proof '+source());
 await replay();
 assert(draft().proofs.strategies?.[0]?.deductions===1,'Complexity replaced the strategy deduction count');
 const tie=await review('Theorem 1.5');
 assert(!id('applyShorter')&&id('cancelShorter')&&tie.includes('0.04')&&tie.includes('unchanged'),
   'Expected to keep an equally complex proof '+tie);
 id('cancelShorter').click();
 await until(()=>!id('dialog').open);
 id('undo').click();
 await until(()=>idle()&&source()===original&&draft().source===original);
 await replay();
 return {before:0.08,after:0.04,engines:searches.length,tie:true,undo:true}
}finally{
 Worker.prototype.postMessage=post
}
