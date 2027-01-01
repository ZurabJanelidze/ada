// The editable paragraph owns this queue. The sink records ordinary text
// revisions, with one history boundary per word. No reader, worker,
// proof state or rendering settings are required to accept an edit.
class NotebookInput{
 constructor(commit){this.commit=commit;this.pending=null}
 unschedule(){
   clearTimeout(this.timer);
   if(this.idle!=null)cancelIdleCallback(this.idle);
   this.idle=null
 }
 push(edit,visible,pos){
   const prior=this.pending,words=prior?.words||[];
   const word={...edit.pendingWord};
   if(prior){
     if(word.join)word.join=prior.word.join;
     else words.push({visible:prior.visible,pos:prior.pos,word:prior.word})
   }
   this.unschedule();
   const next=this.pending={edit,visible,pos,word,words};
   const commit=()=>{if(this.pending===next)this.flush()};
   this.timer=setTimeout(()=>{
     if(typeof requestIdleCallback==='function')this.idle=requestIdleCallback(commit,{timeout:160});
     else commit()
   },220)
 }
 flush(){
   if(!this.pending)return;
   const batch=this.pending;
   this.pending=null;
   this.unschedule();
   this.commit(batch)
 }
}

function stepProjection(raw,edits){
 let start=0,text='';
 for(const {from,to,value} of edits){
   text+=raw.slice(start,from)+value;start=to
 }
 function offset(pos){
   let delta=0;
   for(const {from,to,value} of edits){
     if(pos<=from)break;
     if(pos<to)return from+delta+Math.min(pos-from,value.length);
     delta+=value.length-(to-from)
   }
   return pos+delta
 }
 return {text:text+raw.slice(start),offset}
}
// Map the words already on the page to stored text. No parser is needed
// to preserve untouched text when a user edits a displayed sentence.
function nbVisibleReading(source,runs){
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
 return nbTextRanges(text+source.slice(end),edits)
}
function nbTextRanges(text,edits){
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
function nbTextChange(wording,text,caret,edit){
 // Typing then erasing a letter in a generated word restores the original
 // command. A subsequent user edit outside it has a different reading.
 if(edit?.beforePhrase?.text===text){
   const saved=edit.beforePhrase;
   edit.beforePhrase=null;
   edit.restoredPhrase=true;
   return saved
 }
 if(!wording||text===wording.text)return wording;
 const prev=wording.text,delta=text.length-prev.length;
 let a=0,b=prev.length;
 while(a<b&&a<caret&&prev[a]===text[a])a++;
 while(b>a&&b+delta>a&&prev[b-1]===text[b+delta-1])b--;
 const kept=[];
 for(const span of wording.edits){
   const {from,to,value}=span;
   if(to<=a)kept.push(span);
   else if(from>=b)kept.push({...span,from:from+delta,to:to+delta});
   else if(!value&&text.slice(a,b+delta)==='\u200a'&&prev.slice(from,to).trim()==='and'){
     // A break in the printed “and ” must not copy either fragment
     // into the manuscript, even before the next layout pass.
     if(from<a)kept.push({from,to:a,value});
     if(to>b)kept.push({from:b+delta,to:to+delta,value})
   }
   else{
     if(edit)edit.beforePhrase=wording;
     // An introduction can stand for a binding clause. Keep the names
     // when editing its prose, with a separator before the new words.
     if(from<=a&&b<=to&&/^(?:For (?:any|all) |Let .+ be (?:such that|arbitrary))/i.test(value))
       kept.push({from,to:from,value:value.trimEnd()+' '})
   }
 }
 return nbTextRanges(text,kept)
}
// Use this for selections spanning paragraph boundaries, where the
// retained prefix and suffix come from different manuscript lines.
function nbTextSlice(edit,from,to){
 const {node,wording}=edit;
 if(!wording)return node.textContent.slice(from,to);
 const edits=wording.edits.filter(e=>e.from>=from&&e.to<=to&&
   (e.from!==e.to||e.to<to||to===wording.text.length))
   .map(e=>({...e,from:e.from-from,to:e.to-from}));
 return stepProjection(wording.text.slice(from,to),edits).text
}
