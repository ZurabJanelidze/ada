// Run with tools/preview_test.py on the editor. Remove just one proof in
// the right margin, independently of the left-margin line deletion action.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const lines=[
  'Theory 1 (Base).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a).',
  'QED.',
  'Theorem 1.5. Q(a) by Axiom 1.3 with a.',
  'Theorem 1.6. Q(a).',
  '# This paragraph introduces the argument.',
  'Conclude by Axiom 1.3 with a: Q(a).',
  'QED.',
  'Theorem 1.7. Q(a).',
  'Theorem 1.8. Q(a) by Axiom 1.3 with a.',
  'Theorem 1.9. Q(a).',
  'Conclude as in Theorem 1.6. QED.'
];
const original=lines.join('\n');
const displays={enabled:false,entries:[],definitionParagraphs:true,
  depthClasses:{metric:'depthUnits',limits:['8','12','16'],classes:'001333',source:'g.1g82sn9',
    stamps:['1.4','1.5','1.6','1.7','1.8','1.9']}};
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+original],'Proofs.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const hit=n=>q('.nbHit[data-line="'+n+'"]');
const remove=n=>q('.nbRight[data-line="'+n+'"] .nbRemoveProof');
const popup=label=>all('#dialog button').find(b=>b.textContent.trim()===label);
const paper=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
async function intact(){
  assert(source()===original,'Expected the entire original argument, got '+source());
  await until(()=>hit(16)||q('.nbNotice'),30000);
  assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
  assert(paper().includes('Observation1.4.Q(a).')&&paper().includes('Observation1.5.Q(a).')&&
    !hit(6)&&!hit(7),'The two observation proofs should stay hidden '+paper());
  assert(hit(10)&&hit(11)&&hit(13)&&paper().includes('Thisparagraphintroducestheargument.'),
    'Missing ordinary proof, introductory paragraph or unproved claim');
  const actions=all('.nbRight .nbRemoveProof').map(b=>b.closest('.nbRight').dataset.line);
  assert(actions.join()==='5,8,9,14,15','Expected proof actions only on statements with proofs, got '+actions);
}
async function confirm(n,cancel=false){
  const button=remove(n);
  assert(button?.getAttribute('aria-label')?.toLowerCase().includes('proof')&&!button.disabled,
    'Missing accessible proof control on line '+n);
  const square=button.querySelector('svg[aria-hidden=true] path[fill=none]');
  assert(square&&square.getAttribute('d').includes('Z M'),'Missing crossed-out QED square');
  button.click();
  assert(q('#dialog').open&&popup('Delete proof')&&popup('Cancel'),'Missing proof confirmation for line '+n);
  assert(source()===original,'Changed the text before confirmation');
  popup(cancel?'Cancel':'Delete proof').click();
  await until(()=>!q('#dialog').open);
}
await intact();
await confirm(9,true);
await intact();
for(const [n,start,count,replacement] of [
  [9,11,2],          // Keep the statement and the prose before the first step.
  [14,14,1,'Theorem 1.8. Q(a).'],
  [5,6,2],           // The observation itself and subsequent references survive.
  [8,8,1,'Theorem 1.5. Q(a).']
]){
  const expected=lines.slice();
  expected.splice(start-1,count,...(replacement?[replacement]:[]));
  await confirm(n);
  assert(source()===expected.join('\n'),'Removed more or less than the proof at '+n+'\n'+source());
  await until(()=>hit(n)&&!remove(n),10000);
  assert(paper().includes('Thisparagraphintroducestheargument.'),'Lost the introductory paragraph');
  q('#undo').click();
  await until(()=>remove(n),10000);
  await intact()
}
return {normal:true,unproved:true,hidden:true,inline:true,prose:true,cancel:true,undo:true}
