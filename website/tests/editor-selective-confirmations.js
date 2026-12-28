// Run with tools/preview_test.py. The chain 1.4 -> 1.5 -> 1.7 -> 1.9
// crosses two unrelated results, one asserting the same formula.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const auto=enabled=>{if(q('#autoRecheck').getAttribute('aria-checked')!==String(enabled))q('#autoRecheck').click()};
auto(false);
if(q('#insertSteps').getAttribute('aria-checked')==='true')q('#insertSteps').click();
q('#limit').value=0;q('#limit').dispatchEvent(new Event('change',{bubbles:true}));
const lines=[
  'Theory 1 (Selective).',
  'Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.5. Q(a).',
  'Conclude as in Theorem 1.4. QED.',
  'Theorem 1.6. P(a).',
  'Conclude as in Axiom 1.2. QED.',
  'Theorem 1.7. Q(a).',
  'Conclude as in Theorem 1.5. QED.',
  'Theorem 1.8. Q(a).',
  'Conclude by Axiom 1.3 with a: Q(a). QED.',
  'Theorem 1.9. Q(a).',
  'Conclude as in Theorem 1.7. QED.'
];
const input=q('#upload'),transfer=new DataTransfer();
transfer.items.add(new File([lines.join('\n')],'Selective.ada',{type:'text/plain'}));
input.files=transfer.files;await input.onchange({target:input});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const states=()=>all('#editor .proofBadge').map(node=>node.dataset.state);
function edit(n,insert){
  const line=view.state.doc.line(n);
  view.dispatch({changes:{from:line.from,to:line.to,insert},userEvent:'input.type'})
}
const packets=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(p,...args){
  if(typeof p.id==='number'&&p.lines)packets.push(p);
  return post.call(this,p,...args)
};
try{
  const logs=[];
  function snap(stage){
    logs.push({stage,states:states(),packets:packets.splice(0).map(p=>({keys:Object.keys(p),lines:p.lines,
      numbers:p.numbers,groups:p.proofGroups,restore:p.restore,local:p.local})),status:q('#checkStatus').textContent})
  }
  q('#run').click();await until(idle,30000);await wait(150);snap('all');
  edit(8,'Conclude as in Theorem 1.4. Conclude as in Theorem 1.4. QED.');
  await wait(400);snap('edit proof');
  q('#checkEdit').click();await until(idle,30000);await wait(150);snap('proof');
  edit(7,'Theorem 1.5. P(a).');
  await wait(400);snap('edit claim');
  q('#checkEdit').click();await until(idle,30000);await wait(150);snap('claim');
  return logs
}finally{Worker.prototype.postMessage=post}
