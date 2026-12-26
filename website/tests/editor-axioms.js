// Run with tools/preview_test.py in a fresh hosted or standalone editor.
const find=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const click=id=>find('#'+id).click(),idle=()=>find('#stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function editor(){
  const node=find('.cm-content');
  return node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view
}
const source=()=>editor().state.doc.toString();
const panels=()=>all('#editor section.axiomOverview:not([hidden])');
const stamps=()=>panels().map(panel=>Array.from(panel.querySelectorAll('[data-axiom]'),n=>n.dataset.axiom).join()).join('|');
const item=stamp=>find('#editor .axiomOverview [data-axiom="'+stamp+'"]');
async function open(name,lines,options={}){
  const body=lines.join('\n'),settings={enabled:false,entries:[],definitionParagraphs:true,...options};
  const raw='// @displays v1 '+JSON.stringify(settings)+'\n'+body;
  const input=find('#upload'),dt=new DataTransfer();
  dt.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
  input.files=dt.files;
  await input.onchange({target:input});await until(idle);
  assert(source()===body,'Unexpected initial source '+source())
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
    all('#pop button').find(b=>b.textContent.includes('Download source')).click();
    await until(()=>pending);
    return await pending
  }finally{HTMLAnchorElement.prototype.click=original}
}
async function show(on){
  const menu=find('#viewMenu'),toggle=find('#axiomsFirst');
  if(menu.getAttribute('aria-expanded')!=='true')menu.click();
  assert(find('#viewMenuPanel').contains(toggle)&&toggle.offsetWidth&&toggle.getAttribute('role')==='switch',
    'Axioms switch missing from View');
  if(toggle.getAttribute('aria-checked')!==String(on))toggle.click();
  await until(()=>toggle.getAttribute('aria-checked')===String(on)&&!!panels().length===on);
  if(menu.getAttribute('aria-expanded')==='true')menu.click()
}
await until(()=>find('.cm-content')&&find('#viewMenu')&&idle());
for(const id of ['autoRecheck','insertSteps'])if(find('#'+id).getAttribute('aria-checked')==='true')click(id);
const lines=[
  'Theory 12 (Axioms).',
  '# Section (First):',
  '## Subsection (Premises):',
  'Formulators 12.1. P(), Q(), a.',
  'Axiom 12.2 (seed). P(a).',
  'Theorem 12.3. For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). QED.',
  '# Section (Second):',
  '## Subsection (Names):',
  '# Axiom in a comment.',
  'Theorem-Definition 12.4. Test(x) = P(x).',
  'Introduce Test(x) = P(x). QED.',
  'Axiom-Definition 12.5. Mark(x) = Q(x).',
  'Axiom 12.6. For any x, if P(x) then Q(x).'
];
await open('Axioms',lines);
assert(!panels().length&&find('#axiomsFirst')?.getAttribute('aria-checked')==='false','Expected normal view initially');
click('run');await until(idle,30000);
const badge=()=>find('#editor .proofBadge[data-line="6"]');
await until(()=>badge()?.dataset.state==='confirmed');
const doc=editor().state.doc,raw=await download();
const folds=()=>all('.ada-gutter button.collapse[aria-expanded="false"]').map(b=>b.getAttribute('aria-label')).join('|');
click('fold');await until(()=>!badge()&&folds().includes('Second'));
const collapsed=folds();
assert(collapsed.includes('First')&&find('#undo').disabled,'Expected two collapsed sections and a clean history');
let checks=0;
const post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
  if(typeof packet.id==='number'&&packet.lines)checks++;
  return post.call(this,packet,...args)
};
try{
  await show(true);
  assert(stamps()==='12.2,12.5,12.6','Missing or misplaced axioms '+stamps());
  const overview=panels()[0],heading=find('#editor .cm-line');
  assert(heading.textContent.includes('Theory')&&heading.compareDocumentPosition(overview)&Node.DOCUMENT_POSITION_FOLLOWING,
    'Overview before the theory heading');
  assert(overview.compareDocumentPosition(find('#editor .clusterHeader'))&Node.DOCUMENT_POSITION_FOLLOWING,
    'Overview below the first section');
  assert(!overview.isContentEditable&&item('12.2').textContent.includes('seed')&&item('12.5').textContent.includes('Mark(x)'),
    'Missing read-only statement text');
  assert(editor().state.doc===doc&&folds()===collapsed&&await download()===raw,
    'Toggling the overview altered the source, folds or saved proof information');
  await show(false);
  assert(!checks&&idle()&&folds()===collapsed&&find('#undo').disabled&&editor().state.doc===doc,
    'Restoring manuscript order changed history, folds or proof checks');
  await show(true);
  click('renderAll');await until(()=>item('12.2')?.querySelector('.visualFormula'));
  click('renderAll');await until(()=>item('12.2')?.textContent.includes('P(a)'));
  item('12.2').querySelector('button.axiomJump').click();
  await until(()=>badge()?.dataset.state==='confirmed');
  const state=editor().state;
  assert(state.doc.lineAt(state.selection.main.head).number===5&&editor().hasFocus&&folds().includes('Second'),
    'Jump failed to reveal only the selected source path');
  assert(!checks&&state.doc===doc&&source()===lines.join('\n'),'Jump or view change modified the document or restarted checking');
  const from=source().indexOf('seed');
  editor().dispatch({changes:{from,to:from+4,insert:'premise'},userEvent:'input.type'});
  await until(()=>item('12.2')?.textContent.includes('premise'));
  await show(false);click('undo');
  await until(()=>source()===lines.join('\n'));
  assert(find('#undo').disabled,'A view toggle added an undo step')
}finally{Worker.prototype.postMessage=post}

// Each chapter keeps its own list. Visible section numbering is independent
// of the canonical stamps used to find the editable lines.
const chapters=[
  'Theory 12 (One).','# Section (First):','## Subsection (Simple):',
  'Formulators 12.1. P(), a.','Axiom 12.2. P(a).',
  'Theory 13 (Two).','# Section (Next):','## Subsection (More):',
  'Formulators 13.1. R(), b.','Axiom-Definition 13.2. Test(x) = R(x).','Axiom 13.3. R(b).'
];
await open('Chapters',chapters,{showTheoryNumbers:false,numberSections:true,numberSubsections:true,nestItemNumbers:true});
await show(true);
assert(stamps()==='12.2|13.2,13.3','Lists crossed theory boundaries '+stamps());
assert(item('12.2').textContent.includes('1.1.2')&&item('13.3').textContent.includes('1.1.3'),
  'Overview ignored display numbering');
assert(source()===chapters.join('\n'),'Chapter source was renumbered');
return {chapters:stamps(),checks,downloadUnchanged:true};
