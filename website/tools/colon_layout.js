// Measure only the continuous expression directly after an outer colon.
// Keep source offsets so displays, references and editable text stay intact.
function outerColonTails(raw,from,spans,marks,env){
   const endsWithColon=p=>p.words?.trimEnd().endsWith(':');
   if(!raw.includes(':')&&!spans.some(endsWithColon))return [];
   const ranges=[],boundaries=new Set();
   for(const m of marks||[])if(/^(?:proofWord|inferenceWord|citation|ref|label|stepNumber)\b/.test(m.cls))
     boundaries.add(m.from);
   let depth=0,colon=-1,j=0;
   function finish(end){
     while(end>colon+1&&/\s/.test(raw[end-1]))end--;
     return end>colon+1&&/[^\s.,;]/.test(raw.slice(colon+1,end))?[[colon,end]]:[]
   }
   for(let i=from;i<raw.length;i++){
     while(spans[j]?.to<=i)j++;
     const part=spans[j];
     if(part?.from<=i){
       // An implicit premise can supply “We always have:” or “We define:”.
       if(!depth&&colon<0&&endsWithColon(part))colon=part.to-1;
       else if(colon>=0){
         if(part.block||part.tex&&hasLayout(part.tex))return [];
         if(!depth&&(part.ref||part.words?.trim()||/^\\textrm\{[^{}]+\}$/.test(part.tex)))return finish(i)
       }
       i=part.to-1;continue
     }
     const c=raw[i];
     if(c==='\\'){i++;continue}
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
       else if(part?.tex&&!part.block&&!hasLayout(part.tex)&&!raw.slice(i+1,part.from).trim()){
         const stop=/[.,;]/.test(raw[part.to]||'')?1:0;
         ranges.push([i,part.to+stop])
       }
     }
   }
   return colon<0||depth?ranges:finish(raw.length)
}
 function colonLayout(raw,from,spans,gap,marks,env){
   const ranges=outerColonTails(raw,from,spans,marks,env);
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
     const tail=take(end);
     if(tail)value+=' '+(tail.includes('\\[')?tail:'\\adacolon{'+tail+'}')
   }
   return value+take(raw.length)
 }
