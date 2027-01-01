// Use tools/preview_test.py with a fresh editor, hosted or standalone.
const get=id=>document.getElementById(id),find=s=>document.querySelector(s);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>get('stopCompute').disabled;
await until(()=>get('proofKernel')&&find('.cm-content')&&idle());
const picker=get('proofKernel'),preference='ada-proof-editor-kernel';
const kernels={'53':get('ada-source').textContent,'54':get('ada-source-v54').textContent,'55':get('ada-source-v55').textContent,'57':get('ada-source-v57').textContent,'58':get('ada-source-v58').textContent,'59':get('ada-source-v59').textContent,'60':get('ada-source-v60').textContent,'61':get('ada-source-v61').textContent,'62':get('ada-source-v62').textContent,'63':get('ada-source-v63').textContent,'64':get('ada-source-v64').textContent,'65':get('ada-source-v65').textContent};
assert(new Set(Object.values(kernels)).size===12&&picker.options.length===12,'Missing or identical kernels');
assert(picker.value==='65'&&!picker.disabled&&picker.closest('#proofOptionsPanel'),'Wrong kernel default or menu');
const choose=(id,value)=>{
  const control=get(id);control.value=value;control.dispatchEvent(new Event('change',{bubbles:true}))
};
const draft=()=>{
  const prefs=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
  return prefs.docs.find(d=>d.id===prefs.current)
};
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const sample=['Theory 1 (Kernels).','Formulators 1.1. P(), Q(), R(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).','Axiom 1.4. For any x, if Q(x) then R(x).','Theorem 1.5. Q(a).'].join('\n');
const input=get('upload'),files=new DataTransfer();
files.items.add(new File([sample],'Kernels.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});
await until(()=>idle()&&find('.proofBadge')?.dataset.state==='missing');
const node=find('.cm-content'),view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const workers=new WeakMap(),seen=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
  if(packet.sources){
    const code=packet.sources['ada.py'];
    workers.set(this,Object.keys(kernels).find(key=>kernels[key]===code))
  }
  if(packet.lines)seen.push({version:workers.get(this),id:packet.id,team:!!packet.cooperate});
  return post.call(this,packet,...args)
};
let download;
const click=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){
  if(this.download.endsWith('.py'))download=fetch(this.href).then(r=>r.text());
  else click.call(this)
};
async function exported(version){
  download=null;get('file').click();
  [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Export Python theory')).click();
  await until(()=>download,20000);
  const py=await download;
  assert(py.includes('# Bundled ada.py v'+version),'Export version missing');
  const b64=Array.from(py.matchAll(/^    b"([A-Za-z0-9+/=]+)"$/gm),m=>m[1]).join('');
  const packed=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const raw=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate'));
  assert(await new Response(raw).text()===kernels[version],'Wrong embedded runtime for '+version);
  get('about').click();
  assert(get('body').textContent.includes('ADA '+version+' by'),'About shows wrong kernel');
  download=null;
  [...document.querySelectorAll('#body button')].find(b=>b.textContent==='Download ada.py').click();
  assert(await download===kernels[version],'About supplied the wrong ada.py');
  get('close').click()
}
try{
  choose('parallelSearches','2');
  choose('searchEngine','tess');choose('streamEngine2','tess');
  choose('proofKernel','59');
  assert(get('searchEngine').value==='leo'&&get('streamEngine2').value===''&&
    ['searchEngine','streamEngine2'].every(id=>get(id).querySelector('option[value=tess]').disabled),
    'A pre-v60 kernel offered Tess');
  choose('streamEngine1','cole');
  choose('proofKernel','65');
  assert(['searchEngine','streamEngine2'].every(id=>get(id).value==='tess'&&!get(id).selectedOptions[0].disabled)&&
    get('streamEngine1').value==='cole','Lost an engine preference across kernel switches');
  choose('searchEngine','leo');choose('streamEngine1','');choose('streamEngine2','anna');
  find('.proofBadge').click();
  assert(picker.disabled,'Kernel is unlocked during search');
  choose('proofKernel','53');
  assert(picker.value==='65','Changed kernel during a search');
  await until(idle,50000);
  assert(seen.filter(job=>job.team).length>=2&&seen.every(job=>job.version==='65'),'Search worker mismatch');
  let original=view.state.doc,record=draft().proofs;
  assert(original.toString().includes('QED.')&&draft().proofs.generated.endsWith('1'),'Expected a generated proof');
  await exported('65');
  choose('languageMode','ada');
  await until(()=>find('.explicitExpression'),30000);
  for(const version of ['53','54','55','57','58','59','60','61','62','63','64','65']){
    const start=seen.length;
    choose('proofKernel',version);
    assert(!picker.disabled&&localStorage.getItem(preference)===version,'Kernel preference not saved');
    assert(get('about').textContent.includes('ADA '+version),'Footer mismatch');
    assert(get('copy').disabled,'Old proof output still available');
    await until(()=>find('.explicitExpression'),30000);
    assert(seen.slice(start).some(job=>job.id==='languages'&&job.version===version),'Stale language view');
    choose('languageMode','python');
    await until(()=>find('.pythonProofCode'));
    assert(find('.pythonProofCode').textContent.includes('import ada'),'Python commands unavailable');
    choose('languageMode','source');
    assert(view.state.doc===original&&draft().proofs.generated===record.generated&&
      JSON.stringify(draft().proofs.strategies)===JSON.stringify(record.strategies),'Kernel choice changed the proof');
    const state=version==='54'?'confirmed':'review';
    const badges=[...document.querySelectorAll('#editor .proofBadge')];
    assert(badges.length&&badges.every(b=>b.dataset.state===state),'Wrong verdict after switching to v'+version);
    get('run').click();assert(picker.disabled,'Kernel unlocked during verification');
    await until(idle,30000);
    assert(seen.slice(start).some(job=>typeof job.id==='number')&&seen.slice(start).every(job=>job.version===version),
      'Unexpected worker kernel '+JSON.stringify(seen.slice(start)));
    assert(view.state.doc===original&&draft().proofs.codes.endsWith('c')&&draft().proofs.generated.endsWith('1'),
      'Proof or badge changed on replay');
    assert(!!draft().proofs.checkContext===['55','57','58','59','60','61','62','63','64','65'].includes(version),'Missing kernel context');
    await exported(version);
    // The first proof is already checked. Generate another one from that
    // prefix, then switch again while the current worker has a warm cache.
    const next=version==='53'?'Theorem 1.6. R(a).':version==='54'?'Theorem 1.7. Q(a) and R(a).':
      version==='55'?'Theorem 1.8. R(a) and Q(a).':
      version==='57'?'Theorem 1.9. Q(a) and P(a).':
      version==='58'?'Theorem 1.10. P(a) and R(a).':
      version==='59'?'Theorem 1.11. R(a) and P(a).':
      version==='60'?'Theorem 1.12. P(a) and Q(a).':
      version==='61'?'Theorem 1.13. R(a) and P(a) and Q(a).':
      version==='62'?'Theorem 1.14. P(a) and Q(a) and R(a).':
      version==='63'?'Theorem 1.15. Q(a) and P(a) and R(a).':
      version==='64'?'Theorem 1.16. R(a) and Q(a) and P(a).':'Theorem 1.17. Q(a) and R(a) and P(a).';
    view.dispatch({changes:{from:original.length,insert:'\n'+next},userEvent:'input.type'});
    const lastBadge=()=>[...document.querySelectorAll('#editor .proofBadge')].at(-1);
    // A fresh claim is unchecked until the first pass. Either state
    // must expose the search action, even after switching kernels.
    await until(()=>lastBadge()?.textContent.includes('Find proof')&&idle());
    const warm=seen.length;
    lastBadge().click();
    await until(()=>seen.length>warm&&idle(),40000);
    assert(lastBadge().dataset.state==='confirmed'&&seen.slice(warm).every(job=>job.version===version),
      'Generation with a warm cache used a previous kernel');
    assert(view.state.doc.toString().startsWith(original.toString())&&draft().proofs.generated.endsWith('11'),
      'Previous generated proof was lost');
    original=view.state.doc;record=draft().proofs;
    choose('languageMode','ada');await until(()=>find('.explicitExpression'),30000)
  }
  choose('languageMode','source');
  get('proofOptions').click();
  const bounds=picker.getBoundingClientRect();
  assert(bounds.width&&bounds.left>=0&&bounds.right<=innerWidth,'Clipped kernel control');
  return {versions:picker.options.length,workerJobs:seen.length,checked:draft().proofs.codes,width:innerWidth}
}finally{
  Worker.prototype.postMessage=post;
  HTMLAnchorElement.prototype.click=click
}
