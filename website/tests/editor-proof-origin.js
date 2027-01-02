// Run with tools/preview_test.py against public/editor/index.html in a clean profile.
const find=s=>document.querySelector(s),click=id=>find('#'+id).click();
const idle=()=>find('#stopCompute').disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
function editor(){
  const node=find('.cm-content');
  return node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view
}
const source=()=>editor().state.doc.toString();
function draft(){
  const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return store?.docs.find(d=>d.id===store.current)
}
async function open(raw,name,expanded){
  const input=find('#upload'),transfer=new DataTransfer();
  transfer.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(idle);
  assert((expanded?expanded===source():raw.endsWith(source()))&&source().startsWith('Theory 1 (Origins).'),
    'Wrong source after opening '+name)
}
async function download(){
  let pending;
  const original=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))pending=fetch(this.href).then(r=>r.text());
    else original.call(this)
  };
  try{
    click('file');
    [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
    await until(()=>pending);
    const raw=await pending;
    assert(raw.endsWith(source()),'Downloaded an older manuscript');
    return raw
  }finally{HTMLAnchorElement.prototype.click=original}
}
function fingerprint(value){
  const text=JSON.stringify(value);
  let a=2166136261,b=5381;
  for(let i=0;i<text.length;i++){
    const c=text.charCodeAt(i);
    a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c
  }
  return (a>>>0).toString(36)+'.'+(b>>>0).toString(36)
}
async function replace(before,insert){
  const from=source().indexOf(before);
  assert(from>=0,'Missing deduction '+before);
  editor().dispatch({changes:{from,to:from+before.length,insert},userEvent:'input.type'});
  await until(()=>draft()?.source===source()&&idle())
}
const record=raw=>JSON.parse(raw.match(/^\/\/ @proofs v1 (.*)$/m)[1]);
const generated='------11100',edited='------10100';
let strategies;
function checkOrigins(raw,stage,expected,codes){
  const p=record(raw);
  if(codes)assert(p.codes===codes,stage+' verdicts '+p.codes);
  assert(p.generated===expected,stage+' origins '+p.generated);
  assert(p.originSeal===fingerprint([p.seal,p.generated]),stage+' origin checksum');
  return p
}
function check(raw,stage,expected=generated,codes='------ccccc'){
  const p=checkOrigins(raw,stage,expected,codes);
  assert(p.strategySeal===fingerprint([p.seal,p.strategies]),stage+' strategy checksum');
  assert(JSON.stringify(p.strategies)===JSON.stringify(strategies),stage+' changed search records')
}

await until(()=>find('.cm-content')&&idle());
find('#languageMode').value='source';
find('#languageMode').dispatchEvent(new Event('change'));
for(const id of ['autoRecheck','insertSteps']){
  if(find('#'+id).getAttribute('aria-checked')==='true')click(id)
}
const limit=find('#limit');
limit.value='15';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
// The introduction is available immediately, before Compute all.
// The last two proofs are handwritten, with a local search inside the last.
const initial=[
  '// @displays v1 {"enabled":false,"entries":[],"definitionParagraphs":true}',
  'Theory 1 (Origins).',
  'Formulators 1.1. P(), Q(), R(), S(), M(,), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Axiom 1.4. For any x, if Q(x) then R(x).',
  'Axiom 1.5. For any x, if P(x) then S(x).',
  'Theorem-Definition 1.6 (square). Square(x) = M(x,x).',
  'Theorem 1.7 (two steps). R(a).',
  'Theorem 1.8 (independent). S(a).',
  'Lemma 1.9 (manual). For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). QED.',
  'Theorem 1.10 (mixed). If P(a) then Q(a).',
  'Assume P(a). Then Q(a). QED.'
].join('\n');
await open(initial,'Origins',initial.split('\n').slice(1).join('\n').replace(
  '\nTheorem 1.7','\nIntroduce Square(x) = M(x,x). QED.\nTheorem 1.7'));
