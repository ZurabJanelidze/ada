// The command is an editor action. Never save it as a mathematical assertion
// or run it when loading a file, replaying history or checking proofs.
const createTheoremEffect=StateEffect.define();
function createTheoremCommand(tr){
 if(applying||!tr.docChanged||(!tr.isUserEvent('input')&&!nbContinuation(tr))||tr.startState.selection.ranges.length!==1)return tr;
 const doc=tr.newDoc;
 let command;
 tr.changes.iterChanges((_a,_b,from,to,text)=>{
   const end=to-(text.length-text.toString().trimEnd().length);
   if(end<=from||doc.sliceString(end-1,end)!=='.')return;
   const line=doc.lineAt(end);
   if(isComment(line.text)||!/^\s*Create\s+a\s+theorem\.\s*$/i.test(line.text))return;
   const row=structure(doc).rows[line.number-1];
   if(row.paragraph?!row.paragraph.attached||row.paragraph.steps.some(s=>s.from<line.from&&!s.comment):row.depth)return;
   command=line
 });
 if(!command)return tr;
 return [tr,{changes:{from:command.from,to:command.to},sequential:true,
             effects:createTheoremEffect.of(command.number-1)}]
}
function listenForTheorem(update){
 for(const tr of update.transactions)for(const effect of tr.effects){
   if(!effect.is(createTheoremEffect))continue;
   const doc=update.state.doc,owner=active;
   queueMicrotask(()=>{
     if(active===owner&&editor.state.doc===doc)requestDiscovery(effect.value)
   })
 }
}
document.addEventListener('ada-create-theorem',event=>{
 if(!editor)return;
 event.preventDefault();
 const doc=editor.state.doc;
 requestDiscovery(doc.lines-(doc.line(doc.lines).text.trim()?0:1))
});

