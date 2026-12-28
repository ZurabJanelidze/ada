// Reuse an ordinary reading or the editor's isolated, search-free structure
// scan. No transcript is ever fed back as source, a proof or a verdict.
function nativeWriterDue(){
 return active.displays?.writer==='ada'&&editor.state.doc.length>0&&
   !nativeWriterTranscript(structure(editor.state.doc).rows)
}
function nativeWriterReady(){
 window.dispatchEvent(new Event('ada-native-reading'))
}
function nativeWriterRecord(layout,raw){
 if(active.displays?.writer!=='ada'||!layout||raw?.length!==layout.plan.lines.length)return;
 const doc=editor.state.doc,meta=structure(doc).rows;
 if(layout.meta!==meta&&(layout.meta.length!==meta.length||
    layout.meta.some((r,i)=>r.line.text!==meta[i].line.text)))return;
 const values=Object.create(null);
 function record(unit,index){
   if(unit.comment||unit.hidden)return;
   const r=raw[index],text=r?.value||r?.targetValue||r?.preview||r?.requestedExpression;
   if(typeof text==='string'&&text)values[unit.n]=text
 }
 for(const [i,cell] of layout.plan.map.entries()){
   if(!cell.steps)record(meta[i],cell.at);
   else for(const {step,at,finish} of cell.steps)record(step,finish?.at(-1)??at)
 }
 const source=nativeWriterSource(meta),kernel=String(kernelVersion);
 const nativeTranscript=nativeTranscriptData({source,kernel,values});
 if(!nativeTranscript){
   nativeWriterReady();
   blink('[ADA] could not save this transcript. Untranslated sentences keep their source spelling.');
   return
 }
 const prior=nativeWriterTranscript(meta);
 if(prior&&JSON.stringify(prior.values)===JSON.stringify(values))return;
 const owner=active;
 active.displays={...active.displays,nativeTranscript};
 // A check may finish within a transaction. Repaint only after its commit.
 queueMicrotask(()=>{
   if(active!==owner||doc!==editor.state.doc||!nativeWriterTranscript(meta))return;
   refreshVisuals();notebook?.refresh();checkpoint(doc);later();
   nativeWriterReady()
 })
}
function nativeWriterStart(){
 if(!nativeWriterDue())return;
 const base=currentBase();
 if(base&&!base.raw.rows.some(r=>!r||r.deferred||r.searchDeferred))
   nativeWriterRecord(base.layout,base.raw.rows);
 if(nativeWriterDue())scheduleStructure(0)
}

// A download requested immediately after choosing [ADA] should include
// the same reading as the page. Never hold a draft hostage to a failed
// inspection, or attach a newer reading to an older file snapshot.
async function prepareNativeWriter(copy){
 if(active.displays?.writer!=='ada')return;
 const doc=editor.state.doc,owner=active,imports=importSet;
 if(copy&&(copy.id!==owner.id||copy.displays?.writer!=='ada'||copy.source!==doc.toString()))return;
 nativeWriterStart();
 if(nativeWriterDue()&&!inheritanceJob?.failure&&!inheritanceJob?.deferred){
   await new Promise(resolve=>{
     function done(){
       clearTimeout(timer);
       window.removeEventListener('ada-native-reading',done);
       resolve()
     }
     const timer=setTimeout(done,15000);
     window.addEventListener('ada-native-reading',done)
   })
 }
 if(owner!==active||doc!==editor.state.doc||imports!==importSet){
   if(copy)return;
   throw Error('The manuscript changed while preparing the [ADA] reading. Try again.')
 }
 const data=nativeWriterTranscript(structure(doc).rows);
 if(data&&copy)copy.displays.nativeTranscript=data
}
