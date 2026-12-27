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
assert(id('proofKernel').value==='60','Expected v60');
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
 id('checkUniformity').click();
 await until(()=>idle()&&id('dialog').open,25000);
 const verdicts=Array.from(document.querySelectorAll('#dialog .structureVerdict span'),el=>el.textContent);
 assert(verdicts[2]===expected,id('dialog').innerText);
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
function verify(record,standard){
 assert(record.structure==='S'&&!!sat()&&record.standard===standard&&!!std()===standard,JSON.stringify(record));
 assert(find('#nextNonstandardProof .badgeCount').textContent===(standard?'0':'1')&&
   find('#nextUnsaturatedProof .badgeCount').textContent==='0','Proof counter and specialisation scan disagree');
 assert(!find('#editor .standardBadge,#steps .standardBadge'),'Std appeared beside an individual line')
}

const first=proof('V(u,w)','V(a,d)');
await upload(first);
const cm=find('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
function replace(text){
 view.dispatch({changes:{from:0,to:view.state.doc.length,insert:text}});
 assert(!read()&&!std()&&!sat()&&!fs(),'Stale badge after an edit')
}
const saved=await ready();
verify(saved,true);
assert(saved.freeSlots===false&&!fs()&&find('#nextNoFreeSlotsProof .badgeCount').textContent==='1',
 'A named abstraction earned FS');
assert(std().hash==='#standard-specialisation'&&std().title===std().getAttribute('aria-label'),'Missing guide link');
assert(window.adaStructureForFile(first)?.standard===true,'Lost standard flag on save');
assert(visible(std())&&visible(sat()),'Hidden manuscript badges');
id('viewMenu').click();
id('hideStructureBadges').click();
assert(!visible(std())&&!visible(sat())&&read().standard===true,'Hide switch changed the reading or left a badge visible');
id('hideStructureBadges').click();
if(!id('viewMenuPanel').hidden)id('viewMenu').click();
assert(visible(std())&&visible(sat()),'Badges did not return');
await dialog('Standard specialisation');

// These replacements all remain saturated, including the non-standard ones.
for(const [body,goal,standard] of [
 ['V(u,u)','V(a,a)',false],['V(v,u)','V(b,a)',false],['T(v,u,u)','T(b,a,a)',false],
 ['V(a,b)','V(a,b)',true],['T(u,v,w)','T(a,b,d)',true]
]){
 replace(proof(body,goal));
 assert(!window.adaRestoreStructure(saved),'Accepted a report for different text');
 verify(await ready(),standard);
 if(body==='V(u,u)')await dialog('Non-standard specialisation')
}
// Both inputs yield exactly the same result. Only the plain form earns FS.
const plain=proof('T(u,v,w)','T(a,b,d)').replace('(u,v,w) ↦ (T(u,v,w))','T(,,)');
replace(plain);
const slotRecord=await ready();
verify(slotRecord,true);
assert(slotRecord.freeSlots===true&&visible(fs())&&visible(find('#editor .freeSlotsBadge')),
 'Missing free-slot badges on manuscript or proof');
assert(window.adaStructureForFile(plain)?.freeSlots===true,'Lost FS at save');
assert(id('nextNoFreeSlotsProof').disabled,'Unexpected No FS match');
switchKernel('58');
verify(await ready(),true);
assert(read().freeSlots===true&&visible(fs()),'v58 must still inspect FS');
switchKernel('59');
verify(await ready(),true);
assert(read().freeSlots===true&&visible(fs()),'v59 must preserve FS');
switchKernel('60');
verify(await ready(),true);
assert(read().freeSlots===true&&visible(fs()),'v60 must preserve FS');
replace(first);
assert(window.adaRestoreStructure(saved),'Could not restore the matching reading');
verify(read(),true);
switchKernel('55');
assert((await ready()).standard===undefined&&!std(),'Legacy kernel awarded Std');
assert(id('nextNonstandardProof').disabled&&id('deleteNonstandardProofs').disabled,'Legacy specialisation actions still enabled');
assert(window.adaRestoreStructure(saved)&&read().standard===undefined&&!std(),'Legacy restore awarded Std');
switchKernel('57');
verify(await ready(),true);
assert(!fs()&&read().freeSlots===undefined&&id('nextNoFreeSlotsProof').disabled,
 'v57 must not infer FS from a Std badge');

// Keep the displayed proof fixed while changing its nested, recorded deduction.
// Inputs 1 and 2 have equal values, but they still occupy separate slots.
const brief=first.replace('F(a,b,d)','F(a,a,d)').replace('V(a,d).','V(a,a).')
  .replace(/Conclude .+$/,'Conclude V(a,a) by citation. QED.');
replace(brief);
assert((await ready()).standard===undefined&&!std(),'An unresolved citation earned Std');
const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
const draft=store.docs.find(d=>d.id===store.current);
assert(draft.source===brief&&draft.proofs,'Missing proof metadata for the abbreviated proof');
function replay(body){
 const operation=['apply','[F[][][]]:[F[a][a][d]]',[{parameters:['u','v','w'],body}],[]];
 const proofs={...draft.proofs,replayLines:{'5.1':[['argument',[operation],null]]}};
 return '// @proofs v1 '+JSON.stringify(proofs)+'\n'+brief
}
for(const [body,standard] of [['V[u][v]',true],['V[u][u]',false],['V[u][w]',undefined],['V[u][v]',true]]){
 const file=replay(body);
 await upload(file);
 const record=await ready();
 assert(record.source===brief&&record.standard===standard&&!!std()===(standard===true),body+' '+JSON.stringify(record));
 if(standard===undefined){
   assert(!sat()&&record.structure==='?'&&id('nextNonstandardProof').disabled&&
     id('nextUnsaturatedProof').disabled,'A failed replay earned a structural badge or entered the selection');
   await dialog('Specialisation undetermined')
 }else{
   verify(record,standard);
   assert(window.adaStructureForFile(file)?.standard===standard,'Matching replay lost its reading');
   assert(!window.adaStructureForFile(replay('V[u][w]')),'Reused a reading with different recorded steps')
 }
}
return {kernels:['60','59','58','55','57'],named:6,nestedReplays:4,manual:true,visibility:true,restore:true};
