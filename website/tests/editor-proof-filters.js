// Run tools/preview_test.py on public/editor/index.html in a clean profile.
const id=name=>document.getElementById(name);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const click=name=>{
  const el=id(name);
  assert(el&&!el.disabled,'Unavailable button '+name);
  el.click()
};
const idle=()=>id('stopCompute').disabled;
const read=()=>window.adaCurrentStructure();
const ready=()=>until(()=>idle()&&read(),30000);
await until(()=>document.querySelector('.cm-content')&&idle());
if(id('autoRecheck').getAttribute('aria-checked')==='true')click('autoRecheck');
assert(id('proofKernel').value==='63','Expected v63');
const lines=[
  'Theory 1 (Proof filters).',
  'Formulators 1.1. a, b, V(,), d, M(,), P().',
  'Axiom 1.2. For any F(,,), F(a,b,d).',
  'Axiom 1.3. P(a), M(P(),P()).',
  '# Section (Written proofs):',
  'Theorem 1.4. V(a,d).',
  'Conclude by Axiom 1.2 with (u,v,w) ↦ (V(u,w)): V(a,d). QED.',
  'Theorem 1.5. V(a,a).',
  'Conclude by Axiom 1.2 with (u,v,w) ↦ (V(u,u)): V(a,a). QED.',
  'Theorem 1.6. P(a).',
  'Assume M(P(),P(a)).',
  'Conclude P(a). We have shown that M(P(),P(a)) implies P(a). Conclude P(a). QED.',
  'Theorem 1.7. V(b,a).',
  'Conclude by Axiom 1.2 with (u,v,w) ↦ (V(v,u)): V(b,a). QED.',
  'Theorem 1.8. P(a).',
  'Conclude M(P(),P()). Conclude P(a). QED.',
  'Theorem 1.9. P(b).',
  'Theorem 1.10. V(d,d).',
  'Conclude V(d,d) by citation. QED.',
  '# End Section'
];
const input=id('upload'),files=new DataTransfer();
files.items.add(new File([lines.join('\n')],'Proof filters.ada',{type:'text/plain'}));
input.files=files.files;
await input.onchange({target:input});
await ready();
const cm=document.querySelector('.cm-content');
const view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const original=source();
const selected=()=>view.state.doc.lineAt(view.state.selection.main.head).number;
const home=()=>view.dispatch({selection:{anchor:0}});
const disclosure=n=>document.querySelector('#editor .proofDisclosure[data-line="'+n+'"]');
const sat='nextUnsaturatedProof';
const menu=id('proofOptionsPanel');
assert(!id('proofFilterMenu')&&!document.querySelector('.badgeCount'),'Unexpected live filter or count');
function move(name,line){
  click('proofOptions');
  const jump=id(name);
  assert(menu.contains(jump)&&jump.getClientRects().length,'Jump button hidden '+name);
  click(name);
  assert(menu.hidden&&selected()===line,name+' landed on '+selected()+' instead of '+line)
}
// Exercise the on-demand selection. The same proof must appear only once
// per cycle even if several of its lines are unsaturated.
function matches(name,n){
  home();
  const visited=new Set();
  for(let i=0;i<=n;i++){
    click(name);
    const line=selected();
    if(i===n){
      assert(line===(visited.values().next().value??1),name+' did not wrap after '+n+' proofs');
      break
    }
    assert(line>1&&!visited.has(line),name+' reached '+line+' too early');
    visited.add(line)
  }
  home()
}
function checkJumps(noBadge,unsaturated){
  matches('nextUnbadged',noBadge);
  matches(sat,unsaturated)
}

// Proofs 1.5 and 1.7 fail only standard specialisation. Proof 1.6
// contains two N lines, while 1.8 has just one U step. Ignore the axiom,
// the missing proof at 1.9 and the unresolved citation at 1.10.
const evidence=read().structureLines;
assert(evidence[8].saturationBadge==='S2'&&evidence[13].saturationBadge==='S2I2'&&
  evidence[10].value==='N'&&evidence[11].value==='N'&&evidence[15].value==='U'&&
  evidence[18].value==='?'&&evidence[18].saturationBadge===null,JSON.stringify(evidence));
checkJumps(6,2);
await until(()=>disclosure(8));
if(disclosure(8).getAttribute('aria-expanded')==='true')disclosure(8).click();
click('fold');
await until(()=>!disclosure(8));
move(sat,10);move(sat,15);move(sat,10);
move('nextUnbadged',13);
assert(source()===original,'Navigation changed the source');

