// Preserve the manuscript and the normal reference hit targets. Add colour
// ranges only on the final projected reading, after label renumbering.
function leoFitchInk(entry,result){
 if(!leoArgumentInput()||entry.reading.hidden)return;
 const node=entry.box.querySelector('.fitchSentence .visualWords'),source=outputWords.get(node);
 if(!source||source.ink&&source.ink.result===result)return;
 source.ink={step:entry.step,result};
 node.classList.add('leoReading');
 if(node.classList.contains('commentWords'))node.classList.add('leoIgnored');
 else drawDisplayWords(node)
}

function leoFitchMarks(text,marks,{step,result}){
 const extra=[];
 const paint=(from,to,cls)=>{if(from>=0&&to>from)extra.push({from,to,cls})};
 const keyword=(from,to)=>paint(from,to,'leoInstruction');
 const ignore=(from,to)=>paint(from,to,'leoIgnored');
 const start=text.length-text.trimStart().length;
 let end=start;
 const goal=step.cmd==='goal'&&leoGoalLead(text);
 if(goal){
   const word=goal.match(leoGoalWord);
   const prefix=goal.slice(0,word.index);
   // A prefatory aside does not become part of the instruction.
   const subject=prefix.match(/(?:\b(?:we|i|our|my|the)\s+)?$/i);
   const from=prefix.length-subject[0].length;
   ignore(start,from);keyword(from,goal.length);end=goal.length
 }else{
   const lead=step.leoLead||text.match(leoRecapLead)?.[1]||leoStarter(text);
   if(lead&&text.startsWith(lead,start)){
     end=start+lead.length;keyword(start,end)
   }
 }
 if(step.referenceEnd||/^By\b/.test(text)){
   const bridge=text.match(/,\s*(we obtain|it follows that)\s+/i);
   if(bridge)keyword(bridge.index,bridge.index+bridge[0].length)
 }
 // Take the actual discarded edges from the interpreter. Repeated words
 // inside the retained formula, names and citation labels are untouched.
 let cursor=end;
 for(const [piece,retained] of result?.ignoredProse||[]){
   const pos=text.indexOf(piece,cursor);
   if(pos<0)continue;
   cursor=pos+piece.length;
   if(!retained){ignore(pos,cursor);continue}
   const keep=pos+piece.indexOf(retained);
   ignore(pos,keep);ignore(keep+retained.length,cursor)
 }
 // Until there is a reading, distinguish ordinary surrounding prose from
 // symbolic applications. Checked phrasing always wins, including names
 // such as "is a group" which are part of a declared formulator.
 if(!result?.value&&!result?.ignoredProse&&/[()[\]]/.test(text)){
   for(const w of text.matchAll(/\p{L}[\p{L}\p{M}]+/gu)){
     const a=w.index,b=a+w[0].length;
     if(a<end||marks.some(m=>m.from<b&&a<m.to)||/[\w[(]/u.test(text[b]||'')||
        /[[(]/.test(text[a-1]||'')||!/(?:^|[\s,;])$/u.test(text.slice(Math.max(0,a-1),a)))continue;
     if(!/^(?:Truth|Contradiction)$/i.test(w[0]))ignore(a,b)
   }
 }
 return marks.concat(extra)
}
