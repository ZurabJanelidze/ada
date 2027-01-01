// Tree editing uses source ranges. The page may omit inputs, abbreviate a
// reference or show two sentences with completely different wording.
function etNotebookMap(doc,i,value){
 const line=doc.line(i+1),reading=nbPartLine(doc,i),cluster=structure(doc).rows[i].cluster;
 let shift=value.length-reading.text.length;
 if(cluster)shift=Math.max(0,value.indexOf(cluster.title))-cluster.titleFrom;
 else if(tabComment.test(reading.text)){
   // A standalone displayed formula hides its wrappers as well as the tab.
   const note=reading.text.replace(tabComment,'');
   if(nbDisplayBody(note)!=null){
     const piece=headingPieces(note.trimStart()).next().value;
     shift=note.length-reading.text.length-(piece.rawAda?3:2)
   }
 }
 return at=>reading.offset(at-line.from)+shift
}
function etNotebookPosition(book){
 const edit=book?.edit;
 if(!edit||edit.field||edit.key>=book.doc.lines)return null;
 const {key,node}=edit,line=book.doc.line(key+1);
 const [,at]=document.activeElement===node?nbSelection(node):edit.savedSelection||nbSelection(node);
 const offset=etNotebookMap(book.doc,key,edit.wording?.source??node.textContent);
 const cursor=edit.wording?.offset(at)??at;
 let lo=line.from,hi=line.to;
 while(lo<hi){
   const mid=(lo+hi)>>1;
   if(offset(mid)<cursor)lo=mid+1;else hi=mid
 }
 return lo
}

// Prefer the marked formula under the caret, including its hidden edges.
// Preserve delimiters, punctuation and even the original internal padding.
function etProseRange(doc,i,at,bounds){
 const {from,to,comment}=bounds,raw=doc.sliceString(from,to),pos=at-from;
 for(const p of headingPieces(raw)){
   if(p.from>pos||p.to<pos||p.ada===undefined&&p.latex===undefined)continue;
   const width=p.rawAda?3:raw[p.from]==='$'&&raw[p.from+1]!=='$'?1:2;
   return {from:from+p.from+width,to:from+p.to-width,mode:p.rawAda?'raw':p.latex!=null?'latex':'ada'}
 }
 const parts=(comment?commentSpans:headingSpans)(raw,visualEnv(i));
 const part=parts.find(p=>p.from<=pos&&pos<=p.to);
 if(part)return {from:from+part.from,to:from+part.to-(part.stop?1:0)};
 const insert=Math.max(from,Math.min(at,to));
 return {from:insert,to:insert,wrap:true}
}

// The declaration, the proof verb, the step label and the justification
// belong to the enclosing sentence, not to its editable expression.
function etSentenceRange(rows,i,step){
 const row=rows[i],s=step||row,base=step?.from??row.line.from;
 if(step?.compound)return {from:base+step.compound.bodyFrom,to:base+step.compound.bodyTo};
 let raw=step?.raw??row.line.text;
 if(s.mark)raw=raw.slice(0,s.mark.from)+' '.repeat(s.mark.to-s.mark.from)+raw.slice(s.mark.to);
 let end=raw.trimEnd().replace(/\.$/,'').trimEnd().length;
 let start=s.next||0;
 start+=raw.slice(start).match(/^\s*/)[0].length;
 const words=raw.slice(start),leo=!!step?.argumentInput;
 const lead=leo&&(words.match(/^By .+?, (?:we obtain|it follows that) /)?.[0]||
   step.leoLead||words.match(leoRecapLead)?.[1]||words.match(/^-+ /)?.[0]);
 start+=lead&&words.startsWith(lead)?lead.length:notebookLead(words,leo)?.prefix.length||0;
 start+=raw.slice(start).match(/^\s*(?:[:,]\s*)?/)[0].length;
 if(/^(?:assume|conclude|conclusion)$/i.test(s.cmd))
   start+=raw.slice(start).match(/^(?:that\s+)?(?:we\s+are\s+given\s+)?/i)[0].length;
 if(s.arbitrary)end=raw.slice(0,end).replace(/\s+be\s+arbitrary$/i,'').length;
 // The sentence prefix can consume a soft break after “Assume”.
 // Leave the first marker outside the editable range in that case.
 if(raw[start]==='-'&&/\u200a[ \t\u2003]*$/.test(raw.slice(0,start)))
   start+=leoSoftBullet(raw.slice(start))?.[0].length||0;
 const body=raw.slice(start,end);
 if(/^(?:by|as\s+in|from)\s+/i.test(body)){
   // conclusionColon knows how to ignore substitutions, grouping and
   // the internal colon in a native inference.
   const colon=conclusionColon('by '+body);
   if(colon>=3)start+=colon-2;
   else if(/^by\s+/i.test(body)&&s.cmd==='conclude')
     return {from:base+end,to:base+end,prefix:': '};
   else return {from:base+start,to:base+end,readOnly:true}
 }else if(/\s+(?:from|by)\s+/i.test(body)){
   // “X from A by B” shares its citation grammar with the proof reader.
   // Do not split a formulator containing the preposition “from”.
   const scope=step?stepContext(rows,row.paragraph):rows,k=step?.index??i;
   const suffix=inlineProofStart(scope,k,{s:body,start:start+(step?.offset||0)});
   if(suffix>=0)end=start+suffix;
   else{
     const hint=referenceSites(scope,k).hint;
     if(hint)end=hint.from-(step?.offset||0)
   }
 }
 const easy=raw.slice(start,end).match(/\.\s+The\s+proof\s+is\s+easy\b/i);
 if(easy)end=start+easy.index;
 return {from:base+start,to:base+Math.max(start,end)}
}

