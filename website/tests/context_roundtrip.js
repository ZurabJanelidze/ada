// Each call uses a fresh strict publication worker. Only pass the serialized
// context across the boundary, as a published edition would.
const chain=JSON.parse(document.getElementById('chain').textContent);
const runs=[];
function assert(ok,message){
  if(!ok)throw Error(message);
}
async function readModel(item,imports=[]){
  const raw=item.raw??[
    item.useBoolean?'// @use ADA_Boolean':'',
    imports.length?'// @imports '+JSON.stringify(imports):'',
    item.displays?'// @displays v1 '+JSON.stringify(item.displays):'',
    item.source
  ].filter(Boolean).join('\n');
  const model=await window.adaReadingModel(raw,imports.map(x=>x.publicationId));
  assert(model.verification.imports.length===imports.length,'Incomplete import list');
  assert(model.verification.claims.length===model.counts.theorems,'Incomplete claim list');
  return model;
}
async function plan(item,imports){
  return (await readModel(item,imports)).verification;
}
async function check(label,input,contexts=[],reuse=0,valid=true){
  const events=[],start=performance.now();
  let prepareAt;
  const result=await window.adaCheckEdition(input,{
    produceContext:true,contexts,
    onProgress(event){
      events.push(event);
      if(chain&&event.checked&&event.checked%100===0)
        console.log(label,event.inherited?'inherited':'local',event.confirmed,'verified');
    },
    onPrepare(){
      prepareAt=performance.now();
      if(chain)console.log(label,'preparing context');
    }
  });
  const end=performance.now();
  const local=events.filter(e=>!e.inherited);
  const inherited=events.filter(e=>e.inherited);
  const pending=input.imports.slice(reuse).reduce((n,item)=>n+item.proofs.length,0);
  const summary={label,elapsedMs:Math.round(end-start),prepareMs:Math.round(end-(prepareAt??end)),
    reused:result.reusedImports,inherited:inherited.at(-1)?.checked||0,
    local:local.at(-1)?.checked||0,confirmed:result.confirmed,contextChars:result.context?.gzip?.length||0};
  runs.push(summary);
  console.log(JSON.stringify(summary));
  assert(result.reusedImports===reuse,label+' expected '+reuse+' reused imports');
  assert(summary.inherited===pending&&(pending?inherited.at(-1).confirmed===pending:!inherited.length),
    label+' expected '+pending+' inherited proofs to run');
  assert(inherited.every(e=>e.reusedImports===reuse),label+' incorrect inherited progress denominator');
  assert(summary.local===input.claims.length&&(local.at(-1)?.confirmed??0)===result.confirmed,
    label+' incomplete local proof progress');
  assert(local.every((e,i)=>e.confirmed<=e.checked&&(!i||e.checked>=local[i-1].checked&&
    e.confirmed>=local[i-1].confirmed)),label+' invalid progress counter');
  assert(result.complete===valid,label+' unexpected verdict '+JSON.stringify(result.verdicts));
  assert((prepareAt!==undefined)===valid,label+' unexpected context preparation phase');
  if(valid){
    assert(result.confirmed===input.claims.length&&
      JSON.stringify(result.stamps)===JSON.stringify(input.claims.map(x=>x.stamp)),label+' lost proofs');
    assert(result.context?.planHash&&result.context.gzip,label+' missing publication context');
  }else{
    assert(!result.context&&result.confirmed<input.claims.length,label+' certified an invalid theory');
  }
  return result;
}
function equivalent(full,restored){
  for(const key of ['complete','confirmed','stamps','verdicts','prerequisites'])
    assert(JSON.stringify(full[key])===JSON.stringify(restored[key]),'Restoration changed '+key);
}
async function rejectsImport(label,input,context){
  const progress=[];
  try{
    await window.adaCheckEdition(input,{produceContext:true,contexts:[context],onProgress:e=>progress.push(e)});
  }catch(error){
    if(!/inherited theory could not be verified/i.test(error.message))throw error;
    assert(progress.some(e=>e.inherited&&e.checked===1&&e.confirmed===0),label+' skipped inherited proof');
    return;
  }
  throw Error(label+' accepted an invalid inherited proof');
}

