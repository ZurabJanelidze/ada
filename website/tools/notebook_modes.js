// A paragraph determines what the proof checker receives. The point inside
// that paragraph determines the writing tools, including completions.
function nbWritingPlace(edit,text,at){
 const base=edit.node.dataset.category;
 if(edit.field||base==='latex')return {mode:base};
 if(edit.fragments?.text!==text){
   const parts=[];
   for(const p of headingPieces(text)){
     if(p.latex!==undefined||p.ada!==undefined||p.literal){
       const latex=p.latex!==undefined;
       const edge=latex&&text[p.from]==='$'&&!p.block?1:2;
       parts.push({mode:latex?'latex':'expressions',from:p.from+edge,to:p.to-(p.literal?0:edge),marked:true})
     }
   }
   const raw=nbRawRanges(text).map(p=>({...p,mode:'raw'}));
   edit.fragments={text,parts:raw.concat(parts)}
 }
 const part=edit.fragments.parts.find(p=>at>=p.from&&at<=p.to);
 if(part)return part;
 // Use the same boundaries as the printer for unmarked applications
 // such as R(a,b) in a sentence. Do not re-typeset explicit TeX here.
 if((base==='comment'||base==='deductions'||base==='sections')&&/[()=≠∈]/.test(text)){
   if(!edit.fragments.atoms){
     const atoms=edit.fragments.atoms=[];
     for(const piece of headingPieces(text)){
       if(piece.latex!==undefined||piece.ada!==undefined||piece.literal)continue;
       const body=text.slice(piece.from,piece.to);
       for(const p of commentSpans(body,visualEnv(edit.key)))
         atoms.push({from:piece.from+p.from,to:piece.from+p.to-(p.stop?1:0),mode:'expressions'})
     }
   }
   const atom=edit.fragments.atoms.find(p=>p.from<at&&at<p.to);
   if(atom)return atom
 }
 if(base==='comment'||edit.node.dataset.kind==='section'||edit.node.dataset.kind==='subsection')return {mode:base};
 if(base==='deductions'||base==='raw'&&nbOpener.test(text)){
   const steps=edit.fragments.steps??=proofSentences(text,false);
   const step=steps.find(s=>s.from<=at&&at<=s.to);
   if(step?.comment)return {mode:'comment'};
   if(step&&/^(?:Proof|QED)\b/i.test(step.text))return {mode:'sections'};
   return {mode:'deductions',from:step?.from}
 }
 if(base==='sections'&&edit.node.dataset.kind==='statement'&&at>edit.prefixLength)return {mode:'expressions'};
 return {mode:base}
}
function nbInProse(edit,at){
 const {node}=edit;
 if(node.dataset.category==='comment')return true;
 if(['section','subsection'].includes(node.dataset.kind))return at>=edit.prefixLength;
 return node.dataset.category==='deductions'&&proofSentences(node.textContent,false).some(s=>s.comment&&s.from<=at&&at<=s.to)
}
// Choosing a mode at a caret leaves the document alone. When the first character
// is entered, use the manuscript's ordinary inline syntax in prose. The
// delimiters also identify the local mode when the document is reopened.
function nbWrapFragment(edit,from,to){
 const local=edit.local,{node}=edit,text=node.textContent;
 const value=text.slice(from,to);
 if(!value||!local.wrap)return;
 const latex=local.mode==='latex';
 const first=headingPieces(value).next().value;
 if(first?.to===value.length&&(first.ada!==undefined||first.latex!==undefined)){
   local.wrap=false;return
 }
 const [left,right]=latex?['\\(','\\)']:['{{','}}'];
 const [a,b]=nbSelection(node);
 node.textContent=text.slice(0,from)+left+value+right+text.slice(to);
 local.from=from+left.length;local.to=to+left.length;local.wrap=false;local.close=right;
 nbSelect(node,a+left.length,b+left.length)
}
function nbLeaveFragment(edit){
 const {node,local}=edit;
 if(!local)return;
 const [a,b]=nbSelection(node);
 if(a===b&&b===local.to&&local.close&&node.textContent.startsWith(local.close,b))
   nbSelect(node,b+local.close.length);
 edit.local=null
}
// Follow just the insertion. A click in the surrounding text cancels it.
// Verify the unchanged neighbours, since paste, dictation and completion
// can all replace more than one character in a single browser event.
function nbTrackFragment(edit){
 const local=edit.local;
 if(!local)return;
 const {node}=edit,text=node.textContent,old=edit.previous;
 const end=local.to+text.length-old.length;
 const left=old.slice(0,local.from),right=old.slice(local.to);
 if(end<local.from||!text.startsWith(left)||text.slice(end)!==right){
   // A fresh line can also be replaced in full, e.g. by a completion.
   if(!edit.original&&text&&(!left||!text.startsWith(left))&&(!right||!text.endsWith(right)))
     edit.paragraphMode=local.mode;
   edit.local=null;
   return
 }
 local.to=end;
 if(local.wrap&&!edit.composing)nbWrapFragment(edit,local.from,end);
 if(local.close&&local.from===local.to&&node.textContent.startsWith(local.close,local.to)){
   const at=local.from-2;
   node.textContent=node.textContent.slice(0,at)+node.textContent.slice(local.to+local.close.length);
   nbSelect(node,at);Object.assign(local,{from:at,to:at,wrap:true,close:''})
 }
}
