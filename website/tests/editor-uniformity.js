// Exercise tools/preview_test.py in a fresh, offline browser profile.
const id=name=>document.getElementById(name),find=s=>document.querySelector(s);
const assert=(ok,text)=>{if(!ok)throw Error(text)};
const idle=()=>id('stopCompute').disabled;
const active=name=>id(name).getAttribute('aria-checked')==='true';
const badge=()=>find('#editor .proofBadge[data-line="6"]');
const numbered=()=>Number(id('nextNonuniform').querySelector('.uniformCount').textContent);
const selected=()=>view.state.doc.lineAt(view.state.selection.main.head).number;
const packets=[],post=Worker.prototype.postMessage;
await until(()=>find('.cm-content')&&idle());
assert(active('uniformSearch'),'Default search must be uniform');
if(active('autoRecheck'))id('autoRecheck').click();
const open=async source=>{
  const files=new DataTransfer(),input=id('upload');
  files.items.add(new File([source],'Uniformity.ada',{type:'text/plain'}));
  input.files=files.files;
  await input.onchange({target:input});
  await until(()=>idle()&&badge());
  const e=find('.cm-content');
  return e.cmView?.view||e.cmView?.rootView?.view||e.cmTile?.root?.view
};
const source=[
  'Theory 1 (Uniformity).',
  'Formulators 1.1. Small(), M(,), P(), a.',
  '# Section (Inner):',
  'Axiom 1.2. For any F(), x, if Small(F()) then F(x).',
  'Axiom 1.3. M(P(),P(a)).',
  'Lemma 1.4. M(P(),P(a)).',
  '# End Section'
].join('\n');
let view=await open(source);
Worker.prototype.postMessage=function(packet,...rest){
  if(typeof packet.id==='number'&&packet.lines)packets.push(packet);
  return post.call(this,packet,...rest)
};
async function act(button){
  packets.length=0;
  button.click();
  await until(()=>packets.length&&idle(),20000);
  await wait(75)
}
try{
  await act(badge());
  assert(packets[0].uniformSearch&&badge().dataset.state==='missing'&&view.state.doc.toString()===source,
    'Strict search accepted a non-uniform goal');
  assert(id('checkStatus').textContent.includes('Non-uniform'),'No explanation for blocked goal');
  id('uniformSearch').click();
  assert(!active('uniformSearch')&&localStorage.getItem('ada-proof-editor-uniform-search')==='false',
    'Preference not saved');
  await act(badge());
  assert(packets.every(p=>p.uniformSearch===false)&&badge().dataset.state==='confirmed',
    'Relaxed search could not retry the same request');
  const generated=view.state.doc.toString();
  assert(generated.includes('Conclude')&&numbered()===4,'Warnings missing from relaxed proof');
  assert(find('#steps .uniformityWarning')?.textContent.includes('empty and filled'),'Proof output lacks details');
  id('uniformSearch').click();
  await act(id('checkUniformity'));
  const scan=packets[0];
  assert(packets.length===1&&scan.uniformSearch&&scan.seconds===0&&!scan.searchLines.length&&
    scan.local.first===0&&!scan.local.restore.length&&!scan.deferProofLines,'Scan searched or skipped proofs');
  assert(id('dialog').open&&id('dialog').innerText.includes('Step 7.1')&&
    badge().dataset.state==='confirmed'&&view.state.doc.toString()===generated,'Scan altered a confirmed proof');
  id('close').click();

  // Re-open the written text. Scan before checking any proof in the new tab.
  view=await open(generated);
  const before=badge().dataset.state;
  id('fold').click();
  await until(()=>!badge());
  await act(id('checkUniformity'));
  assert(numbered()===4&&find('#editor .uniformAlert')&&id('dialog').querySelectorAll('.uniformCard').length===4,
    'Folded proofs missing from report');
  assert(id('dialog').innerText.includes('F()')&&id('dialog').innerText.includes('P()'),'No formulator names');
  id('dialog').querySelector('.uniformCard button').click();
  await until(()=>badge());
  assert(selected()===4&&badge().dataset.state===before,'Report failed to reveal the first warning or changed a verdict');
  for(const n of [5,6,7,4]){
    id('nextNonuniform').click();
    assert(selected()===n,'Incorrect warning navigation to '+n)
  }
  find('#editor .uniformAlert').click();
  assert(id('dialog').open&&id('dialog').innerText.includes('empty and filled'),'Missing gutter explanation');
  id('close').click();
  assert(view.state.doc.toString()===generated&&packets.length===1,'Navigation checked or modified the document');
  return {strict:true,relaxed:true,detected:numbered(),folds:true,readOnly:true}
}finally{Worker.prototype.postMessage=post}
