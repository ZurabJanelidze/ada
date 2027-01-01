// Run with tools/preview_test.py on public/editor/index.html?new=1.
// Truth is also provable from scratch. Check the actual dependency, since
// a green tick alone cannot distinguish reuse from an independent proof.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),60000);
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),margin=i=>q('.nbRight[data-line="'+i+'"] .nbVerdict');
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const limit=q('#limit');limit.value='3';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
const post=Worker.prototype.postMessage,seen=new WeakSet();
let rows;
Worker.prototype.postMessage=function(packet,...args){
 if(!seen.has(this)){
   seen.add(this);
   this.addEventListener('message',({data})=>{
     if(data.kind==='result'&&data.rows)rows=data.rows
   })
 }
 return post.call(this,packet,...args)
};
async function open(doc,action='Confirm'){
 const upload=q('#upload'),files=new DataTransfer();
 const settings='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
 files.items.add(new File([settings+doc],'Implicit.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 await until(()=>idle()&&source()===doc&&margin(4)?.textContent===action)
}
async function confirm(line,expected='confirmed'){
 const before=source();
 await until(()=>idle()&&margin(line)?.textContent==='Confirm');
 rows=null;
 margin(line).click();
 await until(()=>rows&&idle()&&['confirmed','invalid'].includes(margin(line)?.dataset.state),30000);
 assert(margin(line).dataset.state===expected,before+'\n'+margin(line).title);
 assert(source()===before,'Search changed the manuscript');
 return rows[line-1]
}
const nested='Proof. \\+ Assume nothing. Then [:]. \\- Then [:[:]]. QED.';
const example=(name,body,next=nested)=>['Theory 1 ('+name+').','Argument 1.1.','Proof. '+body+' QED.',
 'Argument 1.2.',next].join('\n');
async function reuse(doc,first=false){
 await open(doc);
 if(first)await confirm(2);
 const result=await confirm(4);
 assert(result.value==='[:[:]]'&&result.uses?.includes('2'),'Search missed Argument 1.1 in '+doc)
}
try{
 const truth='Assume nothing. Conclude nothing.';
 await reuse(example('Later first',truth));
 // The unchanged paragraph object cannot keep its checkmark or evidence
 // after an equal-length edit to the argument that actually supplied Truth.
 const from=source().indexOf('nothing.');
 view.dispatch({changes:{from,to:from+7,insert:'[[[:]]]'},userEvent:'input.notebook'});
 await until(()=>idle()&&margin(4)?.textContent==='Confirm');
 assert(!(await confirm(4)).uses?.includes('2'),'Search reused an obsolete result');
 const checked=example('Earlier first',truth);
 await reuse(checked,true);
 await reuse(checked); // Reopen the manuscript without carrying over worker handles.
 await reuse(example('Earlier proof needs search','Then [:].'));
 // Invalid and unfinished arguments cannot export their last valid result.
 // The later proof must still be able to establish Truth independently.
 for(const body of ['Conclude [[]]. Then [:].',truth+' Then',truth+' Then.']){
   await open(example('Earlier draft',body));
   assert(!(await confirm(4)).uses?.includes('2'),'A draft supplied evidence from '+body)
 }
 await open(example('Private assumption','Assume [[]]. Conclude [[]].','Proof. Then [[]]. QED.'));
 await confirm(4,'invalid');
 assert(rows[4].steps.some(s=>s.result?.status==='miss'),'Expected a search without the private assumption');
 // The theorem writer must use the same evidence during search and
 // when it checks the generated proof. The earlier proof itself needs search.
 const theory=['Theory 1 (Finding).','Argument 1.1.','Proof. Then [:]. QED.','Theorem 1.2. [:].'].join('\n');
 if(q('#checkAfterSearch')?.getAttribute('aria-checked')==='false')q('#checkAfterSearch').click();
 await open(theory,'Find proof');
 rows=null;
 margin(4).click();
 await until(()=>rows&&idle()&&margin(4)?.dataset.state==='confirmed',30000);
 assert(source().startsWith(theory+'\n')&&rows[3].uses?.includes('2'),'The written proof lost its dependency on 1.1');
 return {theorem:true,bothOrders:true,reopened:true,earlierSearch:true,edit:true,draftsIgnored:true,assumptionsPrivate:true}
}finally{Worker.prototype.postMessage=post}
