// Exercise the real editor in a clean profile via tools/preview_test.py.
// These synthetic statements need no imported theories or saved proof results.
const find=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
function click(id){
  const button=find('#'+id);
  assert(button&&!button.disabled,'Unavailable button '+id);
  button.click();
}
function draft(){
  const drafts=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return drafts?.docs.find(d=>d.id===drafts.current);
}
const idle=()=>find('#stopCompute').disabled;
function editorView(){
  const content=find('.cm-content');
  return content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
}
async function open(text,name){
  const transfer=new DataTransfer(),input=find('#upload');
  transfer.items.add(new File([text],name+'.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(()=>draft()?.source?.includes(text.split('\n').at(-1))&&idle());
}
function inspect(){
  click('file');
  const btn=[...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Proof strategies'));
  assert(btn,'Missing menu');btn.click();
  return find('#dialog').innerText;
}
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
  if(find('#'+id).getAttribute('aria-checked')==='true')click(id);
}
const statements=[
  'Theory 1 (Search records).',
  'Formulators 1.1. P(), Q(), R(), S(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Axiom 1.4. For any x, if Q(x) then R(x).',
  'Lemma 1.5 (first). Q(a).',
  'Theorem 1.6 (second). R(a).',
  'Theorem 1.7 (open). S(a).'
];
const records=()=>draft()?.proofs?.strategies||[];
const labels=()=>[...document.querySelectorAll('.strategyEntry strong')].map(e=>e.textContent);
const oldPost=Worker.prototype.postMessage;
// Use a synthetic nested record to test the display and file format
// independently of search ordering. Worker results remain untouched.
const trace=[{strategy:'Constant Predicate Instantiation',children:[
 {strategy:'Witness selection',children:[{strategy:'Rule matching',children:[]}]},
 {strategy:'Witness selection',children:[]}
]}];
let leaked=false;
Worker.prototype.postMessage=function(msg,...args){
 if(msg.lines&&/originSeal|originKeys|strategySeal|strategy_tree|Constant Predicate Instantiation/.test(JSON.stringify(msg)))leaked=true;
 return oldPost.call(this,msg,...args)
};
async function download(){
 let pending=null;
 const original=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))pending=fetch(this.href).then(r=>r.text());
   else original.call(this)
 };
 try{
   click('file');
   [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
   await until(()=>pending);
   return await pending
 }finally{HTMLAnchorElement.prototype.click=original}
}
await open(statements.join('\n'),'History');
assert(!records().length,'Unexpected records in a file without proofs');
click('computeAllProofs');
await until(idle,45000);
const current=records();
assert(current.length===2,'Expected two successes');
assert(current.every((r,i)=>r.unit===i+5&&r.version==='v22'&&r.deductions===1&&r.depthSum>=1&&r.strategy),'Missing metadata');
assert(current.every(r=>Number.isFinite(r.searchMillis)&&r.searchMillis>=0&&r.tree?.length),'Missing search certificate');
const raw=await download(),adabody=draft().source;
assert(raw.includes('// @proofs v1 ')&&raw.includes('"strategies"')&&raw.endsWith(adabody),'Export lost strategy metadata');
await open(raw,'Roundtrip');
assert(JSON.stringify(records())===JSON.stringify(current),'Reopening the downloaded file lost strategies');
// Construct historical fixtures with the fields and original key order
// used before the introduction of timings and strategy recommendations.
const accepted=current.map(({searchMillis,milo,...old})=>old);
const withTree=accepted.map(({tree,...item},i)=>i?{...item,strategy:'General search'}:{...item,tree:trace});
await open(fixtureFile(withTree),'Nested trace');
assert(JSON.stringify(records())===JSON.stringify(withTree),'Lost event hierarchy during import');
const tracedSource=await download();
await open(tracedSource,'Nested round trip');
assert(JSON.stringify(records())===JSON.stringify(withTree),'Lost event hierarchy during export');
inspect();
assert(labels().length===2&&labels()[1].includes('second'),'Missing valid labels');
const filter=find('#strategyFilter');
assert([...filter.options].some(o=>o.text==='Witness selection (1)'),'Count distinct proofs per strategy');
filter.value='Witness selection';filter.dispatchEvent(new Event('change'));
assert(labels().length===1&&labels()[0].includes('first'),'Filtering missed nested events');
assert(find('.strategyTrace[open] ul ul ul li')?.innerText==='Rule matching','Hierarchy flattened');
assert(find('.strategyTrace[open] ul li')?.innerText.includes('Constant Predicate Instantiation'),'Parent missing');
assert(document.querySelectorAll('.strategyTrace .strategyMatch').length===2,'Repeated events lost');
find('.strategyEntry').click();
assert(!find('#dialog').open,'Selection did not jump');
click('run');
await until(idle,45000);
assert(JSON.stringify(records())===JSON.stringify(withTree),'Recheck discarded valid observations');
const view=editorView(),line=view.state.doc.line(7);
view.dispatch({changes:{from:line.from,insert:'# A comment\n'},userEvent:'input.type'});
await until(()=>draft().source.includes('# A comment'));
assert(records().length===2,'Moving a proof by one line changed its record');
const fromLine=view.state.doc.line(6).from;
view.dispatch({changes:{from:fromLine,insert:'Theorem (unrelated). S(a).\n'},userEvent:'input.type'});
await until(()=>draft().source.includes('unrelated'));
assert(records().map(r=>r.unit).join()==='6,7','Renumbering moved an observation to the wrong proof');
inspect();
assert(labels().length===2&&labels()[0].includes('first')&&labels()[1].includes('second'),'Incorrect mapping after renumbering');
click('close');
const proof=view.state.doc.line(11);
view.dispatch({changes:{from:proof.from,to:proof.to,insert:'Conclude P(a). QED.'},userEvent:'input.type'});
await until(()=>draft().source.includes('Conclude P(a).'));
assert(records().length===1&&records()[0].unit===6,'Editing a proof left a stale record');
await open(raw.replace('"strategySeal":"','"strategySeal":"bad'),'Damaged');
assert(!records().length,'Damaged strategy metadata survived');
assert(draft().proofs.codes.includes('cc'),'Discarding strategy metadata changed verification state');
// Reproduce the published v13 checksum for existing .ada documents.
function fixtureFile(items){
 return raw.replace(/^\/\/ @proofs v1 (.*)$/m,(_,text)=>{
   const record=JSON.parse(text),data=JSON.stringify([record.seal,items]);
   let a=2166136261,b=5381;
   for(let k=0;k<data.length;k++){
     const c=data.charCodeAt(k);
     a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c
   }
   record.strategies=items;
   record.strategySeal=(a>>>0).toString(36)+'.'+(b>>>0).toString(36);
   return '// @proofs v1 '+JSON.stringify(record)
 })
}
const v16records=accepted.map(({tree,...item})=>({...item,version:'v16',strategy:'Aligned facts',tree:trace}));
await open(fixtureFile(v16records),'Prior search');
assert(JSON.stringify(records())===JSON.stringify(v16records),'v16 history changed');
const v17records=accepted.map(({tree,...item})=>({...item,version:'v17',strategy:'Scoped term activation',tree:trace}));
await open(fixtureFile(v17records),'Prior search');
assert(JSON.stringify(records())===JSON.stringify(v17records),'v17 history changed');
const v18records=accepted.map(({tree,...item})=>({...item,version:'v18',strategy:'Conditional term propagation',tree:trace}));
await open(fixtureFile(v18records),'Prior search');
assert(JSON.stringify(records())===JSON.stringify(v18records),'v18 history changed');
const v19records=accepted.map(({tree,...item})=>({...item,version:'v19',strategy:'Guarded predicate abstraction',tree:trace}));
await open(fixtureFile(v19records),'Prior search');
assert(JSON.stringify(records())===JSON.stringify(v19records),'v19 history changed');
const v20records=accepted.map(({tree,...item})=>({...item,version:'v20',strategy:'Independent component scopes',tree:trace}));
await open(fixtureFile(v20records),'Previous search');
assert(JSON.stringify(records())===JSON.stringify(v20records),'v20 history changed');
const v21records=accepted.map(({tree,...item})=>({...item,version:'v21',strategy:"Discharging conditions of a matched rule",tree:trace}));
await open(fixtureFile(v21records),'Prior search');
assert(JSON.stringify(records())===JSON.stringify(v21records),'v21 history changed');
await open(fixtureFile(v21records.map(r=>({...r,version:'v20'}))),'Future method in prior edition');
assert(!records().length&&draft().proofs.codes.includes('cc'),'v20 accepted a v21 method or lost its verdicts');
const v22records=accepted.map(({tree,...item})=>({...item,version:'v22',strategy:"Reversing a supported equation before reduction",tree:trace}));
await open(fixtureFile(v22records),'Current search');
assert(JSON.stringify(records())===JSON.stringify(v22records),'v22 history changed');
await open(fixtureFile(v22records.map(r=>({...r,version:'v21'}))),'Future method in prior edition');
assert(!records().length&&draft().proofs.codes.includes('cc'),'v21 accepted a v22 method or lost its verdicts');
const previous=accepted.map(({tree,...item})=>({...item,version:'v15',strategy:'Guarded congruence',tree:trace}));
await open(fixtureFile(previous),'Previous edition');
assert(JSON.stringify(records())===JSON.stringify(previous),'v15 history changed');
const prior=accepted.map(({tree,...item})=>({...item,version:'v14',strategy:'Nested rule specialisation',tree:trace}));
await open(fixtureFile(prior),'Earlier trees');
assert(JSON.stringify(records())===JSON.stringify(prior),'v14 history changed');
const legacy=accepted.map(({tree,...item})=>({...item,version:'v13',strategy:'Rule matching'}));
const oldFile=fixtureFile(legacy).replace(/^\/\/ @proofs v1 (.*)$/m,(_,text)=>{
 const {generated,originSeal,...record}=JSON.parse(text);
 return '// @proofs v1 '+JSON.stringify(record)
});
await open(oldFile,'Existing records');
assert(draft().proofs.generated==='-----110','Lost the two older whole-proof origins');
assert(JSON.stringify(records())===JSON.stringify(legacy),'v13 history changed');
inspect();
assert(labels().length===2&&!find('.strategyTrace'),'Invented a trace for a legacy proof');
click('close');
let deep=trace;
for(let i=0;i<100;i++)deep=[{strategy:'Rule matching',children:deep}];
for(const tree of [deep,[{strategy:'Unexpected',children:[]}],Array(1030).fill(trace[0])]){
  await open(fixtureFile([{...accepted[0],tree}]),'Bad tree');
  assert(!records().length&&draft().proofs.codes.includes('cc'),'Invalid trace changed proof verdict or survived')
}
const tiny=statements.slice(0,6).join('\n');
await open(tiny,'Single');
for(const id of ['autoRecheck','insertSteps'])if(find('#'+id).getAttribute('aria-checked')!=='true')click(id);
const doc=editorView(),from=doc.state.doc.line(6).to-1;
doc.dispatch({changes:{from,to:from+1},userEvent:'delete.selection'});
doc.dispatch({changes:{from,insert:'.'},userEvent:'input.type'});
await until(()=>idle()&&draft().source.includes('QED.'),30000);
const single=records();
assert(single.length===1,'Single accepted proof lost its strategy');
assert(draft().proofs.generated==='-----1','Single accepted proof lost its origin');
const guided=tiny+'\nThe proof is easy by Axiom 1.3.';
await open(guided,'Explicit');
click('run');await until(idle,30000);
assert(draft().proofs?.codes.endsWith('c'),'The guided control proof was not verified');
assert(!records().length&&draft().proofs.generated==='-----0','An explicit author direction counted as automatic');
assert(!leaked,'Strategy history was sent to a worker');
assert(inspect().includes('No strategies recorded'),'Unexpected results after switching documents');
Worker.prototype.postMessage=oldPost;
return {batch:accepted.length,single:single.length,guided:records().length,nested:withTree.length,legacy:legacy.length};