assert(source().includes('Introduce Square'),'Definition needed proof search');
click('computeAllProofs');await until(idle,45000);
assert(source().includes('Introduce Square(x) = M(x,x). QED.'),'Missing generated naming proof');
// A trailing handwritten proof can remain unchecked after Compute all.
// Check the generated flags now and verify the full set of verdicts below.
checkOrigins(await download(),'Compute all',generated);
click('run');await until(idle,30000);
const first=await download();
strategies=record(first).strategies;
assert(strategies?.map(s=>s.unit).join()==='7,8','Expected two complete search strategies');
check(first,'Recheck after Compute all');
function checkManualJumps(){
  editor().dispatch({selection:{anchor:0}});
  for(const heading of ['1.9 (manual)','1.10 (mixed)','1.9 (manual)']){
    click('nextUnbadged');
    const state=editor().state;
    assert(state.doc.lineAt(state.selection.main.head).text.includes(heading),'Skipped '+heading);
  }
}
checkManualJumps();
// The portrait belongs to rendered QEDs, never to the copied source.
const portraits=()=>[...document.querySelectorAll('#editor .cm-line .adaQedBadge')];
assert(!portraits().length,'Portrait appeared in the raw source');
click('renderAll');
await until(()=>portraits().length===3);
assert(portraits().every(n=>n.matches('button[aria-haspopup=dialog]')&&n.dataset.saturationBadge?.endsWith('A')&&n.title.includes('certificate')&&
  n.closest('.cm-line').textContent.includes('QED.')),
  'Wrong QED attribution');
assert(first.endsWith(source())&&!source().includes('adaQedBadge'),'Badge markup leaked into the document');
const selection=()=>JSON.stringify(editor().state.selection.toJSON());
function clickPortrait(badge,unit){
  const before=selection(),step=badge.closest('.fitchStep'),expanded=step?.open;
  for(const type of ['pointerdown','mousedown','click'])
    badge.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,detail:1}));
  const panel=find('#adaProofDetails');
  assert(panel&&badge.getAttribute('aria-expanded')==='true','No interactive proof details for '+unit);
  assert(panel.querySelector('.adaCertificateTitle')?.textContent==='Proof certificate'&&
    panel.querySelector('.adaCertificateClaim')?.textContent.includes('1.'+unit)&&
    panel.querySelector('.adaCertificateCheck strong')?.textContent==='Confirmed','Missing claim or verdict for '+unit);
  const record=strategies.find(s=>s.unit===unit);
  if(record){
    const label=record.engine==='anna'?'Anna v'+(record.engineVersion??1):'Leo v22';
    assert(panel.querySelector('.adaDeductions')?.textContent===String(record.deductions)&&
      panel.querySelector('.adaDepthSum')?.textContent===String(record.depthSum),'Wrong search cost');
    if(record.searchMillis!==undefined)
      assert(panel.querySelector('.adaSearchTime')?.title===record.searchMillis+' ms','Wrong elapsed search time');
    const methods=new Set([record.strategy]);
    function collect(nodes){for(const n of nodes){methods.add(n.strategy);collect(n.children)}}
    if(record.tree)collect(record.tree);
    assert(panel.querySelector('.adaEngineName')?.textContent===label&&
      [...panel.querySelectorAll('.adaStrategyList li')].map(n=>n.textContent).join() === [...methods].join(),
      'Wrong engine or strategy for '+unit+' '+panel.innerText)
  }else assert(panel.querySelector('.adaStrategyMissing'),'Invented an engine for automatic naming');
  assert(selection()===before&&expanded===step?.open&&idle(),'Badge moved selection, expanded the step or started checking');
  badge.click();
  assert(!find('#adaProofDetails')&&badge.getAttribute('aria-expanded')==='false','Badge did not collapse')
}
for(const [i,badge] of portraits().entries())clickPortrait(badge,6+i);
const button=portraits()[1];
button.focus();button.click();
assert(find('#adaProofDetails')?.contains(document.activeElement),'Keyboard activation lost focus');
document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
assert(!find('#adaProofDetails')&&document.activeElement===button,'Escape did not return focus to the portrait');
find('.fitchButton[aria-label*="1.7"]').click();
await until(()=>find('.fitchSentence .adaQedBadge'));
assert(find('.fitchSentence .adaQedBadge').parentNode.textContent==='QED.','Fitch portrait on the wrong step');
clickPortrait(find('.fitchSentence .adaQedBadge'),7);
find('.fitchButton[aria-expanded=true]').click();
click('renderAll');await until(()=>!portraits().length);
await open(first,'Roundtrip');
check(await download(),'Reopen');

