// TIMEOUT=120000 /opt/anaconda3/bin/python -B tools/preview_test.py public/publication.html /tmp/split-check.png 1100 800 tests/split-check.js
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const load=(name)=>new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src=(location.pathname.includes('/editor/')?'../assets/':'assets/')+name+'.js';
  script.onload=resolve;script.onerror=()=>reject(Error('Missing '+name));document.head.append(script);
});
if(!window.adaReadingModel)await load('reader-model');
if(!window.adaCheckerVersions)await load('checker-version');
if(!window.adaContexts)await load('contexts');
if(!window.checkSplitEdition)await load('split-check');
const root='Theory 1 (Assumptions).\nFormulators 1.1. P(), Q(), a.\nAxiom 1.2. P(a).\nAxiom 1.3 (lifting). For any x, if P(x) then Q(x).';
const next='Theory 2 (Consequences).\nTheorem 2.1 (image). Q(a).\nConclude by Base.lifting with a: Q(a). QED.';
const last='Theory 3 (Inherited).\nTheorem 3.1. Q(a).\nConclude as in Consequences.image. QED.';
const items=[
  {alias:'Base',title:'Assumptions',publicationId:'first',source:root,parents:[]},
  {alias:'Consequences',title:'Consequences',publicationId:'second',source:next,parents:['Base']},
  {alias:'Inherited',title:'Inherited',publicationId:'third',source:last,parents:['Base','Consequences']}
].map(item=>({...item,filename:item.alias+'.ada',inherited:true}));
const plans=items.map(({source,publicationId:id,title},i)=>({
  raw:(i?'// @imports '+JSON.stringify(items.slice(0,i))+'\n':'')+'// @cover v1 '+JSON.stringify({title})+'\n'+source,
  kernel:'60',id,title,version:'v1',ancestors:items.slice(0,i).map(item=>item.publicationId)
}));
const progress=[],log=message=>progress.push(message),checks=[];
const Worker=window.Worker,contexts=[];
window.Worker=class extends Worker {
  constructor(...args){
    super(...args);
    this.addEventListener('message',({data})=>{
      if(data.complete===true)contexts.push(data.reusedImports);
    });
  }
};
for(const [index,plan] of plans.entries()){
  const {proofStats:p,python}=await window.checkSplitEdition(plan,log,{produceContext:index<2});
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(plan.raw));
  assert(p.sourceHash===Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join(''),'Wrong source binding');
  assert(p.kernel==='60'&&p.version===window.adaCheckerVersions['60'],'Wrong checker');
  assert(p.complete&&p.confirmed===(index?1:0)&&p.theorems===p.confirmed,'Unconfirmed result');
  assert(p.stamps.join()===(index?(index+1)+'.1':''),'Unexpected theorem stamp');
  assert(python.kernel==='60'&&!python.boolean&&python.bodies.length===index+1,'Incomplete Python chain');
  assert(python.bodies.at(-1).includes('theory = ada.argument('),'Missing main module');
  checks.push(p.confirmed);
}
window.Worker=Worker;
assert(contexts.join()==='0,1,2','Checked statements were not reused: '+contexts.join());
async function fails(plan,pattern,opts){
  try{await window.checkSplitEdition(plan,log,opts)}
  catch(error){assert(pattern.test(String(error)),String(error));return}
  throw Error('Accepted an invalid plan');
}
await fails({...plans[1],raw:plans[1].raw.replace('Conclude by Base.lifting with a: Q(a). QED.','')},/confirm|unfinished/);
await fails({...plans[1],ancestors:[]},/imports/);
await fails({...plans[2],kernel:'99'},/kernel/);
const cancel=new AbortController();
cancel.abort();
await fails(plans[0],/AbortError/,{signal:cancel.signal});
const abbreviated={
  ...plans[0],raw:'// @proofs v1 '+JSON.stringify({replayLines:{'3.3':[['restate','[F[x]]']]}})+'\n'+
    'Theory 1.\nTheorem 1.1. For any x we have x = x.\n'+
    'Let x be arbitrary. Assume we are given F(x). Conclude F(x) by citation. '+
    'We have shown x = x. We have shown that for any x, we have x = x. QED.'
};
const proof=await window.checkSplitEdition(abbreviated,log,{produceContext:false});
assert(proof.proofStats.confirmed===1,'Did not replay a recorded proof');
await fails({...abbreviated,raw:abbreviated.raw.replace('"restate"','"assume"')},/confirm/);
const legacy=await window.checkSplitEdition({...plans[0],kernel:'53'},log,{produceContext:false});
assert(legacy.python.kernel==='53'&&legacy.proofStats.kernel==='53'&&legacy.proofStats.version===window.adaCheckerVersions['53'],'Legacy publication kernel mismatch');
assert(!document.querySelector('iframe[title="ADA publication layout"]'),'Reader frame leaked');
return {checks,reused:contexts,recorded:proof.proofStats.confirmed,messages:progress.length,legacy:legacy.python.kernel,rejected:5}
