// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// Axioms 1.8 and 1.9 offer equally short alternatives to the nearby results.
const byId=id=>document.getElementById(id);
const assert=(value,message)=>{if(!value)throw Error(message)};
const idle=()=>byId('stopCompute').disabled;
function draft(){
  const prefs=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return prefs.docs.find(d=>d.id===prefs.current)
}
function budget(seconds){
  const slider=byId('limit');
  slider.value=String(seconds);
  for(const type of ['input','change'])slider.dispatchEvent(new Event(type,{bubbles:true}))
}
async function open(source){
  const input=byId('upload'),dt=new DataTransfer();
  dt.items.add(new File([source],'Results.ada',{type:'text/plain'}));
  input.files=dt.files;
  await input.onchange({target:input});
  await until(()=>draft()?.source===source&&idle())
}
async function run(id,codes){
  assert(!byId(id).disabled,id+' unavailable');
  byId(id).click();
  await until(idle,40000);
  await until(()=>draft().proofs?.codes===codes,3000)
}
await until(()=>document.querySelector('.cm-content')&&idle(),40000);
for(const id of ['autoRecheck','insertSteps']){
  if(byId(id).getAttribute('aria-checked')==='true')byId(id).click()
}
const packets=[],searches=[],workers=new WeakSet(),post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
  if(!workers.has(this)){
    workers.add(this);
    this.addEventListener('message',({data})=>{
      if(data.kind==='search'&&data.seconds>0)searches.push(data.line)
    })
  }
  if(typeof packet.id==='number'&&packet.lines)packets.push(packet);
  return post.call(this,packet,...args)
};
const results=[];
try{
  for(const engine of ['leo','anna']){
    const picker=byId('searchEngine');
    picker.value=engine;
    picker.dispatchEvent(new Event('change',{bubbles:true}));
    budget(5);
    const claims=['Theory 1 (Results '+engine+').',
      'Formulators 1.1. P(), Q(), R(), S(), T(), U(), a.',
      'Axiom 1.2. U(a).',
      'Axiom 1.3. For any x, if P(x) then Q(x).',
      'Axiom 1.4. For any x, if Q(x) then R(x).',
      'Axiom 1.5. For any x, if R(x) then S(x).',
      'Axiom 1.6. For any x, if S(x) then T(x).',
      'Axiom 1.7. P(a).',
      'Axiom 1.8. For any x, if U(x) then R(x).',
      'Axiom 1.9. For any x, if U(x) then T(x).',
      'Lemma 1.10. For any x, if P(x) then R(x).',
      'Theorem 1.11. R(a).',
      'Proposition 1.12. For any x, if R(x) then T(x).',
      'Corollary 1.13. T(a).'];
    await open(claims.join('\n'));
    packets.length=searches.length=0;
    const verified='----------cccc';
    await run('computeAllProofs',verified);
    const attempts=packets.filter(p=>p.lines.some(s=>/^Prove\b/i.test(s)));
    assert(attempts.length===4&&attempts.every(p=>p.searchEngine===engine)&&searches.length===4,
      engine+' did not search all four claims');
    const source=draft().source;
    assert(source.split('\n').filter(l=>claims.includes(l)).join('\n')===claims.join('\n'),
      engine+' changed a statement');
    assert((source.match(/QED\./g)||[]).length===4&&!source.includes('The proof is easy.'),
      engine+' did not insert four written proofs');
    assert(source.includes('by Lemma 1.10 with a: R(a).'),engine+' missed the preceding lemma\n'+source);
    assert(source.includes('by Proposition 1.12 with a: T(a).'),engine+' missed the preceding proposition\n'+source);

    // Reopen plain source without stored verdicts. A valid citation still
    // cannot discharge a different goal, even under a Corollary heading.
    budget(0);
    packets.length=searches.length=0;
    const replay=source.replace(claims[0],'Theory 1 (Replay '+engine+').');
    await open(replay);
    await run('run',verified);
    assert(draft().source===replay,'Replay changed written proofs');
    await open(replay+'\nCorollary 1.14. contradiction.\nConclude Corollary 1.13. QED.');
    await run('run',verified+'i');
    assert(packets.length>=2&&packets.every(p=>p.seconds===0)&&!searches.length,
      engine+' searched during verification');
    results.push({engine,generated:attempts.length,replayed:4,invalidRejected:true})
  }
  return results
}finally{Worker.prototype.postMessage=post}
