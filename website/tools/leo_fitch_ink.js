// Preserve the manuscript and the normal reference hit targets. Add colour
// ranges before display projection so the ink travels with the words.
function leoFitchInk(entry,result){
 if(!leoArgumentInput()||entry.reading.hidden)return;
 const node=entry.box.querySelector('.fitchSentence .visualWords'),source=outputWords.get(node);
 if(!source||source.ink&&source.ink.result===result)return;
 source.ink={step:entry.step,result};
 node.classList.add('leoReading');
 if(node.classList.contains('commentWords'))node.classList.add('leoIgnored');
 else drawDisplayWords(node);
 // A reason separated by an intervening assumption has no contiguous
 // manuscript range in this half-sentence. Join it only in Fitch.
 const c=entry.step.compound;
 if(c?.detached&&!node.parentElement.querySelector('.leoDetached')){
   const why=el('span','leoReading leoDetached');
   let at=c.reasonFrom;
   for(const [from,to] of leoReasonInk(c)){
     why.append(c.reason.slice(at-c.reasonFrom,from-c.reasonFrom),
       el('span','leoInstruction',c.reason.slice(from-c.reasonFrom,to-c.reasonFrom)));
     at=to
   }
   why.append(c.reason.slice(at-c.reasonFrom));
   if(c.reasonFrom<0)node.before(why,' ');
   else node.after(' ',why)
 }
}

function leoProofSourceMarks(scope,step,marks=[]){
 const {raw}=step;
 sourceMarks(scope,step.index,(from,len,cls)=>{
   // Generic source highlighting assumes every command begins with a
   // keyword. For “P(a) (Goal)” the command is implicit. Only the actual
   // goal phrase, if present, is an instruction (see leoFitchMarks).
   if(step.argumentInput&&step.cmd==='goal'&&cls==='kw goal')return;
   // Let the scoped phrase reader decide about the whole postfix.
   // A generic highlight of “true” would split a declared “() is true”.
   if(step.argumentInput&&cls==='inferenceWord'&&/^true$/i.test(raw.slice(from,from+len))&&
      /\bis\s+$/i.test(raw.slice(0,from)))return;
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
 if(/\bis\s+true\b/i.test(step.raw)){
   for(const {from,to} of leoTruthPhrases(step.raw,nbPins(editor.state.doc,step.physical)))
     keyword(leoOffset(from),leoOffset(to))
 }
 if(step.compound){
   for(const [from,to] of leoClauseInstructions(step.compound))
     keyword(leoOffset(from),leoOffset(to))
 }else if(goal){
   const word=goal.match(leoGoalWord);
   const prefix=goal.slice(0,word.index);
   // A prefatory aside does not become part of the instruction.
   const subject=prefix.match(/(?:\b(?:we|i|our|my|the)\s+)?$/i);
   const from=prefix.length-subject[0].length;
   ignore(start,from);keyword(from,goal.length)
 }else{
   const lead=step.leoLead||leoSimpleLead(text.slice(start))||(leoStarter(text)&&text.slice(start).match(/^[a-z]+/i)[0]);
   if(lead&&text.startsWith(lead,start)){
     keyword(start,start+lead.length)
   }
 }
 if(!step.compound&&(step.referenceEnd||/^By\b/.test(text))){
   const bridge=text.match(/,\s*(we obtain|it follows that)\s+/i);
   if(bridge)keyword(bridge.index,bridge.index+bridge[0].length)
 }
 const rows=structure(editor.state.doc).rows;
 for(const {from,to} of leoProofGaps(rows,step,result))ignore(leoOffset(from),leoOffset(to));
 return marks.concat(extra)
}
function leoFitchSpans(text,marks,env,step){
 const group=structure(editor.state.doc).rows[step.physical]?.paragraph;
 const keep=manuscriptAuthorship(step)||leoKeepsWords(group,step);
 return keep?leoWrittenSpans(text,marks,env):leoSeparatedSpans(text,marks,env,readerSpans)
}
