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
assert(id('proofKernel').value==='59','Expected v59');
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
const sat='nextUnsaturatedProof',std='nextNonstandardProof';
const fs='nextNoFreeSlotsProof';
const jumps={unbadged:'nextUnbadged',unsaturated:sat,nonstandard:std,noFreeSlots:fs};
const menu=id('proofFilterMenuPanel');
const option=scope=>menu.querySelector('button[data-scope="'+scope+'"]');
function counts(noBadge,unsaturated,nonstandard){
  for(const [scope,n] of Object.entries({unbadged:noBadge,unsaturated,nonstandard})){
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
assert(evidence[8].standard===false&&evidence[13].standard===false&&
  evidence[10].value==='N'&&evidence[11].value==='N'&&evidence[15].value==='U'&&
  evidence[18].value==='?'&&evidence[18].standard===undefined,JSON.stringify(evidence));
counts(6,2,2);
assert(count(fs)==='3'&&option('noFreeSlots').querySelector('.badgeCount').textContent==='3',
 'FS must exclude all three named abstractions, including the standard one');
assert(evidence[6].freeSlots===false&&evidence[10].freeSlots===true&&evidence[18].freeSlots===undefined,
 'FS line verdicts disagree with proofs');
home();
select('noFreeSlots');
move(fs,6);move(fs,8);move(fs,13);move(fs,6);
home();
await until(()=>disclosure(8));
if(disclosure(8).getAttribute('aria-expanded')==='true')disclosure(8).click();
click('fold');
await until(()=>!disclosure(8));
counts(6,2,2);
select('nonstandard');
move(std,8);
await until(()=>disclosure(8)?.getAttribute('aria-expanded')==='true');
move(std,13);move(std,8);
select('unsaturated');
move(sat,10);move(sat,15);move(sat,10);
select('unbadged');
move('nextUnbadged',13);
assert(source()===original,'Navigation changed the source');

async function removeAndUndo(scope,removed,after){
  const suffix=scope+'Proofs';
  const request='delete'+suffix,cancel='cancelDelete'+suffix,confirm='confirmDelete'+suffix;
  click(request);
  assert(id('dialog').open&&/\b2 proofs\b/i.test(id('dialog').innerText)&&
    document.activeElement===id(cancel),'Expected confirmation for two '+scope+' proofs');
  click(cancel);
  assert(!id('dialog').open&&source()===original,'Cancelling deletion changed the draft');
  counts(6,2,2);
  click(request);
  click(confirm);
  await until(idle);
  const expected=lines.filter((_,i)=>!removed.includes(i+1)).join('\n');
  assert(source()===expected,scope+' deletion changed the wrong lines.\n'+source());
  await ready();
  counts(4,...after);
  // A count of zero disables jumping but must leave the selector usable.
  const empty=scope.toLowerCase();
  select(empty);
  assert(id(jumps[empty]).getClientRects().length&&id(jumps[empty]).disabled,'Missing zero-count filter');
  select('unbadged');
  click('undo');
  await until(()=>source()===original);
  await ready();
  counts(6,2,2)
}
await removeAndUndo('Nonstandard',[9,14],[2,0]);
await removeAndUndo('Unsaturated',[11,12,16],[0,2]);
// Changing a scan while the confirmation is open must invalidate its list.
// Here one previously standard proof becomes non-standard as well as N.
// A statement-only issue on 1.4 must never select its sound proof.
const prior=read(),updated=structuredClone(prior);
updated.structureLines[5].value='U';
updated.structureLines[5].standard=false;
updated.structureLines[10].standard=false;
click('deleteNonstandardProofs');
assert(window.adaRestoreStructure(updated),'Could not restore mixed readings');
counts(6,2,3);
click('confirmDeleteNonstandardProofs');
assert(!id('dialog').open&&source()===original,'Stale selection removed proofs');
assert(window.adaRestoreStructure(prior),'Could not restore the original reading');
counts(6,2,2);
click('deleteUnsaturatedProofs');
view.dispatch({changes:{from:0,insert:'// New note\n'}});
assert(!read()&&id(sat).disabled&&id(std).disabled&&id(fs).disabled,'An edit left stale navigation active');
click('confirmDeleteUnsaturatedProofs');
assert(source()==='// New note\n'+original,'Stale dialog removed text after an edit');
await ready();
counts(6,2,2);
return {dropdown:true,unsaturated:2,nonstandard:2,folded:true,wrap:true,cancel:true,undo:true,unknownPreserved:true,staleGuard:true};
