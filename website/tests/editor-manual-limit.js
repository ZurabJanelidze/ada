// A manually requested search in a written paragraph used to stop at ten
// minutes even with the slider at ten hours. Test the times received by
// Python, without waiting for the clock to run down.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>document.querySelector('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps'])
  if(get(id).getAttribute('aria-checked')==='true')get(id).click();
const limit=get('limit');
function setTime(value){
  limit.value=value;
  for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}))
}
setTime(limit.max);
const source=[
  'Theory 1 (Manual time).','Formulators 1.1. P(), Q(), R(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).','Then Q(a). QED.','Theorem 1.5. R(a).'
].join('\n');
const badge=n=>document.querySelector('#editor .proofBadge[data-line="'+n+'"]');
async function open(text=source){
  const dt=new DataTransfer(),input=get('upload');
  dt.items.add(new File([text],'Manual time.ada',{type:'text/plain'}));
  input.files=dt.files;
  await input.onchange({target:input});await until(()=>idle()&&badge(5));
}
const post=Worker.prototype.postMessage,seen=new WeakSet(),events=[],packets=[];
let arm=false,held=false;
Worker.prototype.postMessage=function(p,...args){
  if(!seen.has(this)){
    seen.add(this);
    this.addEventListener('message',({data})=>{
      if(data.kind==='search'&&data.seconds>0)events.push(data.seconds)
    })
  }
  if(typeof p.id==='number')packets.push(p);
  if(arm&&!held&&typeof p.id==='number'&&p.retry){
    held=true;
    const receive=this.onmessage;
    this.onmessage=e=>{
      if(e.data.kind==='search'&&e.data.seconds>0)receive.call(this,e)
    }
  }
  return post.call(this,p,...args)
};
try{
  for(const button of ['confirm','checkEdit','run']){
    const proof='\nThen Q(a). QED.';
    await open(button==='checkEdit'?source.replace(proof,''):source);
    if(button==='checkEdit'){
      const el=document.querySelector('.cm-content');
      const view=el.cmView?.view||el.cmView?.rootView?.view||el.cmTile.root.view;
      const from=view.state.doc.line(5).to;
      view.dispatch({changes:{from,insert:proof},selection:{anchor:from+proof.length},userEvent:'input.type'});
      await wait(200)
    }
    const before=events.length;
    (button==='confirm'?badge(5):get(button)).click();
    await until(idle,30000);
    assert(events[before]===36000&&badge(5)?.dataset.state==='confirmed',
      button+' received '+events.slice(before)+' · '+get('checkStatus').textContent)
  }
  // A manual time change on a running recheck must retain the whole
  // manuscript request. Hold its first response until the slider moves.
  setTime(10);
  const before=events.length;
  arm=true;
  get('run').click();await until(()=>held&&events.length>before);
  setTime(limit.max);
  await until(()=>idle()&&events.length>before+1,30000);
  assert(events[before]===10&&events[before+1]===36000&&packets.at(-1).retry,
    'The restarted manual check lost the new limit or the original request '+events);
  assert(packets.at(-1).cut===0,'The restarted full check reused a partial result');
  badge(7).click();await until(idle,30000);
  const miss=get('checkStatus').textContent;
  assert(miss.includes('before the time limit')&&miss.includes('used of 36000 s')&&events.at(-1)===36000,
    'Early strategy exhaustion was reported as a timeout · '+miss);
  return {events,fullCheck:true,miss};
}finally{Worker.prototype.postMessage=post}
