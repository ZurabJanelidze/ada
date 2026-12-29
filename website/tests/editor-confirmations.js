// Run offline via tests/publication_confirmations.py. Use actual strict worker results,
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
const saved=current(),outputs={};
async function inspect(raw,total,valid,label,ids=['first']){
 const api=confirmationTest.api(),signal=new AbortController().signal,kernel='61';
 const model=await adaReadingModel(raw,ids,{signal}),plan=model.verification;
 const contexts=await api.getPublicationContexts(plan,signal,kernel);
 assert(contexts.length===ids.length,'Missing editor snapshot '+label);
 const steps=await api.preparePublicationSteps(plan,signal,()=>{},contexts);
 if(steps)plan.replayLines=steps;
 const result=await api.checkConfirmedPublication(model,{kernel,contexts,signal,onProgress(){},report(){}});
 if(!total){
   assert(!result||!result.reusedProofs&&!result.complete,'Stale confirmation was accepted '+label);
   return
 }
 const summary=JSON.stringify([result?.reusedProofs,result?.reusedImports,result?.complete,result?.verdicts,result?.pythonError]);
 assert(result?.reusedImports===ids.length&&result?.reusedProofs===total&&result?.complete===valid,
    label+' expected '+total+' confirmed and '+ids.length+' inherited, received '+summary);
 if(valid)outputs[label]=result.python.bodies;
 else assert(!result.python,'Unexpected Python download for rejected edition');
 return result
}
const first=await inspect(file(child,saved),3,true,'all confirmed');
assert(first.prerequisites['2.5'].includes('2.4'),'Lost implicit dependency');
await inspect(file('# Intro\n'+child,saved),3,true,'renumbered');
await inspect(file(child+'\nTheorem 2.7. P(a).\nConclude P(a). QED.',saved),3,true,'one new proof');
await inspect(file(child.replace('(Later)','(New title)'),saved),3,true,'new title');
const inserted=child.replace('Theorem 2.4.', 'Theorem 2.4. P(a).\nConclude P(a). QED.\nTheorem 2.5.');
// The fourth proof was already checked at the end of the previous revision.
await inspect(file(inserted,saved),4,true,'inserted proof');
const bad=child.replace('Conclude by advance with a: R(a).','Conclude by last with a: R(a).');
const rejected=await inspect(file(bad,saved),2,false,'forged saved status');
assert(rejected.verdicts['2.5']==='dependent'&&rejected.verdicts['2.6']==='confirmed','Unrelated status lost');
await inspect(file(child.replace('if Q(x) then R(x)','if S(x) then R(x)'),saved),0,false,'changed axiom');
const db=await confirmationTest.db();
function records(){
 return new Promise(resolve=>{
   const req=db.transaction('proofs').objectStore('proofs').getAll();
   req.onsuccess=()=>resolve(req.result)
 })
}
let entries;
await until(async()=>{entries=await records();return entries.length>=3});
confirmationTest.reset();
await inspect(file(child,saved),3,true,'reopened');
const damaged=entries.find(r=>r.value.receipt.commands[0][1]==='Theorem S(a)');
assert(damaged,'No sealed entry');
damaged.value.receipt.code[0]='invalid';
db.transaction('proofs','readwrite').objectStore('proofs').put(damaged);
confirmationTest.reset();
await inspect(file(child,saved),2,true,'damaged cache');
const changed={...parent,publicationId:'second',source:parent.source.replace('Theorem 1.4. Q(a).','Theorem 1.4. P(a).').replace('Conclude by lifting with a: Q(a).','Conclude P(a).')};
const other=file(child,saved,changed);
// The replacement is a different certified publication. Selecting it must
// invalidate only confirmations that depended on the old parent.
confirmationTest.catalogue.second={id:'second',title:changed.title,version:1,author:'Test',
 parents:[],ancestors:[],kernel:'60',manuscriptHash:await confirmationTest.digest(changed.source),
 proofStats:{provenance:'publisher',version:'0'.repeat(64),kernel:'60',confirmed:1,theorems:1}};
