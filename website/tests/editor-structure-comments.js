// Run with tools/preview_test.py on the hosted editor. Count requests to
// the isolated structure worker, independently of the proof checker.
const q=selector=>document.querySelector(selector);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const read=()=>window.adaCurrentStructure();
const ready=async()=>{await until(()=>read(),30000);return read()};
await until(()=>q('.cm-content')&&q('#stopCompute').disabled&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const lines=[
  'Theory 1 (Comments).','Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  '# First note.','Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).','Conclude as in Theorem 1.4. QED.'
];
const send=Worker.prototype.postMessage;
let scans=0;
Worker.prototype.postMessage=function(packet,...args){
  if(packet.id==='structure')scans++;
  return send.call(this,packet,...args)
};
try{
  const input=q('#upload'),transfer=new DataTransfer();
  transfer.items.add(new File([lines.join('\n')],'Comments.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
  const original=await ready(),grades=record=>record.structureLines.filter(Boolean);
  assert(scans>0&&original.saturationBadge&&grades(original).length===8,'Missing initial inspection');
  scans=0;
  const edit=(from,to,insert)=>view.dispatch({changes:{from,to,insert},userEvent:'input.type'});
  const check=async()=>{
    const record=await ready();
    assert(scans===0,'A prose edit recomputed the proofs');
    assert(record.source===view.state.doc.toString()&&record.structureLines.length===view.state.doc.lines,
      'Stale structure line addresses');
    assert(record.saturationBadge===original.saturationBadge&&
      JSON.stringify(grades(record))===JSON.stringify(grades(original)),'A grade moved to a different command');
    for(const [i,grade] of record.structureLines.entries())
      assert(!!grade===!/^\s*(?:#|$)/.test(view.state.doc.line(i+1).text),'Misplaced line grade '+(i+1))
  };
  const note=view.state.doc.line(5);
  edit(note.from,note.to,'# Revised note.');
  await check();
  const at=view.state.doc.line(6).from;
  edit(at,at,'\n# Before the result.\n');
  await check();
  edit(at,view.state.doc.line(8).from,'');
  await check();
  const proof=view.state.doc.line(9);
  edit(proof.from,proof.to,'Conclude by Axiom 1.3 with a: Q(a). QED.');
  assert(!read(),'Reused a report after editing a proof');
  await ready();
  assert(scans===1,'Changed proof should trigger fresh inspection');
  const kernel=q('#proofKernel');
  kernel.value='59';kernel.dispatchEvent(new Event('change',{bubbles:true}));
  const switched=await ready();
  assert(switched.saturationKernel==='59'&&scans===2,'Reused a report from another kernel');
  return {comments:3,scans,proof:true,kernel:true}
}finally{Worker.prototype.postMessage=send}
