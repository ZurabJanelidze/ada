// Run with tools/preview_test.py in a fresh hosted or standalone editor.
// Each proof costs 0.04. The explicit references give four distinct depths,
// even though all four claims assert the same fact. Test inclusive cutoffs.
const id=name=>document.getElementById(name),q=s=>document.querySelector(s);
const all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>id('stopCompute').disabled;
const frame=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
function set(field,value){
  field.value=value;
  for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
}
const original=[
  'Theory 1 (Depth).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.',
  'Theorem 1.6. Q(a).',
  'Conclude as in Theorem 1.5. QED.',
  'Lemma 1.7. Q(a).',
  'Conclude as in Theorem 1.6. QED.',
  'Theorem-Definition 1.8. Test(x) = P(x).',
  'Introduce Test(x) = P(x). QED.'
].join('\n');
const claims=[5,7,9,11],depths=['0.04','0.08','0.12','0.16'];
const classified=['Observation','Lemma','Proposition','Theorem'];
const initial=['Theorem','Theorem','Theorem','Lemma'];
const score=line=>q('.cm-gutters .theoryScore[data-line="'+line+'"]');
const badge=line=>q('#editor .proofBadge[data-line="'+line+'"]');
const confirmed=()=>[...claims,13].every(n=>badge(n)?.dataset.state==='confirmed');
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'));
for(const key of ['autoRecheck','insertSteps'])if(id(key).getAttribute('aria-checked')==='true')id(key).click();
if(id('proofKernel').value!=='60')set(id('proofKernel'),'60');
const file='// @displays v1 {"enabled":false,"entries":[],"definitionParagraphs":true}\n'+original;
const input=id('upload'),transfer=new DataTransfer();
transfer.items.add(new File([file],'Depth.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const doc=view.state.doc;
assert(doc.toString()===original,'Expected the original declarations and proof paragraphs');
set(id('limit'),0);id('run').click();
await until(()=>idle()&&confirmed(),30000);
view.dispatch({selection:{anchor:0}});
function openView(name){
  if(id('viewMenuPanel').hidden)id('viewMenu').click();
  const control=id(name);
  assert(control&&id('viewMenuPanel').contains(control)&&!control.disabled,'Missing View control '+name);
  control.click();
  if(!id('viewMenuPanel').hidden)id('viewMenu').click()
}
async function settings(){
  openView('classifyTheorems');
  await until(()=>id('dialog').open&&id('depthCut2')&&!id('depthCut2').disabled,30000);
  const sliders=all('#dialog input[type=range]');
  assert(sliders.length===3,'Expected three cutoffs');
  return sliders
}
async function labels(expected){
  await frame();
  assert(view.state.doc===doc&&doc.toString()===original&&confirmed(),'Classification changed text or confirmations');
  for(const [i,n] of claims.entries()){
    const line=badge(n).closest('.cm-line').textContent;
    assert(line.includes(expected[i]+' 1.'+(4+i)), 'Unexpected heading '+line)
  }
  id('theoryMenu').click();id('theoryComplexity').click();
  await until(()=>id('am-chart')?.open&&!id('am-chart-total').textContent.includes('Measuring'),30000);
  q('#am-chart [data-metric=depthUnits]').click();
  const rows=new Map(all('#am-chart tbody tr').map(r=>[r.cells[1].textContent,r.cells[3].title]));
  for(const [i,label] of expected.entries())
    assert(rows.get(label+' 1.'+(i+4))===depths[i],'Wrong label or depth '+JSON.stringify([...rows]));
  assert(rows.has('Definition 1.8')&&rows.size===8,'Naming proof was reclassified '+[...rows.keys()]);
  id('am-chart-close').click()
}
assert(id('showTheoryScores')?.getAttribute('role')==='switch'&&!score(5),'Expected optional scores in View');
openView('showTheoryScores');
await until(()=>score(11)?.dataset.depth,30000);
for(const [i,n] of claims.entries()){
  const value=score(n)?.dataset;
  assert(value?.complexity==='0.04'&&value.depth===depths[i],'Wrong margin score at line '+n+' '+JSON.stringify(value))
}
assert(score(3)?.dataset.complexity==='0.03'&&!score(3).dataset.depth,'An axiom has statement complexity only');
await labels(initial);
const sliders=await settings();
set(sliders[0],sliders[0].min||'0');
assert(Number(id('depthCut0').value)===0.04,'Slider did not step to the first measured depth');
set(id('depthCut1'),'0.04');
assert(id('applyDepthClassification').disabled,'Cutoffs must be increasing');
for(const i of [2,1,0])set(id('depthCut'+i),depths[i+1]);
assert(!id('applyDepthClassification').disabled,'Valid thresholds should be applicable');
id('applyDepthClassification').click();await until(()=>!id('dialog').open);
await labels(classified);
function abridgedSource(){
  const text=cm.textContent;
  assert(text.includes('Observation 1.4. Q(a).')&&!text.includes('Conclude by Axiom 1.3')&&
    !text.slice(0,text.indexOf('Proposition 1.6.')).includes('QED.'),'Source should retain only the observation statement');
  assert(!text.includes('Conclude as in Observation 1.4.')&&
    text.includes('Conclude as in Proposition 1.6.'),'Source must hide deductions using observations, preserving other citations')
}
abridgedSource();
openView('showObservationSteps');
await frame();
assert(cm.textContent.includes(original.split('\n')[5])&&
  cm.textContent.includes('Conclude as in Observation 1.4.')&&view.state.doc===doc,
  'Source should reveal the observation proof and the deduction citing it');
openView('showObservationSteps');await frame();
abridgedSource();
set(id('languageMode'),'notebook');
await until(()=>q('.nbTheoryScore'),20000);
const paper=()=>all('.nbPaper').map(p=>p.textContent).join('').replace(/\s/g,'');
const abridged=paper();
assert(abridged.includes('Observation1.4.Q(a).Lemma1.5.Q(a).Proposition1.6.')&&!q('.nbHit[data-line="6"],.nbHit[data-line="8"]'),
  'Notebook should hide the complete observation proof including Proof and QED');
assert(abridged.includes('Definition1.8.')&&!abridged.includes('asinObservation1.4.')&&
  abridged.includes('asinProposition1.6.'),'Notebook labels '+abridged);
assert(all('.nbTheoryScore').some(n=>n.title.includes('Depth 0.16')),'Missing Notebook depth');
openView('showObservationSteps');
await until(()=>paper().includes('Observation1.4.Q(a).Proof.ConcludebyAxiom1.3witha:Q(a).QED'));
assert(q('.nbHit[data-line="6"]')&&paper().includes('asinObservation1.4.'),'Notebook should reveal both deductions');
openView('showObservationSteps');await until(()=>paper()===abridged);
set(id('languageMode'),'ada');
await until(()=>q('.explicitLocal .explicitExpression'),45000);
function completeReplay(){
  const names=all('.explicitLocal [data-kind="theorem"] .explicitKind').map(node=>node.textContent);
  assert(names.join()===classified.join(),'Wrong local [ADA] labels '+names);
  const steps=all('.explicitLocal [data-kind="conclude"]').map(node=>node.dataset.sourceLine);
  assert(steps.join()==='6,8,10,12','Incomplete local [ADA] proof steps '+steps);
  for(const kind of ['proof','qed','prooflink'])
    assert(all('.explicitLocal [data-kind="'+kind+'"]').length===5,'Missing local [ADA] '+kind)
}
completeReplay();
for(const checked of ['true','false']){
  openView('showObservationSteps');await frame();
  assert(id('showObservationSteps').getAttribute('aria-checked')===checked,'Observation toggle did not change');
  completeReplay()
}
set(id('languageMode'),'source');await frame();
openView('showTheoryScores');
await until(()=>!score(5));
await labels(classified);
await settings();
assert([0,1,2].every(i=>Number(id('depthCut'+i).value)===Number(depths[i+1])),'Cutoffs changed after reopening');
id('clearDepthClassification').click();await until(()=>!id('dialog').open);
await labels(initial);
return {depths,classified,definition:true,confirmed:confirmed(),restored:true};
