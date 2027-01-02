// A top-level Prove command and the compact paragraph are search requests,
// not handwritten proof steps. Retrying them must preserve any hints.
function wholeRequest(layout,u){
 const g=layout.meta[u.claim].proofGroup;
 return g?!!existingProofRequest(layout.meta,u.claim):
   u.body.length===1&&/^(?:Prove|Compute)\s+@/i.test(layout.plan.lines[u.body[0]].trimStart())
}
// Expand this shorthand on entry so the saved text remains ordinary ADA,
// including when it is later read by the publication checker.
function completeEasyCommand(tr){
 if(!tr.docChanged||(!tr.isUserEvent('input')&&!nbContinuation(tr)))return tr;
 const doc=tr.newDoc,changes=[];
 tr.changes.iterChangedRanges((_a,_b,from,to)=>{
   if(from===to)return;
   const line=doc.lineAt(to);
   if(line.number===1||to!==line.to||!/^\s*Proof\s+is\s+easy\.\s*$/i.test(line.text))return;
   const prior=structure(doc).rows[line.number-2];
   if(!proofClaim(prior)||!theoremWords.has(prior.cmd))return;
   const start=line.from+line.text.search(/\S/);
   changes.push({from:start,to:start+5,insert:'The proof'})
 });
 return changes.length?[tr,{changes,sequential:true}]:tr
}
// The widget keeps its disclosure separate from the action. A verdict can
// say "missing" for an open handwritten argument, or "unchecked" for a bare
// statement in a saved manuscript. Use the actual proof for this distinction.
class TheoremBadge extends WidgetType{
 constructor(i,label,state,message,body,collapsed,written,definition){
   super();Object.assign(this,{i,label,state,message,body,collapsed,written,definition})
 }
 eq(other){
   return this.i===other.i&&this.label===other.label&&this.state===other.state&&this.definition===other.definition&&
     this.message===other.message&&this.body===other.body&&this.collapsed===other.collapsed&&this.written===other.written
 }
 updateDOM(node){
   if(node.dataset.line!==String(this.i+1))return false;
   const [toggle,action]=node.children;
   const confirmed=this.state==='confirmed';
   const disclosure=(this.body?(this.collapsed?'Show':'Hide'):'Write')+' the proof of '+this.label;
   toggle.hidden=confirmed||!this.body&&this.written;
   toggle.title=disclosure;
   toggle.setAttribute('aria-label',disclosure);
   toggle.replaceChildren(icon(this.body?'chevron-right':'plus'));
   const label=confirmed?'Confirmed':this.definition?'Check definition':this.written?this.state==='dependent'?'Pending':'Confirm':'Find proof';
   const title=confirmed?(this.body?disclosure:'Show proof output for '+this.label):this.written?'Check the proof of '+this.label:
     'Search for a proof of '+this.label+' using the selected engine';
   const info=(this.definition&&!confirmed?'Check the defining equation':title)+(confirmed?'':' · '+proofBadgeLabels[this.state])+(this.message?'\n'+this.message:'');
   if(this.definition&&!this.body)toggle.hidden=true;
   action.className='proofBadge '+this.state;
   action.dataset.state=this.state;
   action.title=info;
   action.setAttribute('aria-label',label+' · '+this.label);
   action.setAttribute('aria-description',info);
   action.replaceChildren(el('span','',label));
   if(confirmed&&this.body)action.prepend(icon('chevron-right'));
   for(const b of [toggle,action]){
     if(this.body&&b===(confirmed?action:toggle))b.setAttribute('aria-expanded',String(!this.collapsed));
     else b.removeAttribute('aria-expanded')
   }
   return true
 }
 toDOM(view){
   const i=this.i,node=el('span','proofControls');
   node.dataset.line=String(i+1);
   const toggle=el('button','proofDisclosure'),action=el('button');
   for(const b of [toggle,action]){
     b.type='button';b.dataset.line=node.dataset.line;
     b.onmousedown=e=>e.preventDefault();node.append(b)
   }
   this.updateDOM(node);
   node.onclick=e=>{
     e.preventDefault();e.stopPropagation();
     const b=e.target.closest('button');
     if(!b||!node.isConnected)return;
     const doc=view.state.doc,r=structure(doc).rows[i];
     if(!proofClaim(r))return;
     if(b===action&&b.dataset.state!=='confirmed'){requestOneProof(i);return}
     if(b.hasAttribute('aria-expanded')){
       const keyboard=document.activeElement===b;
       changeFold(view,i+1);
       chosenProof={doc,i};
       const selector=b===toggle?'proofDisclosure':'proofBadge';
       if(keyboard)view.dom.querySelector('button.'+selector+'[data-line="'+(i+1)+'"]')?.focus({preventScroll:true});
       return
     }
     if(b===action){inspectCheck(i+1);return}
     const next=i+1<doc.lines?doc.line(i+2):null;
     const blank=next&&!next.text.trim()&&!isComment(next.text);
     view.dispatch({changes:blank?[]:{from:r.line.to,insert:'\n'},
       selection:{anchor:blank?next.to:r.line.to+1},userEvent:'input.proof',scrollIntoView:true});
     view.focus()
   };
   return node
 }
}

