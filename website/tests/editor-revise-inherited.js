// Run with TIMEOUT=180000 and tools/preview_test.py against a fresh editor.
// The original local route costs 0.06² = 0.0036. The direct route uses Q(a)
// from Earlier and costs 0.04² = 0.0016. Adding Earlier's proof would give
// 0.04 × (0.04 + 0.08) = 0.0048 and incorrectly reject the revision.
const id=name=>document.getElementById(name),q=selector=>document.querySelector(selector);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>id('stopCompute').disabled;
function set(name,value){
 const field=id(name);
 field.value=value;
 for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
}
const parent={title:'Earlier',filename:'Earlier.ada',alias:'Earlier',inherited:true,parents:[],source:[
 'Theory 1 (Earlier).',
 'Formulators 1.1. P(), Q(), R(), S(), a.',
 'Axiom 1.2. P(a).',
 'Axiom 1.3. For any x, if P(x) then Q(x).',
 'Theorem 1.4. Q(a).',
 'Conclude P(a). Conclude by Axiom 1.3 with a: Q(a). Conclude Q(a). QED.'
].join('\n')};
const original=[
 'Theory 2 (Later).',
 'Axiom 2.1. For any x, if Q(x) then R(x).',
 'Axiom 2.2. For any x, if P(x) then S(x).',
 'Axiom 2.3. For any x, if S(x) then R(x).',
 'Theorem 2.4. R(a).',
 'Conclude by Axiom 2.2 with a: S(a). Conclude by Axiom 2.3 with a: R(a). QED.'
].join('\n');
const revised=original.slice(0,original.lastIndexOf('\n')+1)+'Conclude by Axiom 2.1 with a: R(a). QED.';
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
for(const name of ['autoRecheck','insertSteps'])if(id(name).getAttribute('aria-checked')==='true')id(name).click();
if(id('proofKernel').value!=='60')set('proofKernel','60');
const transfer=new DataTransfer(),input=id('upload');
transfer.items.add(new File(['// @imports '+JSON.stringify([parent])+'\n'+original],'Later.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
await until(()=>idle()&&source()===original);
async function check(expected){
 set('limit',0);
 id('run').click();
 await until(idle,30000);
 assert(q('#editor .proofBadge')?.dataset.state==='confirmed','Independent replay failed '+id('checkStatus').textContent);
 id('theoryMenu').click();
 id('theoryComplexity').click();
 await until(()=>id('am-chart')?.open&&!id('am-chart-total').textContent.includes('Measuring'),30000);
 q('#am-chart [data-metric=substantialityUnits]').click();
 const rows=q('#am-chart tbody').rows;
 assert(rows.length===4&&rows[0].cells[1].textContent==='Theorem 2.4','Expected only local declarations');
 const scores=[...rows[0].cells].slice(2,5).map(c=>c.title).join('/');
 assert(scores===expected,'Unexpected local complexity, depth and substantiality '+scores);
 id('am-chart-close').click();
 set('limit',30)
}
await check('0.06/0.06/0.0036');
const searches=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
 if(String(packet.id).startsWith('compare-')&&packet.seconds>0&&packet.searchLines?.length)
   searches.push(packet.searchEngine);
 return post.call(this,packet,...args)
};
try{
 if(id('proofOptionsPanel').hidden)id('proofOptions').click();
 id('reviseAllProofs').click();
 await until(()=>id('dialog').open&&id('startRevision'));
 assert(id('reviseSubstantiality').checked,'Substantiality should be selected');
 id('startRevision').click();
 await until(()=>idle()&&id('dialog').open&&id('shorterSummary'),90000);
 const report=id('dialog').innerText;
 const engines=[...id('searchEngine').options].filter(o=>!o.disabled).map(o=>o.value);
 assert(searches.sort().join()===engines.sort().join(),'Search only the one local proof '+searches);
 assert(q('#applyShorter:enabled')&&report.includes('Theorem 2.4')&&report.includes('0.0036 → 0.0016'),
   'Expected improvement using the inherited fact '+report);
 assert(source()===original,'Revision preview changed the draft');
 id('applyShorter').click();
 await until(()=>idle()&&!id('dialog').open&&source()!==original,30000);
 assert(source()===revised,'Expected one local step via Axiom 2.1 '+source());
 await check('0.04/0.04/0.0016');
 return {engines:searches.length,before:0.0036,after:0.0016}
}finally{
 Worker.prototype.postMessage=post
}
