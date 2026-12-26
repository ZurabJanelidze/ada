// Run with tests/editor_inheritance.py. The fixture supplies only the catalogue.
const get=id=>document.getElementById(id),find=s=>document.querySelector(s);
const idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
function draft(){
  const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return store.docs.find(d=>d.id===store.current)
}
async function open(text,name){
  const dt=new DataTransfer(),input=get('upload');
  dt.items.add(new File([text],name+'.ada',{type:'text/plain'}));
  input.files=dt.files;
  await input.onchange({target:input});
  await until(()=>idle()&&draft()?.source?.includes('Theorem 2.1. Q(a).'))
}
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
  if(get(id).getAttribute('aria-checked')==='true')get(id).click()
}
const {first,second,sibling}=JSON.parse(get('library-editions').textContent);
// A newly created draft can have no imports property at all. The guard
// against simultaneous changes must not reject the very first inheritance.
get('importFolder').click();
const initial='.editionChoice input[value="second"]:enabled';
await until(()=>find(initial));
find(initial).click();find('.editionFoot .primary').click();
await until(()=>!get('dialog').open&&draft().imports?.[0]?.publicationId==='second');
const parent={title:first.title,filename:'Earlier.ada',alias:'Earlier',inherited:true,
  publicationId:first.id,parents:[],source:first.raw};
const source=[
  '// @imports '+JSON.stringify([parent]),
  'Theory 2 (Child).','Theorem 2.1. Q(a).',
  'Theorem 2.2. For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). QED.'
].join('\n');
await open(source,'Original');
get('computeAllProofs').click();await until(idle,30000);
const before=draft(),original=before.source;
function expect(stage,codes,generated){
  const p=draft().proofs;
  assert(p?.codes===codes&&p.generated===generated,
    stage+' expected '+codes+' '+generated+', got '+p?.codes+' '+p?.generated)
}
assert(original.includes('Earlier.lifting'),'Expected a generated proof citing the named inherited rule');
expect('Generated','-cc','-10');
const observed=JSON.stringify(before.proofs.strategies);
assert(before.proofs.strategies?.length===1,'Missing search method in the original');
function sameMethod(){
  assert(JSON.stringify(draft().proofs.strategies)===observed,'Changing the inherited reference lost the method')
}
get('importFolder').click();
[...document.querySelectorAll('.inheritLine button')].find(b=>b.textContent.includes('Change edition')).click();
const next='.editionChoice input[value="second"]:enabled';
await until(()=>find(next));
assert(!find('.editionChoice input[value="other"]'),'A pinned citation can only change within its history');
find(next).click();find('.editionFoot .primary').click();
await until(()=>!get('dialog').open&&idle()&&draft().imports[0].publicationId==='second');
const after=draft();
assert(after.source===original,'Changing the parent edited the local proof');
assert(after.proofs.context!==before.proofs.context&&after.proofs.keys[1]!==before.proofs.keys[1],
  'The fixture did not move the inherited citation');
expect('Updated','-rr','-10');sameMethod();

async function downloadSource(){
  let download;
  const click=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))download=fetch(this.href).then(r=>r.text());
    else click.call(this)
  };
  try{
    get('file').click();
    [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
    await until(()=>download);
    return await download
  }finally{HTMLAnchorElement.prototype.click=click}
}
// Cross a real file boundary before rechecking. Only authorship should persist.
const downloaded=await downloadSource();
await open(downloaded,'Reopened');
expect('Reopened','-rr','-10');sameMethod();
// Replacing a saved import outside the editor also changes the context.
// The old confirmed codes and edges may never be restored from this file.
const external=downloaded.replace(/^\/\/ @proofs v1 .*$/m,'// @proofs v1 '+JSON.stringify(before.proofs));
await open(external,'External');
expect('External','-rr','-10');sameMethod();
assert(!draft().proofs.edges.length,'Inherited stale dependency edges');
await open(external.replace(' QED.',' Conclude Q(a). QED.'),'External edit');
expect('External edit','-rr','-00');
await open(downloaded,'Return to unchanged source');
get('run').click();await until(idle,30000);
expect('Rechecked','-cc','-10');sameMethod();

// A genuine manual change still revokes only the edited proof's attribution.
const content=find('.cm-content');
const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
const from=original.indexOf(' QED.');
view.dispatch({changes:{from,insert:' Conclude Q(a).'},userEvent:'input.type'});
await until(()=>draft().source===view.state.doc.toString()&&idle());
expect('Edited','-rc','-00');
assert(!draft().proofs.strategies?.length,'Editing a generated proof kept its old method');
get('run').click();await until(idle,30000);
expect('Rechecked edited proof','-cc','-00');

