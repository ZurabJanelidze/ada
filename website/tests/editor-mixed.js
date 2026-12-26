// Run via tools/preview_test.py. Delay the first real requests so we can
// inspect the allocation, then let the two later theorems finish in reverse.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const states=()=>[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state).join();
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
};
const qeds=()=>(draft().source.match(/\bQED\./g)||[]).length;
const tracks=()=>document.querySelectorAll('#proofLens .lensTrack').length;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function set(id,value){
 const input=get(id);
 assert(input&&!input.disabled,id+' unavailable');
 input.value=String(value);
 for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
}
function allocation(total,same){
 for(const [all,part] of [['parallelSearches','sameProofSearches'],['lensSearches','lensSameProof']]){
   assert(get(all).valueAsNumber===total&&get(part).valueAsNumber===same&&
     Number(get(part).min)===1&&Number(get(part).max)===total,'Incorrect allocation on '+part)
 }
}
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
const text=[
 'Theory 1 (Mixed).','Formulators 1.1. P(), Q(), R(), S(), T(), U(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if P(x) then R(x).','Axiom 1.5. For any x, if Q(x), R(x) then S(x).',
 'Axiom 1.6. For any x, if S(x) then T(x).','Axiom 1.7. For any x, if T(x) then U(x).',
 'Theorem 1.8. S(a).','Theorem 1.9. T(a).','Theorem 1.10. U(a).'
].join('\n');
const transfer=new DataTransfer(),input=get('upload');
transfer.items.add(new File([text],'Mixed.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(()=>idle()&&draft().source===text&&states()==='missing,missing,missing');
set('searchEngine','leo');set('limit',40);
set('parallelSearches',4);set('sameProofSearches',4);
set('parallelSearches',2);allocation(2,2);
set('parallelSearches',4);set('sameProofSearches',2);allocation(4,2);
set('streamEngine3','anna');set('streamEngine4','lisa');

const post=Worker.prototype.postMessage,team=[],helpers=[],replays=[];
let hold=true;
Worker.prototype.postMessage=function(p,...args){
 if(p.probeAt!=null){
   const job={worker:this,id:p.id,lines:p.provisionalLines,team:p.cooperate,engine:p.searchEngine,
     release:()=>post.call(this,p,...args)};
   (p.cooperate?team:helpers).push(job);
   if(hold)return
 }else if(p.batchPartial&&p.searchLines.length){
   replays.push(!!p.replayLines?.[p.searchLines[0]]?.length)
 }
 return post.call(this,p,...args)
};
try{
 get('computeAllProofs').click();
 get('adaChatToggle').click();
 await until(()=>!get('proofStage').hidden&&team.length+helpers.length>=4,30000);
 assert(team.length===2&&team.every(j=>j.team.count===2)&&
   new Set(team.map(j=>j.team.index)).size===2,'Expected two members on the first goal');
 assert(helpers.length===2&&helpers.every(j=>j.id.startsWith('parallel-'))&&
   new Set([...team,...helpers].map(j=>j.worker)).size===4,'Expected two independent helpers');
 await until(()=>tracks()===4);
 const middle=helpers.find(j=>j.lines.join()==='9'),last=helpers.find(j=>j.lines.join()==='9,10');
 assert(middle&&last,'Helpers did not use distinct prerequisite scopes');
 assert(team.every(j=>j.engine==='leo')&&middle.engine==='anna'&&last.engine==='lisa',
   'Wrong engine assigned to a batch stream');
 last.release();
 await until(()=>qeds()===1||idle(),15000);
 assert(states()==='missing,missing,dependent','Last proof should be pending');
 middle.release();
 await until(()=>qeds()===2||idle(),15000);
 const pending=draft();
 assert(states()==='missing,dependent,dependent'&&pending.proofs.strategies.length===2,
   'Earlier insertion lost a pending paragraph or confirmed it too early');

 assert(pending.proofs.strategies.map(s=>s.engine).join()==='anna,lisa',
   'Pending records lost their stream engines');
 // Borrow a spare slot for this goal, then give it back before round one.
 set('lensSameProof',3);allocation(4,3);
 await until(()=>team.some(j=>j.team.count===3&&j.team.index===2),15000);
 set('lensSameProof',2);allocation(4,2);
 await until(()=>tracks()===2);
 assert(!get('proofStage').inert&&draft().source===pending.source&&helpers.length===2,
   'Resizing restarted a finished helper or discarded its work');
 hold=false;
 team.slice(0,2).forEach(j=>j.release());
 await until(idle,50000);
 const saved=draft(),records=saved.proofs.strategies;
 assert(states()==='confirmed,confirmed,confirmed'&&qeds()===3,
   'Expected one checked paragraph per goal');
 assert(records.length===3&&records[0].contributors===2&&records[0].tree?.length&&
   team.some(j=>j.team.shared?.length),'Missing combined solution or certificate');
 assert(replays.length===3&&replays.every(Boolean)&&
   saved.source.endsWith(pending.source.slice(pending.source.indexOf('Theorem 1.9.')))&&
   JSON.stringify(records.slice(1))===JSON.stringify(pending.proofs.strategies),
   'Confirmation replaced a pending proof or its search record');
 return {engines:records.map(s=>s.engine||'leo'),helpers:helpers.map(j=>j.id),contributors:records[0].contributors,replays}
}catch(error){
 console.error(JSON.stringify({states:states(),tracks:tracks(),source:draft().source,
   team:team.map(j=>j.id),helpers:helpers.map(j=>[j.id,j.lines]),replays,toast:get('toast').textContent}));
 throw error
}finally{Worker.prototype.postMessage=post}
