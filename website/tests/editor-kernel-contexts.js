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
const post=Worker.prototype.postMessage,checks=[],preparations=[],aux=[];
const picker=get('proofKernel');
let override;
Worker.prototype.postMessage=function(packet,...args){
  if(packet.imports?.length){
    const record={kernel:picker.value,id:packet.id,candidates:packet.contexts?.length||0,saved:packet.contexts?.[0]};
    if(packet.id==='inherit-prepare'){
      assert(packet.seconds===0&&packet.captureImports,'Inheritance must never start a search');
      preparations.push(record)
    }else if(typeof packet.id==='number'){
      checks.push(record);
      if(override)packet={...packet,contexts:[override]}
    }else aux.push(record);
    this.addEventListener('message',({data:m})=>{
      if(m.kind!=='result'||m.id!==packet.id)return;
      record.reused=m.reusedImports;
      record.failed=m.importError
    })
  }
  return post.call(this,packet,...args)
};
async function open(raw){
  const input=get('upload'),files=new DataTransfer();
  files.items.add(new File([raw],'Child.ada',{type:'text/plain'}));
  input.files=files.files;await input.onchange({target:input});await until(idle)
}
async function replay(version,forced){
  const before=checks.length,count=preparations.length;
  const change=picker.value!==version;
  if(change){picker.value=version;picker.dispatchEvent(new Event('change',{bubbles:true}))}
  override=forced;get('run').click();await until(idle,30000);override=null;
  const check=checks[before];
  assert(check?.kernel===version&&check.candidates===1&&check.reused===(forced?0:1)&&
    document.querySelector('#editor .proofBadge')?.dataset.state==='confirmed',
    'Unexpected v'+version+' replay '+JSON.stringify(check, (k,v)=>k==='saved'?!!v:v)+' '+get('checkStatus').textContent);
  if(change)assert(preparations.length===count+1,'Expected one new analysis after changing to v'+version);
  return check.saved
}
try{
  await open(sample);
  await wait(700);
  assert(preparations.length===0,'Opening a local file verified its imports');
  const current=await replay('65');
  assert(preparations.length===1&&current?.gzip,'No shared background result');
  const language=get('languageMode');
  language.value='ada';language.dispatchEvent(new Event('change',{bubbles:true}));
  await until(()=>document.querySelector('.explicitExpression'),30000);
  assert(aux.some(r=>r.id==='languages'&&r.candidates===1),'Language view missed the shared analysis');
  language.value='source';language.dispatchEvent(new Event('change',{bubbles:true}));
  let download;
  const click=HTMLAnchorElement.prototype.click;
  try{
    HTMLAnchorElement.prototype.click=function(){
      if(this.download.endsWith('.py'))download=fetch(this.href).then(r=>r.text());
      else click.call(this)
    };
    get('file').click();
    [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Export Python theory')).click();
    await until(()=>download,30000);
    const python=await download;
    assert(python.includes('imported_1 = ada.argument(')&&python.includes('imported_1.')&&
           checks.at(-1).reused===1,'Python export lost the inherited argument or rechecked it')
  }finally{HTMLAnchorElement.prototype.click=click}
  get('run').click();await until(idle,30000);
  await open(sample);
  await replay('65');
  assert(preparations.length===1,'Repeated analysis on an unchanged plan');
  const legacy=await replay('53',current);
  await replay('54');
  const v55=await replay('55',legacy);
  const v57=await replay('57',v55);
  const v58=await replay('58',v57);
  const v59=await replay('59',v58);
  const v60=await replay('60',v59);
  const v61=await replay('61',v60);
  const v62=await replay('62',v61);
  const v63=await replay('63',v62);
  const v64=await replay('64',v63);
  await replay('65',v64);
  await open(sample.replace('"first"','"second"'));
  await replay('65');
  assert(preparations.length===14,'Changing edition with the same text must invalidate the cache');
  await open(sample.replace('Q(a). QED.', 'P(a). QED.'));
  get('run').click();await until(idle,30000);
  await until(()=>get('inheritanceStatus')?.textContent.includes('Earlier'));
  assert(!document.querySelector('#editor .proofBadge[data-state="confirmed"]'),'Invalid inheritance borrowed a verified plan');
  assert(preparations.length===15,'Changed premises need a new check');
  assert(aux.every(record=>record.candidates===1),'Auxiliary worker missed the shared analysis');
  return {kernels:checks.map(c=>c.kernel),reused:checks.map(c=>c.reused),independent:preparations.length,aux:aux.length}
}finally{Worker.prototype.postMessage=post}
