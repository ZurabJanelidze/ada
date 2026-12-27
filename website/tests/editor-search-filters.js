// Run in a clean profile with tools/preview_test.py on the hosted editor build.
const id=n=>document.getElementById(n),assert=(ok,why)=>{if(!ok)throw Error(why)};
const checked=n=>id(n).getAttribute('aria-checked')==='true';
const idle=()=>id('stopCompute').disabled;
const badges=()=>[...document.querySelectorAll('#editor .proofBadge')];
const click=n=>id(n).click();
const choose=(name,value)=>{
 const input=id(name);
 assert(!input.disabled,name+' unavailable');
 input.value=value;
 for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
};
async function open(raw){
 const transfer=new DataTransfer(),input=id('upload');
 transfer.items.add(new File([raw],'Filters.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&badges()[0]?.dataset.state==='missing')
}
await until(()=>id('proofKernel')&&document.querySelector('.cm-content')&&idle());
const standard='standardSearch',saturated='saturatedSearch',uniform='uniformSearch';
const filters=[standard,saturated,uniform];
assert(!checked(standard)&&!checked(saturated)&&checked(uniform),'Changed search defaults');
assert(filters.every(key=>id(key).closest('#proofOptionsPanel')),'Missing Proof menu switches');
if(checked('autoRecheck'))click('autoRecheck');
click(uniform);
click(standard);
click(saturated);
assert(filters.every(checked)&&id(uniform).disabled,'Saturation should imply uniformity');
assert(['standard','saturated'].every(k=>localStorage.getItem('ada-proof-editor-'+k+'-search')==='true'),
 'Missing saved search preferences');
choose('proofKernel','55');
assert(!checked(standard)&&id(standard).disabled&&checked(saturated),'Legacy kernel switch');
choose('proofKernel','57');
assert(checked(standard)&&!id(standard).disabled,'Standard preference not restored');
choose('searchEngine','leo');
choose('limit',10);
const jobs=[],post=Worker.prototype.postMessage;
// Give the independent batch probe time to start even on a two-step proof.
let batch=false,release;
Worker.prototype.postMessage=function(p,...args){
 if(p.lines&&p.searchEngine&&p.seconds>0)jobs.push(p);
 if(batch&&p.searchLines?.length&&p.seconds>0){
   if(p.probeAt==null&&!release&&!jobs.some(job=>job.probeAt!=null)){
     release=()=>post.call(this,p,...args);
     return
   }
   if(p.probeAt!=null&&release){
     queueMicrotask(release);release=null
   }
 }
 return post.call(this,p,...args)
};
async function search(button,std,sat){
 jobs.length=0;
 button.click();
 assert(filters.every(key=>id(key).disabled),'Search preferences unlocked during run');
 await until(()=>jobs.length&&idle(),40000);
 assert(jobs.every(p=>p.standardSearch===std&&p.saturatedSearch===sat&&p.uniformSearch===sat),
   'Filter mismatch '+JSON.stringify(jobs.map(p=>[p.id,p.standardSearch,p.saturatedSearch,p.uniformSearch])))
}
try{
 await open(['Theory 1 (Arity).','Formulators 1.1. P(), M().','Axiom 1.2. M(P()).','Theorem 1.3. M(P()).'].join('\n'));
 await search(badges()[0],true,true);
 assert(badges()[0].dataset.state==='missing'&&id('checkStatus').textContent.includes('saturated goal'),
   'An unsaturated goal passed the filter. '+id('checkStatus').textContent);
 click(saturated);
 assert(!checked(uniform)&&!id(uniform).disabled&&checked(standard),'Independent preferences not restored');
 choose('parallelSearches',2);
 choose('streamEngine2','anna');
 await search(badges()[0],true,false);
 assert(jobs.filter(p=>p.cooperate?.whole).length>=2,'Missing same-goal workers');
 assert(badges()[0].dataset.state==='confirmed','Standard alone should permit unsaturated proofs');
 click(saturated);
 click(standard);
 assert(badges()[0].dataset.state==='confirmed','Filter changed an existing proof');
 await until(()=>window.adaCurrentStructure()?.structure==='U',30000);
 const counter=name=>id(name).querySelector('.badgeCount').textContent;
 assert(counter('nextUnbadged')==='0'&&counter('nextUnsaturatedProof')==='1'&&
   window.adaCurrentStructure()?.saturationBadge==='I0','An ADA-generated, standard, unsaturated proof went into the wrong selection');
 const generated=window.adaCurrentStructure().source;
 click('deleteUnsaturatedProofs');
 assert(id('dialog').open&&/1 proof will/.test(id('dialog').innerText),'Expected one generated proof to be removable');
 click('confirmDeleteUnsaturatedProofs');
 await until(()=>window.adaCurrentStructure()&&idle(),30000);
 assert(window.adaCurrentStructure().source===generated.split('\n').slice(0,4).join('\n')&&
   counter('nextUnsaturatedProof')==='0','Deletion removed the statement or left the generated proof behind');
 click('undo');
 await until(()=>window.adaCurrentStructure()?.source===generated&&idle(),30000);
 assert(counter('nextUnbadged')==='0'&&counter('nextUnsaturatedProof')==='1','Undo lost the generated proof or its badge');
 await open(['Theory 1 (Batch).','Formulators 1.1. P(), Q(), R(), a.',
   'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).','Axiom 1.4. For any x, if P(x) then R(x).',
   'Theorem 1.5. Q(a).','Theorem 1.6. R(a).'].join('\n'));
 choose('sameProofSearches',1);
 batch=true;
 await search(id('computeAllProofs'),false,true);
 batch=false;
 assert(jobs.some(p=>String(p.id).startsWith('parallel-')),'Missing parallel batch probe');
 assert(badges().length===2&&badges().every(b=>b.dataset.state==='confirmed'),'Batch did not confirm both proofs');
 click(standard);
 await until(()=>/^S\d+I[01]$/.test(window.adaCurrentStructure()?.saturationBadge),30000);
 assert(window.adaCurrentStructure().structure==='S','Expected both structural properties');
 click('proofOptions');
 await wait(120);
 const panel=id('proofOptionsPanel');
 assert(panel.clientWidth>=panel.scrollWidth-1,'Menu clips switches');
 return {switches:true,legacy:true,parallel:true,batch:true,structure:true}
}finally{Worker.prototype.postMessage=post}
