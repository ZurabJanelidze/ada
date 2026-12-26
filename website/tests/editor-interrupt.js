// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// Hold a single worker request to stop it deterministically, including when a
// complete proof check would otherwise finish before the next browser event.
const find=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>find('#stopCompute').disabled;
const badges=()=>all('#editor .proofBadge').map(b=>b.dataset.state);
const click=id=>{
  const b=find('#'+id);
  assert(b&&!b.disabled,'Button unavailable '+id);
  b.click();
};
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
  if(find('#'+id).getAttribute('aria-checked')==='true')click(id);
}
const source=[
  'Theory 1 (Powers).',
  'Formulators 1.1. M(,), P(), Q(), R(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Axiom 1.4. For any x, if Q(x) then R(x).',
  'Theorem-Definition 1.5 (square). Square(x) = M(x,x).',
  'Introduce Square(x) = M(x,x). QED.',
  'Theorem 1.6 (first). Q(a).',
  'Theorem 1.7 (second). R(a).',
  'Theorem 1.8. For any x we have Square(x) = M(x,x).',
  'Let x be arbitrary. Conclude by square#2 with x: Square(x) = M(x,x). We have shown that for any x, we have Square(x) = M(x,x). QED.'
];
const transfer=new DataTransfer(),input=find('#upload');
transfer.items.add(new File([source.join('\n')],'Interrupt.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(idle);
const content=find('.cm-content');
const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
const post=Worker.prototype.postMessage;
let hold=false,held=false;
Worker.prototype.postMessage=function(packet,...args){
  if(hold&&typeof packet.id==='number'&&packet.proofGroups){
    hold=false;held=true;return;
  }
  return post.call(this,packet,...args);
};
async function interrupt(id){
  hold=true;held=false;
  click(id);
  await until(()=>held||idle(),30000);
  assert(held&&!idle(),'Did not intercept '+id);
  click('stopCompute');
  await until(idle);
  await wait(200); // Let a queued refresh of saved badges settle.
  assert(view.state.doc.toString()===source.join('\n'),'Stop changed the manuscript');
  assert(!find('.proofProgress:not([hidden])'),'Stop left a progress indicator active');
}
function ordered(){
  const ids=all('#steps > [id^="step-"]').map(node=>node.id);
  assert(ids.join()===source.map((_,i)=>'step-'+(i+1)).join(),'Wrong proof output order '+ids);
  assert(find('#step-6.introduce.ok')&&find('#sentence-7-1.introduce.ok'),
    'Lost the confirmed theorem-definition or its proof');
}
async function insertProof(line,proof){
  const from=view.state.doc.line(line).to,insert='\n'+proof;
  source.splice(line,0,proof);
  view.dispatch({changes:{from,insert},selection:{anchor:from+insert.length},userEvent:'input.type'});
  await wait(200);
}
try{
  click('run');await until(idle,30000);
  const initial=badges().join(),details=find('#steps').textContent;
  assert(initial==='confirmed,missing,missing,confirmed','Unexpected initial verdicts '+initial);
  ordered();
  await interrupt('run');
  assert(badges().join()===initial&&find('#steps').textContent===details&&!find('#copy').disabled,
    'Stopping a full recheck lost the unchanged proof output or disabled Copy');
  ordered();

  await insertProof(8,'Then Q(a). QED.');
  await interrupt('checkEdit');
  const states=badges();
  assert(states.length===4&&states[0]==='confirmed'&&states[1]!=='confirmed'&&
    states[2]==='missing'&&states[3]==='confirmed','Stale or lost source verdicts '+states);
  assert(find('#copy').disabled,'An unverified edit was available to copy as checked');
  const saved=all('#steps .savedProofs button');
  if(saved.length){
    assert(saved.length===states.length&&saved.every((b,i)=>b.classList.contains(states[i])),
      'Saved proof list did not match the manuscript');
  }else{
    assert(find('#step-6.introduce.ok')&&find('#step-8')&&!find('#step-8.ok,#step-8.needsProof')&&
      find('#step-10.needsProof')&&find('#step-11.ok'),'Stopped edit left a stale or incomplete proof list');
  }
  click('checkEdit');await until(idle,30000);
  assert(badges().join()==='confirmed,confirmed,missing,confirmed'&&find('#sentence-9-1.compute.ok'),
    'Retry did not verify the edited proof');
  ordered();

  // Inserting into a gap must not append the new rows below a retained proof.
  await insertProof(10,'Then R(a). QED.');
  click('checkEdit');await until(idle,30000);
  assert(badges().every(state=>state==='confirmed'),'Second proof did not verify');
  ordered();
  return {stoppedFull:true,stoppedEdit:true,retried:true,lines:source.length};
}finally{
  Worker.prototype.postMessage=post;
}