// Both headings are inside the generated proof, spanning only its second deduction.
const deduction='Conclude by Axiom 1.4 with a: R(a).';
const plain=' '+deduction+' QED.';
const section=['','# Section (Deduction):','## Subsection (Application):',
  deduction,'# End Subsection','# End Section','QED.'].join('\n');
await replace(plain,section);
const headed=await download();
check(headed,'Insert headings');
await open(headed,'Headings');
check(await download(),'Reopen headings');
click('run');await until(idle,30000);
check(await download(),'Recheck headings');

// Restating a known fact is a valid manual deduction. Only 1.7 loses its origin.
await replace('Q(a).\n# Section','Q(a). Conclude Q(a).\n# Section');
strategies=strategies.filter(s=>s.unit!==7);
check(await download(),'Edit deduction',edited,'------crccc');
click('run');await until(idle,30000);
const final=await download();
check(final,'Recheck edited proof',edited);
await open(final,'Edited');
check(await download(),'Reopen edited proof',edited);
// Reverting after an intervening verification and reload recovers the
// origin but cannot restore a verdict or a proof-search record.
await replace('Q(a). Conclude Q(a).\n# Section','Q(a).\n# Section');
checkOrigins(await download(),'Revert after recheck',generated,'------crccc');
click('run');await until(idle,30000);
checkOrigins(await download(),'Recheck reverted proof',generated,'------ccccc');
await open(first+'\nTheorem 1.11. R(a).','Another theorem');
const appended=checkOrigins(await download(),'New statement leaves authorship intact',generated+'0');
assert(JSON.stringify(appended.strategies)===JSON.stringify(record(first).strategies),'Moved proof lost certificate');
const beforeDelete=source();
// The two written proofs lack A. The gap at 1.11 and the three
// generated proofs must survive a selective deletion, even in source view.
const withoutManual=beforeDelete
  .replace('\nLet x be such that P(x). Conclude P(x). QED.','')
  .replace('\nAssume P(a). Then Q(a). QED.','');
checkManualJumps();
async function keepProofs(category){
  click('deleteProofs');
  await until(()=>find('#proofKeepList input[type=checkbox]')&&find('#keepNoProofs:enabled'),30000);
  assert(find('#confirmDeleteProofs').disabled&&document.activeElement===find('#cancelDeleteProofs'),
    'Deletion must start with every proof kept and cancellation focused');
  click('keep'+category+'Proofs');
  if(category==='Ada'){
    for(const box of document.querySelectorAll('#proofKeepList input[type=checkbox]'))
      assert(box.checked===box.value.endsWith('A'),'Incorrect generation selection for '+box.value)
  }
}
await keepProofs('Ada');
assert(/2 proofs will be deleted/i.test(find('#proofDeleteSummary').textContent),'Expected two manual proofs');
click('cancelDeleteProofs');
assert(!find('#dialog').open&&source()===beforeDelete,'Cancelling selective deletion changed the draft');
await keepProofs('Ada');click('confirmDeleteProofs');await until(idle);
assert(source()===withoutManual,'Selective deletion removed the wrong proofs or statements');
editor().dispatch({selection:{anchor:0}});
click('nextUnbadged');
assert(!editor().state.selection.main.head,'A generated proof or empty statement matched the filter');
const retained=checkOrigins(await download(),'Selective deletion',generated+'0');
assert(JSON.stringify(retained.strategies)===JSON.stringify(appended.strategies),'Selective deletion lost a certificate');
await keepProofs('Ada');
assert(find('#confirmDeleteProofs').disabled&&source()===withoutManual,'Offered to remove proofs when no eligible proofs remain');
click('cancelDeleteProofs');
click('undo');await until(()=>source()===beforeDelete&&idle());
checkManualJumps();
const restored=checkOrigins(await download(),'Undo selective deletion',generated+'0');
assert(JSON.stringify(restored.strategies)===JSON.stringify(appended.strategies),'Selective undo lost a certificate');

