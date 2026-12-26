// Run with tools/preview_test.py on public/editor/index.html. Real searches
// and checks only. Observe worker traffic to distinguish replay from search.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const badges=()=>[...document.querySelectorAll('#editor .proofBadge')];
const states=()=>badges().map(b=>b.dataset.state).join();
function draft(){
 const store=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return store?.docs.find(d=>d.id===store.current)
}
function select(id,value){
 const input=get(id);
 if(!input||input.disabled)throw Error(id+' unavailable');
 input.value=String(value);
 for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}))
}
const post=Worker.prototype.postMessage,seen=new WeakSet(),searches=[],engines=[],runs=[];
let packets=0;
Worker.prototype.postMessage=function(packet,...args){
 if(!seen.has(this)){
   seen.add(this);
   this.addEventListener('message',({data})=>{
     if(data.kind==='search'&&data.seconds>0)searches.push(data.line)
   })
 }
 if(packet.lines)packets++;
 if(packet.searchLines?.length)engines.push(packet.searchEngine);
 return post.call(this,packet,...args)
};
function assert(ok,message){
 if(!ok)throw Error(message+' '+JSON.stringify({states:states(),searches,engines,
   source:draft()?.source,notice:get('toast').textContent,status:get('checkStatus').textContent}))
}
async function click(button){
 const before=packets;
 assert(button&&!button.disabled,'Expected an available action');
 button.click();
 await until(()=>packets>before&&idle(),30000)
}
async function exercise(engine,{batch=false,gap=false,team=false}={}){
 // P(a) cannot be derived from the available axioms. The attempted proof
 // cites a rule that actually yields W(a). U(a) is independently proved.
 const title='Conditional '+engine+(team?' team':'');
 const proof='Conclude by Axiom 1.5 with a: P(a). QED.';
 const text=[
   'Theory 1 ('+title+').','Formulators 1.1. T(), U(), P(), Q(), W(), a.',
   'Axiom 1.2. T(a).','Axiom 1.3. For any x, if T(x) then U(x).',
   'Theorem 1.4. U(a).','Conclude by Axiom 1.3 with a: U(a). QED.',
   'Axiom 1.5. For any x, W(x).','Axiom 1.6. For any x, if U(x), P(x) then Q(x).',
   'Theorem 1.7. P(a).',...(gap?[]:[proof]),'Theorem 1.8. Q(a).'
 ].join('\n');
 const transfer=new DataTransfer(),input=get('upload');
 transfer.items.add(new File([text],title+'.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&draft()?.source===text&&badges().length===3);
 select('limit',12);select('searchEngine',engine);select('parallelSearches',team?2:1);
 if(team){select('streamEngine1',engine);select('streamEngine2','cole')}
 // Start with a checked prefix so the individual action also exercises
 // the case in which the worker can restore confirmed results by handle.
 await click(get('run'));
 const initial='confirmed,'+(gap?'missing':'invalid')+',';
 assert(states()===initial+'missing','Unexpected starting verdicts');
 searches.length=engines.length=0;
 assert(badges()[2].textContent==='Find proof','No individual search action');
 await click(batch?get('computeAllProofs'):badges()[2]);
 assert(searches.length&&engines.includes(engine)&&(!team||engines.includes('cole')),
   'Expected the selected engines to search');
 const record=draft(),certificate=record.proofs?.strategies?.at(-1);
 assert(states()===initial+'dependent'&&badges()[2].textContent==='Pending',
   'The dependent proof must remain pending');
 assert(record.source.startsWith(text+'\n')&&record.source.endsWith('QED.')&&
   !record.source.includes('The proof is easy.'),'Expected a new written paragraph only');
 assert(certificate?.deductions===1&&!record.source.slice(text.length).includes('Axiom 1.3'),
   'The rule should use the confirmed result directly alongside the open theorem');
 assert(certificate?.tree?.length&&record.proofs.generated.replaceAll('-','')==='001',
   'Expected credit for the generated proof alone');
 assert(record.proofs.edges.some(([from,...to])=>from===7&&to.includes(8)),
   'Lost the dependency on the unresolved theorem');
 const count=searches.length;
 await click(badges()[2]);
 assert(states()===initial+'dependent'&&draft().source===record.source,
   'Checking the paragraph before its prerequisite changed the proof or verdict');

 // Correct the cited rule and supply the same written proof in the gap
 // case. Checking should release the existing paragraph without a search.
 const content=document.querySelector('.cm-content');
 const view=content.cmView?.view||content.cmView?.rootView?.view||content.cmTile?.root?.view;
 const rule=view.state.doc.line(7),changes=[{from:rule.from,to:rule.to,insert:rule.text.replace('W(x)','P(x)')}];
 if(gap)changes.push({from:view.state.doc.line(9).to,insert:'\n'+proof});
 view.dispatch({changes,userEvent:'input.type'});
 await click(get('run'));
 const updated=draft();
 assert(states()==='confirmed,confirmed,confirmed'&&searches.length===count,
   'Expected strict confirmation without another search');
 assert(updated.source.endsWith(record.source.slice(text.length))&&
   JSON.stringify(updated.proofs.strategies?.at(-1))===JSON.stringify(certificate),
   'Rechecking changed the written proof or its original certificate');
 runs.push({engine,batch,gap,team,searches:count})
}
async function multiplePrerequisites(){
 const text=['Theory 1 (Two prerequisites).','Formulators 1.1. P(), Q(), R(), a.',
   'Axiom 1.2. For any x, P(x).','Axiom 1.3. For any x, Q(x).',
   'Axiom 1.4. For any x, if P(x), Q(x) then R(x).',
   'Theorem 1.5. P(a).','Theorem 1.6. Q(a).','Theorem 1.7. R(a).'].join('\n');
 const transfer=new DataTransfer(),input=get('upload');
 transfer.items.add(new File([text],'Two prerequisites.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&draft()?.source===text&&badges().length===3);
 select('parallelSearches',1);
 if(get('checkAfterSearch').getAttribute('aria-checked')==='true')get('checkAfterSearch').click();
 await click(get('computeAllProofs'));
 assert(states()==='unchecked,unchecked,dependent','Expect both prerequisites to be unconfirmed');
 const saved=draft(),count=searches.length;
 await click(badges()[0]);
 assert(states()==='confirmed,unchecked,dependent','One prerequisite is still missing');
 await click(badges()[1]);
 assert(states()==='confirmed,confirmed,confirmed'&&searches.length===count&&draft().source===saved.source,
   'Confirmation should release the saved proof only once both prerequisites are established');
 runs.push({multiplePrerequisites:true})
}
try{
 await until(()=>document.querySelector('.cm-content')&&idle());
 if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
 if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
 await exercise('leo');
 await exercise('anna',{batch:true});
 await exercise('cole',{gap:true});
 await exercise('anna',{team:true});
 await multiplePrerequisites();
 return runs
}finally{Worker.prototype.postMessage=post}
