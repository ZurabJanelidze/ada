// The two word orders share a checked preview. Keep its input numbers in
// source coordinates, including references that the Notebook abbreviates.
function inputRequest(state,i,k,from,end){
 const source=state.sliceDoc(from,end-1);
 const lead=source.match(/^\s*(?:\[[\d.]*\]\s*)?Conclude\s+(?:\[[\d.]*\]\s*)?/i);
 if(!lead)return;
 const body=source.slice(lead[0].length),colon=conclusionColon(body);
 const resultFirst=colon<0;
 let citation,offset,doc=state.doc.slice(0,end);
 if(resultFirst){
   // Do not mistake “by” inside an expression or a title for a citation.
   let depth=0,by,evidence;
   for(const m of body.matchAll(/[()[\]{}⟨⟩]|\s+(by|from)\s+/gi)){
     if(m[1]){
       if(!depth&&m[1].toLowerCase()==='by'){by=m;break}
       if(!depth)evidence=m.index
     }else depth+='([{⟨'.includes(m[0])?1:-1
   }
   if(!by)return;
   const goal=body.slice(0,evidence??by.index).replace(/^that\s+/i,'').trim();
   if(!goal)return;
   citation=body.slice(by.index).trim();
   offset=source.length-body.length+body.indexOf(citation,by.index);
   const proof=evidence==null?'':body.slice(evidence,by.index);
   doc=doc.replace(from+lead[0].length,end,state.toText(citation+proof+': '+goal+'.'))
 }else{
   if(!body.slice(colon+1).trim())return;
   citation=body.slice(0,colon).trimEnd();
   offset=lead[0].length
 }
 const masked=citation.replace(/\([^()]*\)/g,s=>'_'.repeat(s.length));
 if(/\swith(?:\s|$)/i.test(masked))return;
 const tail=masked.match(/,?\s+(?:calling|from)\s+/i);
 return {doc,i,k,resultFirst,offset:from+offset+(tail?.index??citation.length)}
}
// Explicit inspection is read-only. The menu captures the location before
// focus leaves the current Notebook paragraph.
function selectedInputRequest(){
 const state=editor.state,edit=notebook?.edit;
 if(edit?.field)return;
 const line=edit?state.doc.line(edit.key+1):state.doc.lineAt(state.selection.main.head);
 const i=line.number-1,row=structure(state.doc).rows[i];
 let pos=state.selection.main.head;
 if(edit){
   const reading=nbPartLine(state.doc,i),prefix=edit.node.textContent.lastIndexOf(reading.text);
   if(prefix<0)return;
   const caret=nbSelection(edit.node)[1]-prefix;
   const step=row.steps?.findLast(s=>reading.offset(s.from-line.from)<=caret);
   pos=step?.from??line.from
 }
 const k=row.steps?.findLastIndex(s=>s.from<=pos)??-1,step=row.steps?.[k]||row;
 if(step.cmd!=='conclude'||step.comment||step.waiting)return;
 const from=step.from??line.from,end=from+(step.raw??line.text).trimEnd().length;
 return inputRequest(state,i,k,from,end)
}
function showInferredInputs(request){
 showDialog('Inferred inputs');
 if(!request){
   body.append(el('p','muted','Place the cursor in a completed “Conclude” sentence with a citation and a stated result. Leave out the “with” clause.'));
   return
 }
 const panel=el('p','expressionSource','Checking the deduction…');
 panel.setAttribute('role','status');body.append(panel);
 previewExpression(request,request.i,request.k,false,result=>{
   if(!panel.isConnected)return;
   const words=result?.inputProposal;
   panel.textContent=typeof words==='string'&&words?'with '+words:
     result?.message||'No checked input list is available for this deduction.'
 },'inspect')
}
// Loading, rechecking, pasting and undoing never change the manuscript.
function completeInputs(update,rows){
 const {state}=update;
 if(applying||state.selection.ranges.length!==1||!state.selection.main.empty)return;
 if(!update.transactions.some(tr=>tr.isUserEvent('input.type')||
   tr.annotation(Transaction.userEvent)==='input'||
   (tr.isUserEvent('input.notebook')&&notebook?.edit?.typing)))return;
 // Renumbering later citations can extend the change beyond the caret.
 const end=state.selection.main.head;
 if(!end)return;
 const mark=state.sliceDoc(end-1,end);
 if(mark!=='.'&&mark!==':')return;
 let typed=false;
 update.changes.iterChanges((_a,_b,from,to)=>{if(from<end&&end<=to)typed=true});
 if(!typed)return;
 const line=state.doc.lineAt(end),i=line.number-1,row=rows[i];
 if(isComment(line.text)||!row||end<line.to&&!/\s/.test(state.sliceDoc(end,end+1)))return;
 const k=row.steps?.findLastIndex(s=>s.from<end)??-1,step=row.steps?.[k]||row;
 if(step.cmd!=='conclude'||step.comment||step.waiting&&mark==='.')return;
 const request=inputRequest(state,i,k,step.from??line.from,end);
 if(!request||request.resultFirst!==(mark===':'))return;
 const {offset,resultFirst}=request;
 const owner=active,imports=importSet,kernel=kernelVersion,mode=languageMode;
 const prefix=state.doc.slice(0,end);
 // Permit continued typing after the sentence, but cancel if the rule,
 // target or any earlier evidence has changed while the worker ran.
 const current=()=>owner===active&&imports===importSet&&kernel===kernelVersion&&mode===languageMode&&
   editor.state.doc.length>=end&&editor.state.doc.slice(0,end).eq(prefix)&&
   (editor.state.doc.length===end||/\s/.test(editor.state.sliceDoc(end,end+1)));
 queueMicrotask(()=>{
   if(!current())return;
   previewExpression(request,i,k,false,result=>{
     if(!current())return;
     const words=result?.inputProposal;
     if(typeof words!=='string'||!words||/[\r\n]/.test(words)){
       if(resultFirst)blink(result?.message||'No matching inputs found. Supply the inputs after “with”.');
       return
     }
     const insert=' with '+words,edit=notebook?.edit;
     if(edit?.key===i){
       const reading=nbPartLine(editor.state.doc,i);
       // Replacing a full stop with a colon temporarily joins the next
       // sentence. Its labels can change until we put the full stop back.
       // Match just the prefix that was actually checked.
       const node=edit.node,text=node.textContent;
       const checked=reading.text.slice(0,reading.offset(end-line.from));
       const start=text.startsWith(checked)?0:text.match(nbOpener)?.[0].length;
       if(start==null||!text.startsWith(checked,start))return;
       if(edit.composing||edit.raw!==editor.state.doc.line(i+1).text||
           document.activeElement!==node)return;
       const at=start+reading.offset(offset-line.from);
       const [a,b]=nbSelection(node).map(p=>p<at?p:p+insert.length);
       notebook.suggestions.close();
       const dot=start+reading.offset(end-1-line.from);
       const next=resultFirst?text.slice(0,dot)+'.'+text.slice(dot+1):text;
       node.textContent=next.slice(0,at)+insert+next.slice(at);
       nbSelect(node,a,b);
       notebook.input(edit,true)
     }else{
       const changes=[{from:offset,insert}];
       if(resultFirst)changes.push({from:end-1,to:end,insert:'.'});
       editor.dispatch({changes,userEvent:'input.inferredWith',annotations:Transaction.time.of(0)})
     }
   },resultFirst?'inspect':'inputs')
 })
}
