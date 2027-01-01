// Run with tools/preview_test.py on public/editor/index.html in a clean profile.
const id=n=>document.getElementById(n),find=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>id('stopCompute').disabled;
const read=()=>window.adaCurrentStructure();
const ready=async()=>{await until(read,25000);return read()};
const std=()=>find('#manuscriptStructure .standardBadge');
const fs=()=>find('#manuscriptStructure .freeSlotsBadge');
const sat=()=>find('#manuscriptStructure [data-structure="S"]');
const visible=node=>!!node?.getClientRects().length;
await until(()=>find('.cm-content')&&idle(),30000);
assert(id('proofKernel').value==='65','Expected v65');
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();

function proof(body,goal){
 return [
   'Theory 1 (Replacements).',
   'Formulators 1.1. a, b, V(,), d, T(,,).',
   'Axiom 1.2. For any F(,,), F(a,b,d).',
   'Theorem 1.3. '+goal+'.',
   'Conclude by Axiom 1.2 with (u,v,w) ↦ ('+body+'): '+goal+'. QED.'
 ].join('\n')
}
async function upload(raw){
 const files=new DataTransfer(),input=id('upload');
 files.items.add(new File([raw],'Replacements.ada',{type:'text/plain'}));
 input.files=files.files;
 await input.onchange({target:input});
 await until(idle)
}
async function dialog(expected){
 const source=read().source;
 id('assignBadges').click();
 await until(()=>idle()&&id('dialog').open,25000);
 const mark=find('#dialog .structureVerdict .structureBadge');
 assert((mark?.dataset.saturationBadge??null)===expected,id('dialog').innerText);
 id('close').click();
 await wait(60);
 assert(read().source===source&&find('#editor .proofBadge')?.dataset.state!=='confirmed',
   'Inspection changed the source or confirmed the proof')
}
function switchKernel(version){
 const picker=id('proofKernel');
 picker.value=version;
 picker.dispatchEvent(new Event('change',{bubbles:true}));
 assert(picker.value===version&&!read()&&!std()&&!fs(),'Stale reading on switching to v'+version)
}
function verify(record,code){
 const badge=find('#manuscriptStructure .structureBadge');
 assert(record.saturationBadge===code&&!std()&&!fs()&&badge?.dataset.saturationBadge===code,JSON.stringify(record));
 assert(record.saturationKernel===id('proofKernel').value,'Wrong kernel');
 assert(!find('.standardBadge,.freeSlotsBadge,.adaBadgePortrait.adaQedBadge'),'Old badge appeared');
 assert(!record.adaGenerated&&badge.title===badge.getAttribute('aria-label'),'Reading changed authorship or lost its title')
}

const first=proof('V(u,w)','V(a,d)');
await upload(first);
// The manuscript badge lives on the Source toolbar. Notebook hides it.
id('languageMode').value='source';
id('languageMode').dispatchEvent(new Event('change'));
await until(idle);
const cm=find('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
function replace(text){
 view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}});
 assert(!read()&&!std()&&!sat()&&!fs(),'Stale badge after an edit')
}
const saved=await ready();
verify(saved,'S2I1');
assert(sat().hash==='#saturation-badges','Missing guide link');
assert(window.adaStructureForFile(first)?.saturationBadge==='S2I1','Lost grade on save');
id('viewMenu').click();
id('hideStructureBadges').click();
assert(!visible(sat())&&read().saturationBadge==='S2I1','Hide switch changed the reading or left a badge visible');
id('hideStructureBadges').click();
if(!id('viewMenuPanel').hidden)id('viewMenu').click();
assert(visible(sat()),'Badges did not return');
await dialog('S2I1');

for(const [body,goal,code] of [
 ['V(u,u)','V(a,a)','S2'],['V(v,u)','V(b,a)','S2I2'],['T(v,u,u)','T(b,a,a)','S3'],
 ['V(a,b)','V(a,b)','S0I0'],['T(u,v,w)','T(a,b,d)','S3I0'],['V(u,v)','V(a,b)','S2I1']
]){
 replace(proof(body,goal));
 assert(!window.adaRestoreStructure(saved),'Accepted a report for different text');
 verify(await ready(),code);
 if(body==='V(u,u)')await dialog('S2');
 // The same replacement map still supplies an I qualifier in an unsaturated theory.
 const unsat=proof(body,goal).replace('Theorem 1.3.', 'Axiom 1.3. T[a][b][].\nTheorem 1.4.');
 replace(unsat);
 const reading=await ready(),suffix=code.replace(/^S[0-9]+/,'');
 assert(reading.structure!=='S'&&reading.saturationBadge===suffix&&
   (find('#manuscriptStructure .structureBadge')?.dataset.saturationBadge??'')===suffix,JSON.stringify(reading));
}
const plain=proof('T(u,v,w)','T(a,b,d)').replace('(u,v,w) ↦ (T(u,v,w))','T(,,)');
replace(plain);
verify(await ready(),'S3I0');
for(const version of ['58','59','55','54','53','57','60','61','62','63','64','65']){
 switchKernel(version);
 verify(await ready(),'S3I0')
}
// Keep the displayed proof fixed while changing its nested, recorded deduction.
// Inputs 1 and 2 have equal values, but they still occupy separate slots.
const brief=first.replace('F(a,b,d)','F(a,a,d)').replace('V(a,d).','V(a,a).')
  .replace(/Conclude .+$/,'Conclude V(a,a) by citation. QED.');
replace(brief);
assert((await ready()).saturationBadge===null&&!sat(),'An unresolved citation earned a grade');
const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
const draft=store.docs.find(d=>d.id===store.current);
assert(draft.source===brief&&draft.proofs,'Missing proof metadata for the abbreviated proof');
function replay(body){
 const operation=['apply','[F[][][]]:[F[a][a][d]]',[{parameters:['u','v','w'],body}],[]];
 // Explicitly discharge an empty block, then apply the result with no inputs.
 const proofs={...draft.proofs,replayLines:{'5.1':[['argument',[['assume',''],operation],null],['apply',':[V[a][a]]',[],[]]]}};
 return '// @proofs v1 '+JSON.stringify(proofs)+'\n'+brief
}
for(const [body,code] of [['V[u][v]','S2I1'],['V[u][u]','S2'],['V[u][w]',null],['V[u][v]','S2I1']]){
 const file=replay(body);
 await upload(file);
 const record=await ready();
 assert(record.source===brief&&record.saturationBadge===code,body+' '+JSON.stringify(record));
 if(code===null){
   id('nextUnsaturatedProof').click();
   assert(!sat()&&record.structure==='?'&&id('toast').textContent.includes('No assessed proof'),
     'A failed replay earned a structural badge or entered the selection');
   await dialog(null)
 }else{
   verify(record,code);
   assert(window.adaStructureForFile(file)?.saturationBadge===code,'Matching replay lost its reading');
   assert(!window.adaStructureForFile(replay('V[u][w]')),'Reused a reading with different recorded steps')
 }
}
return {kernels:10,named:7,unsaturated:6,nestedReplays:4,manual:true,visibility:true};