// A missing terminal period is a draft, never a new verification baseline.
// Only an exact round trip in the same manuscript can restore the snapshot.
let periodDraft=null;
function removedTheoremStop(old,doc,changes){
 if(doc.length!==old.length-1||doc.lines!==old.lines)return null;
 let i,count=0;
 changes.iterChanges((a,b,from,to)=>{
   count++;
   if(b!==a+1||from!==to||old.sliceString(a,b)!=='.')return;
   const line=old.lineAt(a);
   if(b!==line.from+line.text.trimEnd().length)return;
   const rows=structure(old).rows,row=rows[line.number-1];
   if(proofClaim(row)||row.paragraph?.automatic&&row.steps.some(s=>s.easy&&!s.rest)||
      !row.depth&&/^(?:prove|compute)$/i.test(row.cmd)&&
        /^(?:prove|compute)\s+@[\d.]+(?:\s|$)/i.test(resolvedCommand(rows,line.number-1).trim()))i=line.number-1
 });
 return count===1?i:null
}
function theoremPunctuation(update,after){
 const prior=periodDraft;
 periodDraft=null;
 if(applying||running||queued)return false;
 const doc=update.state.doc,old=update.startState.doc;
 if(prior&&prior.owner===active&&prior.importSet===importSet&&old===prior.draft&&
    prior.revision===revision&&doc.eq(prior.original)){
   clearTimeout(autoTimer);clearTimeout(proofRefreshTimer);
   if(prior.python)active.insertedPython=prior.python;
   typedTheorem=null;
   const automatic=store.auto&&store.seconds&&update.transactions.some(tr=>tr.isUserEvent('input')||nbContinuation(tr));
   queueMicrotask(()=>{
     if(editor.state.doc!==doc||revision!==prior.revision||running||queued)return;
     const view=currentProofView();
     if(!view)return;
     const base=currentBase(),job=base&&localChanges(base,view.layout);
     if(job&&!job.changed)localDisplay(job,false);
     else showProofView(view,true);
     setVerification();
     if(!automatic)return;
     const unit=view.layout.units.find(u=>u.claim===prior.i||u.rows.includes(prior.i));
     if(!unit||!proofClaim(after[unit.claim]))return;
     autoTimer=setTimeout(()=>{
       if(editor.state.doc===doc&&store.auto&&store.seconds&&!running&&!queued)
         requestOneProof(unit.claim,true)
     },180)
   });
   return true
 }
 const i=removedTheoremStop(old,doc,update.changes);
 if(i==null)return false;
 clearTimeout(autoTimer);typedTheorem=null;
 periodDraft={owner:active,importSet,revision:++revision,original:old,draft:doc,i,python:active.insertedPython};
 trackProofEdits(update,after,i);
 resetProofOutput();
 queueProofRefresh();
 summary('incomplete','End the statement with a full stop.');
 return true
}

