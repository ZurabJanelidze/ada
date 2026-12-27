// Real editor + worker. Two patterns learned from proofs in a different
// notation now denote a local and an inherited theorem in this manuscript.
const id=name=>document.getElementById(name),idle=()=>id('stopCompute').disabled;
const prefs=()=>JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
const draft=()=>prefs().docs.find(d=>d.id===prefs().current);
const events=[];
const output=()=>id('miloOutput').textContent;
const assert=(ok,why)=>{if(!ok)throw Error(why+' '+JSON.stringify({events,output:output(),
  message:id('banner').textContent,source:draft()?.source?.slice(-390)}))};
function set(name,value){
 const node=id(name);
 node.value=String(value);
 for(const type of ['input','change'])node.dispatchEvent(new Event(type,{bubbles:true}))
}
await until(()=>document.querySelector('.cm-content')&&idle(),40000);
const {key,theoremKey,theoremFeatures,shape}=adaMilo;
const hist=features=>features.map(k=>[0,1,2,3].map(i=>+(k===i)));
const features=hist(theoremFeatures('Theorem V(b)'));
const theorems={edges:2,proofs:1,editions:1,validation:null,rows:[
 [theoremKey('Lemma U(b)'),1,features],
 [theoremKey('Theorem For any t, if U(t) then V(t)'),1,features]]};
const model={version:1,trainedAt:new Date().toISOString(),proofs:0,editions:1,strategies:0,failed:0,
  skipped:0,paired:0,pairs:[],validation:null,rows:[],theorems};
const parent=['Theory 1 (Parent).','Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4 (lifting). For any x, if P(x) then Q(x).',
  'Let x be such that P(x). Conclude by Axiom 1.3 with x: Q(x). QED.'].join('\n');
const imports=[{source:parent,title:'Parent',filename:'Parent.ada',alias:'Earlier',inherited:true}];
const post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 if(!this.listening){
   this.listening=true;
   this.addEventListener('message',({data})=>{if(data.kind==='milo')events.push(data)})
 }
 return post.call(this,packet,...rest)
};
try{
 for(const control of ['autoRecheck','insertSteps'])
   if(id(control).getAttribute('aria-checked')==='true')id(control).click();
 if(id('proofKernel').value!=='60')set('proofKernel','60');
 for(const mixed of [false,true]){
   if(mixed)Object.assign(model,{trainedAt:new Date().toISOString(),proofs:1,strategies:1,
     rows:[['Rule matching',1,hist(shape('Theorem V(b)')),[]]]});
   localStorage.setItem(key,JSON.stringify(model));
   window.dispatchEvent(new StorageEvent('storage',{key}));
   await until(()=>!id('miloAdvice').disabled);
   if(id('miloAdvice').getAttribute('aria-checked')!=='true')id('miloAdvice').click();
   assert(prefs().miloAdvice,'Milo was unavailable');
   const name=mixed?'Mixed':'Graph';
   const lines=['// @imports '+JSON.stringify(imports),'Theory 2 ('+name+').',
     'Theorem 2.1 (starting point). P(a).','Conclude by Earlier.Axiom 1.2: P(a). QED.',
     'Theorem 2.2 (destination). Q(a).'];
   const files=new DataTransfer(),input=id('upload');
   files.items.add(new File([lines.join('\n')],name+'.ada',{type:'text/plain'}));
   input.files=files.files;
   await input.onchange({target:input});
   await until(()=>idle()&&draft()?.source.includes('destination'),30000);
   set('limit',0);id('run').click();await until(idle,40000);
   const n=events.length;
   set('limit',10);id('computeAllProofs').click();await until(idle,50000);
   const last=events.at(-1);
   assert(events.length>n&&last.theorems?.length===2,'Missing learned recommendations');
   assert(!id('miloOutput').hidden&&output().includes('Theorem 2.1 (starting point)')&&
     output().includes('Parent · Theorem 1.4 (lifting)'),'Missing readable references');
   assert(output().includes('Rule matching')===mixed,'Wrong strategy recommendations');
   assert(draft().proofs?.strategies?.length===1,'Missing generated proof');
   assert(!/miloModel|trainedAt|theoremKey/.test(JSON.stringify(draft())),'Model leaked into draft');
   set('limit',0);id('run').click();await until(idle,40000);
   assert(!document.querySelector('#editor .proofBadge[data-state="missing"]'),'Proof failed replay')
 }
 return {events,output:output(),source:draft().source.slice(-320)}
}finally{Worker.prototype.postMessage=post}
