// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// Start without a checked baseline, as on a fresh Basic Logic upload.
const find=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>find('#stopCompute').disabled;
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','insertSteps']){
  const button=find('#'+id);
  if(button.getAttribute('aria-checked')!=='true')button.click();
}
const post=Worker.prototype.postMessage;
let reject=false,attempts=0;
const passes=[],labels=[];
Worker.prototype.postMessage=function(packet,...args){
  if(typeof packet.id==='number'&&packet.proofGroups){
    passes.push(packet.proofGroups.length);
    labels.push(find('.proofProgress').textContent);
    // Fail only the rendered paragraph. The compact proof is checked normally.
    if(reject&&passes.length>=3){
      const i=packet.lines.findIndex(s=>/^Conclude [\p{L}][\p{L}\p{N}']*\(\p{L}[\p{L}\p{N}']*\)$/u.test(s));
      if(i>=0){
        attempts++;
        const lines=packet.lines.slice();
        lines[i]=lines[i].replace(/\([^()]*\)$/,'(unboundInput)');
        packet={...packet,lines};
      }
    }
  }
  return post.call(this,packet,...args);
};
const first='Theorem (reflexivity of equality) 1.1. For any x we have x = x.';
const proof='Let x be arbitrary. Let F() be such that F(x). Conclude F(x). We have shown x = x. We have shown that for any x, we have x = x. QED.';
const rest=[
  'Theorem (symmetry of equality) 1.2. For any x, y if x = y then y = x.',
  '[1.2.1] Let x, y be such that x = y. Let F() be such that F(y). Assume F(x). Conclude F(x). We have shown that if F(x) then F(x).',
  '[1.2.6] Conclude by [1.2.1]#3 with (F() implies F(x)): if F(y) then F(x). Conclude by [1.2.6]: F(x). We have shown y = x. We have shown that for any x, y, if x = y then y = x. QED.'
].join('\n');
async function regenerate(fail){
  reject=fail;
  const transfer=new DataTransfer(),input=find('#upload');
  const text=['Theory 1 (Basic Logic).',first,proof,rest].join('\n');
  transfer.items.add(new File([text],fail?'Fallback.ada':'Logic.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(idle);
  const content=find('.cm-content');
  const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
  const from=view.state.doc.line(2).to-1;
  passes.length=labels.length=0;
  view.dispatch({changes:{from,to:view.state.doc.line(3).to},userEvent:'delete.selection'});
  view.dispatch({changes:{from,insert:'.'},userEvent:'input.type'});
  await until(()=>passes.length>3||passes.length>=3&&idle(),30000);
  assert(passes.join()==='2,1,1','Unexpected proof checks '+passes);
  assert(labels[1].includes('Proof search')&&labels[2].includes('Written proof'),'Missing stages '+labels);
  // Either binder can be fresh. Check every use in the generated paragraph
  // and require the original wording of the theorem and all following lines.
  let written='The proof is easy.';
  if(!fail){
    const match=view.state.doc.line(3).text.match(/^Let (\p{L}[\p{L}\p{N}']*) be arbitrary\. Let (\p{L}[\p{L}\p{N}']*)\(\) be such that/u);
    assert(match,'No binders in the regenerated proof');
    const [,variable,predicate]=match;
    written=proof.replaceAll('x',variable).replaceAll('F(',predicate+'(');
    if(variable!=='x')written=written.replace('QED.','Conclude for any x, we have x = x. QED.');
  }
  const expected=text.replace(proof,written);
  assert(view.state.doc.toString()===expected,'Unexpected insertion '+view.state.doc);
  assert(find('#banner').innerText.includes('2 of 2 proofs verified'),'Unverified result '+find('#banner').innerText);
}
try{
  await regenerate(false);
  await regenerate(true);
  assert(attempts===1,'Rejected transcription attempted '+attempts+' times');
  return {passes,attempts};
}finally{
  Worker.prototype.postMessage=post;
}
