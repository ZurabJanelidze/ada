// Run with tools/preview_test.py. No network or publication catalogue needed.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>get('proofKernel')&&document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const parent={title:'Earlier',filename:'Earlier.ada',alias:'Earlier',inherited:true,
  publicationId:'first',parents:[],source:[
    'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
    'Theorem 1.4. Q(a).','Conclude by lifting with a: Q(a). QED.'
  ].join('\n')};
const sample=['// @imports '+JSON.stringify([parent]),'Theory 2 (Child).',
  'Theorem 2.1. Q(a).','Conclude Q(a). QED.'].join('\n');
const input=get('upload'),files=new DataTransfer();
files.items.add(new File([sample],'Child.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const post=Worker.prototype.postMessage,original=window.adaContexts,checks=[],shared=[];
const picker=get('proofKernel');
let published,override;
window.adaContexts={
  resolve(){
    shared.push(picker.value);
    return published?[published]:[]
  },
  remember(items,mode,context){
    shared.push(picker.value);
    published={...context,length:items.length}
  }
};
Worker.prototype.postMessage=function(packet,...args){
  if(packet.imports?.length&&typeof packet.id==='number'){
    const check={kernel:picker.value,candidates:packet.contexts?.length||0,saved:packet.contexts?.[0]};
    checks.push(check);
    if(override)packet={...packet,contexts:[override]};
    this.addEventListener('message',({data:m})=>{
      if(m.kind!=='result'||m.id!==packet.id)return;
      check.reused=m.reusedImports;
    })
  }
  return post.call(this,packet,...args)
};
async function replay(version,candidates,reuse,forced){
  const before=checks.length;
  picker.value=version;picker.dispatchEvent(new Event('change',{bubbles:true}));
  override=forced;get('run').click();await until(idle,30000);
  const check=checks[before];
  assert(check?.kernel===version&&check.candidates===candidates&&check.reused===reuse&&
    document.querySelector('#editor .proofBadge')?.dataset.state==='confirmed',
    'Unexpected v'+version+' replay '+JSON.stringify(check, (k,v)=>k==='saved'?!!v:v)+' '+get('checkStatus').textContent);
  return check.saved
}
try{
  await replay('53',0,0);
  assert(published?.gzip,'No legacy import was recorded');
  // Deliberately forward a correctly hashed v53 snapshot to v55. Its worker
  // must still reject it and recalculate the entire import from source.
  await replay('55',0,0,published);
  await replay('54',1,1);
  const local=await replay('55',1,1);
  assert(local?.gzip,'No independent v55 import was recorded');
  await replay('53',1,0,local);
  await replay('57',0,0,local);
  const current=await replay('57',1,1);
  assert(current?.gzip,'No independent v57 import was recorded');
  await replay('55',1,0,current);
  await replay('57',1,0,published);
  await replay('57',1,1);
  await replay('58',0,0,current);
  const previous=await replay('58',1,1);
  assert(previous?.gzip,'No independent v58 import was recorded');
  await replay('57',1,0,previous);
  await replay('58',1,0,published);
  await replay('58',1,1);
  await replay('59',0,0,previous);
  const latest=await replay('59',1,1);
  assert(latest?.gzip,'No independent v59 import was recorded');
  await replay('58',1,0,latest);
  await replay('59',1,0,published);
  await replay('59',1,1);
  await replay('60',0,0,latest);
  const unified=await replay('60',1,1);
  assert(unified?.gzip,'No independent v60 import was recorded');
  await replay('59',1,0,unified);
  await replay('60',1,0,published);
  await replay('60',1,1);
  assert(!shared.some(k=>['55','57','58','59','60'].includes(k)),'Local contexts touched the shared publication cache');
  return {kernels:checks.map(c=>c.kernel),reused:checks.map(c=>c.reused)}
}finally{
  Worker.prototype.postMessage=post;
  window.adaContexts=original
}
