// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// A paragraph can still be under construction before the next declaration.
const find=s=>document.querySelector(s);
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const idle=()=>find('#stopCompute').disabled;
const badges=()=>[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state);
const gutter=n=>[...document.querySelectorAll('.ada-gutter .gutterbox')].find(b=>b.querySelector('.num')?.textContent===String(n));
const sentence=n=>find('#sentence-5-'+n);
const prefix=[
  'Theory 1 (Line checks).',
  'Formulators 1.1. P(), Q(), R(), a.',
  'Axiom 1.2. For any x, if P(x) then Q(x).',
  'Theorem 1.3. If P(a) then if R(a) then Q(a).'
].join('\n');
const suffix=[
  'Theorem 1.4. P(a).',
  'Conclude P(a). QED.',
  'Theorem 1.5. R(a).',
  'The proof is easy.'
].join('\n');
await until(()=>find('.cm-content')&&idle());
if(find('#autoRecheck').getAttribute('aria-checked')!=='true')find('#autoRecheck').click();
if(find('#insertSteps').getAttribute('aria-checked')==='true')find('#insertSteps').click();
function limit(seconds){
  const input=find('#limit');
  input.value=String(seconds);
  for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}));
}
limit(2);
await until(idle);
const transfer=new DataTransfer(),input=find('#upload');
transfer.items.add(new File([prefix+'\n'+suffix],'Line checks.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(idle);
const content=find('.cm-content');
const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
const searches=[],observed=new WeakSet(),post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
  if(!observed.has(this)){
    observed.add(this);
    this.addEventListener('message',({data})=>{
      if(data.kind==='search'&&data.seconds)searches.push(data.line);
    });
  }
  return post.call(this,packet,...args);
};
let proof='';
async function edit(insert,replace='',closed=false){
  assert(proof.endsWith(replace),'Unexpected source before edit');
  const to=prefix.length+proof.length,from=to-replace.length;
  proof=proof.slice(0,proof.length-replace.length)+insert;
  view.dispatch({changes:{from,to,insert},selection:{anchor:from+insert.length},userEvent:'input.type'});
  await wait(350); // Allow the automatic check to start after the typing debounce.
  await until(idle,30000);
  assert(view.state.doc.toString()===prefix+proof+'\n'+suffix,'Changed source outside the typed step');
  const verdicts=badges();
  assert(verdicts.length===3&&verdicts.slice(1).every(s=>s!=='confirmed'),
    'Private assumptions escaped into a later theorem: '+verdicts);
  assert((verdicts[0]==='confirmed')===closed,'Unexpected theorem status after '+insert+' '+verdicts);
}
try{
  await edit('\nAssume P(a).');
  assert(sentence(1)?.matches('.assume.ok')&&gutter(5)?.matches('.ok'),'First open assumption was not checked');
  await edit(' Assume R(a).');
  assert(sentence(2)?.matches('.assume.ok')&&gutter(5)?.matches('.ok'),'Nested assumption was not checked');
  const wrong='Conclude by Axiom 1.2 with a: P(a).';
  await edit('\n'+wrong);
  assert(sentence(3)?.matches('.conclude.error')&&sentence(3).textContent.includes('Q(a)')&&gutter(6)?.matches('.error'),
    'Missing diagnosis for the wrong conclusion');
  assert(!searches.length,'Ordinary typing started proof searches at '+searches);
  await edit('Then Q(a).',wrong);
  assert(sentence(3)?.matches('.compute.ok')&&sentence(3).querySelector('.stepVerified'),
    'The next step did not use the nested proof context');
  // Strict and provisional passes may both visit the requested sentence.
  assert(searches.length&&searches.every(n=>n==='5.3'),'Expected searches only for sentence 5.3, saw '+searches);
  const count=searches.length;
  await edit('Conclude by Axiom 1.2 with a: Q(a).','Then Q(a).');
  assert(sentence(3)?.matches('.conclude.ok')&&gutter(6)?.matches('.ok'),'Correction was not checked');
  await edit(' QED.','',true);
  assert(sentence(4)?.matches('.qed.ok')&&searches.length===count,'Closing a written proof retried a search');
  // Reopen a previously verified proof. A fresh pass must leave its
  // assumptions private even when the whole manuscript is checked.
  await edit('',' QED.');
  assert(searches.length===count,'Reopening a written proof retried a search');
  limit(0);
  find('#run').click();
  await until(idle,30000);
  assert(sentence(3)?.matches('.conclude.ok')&&badges()[1]==='invalid'&&!badges().includes('confirmed'),
    'A full check accepted a leaked assumption or lost the open proof: '+badges());
  await edit(' QED.','',true);
  return {nested:true,corrected:true,searches,verdicts:badges()};
}finally{
  Worker.prototype.postMessage=post;
}
