// Exercise live changes without imposing artificial costs on the solver.
// Suspend outbound work only, allowing real worker starts and cancellations.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const status=()=>[...document.querySelectorAll('#editor .proofBadge')].map(x=>x.dataset.state).join();
const assert=(ok,msg)=>{if(!ok)throw Error(msg+' '+status())};
const move=(n,id='parallelSearches')=>{
 const a=get(id);
 a.value=String(n);a.dispatchEvent(new Event('input',{bubbles:true}))
};
const manuscript=()=>{
 const p=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return p.docs.find(d=>d.id===p.current).source
};
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const source=['Theory 1 (Team).','Formulators 1.1. P(), Q(), R(), S(), a, b.',
  'Axiom 1.2. For any x, P(x).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Axiom 1.4. For any x, if P(x) then R(x).','Axiom 1.5. For any x, if Q(x), R(x) then S(x).',
  'Theorem 1.6. S(a).','Theorem 1.7. S(b).'].join('\n');
const transfer=new DataTransfer(),input=get('upload');
transfer.items.add(new File([source],'Team.ada',{type:'text/plain'}));
input.files=transfer.files;await input.onchange({target:input});
await until(()=>idle()&&status()==='missing,missing');
const post=Worker.prototype.postMessage,terminate=Worker.prototype.terminate;
let hold=true,solo,boots=0;
const stopped=new Set(),jobs=[],probes=new Set();
Worker.prototype.postMessage=function(p,...args){
 if(p.lookAhead){boots++;probes.add(this)}
 if(p.cooperate){
   jobs.push({worker:this,...p.cooperate,id:p.id,line:p.searchLines[0]});
   if(hold)return
 }else if(hold&&p.searchLines?.length){solo=this;return}
 return post.call(this,p,...args)
};
Worker.prototype.terminate=function(){
 stopped.add(this);return terminate.call(this)
};
try{
 move(1);document.querySelector('#editor .proofBadge').click();
 await until(()=>solo);move(2);
 await until(()=>jobs.length===2,30000);
 assert(stopped.has(solo),'Solo worker did not yield to the team');
 const first=jobs[0].worker;
 move(3);await until(()=>jobs.length===3,20000);
 assert(!stopped.has(first),'Third search restarted an existing worker');
 move(2);assert(stopped.has(jobs[2].worker)&&!stopped.has(first),'Shrinking removed the wrong search');
 get('stopCompute').click();await until(idle);
 assert([...probes].every(w=>stopped.has(w))&&source===manuscript()&&status()==='missing,missing',
   'Stop leaked a search or inserted an incomplete proof');
 hold=false;jobs.length=0;
 move(2,'sameProofSearches');
 get('computeAllProofs').click();
 await until(()=>idle(),80000);
 assert(status()==='confirmed,confirmed','Joint batch did not finish');
 assert(new Set(jobs.map(p=>p.line)).size===2,'Different batch targets were not assigned to teams');
 for(const p of jobs)if(p.round===0)assert(!p.shared.length,'Shared subproofs crossed target boundaries');
 assert([...probes].every(w=>stopped.has(w)),'Idle batch team was not released');
 return {stopped:true,boots,packets:jobs.length,status:status()}
}finally{Worker.prototype.postMessage=post;Worker.prototype.terminate=terminate}
