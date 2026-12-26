// Run with tools/preview_test.py against public/editor/index.html in a fresh profile.
const get=id=>document.getElementById(id),find=selector=>document.querySelector(selector);
const assert=(ok,reason)=>{if(!ok)throw Error(reason)};
const idle=()=>get('stopCompute').disabled;
await until(()=>find('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();

const source=[
  'Theory 1 (Other).',
  'Formulators 1.1. a.',
  '# Reserve: () is local',
  'Theory 2 (Reservations).',
  'Formulators 2.1. P().',
  '\tReserve: () is a group, () acts on ()'
].join('\n');
const transfer=new DataTransfer(),upload=get('upload');
transfer.items.add(new File([source],'Reservations.ada',{type:'text/plain'}));
upload.files=transfer.files;
await upload.onchange({target:upload});
await until(()=>idle()&&find('.cm-content').textContent.includes('is a group'));
const node=find('.cm-content');
const view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const group='[] is a group',action='[] acts on []',local='[] is local';
function items(){return [...document.querySelectorAll('.fcList .fcItem')]}
function expect(token,...groups){
  const actual=items().filter(b=>b.dataset.token===token).map(b=>b.dataset.group);
  assert(JSON.stringify(actual)===JSON.stringify(groups),
    token+' expected '+JSON.stringify(groups)+' in '+JSON.stringify(items().map(b=>[b.dataset.token,b.dataset.group])));
}
function open(){
  get('formulators').click();
  assert(get('dialog').open&&get('fcTheory').value==='2','Expected the catalogue for theory 2');
}
async function dismiss(){
  get('close').click();
  await until(()=>idle()&&!get('dialog').classList.contains('fcDialog'));
}
function input(id,value){
  const field=get(id);
  field.value=value;
  field.dispatchEvent(new Event('input'));
}
function selectGroup(){
  const item=items().find(b=>b.dataset.token===group);
  item.click();
  return item.querySelector('.fcRef').textContent;
}
view.dispatch({selection:{anchor:view.state.doc.line(6).to}});
open();
expect(group,'unpinned');
expect(action,'unpinned');
expect(local);
input('fcSearch','() is a group');
expect(group,'unpinned');
assert(items().length===1,'Search should show only the reserved group pattern');
assert(selectGroup()==='Reserved'&&!get('fcRename'),'Reservation should show its status and no pin actions');
const explanation='The group laws hold.',template='$\\mathrm{Group}(#1)$';
input('fcExplanation',explanation);
get('fcAdd').click();
input('fcTex',template);
get('fcApply').click();
expect(group,'unpinned');
const theory=get('fcTheory');
theory.value='1';
theory.dispatchEvent(new Event('change'));
expect(local,'unpinned');
expect(group);
expect(action);
await dismiss();

function append(insert){
  const from=view.state.doc.length;
  view.dispatch({changes:{from,insert},selection:{anchor:from+insert.length},userEvent:'input.type'});
}
append('\nTheorem-Definition G is a group = P(G)');
append('.');
open();
expect(group,'unpinned');
await dismiss();
get('run').click();
await until(idle,30000);
await until(()=>find('#editor .proofBadge[data-line="7"]')?.dataset.state==='confirmed');
open();
expect(group,'pinned');
expect(action,'unpinned');
expect(local);
assert(selectGroup()==='2.2'&&get('fcRename'),'Expected a declaration reference and pin actions');
assert(get('fcExplanation').value===explanation&&get('fcTex').value===template,'Lost reservation settings');
await dismiss();

// Removing only the proof must clear a previous pin immediately.
const proof=view.state.doc.line(8);
view.dispatch({changes:{from:proof.from,to:proof.to,insert:''}});
open();
expect(group,'unpinned');
await dismiss();
append('Introduce (G) is a group = G. QED.');
get('run').click();
await until(idle,30000);
await until(()=>find('#editor .proofBadge[data-line="7"]')?.dataset.state==='invalid');
open();
expect(group,'unpinned');
expect(action,'unpinned');
return {searchable:true,scoped:true,pinnedOnce:true,unusedStillUnpinned:true,settings:true,missing:true,invalid:true};
