// Run offline via tools/preview_test.py. Use actual strict worker results,
// including one implicit imported premise and a local chain of deductions.
const get=id=>document.getElementById(id),find=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>get('stopCompute').disabled;
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
};
const current=()=>draft()?.proofs;
const summary=()=>JSON.stringify([current()?.codes,current()?.status?.local,current()?.edges,get('checkStatus').textContent]);
const stages=[];
async function open(raw){
 const input=get('upload'),files=new DataTransfer();
 files.items.add(new File([raw],'Dependency status '+stages.length+'.ada',{type:'text/plain'}));
 input.files=files.files;
 await input.onchange({target:input});await until(idle);
 const content=find('.cm-content');
 return content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view
}
async function check(){
 get('run').click();await until(idle,30000)
}
async function verify(stage,codes){
 await wait(460);await until(idle,30000);
 stages.push(stage);
 assert(current()?.codes===codes,stage+' expected '+codes+' '+summary());
 const actual=Array.from(document.querySelectorAll('#editor .proofBadge')).map(b=>b.dataset.state);
 assert(actual.filter(s=>s==='confirmed').length===(codes.match(/c/g)||[]).length,
   stage+' badges '+actual+' '+summary())
}
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps'])if(get(id).getAttribute('aria-checked')==='true')get(id).click();
const parent={title:'Earlier',filename:'Earlier.ada',alias:'Earlier',inherited:true,
 publicationId:'first',parents:[],source:[
 'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
 'Theorem 1.4. Q(a).','Conclude by lifting with a: Q(a). QED.'
 ].join('\n')};
const child=[
 'Theory 2 (Later).','Formulators 2.1. R(), S().',
 'Axiom 2.2 (advance). For any x, if Q(x) then R(x).',
 'Axiom 2.3 (last). For any x, if R(x) then S(x).',
 'Theorem 2.4. R(a).','Conclude by advance with a: R(a). QED.',
 'Theorem 2.5. S(a).','Conclude by last with a: S(a). QED.',
 'Theorem 2.6. For any x, if P(x) then P(x).',
 'Let x be such that P(x). Conclude P(x). QED.'
].join('\n');
const file=(text,proofs,item=parent)=>'// @imports '+JSON.stringify([item])+'\n'+
 (proofs?'// @proofs v1 '+JSON.stringify(proofs)+'\n':'')+text;
let cm=await open(file(child));
await check();
await verify('strict','----ccc');
const saved=current();
assert(saved.status.local.endsWith('011'),'Missing actual import use '+summary());
assert(saved.edges.some(([i,...r])=>i===4&&r.includes(5)),'Missing indirect dependency '+summary());
const changed=child.indexOf('R(a). QED.');
cm.dispatch({changes:{from:changed,to:changed+1,insert:'S'},userEvent:'input.type'});
// Only the proof changed. Its dependent waits for reconfirmation.
await verify('edited','----rdc');
get('undo').click();
await verify('undo','----ccc');
await open(file('# Added in a text editor.\n'+child,saved));
await verify('moved','----ccc');
await open(file(child+'\nTheorem 2.7. P(a).',saved));
await verify('appended','----cccm');
const other={...parent,publicationId:'second',source:parent.source.replace('Theorem 1.4. Q(a).','Theorem 1.4. P(a).').replace('Conclude by lifting with a: Q(a).','Conclude P(a).')};
await open(file(child,saved,other));
await verify('inherited premise replaced','----rrc');
await open(file(child,saved,{...other,source:other.source.replace('P(), Q(), a.', 'P(), Q(), a, b.')}));
await verify('changed vocabulary','----rrr');
await open(file(child,saved));
await verify('restored','----ccc');
const brief=['Theory 1 (Abbreviations).','Formulators 1.1. P(), Q(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Theorem 1.4. Q(a).','The proof is easy.',
 'Theorem 1.5. For any x, if P(x) then P(x).',
 'Let x be such that P(x). Conclude P(x). QED.'].join('\n');
cm=await open(brief);
await check();await verify('compact','----cc');
const original=current().replayLines?.['6.1'];
assert(original?.length,'Missing strictly checked abbreviation '+summary());
cm.dispatch({changes:{from:0,insert:'# Heading\n'},userEvent:'input.type'});
await verify('remapped','----cc');
assert(JSON.stringify(current().replayLines?.['7.1'])===JSON.stringify(original),'Unrelated heading lost operations');
const offset=cm.state.doc.toString().lastIndexOf('Conclude P');
cm.dispatch({changes:{from:offset+9,to:offset+10,insert:'Q'},userEvent:'input.type'});
await verify('unrelated edit','----cr');
assert(JSON.stringify(current().replayLines?.['7.1'])===JSON.stringify(original),'Unrelated proof lost operations');
const withNote='// @proofs v1 '+JSON.stringify(current())+'\n# Another heading\n'+cm.state.doc.toString();
await open(withNote);
await verify('remapped outside editor','----cr');
assert(JSON.stringify(current().replayLines?.['8.1'])===JSON.stringify(original),'External heading lost operations');
return stages
