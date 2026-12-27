// Local offscreen editor integration test. Only synthetic one-step examples.
const find=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>find('#stopCompute').disabled;
const preferences=()=>JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
function draft(){
  const prefs=preferences();
  return prefs.docs.find(d=>d.id===prefs.current)
}
const records=()=>draft()?.proofs?.strategies||[];
async function open(text,name){
  const transfer=new DataTransfer(),input=find('#upload');
  transfer.items.add(new File([text],name+'.ada',{type:'text/plain'}));
  input.files=transfer.files;
  await input.onchange({target:input});
  await until(()=>draft()?.source?.includes('Theorem 1.5')&&idle(),40000)
}
await until(()=>find('.cm-content')&&idle(),40000);
const picker=find('#searchEngine');
assert(find('label[for="limit"]').textContent==='Proof search time','Unexpected search time label');
assert(find('#limit').getAttribute('aria-label')==='Proof search time','Unexpected slider description');
assert(picker&&picker.value==='leo'&&!picker.disabled,'Expected Leo on first launch');
assert(Array.from(picker.options,o=>o.text).join()==='Leo v22,Anna v4,Cole v1,Lisa v1,Jake v1,Iris v2,Tess v1','Engine versions must be visible');
for(const id of ['autoRecheck','insertSteps']){
  const toggle=find('#'+id);
  if(toggle.getAttribute('aria-checked')==='true')toggle.click()
}
const sent=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...args){
  if(typeof packet.id==='number'&&packet.lines)sent.push(packet);
  return post.call(this,packet,...args)
};
function pick(name){
  assert(!picker.disabled,'Unexpected lock');
  const before=JSON.stringify(draft()),count=sent.length;
  picker.value=name;
  picker.dispatchEvent(new Event('change',{bubbles:true}));
  assert(preferences().searchEngine===name,'Choice not saved');
  assert(JSON.stringify(draft())===before&&count===sent.length,'Switching changed the draft or started a check')
}
async function batch(name){
  const i=sent.length;
  find('#computeAllProofs').click();
  assert(picker.disabled,'Choice is unlocked during a batch');
  await until(idle,50000);
  assert(!picker.disabled&&picker.value===name,'Lost preference');
  const requests=sent.slice(i).filter(p=>p.lines.some(s=>/^Prove\b/.test(s)));
  assert(requests.length===1&&requests[0].searchEngine===name,'Wrong engine or previously checked proofs were retried');
  assert(!sent.slice(i).some(p=>/strategySeal|originSeal|strategy_tree/.test(JSON.stringify(p))),'Proof history leaked to worker')
}
try{
  await open(['Theory 1 (Choices).','Formulators 1.1. P(), Q(), R(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
    'Axiom 1.4. For any x, if Q(x) then R(x).','Theorem 1.5. Q(a).'].join('\n'),'Choices');
  await batch('leo');
  assert(records().length===1&&records()[0].version==='v22'&&!records()[0].engine&&records()[0].engineVersion===undefined,'Leo metadata');
  const initial=JSON.stringify(records()[0]);
  const content=find('.cm-content');
  const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
  view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 1.6. R(a).'},userEvent:'input.type'});
  await until(()=>draft().source.includes('1.6.')&&idle());
  pick('anna');
  await batch('anna');
  assert(records().length===2&&records()[1].engine==='anna'&&records()[1].engineVersion===4&&records()[1].version==='v22','Anna metadata '+JSON.stringify(records()).slice(0,410));
  assert(JSON.stringify(records()[0])===initial,'Earlier proof changed');
  const both=JSON.stringify(records());
  view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 1.7. For any x, if P(x) then R(x).'},userEvent:'input.type'});
  await until(()=>draft().source.includes('1.7.')&&idle());
  pick('cole');
  await batch('cole');
  assert(records().length===3&&records()[2].engine==='cole'&&records()[2].engineVersion===1,'Missing Cole certificate');
  assert(JSON.stringify(records().slice(0,2))===both,'Previous histories changed');
  const three=JSON.stringify(records());
  view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 1.8. For any x, if P(x) then Q(x) and R(x).'},userEvent:'input.type'});
  await until(()=>draft().source.includes('1.8.')&&idle());
  pick('lisa');
  await batch('lisa');
  assert(records().length===4&&records()[3].engine==='lisa'&&records()[3].engineVersion===1,'Missing Lisa certificate');
  assert(JSON.stringify(records().slice(0,3))===three,'Previous histories changed');
  const four=JSON.stringify(records());
  view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 1.9. For any x, if Q(x) then R(x) and Q(x).'},userEvent:'input.type'});
  await until(()=>draft().source.includes('1.9.')&&idle());
  pick('jake');
  await batch('jake');
  assert(records().length===5&&records()[4].engine==='jake'&&records()[4].engineVersion===1,'Missing Jake certificate');
  assert(JSON.stringify(records().slice(0,4))===four,'Previous histories changed');
  const five=JSON.stringify(records());
  view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 1.10. For any x, y, if x = y, P(x) then P(y).'},userEvent:'input.type'});
  await until(()=>draft().source.includes('1.10.')&&idle());
  pick('iris');
  await batch('iris');
  assert(records().length===6&&records()[5].engine==='iris'&&records()[5].engineVersion===2,'Missing Iris certificate');
  assert(records()[5].strategy==='Compressed logical expressions','Missing compressed step in Iris certificate');
  assert(JSON.stringify(records().slice(0,5))===five,'Previous histories changed');
  const six=JSON.stringify(records());
  view.dispatch({changes:{from:view.state.doc.length,insert:'\nTheorem 1.11. For any x, y, if P(x), Q(y) then Q(x) and R(y).'},userEvent:'input.type'});
  await until(()=>draft().source.includes('1.11.')&&idle());
  pick('tess');
  await batch('tess');
  assert(records().length===7&&records()[6].engine==='tess'&&records()[6].engineVersion===1,'Missing Tess certificate');
  assert(records()[6].deductions===1,'Tess did not combine the two applications');
  assert(JSON.stringify(records().slice(0,6))===six,'Previous histories changed');
  const all=JSON.stringify(records());
  pick('leo');
  find('#file').click();
  [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Proof strategies')).click();
  const engineFilter=find('#strategyEngineFilter');
  assert(engineFilter&&engineFilter.options.length===8,'Engine history missing');
  engineFilter.value='Anna v4';engineFilter.onchange();
  assert(document.querySelectorAll('.strategyEntry').length===1&&find('.strategyEntry').innerText.includes('1.6'),'Engine filter');
  engineFilter.value='Cole v1';engineFilter.onchange();
  assert(document.querySelectorAll('.strategyEntry').length===1&&find('.strategyEntry').innerText.includes('1.7'),'Cole filter');
  engineFilter.value='Lisa v1';engineFilter.onchange();
  assert(document.querySelectorAll('.strategyEntry').length===1&&find('.strategyEntry').innerText.includes('1.8'),'Lisa filter');
  engineFilter.value='Jake v1';engineFilter.onchange();
  assert(document.querySelectorAll('.strategyEntry').length===1&&find('.strategyEntry').innerText.includes('1.9'),'Jake filter');
  engineFilter.value='Iris v2';engineFilter.onchange();
  assert(document.querySelectorAll('.strategyEntry').length===1&&find('.strategyEntry').innerText.includes('1.10'),'Iris filter');
  engineFilter.value='Tess v1';engineFilter.onchange();
  assert(document.querySelectorAll('.strategyEntry').length===1&&find('.strategyEntry').innerText.includes('1.11'),'Tess filter');
  find('#dialog').close();
  let pending;
  const original=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){
    if(this.download.endsWith('.ada'))pending=fetch(this.href).then(r=>r.text());
    else original.call(this)
  };
  try{
    find('#file').click();
    [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
    await until(()=>pending);
    const raw=await pending;
    await open(raw,'Reopened');
    assert(JSON.stringify(records())===all,'History changed on reopening a file');
    assert(picker.value==='leo','Manuscript changed the engine')
  }finally{HTMLAnchorElement.prototype.click=original}
  const bar=find('#computeBar'),rect=picker.getBoundingClientRect();
  assert(rect.width>25&&rect.height>20&&rect.x>=0&&rect.right<=innerWidth,'Picker clipped');
  assert(bar.scrollWidth<=bar.clientWidth+1,'Toolbar overflow at '+innerWidth+'px');
  return {width:innerWidth,barHeight:bar.offsetHeight,engines:records().map(x=>x.engine||'leo'),confirmed:draft().proofs.codes,overflow:document.documentElement.scrollWidth-innerWidth}
}finally{Worker.prototype.postMessage=post}
