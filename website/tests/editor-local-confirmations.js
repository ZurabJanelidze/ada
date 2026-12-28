// Run with tools/preview_test.py against the self-contained HTML in a fresh profile.
// Reopen in a separate editor so its in-memory cache cannot supply the receipt.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const source=[
  'Theory 1 (Local confirmations).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.'
].join('\n');
function controls(w){
  const get=id=>w.document.getElementById(id);
  const idle=()=>get('stopCompute')?.disabled;
  const states=()=>Array.from(w.document.querySelectorAll('#editor .proofBadge'),b=>b.dataset.state).join();
  return {get,idle,states}
}
const {get,idle,states}=controls(window);
await until(()=>idle()&&document.querySelector('.cm-content')&&!get('editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(get(id).getAttribute('aria-checked')==='true')get(id).click();
const dt=new DataTransfer(),input=get('upload');
dt.items.add(new File([source],'Local confirmations.ada',{type:'text/plain'}));
input.files=dt.files;
await input.onchange({target:input});
await until(idle);
get('run').click();
await until(()=>idle()&&states()==='confirmed,confirmed',30000);
await until(async()=> (await indexedDB.databases()).some(db=>db.name==='ada-confirmed-proofs'));
const db=await new Promise((resolve,reject)=>{
  const req=indexedDB.open('ada-confirmed-proofs');
  req.onsuccess=()=>resolve(req.result);req.onerror=reject
});
async function entries(){
  return new Promise((resolve,reject)=>{
    const req=db.transaction('proofs').objectStore('proofs').getAll();
    req.onsuccess=()=>resolve(req.result);req.onerror=reject
  })
}
await until(async()=> (await entries()).length>=2);
async function reopen(expected){
  const frame=document.createElement('iframe');
  frame.width=1420;frame.height=880;frame.src=location.href;
  document.body.append(frame);
  try{
    const w=frame.contentWindow,{get,idle,states}=controls(w);
    await until(()=>idle()&&states()==='confirmed,confirmed'&&!get('editorSplash'),30000);
    const cm=w.document.querySelector('.cm-content');
    const view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
    assert(view.state.doc.toString()===source,'The saved manuscript was not restored.');
    const post=w.Worker.prototype.postMessage,received=[];
    w.Worker.prototype.postMessage=function(packet,...rest){
      if(typeof packet.id==='number'&&packet.lines)received.push(packet.confirmations?.length||0);
      return post.call(this,packet,...rest)
    };
    const line=view.state.doc.line(7);
    view.dispatch({changes:{from:line.from,to:line.to,insert:'Theorem 1.5. P(a) and Q(a).'},userEvent:'input.type'});
    await until(()=>states()==='confirmed,review');
    get('checkEdit').click();
    await until(()=>received.length&&idle(),30000);
    assert(states()==='confirmed,invalid','Wrong verdict '+states());
    assert(received[0]===expected,'Expected '+expected+' verified receipts, got '+received);
    get('undo').click();
    await until(()=>view.state.doc.toString()===source);
    get('run').click();
    await until(()=>idle()&&states()==='confirmed,confirmed',30000);
    await wait(500)
  }finally{frame.remove()}
}
try{
  await reopen(1);
  const record=(await entries()).find(r=>r.value.receipt.commands[0][0]==='5');
  assert(record,'Missing record for theorem 1.4.');
  record.value.receipt.code[0]='invalid';
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('proofs','readwrite');
    tx.objectStore('proofs').put(record);tx.oncomplete=resolve;tx.onabort=reject
  });
  await reopen(0);
  return {restored:true,verifiedReceipt:true,rejectedAlteredReceipt:true}
}finally{db.close()}
