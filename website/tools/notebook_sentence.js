// While an expression is incomplete the writer may no longer recognise
// its premise. Pin the already visible substitutions in this paragraph
// during editing. Revalidate each one against the actual document before
// passing it to the Notebook-only compositor, never to an export.
function nbPendingWords(edit,doc){
 if(!edit?.dirty)return;
 return nbRetainedWords(edit,doc)
}
function nbRetainedWords(edit,doc){
 const wording=edit?.wording;
 if(!wording||!wording.edits.length||active.displays.writer!=='leo')return;
 const {key}=edit,line=doc.line(key+1),reading=nbPartLine(doc,key);
 if(!wording.source.endsWith(reading.text))return;
 const shift=wording.source.length-reading.text.length;
 function position(at){
   let lo=0,hi=line.length;
   while(lo<hi){
     const mid=(lo+hi)>>1;
     if(reading.offset(mid)<at)lo=mid+1;else hi=mid
   }
   return lo
 }
 let delta=-shift;
 const spans=[];
 for(const {from,to,value} of wording.edits){
   const start=from+delta,end=start+value.length;
   delta+=value.length-(to-from);
   if(start<0||reading.text.slice(start,end)!==value)continue;
   const a=position(start),b=position(end);
   if(reading.offset(a)!==start||reading.offset(b)!==end)continue;
   spans.push({from:a,to:b,words:wording.text.slice(from,to)})
 }
 return {key,spans}
}
function nbLeoKeepWords(unit,pending,edits){
 const row=unit.rows[pending.key],offset=unit.base-row.line.from;
 const local=pending.spans.filter(s=>s.from>=offset&&s.from<offset+unit.raw.length&&s.to<=offset+unit.raw.length);
 // A changed introductory phrase can temporarily turn a symbolic
 // equivalence into a verbal one. Preserve the words that were actually
 // on screen while the user types or erases within this introduction.
 if(local.some(s=>!s.words&&/^For (?:any|all) /i.test(row.line.text.slice(s.from,s.to)))){
   for(let i=edits.length-1;i>=0;i--){
     const e=edits[i];
     if(e.words!==undefined&&!local.some(s=>s.from===offset+e.from&&s.to===offset+e.to))edits.splice(i,1)
   }
 }
 for(const span of local){
   const from=span.from-offset,to=span.to-offset;
   if(edits.some(e=>e.from===from&&e.to===to&&e.words===span.words))continue;
   if(from===to&&edits.some(e=>e.from<=from&&from<=e.to&&e.words?.includes(span.words)))continue;
   writerReplace(edits,from,to,span.words)
 }
}
