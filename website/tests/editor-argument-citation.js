// Run with tools/preview_test.py on public/editor/index.html?new=1.
// Cite the result itself, since applying the nullary rule would return nothing.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),60000);
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),margin=i=>q('.nbRight[data-line="'+i+'"] .nbVerdict');
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const limit=q('#limit');limit.value='0';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
const post=Worker.prototype.postMessage,seen=new WeakSet(),reports=[],searches=[];
Worker.prototype.postMessage=function(packet,...args){
 if(!seen.has(this)){
   seen.add(this);
   this.addEventListener('message',({data})=>{
     if(data.kind==='result'&&data.rows)reports.push(data.rows);
     if(data.kind==='search'&&data.seconds>0)searches.push(data.line)
   })
 }
 return post.call(this,packet,...args)
};
const truth='Proof. Assume nothing. Conclude nothing. QED.';
const citation='Conclude [:] by Argument 1.1.';
const nested='Proof. \\+ Assume nothing. '+citation+' \\- Then [:[:]]. QED.';
async function load(name,lines){
 const doc=['Theory 1 ('+name+').',...lines].join('\n');
 const upload=q('#upload'),files=new DataTransfer();
 const settings='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
 files.items.add(new File([settings+doc],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 await until(()=>idle()&&source()===doc&&margin(lines.length)?.textContent==='Confirm');
 return doc
}
async function confirm(doc,line,expected='confirmed'){
 await until(()=>idle()&&margin(line)?.textContent==='Confirm');
 reports.length=0;
 margin(line).click();
 await until(()=>reports.length&&idle()&&['confirmed','invalid'].includes(margin(line)?.dataset.state),30000);
 assert(margin(line).dataset.state===expected,doc+'\n'+margin(line).title);
 assert(source()===doc,'Confirm changed the manuscript '+source());
 assert(!searches.length&&limit.value==='0','Unexpected search '+searches);
 return reports.at(-1)
}
try{
 for(const prior of [false,true]){
   const doc=await load(prior?'Previously checked':'Direct check',['Argument 1.1.',truth,'Argument 1.2.',nested]);
   if(prior)await confirm(doc,2);
   const rows=await confirm(doc,4),heading=rows[3],steps=rows[4].steps;
   assert(heading.uses?.includes('2'),'Missing dependency on Argument 1.1');
   const cited=steps.find(({step})=>step.raw===citation)?.result;
   assert(cited?.status==='ok'&&cited.value==='[:]','Lost cited Truth '+JSON.stringify(cited));
   assert(heading.value==='[:[:]]','Wrong argument result '+heading.value)
 }
 // A later argument can use a result that depends on another result.
 const third=nested.replace('[:[:]]','[:[:[:]]]').replace(citation,'Conclude [:[:]] by Argument 1.2.');
 const chain=await load('Transitive',['Argument 1.1.',truth,'Argument 1.2.',nested,'Argument 1.3.',third]);
 const result=await confirm(chain,6);
 assert([2,4,6].every(i=>margin(i)?.dataset.state==='confirmed'),'A verified prerequisite was left unchecked');
 assert(result[5].value==='[:[:[:]]]'&&result[5].uses?.includes('3'),'Lost a transitive citation');
 // An equal-length edit can leave the later paragraph objects unchanged.
 const from=chain.indexOf('nothing.');
 view.dispatch({changes:{from,to:from+7,insert:'[[[:]]]'},userEvent:'input.notebook'});
 await until(()=>idle()&&margin(6)?.textContent==='Confirm');
 assert([2,4,6].every(i=>margin(i)?.dataset.state==='unchecked'),'A transitive check survived an edited premise');
 await confirm(source(),6,'invalid');
 // Another available [:] cannot justify an explicit reference to a different argument.
 const doc=await load('Wrong reference',['Argument 1.1.','Proof. Assume []. Conclude nothing. QED.',
    'Argument 1.2.',truth,'Argument 1.3.',nested]);
 await confirm(doc,2);await confirm(doc,4);
 const rejected=await confirm(doc,6,'invalid');
 const bad=rejected[6].steps.find(({step})=>step.raw===citation)?.result;
 assert(bad?.status==='error','A different fact passed for Argument 1.1');
 return {nested:true,transitive:true,changedSourceRejected:true,previouslyChecked:true,sourcePreserved:true,wrongReferenceRejected:true,search:false}
}finally{Worker.prototype.postMessage=post}
