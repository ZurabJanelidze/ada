// A request belongs to an outside paragraph. Inspect only the hovered
// line. Looking up the name and reading a proof require an explicit choice.
function argumentCall(text){
 return text.match(/^\s*Conclude\s+\(([^()\r\n]+)\)\.\s*$/i)?.[1].trim()
}
function offerArgumentCompile(book,side){
 if(notebook!==book||!argumentPaper(book.doc)||side.querySelector('.nbCompileArgument'))return;
 const key=Number(side.dataset.line)-1;
 if(!(key>=0&&key<book.doc.lines))return;
 const edit=book.edit?.key===key?book.edit:null;
 const raw=book.doc.line(key+1).text;
 if(edit?edit.context?.inside:!isComment(raw))return;
 const name=argumentCall(edit?edit.node.textContent:notebookRead(raw));
 if(!name)return;
 const control=nbButton('Compile','Compile the result of '+name,()=>{
   const choose=format=>()=>compileArgument(book,key,name,format);
   menu(control,[['Leo’s language',null,choose('leo')],['Raw [ADA]',null,choose('raw')]])
 },'nbCompileArgument');
 control.onmousedown=e=>e.preventDefault();
 side.append(control);
 side.onpointerleave=()=>{control.remove();side.onpointerleave=null}
}
function compileArgument(book,key,name,format){
 if(book!==notebook)return;
 book.flushTyping();
 const doc=book.doc,rows=structure(doc).rows,call=rows[key];
 if(!call||call.paragraph||call.depth||!isComment(call.line.text)||
    argumentCall(notebookRead(call.line.text))!==name)return blink('The command changed. Compile it again.');
 const label=s=>s.normalize('NFC').replace(/\s+/g,' ').trim();
 const matches=[];
 for(let i=0;i<key;i++){
   const r=rows[i];
   if(!r.argumentBody||r.argumentBody.end>=key)continue;
   if(r.cmd==='proof'&&r.root!==call.root)continue;
   if(label(r.name||'')===label(name)||'Argument '+r.stamp===label(name))matches.push(i)
 }
 if(matches.length!==1){
   blink(matches.length?'More than one argument has this name. Use its number, e.g. Conclude (Argument 1).':
     'No earlier argument named “'+name+'” is available here.');
   return
 }
 requestArgumentCheck(matches[0],{book,key,format})
}
// A focused check can pass through other arguments to rebuild scope.
// Keep only the requested verdict. The editor creates a new paragraph
// object when the argument or its preceding context changes.
const argumentChecks=new WeakMap();
function checkedArgument(group){
 const saved=argumentChecks.get(group);
 return saved?.kernel===sources&&saved?.imports===importSet&&saved?.boolean===active.boolean?saved.verdict:null
}
function rememberArgumentChecks(task,results){
 const head=task.argumentRequest?.argumentHead;
 const record=(i,group)=>{
   const verdict=results[i]?.argumentVerdict;
   if(group&&verdict)argumentChecks.set(group,{kernel:sources,imports:importSet,boolean:active.boolean,verdict})
 };
 if(head!=null)record(head,task.meta[head]?.argumentBody);
 else for(const {g} of task.layout?.plan.blocks||[]){
   if(g.argumentHead!=null&&(task.focusClaim==null||task.focusClaim===g.argumentHead))
     record(g.argumentHead,g)
 }
}
function requestArgumentCheck(argumentHead,compile){
 if(running||queued)return blink('A check is already running. Try again when it finishes.');
 const doc=editor.state.doc,group=structure(doc).rows[argumentHead]?.argumentBody;
 if(!group?.closed)return blink('Finish the argument with QED. before checking it.');
 requestCheck(true,{argumentHead,doc,compile})
}

// The outer QED owns the entire implication, including all the premises.
// An inner QED or a single concluding sentence cannot supply the theorem.
function writeArgumentResult(request,results){
 const {doc,argumentHead,compile:{book,key,format}}=request;
 if(notebook!==book||editor.state.doc!==doc||book.typingBatch)return;
 const rows=structure(doc).rows,heading=rows[argumentHead],group=heading.argumentBody;
 const verdict=results[argumentHead]?.argumentVerdict;
 const last=results[group.end]?.steps?.findLast(s=>s.step.cmd==='qed'&&!s.step.argumentMarker)?.result;
 if(verdict?.state!=='confirmed'||!verifiedResult(last)||!last.value){
   blink(verdict?.message||'The argument was not confirmed. The request is unchanged.');
   return
 }
 const expression=format==='raw'?last.displayValue||last.value:last.displayLanguage||last.language;
 if(!expression||/[\r\n]/.test(expression)){
   blink('Leo could not verify a wording for this result. Raw [ADA] is available.');
   return
 }
 const line=doc.line(key+1),theorem='Theorem. '+expression+'.';
 // A closed root has no surrounding theory in which to introduce a new
 // assertion. Its result is editable text, backed by the original argument.
 // A child in a theory can also supply a formal proof link.
 let insert='\t'+theorem;
 if(heading.cmd==='proof'&&rows[heading.root]?.cmd==='theory'){
   const draft=editor.state.changes({from:line.from,to:line.to,insert:theorem}).apply(doc);
   const claim=structure(leoPaper(draft)).rows[key];
   if(!claim?.stamp||claim.cmd!=='theorem')return blink('This position cannot hold a theorem.');
   insert=theorem+'\nProof of Theorem '+claim.stamp+' by Argument '+heading.stamp+'.'
 }
 if(book.edit?.key===key)book.finish(false);
 const tr=proofBatchEdit({from:line.from,to:line.to,insert},'input.leoRewrite');
 editor.dispatch(tr);
 book.refresh();
 blink('Theorem written. Undo restores the command.')
}
