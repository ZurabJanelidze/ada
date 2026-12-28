 // Convention 3 keeps the contents after an outer colon as a single
 // candidate for line fitting. Work at manuscript offsets, before plain
 // text is converted into math or escaped for LaTeX. An existing formula,
 // reference or diagram is indivisible and retains its original rendering.
function outerColonTails(raw,from,spans,prose=false){
   const endsWithColon=p=>p.words?.trimEnd().endsWith(':');
   if(!raw.includes(':')&&!spans.some(endsWithColon))return [];
   const ranges=[];
   let depth=0,colon=-1,j=0;
   function finish(end){
     if(colon>=0&&raw.slice(colon+1,end).trim())ranges.push([colon,end]);
     colon=-1
   }
   for(let i=from;i<raw.length;i++){
     while(spans[j]?.to<=i)j++;
     const part=spans[j];
     if(part?.from<=i){
       // An implicit premise can turn “For any …” into “We always
       // have:” or “We define:”. The replacement already owns that colon.
       if(!depth&&colon<0&&endsWithColon(part))colon=part.to-1;
       if(part.block||part.tex&&hasLayout(part.tex))colon=-1;
       i=part.to-1;continue
     }
     const c=raw[i];
     if(c==='\\'){i++;continue}
     if('([{⟨'.includes(c)){depth++;continue}
     if(')]}⟩'.includes(c)){depth=Math.max(0,depth-1);continue}
     if(depth)continue;
     if(prose&&'.?!'.includes(c)&&/\s/.test(raw[i+1]))finish(i+1);
     else if(c===':'&&colon<0&&raw[i-1]!==':'&&!/[:=/]/.test(raw[i+1])&&
       !(raw[i-1]===']'&&raw[i+1]==='[')&&!(/\d/.test(raw[i-1])&&/\d/.test(raw[i+1])))colon=i
   }
   finish(raw.length);
   return ranges
}
 function colonLayout(raw,from,spans,gap,prose=false){
   const ranges=outerColonTails(raw,from,spans,prose);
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