const parent={title:'First Theory',alias:'Base',publicationId:'first',filename:'First.ada',
  inherited:true,parents:[],source:[
    'Theory 1 (First Theory).',
    'Theorem (reflexivity) 1.1. For any x we have x = x.',
    'Let x be arbitrary. Let F() be such that F(x). Conclude F(x). We have shown x = x. We have shown that for any x, we have x = x. QED.',
    'Formulators 1.2. Ka.'
  ].join('\n')};
const child={title:'Second Theory',alias:'Middle',publicationId:'second',filename:'Second.ada',
  inherited:true,parents:['Base'],source:[
    'Theory 2 (Second Theory).',
    'Theorem (first reuse) 2.1. For any x we have x = x.',
    'Conclude by reflexivity: for any x we have x = x. QED.',
    'Theorem (second reuse) 2.2. For any x we have x = x.',
    'Conclude by Theorem 2.1: for any x we have x = x. QED.',
    'Formulators 2.3. R().'
  ].join('\n')};
const grandchild={source:[
  'Theory 3 (Third Theory).',
  'Theorem (from both) 3.1. R(Ka) = R(Ka).',
  'Conclude by Middle.second reuse with R(Ka): R(Ka) = R(Ka). QED.',
  'Theorem (from base) 3.2. For any x we have x = x.',
  'Conclude by reflexivity: for any x we have x = x. QED.'
].join('\n')};

const imports=chain?.imports??[parent,child],contexts=[];
let last;
for(const [i,item] of imports.entries()){
  const input=await plan(item,imports.slice(0,i));
  last=await check(item.title,input,contexts,i);
  contexts.push(last.context);
}
const input=await plan(chain??grandchild,imports);
const full=await check('full replay',input);
const restored=await check('restored',input,contexts,imports.length);
equivalent(full,restored);
if(chain)return runs;

const [base]=contexts;
equivalent(full,await check('partial reuse',input,[base],1));
// Build two verified import scopes. The second extends the first without
// rechecking its parent. The ordinary checker also accepts these contexts.
const pythonContexts=[];
for(const [i,item] of imports.entries()){
  const model=await readModel(item,imports.slice(0,i));
  const result=await window.adaCheckPythonEdition(model,{
    produceContext:true,contexts:pythonContexts,deferContext:true
  });
  assert(result.complete&&result.python&&result.reusedImports===i,'Failed to extend Python import chain');
  const shared=await result.contextReady;
  assert(shared?.planHash===contexts[i].planHash,'Unexpected import identity');
  pythonContexts.push(shared);
}
equivalent(full,await check('stored import bodies',input,pythonContexts,2));
// Replaying a parent as a standalone theory may change the internal names
// of bound variables. Require the original imported proof records verbatim.
const model=await readModel(grandchild,imports);
let canonical;
for(const [i,prefix] of [contexts,pythonContexts.slice(0,1),pythonContexts].entries()){
  const progress=[];
  const replay=await window.adaCheckPythonEdition(model,{
    produceContext:true,deferContext:true,contexts:prefix,onProgress:e=>progress.push(e)
  });
  equivalent(full,replay);
  const bodies=replay.python?.bodies;
  // Old snapshots contain known facts only. The publishing worker must
  // check these imports afresh to obtain full, replayable proof steps.
  assert(replay.reusedImports===i&&bodies?.length===3,replay.pythonError||'Missing Python modules');
  assert(bodies.slice(0,2).every((b,j)=>
    b.startsWith('imported_'+(j+1)+' = ada.argument(')&&b.includes('.conclude(')),
    'Missing inherited Python proof');
  assert((progress.filter(e=>e.inherited).at(-1)?.checked||0)===[3,2,0][i],
    'Python generation rechecked a restored proof or skipped an unverified import');
  canonical??=bodies;
  assert(bodies.every((b,j)=>b===canonical[j])&&bodies[2].includes('theory = ada.argument(imported_2,')&&
    bodies[2].includes('# Theorem (from both)')&&bodies[2].includes('.conclude('),
    'Context reuse changed an imported or local Python proof');
  assert((await replay.contextReady)?.planHash===full.context.planHash,
    'Python generation changed the deferred context');
}
const second=await plan(child,[parent]);
equivalent(await check('child replay',second),last);
assert(last.prerequisites[second.claims[1].stamp].includes(second.claims[0].stamp),
  'Missing local dependency on the first proof');
