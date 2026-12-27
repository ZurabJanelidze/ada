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
const count=name=>id(name)?.querySelector('.badgeCount')?.textContent;
await until(()=>document.querySelector('.cm-content')&&idle());
if(id('autoRecheck').getAttribute('aria-checked')==='true')click('autoRecheck');
assert(id('proofKernel').value==='60','Expected v60');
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
const jumps={unbadged:'nextUnbadged',unsaturated:sat};
const menu=id('proofFilterMenuPanel');
const option=scope=>menu.querySelector('button[data-scope="'+scope+'"]');
function counts(noBadge,unsaturated){
  for(const [scope,n] of Object.entries({unbadged:noBadge,unsaturated})){
    const name=jumps[scope];
    assert(count(name)===String(n)&&id(name).disabled===!n,
      name+' expected '+n+', got '+count(name)+' '+id(name)?.title);
    assert(option(scope).querySelector('.badgeCount').textContent===String(n),'Stale dropdown count for '+scope)
  }
}
function select(scope){
  const cursor=view.state.selection.main.head,doc=view.state.doc;
  click('proofFilterMenu');
  assert(!menu.hidden&&!option(scope).disabled,'Cannot select '+scope);
  option(scope).click();
  assert(menu.hidden&&option(scope).getAttribute('aria-pressed')==='true','Filter not selected '+scope);
  assert(view.state.doc===doc&&view.state.selection.main.head===cursor,'Changing filter edited or navigated the document')
}
function move(name,line){
  assert(id(name).getClientRects().length,'Jump button hidden '+name);
  click(name);
  assert(selected()===line,name+' landed on '+selected()+' instead of '+line)
}

// Proofs 1.5 and 1.7 fail only standard specialisation. Proof 1.6
// contains two N lines, while 1.8 has just one U step. Ignore the axiom,
// the missing proof at 1.9 and the unresolved citation at 1.10.
const evidence=read().structureLines;
assert(evidence[8].saturationBadge==='S2'&&evidence[13].saturationBadge==='S2I2'&&
  evidence[10].value==='N'&&evidence[11].value==='N'&&evidence[15].value==='U'&&
  evidence[18].value==='?'&&evidence[18].saturationBadge===null,JSON.stringify(evidence));
counts(6,2);
assert(!option('noFreeSlots')&&!option('nonstandard')&&
  option('unbadged').textContent.startsWith('No A'),'Obsolete choices in the badge menu');
home();
await until(()=>disclosure(8));
if(disclosure(8).getAttribute('aria-expanded')==='true')disclosure(8).click();
click('fold');
await until(()=>!disclosure(8));
counts(6,2);
select('unsaturated');
move(sat,10);move(sat,15);move(sat,10);
select('unbadged');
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
  counts(6,2);
  await deletion();
  choose(scope);
  click('confirmDeleteProofs');
  await until(idle);
  const expected=lines.filter((_,i)=>!removed.includes(i+1)).join('\n');
  assert(source()===expected,scope+' deletion changed the wrong lines.\n'+source());
  await ready();
  counts(4,after);
  if(!after){
    select('unsaturated');
    assert(id(sat).getClientRects().length&&id(sat).disabled,'Missing zero-count filter')
  }
  select('unbadged');
  click('undo');
  await until(()=>source()===original);
  await ready();
  counts(6,2)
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
assert(!read()&&id(sat).disabled,'An edit left stale navigation active');
click('confirmDeleteProofs');
assert(source()==='// New note\n'+original,'Stale dialog removed text after an edit');
await ready();
counts(6,2);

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
return {keepMultiple:true,dropdown:true,unsaturated:2,nonstandard:2,folded:true,wrap:true,cancel:true,undo:true,unknownPreserved:true,staleGuard:true};
