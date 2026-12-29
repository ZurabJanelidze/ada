// Only the connective and rule are instructions. Substitution values
// and their parameters are mathematical expressions.
function leoReasonInk(c,prefix=false){
 const ranges=[],terms=[];
 for(const input of c.justification?.inputs||[]){
   if(input.from>=0)terms.push([input.from,input.to]);
   if(input.parameterFrom>=0)terms.push([input.parameterFrom,input.parameterTo])
 }
 for(const t of c.justification?.terms||[])terms.push([t.from,t.to]);
 // A premise such as P(x) in “Since P(x), we get Q(x) by Lemma 1”
 // is recorded beside the references, with a source-relative offset.
 const why=c.justification;
 for(const ref of why?.references||[]){
   if((why.kind==='citation'||why.kind==='application'&&ref.raw!==why.reference)&&
      /[=≠∈∉⊆→↔∧∨⇒⇔¬<>]|\p{L}[\p{L}\p{N}_′]*\(/u.test(ref.raw))
     terms.push([ref.from,ref.to])
 }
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

// One set of instruction boundaries for the manuscript and the Fitch
// projection. A detached reason lives in a different manuscript slice.
function leoClauseInstructions(c){
 const ranges=c.leadTo>c.leadFrom?[[c.leadFrom,c.leadTo]]:[];
 if(c.definition)ranges.push([c.definition.separator,c.definition.end]);
 if(c.conversion)ranges.push([c.conversion.from,c.conversion.to]);
 if(c.prefix)ranges.push(...leoReasonInk(c,true));
 if(c.reason&&!c.detached)ranges.push(...leoReasonInk(c));
 return ranges
}
function leoSimpleLead(raw){
 const recap=raw.match(leoRecapLead)?.[0];
 if(recap)return recap;
 if(!leoStarter(raw))return;
 const lead=leoClauseAt(raw,raw,0);
 if(lead&&lead.role!=='reason')return raw.slice(0,lead.leadTo)
}
function leoManuscriptMarks(step,marks){
 if(!step?.argumentInput||!step.raw)return marks;
 const c=step.compound,ranges=c?leoClauseInstructions(c):[];
 if(c?.reason&&!c.detached&&c.reasonTo<c.bodyFrom&&/^[,;]\s*$/.test(step.raw.slice(c.reasonTo,c.bodyFrom))){
   // A bare claim after a citation starts after the separating comma.
   ranges.push([c.reasonTo,c.bodyFrom])
 }else if(step.referenceEnd){
   const end=step.referenceEnd;
   const bridge=step.raw.slice(end).match(/^, (?:we obtain|it follows that) /);
   if(bridge)ranges.push([0,end+bridge[0].length])
 }else if(!c){
   const raw=step.raw.replace(leoClauseLabel,''),start=step.raw.length-raw.length;
   const lead=step.cmd==='goal'?leoGoalLead(raw):leoSimpleLead(raw);
   if(lead)ranges.push([start,start+lead.length])
 }
 return ranges.length?marks.concat(ranges.map(([from,to])=>({from,to,cls:'proofWord leoInstruction'}))):marks
}
function leoLiteralSpans(text,marks,env){
 return visualSpans(text,expressionMask(text,marks),env,marks)
}
// Split before template matching. Blanking instruction words alone can
// still let an infix template span the gap and join two separate terms.
// Each returned range stays in the original, editable sentence coordinates.
function leoSeparatedSpans(text,marks,env,readSpan){
 const barriers=marks.filter(m=>m.cls==='leoIgnored'||m.cls==='leoInstruction'||m.cls==='proofWord leoInstruction').sort((a,b)=>a.from-b.from);
 if(!barriers.length)return readSpan(text,marks,env);
 const spans=[];
 let offset=0;
 function read(end){
   if(end<=offset||!text.slice(offset,end).trim())return;
   const local=marks.filter(m=>m.from<end&&m.to>offset).map(m=>({...m,
     from:Math.max(0,m.from-offset),to:Math.min(m.to,end)-offset}));
   for(const s of readSpan(text.slice(offset,end),local,env))
     spans.push({...s,from:offset+s.from,to:offset+s.to})
 }
 for(const {from,to,cls} of barriers){
   read(from);
   // Without automatic math the print fallback guesses formulas in
   // unmarked prose. Give it only the gaps between instructions, keeping
   // each existing link (including its printed number) intact.
   if(!env?.all&&cls==='proofWord leoInstruction'){
     let at=Math.max(offset,from);
     function prose(end){
       if(at<end)spans.push({from:at,to:end,words:text.slice(at,end),logicProseEnd:end})
     }
     for(const link of marks.filter(m=>m.ref&&m.from<to&&m.to>at).sort((a,b)=>a.from-b.from)){
       prose(link.from);
       at=Math.max(at,link.to)
     }
     prose(to)
   }
   offset=Math.max(offset,to)
 }
 read(text.length);
 return spans
}