// The Publish dialog can accept the strict verdict while the worker finishes
// serializing the context. The result must work in another fresh worker.
const deferred=await window.adaCheckEdition(second,{produceContext:true,deferContext:true,contexts:[base]});
equivalent(last,deferred);
assert(!deferred.context&&deferred.contextReady instanceof Promise,'Missing deferred publication context');
const ready=await deferred.contextReady;
assert(ready?.planHash===last.context.planHash,'Deferred publication context changed');
equivalent(full,await check('deferred parent',input,[ready],2));
await check('damaged context',second,[{...base,gzip:'bad-data'}]);
await check('mismatched payload',second,[{...base,gzip:contexts[1].gzip}]);
const changed={...parent,source:parent.source+'\nTheorem (extra) 1.3. For any x we have x = x.\n'+
  'Conclude by Theorem 1.1: for any x we have x = x. QED.'};
await check('changed parent',await plan(grandchild,[changed,child]),contexts);

// Claim 2.1 falsely generalizes reflexivity. Claim 2.2 depends on that error.
const invalidModel=await readModel({...child,source:child.source
  .replaceAll('For any x we have x = x.', 'For any x, y we have x = y.')
  .replace('Theorem 2.1: for any x we have x = x.', 'Theorem 2.1: for any x, y we have x = y.')},[parent]);
const invalid=invalidModel.verification;
const failed=await check('invalid child replay',invalid,[],0,false);
assert(failed.verdicts['2.1']==='invalid'&&failed.verdicts['2.2']==='dependent','Missing dependent verdict');
equivalent(failed,await check('invalid child restored',invalid,[base],1,false));
const denied=await window.adaCheckEdition(invalid,{produceContext:true,deferContext:true,contexts:[base]});
equivalent(failed,denied);
assert(!denied.contextReady&&!denied.context,'Invalid publication exposed a context');
const blocked=await window.adaCheckPythonEdition(invalidModel,{produceContext:true,contexts:[pythonContexts[0]]});
equivalent(failed,blocked);
assert(blocked.reusedImports===1&&!blocked.context&&blocked.python===null,'Invalid publication exposed replay data');
// A real name collision distinguishes the raw publication replays, even
// though the same manuscript is valid under every selectable kernel.
const bindings=await readModel({source:[
  'Theory 1 (Bindings).',
  'Formulators 1.1. P().',
  'Axiom 1.2. For any x, if P(x) then P(x).',
  'Theorem 1.3. For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). We have shown that for any x, if P(x) then P(x). QED.'
].join('\n')});
for(const kernel of ['53','54','55','57','58','59','60','61','62','63','64','65']){
  const verify=kernel==='53'?window.adaCheckPythonEdition:window['adaCheckPythonEditionV'+kernel];
  const checked=await verify(bindings);
  const body=checked.python?.bodies[0],name=['55','57','58','59','60','61','62','63','64','65'].includes(kernel)?'x₁':"x'";
  assert(checked.complete&&checked.confirmed===1&&body?.includes('['+name+'][P['+name+']]')&&
    body.split('\n').some(line=>line.includes('.restate(')&&line.includes('[P['+name+']]')),
    'The publication replay for v'+kernel+' did not use the selected name consistently');
}

// The slot in the declaration inside false is bound. In v57, replacing
// Z() by this closed formula discards the input of Z without a named map.
const freeSlots=await readModel({source:[
  'Theory 1 (Specialisation).',
  'Axiom 1.1. If we are given (X(x) or Y(y) implies Z(z)) then (X(x) implies Z(z)), (Y(y) implies Z(z)).',
  'Theorem 1.2. If we are given (X(x) or Y(y)) is false then X(x) is false and Y(y) is false.',
  'Assume we are given (X(x) or Y(y)) is false. Conclude by Axiom 1.1 with false for Z(): X(x) is false and Y(y) is false. QED.'
].join('\n')});
const old=await window.adaCheckPythonEditionV55(freeSlots);
assert(!old.complete&&!old.python,'v55 accepted a free-slot specialisation');
for(const kernel of ['57','58','59','60','61','62','63','64','65']){
  const current=await window['adaCheckPythonEditionV'+kernel](freeSlots);
  assert(current.complete&&current.confirmed===1&&current.python?.kernel===kernel&&
    current.python.bodies.length===1,'v'+kernel+' did not check and export a free-slot specialisation');
}