await open(other);
const missing=await inspect(other,2,false,'changed import',['second']);
assert(missing.verdicts['2.4']!=='confirmed'&&missing.verdicts['2.6']==='confirmed','Replaced inherited fact still available');
const compact=['Theory 1 (Abbreviations).','Formulators 1.1. P(), Q(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Theorem 1.4. Q(a).','The proof is easy.',
 'Theorem 1.5. For any x, if P(x) then P(x).',
 'Let x be such that P(x). Conclude P(x). QED.'].join('\n');
await open(compact);await check();await verify('compact','----cc');
await inspect('// @proofs v1 '+JSON.stringify(current())+'\n'+compact,2,true,'abbreviated',[]);
const naming=['Theory 1 (Names).','Formulators 1.1. M(,).',
 'Theorem-Definition 1.2. Square(x) = M(x, x).','Introduce Square(x) = M(x, x). QED.',
 'Theorem 1.3. For any x, if Square(x) then Square(x).',
 'Let x be such that Square(x). Conclude Square(x). QED.'].join('\n');
await open(naming);await check();await verify('definition','--cc');
await inspect(naming,2,true,'definition',[]);
// The visible draft and strict kernel can choose different private
// binders in an abbreviated derivation. Preserve the strict operations.
const laws=['Theory 1 (Equality).',
 'Theorem 1.1. For any x we have x = x.',
 'Let x be arbitrary. Let v() be such that v(x). Conclude v(x). We have shown x = x. We have shown that for any x, we have x = x. QED.',
 'Theorem 1.2. For any x, y if x = y then y = x.',
 'Assume we are given x=y. Conclude by Theorem 1.1 with x: x=x. Then y = x. QED.',
 'Theorem 1.3. For any x, y, z if x = y, y = z then x = z.',
 'Assume we are given x = y, y = z. Then x = z. QED.'].join('\n');
await open(laws);await check();await verify('laws','-ccc');
const proofData=current();
assert(Object.keys(proofData.replayLines||{}).length===2,'Lost strict abbreviation steps');
await inspect('// @proofs v1 '+JSON.stringify(proofData)+'\n'+laws,3,true,'private binders',[]);
await inspect(laws+'\nTheorem 1.4. For any x, X(), if contradiction then X(x).\nThe proof is easy.',3,true,'mixed abbreviations',[]);
// Comparability by implication has a nested subargument without a
// display annotation. All three abbreviated deductions must survive.
const comparability=[
 "Theory 1 (Comparability).",
 "Axiom 1.1. For any x, X(), if contradiction then X(x).",
 "Axiom 1.2. For any p, q, P(), Q(), if Law of Excluded Middle, (P(p) ⇒ Q(q)), (¬(P(p)) ⇒ Q(q)) then Q(q).",
 "Theorem (comparability by implication) 1.3. For any p, q, P(), Q(), if Law of Excluded Middle then ((P(p) ⇒ Q(q)) ∨ (Q(q) ⇒ P(p))).",
 "Let p, q, P(), Q() be such that Law of Excluded Middle. Let T(), t be such that (P(p) ⇒ Q(q)) ⇒ T(t), (Q(q) ⇒ P(p)) ⇒ T(t). Assume P(p). Assume Q(q). Conclude P(p). We have shown Q(q) ⇒ P(p). Then T(t). We have shown P(p) ⇒ T(t). Assume ¬(P(p)). Assume P(p). Then contradiction. Conclude by Axiom 1.1 with q, Q(): Q(q). We have shown P(p) ⇒ Q(q). Then T(t). We have shown ¬(P(p)) ⇒ T(t). Conclude by Axiom 1.2 with p, t, P(), T(): T(t). QED."
].join('\n');
await open(comparability);await check();await verify('comparability','---c');
const comparison=current();
assert(Object.keys(comparison.replayLines||{}).length===3,'A nested proof was omitted from the saved steps');
await inspect('// @proofs v1 '+JSON.stringify(comparison)+'\n'+comparability,1,true,'comparability',[]);
return outputs;
