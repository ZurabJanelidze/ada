// Keep proof coordinates in the checker and the editable manuscript. Project
// only parsed marks and references, leaving formulas and comments alone.
function proofStepWords(rows,step){
 const labels=[];
 for(const tag of [step.mark,...step.tags||[]]){
   const words=stepTagLabel(rows,step,tag);
   if(words)labels.push({from:tag.from,to:tag.to,words,cls:'stepNumber',stepWord:true})
 }
 for(const {from,to,words} of numericStepSites(rows,step))
   labels.push({from,to,words,cls:'stepNumber',stepWord:true});
 return labels
}
function proofStepText(rows,step){
 let text=step.raw??step.line.text;
 for(const {from,to,words} of proofStepWords(rows,step).sort((a,b)=>b.from-a.from))
   text=text.slice(0,from)+words+text.slice(to);
 return text
}
function proofStepMessage(rows,text){
 return text?.replace(/@(?:[A-Za-z_]\w*\.)?\d+(?:\.\d+)*(?:#\d+)?/g,ref=>displayReference(rows,ref))
}
// Computed and polished proofs have private stamps before insertion. Use
// their recorded indentation to reconstruct the same parent path, retaining
// any actual sentences preceding a search within the proof.
function previewStepWords(parts){
 const edits=new Map();
 if(!parts.some(p=>/\[\d+(?:\.\d+)+\]/.test(p.text)))return edits;
 const first=parts.find(p=>p.rows);
 if(!first)return edits;
 const steps=first.rows.slice(0,first.at).filter(r=>r.physical!=null);
 const path=steps.at(-1)?.visibleIn?.slice()||[],base=path.length;
 const local=[{paragraph:{steps}}];
 for(const part of parts){
   if(!part.rows||part.comment||isComment(part.text))continue;
   const row=part.rows[part.at];
   if(part.explicit){
     edits.set(part,proofStepWords(part.rows,row));
     continue
   }
   const depth=base+part.depth;
   if(depth<path.length)path.length=depth;
   if(depth>path.length)path.push(steps.length+1);
   const step={stamp:row.stamp,cmd:row.cmd,physical:0,path:path.slice(),raw:part.text,...labelParts(part.text,true)};
   steps.push(step);
   if(step.mark||step.tags.length)edits.set(part,step)
 }
 for(const [part,step] of edits)if(!part.explicit)edits.set(part,proofStepWords(local,step));
 return edits
}
