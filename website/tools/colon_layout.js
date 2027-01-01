// Measure only the continuous expression directly after an outer colon.
// Keep source offsets so displays, references and editable text stay intact.
function colonExpressions(raw,from,spans,marks,env){
   const endsWithColon=p=>marks&&p.words?.trimEnd().endsWith(':');
   if(!raw.includes(':')&&!spans.some(endsWithColon))return [];
   const ranges=[],boundaries=new Set();
   for(const m of marks||[])if(/^(?:proofWord|inferenceWord|citation|ref|label|stepNumber)\b/.test(m.cls))
     boundaries.add(m.from);
   let depth=0,colon=-1,j=0;
   let bracketEnds,rawRanges;
   const nativeRanges=()=>rawRanges??=nbRawRanges(raw);
   function commentEnd(mark,part){
     let start=mark+1;
     while(start<raw.length&&/\s/.test(raw[start]))start++;
     if(part?.from===start){
       if(part.tex)return !part.block&&!hasLayout(part.tex)?part.to:0;
       // A literal can be a single word span in Source and the reader,
       // or a fixed-width run with separate boundary spaces on paper.
       if(raw.startsWith('{{',start)){
         const piece=headingPieces(raw.slice(start)).next().value;
         if(piece?.ada?.trim()){
           const stop=start+piece.to;
           // Keep a boundary space supplied by the surrounding prose
           // just once. The source offsets still cover the full literal.
           if(part.words!==undefined&&part.to===stop){
             let words=part.words;
             if(start>mark+1)words=words.trimStart();
             if(/\s/.test(raw[stop]||''))words=words.trimEnd();
             if(words!==part.words)spans[j]={...part,words}
           }
           return stop
         }
       }
     }
     if(!bracketEnds){
       bracketEnds=new Map();
       for(const {from,to} of nativeRanges()){
         // Leave an unfinished group, a label or the wordmark alone.
         let level=0;
         for(let k=from;k<to;k++)if(raw[k]==='[')level++;else if(raw[k]===']')level--;
         if(!level&&raw[to-1]===']')bracketEnds.set(from,to)
       }
     }
     return bracketEnds.get(start)||0
   }
   function finish(end){
     while(end>colon+1&&/\s/.test(raw[end-1]))end--;
     return end>colon+1&&/[^\s.,;]/.test(raw.slice(colon+1,end))?[[colon,end]]:[]
   }
   for(let i=from;i<raw.length;i++){
     while(spans[j]?.to<=i)j++;
     const part=spans[j];
     if(part?.from<=i){
       // An implicit premise can supply “We always have:” or “We define:”.
       if(!depth&&colon<0&&endsWithColon(part)){
         colon=part.to-1;
         // An introduction to a whole assertion binds all its parts,
         // including the prose connective between the two formula spans.
         if(part.assertionEnd>part.to){
           if(spans.some(p=>p.from>=part.to&&p.from<part.assertionEnd&&
               (p.ref||p.block||p.tex&&hasLayout(p.tex))))return [];
           return finish(part.assertionEnd)
         }
       }
       else if(colon>=0){
         if(part.block||part.tex&&hasLayout(part.tex))return [];
         if(!depth&&(part.ref||part.words?.trim()||/^\\textrm\{[^{}]+\}$/.test(part.tex)))return finish(i)
       }
       i=part.to-1;continue
     }
     const c=raw[i];
     if(c==='\\'){i++;continue}
     // Render All can put the brackets of [:] in separate math spans
     // and leave the colon in plain text. The skipped brackets then
     // contribute no depth. Use the source to protect internal colons.
     if(c===':'&&!depth&&nativeRanges().some(r=>r.from<=i&&i<r.to))continue;
     if(!depth&&colon>=0){
       if(c===','||c===';'||c==='.'&&!/\d/.test(raw[i+1]))return finish(i+1);
       if(boundaries.has(i)||c===':'&&!(raw[i-1]===']'&&raw[i+1]==='['))return finish(i);
       // Plain manuscripts may have no TeX spans. Preserve applications
       // and declared word-form formulators, but stop at intervening prose.
       if(/\p{L}/u.test(c)&&/\p{L}/u.test(raw[i+1]||'')){
         const name=raw.slice(i).match(/^[\p{L}\p{M}\p{N}_'′]+/u)[0];
         if(name!=='Truth'&&raw[i+name.length]!=='('&&!env.tokens.some(t=>t.includes(name)))return finish(i);
         i+=name.length-1;continue
       }
     }
     if('([{⟨'.includes(c)){depth++;continue}
     if(')]}⟩'.includes(c)){depth=Math.max(0,depth-1);continue}
     if(depth)continue;
     if(c===':'&&colon<0&&raw[i-1]!==':'&&!/[:=/]/.test(raw[i+1])&&
       !(raw[i-1]===']'&&raw[i+1]==='[')&&!(/\d/.test(raw[i-1])&&/\d/.test(raw[i+1]))){
       if(marks)colon=i;
       // In a comment only a recognised inline expression can start a
       // group. Never search ahead through intervening commentary.
       else{
         const end=commentEnd(i,part);
         if(end){
           ranges.push([i,end+(/[.,;]/.test(raw[end]||'')?1:0)]);
           i=end-1
         }
       }
     }
   }
   return colon<0||depth?ranges:finish(raw.length)
}
// Use the same line fitter for a whole symbolic equivalence even when
// there is no colon. Never guess from the word "iff" in prose or a title.
function outerColonTails(raw,from,spans,marks,env,equivalences){
 const ranges=env?.convention===3?colonExpressions(raw,from,spans,marks,env):[];
 if(!equivalences?.length||!marks)return ranges;
 function symbolic(a,b){
   const span=spans.find(s=>s.from===a&&s.to===b&&s.tex);
   return span&&!span.block&&!span.stop&&!span.ref&&!hasLayout(span.tex)&&
     !/\\(?:textrm|text)\{/.test(span.tex)
 }
 for(const [a,b,c,d] of equivalences){
   if(a<from||!symbolic(a,b)||!symbolic(c,d))continue;
   let start=a,end=d;
   // A verbal quantifier may already own the adjacent parentheses.
   // Never split its replacement in the middle to box the equivalence.
   while(start>from&&raw[start-1]==='('&&raw[end]===')'&&
         !spans.some(s=>s.from<start&&start<=s.to||s.from<=end&&end<s.to)){
     start--;end++
   }
   if(/[.,;]/.test(raw[end]||''))end++;
   // The first operand may already be the tail of a literal or
   // generated colon. Extend that group, never create overlapping boxes.
   const existing=ranges.find(([mark,stop])=>mark<start&&start<stop);
   if(existing)existing[1]=Math.max(existing[1],end);
   else if(!ranges.some(([mark,stop])=>mark<end&&start<stop))ranges.push([start-1,end])
 }
 return ranges.sort((a,b)=>a[0]-b[0])
}
 function colonLayout(raw,from,spans,gap,marks,env,equivalences){
   const ranges=outerColonTails(raw,from,spans,marks,env,equivalences);
   if(!ranges.length)return;
   let at=from,k=0;
   function take(stop){
     let result='';
     while(k<spans.length&&spans[k].from<stop){
       const part=spans[k++];
       if(part.from<at)continue;
       result+=gap(raw.slice(at,part.from))+(part.ref||renderPart(part,raw));
       at=part.to
     }
     result+=gap(raw.slice(at,stop));at=stop;
     return result
   }
   let value='';
   for(const [mark,end] of ranges){
     value+=raw[mark]===':'?take(mark)+':':take(mark+1).trimEnd();
     at=mark+1;
     while(at<end&&/\s/.test(raw[at]))at++;
     const tail=take(end).trimStart();
     if(tail)value+=(mark<from?'':' ')+(tail.includes('\\[')?tail:'\\adacolon{'+tail+'}')
   }
   return value+take(raw.length)
 }
