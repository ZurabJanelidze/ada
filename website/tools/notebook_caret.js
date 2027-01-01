// The manuscript, including implicit headings and TeX, is the input model.
// The SVG printed by pdfBook stays in place. Only the caret and selection
// are painted over the paper, using the compositor's actual glyph positions.
function nbPrintedRows(regions,inkOnly=false){
 const rows=[];
 for(const region of regions){
   const page=region.page;
   for(const line of region.lines||[]){
     const row={page,x:line.x,y:line.y,h:line.h,manual:line.manual,glyphs:[],points:[]};
     rows.push(row);
     const shift=region.draftOffset||0;
     const spaces=[];
     for(let index=0;index<line.ink.length;index++){
       const text=line.ink[index];
       if(!inkOnly&&line.gaps?.has(index))spaces.push(row.glyphs.length);
       // Keep all five letters for alignment with nearby punctuation.
       // Only the two outside edges become visible caret stops.
       if(text.proofMark){row.glyphs.push({...text,base:text.base+shift,row});continue}
       if(text.wordmark){
         for(const s of text.wordmark)row.glyphs.push({...text,base:text.base+shift,s,row});
         continue
       }
       const clip=text.parentNode.localName==='svg'?text.parentNode:null;
       // Colouring only needs source offsets. Avoid measuring each glyph
       // except when a clipped formula repeats across multiple lines.
       if(inkOnly&&!clip){
         let at=0;
         for(const s of text.textContent){
           if(!/\s/u.test(s))row.glyphs.push({s,node:text,at});
           at+=s.length
         }
         continue
       }
       const dx=clip?Number(clip.getAttribute('x')):0;
       const w=clip?Number(clip.getAttribute('width')):Infinity;
       const size=Number(text.getAttribute('font-size'));
       const base=shift+Number(text.getAttribute('y'))+(clip?Number(clip.getAttribute('y')):0);
       const value=text.textContent;
       // The compositor placed every glyph in formula coordinates. Use
       // those same advances, including the clip window of a wrapped line.
       const math=text.nbMath;
       if(math&&math.end-math.start===value.length){
         const {glyphs,start,end,left,scale}=math;
         for(let i=start;i<end;i++){
           const g=glyphs[i],at=i-start,s=value[at];
           const x=left+g.x*scale,right=x+size*g.face.widths[g.gid]/1000;
           if(right<=0||x>=w)continue;
           row.glyphs.push(inkOnly?{s,node:text,at}:{s,x:x+dx,right:right+dx,row,base,size})
         }
         continue
       }
       // Keep native SVG edges for prose. Repeated words have the same
       // local coordinates even when justification moves the whole run.
       const run=text.nbText;
       const cache=run&&!clip&&value.length<=128&&document.fonts.status==='loaded'&&
         (nbPrintedRows.advances??=new Map());
       const key=cache&&run.font+' '+size+' '+value;
       let advances=cache&&cache.get(key);
       if(advances){
         for(const g of advances)row.glyphs.push({s:g.s,x:run.x+g.x,right:run.x+g.right,row,base,size});
         continue
       }
       if(cache)advances=[];
       const n=text.getNumberOfChars();
       let at=0;
       for(const s of value){
         if(at>=n)break;
         const x=text.getStartPositionOfChar(at).x;
         const right=text.getEndPositionOfChar(Math.min(at+s.length,n)-1).x;
         at+=s.length;
         if(/\s/u.test(s))continue;
         if(cache)advances.push({s,x:x-run.x,right:right-run.x});
         if(right<=0||x>=w)continue;
         row.glyphs.push(inkOnly?{s,node:text,at:at-s.length}:{s,x:x+dx,right:right+dx,row,base,size})
       }
       if(cache&&n===value.length){
         if(cache.size>=1024)cache.delete(cache.keys().next().value);
         cache.set(key,advances)
       }
     }
     for(const at of spaces)if(row.glyphs[at])row.glyphs[at].spaceBefore=true;
     if(line.proofEnd){
       const {x,y,w}=line.proofEnd;
       row.glyphs.push({s:'□',x,right:x+w,row,base:y+w,size:w,proofMark:'end'})
     }
   }
   if(!region.lines?.length)rows.push({page,x:region.x,y:region.y,h:region.h||15,points:[],glyphs:[]})
 }
 return rows
}

