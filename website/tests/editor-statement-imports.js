const large=null,archive=null;
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const enc=new TextEncoder();
async function add(id,source,total,parents=[]){
 const hash=await crypto.subtle.digest('SHA-256',enc.encode(source));
 const manuscriptHash=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
 openTest.catalogue[id]={id,title:id,version:1,author:'Test',parents,ancestors:parents,kernel:'60',manuscriptHash,
   proofStats:{provenance:'publisher',version:'0'.repeat(64),kernel:'60',confirmed:total,theorems:total}};
 return {inherited:true,alias:id,title:id,filename:id+'.ada',source,parents,publicationId:id}
}
const calls=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(p,...args){
 if(p.imports?.length){
   const record={id:p.id,size:p.imports.map(x=>x.lines.length),scope:p.snapshot?.publishedStatements&&p.snapshot.bindings.length};
   calls.push(record);
   this.addEventListener('message',({data:m})=>{
     if(m.id===p.id&&m.kind==='result'){record.reused=m.reusedImports;record.error=m.importError;record.done=!!m.rows}
     if(m.id===p.id&&m.kind==='failed')record.error=m.message
   })
 }
 return post.call(this,p,...args)
};
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
async function open(parents,body){
 const input=get('upload'),files=new DataTransfer();
 const source='// @imports '+JSON.stringify(parents)+'\n'+body;
 files.items.add(new File([source],'Cold.ada',{type:'text/plain'}));
 input.files=files.files;
 await input.onchange({target:input});
 await until(()=>idle()&&openTest.state()&&!openTest.state().ready,45000);
 if(!openTest.state().deferred)await until(()=>window.adaCurrentStructure(),30000);
 else await wait(850)
}
const first=await add('first',[
 'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
 'Theorem 1.4 (fact). Q(a).','Conclude by lifting with a: Q(a). QED.'
].join('\n'),1);
const second=await add('second',[
 'Theory 2 (Later).','Theorem 2.1 (consequence). Q(a).','Conclude Q(a). QED.',
 'Theorem-Definition 2.2. R(x) = Q(x).','Introduce R(x) = Q(x). QED.'
].join('\n'),2,['first']);
const source='Theory 3 (Child).\nTheorem 3.1. Q(a).\nConclude as in second.consequence. QED.';
function diagnostic(){
 const j=openTest.state();
 return JSON.stringify({valid:j.identities?.map(Boolean),failure:j.failure,deferred:j.deferred,calls,status:get('checkStatus').textContent})
}
async function confirm(count){
 assert(openTest.state().snapshot?.publishedStatements,'No statement scope '+diagnostic());
 get('run').click();await until(idle,40000);
 assert(document.querySelector('#editor .proofBadge[data-state="confirmed"]')&&
        calls.some(c=>typeof c.id==='number'&&c.reused===count),'Child proof failed '+diagnostic())
}
try{
 await open([first,second],source);
 await confirm(2);
 assert(calls.some(c=>c.id==='inherit-statements'&&c.size.join(',')==='5,3'),'Proof bodies were included '+diagnostic());
 const altered={...first,source:first.source.replace('Conclude by lifting with a: Q(a).','Conclude P(a).')};
 await open([altered],source);
 assert(openTest.state().deferred&&!openTest.state().snapshot,'Changed public copy was trusted '+diagnostic());
 if(large){
   const parent=await add('principles',large,185);
   await open([parent],'Theory 2 (Child).\nTheorem 2.1. For any x we have x = x.\nConclude for any x we have x = x. QED.');
   await confirm(1);
   if(archive){
     const fetchOriginal=window.fetch;
     try{
       const api=openTest.api(),signal=new AbortController().signal;
       const model=await window.adaReadingModel(api.getSource(),['principles'],{signal});
       let requested=0;
       window.fetch=(path,init)=>{
         if(path!=='/api/publications/principles/python-imports')return fetchOriginal(path,init);
         requested++;
         return Promise.resolve(new Response(JSON.stringify({
           kernel:'60',version:window.adaCheckerVersions['60'],
           chain:[{id:'principles',manuscriptHash:openTest.catalogue.principles.manuscriptHash}],
           pythonImports:archive
         })))
       };
       const contexts=await api.getPublicationContexts(model.verification,signal,'60');
       assert(requested===1&&contexts?.length===1,'Archive did not match '+requested+' '+diagnostic());
       const result=await api.checkConfirmedPublication(model,{signal,kernel:'60',contexts,onProgress(){},report(){}});
       assert(result?.complete&&result.reusedImports===1&&result.reusedProofs===1&&result.python.bodies.length===2,
         'Could not release a child of Principles '+JSON.stringify([result?.complete,result?.reusedImports,result?.reusedProofs,result?.pythonError]));
       return {calls,bodies:result.python.bodies}
     }finally{window.fetch=fetchOriginal}
   }
 }
 assert(calls.some(c=>c.id==='structure'&&c.scope===2&&c.done),'Automatic scan missed the public scope '+diagnostic());
 assert(!calls.some(c=>c.id==='inherit-prepare'||c.error),'Replayed imported proofs '+diagnostic());
 return calls
}finally{Worker.prototype.postMessage=post}
