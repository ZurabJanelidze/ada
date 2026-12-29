// Run in a fresh editor with tools/preview_test.py. Only short written proofs.
const find=s=>document.querySelector(s);
const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
const idle=()=>find('#stopCompute').disabled;
const click=id=>{
  const b=find('#'+id);
  assert(b&&!b.disabled,'Unavailable button '+id);
  b.click();
};
const prev=find('#prevUnproved'),next=find('#nextUnproved');
assert(prev&&next&&prev.querySelector('svg *')&&next.querySelector('svg *'),'Missing navigation icons');
assert(find('#proofOptionsPanel #nextUnbadged')&&!find('#computeBar .badgeCount'),'Expected an on-demand proof jump');
const toolbar=find('#source .toolbar');
assert(toolbar.scrollWidth<=toolbar.clientWidth+1,'Source controls overflow');
await until(()=>find('.cm-content')&&idle());
if(find('#autoRecheck').getAttribute('aria-checked')==='true')click('autoRecheck');
const limit=find('#limit');
limit.value='0';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
await until(idle);
const input=find('#upload');
const open=async lines=>{
  const transfer=new DataTransfer();
  transfer.items.add(new File([lines.join('\n')],'Navigation.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(idle);
  const content=find('.cm-content');
  return content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
};
const lines=[
  'Theory 1 (Navigation).',
  'Formulators 1.1. P(), Q(), R(), M(,), a.',
  'Axiom 1.2. P(a).',
  '# Section (First group):',
  '## Subsection (Inner):',
  'Lemma 1.3. For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). QED.',
  'Theorem 1.4. For any x, if P(x) then Q(x).',
  'Let x be such that P(x). Conclude P(x). QED.',
  '# End Subsection',
  '# End Section',
  '# Section (Second group):',
  'Corollary 1.5. R(a).',
  'Proposition 1.6. For any x, if R(x) then R(x).',
  'Let x be such that R(x). Conclude R(x). QED.',
  'Theorem-Definition 1.7. Flip(x,y) = M(y,x).',
  '# End Section',
  'Conjecture 1.8. Q(a).'
];
const header='// @displays v1 {"enabled":false,"entries":[],"definitionParagraphs":true}\n';
const view=await open([header.trim(),...lines]);
const selected=()=>view.state.doc.lineAt(view.state.selection.main.head).number;
const badge=n=>find('#editor .proofBadge[data-line="'+n+'"]');
const move=(id,n)=>{
  click(id);
  assert(selected()===n,id+' expected '+n+', landed on '+selected());
  assert(view.hasFocus,'Focus missing after jump');
};
const forward=n=>move('nextUnproved',n),back=n=>move('prevUnproved',n);
const caret=n=>view.dispatch({selection:{anchor:view.state.doc.line(n).from}});
const source=view.state.doc.toString();
let checks=0;
const post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
  if(typeof packet.id==='number'&&packet.lines)checks++;
  return post.call(this,packet,...rest);
};
try{
  for(const n of [6,8,14,6])move('nextUnbadged',n);
  caret(1);forward(6);forward(8);
  caret(9);back(6);
  back(16);forward(6);
  assert(!checks&&idle()&&view.state.doc.toString()===source,'Navigation checked or edited the manuscript');
  await until(()=>badge(6)&&badge(8));
  const disclosure=()=>find('#editor .proofDisclosure[data-line="8"]');
  disclosure().click();
  await until(()=>disclosure()?.getAttribute('aria-expanded')==='false');
  const inner=[...document.querySelectorAll('.ada-gutter .collapse')].find(b=>b.title.includes('Inner'));
  assert(inner,'No subsection fold');
  inner.click();
  click('fold');
  await until(()=>!badge(8));
  forward(6);
  await until(()=>badge(6)&&badge(8));
  assert(disclosure().getAttribute('aria-expanded')==='false','Opened an unrelated proof');
  move('nextUnbadged',8);
  await until(()=>disclosure()?.getAttribute('aria-expanded')==='true');
  assert(!badge(13),'Opened another section');
  forward(13);forward(14);forward(16);forward(6);
  assert(!checks&&idle()&&view.state.doc.toString()===source,'Opening folds changed source or started a check');
  click('run');
  await until(idle,30000);
  const states=[6,8,13,14,16].map(n=>badge(n)?.dataset.state).join();
  assert(states==='confirmed,invalid,missing,confirmed,missing','Unexpected proof verdicts '+states+' '+badge(6)?.title);
  const count=checks;
  caret(1);
  for(const n of [6,8,14,6])move('nextUnbadged',n);
  caret(1);forward(8);forward(13);forward(16);forward(8);back(16);back(13);back(8);
  assert(view.state.doc.toString()===source&&checks===count,'Navigating restarted verification');
  await open(['Theory 1 (Finished).','Formulators 1.1. P(), a.','Axiom 1.2. P(a).','Lemma 1.3. For any x, if P(x) then P(x).','Let x be such that P(x). Conclude P(x). QED.']);
  assert(!prev.disabled&&!next.disabled,'Unchecked proof was skipped');
  click('run');await until(idle,30000);
  assert(prev.disabled&&next.disabled,'Navigation enabled after all results were confirmed');
  move('nextUnbadged',4);
  const last=view.state.doc.line(5);
  view.dispatch({changes:{from:last.from,to:last.to,insert:''}});
  await until(()=>!prev.disabled&&!next.disabled);
  caret(1);
  click('nextUnbadged');
  assert(selected()===1&&find('#toast').textContent.includes('No written proof'),'A missing proof was selected');
  back(4);
  // The explicit Proof line folds separately from the result.
  await open(['Theory 1 (Explicit).','Formulators 1.1. P.','Axiom 1.2. P.',
    'Theorem 1.3. P.','Proof 1.3.','Conclude P.','QED.']);
  click('fold');
  await until(()=>find('.ada-gutter button.collapse[aria-expanded="false"]'));
  move('nextUnbadged',4);
  await until(()=>!find('.ada-gutter button.collapse[aria-expanded="false"]'));
  const filler=Array.from({length:120},(_,i)=>'// Note '+i);
  await open(['Theory 1 (Long).','Formulators 1.1. P.',...filler,'Lemma 1.2. P.']);
  caret(1);
  click('nextUnbadged');
  assert(selected()===1&&find('#toast').textContent.includes('No written proof'),'A missing proof was selected');
  forward(123);
  await until(()=>badge(123));
  await until(()=>{
    const area=find('.cm-scroller').getBoundingClientRect(),rect=badge(123).getBoundingClientRect();
    return rect.bottom<=area.bottom+1&&rect.top>=area.top-1
  });
  assert(idle()&&checks===count+1,'An extra check ran during navigation');
  return {states,selected:selected(),width:innerWidth,checks};
}finally{Worker.prototype.postMessage=post}
