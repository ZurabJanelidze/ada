// Run with tools/preview_test.py. The chain 1.4 -> 1.5 -> 1.7 -> 1.9
// crosses two independent results, 1.6 and 1.8.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const auto=enabled=>{if(q('#autoRecheck').getAttribute('aria-checked')!==String(enabled))q('#autoRecheck').click()};
auto(false);
if(q('#insertSteps').getAttribute('aria-checked')==='true')q('#insertSteps').click();
q('#limit').value=0;q('#limit').dispatchEvent(new Event('change',{bubbles:true}));
const lines=[
  'Theory 1 (Selective).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.',
  'Theorem 1.6. P(a).',
  'Conclude as in Axiom 1.2. QED.',
  'Theorem 1.7. Q(a).',
  'Conclude as in Theorem 1.5. QED.',
  'Theorem 1.8. For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). QED.',
  'Theorem 1.9. Q(a).',
  'Conclude as in Theorem 1.7. QED.'
];
async function open(raw,name){
  const input=q('#upload'),transfer=new DataTransfer();
  transfer.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
  input.files=transfer.files;await input.onchange({target:input});
  await until(()=>idle()&&states().length===6,30000)
}
async function download(){
  const click=HTMLAnchorElement.prototype.click;
  let file;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    q('#file').click();
    all('#pop button').find(b=>b.textContent.includes('Download source')).click();
    await until(()=>file);
    return await file
  }finally{HTMLAnchorElement.prototype.click=click}
}
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const states=()=>all('#editor .proofBadge').map(node=>node.dataset.state);
const confirmed=()=>states().length===6&&states().every(state=>state==='confirmed');
const claimLines=[5,7,9,11,13,15],affected=[7,11,15];
function edit(n,insert){
  const line=view.state.doc.line(n);
  view.dispatch({changes:{from:line.from,to:line.to,insert},userEvent:'input.type'})
}
// Worker packets may send just the suffix of an earlier plan. Count only
// proofs the checker must execute, excluding deferred steps and receipts.
const plans=new Map(),packets=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(p,...args){
  if(typeof p.id==='number'&&p.lines){
    const prior=plans.get(p.previous),cut=p.cut||0;
    const commands=(prior?.commands.slice(0,cut)||[]).concat(p.lines);
    const numbers=(prior?.numbers.slice(0,cut)||[]).concat(p.numbers);
    plans.set(p.id,{commands,numbers});
    const skipped=new Set((p.confirmations||[]).flatMap(([positions])=>positions));
    const deferred=new Set(p.deferProofLines||[]);
    const active=[];
    commands.forEach((line,i)=>{
      if(skipped.has(i)||deferred.has(numbers[i]))return;
      const match=line.match(/^Proof !checking @(\d+)$/);
      if(match)active.push(+match[1])
    });
    const groups=(p.proofGroups||[]).map(([indices])=>+numbers[indices[0]]);
    packets.push({active,groups})
  }
  return post.call(this,p,...args)
};
let frame,lost;
function watch(){
  for(const n of [5,9,13])if(q('#editor .proofBadge[data-line="'+n+'"]')?.dataset.state!=='confirmed')
    lost??=n+' in '+states();
  frame=requestAnimationFrame(watch)
}
async function checked(stage,expected){
  await until(()=>packets.length&&idle(),30000);
  await wait(400);
  for(const field of ['groups','active']){
    const actual=packets.flatMap(p=>p[field]);
    assert(actual.join()===expected.join(),stage+' checked the wrong '+field+' '+JSON.stringify(packets))
  }
  assert(!lost,stage+' lost an unrelated confirmation on line '+lost);
  packets.length=0
}
const changed='Theorem 1.5. P(a) and Q(a).';
try{
  await open(lines.join('\n'),'Selective');
  q('#run').click();await checked('Initial check',claimLines);
  assert(confirmed(),'Initial confirmations '+states());
  const saved=await download();
  watch();
  edit(8,'Conclude as in Theorem 1.4. Conclude as in Theorem 1.4. QED.');
  await wait(400);
  assert(!packets.length&&states()[1]!=='confirmed','Did not queue the proof edit '+states());
  q('#checkEdit').click();await checked('Proof edit',[7]);
  assert(confirmed(),'Proof edit left pending results '+states());
  auto(true);await until(idle);
  edit(7,changed);await checked('Statement edit',affected);
  assert(states()[1]==='invalid','Changed statement kept an invalid proof '+states());
  edit(7,lines[6]);await checked('Statement restored',affected);
  assert(confirmed(),'Restoring the statement left pending results '+states());
  auto(false);cancelAnimationFrame(frame);

  // Reopening restores saved confirmations without a live worker snapshot.
  await open(saved,'Reopened');
  await until(confirmed);
  assert(!packets.length,'Opening the saved manuscript checked the proofs');
  watch();edit(7,changed);await wait(400);
  assert(!packets.length&&affected.every(n=>states()[claimLines.indexOf(n)]!=='confirmed'),
    'Wrong pending results after reopening '+states());
  q('#checkEdit').click();await checked('Reopened statement edit',affected);
  assert(states()[1]==='invalid','Reopened statement kept an invalid proof '+states());
  cancelAnimationFrame(frame);

  // A statement may be known before its independent proof is read. Keep
  // that proof confirmed when the earlier copy changes, but still follow
  // the explicit citation and its descendants.
  const repeated=lines.slice();
  repeated[8]='Theorem 1.6. Q(a).';
  repeated[9]='Conclude by Axiom 1.3 with a: Q(a). QED.';
  await open(repeated.join('\n'),'Independent repeated assertion');
  q('#run').click();await checked('Repeated assertions',claimLines);
  assert(confirmed(),'Repeated statements failed to check '+states());
  edit(6,'Conclude P(a). QED.');await wait(450);
  assert(states().join()==='review,dependent,confirmed,dependent,confirmed,dependent',
    'An independently proved repetition lost its confirmation '+states());
  return {proof:[7],statement:affected,reopened:affected,repeated:true}
}finally{
  cancelAnimationFrame(frame);
  Worker.prototype.postMessage=post
}
