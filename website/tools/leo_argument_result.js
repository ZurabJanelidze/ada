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

// These are display records only. Scope them to one manuscript snapshot.
// A new layout can replace every paragraph object after a one-letter edit.
const argumentChecks=new WeakMap();
function currentArgumentChecks(rows){
 const item=argumentChecks.get(rows);
 if(item&&item.owner===active&&item.kernel===sources&&item.imports===importSet&&item.boolean===active.boolean)
   return item.marks
}
// Arguments have no theorem state of their own. Retain successful checks and
// their inputs so edits after reopening still invalidate dependent arguments.
function savedArgumentMarks(rows){
 const marks=currentArgumentChecks(rows);
 if(!marks?.size)return;
 const entries=[];
 for(const [head,{verdict,inputs}] of marks)
   if(verdict.state==='confirmed')entries.push([head,...inputs]);
 if(entries.length)return entries
}
function packArgumentMarks(record,entries){
 const seal=proofFingerprint([record.paperSource,record.checkContext,entries]);
 const argumentMarks={entries,seal};
 if(headerJSON({...record,argumentMarks}).length<=2000000)record.argumentMarks=argumentMarks
}
// Only restore display marks for a validated record with matching kernel,
// imports and exact manuscript positions. The checker never reads them.
function restoreArgumentMarks(layout,record){
 const rows=layout.meta,{entries,seal}=record.argumentMarks||{};
 if(!Array.isArray(entries)||!entries.length||entries.length>rows.length||
    record.paperSource!==proofFingerprint([record.seal,leoDisplaySource(layout)]))return;
 const marks=new Map();
 for(const entry of entries){
   if(!Array.isArray(entry)||!entry.length)return;
   const [head,...inputs]=entry;
   if(!Number.isInteger(head)||!rows[head]?.argumentBody?.closed||marks.has(head)||inputs.length>head||
      inputs.some(k=>!Number.isInteger(k)||k<0||k>=head))return;
   marks.set(head,{verdict:{state:'confirmed',message:'Saved argument confirmation.'},inputs})
 }
 if(seal!==proofFingerprint([record.paperSource,record.checkContext,entries]))return;
 argumentChecks.set(rows,{owner:active,kernel:sources,imports:importSet,boolean:active.boolean,marks})
}
function preserveArgumentChecks(tr,rows){
 const before=tr.startState.doc,after=tr.newDoc,old=docMaps.get(before)?.rows;
 const marks=currentArgumentChecks(old);
 if(!marks?.size)return;
 if(metadataOnly(tr)){
   argumentChecks.set(rows,argumentChecks.get(old));
   return
 }
 // Map original line positions, including a new paragraph inserted
 // exactly at a heading. Never match two arguments just by their number.
 function move(i){
   if(i==null||i<0)return i;
   const line=old[i].line,j=after.lineAt(tr.changes.mapPos(line.from,1)).number-1;
   // A paste may replace the whole line with a note followed by the
   // original line. In that case its end still identifies the heading.
   if(rows[j].line.text!==line.text){
     const k=after.lineAt(tr.changes.mapPos(line.to,-1)).number-1;
     if(rows[k].line.text===line.text)return k
   }
   return j
 }
 const moved=new Map(),kept=new Map();
 function unchanged(i){
   if(moved.has(i))return moved.get(i);
   const j=move(i),a=old[i],b=rows[j];
   moved.set(i,null);
   if(!b||a.cmd!==b.cmd||a.line.text!==b.line.text||move(a.root)!==b.root||
      a.sectionPath!==b.sectionPath)return;
   const g=a.argumentBody||a.proofGroup,h=b.argumentBody||b.proofGroup;
   if(g||h){
     if(!g||!h||g.closed!==h.closed||g.interrupted!==h.interrupted||
        move(g.start)!==h.start||move(g.end)!==h.end||g.end-g.start!==h.end-h.start)return;
     // Most edits are outside the body. Inspect the text only for an
     // overlapping edit, without asking Leo to read a single sentence.
     if(tr.changes.touchesRange(old[g.start].line.from,old[g.end].line.to))
       for(let k=0;k<=g.end-g.start;k++)
         if(old[g.start+k].line.text!==rows[h.start+k].line.text)return
   }
   moved.set(i,j);
   return j
 }
 // A vocabulary edit can change how unchanged text is read.
 const cut=new Map();
 function declarations(meta,doc,from,to){
   const found=[];
   for(let i=doc.lineAt(from).number-1,end=doc.lineAt(to).number-1;i<=end;i++){
     const r=meta[i];
     if(!r.depth&&!r.paragraph&&(r.cmd==='notation'||r.cmd==='definition'||r.cmd==='introduce'||r.reservation))
       found.push(i)
   }
   return found
 }
 function invalidate(root,line){cut.set(root,Math.min(cut.get(root)??Infinity,line))}
 tr.changes.iterChangedRanges((a,b,c,d)=>{
   const was=declarations(old,before,a,b),now=new Set(declarations(rows,after,c,d));
   for(const i of was)if(!now.delete(unchanged(i)))invalidate(move(old[i].root),move(i));
   for(const i of now)invalidate(rows[i].root,i)
 });
 for(const [i,mark] of marks){
   const j=unchanged(i);
   if(j==null||!rows[j].argumentBody||cut.get(rows[j].root)<=j)continue;
   const inputs=mark.inputs.map(unchanged);
   if(inputs.some(k=>k==null))continue;
   kept.set(j,{verdict:mark.verdict,inputs})
 }
 if(kept.size)argumentChecks.set(rows,{...argumentChecks.get(old),marks:kept})
}
function checkedArgument(group,view,rows){
 const saved=currentArgumentChecks(rows)?.get(group.argumentHead);
 if(saved)return saved.verdict;
 // After reopening, the saved theorem verdict covers its argument's
 // actual steps and the link. Use it only for the same margin display.
 const head=group.argumentHead,unit=view&&proofAtLine(view.layout,head);
 if(unit?.linkedArguments?.size===1&&unit.linkedArguments.has(head)&&view.states[unit.index]==='confirmed')
   return {state:'confirmed',message:'Checked with the linked theorem.'}
 return null
}
function rememberArgumentChecks(task,results){
 const head=task.argumentRequest?.argumentHead;
 const rows=structure(editor.state.doc).rows;
 const marks=new Map(currentArgumentChecks(rows));
 let byNumber;
 const record=(i,group)=>{
   const verdict=results[i]?.argumentVerdict;
   if(!group||!verdict||!rows[i]?.argumentBody)return;
   // Follow both implicit kernel uses and explicit references, including
   // dependencies of the earlier arguments that supplied this proof.
   const inputs=new Set(argumentDependencies(task.layout,group,results[i].uses).map(g=>g.argumentHead));
   if(!byNumber){
     byNumber=new Map();
     for(const u of task.layout.units)byNumber.set(String(task.layout.plan.numbers[u.head]),u.claim)
   }
   function include(k){
     for(const n of results[k]?.uses||[]){
       const prior=byNumber.get(String(n));
       if(prior!=null&&prior<i&&rows[prior].cmd!=='theory')inputs.add(prior)
     }
   }
   include(i);
   for(const k of inputs)include(k);
   marks.set(i,{verdict,inputs:[...inputs]})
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
 for(const {g,begin} of task.layout?.plan.blocks||[]){
   const i=g.argumentHead;
   if(i==null)continue;
   const owner=task.layout.owner[begin];
   // A local recheck copies untouched rows from the old worker snapshot.
   // They cannot renew a verdict invalidated by a changed prerequisite.
   if(task.local&&!task.local.dirty.has(owner))continue;
   const selected=head!=null?head===i:task.focusClaim==null||task.layout.units[owner]?.claim===task.focusClaim;
   if(selected||verifiedResult(results[i])&&results[i].argumentVerdict?.state==='confirmed')record(i,g)
 }
 if(marks.size)argumentChecks.set(rows,{owner:active,kernel:sources,imports:importSet,boolean:active.boolean,marks})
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
   insert=line.text.trimEnd()+' '+expression+'.\nProof of Theorem '+publicNumber(target)+' by Argument '+publicNumber(heading)+'.'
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
