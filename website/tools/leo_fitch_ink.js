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
   if(from>=0&&from+len<=raw.length)marks.push({from,to:from+len,cls})
 },raw);
 marks.push(...proofStepWords(scope,step),...citationPartSites(scope,step.index));
 return marks
}

// Only the connective and rule are instructions. Substitution values
// and their parameters are mathematical expressions.
function leoReasonInk(c,prefix=false){
 const ranges=[],terms=[];
 for(const input of c.justification?.inputs||[]){
   if(input.from>=0)terms.push([input.from,input.to]);
   if(input.parameterFrom>=0)terms.push([input.parameterFrom,input.parameterTo])
 }
 for(const t of c.justification?.terms||[])terms.push([t.from,t.to]);
 const end=prefix?c.prefixTo:c.reasonTo;
 let at=prefix?c.prefixFrom:c.reasonFrom;
 for(const [a,b] of terms.sort((x,y)=>x[0]-y[0])){
   if(c.reasonFrom+b<=at||c.reasonFrom+a>=end)continue;
   if(at<c.reasonFrom+a)ranges.push([at,c.reasonFrom+a]);
   at=c.reasonFrom+b
 }
 if(at<end)ranges.push([at,end]);
 return ranges
}
function leoFitchMarks({text,marks,ink:{step,result},leoOffset=at=>at}){
 const extra=[];
 const paint=(from,to,cls)=>{if(from>=0&&to>from)extra.push({from,to,cls})};
 const keyword=(from,to)=>paint(from,to,'leoInstruction');
 const ignore=(from,to)=>paint(from,to,'leoIgnored');
 const start=text.length-text.trimStart().length;
 const goal=step.cmd==='goal'&&leoGoalLead(text);
 if(step.compound){
   const c=step.compound;
   keyword(leoOffset(c.leadFrom),leoOffset(c.leadTo));
   if(c.prefix)for(const [from,to] of leoReasonInk(c,true))keyword(leoOffset(from),leoOffset(to));
   if(c.reason&&!c.detached)for(const [from,to] of leoReasonInk(c))keyword(leoOffset(from),leoOffset(to))
 }else if(goal){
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
 if(!step.compound&&(step.referenceEnd||/^By\b/.test(text))){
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
