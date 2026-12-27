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
const injection='badgeInjection',saturated='badgeSaturated';
const preference='ada-proof-editor-badge-search';
const filters=[injection,saturated];
assert(id(injection).value==='3'&&!checked(saturated)&&!id('uniformSearch'),'Changed search defaults');
assert(filters.every(key=>id(key).closest('#proofOptionsPanel')),'Missing Proof menu controls');
if(checked('autoRecheck'))click('autoRecheck');
choose(injection,1);
click(saturated);
assert(checked(saturated)&&id(injection).value==='1','S switch changed the I slider');
assert(JSON.parse(localStorage.getItem(preference))?.code==='SI1','Missing saved search preferences');
// Unlike the retired Standard switch, an I limit is available on every kernel.
choose('proofKernel','55');
assert(id(injection).value==='1'&&!id(injection).disabled&&checked(saturated),'Legacy kernel lost I1');
choose('proofKernel','57');
assert(id(injection).value==='1'&&!id(injection).disabled&&checked(saturated),'Badge preference lost on kernel change');
choose('searchEngine','leo');
choose('limit',10);
async function reopenedFilters(){
 const frame=document.createElement('iframe');
 frame.src=location.href;
 document.body.append(frame);
 try{
   const get=name=>frame.contentWindow.document.getElementById(name);
   await until(()=>get(injection)?.closest('#proofOptionsPanel')&&frame.contentWindow.document.querySelector('.cm-content'),30000);
   return [get(saturated).getAttribute('aria-checked'),get(injection).value,get('badgeBound').value]
 }finally{frame.remove()}
}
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
async function search(button,rank,sat){
 jobs.length=0;
 button.click();
 assert(filters.every(key=>id(key).disabled),'Search preferences unlocked during run');
 await until(()=>jobs.length&&idle(),40000);
 assert(jobs.every(p=>p.badgeInjection===rank&&p.badgeBound===null&&p.saturatedSearch===sat&&p.uniformSearch===sat&&!p.standardSearch),
   'Filter mismatch '+JSON.stringify(jobs.map(p=>[p.id,p.badgeInjection,p.saturatedSearch,p.uniformSearch])))
}
try{
 await open(['Theory 1 (Arity).','Formulators 1.1. P(), M().','Axiom 1.2. M(P()).','Theorem 1.3. M(P()).'].join('\n'));
 await search(badges()[0],1,true);
 assert(badges()[0].dataset.state==='missing'&&id('checkStatus').textContent.includes('saturated goal'),
   'An unsaturated goal passed the filter. '+id('checkStatus').textContent);
 click(saturated);
 assert(!checked(saturated)&&id(injection).value==='1','Turning off S must retain the I limit');
 choose('parallelSearches',2);
 choose('streamEngine2','anna');
 await search(badges()[0],1,false);
 assert(jobs.filter(p=>p.cooperate?.whole).length>=2,'Missing same-goal workers');
 assert(badges()[0].dataset.state==='confirmed','I1 alone should permit unsaturated proofs');
 click(saturated);
 choose(injection,3);
 assert(badges()[0].dataset.state==='confirmed','Filter changed an existing proof');
 await until(()=>window.adaCurrentStructure()?.structure==='U',30000);
 const counter=name=>id(name).querySelector('.badgeCount').textContent;
 assert(counter('nextUnbadged')==='0'&&counter('nextUnsaturatedProof')==='1'&&
   window.adaCurrentStructure()?.saturationBadge==='I0','An ADA-generated unsaturated I0 proof went into the wrong selection');
 const generated=window.adaCurrentStructure().source;
 click('deleteProofs');
 const keep=id('proofKeepList').querySelector('input[type=checkbox][value="I0A"]');
 assert(id('dialog').open&&keep?.checked&&id('confirmDeleteProofs').disabled,
        'Keep list must reflect the actual I0A badge, independent of search settings');
 keep.click();
 assert(!id('confirmDeleteProofs').disabled,'Expected one generated proof to be removable');
 click('confirmDeleteProofs');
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
 await search(id('computeAllProofs'),null,true);
 batch=false;
 assert(jobs.some(p=>String(p.id).startsWith('parallel-')),'Missing parallel batch probe');
 assert(badges().length===2&&badges().every(b=>b.dataset.state==='confirmed'),'Batch did not confirm both proofs');
 choose(injection,2);
 choose('badgeBound',0);
 await until(()=>/^S\d+I[01]$/.test(window.adaCurrentStructure()?.saturationBadge),30000);
 assert(window.adaCurrentStructure().structure==='S','Expected both structural properties');
 click('proofOptions');
 await wait(120);
 const panel=id('proofOptionsPanel');
 assert(panel.clientWidth>=panel.scrollWidth-1,'Menu clips switches');
 assert((await reopenedFilters()).join()==='true,2,0','Reopening lost the S0I2 requirement');
 localStorage.removeItem(preference);
 for(const key of ['standard','saturated'])localStorage.setItem('ada-proof-editor-'+key+'-search','true');
 assert((await reopenedFilters()).join()==='true,1,','Legacy switches should migrate to S with I1');
 return {switches:true,legacy:true,parallel:true,batch:true,structure:true,stored:true,migrated:true}
}finally{Worker.prototype.postMessage=post}