const boxes=()=>[...document.querySelectorAll('#proofKeepList input[type=checkbox]')];
const kept=()=>boxes().filter(b=>b.checked).map(b=>b.value).sort().join();
const all=['S2I1','S2','I0','S2I2','?'].sort().join();
const summary=()=>id('proofDeleteSummary').textContent;
async function deletion(){
  click('deleteProofs');
  await until(()=>boxes().length&&id('keepNoProofs')&&!id('keepNoProofs').disabled,30000);
  assert(id('dialog').open&&document.activeElement===id('cancelDeleteProofs'),'Expected focus on Cancel');
  assert(kept()===all&&boxes().length===5,'Wrong badge types or duplicate I0 rows '+kept());
  assert(id('confirmDeleteProofs').disabled,'Opening deletion selected proofs for removal')
}
function choose(scope){
  if(scope==='Manual'){
    // Two proofs share I0. Keep both together with the duplicated replacement
    // and the unassessed citation. The other two badges must be removed.
    click('keepNoProofs');
    assert(!kept()&&/6 proofs will be deleted/i.test(summary()),'Keep none miscounted '+summary());
    click('keepAllProofs');
    assert(kept()===all&&id('confirmDeleteProofs').disabled,'Keep all was not safe');
    for(const b of boxes())if(['S2I1','S2I2'].includes(b.value))b.click();
    assert(kept()==='?,I0,S2','Wrong set of manual selections '+kept())
  }else{
    click('keep'+scope+'Proofs');
    const expected=scope==='Standard'?'?,I0,S2I1':'?,S2,S2I1,S2I2';
    assert(kept()===expected,'Unexpected '+scope+' selection '+kept())
  }
  assert(!id('confirmDeleteProofs').disabled&&/2 proofs will be deleted/i.test(summary())&&
    /4 proofs will be kept/i.test(summary()),'Wrong selection preview '+summary())
}
async function removeAndUndo(scope,removed,after){
  await deletion();
  choose(scope);
  click('cancelDeleteProofs');
  assert(!id('dialog').open&&source()===original,'Cancelling deletion changed the draft');
  checkJumps(6,2);
  await deletion();
  choose(scope);
  click('confirmDeleteProofs');
  await until(idle);
  const expected=lines.filter((_,i)=>!removed.includes(i+1)).join('\n');
  assert(source()===expected,scope+' deletion changed the wrong lines.\n'+source());
  await ready();
  checkJumps(4,after);
  click('undo');
  await until(()=>source()===original);
  await ready();
  checkJumps(6,2)
}
await removeAndUndo('Manual',[7,14],2);
await removeAndUndo('Standard',[9,14],2);
await removeAndUndo('Saturated',[11,12,16],0);
// A saved reading cannot override the checked proof inputs.
assert(!window.adaRestoreStructure(structuredClone(read())),'Accepted a serialised reading without replay');
await deletion();
choose('Standard');
assert(window.adaRestoreStructure(read()),'The current reading was lost');
click('confirmDeleteProofs');
assert(!id('dialog').open&&source()===original,'A superseded selection removed proofs');
await deletion();
choose('Saturated');
view.dispatch({changes:{from:0,insert:'// New note\n'}});
assert(!read(),'An edit left stale navigation active');
click('confirmDeleteProofs');
assert(source()==='// New note\n'+original,'Stale dialog removed text after an edit');
await ready();
checkJumps(6,2);

// A complete proof can have no S, I or A. This must be a separate
// selectable group from an unfinished proof whose grade is unknown.
const ungraded=[
  ...lines.slice(0,4),
  'Theorem 1.4. V(b,b).',
  'Conclude M(P(),P()). Conclude by Axiom 1.2 with (u,v,w) ↦ (V(v,v)): V(b,b). QED.',
  'Theorem 1.5. V(d,d).',
  'Conclude V(d,d) by citation. QED.'
];
const next=new DataTransfer();
next.items.add(new File([ungraded.join('\n')],'Unknown.ada',{type:'text/plain'}));
input.files=next.files;
await input.onchange({target:input});
await ready();
assert(read().structureLines[5].saturationBadge===''&&read().structureLines[7].saturationBadge===null,
  'Expected one unbadged proof and one unassessed proof');
click('deleteProofs');
await until(()=>boxes().length===2,30000);
assert(kept()===',?','Missing separate unbadged and unassessed groups');
boxes().find(b=>b.value==='').click();
assert(kept()==='?'&&/1 proof will be deleted/i.test(summary()),'Wrong no-badge preview '+summary());
click('confirmDeleteProofs');
await until(idle);
assert(source()===ungraded.filter((_,i)=>i!==5).join('\n'),'Unassessed proof was removed with the unbadged proof');
return {keepMultiple:true,proofMenu:true,unsaturated:2,nonstandard:2,folded:true,wrap:true,cancel:true,undo:true,unknownPreserved:true,staleGuard:true};