// Retain original coordinates through the tree parser. Prose between
// expressions is a gap owned by their parent, never a formulator name.
// Exclude leading and trailing prose from the editable range altogether.
function etProofRange(rows,step,range){
 if(!step?.argumentInput||range.readOnly)return range;
 const gaps=leoProofGaps(rows,step,null,range);
 const start=range.from-step.from,body=step.raw.slice(start,range.to-step.from);
 // Truth assertions are instructions. Preserve their spelling when a
 // branch changes, just as we do for the prose surrounding an expression.
 if(/\btrue\b/i.test(body)){
   for(const {from,to} of leoTruthPhrases(body,nbPins(editor.state.doc,step.physical)))
     gaps.push({from:start+from,to:start+to})
 }
 if(!gaps.length&&!body.includes(';'))return range;
 const chars=body.split('');
 for(const {from,to,split} of gaps){
   chars.fill(' ',from-start,to-start);
   if(split)chars[from-start]=',';
   // An entire aside between two list separators has no empty operand.
   let a=from-start-1,b=to-start;
   while(a>=0&&/\s/.test(chars[a]))a--;
   while(b<chars.length&&/\s/.test(chars[b]))b++;
   if(/[,;]/.test(chars[a])&&/[,;]/.test(chars[b]))chars[b]=' '
 }
 // Leo's statement separators behave like commas outside explicit ADA.
 let square=0;
 for(let i=0;i<chars.length;i++){
   if(chars[i]==='[')square++;
   else if(chars[i]===']'&&square)square--;
   else if(chars[i]===';'&&!square)chars[i]=','
 }
 const mask=chars.join(''),left=mask.match(/^[\s,;]*/)[0].length,end=mask.replace(/[\s,;]+$/,'').length;
 if(left>=end)return {...range,from:range.to,readOnly:true};
 return {...range,from:range.from+left,to:range.from+end,mask:mask.slice(left,end)}
}

