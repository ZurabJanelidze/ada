// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// Exercise the actual file picker input, browser draft, checker and undo history.
const find=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
function click(id){
  const button=find('#'+id);
  assert(button&&!button.disabled,'Unavailable button '+id);
  button.click();
}
function source(){
  const drafts=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return drafts?.docs.find(d=>d.id===drafts.current)?.source;
}
const badges=()=>[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state).join();
const idle=()=>find('#stopCompute').disabled;
function editorView(){
  const content=find('.cm-content');
  return content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
}
async function open(lines){
  const transfer=new DataTransfer(),input=find('#upload');
  transfer.items.add(new File([lines.join('\n')],'Batch.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(()=>source()?.includes(lines[0])&&idle());
}

await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
  if(find('#'+id).getAttribute('aria-checked')==='true')click(id);
}
const limit=find('#limit');
limit.value='2';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
// Observe the actual manuscript at the worker boundary. Hold a search
// without relying on how quickly the previous one happened to finish.
const post=Worker.prototype.postMessage;
let mode=null,searches=0,held=false,rejected=false,stalled=false;
const stages=[];
Worker.prototype.postMessage=function(packet,...args){
  if(mode&&typeof packet.id==='number'&&packet.proofGroups&&packet.lines){
    const i=packet.lines.findIndex(s=>/^Prove\b/i.test(s));
    if(i>=0){
      searches++;
      const meter=find('footer .proofProgress:not([hidden]),#openOutput .proofProgress:not([hidden])');
      stages.push({text:editorView().state.doc.toString(),progress:meter?.textContent||''});
      if(mode==='stop'&&searches===2){held=true;return}
      if(mode==='timeout'&&searches===3){
        stalled=true;
        const data={kind:'search',id:packet.id,line:packet.numbers[i],seconds:2};
        setTimeout(()=>this.onmessage({data}),10);
        return
      }
    }else if(mode==='reject'&&searches===2&&!rejected&&packet.lines.some(s=>/^Conclude\b/i.test(s))){
      // The compact result is valid. Force only its written replay to fail.
      rejected=true;
      packet={...packet,lines:packet.lines.map(s=>/^Conclude\b/i.test(s)?'!citation-error Rejected replay.':s)};
    }
  }
  return post.call(this,packet,...args)
};
const written='Conclude by Axiom 1.3 with a: Q(a). QED.';
const statements=[
  'Theory 1 (Batch).',
  'Formulators 1.1. P(), Q(), R(), S(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Axiom 1.4. For any x, if Q(x) then R(x).',
  '# Section (Results):',
  'Lemma 1.5 (first). Q(a).',
  'Theorem 1.6 (second). R(a).',
  'Theorem 1.7 (open). S(a).',
  'Conjecture 1.8. S(a).'
];
const draft=statements.slice();
draft.splice(7,0,written);
await open(draft);
const initial=source();
assert(initial.includes(written),'Missing initial proof');
click('run');
await until(idle,30000);
assert(badges()==='confirmed,missing,missing','Initial verdicts '+badges()+' '+find('#banner').innerText);

const lines=text=>text.split('\n').filter(l=>l.trim());
const bare=lines(initial).filter(line=>line!==written);
async function removeProofs(confirm){
  const before=source();
  click('deleteProofs');
  await until(()=>find('#keepNoProofs:enabled'),30000);
  const dialog=find('#dialog[open]');
  assert(dialog&&find('#confirmDeleteProofs').disabled,'Proof deletion must initially keep every proof');
  assert(document.activeElement===find('#cancelDeleteProofs'),'Cancellation must have initial focus');
  click('keepNoProofs');
  assert(find('#confirmDeleteProofs:enabled'),'No proofs selected for deletion');
  assert(/sections and subsections/i.test(dialog.innerText),'Warning must include the proof headings');
  assert(source()===before,'Proofs removed before confirmation');
  click(confirm?'confirmDeleteProofs':'cancelDeleteProofs');
  assert(!dialog.open,'Warning did not close');
}
async function compute(keep){
  click('computeAllProofs');
  assert(!idle()&&find('#computeAllProofs').disabled&&find('#deleteProofs').disabled,
    'Concurrent actions must be unavailable during proof search');
  await until(idle,45000);
  const result=source(),parts=lines(result);
  assert(badges()==='confirmed,confirmed,missing','Computed verdicts '+badges()+' '+find('#banner').innerText);
  assert(parts.filter(l=>bare.includes(l)).join('\n')===bare.join('\n'),'Statement changed or moved');
  const at=i=>parts.indexOf(bare[i]);
  const first=parts.slice(at(6)+1,at(7)).join('\n');
  const second=parts.slice(at(7)+1,at(8)).join('\n');
  assert(first.endsWith('QED.')&&second.endsWith('QED.'),'Expected editable proof paragraphs');
  if(keep)assert(first===written,'Existing written proof was overwritten');
  assert(parts.slice(at(8)).join('\n')===bare.slice(8).join('\n'),'Miss or conjecture gained a proof');
  assert(!result.includes('The proof is easy.'),'Leaked search placeholder');
  return result;
}
await removeProofs(false);
assert(source()===initial,'Cancelled deletion altered the draft');
const both=await compute(true);
await removeProofs(true);
await until(()=>lines(source()).join('\n')===bare.join('\n')&&idle());
click('undo');
await until(()=>source()===both);
await removeProofs(true);
await until(()=>lines(source()).join('\n')===bare.join('\n')&&idle());
const noProofs=source();
const generatedBoth=await compute(false);
click('undo');
await until(()=>source()===noProofs);

mode='stop';
try{
  click('computeAllProofs');
  await until(()=>held||idle(),30000);
  assert(held&&!idle(),'Second search did not wait for the first proof');
  const partial=editorView().state.doc.toString();
  const proof=lines(partial).filter(l=>!bare.includes(l)).join('\n');
  assert(proof.endsWith('QED.')&&!proof.includes('The proof is easy.')&&
    partial===noProofs.replace(bare[6],bare[6]+'\n'+proof),'Expected only the first written proof during search');
  await until(()=>source()===partial&&badges().startsWith('confirmed,'));
  assert(stages[1].progress.includes('1 of 3')&&stages[1].progress.includes('1 inserted'),
    'Missing cumulative progress '+stages[1].progress);
  click('stopCompute');
  await until(idle);
  assert(source()===partial&&editorView().state.doc.toString()===partial,'Stop lost the completed proof');
  click('undo');
  await until(()=>source()===noProofs);

  mode='reject';searches=stages.length=0;
  click('computeAllProofs');
  await until(idle,30000);
  assert(rejected&&stages.length===3,'Did not reject the second proof and continue');
  assert(stages[2].text===partial&&source()===partial&&editorView().state.doc.toString()===partial,
    'Rejected written proof entered the manuscript');
  click('undo');
  await until(()=>source()===noProofs);

  mode='timeout';searches=stages.length=0;
  await compute(false);
  assert(stalled&&stages[2].text===generatedBoth,'Third search started before both earlier proofs were inserted');
  assert(stages[2].progress.includes('2 inserted'),'Counter reset during the batch '+stages[2].progress);
  click('undo');
  await until(()=>source()===noProofs);
  click('redo');
  await until(()=>source()===generatedBoth);
  click('undo');
  await until(()=>source()===noProofs);
}finally{mode=null;Worker.prototype.postMessage=post}
for(const id of ['autoRecheck','insertSteps']){
  assert(find('#'+id).getAttribute('aria-checked')==='false','Changed '+id+' preference');
}

click('computeAllProofs');
click('stopCompute');
await until(idle);
await wait(150);
assert(source()===noProofs,'Stopping before the first proof changed the manuscript');
limit.value='0';
limit.dispatchEvent(new Event('input'));
click('computeAllProofs');
assert(idle()&&source()===noProofs,'Search off changed the manuscript');
limit.value='2';limit.dispatchEvent(new Event('input'));
// A quick miss leaves the remaining budget for later goals. A second
// run must leave previously expanded paragraphs alone.
const gap=[
  'Theory 1 (Open claim).',
  'Formulators 1.1. P(), Q(), R(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. R(a).',
  'Theorem 1.5. Q(a).',
  'The proof is easy.'
];
await open(gap);
const compact=source();
click('computeAllProofs');await until(idle,30000);
assert(badges()==='missing,confirmed'&&source()===compact.replace('The proof is easy.',written),
  'An earlier gap prevented expansion of a later proof');
const expanded=source();
click('computeAllProofs');await until(idle,30000);
assert(source()===expanded,'Retry altered an already written proof');
click('undo');await until(()=>source()===compact);
const names=[
 'Theory 1 (Powers).',
 'Formulators 1.1. M(,).',
 'Theorem-Definition 1.2 (square). Square(x) = M(x,x).',
 'Introduce Square(x) = M(x,x). QED.',
 'Theorem 1.3. For any x we have Square(x) = M(x,x).',
 'Let x be arbitrary. Conclude by square#2 with x: Square(x) = M(x,x). We have shown that for any x, we have Square(x) = M(x,x). QED.'
];
await open(names);
const withNames=source();
await removeProofs(true);
const definitions=source();
assert(definitions.includes('Theorem-Definition')&&!definitions.includes('QED.'),'Excessive deletion');
click('computeAllProofs');await until(idle,35000);
assert(!find('#toast').innerText.includes('still open'),'Incorrect count for a direct consequence');
assert(badges()==='confirmed,confirmed'&&source().includes('Introduce Square(x) = M(x,x). QED.'),'Naming proof failed');
click('undo');await until(()=>source()===definitions);
click('undo');await until(()=>source()===withNames);

// A proof may start with a heading. A theory can also close its own
// section immediately after the proof closes its identically named one.
const outer=[
  'Theory 1 (Heading scopes).',
  '# Section (Results):',
  '## Subsection (First part):',
  'Formulators 1.1. P.',
  'Axiom 1.2. P.',
  'Theorem 1.3. P.',
  '// Keep the explanation.',
  '# End Subsection',
  '# End Section',
  '# Section (Next result):',
  'Theorem 1.4. P.',
  '## Subsection (Last result):',
  'Theorem 1.5. P.',
  '# End Subsection',
  '# End Section'
];
const sectioned=outer.slice();
sectioned.splice(13,0,'# Section (Automatic):','The proof is easy.','# End Section');
sectioned.splice(11,0,'Proof 1.5.','# Section (Explicit):','## Subsection (Details):',
  'Conclude P.','# End Subsection','# End Section','QED.');
sectioned.splice(7,0,'## Subsection (Deduction):','Conclude P.','# End Subsection','# End Section','QED.');
sectioned.splice(6,0,'# Section (Results):');
await open(sectioned);
const originalHeadings=source();
click('fold');
await until(()=>find('#editor .clusterFold'));
// Both written proofs are folded. Keep the compact search instruction,
// which has no written proof and is absent from the No A count.
const requested=outer.slice();
requested.splice(13,0,'# Section (Automatic):','The proof is easy.','# End Section');
click('file');
const selective=[...document.querySelectorAll('.menuitem')].filter(b=>b.textContent.startsWith('Delete ')&&b.textContent.includes('proofs'));
assert(selective.length===1&&selective[0].textContent==='Delete proofs…','Expected one deletion entry in File');
selective[0].click();
await until(()=>find('#keepAdaProofs:enabled'),30000);
click('keepAdaProofs');
assert(find('#proofKeepList input[value="request"]:checked'),'Lost the folded search request');
assert(/2 proofs will be deleted/i.test(find('#proofDeleteSummary').textContent),'Wrong folded proof count '+find('#dialog').innerText);
click('confirmDeleteProofs');
assert(source()===requested.join('\n'),'Changed a search request or left proof headings behind\n'+source());
click('undo');await until(()=>source()===originalHeadings);
await removeProofs(true);
assert(source()===outer.join('\n'),'Wrong section boundaries after deletion\n'+source());
click('undo');await until(()=>source()===originalHeadings);
click('redo');await until(()=>source()===outer.join('\n'));
click('undo');await until(()=>source()===originalHeadings);

// A nested proof with a common witness has to export both facts.
const witness=[
  'Theory 1 (Witnesses).',
  'Theorem (symmetry of equality) 1.1. For any x, y if x = y then y = x.',
  'Theorem (fresh witness) 1.2. For any a, X(), if X(a) then for some x we have X(x).',
  'Theorem (existential elimination) 1.3. For any X(), R(), u, if (there exists x such that X(x)), (for any t, if X(t) then R(u)) then R(u).',
  'Theorem (introducing a common witness) 1.4. For any R(), S(), a, if R(a) ∧ S(a) then ∃(x)(R(x) ∧ S(x)).',
  // The witness is independent of the selected fact. Its declaration has
  // to survive the prose conversion without adding a numbered statement.
  'Theorem (arbitrary output) 1.5. For any A(,), c, d, if A(c,d) then ∃(u)(A(c,d)).',
  'Theorem (next statement) 1.6. For any x, y, if x = y then x = y.'
];
await open(witness);
const empty=source();
click('file');
const action=label=>[...document.querySelectorAll('.menuitem')].find(button=>button.textContent===label);
assert(action('Delete proofs…')&&action('Compute all proofs'),'Missing File entries');
action('Compute all proofs').click();
await until(idle,50000);
assert((source().match(/QED\./g)||[]).length===6,'Expected six written proofs');
const generated=source();
assert(/QED: w[₀-₉]+ and /.test(generated)&&generated.includes('(next statement) 1.6.'),
  'Explicit selection lost its witness or changed later numbering');
limit.value='0';limit.dispatchEvent(new Event('input'));
click('run');await until(idle,30000);
assert(badges()==='confirmed,confirmed,confirmed,confirmed,confirmed,confirmed'&&source()===generated,'Witness proofs did not replay with search disabled');
limit.value='2';limit.dispatchEvent(new Event('input'));
for(const id of ['autoRecheck','insertSteps'])click(id);
// Re-enabling automatic checks refreshes the reading used by the dialog.
await until(idle,30000);
await removeProofs(true);
await until(idle,30000);
assert(source()===empty,'Auto recheck rewrote the missing proofs');
click('computeAllProofs');
const view=editorView();
view.dispatch({changes:{from:view.state.doc.length,insert:'\n// Edit during search.'},userEvent:'input.type'});
await until(idle,30000);
await wait(350);
await until(idle,30000);
assert(view.state.doc.toString()===empty+'\n// Edit during search.','Lost an edit while computing');
return {warning:true,cancel:true,confirmed:2,missing:1,undo:true,stopped:true,incremental:true,rejected,stalled,off:true,naming:true,witness:true,typing:true};
