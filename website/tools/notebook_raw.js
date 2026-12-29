// Native bracket syntax already identifies itself. Backticks distinguish
// deliberately literal text from {{expressions}} in the saved manuscript.
function nbAdaDelimiters(value,raw){
 return raw&&!nbRawRanges(value).length?['{{`','`}}']:['{{','}}']
}
// Offsets are in the editable text, including any TeX and {{…}} delimiters.
// Keep arrays of slots and the two halves of a raw implication together.
// A printed reference, an empty proof label, and the [ADA] wordmark are
// different uses of square brackets. None changes the writing mode.
function nbRawRanges(text){
 const ranges=[];
 if(!text.includes('[')&&!text.includes('{{`'))return ranges;
 for(const piece of headingPieces(text)){
   if(piece.latex!==undefined)continue;
   if(piece.rawAda){
     ranges.push({from:piece.from+3,to:piece.to-3});
     continue
   }
   const marked=piece.ada!==undefined||piece.literal;
   const start=piece.from+(marked?2:0),end=piece.to-(piece.ada!==undefined?2:0);
   const scan=/\\[\[(]|(?<!\\)\$|\[/g;
   scan.lastIndex=start;
   for(let hit;(hit=scan.exec(text))&&hit.index<end;){
     // headingPieces has already skipped finished TeX. Don't colour
     // brackets in an unfinished TeX expression either.
     if(hit[0]!=='[')break;
     // A word beside the imprint, as in [ADA]x[ADA], is not a call
     // to a raw formulator named x. Deliberately marked code stays raw.
     if(!marked&&text.startsWith('[ADA]',hit.index)){
       scan.lastIndex=hit.index+5;continue
     }
     let from=hit.index;
     while(from>start&&/[\p{L}\p{M}\p{N}_'′]/u.test(text[from-1]))from--;
     const bare=from===hit.index;
     let to=hit.index,level=0;
     do{
       const c=text[to++];
       if(c==='[')level++;
       if(c===']')level--
     }while(to<end&&level>0);
     scan.lastIndex=to;
     const atom=text.slice(from,to);
     if(bare&&(/^\[(?:ADA|unresolved reference)\]$/i.test(atom)||
       /^\[\d+(?:\.\d*)+\]?$/.test(atom)||atom==='[]'&&ranges.at(-1)?.to!==from&&!/^\s*[:\[]/.test(text.slice(to,end))))continue;
     const previous=ranges.at(-1);
     if(previous&&previous.to>=start&&/^(?:\s*:\s*)?$/.test(text.slice(previous.to,from)))previous.to=to;
     else ranges.push({from,to})
   }
 }
 return ranges
}

// Raw text owns its bracket glyphs, even if a display template would
// otherwise replace them. Its containing comment keeps its normal font.
function nbRawSpans(text,spans,prose=false){
 const raw=nbRawRanges(text);
 if(!raw.length)return spans;
 const literal=[];
 let i=0;
 for(const piece of headingPieces(text)){
   if(i===raw.length)break;
   if(raw[i].from>=piece.to)continue;
   if(prose&&piece.ada!==undefined){
     // A space typed just after choosing Raw [ADA] can be inside its
     // delimiters. Let the surrounding prose set the boundary spaces.
     // A Courier blank is more than twice as wide as a prose blank.
     const {from,to,ada}=piece;
     const left=ada.length-ada.trimStart().length,right=ada.trimEnd().length;
     if(!right)literal.push({from,to,words:ada});
     else{
       const start=left?raw[i].from+left:from,end=right<ada.length?raw[i].from+right:to;
       if(left)literal.push({from,to:start,words:ada.slice(0,left)});
       literal.push({from:start,to:end,nbRaw:ada.slice(left,right)});
       if(end<to)literal.push({from:end,to,words:ada.slice(right)})
     }
     while(i<raw.length&&raw[i].from<piece.to)i++
   }else while(i<raw.length&&raw[i].from<piece.to){
     const {from,to}=raw[i++];
     literal.push({from,to,nbRaw:text.slice(from,to)})
   }
 }
 return spans.filter(p=>!literal.some(r=>r.from<p.to&&p.from<r.to))
   .concat(literal).sort((a,b)=>a.from-b.from)
}
