// A single defining equation checks without search, survives bulk deletion
// and follows edits without changing the inherited analysis.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const badge=n=>document.querySelector('#editor .proofBadge[data-line="'+n+'"]');
const logo=get('adaChatToggle');
await until(()=>document.querySelector('.cm-content')&&idle());
get('languageMode').value='source';
get('languageMode').dispatchEvent(new Event('change'));
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const post=Worker.prototype.postMessage,packets=[];
let paused=null,analyses=0,holdProof=false,preparedId;
Worker.prototype.postMessage=function(packet,...args){
  if(typeof packet.id==='number'&&packet.proofGroups){
    packets.push(packet);
    if(holdProof){
      paused=()=>post.call(this,packet,...args);
      return
    }
  }
  if(packet.id==='inherit-prepare'){
    analyses++;
    const receive=this.onmessage,hold=[];
    this.onmessage=event=>{
      if(paused){hold.push(event);return}
      receive.call(this,event);
      const d=event.data;
      if(d.kind==='proof-progress'&&d.inherited&&d.checked===1){
        paused=()=>{
          this.onmessage=receive;
          for(const e of hold)receive.call(this,e)
        }
      }
    }
  }
  return post.call(this,packet,...args)
};
async function open(reference){
  const parent={title:'Earlier',alias:'Earlier',inherited:true,filename:'Earlier.ada',parents:[],source:[
    'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
    'Theorem 1.4. For any x, if P(x) then Q(x).',
    'Let x be such that P(x). Conclude by Axiom 1.3 with x: Q(x). QED.',
    'Theorem 1.5. Q(a).','Conclude @'+reference+'(a). QED.'
  ].join('\n')};
  const lines=['// @imports '+JSON.stringify([parent]),
    '// @displays v1 {"enabled":false,"entries":[],"definitionParagraphs":true}',
    'Theory 2 (Child).','Theorem-Definition 2.1 (test). Test(x) = Q(x).',
    'Theorem 2.2. Q(a).','Conclude Q(a). QED.'];
  const dt=new DataTransfer(),input=get('upload');
  dt.items.add(new File([lines.join('\n')],'Child'+reference+'.ada',{type:'text/plain'}));
  input.files=dt.files;
  const before=analyses;
  await input.onchange({target:input});
  await until(()=>idle()&&badge(2),30000);
  assert(analyses===before,'Opening a manuscript started proof verification');
  assert(badge(2).textContent==='Check definition','Offered to search for a definition');
  get('run').click();
  await until(()=>paused,30000);
  assert(get('inheritanceStatus').textContent.includes('1 of 2'),'Incorrect import progress');
  const resume=paused;paused=null;resume();
  await until(()=>idle()&&(reference==='99'||window.adaCurrentStructure()),30000);
  if(reference!=='99')assert(badge(2).dataset.state==='confirmed','Definition did not check');
  preparedId=packets.findLast(p=>p.contexts?.length===1)?.id;
  packets.length=0;
  get('deleteProofs').click();
  await until(()=>get('keepNoProofs')&&!get('keepNoProofs').disabled,30000);
  if(reference==='99')assert(document.querySelector('#proofKeepList input[value="?"]:checked'),
    'The unavailable proof must be kept by default');
  get('keepNoProofs').click();get('confirmDeleteProofs').click();
  await wait(350);
  const cm=document.querySelector('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
  const doc=view.state.doc;
  assert(idle()&&!packets.length&&doc.line(3).text==='Introduce Test(x) = Q(x). QED.'&&doc.lines===4,
    'Bulk deletion removed a definition or triggered a manuscript check');
  const from=doc.line(2).from+doc.line(2).text.indexOf('Q(x)');
  view.dispatch({changes:{from,to:from+1,insert:'P'},userEvent:'input.type'});
  assert(view.state.doc.line(3).text==='Introduce Test(x) = P(x). QED.','Stale introduction after editing');
  await until(()=>idle()&&badge(2).textContent==='Check definition',15000)
}
async function attempt(valid=true){
  packets.length=0;
  const before=analyses;
  holdProof=valid;
  badge(2).click();
  if(valid){
    await until(()=>paused||idle(),20000);
    assert(paused,'The proof request never reached the worker');
    const limit=get('limit');limit.value=limit.value==='15'?'20':'15';
    for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
    const resume=paused;paused=null;holdProof=false;resume()
  }
  await until(idle,20000);await wait(100);
  assert(!logo.dataset.search,'Logo remained on after completion');
  assert(analyses===before,'Repeating a definition triggered a new inheritance check');
  if(valid)assert(packets.length>0&&packets.every(p=>!p.searchLines.length&&p.proofGroups.length===1&&
    (p.contexts?.length===1||preparedId!=null&&p.previous===preparedId)),
    'Definition checking should reuse the verified import without proof search');
  else assert(!packets.length,'Repeated the failed import in the main worker')
}
try{
  await open('6');
  await attempt();
  assert(badge(2).dataset.state==='confirmed'&&badge(4).textContent==='Find proof','Incorrect result '+get('toast').textContent);
  await open('99');
  for(let i=0;i<2;i++){
    await attempt(false);
    const error=get('toast').textContent;
    assert(error.includes('Earlier — Line 8.1.')&&error.includes('@99'),error);
    assert(badge(2).textContent==='Check definition'&&badge(4).textContent==='Find proof','Inserted a failed proof')
  }
  assert(analyses===2,'Expected one check per parent');
  return {analyses,definition:'confirmed',badCitation:'identified on both attempts'}
}finally{Worker.prototype.postMessage=post}
