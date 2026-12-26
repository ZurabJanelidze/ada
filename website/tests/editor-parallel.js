// Run via tools/preview_test.py. Hold the first search request so that
// later proofs arrive first. All searches and checks use the real engine.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const statuses=()=>[...document.querySelectorAll('#editor .proofBadge')].map(b=>b.dataset.state).join();
const draft=()=>{
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store.docs.find(d=>d.id===store.current)
};
const manuscript=()=>{
 const content=document.querySelector('.cm-content');
 const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
 return view.state.doc.toString()
};
const qedCount=source=>(source.match(/\bQED\./g)||[]).length;
const set=(id,n)=>{
 const input=get(id);
 assert(input&&!input.disabled,id+' unavailable');
 input.value=String(n);
 for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
};
const open=async lines=>{
 const transfer=new DataTransfer(),input=get('upload');
 transfer.items.add(new File([lines.join('\n')],'Parallel.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});await until(idle)
};
async function download(){
 let pending;
 const click=HTMLAnchorElement.prototype.click;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))pending=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   get('file').click();
   [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
   await until(()=>pending);
   return await pending
 }finally{HTMLAnchorElement.prototype.click=click}
}
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const example=[
 'Theory 1 (Parallel).','Formulators 1.1. P(), Q(), R(), S(), a, b.',
 'Axiom 1.2. For any x, P(x).',
 'Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if Q(x) then R(x).',
 'Theorem 1.5. Q(a).','Theorem 1.6. R(a).','Theorem 1.7. Q(b).'
];
await open(example);
const post=Worker.prototype.postMessage,terminate=Worker.prototype.terminate;
const probes=[],seen=new Set(),results=[],ended=[],events=[],packets=[],mainSearches=[],flashes=[];
let hold=true,resume,holdMiddle=false,releaseMiddle;
const tracks=()=>document.querySelectorAll('#proofLens .lensTrack').length;
const trace=()=>JSON.stringify({probes,results,ended,mainSearches,flashes,tracks:tracks(),badges:statuses(),status:get('checkStatus').textContent,toast:get('toast').textContent,source:manuscript()});
Worker.prototype.terminate=function(){
 if(seen.has(this))ended.push(this);
 return terminate.call(this)
};
Worker.prototype.postMessage=function(p,...args){
 if(p.lookAhead)seen.add(this);
 if(!this.tracing){
   this.tracing=true;
   this.addEventListener('message',({data:m})=>{
     if(m.kind==='failed')console.error(m.message);
     if(m.kind==='proof-found')flashes.push(m.line);
     if(m.kind==='search'&&m.seconds&&typeof m.id==='number')mainSearches.push(m.line);
     if(m.kind==='search-sample')events.push(m.id);
     if(m.kind==='result'&&String(m.id).startsWith('parallel-')){
       results.push([m.id,m.recipe?.length,m.economy?.strategy,m.economy?.searchMillis]);
       assert(!m.rows&&!m.importContext,'A helper returned checker state')
     }
   })
 }
 if(p.probeAt!=null){
   probes.push([p.id,p.provisionalLines,p.searchLines]);
   if(holdMiddle&&p.id==='parallel-2-1'){
     holdMiddle=false;releaseMiddle=()=>post.call(this,p,...args);
     return
   }
 }
 if(p.batchPartial&&p.searchLines.length&&typeof p.id==='number'){
   packets.push(p);
   if(hold){
     hold=false;resume=()=>post.call(this,p,...args);
     return
   }
 }
 return post.call(this,p,...args)
};
const start=async()=>{
 resume=null;hold=true;
 set('limit',40);get('computeAllProofs').click();await until(()=>resume);
 get('adaChatToggle').click();await until(()=>!get('proofStage').hidden)
};
function checkPending(){
 const source=manuscript(),record=draft();
 assert(qedCount(source)===2&&source===record.source&&!source.includes('The proof is easy.'),
   'Expected both written paragraphs in the editor and saved draft '+trace());
 const [lead,middle,last]=statuses().split(',');
 assert(lead==='missing'&&middle==='dependent'&&(last==='dependent'||last==='unchecked'),
   'Pending proofs were lost or marked as checked '+trace());
 assert(record.proofs.generated.endsWith('011')&&record.proofs.strategies?.length===2,
   'Lost provisional search records '+trace());
 return record
}
try{
 assert(get('parallelSearches').value==='1','Default must use one worker');
 await start();
 assert(!get('lensParallel').hidden,'Cannot adjust the count with the visualizer open');
 get('lensSearches').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
 set('lensSearches',3);
 assert(!get('proofStage').inert&&get('parallelSearches').value==='3','Moving the slider closed the circle');
 await until(()=>tracks()===3);
 assert(get('parallelSearchValue').value==='3'&&packets.length===1,'Relaunched the lead');
 set('parallelSearches',2);
 await until(()=>tracks()===2);
 assert(get('lensSearches').value==='2'&&get('lensSearchValue').value==='2','Slider values diverged');
 await until(()=>results.length===2||idle()||ended.length>1,15000);
 assert(results.length===2&&results.every(x=>x[1]>0),'Expected two successful probes '+trace());
 assert(probes[0][1].join()==='6'&&probes[1][1].join()==='6,7','Wrong provisional scope '+trace());
 assert(get('proofLens').querySelector('.lensFlash')&&events.some(id=>id===probes[0][0]),'No helper glow or expression '+trace());
 assert(!statuses().includes('confirmed')&&packets.length===1,'Premature confirmation');
 checkPending();
 set('parallelSearches',1);
 assert(ended.length===2,'Worker leak on decrease '+trace());
 checkPending();
 resume();await until(idle);
 assert(statuses()==='confirmed,confirmed,confirmed','Replaying valid proposals failed '+trace());
 assert(qedCount(manuscript())===3,'Duplicated a parallel proof '+trace());
 assert(packets.slice(1).every(p=>p.replayLines[p.searchLines[0]]?.length)&&mainSearches.length===1&&flashes.length===1,'Repeated search or flash '+trace());
 assert([...document.querySelectorAll('#editor .proofBadge')].every(b=>b.title.includes('generated by [ADA]')),'Strategy credit missing');
 const log=draft().proofs.strategies;
 assert(log?.length===3&&log.every(s=>s.tree?.length&&s.searchMillis>=0),'Missing certificate');
 assert(results.every((result,i)=>result[3]===log[i+1].searchMillis),'Lost a probe search time');
 // This time the earlier statement really is unproved. Keep the second
 // paragraph, but never use the unproved statement as confirmed evidence.
 await open(['Theory 1 (Missing premise).','Formulators 1.1. P(), Q(), R(), a.',
   'Axiom 1.2. For any x, if P(x) then Q(x).','Axiom 1.3. For any x, R(x).',
   'Theorem 1.4. P(a).','Theorem 1.5. Q(a).','Theorem 1.6. R(a).']);
 if(get('checkAfterSearch').getAttribute('aria-checked')==='true')get('checkAfterSearch').click();
 await start();set('parallelSearches',2);
 await until(()=>results.length===4||idle()||ended.length>2,15000);
 assert(results[2]?.[1]&&results[3]?.[1],'Did not search under a hypothesis '+trace());
 const gap=checkPending();
 resume();await until(idle);
 assert(checkPending().source===gap.source,'A miss discarded written paragraphs '+trace());
 assert(ended.length===3,'Worker leak on finish');
 get('run').click();await until(idle,30000);
 const [missing,dependent,independent]=statuses().split(',');
 assert(missing==='missing'&&dependent==='dependent'&&independent==='confirmed'&&manuscript()===gap.source,
   'A gap tainted independent evidence or let a dependent proof pass '+trace());

 const before=mainSearches.length;
 const pending=document.querySelector('#editor .proofBadge.dependent');
 assert(pending.textContent==='Pending','Missing Pending action');
 pending.click();await until(idle,20000);
 assert(statuses()==='missing,dependent,confirmed'&&mainSearches.length===before,
   'Checking a pending paragraph lost its missing premise '+trace());

 // Hold P(a) while the helpers finish in reverse order. The last helper
 // replaces a compact command. Its proof must survive insertion above it.
 await open([...example.slice(0,5),'Theorem 1.5. P(a).','Theorem 1.6. Q(a).',
   'Theorem 1.7. R(a).','The proof is easy.']);
 if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
 set('parallelSearches',3);holdMiddle=true;
 await start();await until(()=>(releaseMiddle&&results.length===5)||idle()||ended.length>3,20000);
 assert(statuses()==='missing,missing,dependent'&&qedCount(manuscript())===1&&!manuscript().includes('The proof is easy.'),
   'The last result did not replace its own compact command '+trace());
 releaseMiddle();await until(()=>results.length===6||idle()||ended.length>3,15000);
 const waiting=checkPending();
 const millisByUnit=new Map([[6,results[5][3]],[7,results[4][3]]]);
 assert(statuses()==='missing,dependent,dependent'&&
   waiting.proofs.strategies.every(({unit,searchMillis})=>searchMillis===millisByUnit.get(unit)),
   'Reversed completion attached a proof to the wrong claim '+trace());
 get('stopCompute').click();await until(idle);
 const stopped=checkPending();
 assert(ended.length===5&&stopped.source===waiting.source&&
   JSON.stringify(stopped.proofs.strategies)===JSON.stringify(waiting.proofs.strategies),'Stop lost work '+trace());
 // Reopen the actual exported manuscript, then find only P(a). Check the
 // downstream proofs in order without replacing either search certificate.
 const raw=await download();
 await open([raw]);
 const reopened=checkPending();
 assert(reopened.source===waiting.source&&statuses()==='missing,dependent,dependent'&&
   JSON.stringify(reopened.proofs.strategies)===JSON.stringify(waiting.proofs.strategies),'Reopen lost work '+trace());
 set('parallelSearches',1);
 const searched=mainSearches.length;
 document.querySelector('#editor .proofBadge[data-line="6"]').click();
 await until(()=>idle()&&statuses()==='confirmed,confirmed,confirmed',30000);
 const solved=draft();
 assert(mainSearches.length===searched+1&&qedCount(solved.source)===3&&
   solved.source.endsWith(waiting.source.slice(waiting.source.indexOf('Theorem 1.6.'))),
   'Checking dependencies launched another search or changed a saved proof '+trace());
 assert(JSON.stringify(solved.proofs.strategies.slice(1))===JSON.stringify(waiting.proofs.strategies),
   'Confirming pending steps replaced their search records '+trace());
 assert([[5,6],[6,7]].every(([a,b])=>solved.proofs.edges.some(([from,...to])=>from===a&&to.includes(b))),
   'Missing dependency edges after automatic confirmation '+trace());
 // An ordinary handwritten proof can release the same pending chain.
 // An invalid replacement must then withdraw both green statuses.
 await open([raw]);
 if(get('autoRecheck').getAttribute('aria-checked')!=='true')get('autoRecheck').click();
 const content=document.querySelector('.cm-content');
 const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
 view.dispatch({changes:{from:view.state.doc.line(6).to,insert:'\nConclude by Axiom 1.2 with a: P(a). QED.'},userEvent:'input.type'});
 await until(()=>idle()&&statuses()==='confirmed,confirmed,confirmed',25000);
 const line=view.state.doc.line(7);
 view.dispatch({changes:{from:line.from,to:line.to,insert:'Conclude Q(a). QED.'},userEvent:'input.type'});
 await until(()=>idle()&&statuses()==='invalid,dependent,dependent',25000);
 assert(mainSearches.length===searched+1,'Checking written paragraphs launched a search');
 return {probes,results,mainSearches,flashes,terminated:ended.length}
}catch(e){console.error(trace());throw e}
finally{Worker.prototype.postMessage=post;Worker.prototype.terminate=terminate}