// An explicit action is independent of Auto recheck. Reuse the editor's
// checked proposal / transcription path without a preliminary manuscript run.
function oneProofSeconds(automatic){
 return automatic?store.seconds:store.proofSeconds
}
function requestOneProof(i,automatic=false){
 if(!batchAvailable())return;
 const view=currentProofView(),unit=view?.layout.units.find(u=>u.claim===i);
 const row=view?.layout.meta[i];
 if(!unit||!proofClaim(row)||view.states[unit.index]==='confirmed')return;
 const insert=!row.proofGroup&&!unit.body.length&&inlineProofStart(view.layout.meta,i)<0;
 const find=insert||wholeRequest(view.layout,unit);
 const naming=insert&&row.cmd==='introduce'&&namingInsertion(row);
 if(automatic&&!find)return;
 if(find&&!naming&&!store.seconds){
   blink('Set Proof search time above zero to find a proof.');limit.focus();return
 }
 clearTimeout(autoTimer);clearTimeout(proofRefreshTimer);
 typedTheorem=null;
 const single={owner:active,doc:editor.state.doc,revision,importSet,i,find,automatic,insert,naming,
   pending:view.states[unit.index]==='dependent',
   engine:selectedSearchEngine(),seconds:oneProofSeconds(automatic)};
 forceRequest={single};queued=true;busy(true);
 const preparing=naming?'Preparing definition':'Preparing search';
 summary('waiting',find?preparing+'…':'Checking the written proof…');
 if(!worker)boot();
 if(find){
   $('#engine').textContent=preparing+'…';
   proofLens.begin({single,meta:view.layout.meta},i,row.n,performance.now());
   proofLens.tick(preparing,'')
 }
 if(ready&&!tokenQuery)performCheck()
}
function runOneProof(single){
 if(single.owner!==active||single.doc!==editor.state.doc||single.revision!==revision||
    single.importSet!==importSet){proofLens.settle();busy(false);return}
 const {i,seconds,find}=single,meta=structure(single.doc).rows;
 const task={id:++seq,revision,meta,boolean:active.boolean,importSet,seconds,manual:false,single};
 if(single.insert){
   const paragraph=single.naming?single.naming.insert.trimStart():'The proof is easy.';
   if(!checkProposal({done:task},i,paragraph))failedOneProof('The statement is incomplete.');
   return
 }
 running=task;busy(true);
 summary('waiting',(find?'Searching for a proof of ':'Checking the proof of ')+currentNums().text(resultLabel(meta[i]))+'…');
 const packet=oneProofPayload(task,true);
 if(packet)submitProofSearch(task,packet);
 setVerification(activity(i))
}
function failedOneProof(detail){
 proofLens.settle();
 busy(false);setVerification();
 const message=detail||'No proof found with the selected engine and search time.';
 const view=currentProofView();
 if(view&&!lastResult)showProofView(view,true);
 summary('incomplete',message);
 blink(message)
}
// Restore only worker-issued handles. If none are available, read the
// necessary prefix, counting and searching just the selected proof.
function oneProofPayload(task,opening=false){
 const plan=checkingPlan(task),layout=task.layout=localLayout(task.meta,plan);
 const {single}=task,u=layout.units.find(unit=>unit.claim===single.i);
 const base=currentBase();
 // A compact search only needs its own goal. The final check of the
 // written paragraph can release waiting proofs in the same worker pass.
 const selected=new Set([u.index]);
 if(proofAtLine(layout,checkCaretLine())===u)task.focusClaim=u.claim;
 if(task.focusClaim==null&&(!task.proposal||task.proposal.compact||single.naming))
   selectPendingProofs(layout,selected);
 task.checkBase=base;task.local=null;task.prefixEdits=null;
 // A reduced check omits unresolved premises. Read the actual prefix
 // for Pending so a conditional proof is not mistaken for a broken one.
 if(!single.pending&&selected.size===1&&base&&base.worker===worker&&sent&&sent.importSet===importSet&&sent.boolean===active.boolean){
   const job=localChanges(base,layout),diff=job.diff;
   if(!diff.removed.size&&!diff.statements.size&&[...diff.proofs].every(i=>i===u.index)){
     job.dirty=new Set([u.index]);
     job.includeOpen=single.find&&!task.proposal?.compact;
     const reduced=localPacket(job);
     if(reduced){task.local=job;return checkPayload(task,false,reduced)}
   }
 }
 let end=0;
 for(const i of selected)for(const k of layout.units[i].at)end=Math.max(end,k+1);
 task.prefixEdits=selected;
 const prefix={...plan,lines:plan.lines.slice(0,end),numbers:plan.numbers.slice(0,end)};
 // A cold Confirm needs the same prerequisite evidence as Check edit.
 if(opening&&!single.find&&!single.automatic&&!task.boolean){
   sendOpeningEdit(task,prefix);
   return
 }
 return checkPayload(task,false,prefix)
}
function scopeOneProof(task,message){
 const indices=message.proofGroups[0][0],plan=task.layout.plan;
 message.searchEngine=task.single.engine;
 if(task.proposal&&!(task.prefixEdits?.size>1))message.strictInsertion=true;
 message.searchLines=[];
 for(const position of indices){
   const k=task.local?task.local.indices[position]:position;
   if(!/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[k].trimStart()))continue;
   const n=String(plan.numbers[k]);
   if(task.proposal?.compact)continue;
   delete message.replayLines[n];
   message.searchLines.push(n)
 }
 // A fresh click must retry the selected proof even after an identical miss.
 if(!task.local)message.local={restore:[],retain:[],first:indices.reduce((a,b)=>Math.min(a,b))};
 task.editedEntry=task.verification.byIndex[indices.findLast(k=>task.verification.byIndex[k])];
 for(const item of task.verification.entries)item.source=task.single.i
}

