// The margin only needs the parsed row. Look up arguments when State is clicked.
function emptyTheoremHeading(row){
 if(row?.cmd!=='theorem'||row.depth||row.paragraph||row.proofGroup||row.hidden)return;
 const text=row.line.text.trimEnd();
 if(!text.endsWith('.'))return;
 // A title matching an earlier argument can also be parsed as a citation.
 // Only reconsider an unnumbered label. A numeric assertion may have
 // been deliberately rejected as a heading by the structural parser.
 const heading=row.heading||(/\)\s*\.$/.test(text)&&sourceHeading(text));
 if(!row.heading&&(!heading?.name||heading.number))return;
 if(heading?.end===text.length)return heading
}
function stateTheorem(book,key,control){
 if(book!==notebook)return;
 book.flushTyping();
 const doc=book.doc,rows=structure(doc).rows,slot=rows[key];
 if(!emptyTheoremHeading(slot))return blink('Use State on an empty theorem heading.');
 const numbering=displayNumbering(rows),choices=[];
 const current=()=>book===notebook&&book.doc===doc&&!book.typingBatch;
 const changed=()=>blink('The manuscript changed. Choose State again.');
 function choose(i){
   if(!current())return changed();
   const write=format=>()=>{
     if(!current())return changed();
     requestArgumentCheck(i,{book,key,format})
   };
   menu(control,[['Leo’s language',null,write('leo')],['Raw [ADA]',null,write('raw')]])
 }
 for(let i=0;i<key;i++){
   const row=rows[i],body=row.argumentBody;
   if(row.depth||!body?.closed||body.end>=key)continue;
   // Local proof links refer to arguments in this theory. A standalone
   // manuscript can display results from its preceding independent roots.
   if(row.cmd==='argument'?slot.root>=0:row.root!==slot.root)continue;
   const title='Argument '+numbering.stamp(row)+(row.name?' ('+row.name+')':'');
   choices.push([title,null,()=>choose(i)])
 }
 if(!choices.length)return blink('Write and finish an argument before this theorem.');
 menu(control,choices)
}

// A focused check can pass through other arguments to rebuild scope.
// Keep only the requested verdict. The editor creates a new paragraph
// object when the argument or its preceding context changes.
const argumentChecks=new WeakMap();
function checkedArgument(group,view,rows){
 const saved=argumentChecks.get(group);
 if(saved?.kernel===sources&&saved?.imports===importSet&&saved?.boolean===active.boolean){
   // Equal-length edits can preserve later paragraphs. The old check
   // applies only while each cited argument still has the same body.
   return saved.dependencies.every(g=>rows[g.argumentHead]?.argumentBody===g)?saved.verdict:null
 }
 // After reopening, the saved theorem verdict covers its argument's
 // actual steps and the link. Use it only for the same margin display.
 const head=group.argumentHead,unit=view&&proofAtLine(view.layout,head);
 if(unit?.linkedArguments?.size===1&&unit.linkedArguments.has(head)&&view.states[unit.index]==='confirmed')
   return {state:'confirmed',message:'Checked with the linked theorem.'}
 return null
}
function rememberArgumentChecks(task,results){
 const head=task.argumentRequest?.argumentHead;
 const record=(i,group)=>{
   const verdict=results[i]?.argumentVerdict;
   if(!group||!verdict)return;
   const unit=proofAtLine(task.layout,i);
   const dependencies=unit?citedArguments(task.layout,unit,task.layout.plan.lines.length).groups:[];
   argumentChecks.set(group,{kernel:sources,imports:importSet,boolean:active.boolean,verdict,dependencies})
 };
 // A failed link calls for fixing that argument or its statement. The
 // generic missing-proof message would invite a second proof instead.
 for(const unit of task.layout?.units||[]){
   if(!unit.linkedArguments)continue;
   const i=unit.claim,result=results[i];
   if(!result||result.deferred||proofState(task.meta[i],result)!=='missing')continue;
   const failed=[...unit.linkedArguments].some(k=>results[k]?.argumentVerdict?.state==='invalid');
   const message=result.assertionError?result.message:failed?'Check the deductions in the linked argument.':
     'The linked argument did not establish this statement. Check the proof reference.';
   result.verdict={state:'invalid',message}
 }
 if(head!=null)record(head,task.meta[head]?.argumentBody);
 else for(const {g} of task.layout?.plan.blocks||[]){
   if(g.argumentHead!=null&&(task.focusClaim==null||task.focusClaim===g.argumentHead))
     record(g.argumentHead,g)
 }
}
function requestArgumentCheck(argumentHead,statement){
 if(running||queued)return blink('A check is already running. Try again when it finishes.');
 const doc=editor.state.doc,group=structure(doc).rows[argumentHead]?.argumentBody;
 if(!group?.closed)return blink('Finish the argument with QED. before checking it.');
 requestCheck(true,{argumentHead,doc,statement})
}

// The outer QED owns the entire implication, including all the premises.
// An inner QED or a single concluding sentence cannot supply the theorem.
function writeArgumentResult(request,results){
 const {doc,argumentHead,statement:{book,key,format}}=request;
 if(notebook!==book||editor.state.doc!==doc||book.typingBatch)return;
 const rows=structure(doc).rows,heading=rows[argumentHead],group=heading.argumentBody;
 const target=rows[key],title=emptyTheoremHeading(target);
 if(!title||!group?.closed||group.end>=key)return;
 const verdict=results[argumentHead]?.argumentVerdict;
 const last=results[group.end]?.steps?.findLast(s=>s.step.cmd==='qed'&&!s.step.argumentMarker)?.result;
 if(verdict?.state==='confirmed'&&last?.status==='ok'&&!last.value){
   blink('The argument is confirmed. Its result is the empty statement, so there is no theorem to state.');
   return
 }
 if(verdict?.state!=='confirmed'||!verifiedResult(last)||!last.value){
   blink(verdict?.message||'The argument was not confirmed. The heading is unchanged.');
   return
 }
 const expression=format==='raw'?last.displayValue||last.value:last.displayLanguage||last.language;
 if(!expression||/[\r\n]/.test(expression)){
   blink('Leo could not verify a wording for this result. Raw [ADA] is available.');
   return
 }
 // Preserve the author's heading and append to the existing numbered claim.
 // Outside a theory, keep the editable result as prose with its original
 // label, without inventing a formal theorem or a cross-scope proof link.
 const line=target.line;
 let insert;
 const linked=heading.cmd==='proof'&&rows[heading.root]?.cmd==='theory';
 if(linked){
   if(target.root!==heading.root||!target.stamp||!heading.stamp)return;
   insert=line.text.trimEnd()+' '+expression+'.\nProof of Theorem '+target.stamp+' by Argument '+heading.stamp+'.'
 }else{
   const label=title.name?' ('+title.name+')':'';
   insert='\tTheorem'+label+'. '+expression+'.'
 }
 if(book.edit?.key===key)book.finish(false);
 const tr=proofBatchEdit({from:line.from,to:line.to,insert},'input.leoRewrite');
 editor.dispatch(tr);
 book.refresh();
 // The argument was checked against the old document. Finish State on
 // the new document so the normal verifier can certify the exact wording
 // and its proof link together. Only written search steps may run.
 if(linked)requestArgumentCheck(argumentHead);
 blink('Theorem written. Undo restores the heading.')
}
