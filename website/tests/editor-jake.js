// Run offline via tools/preview_test.py. The goal uses the same empty
// place throughout, so it is uniform but unsaturated.
const id=name=>document.getElementById(name),idle=()=>id('stopCompute').disabled;
const badge=()=>document.querySelector('#editor .proofBadge');
const checked=name=>id(name).getAttribute('aria-checked')==='true';
const assert=(ok,text)=>{if(!ok)throw Error(text)};
function set(name,value){
 const input=id(name);
 assert(!input.disabled,'Disabled '+name);
 input.value=value;
 for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
}
const source=['Theory 1 (Arity).','Formulators 1.1. P(), M().','Axiom 1.2. M(P()).',
 'Theorem 1.3. M(P()).'].join('\n');
await until(()=>document.querySelector('.cm-content')&&idle());
if(checked('autoRecheck'))id('autoRecheck').click();
if(!checked('checkAfterSearch'))id('checkAfterSearch').click();
if(checked('badgeSaturated'))id('badgeSaturated').click();
const transfer=new DataTransfer(),input=id('upload');
transfer.items.add(new File([source],'Arity.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(()=>idle()&&badge()?.dataset.state==='missing');
const packets=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
 if(packet.lines)packets.push(packet);
 return post.call(this,packet,...args)
};
async function find(){
 packets.length=0;
 badge().click();
 await until(()=>packets.length&&idle(),30000)
}
try{
 set('limit',10);
 set('searchEngine','jake');
 await find();
 assert(packets.some(p=>p.searchEngine==='jake'&&!p.saturatedSearch&&p.uniformSearch===false),
   'Expected Jake to impose its own saturation requirement');
 assert(badge().dataset.state==='missing'&&id('checkStatus').textContent.includes('saturated goal'),
   'Jake should explain the blocked goal. '+id('checkStatus').textContent);
 // A different stream can solve the same goal. Replay must use its own
 // policy, even though the main worker just refused the same request.
 set('parallelSearches',2);
 set('streamEngine2','leo');
 await find();
 const team=packets.filter(p=>p.cooperate?.whole);
 const replay=packets.find(p=>p.probeAt==null&&p.replayLines?.[p.searchLines?.[0]]);
 assert(team.length===2&&team.every(p=>!p.saturatedSearch&&p.uniformSearch===false)&&
   team.map(p=>p.searchEngine).join()==='jake,leo','Expected mixed search on one goal');
 assert(replay?.searchEngine==='leo'&&badge().dataset.state==='confirmed',
   'The winning stream should replay its proof in the original scope. '+id('checkStatus').textContent);
 const state=badge().dataset.state;
 // A partial template containing "for" must remain one input in the
 // written proof. Check the expanded manuscript after the worker replays it.
 set('parallelSearches',1);
 set('searchEngine','jake');
 const parent={title:'Rules',alias:'Rules',inherited:true,filename:'Rules.ada',parents:[],source:[
   'Theory 1 (Rules).',
   'Axiom 1.1. For any P(), Q(), a, b, if P(a) = Q(b) then (P(a) iff Q(b)).'
 ].join('\n')};
 const text=['// @imports '+JSON.stringify([parent]),'Theory 2 (Examples).',
   'Formulators 2.1. ()⋅() of (), () is in ().',
   'Theorem-Definition 2.2. (e) is an identity for (M) = (true implies e is in M and for all x, if x is in M then x⋅e of M = x and e⋅x of M = x).',
   'Introduce (e) is an identity for (M) = (true implies e is in M and for all x, if x is in M then x⋅e of M = x and e⋅x of M = x). QED.',
   'Theorem 2.3. For any M, e, f, if e is an identity for M, f is an identity for M then e = f.'
 ].join('\n');
 const next=new DataTransfer();
 next.items.add(new File([text],'Examples.ada',{type:'text/plain'}));
 input.files=next.files;
 await input.onchange({target:input});
 const last=()=>[...document.querySelectorAll('#editor .proofBadge')].at(-1);
 await until(()=>idle()&&last()?.dataset.state==='missing');
 packets.length=0;
 last().click();
 await until(()=>packets.length&&idle(),30000);
 const docs=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 const draft=docs.docs.find(d=>d.id===docs.current);
 const record=draft.proofs?.strategies?.at(-1);
 assert(record?.engine==='jake'&&record.deductions<=9,'Expected a shorter shared proof');
 assert(last().dataset.state==='confirmed'&&draft.source.trimEnd().endsWith('QED.')&&
   !draft.source.includes('The proof is easy.'),'Expected editable proof steps');
 return {unsaturatedGoalBlocked:true,winner:replay.searchEngine,state,deductions:record.deductions}
}finally{Worker.prototype.postMessage=post}
