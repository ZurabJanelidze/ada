// Preserve one manuscript row, margin number and proof position while
// laying out each author's line independently. Keep the original run
// stream untouched for keyboard editing, selections and live draft splices.
function nbManualRuns(block,source){
 const runs=block.runs;
 if(!/[\u200a\u2003]/.test(source)){
   delete runs.manual;
   return block
 }
 const parts=source.split('\u200a'),bullets=leoSoftBullets(source);
 const segments=parts.map((s,index)=>{
   const lead=index?s:s.replace(/^[ \t]*(?:Proof\.|#+)[ \t]*/i,'');
   const indent=/^[ \t]*(\u2003{1,3})/.exec(lead)?.[1].length||0;
   // The third state overrides a default first-line indent. It is layout
   // metadata, absent from the editable text and its caret offsets.
   return {index,indent:indent===3?0:indent,flush:indent===3,bullet:bullets[index]?.[1].length||0,runs:[]}
 });
 // A formatter can trim whitespace at either end of a paragraph. Keep
 // every empty segment, even at a proof boundary or before the first word.
 let index=0;
 for(const run of runs){
   if(run.leoEnd||run.leoStart||run.break)continue;
   if(run.text==null){segments[index].runs.push(run);continue}
   const pieces=run.text.split('\u200a');
   for(let j=0;j<pieces.length;j++){
     if(j&&index<segments.length-1)index++;
     const text=pieces[j].replace(/\u2003/g,' ');
     if(text)segments[index].runs.push({...run,text})
   }
 }
 if(index<segments.length-1){
   const start=parts.findIndex((s,i)=>!!(i?s:s.replace(/^[ \t]*(?:Proof\.|#+)[ \t]*/i,'')).trim());
   const printed=segments.findIndex(v=>v.runs.some(r=>r.tex||r.text?.trim()||r.leoShift));
   const move=printed<0?0:Math.min(start-printed,segments.length-1-index);
   if(move>0)for(let k=index;k>=0;k--){
     segments[k+move].runs=segments[k].runs;
     segments[k].runs=[]
   }
 }
 for(const segment of segments){
   // Keep the saved dash and the draft splice in sync. Only this line's
   // copy of the ink changes, including when the space is just typed.
   if(segment.bullet){
     const head=segment.runs.find(r=>r.text?.trim()||r.tex);
     if(head?.text?.trimStart().startsWith('-'))
       head.text='• '+head.text.trimStart().slice(segment.bullet).trimStart()
   }
   if(segment.indent===2)segment.runs=segment.runs.map(r=>r.tex==null?r:{...r,block:false,manualDisplay:true})
 }
 runs.manual=segments;
 return block
}