await keepProofs('No');click('confirmDeleteProofs');await until(idle);
checkOrigins(await download(),'Only the definition retains its introduction','------100000');
click('undo');await until(()=>source()===beforeDelete&&idle());
const undone=checkOrigins(await download(),'Undo proof deletion',generated+'0');
assert(JSON.stringify(undone.strategies)===JSON.stringify(appended.strategies),'Undo lost a proof certificate');

// A corrupt optional origin must not authenticate handwritten proofs or
// suppress the independently sealed verdicts and remaining search record.
const damaged=final.replace('"generated":"'+edited+'"','"generated":"------11111"');
assert(damaged!==final,'Could not alter the origin field');
await open(damaged,'Damaged');
const recovered=record(await download());
assert(!recovered.generated?.slice(-2).includes('1')&&recovered.codes==='------ccccc'&&
  JSON.stringify(recovered.strategies)===JSON.stringify(strategies),'Corrupt origin handling');

// Legacy records used physical addresses and cannot authenticate moved
// commands. Current records match the same formal commands across headings.
const legacyHeadings=first.replace(/^\/\/ @proofs v1 (.*)$/m,(_,json)=>{
  const record=JSON.parse(json);delete record.status;
  return '// @proofs v1 '+JSON.stringify(record)
});
await open(legacyHeadings.replace(plain,section),'Legacy headings');
checkOrigins(await download(),'Legacy headings',generated,'------ccrrr');
await open(first.replace(plain,section),'External');
const external=await download();
checkOrigins(external,'External headings',generated,'------ccccc');
await open(external,'External copy');
checkOrigins(await download(),'Reopen external headings',generated,'------ccccc');
click('run');await until(idle,30000);
checkOrigins(await download(),'Recheck external headings',generated,'------ccccc');

// The same naming paragraph can be generated or supplied by its author.
const preamble='Theory 1 (Origins).\nFormulators 1.1. M(,).';
const header='Theorem-Definition 1.2 (square). Square(x) = M(x, x).';
const proof='Introduce Square(x) = M(x, x). QED.';
const compact=preamble+'\n'+header,full=compact+'\n'+proof;
async function append(insert,userEvent='input.type'){
  editor().dispatch({changes:{from:source().length,insert},userEvent});
  await until(()=>draft()?.source===source()&&idle())
}
async function naming(stage,origin,expected=full){
  assert(source()===expected,stage+' unexpected naming text '+source());
  checkOrigins(await download(),stage,origin);
  click('run');await until(idle,30000);
  const saved=await download(),codes=origin.replace(/[01]/g,'c');
  checkOrigins(saved,stage+' recheck',origin,codes);
  await open(saved,stage+' copy');
  checkOrigins(await download(),stage+' reopen',origin,codes)
}
await open(preamble,'Typed header');
await append('\n'+header.slice(0,-1));
assert(!source().includes('Introduce Square'),'Proof inserted before the period');
await append('.');
await naming('Typed header','--1');
const modern='// @displays v1 {"enabled":false,"entries":[],"definitionParagraphs":true}\n';
await open(modern+compact,'Compact definition',full);
await naming('Compact definition','--1');
await open(modern+full,'Authored introduction');
await naming('Authored introduction','--0');
await open(preamble,'Paste');
await append('\n'+header+'\n'+proof,'input.paste');
await naming('Pasted proof','--0');

// Only the missing paragraphs around a handwritten proof are auto-expanded.
const manual='Theorem-Definition 1.3. Diag(x) = M(x, x).\nIntroduce Diag(x) = M(x, x). QED.';
const last='Theorem-Definition 1.4. Pair(x) = M(x, x).';
const legacy=[compact,manual,last].join('\n');
const expanded=[full,manual,last,'Introduce Pair(x) = M(x, x). QED.'].join('\n');
await open(legacy,'Legacy',expanded);
await naming('Legacy expansion','--101',expanded);
return {generated,edited,strategies:strategies.map(s=>s.unit),external:record(external).generated,legacy:record(await download()).generated}
