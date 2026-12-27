// Use tools/preview_test.py with a fresh profile. Reopen each file in an
// independent editor sharing only the origin's browser storage.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const parent={title:'Earlier',filename:'Earlier.ada',alias:'Earlier',inherited:true,
  publicationId:'first',parents:[],source:[
    'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
    'Theorem 1.4. Q(a).','Conclude by lifting with a: Q(a). QED.'
  ].join('\n')};
const source=['Theory 2 (Child).','Theorem 2.1. Q(a).','Conclude Q(a). QED.'].join('\n');
const sample='// @imports '+JSON.stringify([parent])+'\n'+source;
async function run(w,raw,expected){
  const get=id=>w.document.getElementById(id),idle=()=>get('stopCompute').disabled;
  await until(()=>get('proofKernel')&&w.document.querySelector('.cm-content')&&idle(),30000);
  if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
  const post=w.Worker.prototype.postMessage,click=w.HTMLAnchorElement.prototype.click;
  let analyzed=0,reused=0,pending;
  w.Worker.prototype.postMessage=function(p,...rest){
    if(p.id==='inherit-prepare')analyzed++;
    if(typeof p.id==='number'&&p.imports?.length){
      this.addEventListener('message',({data:m})=>{
        if(m.kind==='result'&&m.id===p.id)reused+=m.reusedImports
      })
    }
    return post.call(this,p,...rest)
  };
  w.HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))pending=w.fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    const dt=new w.DataTransfer(),input=get('upload');
    dt.items.add(new w.File([raw],'Child.ada',{type:'text/plain'}));
    input.files=dt.files;
    await input.onchange({target:input});await until(idle);
    get('run').click();await until(idle,30000);
    assert(analyzed===expected&&reused===1,'Expected '+expected+' new analyses. Got '+analyzed+' and reused '+reused);
    get('file').click();
    [...w.document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
    await until(()=>pending);
    const text=await pending;
    assert(text.endsWith(source),'Changed manuscript on save');
    const header=JSON.parse(text.split('\n')[0].slice('// @imports '.length));
    assert(header.gzip&&header.analysis?.gzip&&header.analysis?.mac,'Missing signed analysis in .ada file');
    assert(!w.localStorage.getItem('ada-proof-editor-v1').includes(header.analysis.mac),'Attachment leaked into working draft');
    return header
  }finally{
    w.HTMLAnchorElement.prototype.click=click;
    w.Worker.prototype.postMessage=post
  }
}
async function reopen(text,expected){
  localStorage.removeItem('ada-proof-editor-v1');
  const frame=document.createElement('iframe');
  frame.src=location.href;
  document.body.append(frame);
  try{
    await until(()=>frame.contentWindow.document.getElementById('upload'),30000);
    return await run(frame.contentWindow,text,expected)
  }finally{frame.remove()}
}
async function clearPlans(){
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('ada-editor-inheritance');
    request.onsuccess=()=>resolve(request.result);request.onerror=reject
  });
  await new Promise((resolve,reject)=>{
    const tx=db.transaction('plans','readwrite');
    tx.objectStore('plans').clear();tx.oncomplete=resolve;tx.onabort=reject
  });
  db.close()
}
const saved=await run(window,sample,1);
await reopen(sample,0); // only IndexedDB
await clearPlans();
const attached='// @imports '+JSON.stringify(saved)+'\n'+source;
await reopen(attached,0); // only authenticated attachment
await clearPlans();
saved.analysis.mac=(saved.analysis.mac[0]==='A'?'B':'A')+saved.analysis.mac.slice(1);
await reopen('// @imports '+JSON.stringify(saved)+'\n'+source,1);
return {saved:true,disk:true,attachment:true,rejectedEdit:true}
