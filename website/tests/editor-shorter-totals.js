// Run with tools/preview_test.py and a fresh editor. The counts belong to
// the selected proofs, independent of the number of worker replies.
const id=name=>document.getElementById(name),idle=()=>id('stopCompute').disabled;
const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
const badge=()=>document.querySelector('#editor .proofBadge');
const counts=()=>['lensProofsFound','lensProofsShortened','lensStepsGenerated']
 .map(name=>id(name).dataset.count).join();
function draft(){
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
}
function set(name,value){
 const field=id(name);
 assert(field&&!field.disabled,'Disabled '+name);
 field.value=value;
 for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
}
function toggle(name,enabled){
 if(id(name).getAttribute('aria-checked')!==String(enabled))id(name).click()
}
async function open(title,all){
 const lines=[
   'Theory 1 ('+title+').',
   'Formulators 1.1. P(), Q(), R(), a, b.',
   'Axiom 1.2. P(a).',
   'Axiom 1.3. P(b).',
   'Axiom 1.4. For any x, if P(x) then Q(x).',
   'Axiom 1.5. For any x, if P(x) then R(x).',
   'Theorem 1.6. Q(a), R(b), P(a).'
 ];
 if(all)lines.push('Theorem 1.7. Q(b).','Theorem 1.8. R(a).');
 const transfer=new DataTransfer(),input=id('upload');
 transfer.items.add(new File([lines.join('\n')],title+'.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&badge()?.dataset.state==='missing'&&draft().source===lines.join('\n'))
}
function verify(found,steps){
 const expected=[found,0,steps].join(),record=draft(),strategies=record.proofs?.strategies;
 const saved=id('lensStepsSaved');
 assert(saved.parentElement.hidden&&saved.dataset.count==='0','Ordinary search exposed saved deductions');
 assert(counts()===expected,'Expected '+expected+' in the proof viewer, got '+counts()+' for '+record.title);
 assert(record.source.match(/\bQED\./g)?.length===found&&strategies?.length===found&&
        strategies.reduce((sum,s)=>sum+s.deductions,0)===steps,
        'Counts disagree with the saved proofs and certificates for '+record.title)
}
await until(()=>badge()&&id('lensTotals')&&idle()&&!id('editorSplash'));
toggle('autoRecheck',false);
if(id('proofKernel').value!=='60')set('proofKernel','60');
set('limit',45);
// Both engines prove exactly the same statement. An explicit restatement
// contributes no deduction, and both parts of a simultaneous rewrite count as one.
for(const [engine,n,check] of [['leo',2,true],['tess',1,false]]){
 await open('Single '+engine,false);
 toggle('checkAfterSearch',check);
 set('searchEngine',engine);
 badge().click();
 await until(()=>idle()&&draft().source.includes('QED.'),30000);
 verify(1,n);
 assert(badge().dataset.state===(check?'confirmed':'unchecked'),'Check-after-search setting lost');
 assert(draft().source.includes(' and by ')===(engine==='tess'),'Unexpected proof for '+engine)
}

const send=Worker.prototype.postMessage;
let release,probes,reused;
Worker.prototype.postMessage=function(p,...rest){
 if(p.probeAt!=null)probes++;
 if(typeof p.id==='number'&&p.batchPartial&&p.searchLines?.length){
   if(!release){
     // Let the helper insert both later proofs before the first can finish.
     release=()=>send.call(this,p,...rest);
     return
   }
   if(p.replayLines?.[p.searchLines[0]]?.length)reused++
 }
 return send.call(this,p,...rest)
};
try{
 set('parallelSearches',2);
 set('sameProofSearches',1);
 set('searchEngine','leo');
 set('streamEngine2','anna');
 for(const check of [true,false]){
   await open(check?'Checked':'Deferred',true);
   toggle('checkAfterSearch',check);
   release=null;probes=reused=0;
   id('computeAllProofs').click();
   await until(()=>release||idle(),20000);
   assert(release&&!idle(),'Did not intercept the lead worker');
   await until(()=>draft().source.match(/\bQED\./g)?.length===2||idle(),30000);
   assert(probes===2&&!idle(),'The two later goals did not finish first');
   verify(2,2);
   release();
   await until(idle,30000);
   assert(reused===2,'Expected the lead to replay both helper proofs');
   verify(3,4);
   assert(draft().proofs.codes.endsWith('ccc')===check,'Unexpected final verification state')
 }
 return {single:{leo:2,tess:1},parallel:{proofs:3,steps:4,helperReplays:reused},deferred:true}
}finally{Worker.prototype.postMessage=send}
