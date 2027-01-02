// Explicit expressions and applications are opaque at this layer.
function leoReadingWords(body){
 const words=[];
 let start=0,depth=0,math=false;
 for(let i=0;i<=body.length;i++){
   const ch=body[i];
   if(ch==='$'&&body[i-1]!=='\\'&&(math||body.indexOf('$',i+1)>i))math=!math;
   if(!math&&i<body.length){
     if('([{⟨'.includes(ch))depth++;
     else if(')]}⟩'.includes(ch)&&depth)depth--
   }
   if(i<body.length&&(math||depth||!/[\s,;]/u.test(ch)))continue;
   if(start<i)words.push({from:start,to:i,text:body.slice(start,i)});
   if(ch===','||ch===';')words.push({from:i,to:i,text:'',cut:true});
   start=i+1
 }
 return words
}

function leoProtectPins(body,words,pins,aliases){
 // Protect only the matching occurrence, including the reader's optional
 // articles. A pin for “() is red” cannot protect “is” in “y is blue”.
 const names=new Map();
 for(const token of pins){
   const pieces=token.split('[]');
   for(const [k,piece] of pieces.entries()){
     const literal=piece.trim();
     if(!literal)continue;
     const pattern=pieces.length===1?literal:literal.replace(/(?<!\S)(?:an?|the)\s+(?=\p{L})/giu,'');
     const parts=pattern.split(/\s+/),head=parts[0];
     if(!body.includes(head))continue;
     if(!names.has(head))names.set(head,[]);
     names.get(head).push({parts,token,literal,before:k>0,after:k+1<pieces.length})
   }
 }
 for(const [i,w] of words.entries()){
   for(const {parts,token,literal,before,after} of names.get(w.text)||[]){
     if(before&&!words[i-1]?.text)continue;
     // A named postfix such as P() is true must not protect the same
     // words after a different application such as F(x).
     if(before&&!after&&/^is\s+true$/i.test(literal)&&/^[\p{L}\p{N}_′]+\[\]/u.test(token)&&
        !words[i-1].text.startsWith(token.slice(0,token.indexOf('[]'))+'('))continue;
     let j=i+1;
     if(!parts.slice(1).every(word=>{
       if((before||after)&&words[j]?.text!==word&&/^(?:an?|the)$/i.test(words[j]?.text))j++;
       return words[j++]?.text===word
     })||after&&!words[j]?.text)continue;
     for(let k=i-Number(before);k<j+Number(after);k++)words[k].keep=true;
     if(aliases&&(before||after)){
       const actual=body.slice(w.from,words[j-1].to);
       if(actual!==literal)aliases.add(token.replace(literal,()=>actual))
     }
   }
 }
}

// “P is true” affirms P. Match the postfix only at the surface of
// the statement. A declared phrase such as “() is true” owns its words.
function leoTruthPhrases(body,pins){
 if(!/\bis\s+true\b/i.test(body))return [];
 const mask=leoReasonMask(body),spans=[];
 let protectedWords;
 for(const m of mask.matchAll(/(?<=\s)is\s+true\b(?=\s*(?:$|[.,;:]|\(|(?:and|or|then|iff|implies|by|from|since|because|we)\b))/gi)){
   if(!/[^\s,;:]\s*$/.test(mask.slice(0,m.index)))continue;
   if(pins&&!protectedWords){
     protectedWords=leoReadingWords(body.replace(/[.]\s*$/,''));
     leoProtectPins(body,protectedWords,Array.from(pins).filter(pin=>/\bis\s+true\b/i.test(pin)))
   }
   if(protectedWords?.some(w=>w.from===m.index&&w.keep))continue;
   spans.push({from:m.index,to:m.index+m[0].length})
 }
 return spans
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
// Recognise citations before splitting a step into prose and formulas.
// The ranges stay relative to the original source, including hidden inputs.
function leoWrittenSpans(text,marks,env){
 const edits=active.displays.applyCitationSettings?proofDetailEdits(text,marks):[];
 // Preserve the literal introduction and colon while joining the visible
 // references exactly as in a generated simultaneous rewrite.
 if(env?.writer==='leo'&&active.displays.applyCitationSettings&&
    active.displays.showSpecialisations===false&&/\sand by\s/i.test(text)){
   const lead=/^\s*(?:\[[\d.]+\]\s*)?(?=Conclude by )/i.exec(text);
   if(lead){
     const from=lead[0].length;
     const s={raw:text,body:text.slice(from),from,marks};
     const header=writerHeader(s);
     const shown=header&&writerCitationList(s,header,active.displays.showPartNumbers===false);
     if(shown)writerJoinCitations(shown,header.delimiter,edits)
   }
 }
 // A manually closed subargument can start its assertion with the same
 // "we have" already supplied by the closing phrase. Hide only that lead
 // when the reader marked it as an inference, leaving the assertion intact.
 const closing=/^\s*(?:\[[\d.]+\]\s*)?We have shown that\s+(we have\s+)(?=\S)/i.exec(text);
 if(closing&&env?.writer==='leo'){
   const to=closing[0].length,from=to-closing[1].length;
   if(marks.some(m=>m.from===from&&m.to===from+closing[1].trimEnd().length&&m.cls==='inferenceWord'))
     edits.push({from,to,words:'',writer:true})
 }
 if(!edits.length)return leoSeparatedSpans(text,marks,env,leoLiteralSpans);
 const barriers=edits.map(({from,to})=>({from,to,cls:'leoIgnored'}));
 const spans=leoSeparatedSpans(text,marks.concat(barriers),env,leoLiteralSpans);
 return spans.filter(s=>!edits.some(e=>e.from<s.to&&s.from<e.to))
   .concat(edits).sort((a,b)=>a.from-b.from||a.to-b.to)
}
// Split before template matching. Blanking instruction words alone can
// still let an infix template span the gap and join two separate terms.
// Each returned range stays in the original, editable sentence coordinates.
function leoSeparatedSpans(text,marks,env,readSpan){
 if(/\bis\s+true\b/i.test(text)&&!marks.some(m=>m.cls==='leoInstruction'&&/^is\s+true$/i.test(text.slice(m.from,m.to)))){
   const phrases=leoTruthPhrases(text,env?.pins||env?.tokens);
   if(phrases.length)marks=marks.concat(phrases.map(p=>({...p,cls:'proofWord leoInstruction'})))
 }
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
