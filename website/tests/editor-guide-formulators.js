// Run with tools/preview_test.py against public/editor/index.html in a fresh profile.
// A typed space alone should bring up these suggestions.
const get=id=>document.getElementById(id),find=selector=>document.querySelector(selector);
const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
const idle=()=>get('stopCompute').disabled;
await until(()=>find('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();

const library={title:'External',alias:'External',filename:'External.ada',parents:[],inherited:true,
  source:'Theory 1 (External).\nFormulators 1.1. () is finite, Size().\n# Reserve: () is a field'};
const source=[
  '// @imports '+JSON.stringify([library]),
  'Theory 1 (Parent).',
  'Formulators 1.1. GroupLaws(), () connects ().',
  '# Reserve: () is a ring',
  'Theory 2 (Child).',
  'Inherit Theory 1.',
  '# Reserve: () is a group, () acts on ()',
  ''
].join('\n');
const transfer=new DataTransfer(),upload=get('upload');
transfer.items.add(new File([source],'Guide.ada',{type:'text/plain'}));
upload.files=transfer.files;
await upload.onchange({target:upload});
await until(()=>idle()&&find('.cm-content').textContent.includes('is a group'));
const node=find('.cm-content');
const view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const last=()=>view.state.doc.line(view.state.doc.lines);
const choices=()=>[...document.querySelectorAll('.cm-completionLabel')];
const labels=()=>choices().map(el=>el.textContent.trim());
function type(insert,from=view.state.doc.length){
  view.dispatch({changes:{from,to:view.state.doc.length,insert},
    selection:{anchor:from+insert.length},userEvent:'input.type'});
}
async function check(){
  get('run').click();
  await until(idle,30000);
  await wait(100);
}
async function guide(prefix){
  view.focus();
  type(prefix,last().from);
  await wait(100);
  type(' ');
  await wait(350);
  assert(choices().length,'No suggestions after '+prefix);
  return labels();
}
function choose(pattern){
  const item=choices().find(el=>pattern.test(el.textContent.trim()));
  assert(item,'Expected '+pattern+' in '+JSON.stringify(labels()));
  item.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,view:window}));
}

const initial=await guide('Theorem For any H, we have H');
assert(initial.includes('is finite')&&initial.includes('connects'),'Missing declared names before recheck');
assert(idle(),'The writing guide should not start proof checking');
type('',last().from);
await check();
const before=await guide('Theorem For any H, we have H');
assert(before.includes('connects'),'Missing inherited infix '+JSON.stringify(before));
assert(before.includes('is finite'),'Missing imported predicate '+JSON.stringify(before));
assert(!before.some(s=>/is a group|acts on/.test(s)),'A reservation leaked into a theorem');

const head=await guide('Theorem-Definition G');
assert(!head.some(s=>/is a ring|is a field|is finite/.test(s)),'A parent token leaked into the definition head');
choose(/is a group(?:\s*=)?$/);
await wait(150);
assert(/^Theorem-Definition G is a group(?:\s*=)?\s*$/.test(last().text),
  'Reservation completion should preserve the typed input '+last().text);

await until(()=>labels().includes('GroupLaws()'),3000);
const rhs=labels();
assert(rhs.includes('GroupLaws()'),'Missing inherited predicate '+JSON.stringify(rhs));
assert(rhs.includes('G')&&rhs.includes('Size()'),'Missing input or imported function');
assert(!rhs.some(s=>/is a group|acts on/.test(s)),'A reservation leaked into a defining expression');
choose(/^GroupLaws\(\)$/);
assert(last().text.endsWith('= GroupLaws()')&&view.state.selection.main.head===last().to-1,'Move inside first slot');
const pos=view.state.selection.main.head;
view.dispatch({changes:{from:pos,insert:'G'},selection:{anchor:pos+2},userEvent:'input.type'});
type('.');
type('\n');
await check();
await until(()=>find('#editor .proofBadge[data-line="7"]')?.dataset.state==='confirmed');

const after=await guide('Theorem For any H, we have H');
assert(!after.some(s=>s.includes('acts on')),'Unused reservation became available in a theorem');
choose(/is a group$/);
await wait(150);
assert(last().text.trimEnd().endsWith('we have H is a group'),'Unexpected completion '+last().text);
const next=await guide('Theorem-Definition');
assert(next.some(s=>s.includes('acts on'))&&!next.some(s=>/is a group|is a ring/.test(s)),
  'Expected just the remaining local reservation '+JSON.stringify(next));
type('Theorem For any H, if H is a group then H is a group.\n',last().from);
const premise=await guide('Let H be such that H');
assert(premise.includes('is a group')&&premise.includes('is finite'),'Missing predicates in a proof premise');
const conclusion='Let H be such that H is a group. Conclude H ';
type(conclusion+'is a gr',last().from);
// The old list has both predicates until the guide filters the new word.
await until(()=>labels().includes('is a group')&&!labels().includes('is finite'),3000);
await wait(80);
choose(/^is a group$/);
assert(last().text===conclusion+'is a group','Unexpected partial completion '+last().text);
type('Conclude H connects Si',last().from);
await until(()=>labels().includes('Size()'),3000);
await wait(80);
choose(/^Size\(\)$/);
assert(last().text==='Conclude H connects Size()','Failed after inherited operator');
return {reservedHead:true,inheritedPredicate:true,confirmedSuffix:true,scope:true,proof:true,partial:true};
