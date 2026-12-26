// Offscreen editor test, using real workers and real deductions. Hold only
// the first request so the single-goal visualizer can be inspected.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const badge=()=>document.querySelector('#editor .proofBadge');
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
};
const assert=(ok,msg)=>{if(!ok)throw Error(msg+' '+details())};
function set(id,value){
 const node=get(id);
 node.value=String(value);
 for(const type of ['input','change'])node.dispatchEvent(new Event(type,{bubbles:true}))
}
function toggle(id,on){
 const button=get(id);
 const enabled=()=>button.getAttribute('aria-checked')==='true'||button.checked===true;
 if(enabled()!==on)button.click();
 assert(enabled()===on,'Unable to set '+id)
}
async function open(name,missing){
 const text=['Theory 1 ('+name+').','Formulators 1.1. P(), Q(), R(), S(), a.',
   'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
   missing?'Axiom 1.4. For any x, if R(x) then R(x).':'Axiom 1.4. For any x, if P(x) then R(x).',
   'Axiom 1.5. For any x, if Q(x), R(x) then S(x).','Theorem 1.6. S(a).'].join('\n');
 const files=new DataTransfer(),input=get('upload');
 files.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 input.files=files.files;
 await input.onchange({target:input});
 await until(()=>idle()&&badge()?.dataset.state==='missing'&&draft()?.source===text);
 return text
}

const post=Worker.prototype.postMessage,seen=new WeakSet(),report=[];
let jobs=[],hold=false,release=null,premature=false,searches=0;
function details(){
 return JSON.stringify({state:badge()?.dataset.state,source:draft()?.source,notice:get('toast').textContent,
   jobs:jobs.map(j=>[j.index,j.round,j.finish,j.shared.map(c=>c.goal),
     j.result?.contribution?.goal,j.result?.economy?.contributors])})
}
Worker.prototype.postMessage=function(packet,...args){
 if(!seen.has(this)){
   seen.add(this);
   this.addEventListener('message',({data:m})=>{
     if(m.kind==='search'&&m.seconds>0)searches++;
     if(m.kind!=='result')return;
     const job=jobs.find(j=>j.worker===this&&j.id===m.id&&!j.result);
     if(!job)return;
     job.result=m;
     if(badge()?.dataset.state==='confirmed')premature=true
   },true)
 }
 if(packet.cooperate){
   const {index,count,round,shared,finish}=packet.cooperate;
   jobs.push({worker:this,id:packet.id,index,count,round,finish,shared:(shared||[]).slice()});
   if(hold){
     hold=false;
     release=()=>post.call(this,packet,...args);
     return
   }
 }
 return post.call(this,packet,...args)
};
async function exercise(engine,batch,missing=false){
 jobs=[];premature=false;release=null;
 set('searchEngine',engine);set('limit',missing?6:30);
 const source=await open(missing?'Missing branch':batch?'Together':'One goal',missing);
 if(batch)set('sameProofSearches',2);
 hold=!batch&&!missing;
 if(batch)get('computeAllProofs').click();else badge().click();
 if(!batch&&!missing){
   await until(()=>release||idle(),30000);
   assert(release&&!idle(),'Find proof did not start a team');
   get('adaChatToggle').click();
   await until(()=>!get('proofStage').hidden);
   assert(!get('lensParallel').hidden&&!get('lensSearches').disabled&&
     get('lensSearches').value==='2'&&get('lensSameProofControl').hidden,'Parallel slider missing from individual search');
   assert(badge().dataset.state!=='confirmed'&&draft().source===source,'Premature insertion');
   release()
 }
 await until(idle,50000);
 assert(!premature,'A contribution was treated as a proof');
 assert(new Set(jobs.filter(j=>j.count===2).map(j=>j.index)).size===2,
   'Expected two distinct assignments');
 const written=draft(),record=written.proofs?.strategies?.[0];
 if(missing){
   assert(badge().dataset.state!=='confirmed'&&!record&&written.source===source,
     'A missing branch was accepted or stale work was reused');
   return
 }
 const parts=jobs.filter(j=>j.result?.contribution?.recipe?.length);
 const goals=new Set(parts.map(j=>j.result.contribution.goal));
 assert(goals.size>=2&&new Set(parts.map(j=>j.worker)).size>=2,
   'Expected deductions for distinct subgoals from different workers');
 // Recheck the actual handoff. Racing isolated searches cannot pass this.
 const shared=jobs.some(j=>j.shared.some(c=>parts.some(other=>
   other.worker!==j.worker&&other.result.contribution.goal===c.goal&&
   JSON.stringify(other.result.contribution.recipe)===JSON.stringify(c.recipe))));
 assert(shared,'No worker received a deduction from its peer');
 const solution=jobs.find(j=>j.result?.recipe?.length&&j.result.economy?.contributors>=2);
 assert(solution&&solution.result.economy.strategy_tree?.length,'No combined solution');
 assert(badge().dataset.state==='confirmed'&&(written.source.match(/\bQED\./g)||[]).length===1&&
   ['1.3','1.4','1.5'].every(stamp=>written.source.includes('by Axiom '+stamp)),
   'Expected one written proof using both branches and the final rule');
 assert(record?.contributors>=2&&record.tree?.length&&(record.engine||'leo')===engine,
   'Lost the cooperative search certificate');
 if(!document.querySelector('#editor .adaQedBadge'))get('renderAll').click();
 await until(()=>document.querySelector('#editor .adaQedBadge'));
 document.querySelector('#editor .adaQedBadge').click();
 const panel=get('adaProofDetails');
 assert(panel?.querySelector('.adaContributors')?.textContent==='2','Cooperation missing on certificate');
 panel.querySelector('.adaProofDismiss').click();
 const before=searches,total=jobs.length;
 set('limit',0);get('run').click();await until(idle,30000);
 assert(searches===before&&jobs.length===total&&badge().dataset.state==='confirmed'&&
   draft().source===written.source&&draft().proofs.strategies?.[0].contributors===record.contributors,
   'The written proof did not survive independent checking without search');
 report.push({engine,batch,goals:[...goals],contributors:record.contributors})
}
try{
 await until(()=>document.querySelector('.cm-content')&&idle());
 toggle('autoRecheck',false);toggle('insertSteps',false);toggle('checkAfterSearch',true);
 set('parallelSearches',2);
 await exercise('leo',false);
 await exercise('anna',true);
 await exercise('leo',false,true);
 return {report,missing:badge().dataset.state}
}catch(error){console.error(details());throw error}
finally{Worker.prototype.postMessage=post}
