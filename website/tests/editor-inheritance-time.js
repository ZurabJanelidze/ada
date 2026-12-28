// Hold the real import worker while an individual request is cancelled and
// a short batch is queued. Neither request may spend time on inheritance.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
get('limit').value='4';
for(const type of ['input','change'])get('limit').dispatchEvent(new Event(type,{bubbles:true}));
const parent={title:'Earlier',filename:'Earlier.ada',alias:'Earlier',inherited:true,
  publicationId:'first',parents:[],source:[
    'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
    'Theorem 1.4. Q(a).','Conclude by lifting with a: Q(a). QED.'
  ].join('\n')};
const sample=['// @imports '+JSON.stringify([parent]),'Theory 2 (Child).','Theorem 2.1. Q(a).'].join('\n');
const post=Worker.prototype.postMessage,now=performance.now.bind(performance),packets=[];
let imports=0,resume,elapsed=0;
performance.now=()=>now()+elapsed;
Worker.prototype.postMessage=function(p,...args){
  if(p.id==='inherit-prepare'){
    imports++;
    resume=()=>post.call(this,p,...args);
    return
  }
  if(typeof p.id==='number'&&p.searchLines?.length)packets.push(p);
  return post.call(this,p,...args)
};
const badge=()=>document.querySelector('#editor .proofBadge');
try{
  const input=get('upload'),files=new DataTransfer();
  files.items.add(new File([sample],'Child.ada',{type:'text/plain'}));
  input.files=files.files;await input.onchange({target:input});
  await until(()=>idle()&&badge(),30000);
  assert(imports===0,'Opening a local file ran its inherited proofs');
  badge().click();await until(()=>resume,30000);await wait(200);
  assert(!idle()&&!get('timeLeft').textContent,'The single request started before its imports');
  get('stopCompute').click();await until(idle);
  get('computeAllProofs').click();
  elapsed=600000;await wait(320);
  assert(!idle()&&!packets.length&&!get('timeLeft').textContent,
    'The batch clock started before preparation finished · '+get('timeLeft').textContent);
  resume();
  await until(idle,30000);
  assert(imports===1&&packets.length===1&&packets[0].batchPartial,
    'Cancelled check resumed or imports repeated · '+imports+' preparations and '+packets.length+' searches');
  const seconds=packets[0].seconds;
  assert(seconds>3.5&&seconds<=4&&badge()?.dataset.state==='confirmed',
    'Lost the search budget or the proof · '+seconds+' · '+get('checkStatus').textContent);
  return {imports,seconds,cancelled:true}
}finally{Worker.prototype.postMessage=post;performance.now=now}
