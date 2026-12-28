// A single editable paragraph can contain many sentences. Use its existing
// local labels and visible part numbers to map the selection to proof steps.
function nbLeoSentence(doc,edit,a,b){
 if(!edit||edit.field||active.displays.writer!=='leo'||edit.context.explicitComment||
    edit.key>=doc.lines)return;
 const value=edit.node.textContent;
 let index=edit.sentenceIndex;
 if(!index||index.doc!==doc||index.value!==value){
   const row=structure(doc).rows[edit.key];
   if(!row||row.cluster||isRoot(row.cmd)||row.reservation||nbTeXSource(row.line.text)!==null)return;
   const parts=nbPartLine(doc,edit.key),prefix=value.lastIndexOf(parts.text);
   if(prefix<0||!value.trim()||isComment(row.line.text))return;
   const steps=[];
   if(row.paragraph)for(const step of row.steps){
     const offset=step.from-row.line.from,from=prefix+parts.offset(offset);
     steps.push({offset,from,to:prefix+parts.offset(offset+step.raw.length),step})
   }
   index=edit.sentenceIndex={doc,value,row,steps}
 }
 const {row,steps}=index,key=edit.key;
 if(!steps.length){
   if(!row.cmd||['qed','proof','inherit','prooflink'].includes(row.cmd))return;
   return {key,whole:value,id:'statement'}
 }
 const start=Math.min(a,b),end=Math.max(a,b);
 const selected=new Map();
 const at=pos=>steps.findLast(t=>t.from<=pos)||steps[0];
 const left=at(start),right=at(end>start?end-1:end);
 for(const t of steps){
   if(t.from<left.from||t.from>right.from||t.step.comment||
      t.step.cmd==='qed'&&steps.length===1)continue;
   const text=value.slice(t.from,t.to);
   if(text)selected.set(t.offset,text)
 }
 if(selected.size)return {key,steps:selected,id:[...selected.keys()].join(',')}
}
