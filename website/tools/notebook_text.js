// The Notebook reads delimiters, never the meaning of a formula. These
// ranges refer to the actual text. The same scanner handles a line with
// just one expression and a paragraph with several inline expressions.
function nbTextSpans(text){
 const spans=[];
 for(const part of headingPieces(text)){
   const {from,to}=part;
   if(part.rawAda)continue;
   if(part.ada!==undefined)spans.push({from,to,nbFormula:text.slice(from+2,to-2)});
   else if(part.latex!==undefined)spans.push({from,to,latex:part.latex,block:part.block})
 }
 return nbRawSpans(text,spans,true)
}

// A standalone argument keeps the author's exact words, even after a
// check. Only the structural markers have a different glyph on paper.
function nbArgumentText(row,ending,write){
 const raw=row.line.text;
 if(isComment(raw))return write(nbCommentBody(raw));
 const head=row.steps?.[0]?.argumentMarker==='header'?raw.match(nbOpener)?.[0].length||0:0;
 let at=head,value='';
 for(const mark of row.argumentMarkers||[]){
   const from=mark.from-row.line.from;
   value+=write(raw.slice(at,from));
   value+=mark.kind==='bullet'?'• ':mark.kind==='open'?'\\adadepthopen{}':'\\adadepthclose{}';
   at=mark.to-row.line.from
 }
 let tail=raw.slice(at);
 if(ending)tail=tail.replace(/(?:^|\s*)QED\.\s*$/i,'');
 return value+write(tail)
}

// In unmarked prose, offer math input inside calls like R(a,b). This
// changes the mode at the caret without applying a display template.
function nbInlineAtoms(text){
 const atoms=[];
 for(const piece of headingPieces(text)){
   if(piece.latex!==undefined||piece.ada!==undefined||piece.literal)continue;
   const body=text.slice(piece.from,piece.to);
   const call=/[\p{L}_][\p{L}\p{M}\p{N}_'′]*\(/gu;
   for(let hit;hit=call.exec(body);){
     let depth=1;
     while(call.lastIndex<body.length&&depth){
       const ch=body[call.lastIndex++];
       if(ch==='(')depth++;
       else if(ch===')')depth--
     }
     atoms.push({from:piece.from+hit.index,to:piece.from+call.lastIndex,mode:'expressions'})
   }
   for(const hit of body.matchAll(/[\p{L}\p{N}_′]+\s*[=≠∈]\s*[\p{L}\p{N}_′]+/gu))
     atoms.push({from:piece.from+hit.index,to:piece.from+hit.index+hit[0].length,mode:'expressions'})
 }
 return atoms
}

// Formula and raw runs use only the chosen font and the original glyphs.
// Only an explicitly marked TeX fragment can reach the TeX typesetter.
function nbTextLine(text,prose,escape,typeset){
 let value='',at=0;
 for(const part of nbTextSpans(text)){
   value+=prose(text.slice(at,part.from));
   if(part.nbFormula!==undefined||part.nbRaw!==undefined){
     const command=part.nbRaw!==undefined?'nbraw':'nbformula';
     value+='\\'+command+'{'+escape(part.nbRaw??part.nbFormula)+'}'
   }else if(part.latex!==undefined){
     const body=part.latex;
     let rendered;
     if(body&&body.length<=4096)try{
       checkExportMath(body,diagramCommand.test(body));
       rendered=typeset({...part,tex:part.block?'$$'+body+'$$':body},text)
     }catch{}
     value+=rendered??prose(text.slice(part.from,part.to))
   }else value+=prose(part.words);
   at=part.to
 }
 return value+prose(text.slice(at))
}
