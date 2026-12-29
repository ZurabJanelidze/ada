// Preserve the manuscript and the normal reference hit targets. Add colour
// ranges before display projection so the ink travels with the words.
function leoFitchInk(entry,result){
 if(!leoArgumentInput()||entry.reading.hidden)return;
 const node=entry.box.querySelector('.fitchSentence .visualWords'),source=outputWords.get(node);
 if(!source||source.ink&&source.ink.result===result)return;
 source.ink={step:entry.step,result};
 node.classList.add('leoReading');
 if(node.classList.contains('commentWords'))node.classList.add('leoIgnored');
 else drawDisplayWords(node)
}

function leoProofSourceMarks(scope,step,marks=[]){
 const {raw}=step;
 sourceMarks(scope,step.index,(from,len,cls)=>{
   // Generic source highlighting assumes every command begins with a
   // keyword. For “P(a) (Goal)” the command is implicit. Only the actual
   // goal phrase, if present, is an instruction (see leoFitchMarks).
   if(step.argumentInput&&step.cmd==='goal'&&cls==='kw goal')return;
   if(from>=0&&from+len<=raw.length)marks.push({from,to:from+len,cls})
 },raw);
 marks.push(...proofStepWords(scope,step),...citationPartSites(scope,step.index));
 return marks
}

function leoFitchMarks({text,marks,ink:{step,result},leoOffset=at=>at}){
 const extra=[];
 const paint=(from,to,cls)=>{if(from>=0&&to>from)extra.push({from,to,cls})};
 const keyword=(from,to)=>paint(from,to,'leoInstruction');
 const ignore=(from,to)=>paint(from,to,'leoIgnored');
 const start=text.length-text.trimStart().length;
 const goal=step.cmd==='goal'&&leoGoalLead(text);
 if(goal){
   const word=goal.match(leoGoalWord);
   const prefix=goal.slice(0,word.index);
   // A prefatory aside does not become part of the instruction.
   const subject=prefix.match(/(?:\b(?:we|i|our|my|the)\s+)?$/i);
   const from=prefix.length-subject[0].length;
   ignore(start,from);keyword(from,goal.length)
 }else{
   const lead=step.leoLead||text.match(leoRecapLead)?.[1]||(leoStarter(text)&&text.slice(start).match(/^[a-z]+/i)[0]);
   if(lead&&text.startsWith(lead,start)){
     keyword(start,start+lead.length)
   }
 }
 if(step.referenceEnd||/^By\b/.test(text)){
   const bridge=text.match(/,\s*(we obtain|it follows that)\s+/i);
   if(bridge)keyword(bridge.index,bridge.index+bridge[0].length)
 }
 const rows=structure(editor.state.doc).rows;
 for(const {from,to} of leoProofGaps(rows,step,result))ignore(leoOffset(from),leoOffset(to));
 return marks.concat(extra)
}

// Typesetting replaces a formula with a single DOM node. Split before
// rendering, even in "render all" mode, so TeX cannot swallow orange prose.
function leoFitchSpans(text,marks,env){
 const barriers=marks.filter(m=>m.cls==='leoIgnored'||m.cls==='leoInstruction').sort((a,b)=>a.from-b.from);
 if(!barriers.length)return readerSpans(text,marks,env);
 const spans=[];
 let offset=0;
 function read(end){
   if(end<=offset||!text.slice(offset,end).trim())return;
   const local=marks.filter(m=>m.from<end&&m.to>offset).map(m=>({...m,
     from:Math.max(0,m.from-offset),to:Math.min(m.to,end)-offset}));
   for(const s of readerSpans(text.slice(offset,end),local,env))
     spans.push({...s,from:offset+s.from,to:offset+s.to})
 }
 for(const {from,to} of barriers){read(from);offset=Math.max(offset,to)}
 read(text.length);
 return spans
}
