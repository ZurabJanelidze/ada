// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// Observe actual searches. A checker can read a prefix without asking the
// solver to rediscover the existing proofs in that prefix.
const find=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>find('#stopCompute').disabled;
await until(()=>find('.cm-content')&&idle());
for(const [id,on] of [['autoRecheck',true],['insertSteps',false]]){
  const button=find('#'+id);
  if(button.getAttribute('aria-checked')!==String(on))button.click();
}
const limit=find('#limit');
limit.value='2';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));

const post=Worker.prototype.postMessage,observed=new WeakSet(),events=[],packets=[];
Worker.prototype.postMessage=function(packet,...args){
  if(!observed.has(this)){
    observed.add(this);
    this.addEventListener('message',({data})=>{
      if(data.kind==='search'&&data.seconds>0)events.push(data.line);
    });
  }
  if(typeof packet.id==='number')packets.push(packet);
  return post.call(this,packet,...args);
};
try{
  // A successful compact proof above the edit and three unsuccessful requests
  // below it. Failed requests used to be retried on every unrelated edit.
  const source=[
    'Theory 1 (Search scope).',
    'Formulators 1.1. P(), Q(), R(), S(), T(), a.',
    'Axiom 1.2. P(a).',
    'Axiom 1.3. For any x, if P(x) then Q(x).',
    'Axiom 1.4. For any x, if Q(x) then R(x).',
    'Axiom 1.5. For any x, if P(x) then T(x).',
    'Lemma 1.6 (Earlier). T(a).',
    'The proof is easy.',
    'Theorem 1.7 (Current). R(a).',
    'Theorem 1.8 (Later). S(a).',
    'Then S(a). QED.',
    'Theorem 1.9 (Another). S(a).',
    'The proof is easy.',
    'Prove S(a).',
    'Theorem 1.11 (Dependent). R(a).',
    'Conclude by Theorem 1.7: R(a). QED.'
  ];
  const transfer=new DataTransfer(),input=find('#upload');
  transfer.items.add(new File([source.join('\n')],'Line search.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(idle);
  assert(!events.length,'Opening a manuscript started a search');
  const content=find('.cm-content');
  const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
  async function append(n,insert){
    const from=view.state.doc.line(n).to;
    view.dispatch({changes:{from,insert},selection:{anchor:from+insert.length},userEvent:'input.type'});
    // Let the automatic edit debounce expire before testing for idle.
    await wait(400);
    await until(idle,30000);
    // The strict and provisional passes can visit the same request twice.
    return [...new Set(events.splice(0))];
  }
  const verified=k=>find('#sentence-10-'+k)?.textContent.includes('Step verified');
  const confirmed=()=>document.querySelectorAll('#editor .proofBadge')[1]?.dataset.state==='confirmed';
  packets.length=0;
  const cold=await append(9,'\nThen Q(a).');
  assert(cold.join()==='10.1','First edit searched '+JSON.stringify(cold));
  assert(packets.length&&packets.every(p=>p.proofGroups.length===1&&!p.lines.includes('Theorem S(a)')),
    'The opening edit sent unrelated later proofs to the checker');
  assert(verified(1)&&!confirmed(),'First step must verify while the theorem stays open');
  const warm=await append(10,' Then R(a).');
  assert(warm.join()==='10.2','Second edit searched '+JSON.stringify(warm));
  assert(verified(1)&&verified(2)&&!confirmed(),'Both steps must verify before QED');
  const close=await append(10,' QED.');
  assert(!close.length,'Closing the proof repeated searches '+JSON.stringify(close));
  assert(confirmed(),'Theorem still unconfirmed after QED');
  source.splice(9,0,'Then Q(a). Then R(a). QED.');
  assert(view.state.doc.toString()===source.join('\n'),'Search changed the manuscript');

  assert(packets.every(p=>p.searchLines&&p.proofGroups.length===1),'An edit triggered a full check');
  find('#run').click();
  await until(idle,30000);
  const all=[...new Set(events)];
  for(const n of ['8.1','10.1','10.2','12.1','14.1','15']){
    assert(all.includes(n),'Recheck all skipped '+n+' in '+JSON.stringify(all));
  }
  assert(confirmed(),'Recheck all lost the valid proof');
  return {cold,warm,close,all};
}finally{
  Worker.prototype.postMessage=post;
}
