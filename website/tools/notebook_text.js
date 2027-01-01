// The Notebook reads delimiters, never the meaning of a formula. These
// ranges refer to the actual text. The same scanner handles a line with
// just one expression and a paragraph with several inline expressions.
function nbTextSpans(text,calls=true){
 const spans=[];
 for(const part of headingPieces(text)){
   const {from,to}=part;
   if(part.rawAda)continue;
   if(part.ada!==undefined)spans.push({from,to,nbFormula:text.slice(from+2,to-2)});
   else if(part.latex!==undefined)spans.push({from,to,latex:part.latex,block:part.block});
   else if(calls&&!part.literal){
     for(const p of nbCalls(text.slice(from,to),from))
       spans.push({...p,nbFormula:text.slice(p.from,p.to)})
   }
 }
 return nbRawSpans(text,spans,true)
}

// A call has the same limits on paper and at the caret. Empty slots
// count too. Never fill a slot or balance a partially typed expression.
function* nbCalls(body,offset){
 const call=/(?:[∀∃]\([\p{L}_][\p{L}\p{M}\p{N}_'′]*\)|[\p{L}_][\p{L}\p{M}\p{N}_'′]*)\(/gu;
 for(let hit;hit=call.exec(body);){
   let depth=1;
   while(call.lastIndex<body.length&&depth){
     const ch=body[call.lastIndex++];
     if(ch==='(')depth++;
     else if(ch===')')depth--
   }
   yield {from:offset+hit.index,to:offset+call.lastIndex}
 }
}

// Inline manuscript math is painted as text without running templates.
// Hide only delimiters belonging to a complete native application.
// Keep all indices in source coordinates, including while typing.
function nbPrintedFormula(text){
 if(!/[∀∃¬]\(/.test(text))return text;
 const stack=[],closed=new Map(),prefix=new Map(),edits=new Map();
 for(let i=0;i<text.length;i++){
   if(text[i]==='(')stack.push(i);
   else if(text[i]===')'&&stack.length)closed.set(stack.pop(),i)
 }
 for(const m of text.matchAll(/(?:[∀∃]\([\p{L}_][\p{L}\p{M}\p{N}_'′]*\)|¬)\((?!\s*\))/gu)){
   const left=m.index+m[0].length-1,right=closed.get(left);
   if(right!==undefined)prefix.set(m.index,{left,right})
 }
 for(const [at,{left,right}] of prefix){
   if(text[at]!=='¬'){
     edits.set(at+1,'');edits.set(left-1,'\u2009')
   }
   const child=prefix.get(left+1);
   if(child?.right===right-1||text[at]==='¬'&&delimitedNegationOperand(text.slice(left+1,right).trim())){
     edits.set(left,'');edits.set(right,'')
   }
 }
 let out='';
 for(let i=0;i<text.length;i++)out+=edits.get(i)??text[i];
 return out
}

// In unmarked prose, offer math input inside calls like R(a,b). This
// changes the mode at the caret without applying a display template.
function nbInlineAtoms(text){
 const atoms=[];
 for(const piece of headingPieces(text)){
   if(piece.latex!==undefined||piece.ada!==undefined||piece.literal)continue;
   const body=text.slice(piece.from,piece.to);
   for(const p of nbCalls(body,piece.from))atoms.push({...p,mode:'expressions'});
   for(const hit of body.matchAll(/[\p{L}\p{N}_′]+\s*[=≠∈]\s*[\p{L}\p{N}_′]+/gu))
     atoms.push({from:piece.from+hit.index,to:piece.from+hit.index+hit[0].length,mode:'expressions'})
 }
 return atoms
}

// In a deduction the proof layout already identifies unmarked formulae.
// Explicit math, TeX and Raw [ADA] take precedence over inferred spans.
function nbStepSpans(text,spans){
 if(!/\{\{|\$|\\[([]/.test(text))return nbRawSpans(text,spans);
 const marked=nbTextSpans(text,false);
 if(!marked.length)return spans;
 return spans.filter(p=>!marked.some(r=>r.from<p.to&&p.from<r.to)).concat(marked)
}

// Only an explicitly marked TeX fragment can reach the TeX typesetter.
function nbTextPart(part,text,prose,escape,typeset){
 if(part.nbFormula!==undefined||part.nbRaw!==undefined){
   const command=part.nbRaw!==undefined?'nbraw':'nbformula';
   return '\\'+command+'{'+escape(part.nbRaw??nbPrintedFormula(part.nbFormula))+'}'
 }
 if(part.latex===undefined)return prose(part.words);
 const body=part.latex;
 if(body&&body.length<=4096)try{
   checkExportMath(body,diagramCommand.test(body));
   const tex=part.block?'$$'+body+'$$':body;
   return typeset({from:part.from,to:part.to,tex},text)
 }catch{}
 return prose(text.slice(part.from,part.to))
}

function nbTextLine(text,prose,escape,typeset,comment=false){
 let value='',at=0;
 for(const part of nbTextSpans(text)){
   const before=text.slice(at,part.from),item=nbTextPart(part,text,prose,escape,typeset);
   // A short quotation can contain a single mathematical variable in
   // ordinary prose. Preserve both fonts and every authored line break.
   if(comment&&/^\p{L}[\p{M}\p{N}]*$/u.test(part.nbFormula||'')){
     const left=before.match(/“[\p{L}\p{M} ]*$/u),right=text.slice(part.to).match(/^[\p{L}\p{M} ]*”/u);
     if(left&&right&&left[0].length+right[0].length<=28){
       value+=prose(before.slice(0,left.index))+'\\nbphrase{'+prose(left[0])+item+prose(right[0])+'}';
       at=part.to+right[0].length;
       continue
     }
   }
   value+=prose(before)+item;
   at=part.to
 }
 return value+prose(text.slice(at))
}
