// The input surface uses Leo's words, including every letter of a generated
// phrase. Keep simple, reversible ranges back to the normal Notebook text.
// This is a second projection after local step labels and part numbers. It
// never attempts to infer manuscript source from the rendered math glyphs.
function nbLeoReading(source,runs){
 if(!runs?.length)return;
 const edits=[];
 let end=0,delta=0,text='';
 function add(a,b,words){
   const value=source.slice(a,b);
   if(words===value)return;
   const from=a+delta,to=from+words.length;
   edits.push({from,to,value});
   delta+=words.length-value.length
 }
 const ordered=[...runs].sort((a,b)=>a.from-b.from||a.to-b.to);
 for(const {from,to,words} of ordered){
   if(from<end||to<from||to>source.length)continue;
   text+=source.slice(end,from)+words;end=to;
   const raw=source.slice(from,to);
   if(raw===words)continue;
   // In “The Law ... holds”, the name is still the author's own text.
   // Treat only the article and verb as generated, leaving the name's
   // caret and edit positions in one-to-one correspondence with source.
   const at=raw.trim()?words.indexOf(raw):-1;
   if(at>=0){
     add(from,from,words.slice(0,at));
     add(to,to,words.slice(at+raw.length))
   }else add(from,to,words)
 }
 if(!edits.length)return;
 return nbLeoRanges(text+source.slice(end),edits)
}
function nbLeoRanges(text,edits){
 const {text:source,offset}=stepProjection(text,edits);
 let delta=0;
 const reverse=[];
 for(const {from,to,value} of edits){
   reverse.push({from:from+delta,to:from+delta+value.length,value:text.slice(from,to)});
   delta+=value.length-(to-from)
 }
 const project=stepProjection(source,reverse).offset;
 return {text,source,edits,offset,project}
}
// Native insertion, replacement, deletion and composition can all change
// the DOM directly. Restore only untouched substitutions. If the same
// letters occur at either side of the edit, prefer the actual caret.
function nbLeoChanged(leo,text,caret,edit){
 // Typing then erasing a letter in a generated word restores the original
 // command. A subsequent user edit outside it has a different reading.
 if(edit?.beforePhrase?.text===text){
   const saved=edit.beforePhrase;
   edit.beforePhrase=null;
   edit.restoredPhrase=true;
   return saved
 }
 if(!leo||text===leo.text)return leo;
 const prev=leo.text,delta=text.length-prev.length;
 let a=0,b=prev.length;
 while(a<b&&a<caret&&prev[a]===text[a])a++;
 while(b>a&&b+delta>a&&prev[b-1]===text[b+delta-1])b--;
 const kept=[];
 for(const span of leo.edits){
   const {from,to,value}=span;
   if(to<=a)kept.push(span);
   else if(from>=b)kept.push({...span,from:from+delta,to:to+delta});
   else{
     if(edit)edit.beforePhrase=leo;
     // An introduction can stand for a binding clause. Keep the names
     // when editing its prose, with a separator before the new words.
     if(from<=a&&b<=to&&/^(?:For (?:any|all) |Let .+ be (?:such that|arbitrary))/i.test(value))
       kept.push({from,to:from,value:value.trimEnd()+' '})
   }
 }
 return nbLeoRanges(text,kept)
}
// Use this for selections spanning paragraph boundaries, where the
// retained prefix and suffix come from different manuscript lines.
function nbLeoSlice(edit,from,to){
 const {node,leo}=edit;
 if(!leo)return node.textContent.slice(from,to);
 const edits=leo.edits.filter(e=>e.from>=from&&e.to<=to&&
   (e.from!==e.to||e.to<to||to===leo.text.length))
   .map(e=>({...e,from:e.from-from,to:e.to-from}));
 return stepProjection(leo.text.slice(from,to),edits).text
}
// While an expression is incomplete the writer may no longer recognise
// its premise. Pin the already visible substitutions in this paragraph
// during editing. Revalidate each one against the actual document before
// passing it to the Notebook-only compositor, never to an export.
function nbLeoPending(edit,doc){
 const leo=edit?.leo;
 if(!leo||!edit.dirty||!leo.edits.length||active.displays.writer!=='leo')return;
 const {key}=edit,line=doc.line(key+1),reading=nbPartLine(doc,key);
 if(!leo.source.endsWith(reading.text))return;
 const shift=leo.source.length-reading.text.length;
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
 for(const {from,to,value} of leo.edits){
   const start=from+delta,end=start+value.length;
   delta+=value.length-(to-from);
   if(start<0||reading.text.slice(start,end)!==value)continue;
   const a=position(start),b=position(end);
   if(reading.offset(a)!==start||reading.offset(b)!==end)continue;
   spans.push({from:a,to:b,words:leo.text.slice(from,to)})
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
