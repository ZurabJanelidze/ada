// Offscreen editor test. Seed the browser as if another tab completed training.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const prefs=()=>JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
const draft=()=>{const p=prefs();return p.docs.find(d=>d.id===p.current)};
await until(()=>document.querySelector('.cm-content')&&idle(),40000);
assert(!window.adaMiloTrain&&get('miloAdvice').disabled,'Training must be separate');
const example=adaMilo.shape('Theorem Q(a)');
const hist=example.map(x=>[0,1,2,3].map(j=>+(x===j)));
const model={version:1,trainedAt:new Date().toISOString(),proofs:1,editions:1,strategies:1,failed:0,skipped:0,
 paired:1,pairs:[{first:'Rule matching',second:'Witness selection',count:1}],validation:null,
 rows:[['Rule matching',1,hist,[['Witness selection',1]]]]};
function change(m){
 if(m)localStorage.setItem(adaMilo.key,JSON.stringify(m));
 else adaMilo.clear();
 window.dispatchEvent(new StorageEvent('storage',{key:adaMilo.key}))
}
change(model);
await until(()=>!get('miloAdvice').disabled);
assert(!get('miloAdvice').disabled&&get('miloAdvice').getAttribute('aria-checked')==='false','Milo is opt-in');
get('miloAdvice').click();
assert(prefs().miloAdvice===true,'Preference did not persist');
for(const id of ['autoRecheck','insertSteps']){
 if(get(id).getAttribute('aria-checked')==='true')get(id).click()
}
async function open(lines,name){
 const transfer=new DataTransfer(),input=get('upload');
 transfer.items.add(new File([lines.join('\n')],name+'.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>draft()?.source?.includes('Theorem 1.5')&&idle(),30000)
}
const base=['Theory 1 (Switch).','Formulators 1.1. P(), Q(), R(), a, b.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if Q(x) then R(x).','Theorem 1.5. Q(a).'];
const post=Worker.prototype.postMessage,packets=[],events=[];
Worker.prototype.postMessage=function(p,...rest){
 if(!this.listening){
   this.listening=true;
   this.addEventListener('message',({data})=>{
     if(data.kind==='milo')events.push(data);
     if(data.kind==='failed')console.error(data.message)
   })
 }
 if(p.miloModel)packets.push([p.id,p.miloModel.trainedAt,p.searchEngine]);
 return post.call(this,p,...rest)
};
try{
 for(const engine of ['leo','anna']){
   await open([...base.slice(0,5),engine==='leo'?base[5]:'Theorem 1.5. R(a).'],engine);
   get('searchEngine').value=engine;
   get('searchEngine').dispatchEvent(new Event('change'));
   const n=events.length;
   get('computeAllProofs').click();
   get('adaChatToggle').click();
   const mentor=document.querySelector('#proofLens .lensMentor');
   assert(!mentor.hidden&&mentor.getAttribute('href')==='../team.html#milo'&&
     mentor.querySelector('img').src.endsWith('/milo-sm.webp'),'Missing Milo adviser in active search');
   get('adaChatToggle').click();
   assert(get('miloAdvice').disabled,'Advice switch unlocked while busy');
   await until(idle,50000);
   const methods=draft().proofs?.strategies;
   assert(methods?.length===1&&(methods[0].engine||'leo')===engine,'Missing actual proof strategy '+JSON.stringify(methods)+' '+get('banner').innerText);
   assert(methods[0].searchMillis>=0&&methods[0].tree?.length,'Missing certificate');
   assert(JSON.stringify(methods[0].milo)===JSON.stringify(events.at(-1)?.picks),'Saved recommendations differ');
   assert(events.length>n&&!get('miloOutput').hidden&&get('miloOutput').textContent.includes('Rule matching with Witness selection'),
     'Expected Milo suggestions '+JSON.stringify({events,packets,output:get('miloOutput').textContent}));
   assert(!/miloModel|miloAdvice|trainedAt/.test(JSON.stringify(draft())),'Milo model leaked into manuscript')
 }
 if(!document.querySelector('#editor .adaQedBadge'))get('renderAll').click();
 await until(()=>document.querySelector('#editor .adaQedBadge'));
 document.querySelector('#editor .adaQedBadge').click();
 const certificate=get('adaProofDetails');
 assert(certificate?.querySelector('.adaEngineName')?.textContent==='Anna v4','Wrong engine');
 assert(certificate.querySelector('.adaMiloPair')?.textContent==='Rule matching + Witness selection','Wrong suggestions');
 assert(certificate.querySelector('.adaSearchTime')?.title===draft().proofs.strategies[0].searchMillis+' ms','Wrong timing');
 certificate.querySelector('.adaStrategyTree summary').click();
 await until(()=>certificate.querySelector('.adaTraceRow'));
 certificate.querySelector('.adaProofDismiss').click();
 const count=packets.length;
 change(null);
 await until(()=>get('miloAdvice').disabled);
 assert(get('miloAdvice').disabled,'Removed model still available');
 await open(base,'Plain');
 get('computeAllProofs').click();
 await until(idle,50000);
 assert(packets.length===count&&get('miloOutput').hidden,'Advice sent after model was cleared');
 return {packets,events:events.map(m=>[m.line,m.picks]),plain:draft().proofs.codes}
}finally{Worker.prototype.postMessage=post}