// A worker may have used provisional premises. Attribution records how
// the text was found and must never count as a verdict on that text.
let onGeneratedProof; // Installed by the hosted editor for private drafts.
function markAwaitingCheck(items,state='unchecked',parents=[]){
 clearTimeout(autoTimer);clearTimeout(proofRefreshTimer);
 completed.clear();typedTheorem=null;localBase=null;
 const view=currentProofView(),affected=new Set();
 for(const u of view.layout.units){
   if(!view.states[u.index]||!items.has(u.claim))continue;
   affected.add(u.index);
   // A completed search has an engine and strategy even when replay of
   // its written steps is deferred. A single generated step does not
   // attribute the surrounding handwritten argument.
   const origin=items.get(u.claim);
   if(origin){
     markGenerated(view,u.index);
     if(origin!==true)putStrategy(view,u.index,origin)
   }
 }
 suspendProofDependents(view,affected);
 for(const i of affected)view.states[i]=state;
 if(parents.length){
   const claims=new Set(parents.map(t=>t.claim));
   for(const u of view.layout.units)if(claims.has(u.claim))
     for(const i of affected)view.children[u.index].add(i)
 }
 for(const i of view.strategies?.keys()||[])
   if(view.states[i]!=='confirmed'&&!view.generated?.has(i))view.strategies.delete(i);
 setProofView(view);save();
 if([...items.values()].some(Boolean))onGeneratedProof?.();
 return view
}
function showAwaitingCheck(view,message){
 sent=received=checkedMemory=null;
 resetProofOutput();setVerification();renderSourceProofs([]);
 showProofView(view,true);blink(message)
}
// Read costs from the actual written proofs, including any deductions at
// QED. A compact request without inserted text retains its own proof cost.
function selectedSearchTotals(done,m){
 const selected=new Map();
 for(const [i,strategy] of done.searchOutcomes||[]){
   const row=m.rows[i];
   if(verifiedResult(row)&&!done.single?.naming)selected.set(i,row.proofCost?.[0]??strategy?.deductions??0)
 }
 if(!done.plan&&(done.single?.find||done.searchNumbers?.size)){
   const layout=m.localLayout;
   for(const u of layout.units){
     if(selected.has(u.claim)||!wholeRequest(layout,u)||!verifiedResult(m.rows[u.claim]))continue;
     if(done.single?done.single.i!==u.claim:!u.body.some(k=>done.searchNumbers.has(String(layout.plan.numbers[k]))))continue;
     const raw=m.localRaw.rows[u.body[0]];
     const steps=m.rows[u.claim].proofCost?.[0]??raw?.proofCost?.[0];
     if(steps!=null)selected.set(u.claim,steps)
   }
 }
 if(selected.size)proofLens.totals(selected.size,0,[...selected.values()].reduce((sum,n)=>sum+n,0))
}
function deferGenerated(done,tr,items,parents=[]){
 if(!tr.docChanged||done.revision!==revision||done.importSet!==importSet)return false;
 skipWrittenClock(done);
 applying=true;
 try{editor.dispatch(tr)}finally{applying=false}
 const selected=[...items.values()].filter(Boolean);
 if(selected.length)proofLens.totals(selected.length,0,selected.reduce((sum,s)=>sum+(s.deductions??0),0));
 if(parents.length)
   showAwaitingCheck(markAwaitingCheck(items,'dependent',parents),'Proof inserted. Pending confirmation of earlier theorems.');
 else showAwaitingCheck(markAwaitingCheck(items),'Inserted unchecked steps. Choose Confirm or Recheck all to verify them.');
 return true
}
// Translate the worker's line numbers into the current manuscript, including
// earlier claims whose proofs were already written before this search began.
function conditionalParents(meta,claim,needs,remap){
 const ids=new Set(needs?.map(n=>remap?.get(String(n))??String(n)));
 const parents=[];
 for(let i=0;i<claim&&ids.size;i++){
   const r=meta[i];
   if(r.root===meta[claim].root&&proofClaim(r)&&ids.delete(String(r.n)))parents.push({claim:i})
 }
 return parents
}
function insertConditionalProof(done,pending){
 const {meta,batch:b,single,proposal}=done;
 const target=b?.targets[b.index],claim=target?.claim??single?.i??proposal?.i;
 const g=meta[claim]?.proofGroup;
 if(!g?.closed||!g.automatic||g.steps.length!==1||!g.steps[0].easy||g.steps[0].rest||
    String(g.steps[0].n)!==pending.line)return false;
 const parents=conditionalParents(meta,claim,pending.needs);
 if(!parents.length)return false;
 const economy=(!done.searched&&(done.teamResult?.economy||done.probeEconomy))||pending.economy;
 const result={...pending.writing,kind:'prove',status:'ok',economy};
 const text=batchParagraph(result,g.start,g.steps[0],meta);
 if(!text)return false;
 const items=new Map([[claim,selectedStrategy(result)||true]]);
 if(!b){
   if(!store.auto&&(!single||single.automatic))return false;
   const edit=proposal?proposedProof(claim,text):
     proofBatchEdit(batchChange({meta},{claim,compact:true},text),'input.autoproof');
   if(!structure(edit.newDoc).rows[claim]?.proofGroup?.closed)return false;
   return deferGenerated(done,edit,items,parents)
 }
 const edit=proofBatchEdit(batchChange(b,target,text),'input.batchProofs');
 if(!structure(edit.newDoc).rows[claim]?.proofGroup?.closed)return false;
 commitBatchParagraph(b,edit,target,economy?.selected_count);
 if(!target.proposed)b.pending++;
 target.proposed=false;
 skipWrittenClock(done);
 const view=markAwaitingCheck(items,'dependent',parents);
 editor.dispatch({effects:proofVerdicts.of(savedVerdicts(view))});
 return true
}
function deferParagraph(done,i,text,outcome){
 const tr=proposedProof(i,text);
 if(!structure(tr.newDoc).rows[i]?.proofGroup?.closed)return false;
 return deferGenerated(done,tr,new Map([[i,outcome||true]]))
}
function deferExpansion(done,m,plan,explicit){
 // Keep the normal citation remapping and undo boundaries for Prove and
 // Compute. A generated step inside a handwritten proof has no authorship
 // claim on the containing argument.
 if(!plan.blocks.every(b=>verifiedResult(m.rows[b.index])))return false;
 const tr=editor.state.update({changes:plan.edits,userEvent:'input.compute',
   scrollIntoView:!explicit,annotations:Transaction.time.of(0)});
 const meta=structure(tr.newDoc).rows,items=new Map();
 if(meta.length!==plan.meta.length||meta.some((r,i)=>r.line.text!==plan.meta[i].line.text))return false;
 const layout=localLayout(meta,checkingPlan({meta}));
 for(const block of plan.blocks){
   if(block.paragraph)items.set(block.result,selectedStrategy(m.rows[block.index])||true);
   else for(const unit of layout.units)if(unit.rows.some(i=>i>=block.start&&i<=block.end))
     items.set(unit.claim,items.get(unit.claim)||false)
 }
 return deferGenerated(done,tr,items)
}