// Match the editable characters to the printed ones. Ignore runs of spaces
// (the PDF justifies them), preserve UTF-16 offsets, and treat generated
// labels, elided delimiters and display substitutions as gaps. This mapping
// is for hit testing only. It never converts visible mathematics to source.
// KaTeX paints a fraction's denominator before its numerator. Follow the
// paint order while retaining each character's original editing position.
function nbCharacters(value,base=0,depth=0){
 const chars=[];
 const fractions=/\\[dt]?frac\s*\{/g;
 let i=0,m;
 while(depth<16&&(m=fractions.exec(value))){
   const top=nbTexGroup(value,fractions.lastIndex-1);
   if(!top)break;
   const start=top.end+value.slice(top.end).match(/^\s*/)[0].length;
   const bottom=nbTexGroup(value,start);
   if(!bottom)break;
   chars.push(...nbAtoms(value.slice(i,m.index),base+i),
     ...nbCharacters(bottom.body,base+start+1,depth+1),
     ...nbCharacters(top.body,base+fractions.lastIndex,depth+1));
   fractions.lastIndex=i=bottom.end
 }
 return chars.concat(nbAtoms(value.slice(i),base+i))
}
function nbAtoms(value,base){
 const chars=[];
 for(const match of value.matchAll(/\\[A-Za-z]+|[^\s]/gu)){
   const atom=match[0],from=base+match.index;
   if(atom.length>1&&atom[0]==='\\'){
     const glyph=symEntries.find(([name])=>name===atom.slice(1))?.[1];
     if(glyph){chars.push({s:glyph,from,to:from+atom.length,command:atom});continue}
   }
   let i=from;
   for(const s of atom){chars.push({s,from:i,to:i+s.length});i+=s.length}
 }
 return chars
}
function nbAlign(chars,ink){
 const normal=s=>s.normalize('NFKC').replace(/[−–]/g,'-').replace(/[’′]/g,"'");
 const a=chars.map(c=>normal(c.s)),b=ink.map(c=>normal(c.s));
 const pairs=[];
 let i=0,j=0,n=a.length,m=b.length;
 // A shortened number can make the entire printed heading look like
 // a prefix: "Argument 1." on paper, "Argument 1.1." in the manuscript.
 // Reserve the final stop before matching any internal numbering dots.
 if(a[n-1]==='.'&&b[m-1]==='.'){n--;m--}
 while(i<n&&j<m&&a[i]===b[j])pairs.push([i++,j++]);
 while(i<n&&j<m&&a[n-1]===b[m-1]){n--;m--}
 // A shortened label changes both sides at once ("Assumption" → "A.").
 // A single matching letter is an unreliable anchor in a long proof.
 // Use the same sequence alignment throughout, with overlapping windows
 // for long paragraphs. Only commit the first half of a partial window.
 while(i<n&&j<m){
   if(a[i]===b[j]){pairs.push([i++,j++]);continue}
   const full=(n-i)*(m-j)<=700000;
   const endA=full?n:Math.min(n,i+128),endB=full?m:Math.min(m,j+128);
   const stopA=full?n:Math.min(n,i+64),stopB=full?m:Math.min(m,j+64);
   const width=endB-j+1,dp=new Uint16Array((endA-i+1)*width);
   for(let u=endA-1;u>=i;u--)for(let v=endB-1;v>=j;v--){
     const k=(u-i)*width+v-j;
     dp[k]=a[u]===b[v]?1+dp[k+width+1]:Math.max(dp[k+width],dp[k+1])
   }
   let k=0;
   while(i<stopA&&j<stopB){
     if(a[i]===b[j]){pairs.push([i++,j++]);k+=width+1}
     else if(dp[k+width]>dp[k+1]){i++;k+=width}
     else{j++;k++}
   }
 }
 while(n<a.length&&m<b.length)pairs.push([n++,m++]);
 // A substitution such as "implies" printed as one arrow is one target.
 let u=0,v=0;
 function bind(g,from,to){
   if(!from||!to)return;
   g.from=from.from;g.to=to.to
 }
 for(const [x,y] of [...pairs,[a.length,b.length]]){
   const span=x-u,count=y-v;
   // A control sequence may still appear literally in the notebook.
   // Give its full printed width to the command. Distributing it over
   // hidden braces would create caret stops inside the delimiters.
   let command;
   if(count>1&&span>0&&b[v]==='\\'){
     const printed=b.slice(v,y).join('');
     command=chars.slice(u,x).find(c=>c.command===printed)
   }
   if(command){
     for(let p=v;p<y;p++){
       bind(ink[p],command,command);
       ink[p].commandStart=p===v;
       ink[p].commandEnd=p===y-1
     }
   }else if(span>0)for(let p=0;p<count;p++)
     bind(ink[v+p],chars[u+Math.floor(p*span/count)],chars[u+Math.ceil((p+1)*span/count)-1]);
   else if(count){
     const at=chars[u]?.from??chars[u-1]?.to??0;
     for(let p=0;p<count;p++)ink[v+p].from=ink[v+p].to=at
   }
   if(x<a.length)bind(ink[y],chars[x],chars[x]);
   u=x+1;v=y+1
 }
}
// Use the same hidden characters for both hit testing and arrow navigation.
// Between a keystroke and the next page layout, parse the current prose
// instead of applying the previous paragraph's offsets to the new text.
function nbExpressionMarks(value,stops,edit){
 if(!value.includes('{{'))return;
 const marks=new Map();
 for(const piece of headingPieces(value)){
   const {from,to,ada}=piece;
   if(!ada||(!stops&&!nbInProse(edit,from)))continue;
   const width=piece.rawAda?3:2;
   for(const [outer,inner] of [[from,from+width],[to,to-width]]){
     const lo=Math.min(outer,inner),hi=Math.max(outer,inner);
     // Visible braces have their own printed positions.
     if(stops?.has(lo+1))continue;
     const edge=stops?.get(inner)??stops?.get(outer);
     for(let at=lo;at<=hi;at++){
       if(at<hi)marks.set(at,piece);
       if(edge)stops.set(at,{...edge,at})
     }
   }
 }
 return marks
}
function nbSkipMarks(marks,at,dir,anchor=null){
 while(marks){
   const piece=marks.get(dir<0?at-1:at);
   if(!piece||at===anchor)break;
   // Shift selects the wrappers with a whole expression, but leaves them
   // out when selecting just the surrounding prose or the contents.
   if(anchor!=null){
     const outward=(at-anchor)*dir>0;
     const opening=at<=piece.from+(piece.rawAda?3:2);
     if(opening===(dir>0)||outward&&anchor>piece.from&&anchor<piece.to){
       // Reversing a selection can return to the other side of a pair.
       return !outward&&nbSkipMarks(marks,at,dir)*dir>=anchor*dir?anchor:at
     }
   }
   at+=dir
 }
 return at
}
// Account for paraphrases before aligning the math. Keep all offsets in
// the editable manuscript, even when a phrase has more glyphs than inputs.
function nbPrintedCharacters(value,source,runs){
 if(!runs?.length)return nbCharacters(value);
 const out=[];
 let at=0;
 for(const {from,to,words} of [...runs].sort((a,b)=>a.from-b.from||a.to-b.to)){
   if(from<at||to<from||to>value.length||value.slice(from,to)!==source.slice(from,to))continue;
   out.push(...nbCharacters(value.slice(at,from),at));
   at=to;
   if(!words)continue;
   const raw=value.slice(from,to),printed=nbCharacters(words);
   if(raw===words){out.push(...nbCharacters(raw,from));continue}
   // An article or a verb around an unchanged name must not move
   // insertion points within that name.
   if(raw.trim()&&(words.includes('[')||active.displays.writer==='leo'&&words.includes(raw))){
     nbAlign(nbCharacters(raw,from),printed)
   }else{
     const boundaries=[from];
     for(const c of raw)boundaries.push(boundaries.at(-1)+c.length);
     const offset=n=>boundaries[Math.round(n*(boundaries.length-1)/words.length)];
     for(const c of printed){c.from=offset(c.from);c.to=offset(c.to)}
   }
   out.push(...printed)
 }
 return out.concat(nbCharacters(value.slice(at),at))
}
// A proof boundary stays in the editable reading for source offsets and
// copying. Its square is outside the text that can be edited in Notebook.
// Use the live wording as a keystroke can precede the next page layout.
function nbProofBounds(edit){
 if(!edit||edit.field||edit.context?.explicitComment||!nbSquareInput(edit.context))return;
 const {node,context}=edit;
 if(node.dataset?.kind!=='proof'&&!context?.opening&&!context?.inside&&!context?.explicitOpener)return;
 const text=node.textContent;
 const from=text.match(nbOpener)?.[0].length||0;
 const to=text.match(/(?<![^\s.])QED\.\s*$/i)?.index??text.length;
 if(from||to<text.length)return {from,to:Math.max(from,to)}
}
function nbProofSelection(edit,bounds=nbProofBounds(edit)){
 if(!bounds||edit.composing)return;
 const clamp=at=>Math.min(bounds.to,Math.max(bounds.from,at));
 const [a,b]=nbSelection(edit.node);
 if(a!==clamp(a)||b!==clamp(b))nbSelect(edit.node,clamp(a),clamp(b));
 return bounds
}
function nbAlignInk(ink,value,source,runs){
 const chars=nbPrintedCharacters(value,source,runs);
 // Align the source commands with the ink before omitting the outer
 // squares from the caret stops. Subargument marks remain editable.
 if(ink[0]?.proofMark==='start'){
   const opener=value.match(/^\s*Proof\./i)?.[0];
   if(opener)chars.splice(0,6,{s:'■',from:opener.length-6,to:opener.length});
   else{
     // A part heading can own a generated opening without any editable prefix.
     const mark=ink.shift();mark.from=mark.to=0
   }
 }
 // Match the closing square as a single glyph, independently of an
 // unrecognised prefix. Otherwise the alignment can assign letters of
 // “QED.” to the last glyph of the prefix, even to a lone list bullet.
 if(ink.at(-1)?.proofMark==='end'){
   const end=value.match(/(?<![^\s.])QED\.\s*$/i);
   if(end){
     while(chars.length&&chars.at(-1).from>=end.index)chars.pop();
     chars.push({s:'□',from:end.index,to:end.index+4})
   }
 }
 if(ink.some(g=>g.proofMark==='open'||g.proofMark==='close')){
   const markers=leoArgumentFragments(value,true).filter(part=>part.argumentMarker);
   let j=chars.length;
   for(const {from,to,argumentMarker} of markers.reverse()){
     while(j&&chars[j-1].from>=to)j--;
     const end=j;
     while(j&&chars[j-1].from>=from)j--;
     if(end>j)chars.splice(j,end-j,{s:argumentMarker==='open'?'▪':'▫',from,to})
   }
 }
 nbAlign(chars,ink)
}
function nbCaretMap(regions,value,source=value,runs){
 const rows=nbPrintedRows(regions),ink=rows.flatMap(r=>r.glyphs);
 nbAlignInk(ink,value,source,runs);
 // Manual breaks span two caret positions but have no glyph. Keep
 // those offsets independent of both the ink and natural line wraps,
 // including adjacent blank lines before the proof's end marker.
 const starts=[value.match(nbOpener)?.[0].length||0];
 for(let at=value.indexOf(nbSoftBreak);at>=0;at=value.indexOf(nbSoftBreak,at+1))starts.push(at+1);
 const stops=new Map(),edges=[],wordmarks=[];
 let lastAt=0,pinned;
 for(const row of rows){
   function mark(x,at,g,left=false){
     const p={row,x,at,left,index:edges.length};
     if(g){p.mid=g.base-g.size*.31;p.h=g.size*1.15}
     row.points.push(p);edges.push(p);
     if(!stops.has(at)||g&&g.from!==g.to)stops.set(at,p);
     lastAt=at
   }
   const manual=row.manual,start=manual&&starts[manual.index];
   const aligned=start==null?null:start+manual.indent;
   if(aligned!=null&&(manual.index||manual.indent))mark(row.x,aligned);
   for(const g of row.glyphs){
     if(g.from==null)continue;
     if(g.wordmark){
       if(g.s==='['){
         mark(g.x,g.from,g,true);
         if(value.startsWith(g.wordmark,g.from))wordmarks.push({from:g.from,to:g.from+g.wordmark.length})
       }else if(g.s===']')mark(g.right,g.to,g);
       continue
     }
     if(g.proofMark==='start'){
       mark(row.x,aligned??(starts[0]||g.to));
       continue
     }
     if(g.proofMark==='end'){
       const prev=row.glyphs.at(-2);
       const at=value.match(/(?<![^\s.])QED\.\s*$/i)?.index??value.length;
       const bullet=prev&&/[•∙]/.test(prev.s)&&/^ *-+ $/.test(value.slice(0,at));
       const gap=bullet ? .38 : .23*Math.max(0,at-(prev?.to??at));
       const x=!prev||prev.proofMark==='start'?row.x:prev.right+row.h*gap;
       mark(Math.min(x,g.x),at);
       continue
     }
     if(g.commandStart!==false)mark(g.x,g.from,g,true);
     if(g.commandEnd!==false)mark(g.right,g.to,g)
   }
   if(!row.points.length)mark(row.x,lastAt);
   row.points.sort((a,b)=>a.at-b.at);
 }
 const end=rows.at(-1),last=end.points.at(-1);
 const space=value.match(/[^\S\u200a\u2003]+$/)?.[0].length||0;
 if(space){
   for(let i=1;i<=space;i++){
     const x=end.glyphs.at(-1)?.proofMark==='start'?end.x:last.x+end.h*.23*i;
     const p={row:end,x,at:value.length-space+i};
     p.index=edges.length;end.points.push(p);edges.push(p);stops.set(p.at,p)
   }
 }
 const marks=nbExpressionMarks(value,stops);
 const offsets=[...stops.keys()].sort((a,b)=>a-b);
 function point(at){
   if(pinned?.at===at)return pinned;
   if(stops.has(at))return stops.get(at);
   const right=offsets.findIndex(x=>x>at);
   if(right<=0)return stops.get(offsets[right===0?0:offsets.length-1]);
   const a=stops.get(offsets[right-1]),b=stops.get(offsets[right]);
   if(a.row!==b.row)return a;
   return {row:a.row,x:a.x+(b.x-a.x)*(at-a.at)/(b.at-a.at),at}
 }
 // Remember the chosen side of a wrap, hidden delimiter or generated
 // letter. Several visible edges may share one source offset.
 function onRow(row,x,y=null,pin=false){
   const score=p=>Math.abs(p.x-x)+(p.mid==null||y==null?0:Math.max(0,Math.abs(p.mid-y)-p.h*.36));
   const p=row.points.reduce((a,b)=>{
     const delta=score(b)-score(a);
     return delta<0||delta===0&&b.left===(x>=b.x)?b:a
   });
   let at=p.at;
   const opening=marks?.get(at-1),closing=marks?.get(at);
   if(x<p.x&&opening&&at===opening.from+(opening.rawAda?3:2))at=opening.from;
   if(x>=p.x&&closing&&at===closing.to-(closing.rawAda?3:2))at=closing.to;
   if(pin)pinned={...p,at};
   return at
 }
 function hit(clientX,clientY,pin=false){
   let best,score=Infinity;
   const boxes=new Map();
   for(const row of rows){
     const page=row.page;
     if(!boxes.has(page))boxes.set(page,page.element.getBoundingClientRect());
     const rect=boxes.get(page),scale=rect.width/595.28;
     const y=(clientY-rect.top)/scale;
     const dist=Math.max(0,row.y-y,y-row.y-row.h);
     if(dist<score){
       best={row,x:(clientX-rect.left)/scale,y};
       score=dist
     }
   }
   return onRow(best.row,best.x,best.y,pin)
 }
 function restore(anchor){
   if(!anchor)return;
   const edge=edges[anchor.index];
   if(edge&&edge.at===anchor.original)pinned={...edge,at:anchor.at}
 }
 const anchor=()=>pinned&&{index:pinned.index,at:pinned.at,original:edges[pinned.index].at};
 function releaseUnless(at,text){
   if(pinned&&(at!==pinned.at||text!==source))pinned=null
 }
 return {rows,point,onRow,hit,offsets,source,marks,wordmarks,anchor,restore,releaseUnless}
}
function nbWordmarks(edit){
 const {node,map}=edit,text=node.textContent;
 if(map?.source===text)return map.wordmarks;
 if(!text.includes('[ADA]')||node.dataset.category==='latex')return [];
 // A keystroke can arrive before the page is laid out. Keep the newly
 // completed logo atomic from the moment the closing bracket is typed.
 const spans=[];
 for(const piece of headingPieces(text)){
   if(piece.latex!==undefined||piece.ada!==undefined)continue;
   for(const match of text.slice(piece.from,piece.to).matchAll(/\[ADA\]/g)){
     const from=piece.from+match.index;
     spans.push({from,to:from+5})
   }
 }
 return spans
}
function nbWordmarkSelection(edit,a,b){
 for(const {from,to} of nbWordmarks(edit)){
   if(a===b&&a>from&&a<to)a=b=a-from<to-a?from:to;
   if(a>from&&a<to)a=a<b?from:to;
   if(b>from&&b<to)b=b<a?from:to
 }
 return [a,b]
}
function nbPaintSelection(edit,a,b,scale){
 for(const n of edit.marks||[])n.remove();
 edit.marks=[];
 const {map}=edit;
 const put=(row,x,width,cls)=>{
   const node=el('div',cls);
   node.setAttribute('aria-hidden','true');
   nbPosition(node,{x,y:row.y+row.h*.05,w:width,h:row.h*.9});
   row.page.element.append(node);edit.marks.push(node);
   return node
 };
 const tip=map.point(b);
 if(a===b){
   const line=tip.h?{page:tip.row.page,y:tip.mid-tip.h/2,h:tip.h}:tip.row;
   return put(line,tip.x,Math.max(.62,1.25/scale),'nbCaret')
 }
 const start=map.point(Math.min(a,b)),end=map.point(Math.max(a,b));
 for(let i=map.rows.indexOf(start.row);i<=map.rows.indexOf(end.row);i++){
   const r=map.rows[i],x=r===start.row?start.x:r.points[0].x;
   const right=r===end.row?end.x:r.points.at(-1).x;
   put(r,Math.min(x,right),Math.max(1,Math.abs(right-x)),'nbSelection')
 }
 return edit.marks[b<a?0:edit.marks.length-1]
}