// A matching plan alone cannot authorise a snapshot from another kernel.
// Present the wrong snapshot even with its outer tag changed, as a damaged
// cache could do. The worker must check the decoded snapshot as well.
const parentModel=await readModel(parent);
const childModel=await readModel(child,[parent]);
let other=pythonContexts[0];
for(const kernel of ['54','55','57','58','59','60','61','62','63','64','65']){
  const verify=window['adaCheckPythonEditionV'+kernel];
  const root=await verify(parentModel,{produceContext:true});
  assert(root.complete&&root.context?.kernel===kernel&&root.python?.kernel===kernel&&root.kernel===kernel,
    'Wrong checker, replay or context tag for v'+kernel);
  const cold=await verify(childModel,{contexts:[{...other,kernel}]});
  assert(cold.reusedImports===0&&cold.complete,'Used another kernel’s proof context');
  const warm=await verify(childModel,{contexts:[root.context]});
  assert(warm.reusedImports===1&&warm.complete,'Could not restore own context');
  equivalent(cold,warm);
  assert(JSON.stringify(cold.python)===JSON.stringify(warm.python),'Cached import changed the replay');
  const bad=await verify(invalidModel,{produceContext:true,contexts:[root.context]});
  assert(bad.reusedImports===1&&!bad.context&&!bad.python,'Issued a replay for an invalid proof');
  equivalent(failed,bad);
  other=root.context;
}
const broken={...parent,source:parent.source.replace('Conclude F(x).','Conclude F(y).')};
await rejectsImport('changed proof',await plan(child,[broken]),base);
// A valid core context cannot make a retired add-on usable. Reject both
// the document header and an inherited marker before checking any proof.
for(const input of [await plan({...child,useBoolean:true},[parent]),
                     await plan(child,[{...parent,useBoolean:true}])]){
  const progress=[];
  let message='';
  try{
    await window.adaCheckEdition(input,{produceContext:true,contexts:[base],onProgress:e=>progress.push(e)});
  }catch(error){message=error.message}
  assert(/requires a retired add-on/i.test(message)&&!progress.length,
    'A document requiring the retired add-on reached verification');
}

// Axioms belong to a verified context even if the parent has no proofs.
const axioms={...parent,source:[
  'Theory 1 (First Theory).',
  'Formulators 1.1. a, P().',
  'Axiom 1.2 (starting point). P(a).'
].join('\n')};
const derived={source:[
  'Theory 2 (Second Theory).',
  'Theorem (from axiom) 2.1. P(a).',
  'Conclude P(a). QED.'
].join('\n')};
const foundation=await check('axioms only',await plan(axioms));
await check('reuse axioms',await plan(derived,[axioms]),[foundation.context],1);

// A numeric citation can refer to the proof paragraph itself. Importing
// moves its heading before the theorem and gives it a private dotted number.
const earlier={title:'Earlier',alias:'Earlier',publicationId:'earlier',filename:'Earlier.ada',
  inherited:true,parents:[],source:[
    'Theory 1 (Earlier).',
    'Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).',
    'Axiom 1.3. For any x, if P(x) then Q(x).',
    'Theorem 1.4. For any x, if P(x) then Q(x).',
    'Let x be such that P(x). Conclude by Axiom 1.3 with x: Q(x). QED.',
    'Theorem 1.5. Q(a).',
    'Conclude @6(a). QED.'
  ].join('\n')};
const paragraph=await plan(earlier);
assert(paragraph.lines.includes('Conclude @6(a)')&&
  paragraph.exportItem.lines.includes('Conclude @6.0.0(a)'),
  'Import must follow the proof heading without changing the source citation');
const published=await check('paragraph citation',paragraph);
const citing=reference=>plan({source:[
  'Theory 2 (Child).',
  'Theorem 2.1. Q(a).',
  'Conclude @Earlier.'+reference+'. QED.'
].join('\n')},[earlier]);
const inherited=await citing('7');
equivalent(await check('paragraph replay',inherited),
  await check('paragraph restored',inherited,[published.context],1));
// Only the theorem is public. Neither spelling of the earlier proof
// heading should become a citation that a child theory can use.
for(const reference of ['6(a)','6.0.0(a)']){
  const privateInput=await citing(reference);
  equivalent(await check('private '+reference+' replay',privateInput,[],0,false),
    await check('private '+reference+' restored',privateInput,[published.context],1,false));
}
return runs;