function requestDiscovery(i){
 clearTimeout(autoTimer);clearTimeout(proofRefreshTimer);
 clearTimeout(hintTimer);closeCompletion(editor);
 typedTheorem=null;completed.clear();
 if(!store.seconds){blink('Set Proof search time above zero to create a theorem.');limit.focus();return}
 const doc=editor.state.doc,rows=structure(doc).rows;
 const prior=rows[i-1];
 if(!prior||prior.cursor?.closed||rows[prior.cursor?.root]?.cmd!=='theory'){
   blink('Start a theory and add some axioms or proved results first.');return
 }
 if(running?.batch||forceRequest?.batch||running?.single||running?.discovery||forceRequest?.discovery){
   blink('Wait for the current search to finish or choose Stop.');return
 }
 const discovery={doc,owner:active,revision,importSet,boolean:active.boolean,i,seconds:store.proofSeconds,
   engine:selectedSearchEngine(),rows,choices:[],exclude:[],base:currentBase()};
 forceRequest={discovery};queued=true;busy(true);
 summary('waiting','Reading the theory for a new theorem…');
 if(!worker)boot();
 if(ready&&!running&&!tokenQuery)performCheck()
}
function discoveryEdit(d,proof){
 const insert='Theorem. '+d.choice.words+'.\n'+proof;
 const changes=d.i===d.doc.lines?{from:d.doc.length,insert:'\n'+insert}:
   {from:d.doc.line(d.i+1).from,insert};
 return proofBatchEdit(changes,'input.createdTheorem')
}
// Start with only the prefix. In the second pass the successful recipe is
// replayed to obtain the normal editor wording, with its actual line numbers.
// The third pass checks the exact proposed paragraph with search disabled.
function runDiscovery(d,proof){
 if(!batchCurrent(d)){busy(false);return}
 const edit=proof?discoveryEdit(d,proof):null;
 let meta=edit?structure(edit.newDoc).rows:d.rows.slice(0,d.i);
 const group=edit&&meta[d.i]?.proofGroup;
 if(edit&&!group?.closed)return nextDiscovery(d);
 const compact=proof==='The proof is easy.';
 if(compact)meta=meta.slice(0,group.end+1);
 const task={id:++seq,revision,meta,boolean:d.boolean,importSet,seconds:edit?0:d.seconds,
   discovery:d,edit,compact,checkBase:d.base,manual:false};
 const plan=checkingPlan(task);
 task.layout=localLayout(meta,plan);
 running=task;
 busy(true);
 const packet=checkPayload(task,false,plan);
 packet.searchLines=[];packet.seconds=0;
 packet.batchPartial=!edit||compact;
 if(!edit){
   packet.createTheorem=d.seconds;packet.exclude=d.exclude;
 }else if(compact){
   const step=plan.map[group.start].steps[0];
   packet.replayLines={...packet.replayLines,[plan.numbers[step.at]]:d.choice.recipe}
 }else{
   // Later statements can disqualify a duplicate, but never supply evidence.
   const later=[];
   for(let j=group.end+1;j<meta.length&&meta[j].root===meta[d.i].root;j++){
     const r=meta[j];
     if(!r.depth&&!r.paragraph&&(theoremWords.has(r.cmd)||['conjecture','axiom','definition','introduce'].includes(r.cmd)))
       later.push(plan.map[j].at)
   }
   if(later.length)packet.checkNovelty={claim:plan.map[d.i].at,later}
 }
 summary('waiting',edit?'Checking the proposed theorem and proof…':'Looking for a short theorem with a multi-step proof…');
 worker.postMessage(packet)
}
function nextDiscovery(d){
 if(!batchCurrent(d))return;
 d.choice=d.choices.shift();
 if(!d.choice){
   sent=received=null;
   failedOneProof(d.exclude.length?'No further checked proposal found.':
     'No short new theorem with a verified multi-step proof was found. Try more time or add more results.');
   return
 }
 runDiscovery(d,'The proof is easy.')
}
function finishDiscovery(done,m){
 const d=done.discovery;
 setVerification();
 if(!batchCurrent(d))return;
 if(m.importError||m.expired||!m.rows){
   sent=received=null;
   failedOneProof(m.importError||'The theory changed. Run Create a theorem again.');return
 }
 if(!done.edit){
   d.choices=m.discoveries||[];
   nextDiscovery(d);return
 }
 const row=m.rows[d.i],group=done.meta[d.i].proofGroup;
 if(m.duplicate||!verifiedResult(row)||row.verdict?.state!=='confirmed'||row.value!==d.choice.value)return nextDiscovery(d);
 if(done.compact){
   const step=m.rows[group.start]?.steps?.[0],commands=step&&computedSteps(step.result);
   if(!commands)return nextDiscovery(d);
   const parts=writtenProofRows(commands,step.result,group.start,step.step,done.meta);
   if(!parts.length||parts.some(p=>/^(?:Prove|Compute|Similarly|Then)\b|\.{3}$/i.test(p.text)))return nextDiscovery(d);
   runDiscovery(d,paragraphText(parts));return
 }
 const text=done.edit.newDoc.sliceString(done.meta[group.start].line.from,done.meta[group.end].line.to);
 showDiscovery(d,done,m,text)
}
function showDiscovery(d,done,m,text){
 const pick=d.choice;
 let resolved=false;
 d.exclude.push(pick.words);
 summary('good','Ada found a theorem and checked its proof.');
 showDialog('Proposed theorem');
 const box=el('div','theoremProposal');
 const score=el('p','proposalScore');
 score.append(icon('circle-check'),document.createTextNode('Proof confirmed · '+pick.count+' deductions · '+proofEngineName(d.engine)));
 const details=el('details');
 const proof=el('div','proposalProof',currentNums().text(text));
 const outcome=selectedStrategy({status:'ok',economy:pick.economy});
 if(/\bQED\.?\s*$/i.test(text))proof.append(adaQedBadge(outcome,{label:'Proposed theorem',state:'confirmed'}));
 details.append(el('summary','','View proof'),proof);
 const actions=el('div','proposalActions');
 const insert=button('Insert theorem and proof','plus',()=>{
   resolved=true;closeDialog();
   if(!batchCurrent(d)||running||queued||!done.edit.newDoc.eq(discoveryEdit(d,text).newDoc)){
     blink('The manuscript changed. Run Create a theorem again.');return
   }
   // Apply precisely the filtered changes that were confirmed. Folds and
   // selection may have changed since the preview was built.
   const tr=editor.state.update({changes:done.edit.changes,filter:false,
     selection:{anchor:done.meta[d.i].line.from},scrollIntoView:true,
     annotations:isolateHistory.of('full'),userEvent:'input.createdTheorem'});
   commitProofBatch(tr);
   const result={...done,discovery:null,revision,meta:structure(editor.state.doc).rows,
     searchOutcomes:new Map([[d.i,outcome]])};
   finishResult(result,m);
   editor.focus();
   blink('Inserted the theorem and its verified proof. Undo removes both.')
 });
 insert.id='insertCreatedTheorem';
 actions.append(button('Cancel',null,closeDialog));
 if(d.choices.length){
   const another=button('Another theorem',null,()=>{
     resolved=true;closeDialog();
     if(batchCurrent(d)&&!running&&!queued)nextDiscovery(d)
   });
   another.id='anotherTheorem';actions.append(another)
 }
 actions.append(insert);
 box.append(el('p','proposalClaim',pick.words+'.'),score,details,actions);
 body.append(box);
 dialog.addEventListener('close',()=>{
   if(!resolved&&batchCurrent(d)&&!running&&!queued){
     sent=received=null;
     if(lastResult)renderSummary(lastResult.rows,lastResult.meta);
     else summary('dirty','Proposal dismissed. The manuscript is unchanged.')
   }
 },{once:true})
}
