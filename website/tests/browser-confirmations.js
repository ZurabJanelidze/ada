// Run with tests/browser.py --confirmations. The bridge uses the real HTTP
// handlers and an isolated D1 fixture. No local draft or receipt survives
// between the edit, publication and update phases.
const select=s=>document.querySelector(s);
const appear=s=>until(()=>select(s));
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const step=Number(window.name||0);
window.name=String(step+1);
const title='Workspace confirmations';
const manuscript=[
  'Theory 1 (Workspace confirmations).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3 (lifting). For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by lifting with a: Q(a). QED.',
  'Theorem 1.5. For any x, if P(x) then P(x).',
  'Let x be such that P(x). Conclude P(x). QED.'
].join('\n');
if(step===0){
  await appear('.cloud-form .cloud-text');
  select('.cloud-form .cloud-text').click();
  await appear('.cloud-form input[name=username]');
  select('[name=username]').value='proof_portability';
  select('[name=password]').value='local fixture password';
  select('.cloud-form .cloud-submit').click();
  await appear('#logout');
  return {step:'account-created',next:'editor/index.html?new=1'};
}
if(step===2||step===4||step===6){
  // Leave the editor first to close the old worker, in-memory maps and DB
  // connections. Credentials live only in the isolated test bridge.
  await appear('.document-list a');
  const next=select('.document-list a').getAttribute('href');
  sessionStorage.clear();
  localStorage.clear();
  for(const {name} of await indexedDB.databases()){
    await new Promise((resolve,reject)=>{
      const deletion=indexedDB.deleteDatabase(name);
      deletion.onsuccess=resolve;
      deletion.onerror=deletion.onblocked=()=>reject(Error('Could not clear '+name));
    });
  }
  assert(!(await indexedDB.databases()).length&&!localStorage.length&&!sessionStorage.length,
    'A local confirmation cache survived');
  return {step:'empty-browser-storage-'+step,next};
}
const publications=[],transfers=[];
const postMessage=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...extra){
  if(packet.id==='confirmed-publication')publications.push({
    reused:packet.confirmations.map(([positions])=>packet.lines[positions[0]]),
    checked:packet.proofGroups.map(([positions])=>packet.lines[positions[0]])
  });
  return postMessage.call(this,packet,...extra);
};
const transport=window.fetch;
window.fetch=async (path,options)=>{
  const response=await transport(path,options);
  if(/\/confirmations(?:\?|$)/.test(path)){
    const result=await response.clone().json();
    transfers.push({method:options?.method||'GET',status:response.status,
      count:result.entries?.length??result.count,error:result.error});
  }
  return response;
};
async function synced(method,count){
  try{
    await until(()=>transfers.some(r=>r.method===method&&(r.status>=400||r.count===count)),12000);
  }catch{throw Error('Missing '+method+' of '+count+' confirmations '+JSON.stringify(transfers))}
  assert(transfers.every(r=>r.status>=200&&r.status<300),
    'Unexpected confirmation response '+JSON.stringify(transfers));
}
if(step!==1){
  await until(()=>window.testEditor?.resume);
  testEditor.resume();
}
await until(()=>window.testEditor?.view&&!select('html[data-editor-loading],#editorSplash'));
assert(select('#proofKernel').value==='65','Unexpected kernel');
if(select('#autoRecheck').getAttribute('aria-checked')==='true')select('#autoRecheck').click();
const {view}=testEditor;
const edit=(from,to,insert)=>view.dispatch({changes:{from,to,insert},userEvent:'input.type'});
if(step===1){
  edit(0,view.state.doc.length,manuscript);
  select('#run').click();
  await until(()=>!testEditor.checking&&testEditor.verdicts.join()==='confirmed,confirmed',30000);

  // A manuscript opened outside the workspace has no draft ID. The only
  // project in this account already has an earlier private revision.
  const {draft:seed}=await ADACloud.api('drafts','POST',{title,raw:manuscript.split('\n')[0]});
  const project=()=>select('.cloud-form select[name=project]');
  const openSave=async()=>{
    select('#workspaceSave').click();
    await until(()=>project()?.querySelector('option[value="'+seed.id+'"]'));
  };
  const typeTitle=value=>{
    const input=select('.cloud-form input[name=title]');
    input.value=value;
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  const nextRevision=()=>project().value===seed.id&&
    select('.cloud-form .cloud-submit').textContent.includes('Save revision '+(seed.revision+1));
  async function checkProject(revision,raw){
    const {drafts}=await ADACloud.api('drafts');
    assert(drafts.length===1&&drafts[0].id===seed.id&&drafts[0].title===title&&drafts[0].revision===revision,
      'Expected one unchanged project name and ID at revision '+revision+' '+JSON.stringify(drafts));
    const {draft}=await ADACloud.api('drafts/'+seed.id+'?snapshot=1');
    assert(draft.raw===raw,'Wrong manuscript in private revision '+revision);
  }
  await openSave();
  typeTitle('Unrelated project');
  assert(!project().value,'Unmatched title should offer a new project');
  typeTitle(title);
  assert(nextRevision(),'Typing an existing title should offer the next revision');
  typeTitle(title+'.ada');
  assert(nextRevision(),'A filename with the .ada extension should match the same project');
  select('.cloud-form button[type=button]').click();
  await appear('#workspaceSave:enabled');
  await checkProject(seed.revision,seed.raw);
  assert(!new URL(location.href).searchParams.has('draft'),'Cancel attached the editor to a project');

  // Select a project deliberately, even though the typed title differs.
  await openSave();
  typeTitle('A different local filename');
  assert(!project().value,'A different filename unexpectedly matched a project');
  project().value=seed.id;
  project().dispatchEvent(new Event('change',{bubbles:true}));
  assert(nextRevision(),'Choosing a project should offer its next revision');
  select('.cloud-form .cloud-submit').click();
  await appear('#workspaceSave:enabled');
  await synced('PUT',2);
  assert(select('#title').value===title&&new URL(location.href).searchParams.get('draft')===seed.id&&
    history.state?.workspaceKey===seed.id,'Save did not attach the existing project and title');
  await checkProject(seed.revision+1,testEditor.saveSource());
  select('#workspaceSave').click();
  await appear('#workspaceSave:enabled');
  await checkProject(seed.revision+2,testEditor.saveSource());
  assert(!publications.length,'Private save ran a publication worker');
  return {step:'saved-two-proofs',next:'../workspace.html'};
}
assert(select('#title').value===title&&testEditor.packets===0,'Draft did not reopen cleanly');
const id=new URL(location.href).searchParams.get('draft');
const snapshot=async()=> (await ADACloud.api('drafts/'+id+'?snapshot=1')).draft;
const raw=(await snapshot()).raw;
const clean=source=>!source.includes('"receipt"')&&!source.includes('confirmedReplay')&&!source.includes('ADA/confirmation');
assert(clean(raw)&&!raw.includes('import ada'),
  'Private certificates leaked into the manuscript');
async function publish(count){
  select('#workspacePublish').click();
  await appear('.cloud-form .cloud-submit:enabled');
  select('.cloud-form .cloud-submit').click();
  await until(()=>select('.cloud-form > a')||select('.cloud-form h2')?.textContent==='Unconfirmed proofs',35000);
  const link=select('.cloud-form > a[href*="publication.html"]');
  assert(link,'Publication failed '+select('.cloud-form')?.innerText+' '+JSON.stringify(transfers));
  const pub=(await ADACloud.api('publications/'+new URL(link.href).searchParams.get('id'))).publication;
  assert(pub.proofStats.confirmed===count&&pub.pythonReady,'Incomplete publication or archive');
  assert(publications.length===1&&testEditor.packets===0,'Unexpected verification pass '+JSON.stringify(publications));
  assert(clean(pub.raw),'Published private certificates');
  await synced('GET',count);
  await synced('PUT',count);
  select('.cloud-form .cloud-submit').click();
  await appear('#workspacePublish:enabled');
  return publications[0];
}
if(step===3){
  assert(view.state.doc.toString().trim()===manuscript,'Saved text changed');
  const proof=view.state.doc.line(8);
  edit(proof.from,proof.to,'Let y be such that P(y). Conclude P(y). QED.');
  const result=await publish(2);
  assert(result.reused.length===1&&result.reused[0]==='Theorem Q(a)'&&result.checked.length===1&&
    result.checked[0].includes('P(x)'), 'Expected one reused theorem and one newly checked proof '+JSON.stringify(result));
  // No manual save. The third proof must be included by proof autosave.
  const before=(await snapshot()).revision;
  transfers.length=0;
  edit(view.state.doc.length,view.state.doc.length,'\nTheorem 1.6. For any x, if Q(x) then Q(x).');
  select('#computeAllProofs').click();
  await until(()=>!testEditor.checking&&select('#workspaceSave').dataset.proofSave==='saved',35000);
  await synced('PUT',3);
  const after=await snapshot();
  assert(after.revision>before&&after.raw.includes('Theorem 1.6.')&&(after.raw.match(/QED\./g)||[]).length===3,
    'Generated proof was not autosaved');
  return {step:'one-reused-one-checked-plus-autosave',next:'../workspace.html'};
}
const fourConfirmed=()=>testEditor.verdicts.join()==='confirmed,confirmed,confirmed,confirmed';
if(step===5){
  edit(0,0,'# Editorial change only.\n');
  const updated=await publish(3);
  assert(updated.reused.length===3&&!updated.checked.length,
    'Unchanged proofs after a browser reset and comment edit '+JSON.stringify(updated));
  // Save a fourth proof *before* checking it, then confirm the already
  // saved text. The new evidence must not require another draft revision.
  transfers.length=0;
  edit(view.state.doc.length,view.state.doc.length,'\nTheorem 1.7. P(a).\nConclude P(a). QED.');
  select('#workspaceSave').click();
  await appear('#workspaceSave:enabled');
  await synced('PUT',3);
  const saved=await snapshot();
  assert(saved.raw.includes('Theorem 1.7.')&&!fourConfirmed(),'Expected one unchecked proof');
  select('#run').click();
  await until(()=>!testEditor.checking&&fourConfirmed(),30000);
  await synced('PUT',4);
  const confirmed=await snapshot();
  assert(confirmed.revision===saved.revision&&confirmed.raw===saved.raw,
    'Confirming saved text rewrote the draft');
  return {step:'all-three-reused-fourth-confirmed-after-save',next:'../workspace.html'};
}
assert(step===7,'Unknown browser state');
await synced('GET',4);
await until(fourConfirmed);
assert(!testEditor.packets&&!publications.length,'Restoring badges rechecked proofs');
return {step:'all-four-badges-restored-without-checking'};
