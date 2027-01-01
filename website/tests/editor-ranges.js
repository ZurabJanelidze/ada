// Run with tools/preview_test.py against a freshly built editor.
const find=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s)),click=id=>find('#'+id).click();
const idle=()=>find('#stopCompute').disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
function editor(){
  const node=find('.cm-content');
  return node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view
}
const source=()=>editor().state.doc.toString();
const config={enabled:false,entries:[],definitionParagraphs:true};
async function open(body,cfg=config){
  const raw='// @displays v1 '+JSON.stringify(cfg)+'\n'+body;
  const input=find('#upload'),transfer=new DataTransfer();
  transfer.items.add(new File([raw],'Subsections.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  const mode=find('#languageMode');mode.value='source';mode.dispatchEvent(new Event('change'));
  await until(idle);await wait(300);
  assert(body===source(),'Source changed on open: '+source().slice(0,180))
}
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
  if(find('#'+id).getAttribute('aria-checked')==='true')click(id)
}
const body=[
  'Theory 12 (Subsections).',
  '# Section (Basic):',
  '## Subsection ((Premises)):',
  'Formulators 12.1. P(), Q(), R(), S(), M(,), a.',
  'Axiom 12.2. P(a).',
  'Axiom 12.3. For any x, if P(x) then Q(x).',
  'Axiom 12.4. For any x, if Q(x) then R(x).',
  'Axiom 12.5. For any x, if P(x) then S(x).',
  '## Subsection (Equality):',
  'Theorem-Definition 12.6 (square). Square(x) = M(x,x).',
  'Theorem 12.7 (two steps). R(a).',
  'Theorem 12.8 (independent). S(a).',
  '## Subsection (In progress):',
  'Lemma 12.9 (manual). For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). QED.',
  '## Subsection (Empty):',
  '## Subsection (Future):',
  'Conjecture 12.10. S(a).'
].join('\n');
await open(body);
const labels=()=>all('#editor .cm-line.clusterHeader').map(node=>node.textContent);
const badges=()=>all('#editor .adaSubsectionBadge[data-saturation-badge$="A"]');
const qeds=()=>all('#editor .adaQedBadge[data-saturation-badge$="A"]');
const equality=()=>labels().includes('## Subsection (Equality):');
const earned=()=>badges().length===1&&!!badges()[0].closest('.cm-line')?.textContent.includes('Equality');
const fold=verb=>find('button.collapse[aria-label="'+verb+' subsection Equality"]').click();
function replace(before,insert){
  const from=source().indexOf(before);
  assert(from>=0,'Missing text '+before);
  editor().dispatch({changes:{from,to:from+before.length,insert},userEvent:'input.type'})
}
assert(equality()&&labels().includes('## Subsection ((Premises)):')&&
  labels().includes('## Subsection (In progress):')&&labels().includes('## Subsection (Future):')&&
  labels().includes('## Subsection (Empty):'),'Incorrect source labels '+labels());
assert(!badges().length,'Unproved results must not have a subsection badge');
click('computeAllProofs');await until(idle,45000);await until(earned);
const computed=source();
assert(computed.includes('Introduce Square(x) = M(x,x). QED.')&&!qeds().length,'Expected a naming proof and raw source');
click('renderAll');await until(()=>qeds().length===3);
assert(equality()&&earned(),'Switching to preview changed subsection labels');
fold('Collapse');await until(()=>!qeds().length);
assert(earned()&&badges()[0].closest('.cm-line').textContent.startsWith('## Subsection (Equality):'),
  'Collapsed subsection lost its badge or changed its title');
fold('Expand');await until(()=>qeds().length===3);
assert(source()===computed,'Display changed the manuscript');
// Last proof of a subsection ends on the right boundary of its fold.
const origin='Conclude by Axiom 12.5 with a: S(a). QED.';
replace(origin,'Conclude S(a). QED.');
await until(()=>!badges().length&&qeds().length===2);
replace('Conclude S(a). QED.',origin);
await until(()=>earned()&&qeds().length===3);
replace(origin,'');
await until(()=>!badges().length&&qeds().length===2);
replace('\n\n## Subsection (In progress)','\n'+origin+'\n## Subsection (In progress)');
await until(()=>earned()&&qeds().length===3);
// A heading in the proof does not interrupt the outer subsection.
const deduction='Conclude by Axiom 12.4 with a: R(a).';
replace(' '+deduction+' QED.',['','# Section (Deduction):','## Subsection (Application):',
  deduction,'# End Subsection','# End Section','QED.'].join('\n'));
await until(()=>earned()&&qeds().length===3);
assert(equality()&&labels().includes('## Subsection (Application):'),'Nested proof received a range');
click('fold');await until(()=>find('.clusterItem.branch'));
const branch=all('.clusterItem.branch').find(b=>b.textContent==='Equality');
assert(branch?.querySelector('.adaSubsectionBadge')&&badges().length===1&&!qeds().length,
  'Folded contents must preserve the title and show only the subsection badge');
branch.click();
await until(()=>find('.clusterTitle .adaSubsectionBadge'));
const numbered=[
  'Theory 12 (Subsections).','# Section (Basic):','## Subsection (When is a set empty?):',
  'Formulators 12.1. P(), a.','Axiom 12.2. P(a).','Theorem 12.3. P(a).',
  'Proof 12.4.','## Subsection (Inside proof):','Conclude 12.4.1. P(a).','QED.',
  '## Subsection ((Single!)):','Axiom 12.5. P(a).','## End Subsection.','Axiom 12.6. P(a).',
  '## Subsection (Notes):','# Only comments.'
].join('\n');
await open(numbered,{...config,showTheoryNumbers:false,numberSections:true,numberSubsections:true,nestItemNumbers:true});
assert(labels().includes('## Subsection 1.1 (When is a set empty?):')&&
  labels().includes('## Subsection (Inside proof):')&&labels().includes('## Subsection 1.2 ((Single!)):')&&
  labels().includes('## Subsection 1.3 (Notes):'),'Display numbering mixed proof and subsection rows '+labels());
const items=all('#editor .cm-line').map(n=>n.textContent);
for(const item of ['Formulators 1.1.1.','Theorem 1.1.3.','Axiom 1.2.1.'])
  assert(items.some(line=>line.startsWith(item)),'Missing item number '+item);
assert(!badges().length&&source()===numbered,'Leaked badges or altered source on document switch');
assert(!find('.subsectionRange'),'Unexpected item range in the source editor');
// An added declaration changes item numbers. Only a new section changes the folded caption.
await open(['Theory 12 (Subsections).','# Comment.','# Section (Basics):',
  '## Subsection (Simple):','Axiom P(a).'].join('\n'),{...config,numberSections:true,numberSubsections:true});
const caption=()=>find('.clusterItem.branch')?.textContent;
click('fold');await until(()=>caption()==='1.1 Simple');
replace('# Comment.','Formulators P(), a.');
await wait(300);
assert(caption()==='1.1 Simple','A preceding declaration changed the folded caption');
replace('Formulators P(), a.','# Section (First):');
await until(()=>caption()==='2.1 Simple');
return {generated:3,restored:true,folded:caption()};