function etTarget(position){
 const {doc,selection}=editor.state;
 const at=Number.isInteger(position)?Math.min(doc.length,Math.max(0,position)):selection.main.head;
 const line=doc.lineAt(at),i=line.number-1,{rows}=structure(doc),row=rows[i];
 const inOrder=leoSourceSteps(row);
 let step=leoDetachedAt(row,at)??inOrder?.findLast(s=>s.from<=at)??inOrder?.[0];
 // A hollow end mark is part of the last printed deduction.
 if(step?.cmd==='qed'&&row.steps.length>1)step=inOrder.at(-2);
 const s=step||row,prose=proseBounds(line,at);
 let range,caption;
 if(prose){
   range=etProseRange(doc,i,at,prose);
   caption=row.cluster?.kind||'Comment'
 }else if(!line.text.trim()){
   range={from:at,to:at};
   if(notebook){
     if(nbContext(doc,i).inside){range.prefix='Conclude ';range.suffix='.'}
     else{range.prefix='\t';range.wrap=true}
   }
 }else if(isComment(line.text)||isRoot(s.cmd)||s.hidden||s.reservation||s.namedProof||s.completes||s.easy||
     ['proof','prooflink','inherit','qed'].includes(s.cmd)){
   range={from:at,to:at,readOnly:true}
 }else{
   if(step?.compound?.implicitConclusion){
     // Only the supplied operands have editable source coordinates.
     const c=step.compound,j=c.justification,terms=[...j?.terms||[],...j?.inputs||[]];
     const base=step.from+c.reasonFrom,pos=at-base;
     const term=terms.find(t=>t.from<=pos&&pos<=t.to)||terms.find(t=>t.raw===j.source)||terms[0];
     range=term?{from:base+term.from,to:base+term.to}:{from:at,to:at,readOnly:true}
   }else range=etProofRange(rows,step,etSentenceRange(rows,i,step));
   if(step?.argumentInput)range.leoProof=true;
   if(step||row.depth){
     caption=stepSourceLabel(rows,s)||({assume:'Assumption',conclude:'Conclusion'})[s.cmd]||'Proof step'
   }else if(row.cmd&&row.stamp){
     const numbers=displayNumbering(rows),name=numbers.kind(row)||citationLabels[resultKind(row)];
     if(name)caption=(name+' '+numbers.stamp(row)).trim()
   }
 }
 let {from,to}=range;
 const raw=doc.sliceString(from,to);
 from+=raw.length-raw.trimStart().length;
 to=Math.max(from,from+raw.trim().length);
 const text=doc.sliceString(from,to);
 if(!text&&!range.prefix&&!range.wrap&&from>line.from&&!/[\s([{]/.test(doc.sliceString(from-1,from)))
   range.prefix=' ';
 return {...range,from,to,text,position:Math.max(0,Math.min(text.length,at-from)),
   line:i,doc,owner:active,mode:range.mode||'ada',fresh:!text,
   readOnly:!!(range.readOnly||editor.state.readOnly||editor.editable===false),
   caption:(caption||(!text?'New expression':'Expression'))+' · line '+line.number}
}

function etApply(target,text){
 if(target.owner!==active||target.doc!==editor.state.doc)
   return 'The manuscript changed. Reopen the tree to edit the current sentence.';
 if(target.readOnly||editor.state.readOnly||editor.editable===false)
   return 'Place the cursor in an editable expression first.';
 if(typeof text!=='string'||!text.trim()||/[\r\n]/.test(text))
   return 'Enter one expression on a single line.';
 if(target.text===text)return '';
 const {from,to}=target,book=notebook;
 const value=target.wrap?'{{'+text+'}}':text;
 const insert=(target.prefix||'')+value+(target.suffix||'');
 const anchor=from+insert.length-(target.suffix?.length||0);
 const tr=editor.state.update({changes:{from,to,insert},selection:{anchor},
   userEvent:'input.expressionTree',scrollIntoView:!book,annotations:isolateHistory.of('full')});
 if(!tr.docChanged)return 'The expression could not be changed here.';
 // Discard the old editable projection while the popup still owns focus.
 // Normal editor transactions handle local certificates and undo history.
 if(book?.edit)book.finish(false);
 editor.dispatch(tr);
 const doc=editor.state.doc,pos=editor.state.selection.main.head;
 requestAnimationFrame(()=>{
   if(dialog.open||editor.state.doc!==doc||active!==target.owner||notebook!==book)return;
   if(!book){editor.focus();return}
   const line=doc.lineAt(pos),i=line.number-1;
   const value=nbEditingText(nbPartLine(doc,i).text,nbContext(doc,i));
   const offset=etNotebookMap(doc,i,value)(pos);
   book.restoring=true;
   try{book.start(i,Math.max(0,Math.min(value.length,offset)),'navigate')}
   finally{book.restoring=false}
   book.refresh()
 });
 return ''
}