// A file without an edition ID may contain the exact text of an older
// publication, or a local variant. Never choose a citation by its title.
for(const exact of [true,false]){
  const saved={...parent,alias:'OriginalAlias',publicationId:undefined,
    source:exact?parent.source:parent.source+'\n# Local variant.'};
  await open(source.replace(JSON.stringify([parent]),JSON.stringify([saved])),exact?'Unpinned':'Local');
  get('importFolder').click();
  [...document.querySelectorAll('.inheritLine button')].find(b=>b.textContent.includes('Change edition')).click();
  await until(()=>find(next));
  const older=find('.editionChoice input[value="first"]:enabled');
  assert(!!older===exact,'An older edition is available only to a matching snapshot');
  assert(find('.editionChoice input[value="other"]:enabled')&&!find('.editionChoice input:checked')&&
    find('.editionFoot .primary').disabled,'A namesake was preselected');
  assert(find('.editionIntro').textContent.includes('Recheck the proofs'),'No warning about replacing the snapshot');
  (exact?older:find(next)).click();find('.editionFoot .primary').click();
  await until(()=>!get('dialog').open&&idle()&&draft().imports[0].publicationId===(exact?'first':'second'));
  assert(draft().imports.length===1&&draft().imports[0].alias==='OriginalAlias','Replacement lost the citation prefix')
}

// Both siblings are valid against Earlier v1. Only one proof still works
// with the changed axiom in the draft's v2. Use a distinct local prefix.
const current={...parent,publicationId:second.id,source:second.raw,alias:'Pinned'};
const child=[
  '// @imports '+JSON.stringify([current]),
  'Theory 2 (Shared prerequisite).','Theorem 2.1. Q(a).',
  'Conclude by Pinned.lifting with a: Q(a). QED.'
].join('\n');
await open(child,'Pinned');
get('run').click();await until(idle,30000);
expect('Before adaptation','-c','-0');
const pinned=draft();
async function trySibling(id){
  get('importFolder').click();
  [...document.querySelectorAll('.importFoot button')].find(b=>b.textContent.includes('Inherit another')).click();
  const selector='.editionChoice input[value="'+id+'"]';
  await until(()=>find(selector));
  const option=find(selector);
  assert(!option.disabled,'Shared prerequisite disabled '+id+' before checking');
  option.click();
  const submit=find('.editionFoot .primary');
  assert(!submit.disabled&&submit.textContent.trim()==='Check and inherit','Missing checked inheritance action');
  submit.click();
  await until(()=>!get('dialog').open||(!find('.editionSearch')?.disabled&&find('.editionAlert')?.textContent.trim()),30000)
}
await trySibling('incompatible');
assert(get('dialog').open&&find('.editionAlert').textContent.trim(),'Accepted a proof that needs a changed axiom');
assert(JSON.stringify(draft().imports)===JSON.stringify(pinned.imports)&&draft().source===pinned.source,
  'Failed adaptation modified the saved draft');
expect('Rejected adaptation','-c','-0');
find('.editionFoot button').click();
await trySibling('sibling');
assert(!get('dialog').open,'Compatible import failed '+find('.editionAlert')?.textContent);
await until(()=>idle()&&draft().imports.length===2);
function expectBinding(){
  const {imports,source}=draft(),[base,adapted]=imports;
  assert(source===pinned.source&&imports.length===2&&base.publicationId==='second'&&
    base.alias==='Pinned'&&base.source===second.raw,'Changed the existing citation or manuscript');
  assert(adapted.publicationId==='sibling'&&adapted.source===sibling.raw.slice(sibling.raw.indexOf('\n')+1),
    'The inherited manuscript lost its identity or was rewritten');
  assert(adapted.parents.join()==='Pinned'&&adapted.boundAncestors?.join()==='first',
    'Lost the local prefix or original published ancestry')
}
expectBinding();
const roundTrip=await downloadSource();
await open(child,'Without sibling');
assert(draft().imports.length===1,'Did not leave the adapted draft');
await open(roundTrip,'Reopened adaptation');
expectBinding();
get('run').click();await until(idle,30000);
expect('Rechecked adaptation','-c','-0');
return {moved:true,reopened:true,rechecked:true,edited:true,unlinked:true,adapted:true,rejected:true};
