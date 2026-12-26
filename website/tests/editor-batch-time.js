// Offscreen integration with the real worker. Hold the verification of proof
// two, after the first insertion. A third, provable goal must never start.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const click=id=>get(id).click();
await until(()=>document.querySelector('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps'])if(get(id).getAttribute('aria-checked')==='true')click(id);
const limit=n=>{
  get('limit').value=String(n);
  for(const type of ['input','change'])get('limit').dispatchEvent(new Event(type,{bubbles:true}))
};
const written='Conclude by Axiom 1.3 with a: Q(a). QED.';
const source=[
  'Theory 1 (Time).','Formulators 1.1. P(), Q(), R(), S(), T(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Axiom 1.4. For any x, if Q(x) then R(x).',
  'Axiom 1.5. For any x, if R(x) then S(x).',
  'Axiom 1.6. For any x, if S(x) then T(x).',
  'Lemma 1.7. Q(a).',written,'Theorem 1.8. R(a).',
  'Theorem 1.9. S(a).','Theorem 1.10. T(a).'
];
async function open(lines){
  const transfer=new DataTransfer(),input=get('upload');
  transfer.items.add(new File([lines.join('\n')],'Budget.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});await until(idle);
  click('run');await until(idle,30000);
}
const text=()=>{
  const el=document.querySelector('.cm-content');
  return (el.cmView?.view||el.cmView?.rootView?.view||el.cmTile.root.view).state.doc.toString()
};
const events=[],packets=[],seen=new WeakSet(),post=Worker.prototype.postMessage;
let hold=false,held=false;
Worker.prototype.postMessage=function(packet,...args){
  if(!seen.has(this)){
    seen.add(this);
    this.addEventListener('message',({data})=>{
      if(data.kind==='search'&&data.seconds>0)events.push(data.line)
    })
  }
  if(typeof packet.id==='number'){
    packets.push(packet);
    if(hold&&packet.batchPartial){
      const count=packets.filter(p=>p.searchLines?.length).length;
      if(count===1&&packet.searchLines?.length){
        setTimeout(()=>post.call(this,packet,...args),420);return
      }
      if(count===2&&!packet.searchLines?.length){held=true;return}
    }
  }
  return post.call(this,packet,...args)
};
const reset=()=>{packets.length=events.length=0};
try{
  limit(2);await open(source);reset();
  hold=true;
  const start=performance.now();
  click('computeAllProofs');
  await until(()=>held||idle(),8000);
  assert(held,'The second verification was never reached');
  const budgets=packets.map(p=>p.seconds);
  assert(budgets.length===4&&budgets[2]<1.65&&budgets.every((n,i)=>n>0&&n<=2&&(!i||n<=budgets[i-1])),
    'Search or replay received a fresh budget '+budgets);
  assert(events.length===2&&packets.every(p=>p.searchLines.length<=1),'Extra searches '+events);
  await wait(150);
  assert(parseFloat(get('timing').textContent.split(' ')[1])>=.5,'Clock reset between proofs');
  assert(get('timeLeft').textContent.startsWith('Batch'),'No shared countdown');
  await until(idle,4500);
  const elapsed=(performance.now()-start)/1000;
  const partial=text();
  assert(elapsed>=1.95&&elapsed<2.8&&/time limit reached.*Kept 1 checked proof/.test(get('checkStatus').textContent),
    'Timeout or status incorrect '+elapsed+' '+get('checkStatus').textContent);
  const last=get('timing').textContent;
  assert(/^Last 2\.\d\s+s$/.test(last)&&!get('timeLeft').textContent,'Missing batch time '+last);
  assert(packets.length===4&&partial.includes(written)&&(partial.match(/QED\./g)||[]).length===2&&
    partial.endsWith(source.slice(-2).join('\n')),'Unverified insertion or continued after expiry');
  const searched=events.slice();
  hold=false;reset();
  get('searchEngine').value='anna';get('searchEngine').dispatchEvent(new Event('change'));
  limit(10);click('computeAllProofs');await until(idle,30000);
  assert(packets[0].seconds>8&&packets.every(p=>p.searchEngine==='anna'),'Retry lost new budget or engine');
  assert(events.length===2&&!events.includes(searched[0])&&text().startsWith(partial.slice(0,partial.indexOf('Theorem 1.9.')))&&
    (text().match(/QED\./g)||[]).length===4,'Retry failed to preserve committed proofs '+events);
  const retried=events.slice(),full=text();
  reset();click('computeAllProofs');await wait(250);
  assert(idle()&&!packets.length&&text()===full,'A complete manuscript ran again');
  // A verified inline request can be expanded using its strict checked steps.
  await open([...source.slice(0,10),'The proof is easy.',source[10]]);
  reset();click('computeAllProofs');await until(idle,30000);
  assert(events.length===1&&!text().includes('The proof is easy.')&&(text().match(/QED\./g)||[]).length===3,
    'Checked compact proof recomputed or lost '+events+' '+text());
  return {elapsed,budgets,searched,retried,expandedWithoutSearch:true}
}finally{Worker.prototype.postMessage=post}
