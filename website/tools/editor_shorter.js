// A comparison reads its own copy of the manuscript. Workers share verified
// inheritance, but never share search results, proof handles or verdicts.
function shorterControl(all){
 const control=button(all?'Find shorter proofs for all':'Find a shorter proof',all?'list-checks':'search',()=>compareProofs(all));
 control.id=all?'shorterAll':'shorterProof';
 control.title=(all?'Try every completed proof':'Place the cursor in a statement or its proof')+
   '. Each available engine gets the selected time per proof. Review shorter proofs before applying them.';
 return control
}
function improveProofControl(){
 const control=button('Improve proof','search',()=>compareProofs(false,true));
 control.id='improveProof';
 control.title='Place the cursor in a theorem or its proof. Each available engine gets the selected time to find a proof of lower complexity. Review the result before replacing the original.';
 return control
}
function proofComplexityText(units){return (units/100).toFixed(2)}
function comparisonScore(task,row){
 const score=task.improve?row?.proofUnits:row?.proofCost?.[0];
 return Number.isSafeInteger(score)&&score>=0?score:null
}
function closeComparison(task){
 if(!task?.comparison)return;
 clearInterval(task.timer);
 task.reader?.close();
 delete task.reader;delete task.scores;
 for(const slot of task.pool){
   slot.abort?.();
   slot.worker?.terminate()
 }
 task.pool.length=0
}
function comparisonCurrent(task){
 return batchCurrent(task)&&sources===task.sources&&kernelVersion===task.kernel
}
function comparisonRequest(task,slot,packet){
 return new Promise((resolve,reject)=>{
   const worker=slot.worker;
   if(running!==task||!comparisonCurrent(task))return reject(Error('The manuscript changed.'));
   let timer;
   function finish(value,error){
     clearTimeout(timer);
     slot.abort=worker.onmessage=worker.onerror=worker.onmessageerror=null;
     if(error)reject(error);else resolve(value)
   }
   function fail(message){finish(null,Error(message||'The proof checker stopped.'))}
   function guard(ms){
     clearTimeout(timer);
     timer=setTimeout(()=>fail('An engine stopped responding. The original proofs are unchanged.'),ms)
   }
   slot.abort=()=>fail('Search stopped.');
   worker.onerror=worker.onmessageerror=e=>{e.preventDefault?.();fail(e.message)};
   worker.onmessage=({data:m})=>{
     if(running!==task||!comparisonCurrent(task)){fail('The manuscript changed.');return}
     if(m.kind==='failed'||m.expired||m.importError){fail(m.importError||m.message);return}
     if(packet.packed){if(m.kind==='ready')finish(m);return}
     if(m.id!==packet.id)return;
     if(m.kind==='search'){
       proofLens.search(slot.work,m);
       guard(m.seconds?m.seconds*1000+5000:180000)
     }else if(m.kind==='search-sample')proofLens.sample(m.expression,slot.id);
     else if(m.kind==='proof-progress')guard(180000);
     else if(m.kind==='result')finish(m)
   };
   guard(packet.packed?45000:180000);
   worker.postMessage(packet)
 })
}
async function comparisonRows(task,slot,plan,options={},trial=null){
 const prior=slot.plan;
 let cut=0;
 if(prior)while(cut<plan.lines.length&&prior.lines[cut]===plan.lines[cut]&&prior.numbers[cut]===plan.numbers[cut])cut++;
 const packet={id:'compare-'+(++seq),boolean:task.boolean,seconds:0,searchLines:[],
   cut,lines:plan.lines.slice(cut),numbers:plan.numbers.slice(cut),
   ...(prior?{previous:slot.previous}:{imports:importPayload,importProofs}),
   batchPartial:true,strictInsertion:true,...options};
 // Fresh workers may have a long prefix to read before search begins.
 // Progress reports keep the watchdog alive while the kernel is busy.
 if(!prior)packet.proofGroups=proofGroups(trial?localLayout(trial.meta,plan):task.layout);
 const m=await comparisonRequest(task,slot,packet);
 if(!m.rows)throw Error('The proof checker did not return a reading.');
 const rows=m.start?slot.rows.slice(0,m.start).concat(m.rows):m.rows;
 for(const [i,value] of Object.entries(m.patches||{}))rows[+i]=value;
 if(rows.length!==plan.lines.length)throw Error('An engine returned an incomplete manuscript.');
 slot.rows=rows;slot.previous=packet.id;slot.plan=plan;
 const display={rows};
 if(trial){
   // The earlier claims have already been projected for the baseline.
   // Preserve the original indices when validating just this paragraph.
   const map=[],{g}=trial;
   map[g.claim]=plan.map[g.claim];
   projectResult(display,{...plan,map,blocks:[plan.map[g.start].block]})
 }else projectResult(display,plan);
 return {raw:rows,rows:display.rows}
}
// The chart and the comparison worker must agree on which proof can
// be replaced without removing the statement or a shared argument.
function comparisonEdit(layout,unit,improve){
 const {meta}=layout,{claim}=unit,r=meta[claim],g=r.proofGroup;
 if(!proofClaim(r)||r.cmd==='introduce'||meta[r.root]?.cmd==='argument')return;
 let first,last,at,changes=[];
 if(g){
   if(!g.attached||!g.closed||g.naming||g.steps.some(s=>s.namedProof||s.next||s.completes))return;
   first=g.start;last=g.end;
   at=layout.plan.map[first].block.begin
 }else if(unit.body.length){
   // An explicit adjacent Proof block or a recorded standalone Prove.
   const lines=unit.rows.filter(i=>i!==claim);
   first=lines[0];last=lines.at(-1);
   if(first!==claim+1||!(wholeRequest(layout,unit)||
      meta[first].cmd==='proof'&&meta[first].end===last&&meta[last].cmd==='qed'))return;
   if(lines.length!==last-first+1)return;
   at=unit.body[0]
 }else{
   // Inline citations are replaceable only if their statement survives.
   const body=citationBody(r),prefix=proofPrefixLength(body.s),suffix=inlineProofStart(meta,claim,body);
   // A bare restatement can already be a verified proof. Keep its
   // entire assertion when testing a separate replacement paragraph.
   if(prefix<0||suffix<0&&!prefix&&!improve)return;
   const from=r.line.from+body.start;
   if(prefix>0)changes.push({from,to:from+prefix,insert:''});
   else if(suffix>=0){
     const that=body.s.match(/^that\s+/i);
     if(that)changes.push({from,to:from+that[0].length,insert:''});
     changes.push({from:from+suffix,to:from+body.s.length,insert:''})
   }
   at=unit.head
 }
 const edit=text=>[...changes,first==null?{from:r.line.to,insert:'\n'+text}:
   {from:meta[first].line.from,to:meta[last].line.to,insert:text}];
 return {claim,first,last,g,edit,at}
}
// Use the claim's complete, strictly checked derivation. Never substitute
// the saved search certificate for measuring the author's current proof.
function comparisonTarget(task,unit){
 const {meta,layout,before}=task,{claim}=unit,r=meta[claim],g=r.proofGroup;
 const site=comparisonEdit(layout,unit,task.improve);
 if(!site)return;
 const checked=before.rows[claim];
 if(!verifiedResult(checked)||proofState(r,checked)!=='confirmed'){
   if(!task.all)task.reason=!g&&!unit.body.length&&checked?.pending?
     'There is no completed proof to compare. Choose Find proof to search for one.':
     'Ada could not verify the original proof without a new search. Confirm the proof and its prerequisites before comparing.';
   return
 }
 const original=before.raw[site.at];
 const score=comparisonScore(task,original);
 if(score===null){
   if(task.improve)task.reason='Ada could not measure the existing proof. The manuscript is unchanged.';
   return
 }
 if(!task.improve&&score===0){
   if(!task.all)task.reason='The current proof already uses zero deductions. It cannot be shortened by this measure.';
   return
 }
 return {...site,score,address:String(r.n),count:original.proofCost?.[0],value:checked.value,
   label:task.nums.citation(r,resultLabel(r))+(r.name?' ('+r.name+')':'')}
}
function shorterPlan(target,text,task){
 // The real editor remains untouched. A later search sees the complete
 // prefix of selected revisions with the same renumbering as the final edit.
 const changes=task?.revisionMode?task.winners.flatMap(w=>w.target.edit(w.text)):[];
 const tr=proofBatchEdit([...changes,...target.edit(text)],'input.shorten');
 const claim=changes.length?tr.newDoc.lineAt(tr.changes.mapPos(task.meta[target.claim].line.from,-1)).number-1:target.claim;
 const meta=structure(tr.newDoc).rows,g=meta[claim]?.proofGroup;
 if(!g?.attached||!g.closed||g.naming)return;
 const rows=meta.slice(0,g.end+1),plan=checkingPlan({meta:rows});
 return {meta:rows,g,plan,begin:plan.map[g.start].block.begin}
}
function shorterBadge(raw,plan,group,filters){
 const {saturatedSearch,badgeBound,badgeInjection}=filters;
 if(!saturatedSearch&&badgeInjection==null)return true;
 const {begin,link}=plan.map[group.start].block;
 for(let k=begin;k<=link;k++){
   const r=raw[k];
   if(!r||incompleteStructure(r))return false;
   if(saturatedSearch&&(r.saturation?.length||r.uniformity?.length||r.expressionStructure?.saturated===false))return false;
   if(['proof','prooflink','blank','comment'].includes(r.kind)||r.status==='note')continue;
   const grade=r.replacementGrade;
   if(badgeBound!=null&&!(grade?.[0]<=badgeBound)||badgeInjection!=null&&!(grade?.[1]<=badgeInjection))return false
 }
 return true
}
function candidateSteps(task,target,trial,result){
 const {g,meta,plan}=trial,step=plan.map[g.start].steps[0].step;
 const computed=computedSteps(result);
 if(!computed)return;
 const parts=writtenProofRows(computed,result,g.start,step,meta);
 if(!parts.length||parts.some(p=>/^(?:Prove|Compute|Then)\b|\.{3}$/i.test(p.text)))return;
 if(target.g)retainProofNotes(parts,task.meta,target.g);
 return paragraphText(parts)
}
async function compareOne(task,target){
 const trial=shorterPlan(target,'The proof is easy.',task);
 if(!trial||!trial.g.automatic)return;
 const {plan,g}=trial,at=plan.map[g.start].steps[0].at,line=String(plan.numbers[at]);
 // An existing recipe for the same *number* belongs to the old proof.
 // Only earlier abbreviations can supply evidence for the new one.
 const stored={};
 if(task.recipes){
   const recipes=task.revisionMode&&task.winners.length?
     comparisonReplay(task,localLayout(trial.meta,plan)):task.recipes;
   for(let k=0;k<plan.map[g.claim].at;k++){
     const n=plan.numbers[k];
     if(recipes[n])stored[n]=recipes[n]
   }
 }
 const candidates=new Map();
 let cursor=0;
 function lanes(){
   proofLens.lanes(task.pool.filter(s=>s.work).map(s=>({id:s.id,work:s.work,
     engine:s.work.laneEngine,label:task.nums.stamp(task.meta[target.claim])})))
 }
 for(const slot of task.pool)slot.work=null;
 async function compare(slot){
   while(cursor<task.engines.length){
     const rank=cursor++,engine=task.engines[rank];
     slot.work={laneEngine:engine};
     lanes();proofLens.activity(slot.work,'Preparing context');
     // A repeated command is not a repeated result. Force this worker to
     // rewind the whole argument even if the preceding engine succeeded.
     const checked=await comparisonRows(task,slot,plan,{
       local:{first:trial.begin,restore:[],retain:[]},structureReplay:stored,
       watchSearch:true,searchEngine:engine,seconds:task.seconds,searchLines:[line],
       ...task.filters,...(task.model&&engine!=='tess'?{miloModel:task.model}:{})
     },trial);
     const head=checked.rows[g.claim],step=checked.raw[at];
     proofLens.activity(slot.work,'Finished');
     if(!verifiedResult(head)||head.verdict?.state!=='confirmed'||head.value!==target.value||
        !verifiedResult(step)||!step.checkedSteps?.length)continue;
     // An equal or longer deduction sequence may use smaller expressions.
     // For complexity, compare only the fully rendered and replayed proof.
     if(!task.improve){
       const cost=checked.raw[trial.begin].proofCost;
       if(!cost||cost[0]>=target.score)continue
     }
     const text=candidateSteps(task,target,trial,step);
     if(!text)continue;
     const prior=candidates.get(text);
     if(!prior||prior.rank>rank)candidates.set(text,{text,engine,rank,strategy:selectedStrategy(step)})
   }
 }
 await Promise.all(task.pool.map(compare));
 // Check the rendered text without search. The worker's proposed recipe
 // may use different deductions from the paragraph an author will save.
 let winner;
 for(const candidate of candidates.values()){
   const written=shorterPlan(target,candidate.text,task);
   if(!written)continue;
   const slot=task.pool[0];
   proofLens.activity(slot.work,'Checking written steps');
   const check=await comparisonRows(task,slot,written.plan,{structureReplay:stored},written);
   const head=check.rows[written.g.claim],header=check.raw[written.begin],cost=header?.proofCost;
   const score=comparisonScore(task,header);
   if(!verifiedResult(head)||head.verdict?.state!=='confirmed'||head.value!==target.value||
      score===null||!Number.isSafeInteger(cost?.[0])||
      !shorterBadge(check.raw,written.plan,written.g,task.filters))continue;
   let evaluation={metric:score};
   if(task.substantial){
     // Recompile this text at its original addresses for the retained
     // measurement context. The applied edit is independently remeasured.
     const original=task.winners.length?shorterPlan(target,candidate.text):written;
     evaluation=original&&await task.scores.candidate(target,original,score);
     if(!evaluation){task.unmeasured++;continue}
   }
   const {metric}=evaluation;
   if(metric>=target.metric)continue;
   if(!winner||metric<winner.metric||metric===winner.metric&&candidate.rank<winner.rank)
     winner={target,...candidate,...evaluation,score,count:cost[0],depth:cost[1]}
 }
 return winner
}

async function compareProofs(all,improve=false,claimLine,revisionMode=null){
 if(!batchAvailable())return;
 if(!store.proofSeconds){blink('Set Proof search time above zero to compare proofs.');limit.focus();return}
 const doc=editor.state.doc,meta=structure(doc).rows,plan=checkingPlan({meta});
 const layout=localLayout(meta,plan);
 const line=claimLine??(chosenProof?.doc===doc?chosenProof.i:doc.lineAt(editor.state.selection.main.head).number-1);
 const focus=meta[line]?.paragraph?.claim??line;
 const units=layout.units.filter(u=>proofClaim(meta[u.claim])&&(all||u.rows.includes(focus)));
 if(!units.length){blink(all?'There are no proofs to compare.':'Place the cursor in a theorem or its proof.');return}
 const engines=Array.from(enginePicker.options).filter(o=>!o.disabled).map(o=>o.value);
 const task={id:++seq,comparison:true,improve,doc,owner:active,meta,revision,importSet,boolean:active.boolean,
   revisionMode,substantial:revisionMode==='substantiality',attempted:0,claims:units.length,unmeasured:0,
   sources,kernel:kernelVersion,nums:displayNumbering(meta),engines,filters:searchFilters(),
   layout,all,seconds:store.proofSeconds,model:typeof currentMilo==='function'?currentMilo():null,
   pool:[],winners:[],steps:0,saved:0,started:performance.now(),recipes:structureScanOptions(plan).structureReplay};
 clearTimeout(autoTimer);clearTimeout(proofRefreshTimer);typedTheorem=null;
 running=task;busy(true);
 proofLens.begin(task,units[0].claim,null,task.started);
 task.timer=setInterval(()=>showElapsed('Comparing',task.started),120);
 summary('waiting','Checking the existing proofs…');
 $('#engine').textContent=revisionMode?'Revising proofs…':'Comparing proofs…';
 let complete=false;
 try{
   await prepareInheritance();
   if(running!==task||!comparisonCurrent(task))return;
   const count=inPage?1:Math.min(engines.length,parallelSearchCount());
   for(let i=1;i<=count;i++){
     let instance;
     try{instance=inPage?pageEngine():workerEngine()}catch{
       if(task.pool.length)break;
       instance=pageEngine()
     }
     task.pool.push({worker:instance,id:i});
     if(!instance.addEventListener)break
   }
   await Promise.all(task.pool.map(slot=>comparisonRequest(task,slot,{packed,sources})));
   task.before=await comparisonRows(task,task.pool[0],plan,{structureReplay:task.recipes});
   const view=currentProofView();
   task.confirmed=new Set(view?.layout.units.filter(u=>view.states[u.index]==='confirmed').map(u=>u.claim));
   const targets=units.map(u=>comparisonTarget(task,u)).filter(Boolean);
   task.total=targets.length;
   if(improve)task.originalUnits=targets[0]?.score;
   // The full worker response is only needed to measure the originals.
   // Retain just the previous verdicts and claims for the combined check.
   task.previous=task.before.rows.map((r,i)=>({valid:verifiedResult(r),
     confirmed:proofState(meta[i],r)==='confirmed'||task.confirmed.has(i),value:r.targetValue??r.value}));
   delete task.before;
   delete task.confirmed;
   if(task.substantial&&targets.length){
     summary('waiting','Measuring local proof depths…');
     task.scores=await revisionScores(task)
   }
   for(const [i,target] of targets.entries()){
     if(running!==task||!comparisonCurrent(task))return;
     target.metric=task.substantial?task.scores.baseline(target):target.score;
     if(target.metric==null)continue;
     task.attempted++;
     proofLens.begin(task,target.claim,null,task.started);
     setVerification(activity(target.claim,'searching'));
     summary('waiting',revisionMode?'Revising '+(i+1)+' of '+targets.length+' · '+target.label+' · '+
       revisionMetric(task)+' '+revisionNumber(task,target.metric):
       improve?'Improving '+target.label+' · Complexity '+proofComplexityText(target.score):
       'Comparing '+(i+1)+' of '+targets.length+' · '+target.label);
     const winner=await compareOne(task,target);
     if(task.substantial&&winner)task.scores.select(target,winner);
     if(!winner)continue;
     task.winners.push(winner);
     // Lens counters count deductions only. A complexity improvement can
     // use the same number of deductions, or even require more.
     task.steps+=winner.count;
     task.saved+=Math.max(0,(target.count??winner.count)-winner.count);
     proofLens.totals(0,task.saved?task.winners.length:0,task.steps,task.saved);
     proofLens.found()
   }
   if(revisionMode&&task.winners.length){
     summary('waiting','Checking the proposed revisions together…');
     task.proposal=comparisonProposal(task);
     if(task.substantial)await task.scores.verify(task.proposal)
   }
   complete=true
 }catch(e){
   if(running===task)blink(e.message||'Could not compare proofs. The manuscript is unchanged.')
 }finally{
   closeComparison(task);
   if(running===task){
     running=null;clearClock();busy(false);setVerification();
     if(lastResult)renderProof();
     else if(currentProofView())showProofView(currentProofView(),true);
     if(complete&&comparisonCurrent(task)&&!queued)reviewShorter(task);
     if(queued&&ready&&!tokenQuery)performCheck()
   }
 }
}
function shorterCount(n){return n+(n===1?' deduction':' deductions')}
function improvementSummary(task){
 const winner=task.winners[0],score=proofComplexityText(task.originalUnits);
 const tried=task.engines.length+' engines tried this proof. ';
 if(!winner)return tried+'No verified proof had complexity below '+score+'. The original proof is unchanged.';
 return tried+'Proof complexity '+score+' → '+proofComplexityText(winner.score)+
   ' · Reduction '+proofComplexityText(task.originalUnits-winner.score)+'.'
}
function reviewShorter(task){
 const {total,engines,winners,saved,improve}=task,n=winners.length;
 showDialog(task.revisionMode?'Revise all proofs':improve?'Improve proof':n?'Shorter proofs':'Proof comparison',!!n);
 const report=el('p','',task.revisionMode?revisionReport(task):!total?task.reason||(task.all?
   'No eligible proof was found. Ada needs a completed proof she can verify that uses at least one deduction.':
   'Ada could not isolate this proof. Select a theorem with a separate, completed proof paragraph.'):
   improve?improvementSummary(task):
   engines.length+' engines tried '+proofQuantity(total)+'. '+
   (n?proofQuantity(n)+' shortened · '+shorterCount(task.steps)+' selected · '+shorterCount(saved)+' saved.':
   'No verified alternative used fewer deductions. The original proofs are unchanged.'));
 report.id='shorterSummary';body.append(report);
 if(n){
   const list=el('div','proofReview shorterList');
   if(task.revisionMode)list.classList.add('revisionList');
   for(const winner of winners){
     const {target,engine,count,text}=winner;
     const item=el('details'),caption=el('summary');
     const detail=improve?shorterCount(count):target.count+' → '+count;
     caption.append(el('span','',target.label),el('b','',task.revisionMode?revisionDetail(task,winner):proofEngineName(engine)+' · '+detail));
     item.append(caption);
     item.ontoggle=()=>{
       if(item.open&&item.childElementCount===1){
         const start=target.first??target.claim,end=target.last??target.claim;
         const original=task.doc.sliceString(task.meta[start].line.from,task.meta[end].line.to);
         item.append(el('h4','','Original'),el('pre','',original),el('h4','','Selected proof'),el('pre','',text))
       }
     };
     list.append(item);item.open=n===1
   }
   body.append(list,el('p','muted',task.revisionMode?
     (task.substantial?'Each comparison uses the depth after earlier revisions. ':'')+
     'Only strict improvements are included. Ada checks the revised theory before applying it. One Undo restores the originals.':
     improve?
     'Ada measured each verified proof as an expression. Applying this proof checks the edited theory again. Undo restores the original.':
     'The numbers count deductions before and after the change. A simultaneous rewrite counts once. Assumptions, restatements and closures add nothing, so a shorter proof can have more lines. One Undo restores all originals.'))
   dialog.addEventListener('close',()=>{if(body.contains(list))body.replaceChildren()},{once:true})
 }
 const controls=el('div','headingActions proofActions'),cancel=button(n?'Cancel':'Close',null,closeDialog);
 cancel.id='cancelShorter';
 controls.append(el('span','grow'),cancel);
 if(n){
   const apply=button(task.revisionMode?'Apply revisions':improve?'Use improved proof':n===1?'Use shorter proof':'Use shorter proofs',null,()=>{
     closeDialog();
     if(!comparisonCurrent(task)||!batchAvailable()){blink('The manuscript changed. Compare the proofs again.');return}
     forceRequest={shorter:task};queued=true;busy(true);
     summary('waiting',improve&&!task.revisionMode?'Checking the improved proof in the theory…':'Verifying the selected proofs together…');
     if(!worker)boot();
     if(ready&&!tokenQuery)performCheck()
   },'primary');
   apply.id='applyShorter';controls.append(apply)
 }
 body.append(controls);cancel.focus()
}
function comparisonReplay(task,layout){
 const remap=compareLocal(task.layout,layout).remap;
 const replay={};
 for(const [n,recipe] of Object.entries(task.recipes||{})){
   const moved=remap.get(n);
   if(moved)replay[moved]=recipe
 }
 return replay
}
function comparisonProposal(task){
 const changes=task.winners.flatMap(w=>w.target.edit(w.text));
 const edit=proofBatchEdit(changes,'input.shorten');
 const meta=structure(edit.newDoc).rows,plan=checkingPlan({meta}),layout=localLayout(meta,plan);
 return {edit,meta,plan,layout,replay:comparisonReplay(task,layout)}
}
// Check the exact combined edit on the regular editor worker. An individually
// valid paragraph can still change the target of a later numbered citation.
function applyShorter(task){
 if(!comparisonCurrent(task)){busy(false);return}
 const {edit,meta,plan,layout,replay}=task.proposal||comparisonProposal(task);
 running={id:++seq,revision,importSet,boolean:task.boolean,meta,layout,shorter:task,edit,seconds:0};
 busy(true);
 const packet=checkPayload(running,false,plan);
 packet.seconds=0;packet.searchLines=[];packet.replayLines={};packet.structureReplay=replay;packet.strictInsertion=true;
 worker.postMessage(packet)
}
function finishShorter(done,m){
 const {shorter:task,edit}=done;
 if(!comparisonCurrent(task))return;
 const map=i=>edit.newDoc.lineAt(edit.changes.mapPos(task.meta[i].line.from,-1)).number-1;
 const changed=new Set(),selected=new Map();
 let ok=!m.importError&&!m.expired&&m.rows?.length===edit.newDoc.lines&&!!m.localRaw;
 for(const {target,count,score,metric,strategy,depth} of task.winners){
   const i=map(target.claim),row=m.rows?.[i],g=done.meta[i]?.proofGroup;
   if(!ok||!g?.closed||!verifiedResult(row)||row.verdict?.state!=='confirmed'||row.value!==target.value||
      comparisonScore(task,row)!==score||metric>=target.metric||
      row.proofCost?.[0]!==count||!shorterBadge(m.localRaw.rows,done.layout.plan,g,task.filters)){
     ok=false;break
   }
   if(target.first!=null)for(let k=target.first;k<=target.last;k++)changed.add(k);
   selected.set(i,strategy&&{...strategy,deductions:count,depthSum:depth})
 }
 if(!ok||!task.previous.every((old,i)=>{
   if(changed.has(i))return true;
   const j=map(i),row=m.rows[j];
   if(!row||old.valid&&!verifiedResult(row))return false;
   if(!proofClaim(task.meta[i]))return true;
   if(!proofClaim(done.meta[j])||old.value!=null&&old.value!==(row.targetValue??row.value))return false;
   return !old.confirmed||proofState(done.meta[j],row)==='confirmed'
 })){
   sent=received=null;setVerification();
   const message='The combined edit did not preserve all checked results. The manuscript is unchanged.';
   summary('incomplete',message);blink(message);return
 }
 const tr=editor.state.update({changes:edit.changes,filter:false,userEvent:'input.shorten',annotations:isolateHistory.of('full')});
 commitProofBatch(tr);
 finishResult({...done,shorter:null,compared:true,revision,searchOutcomes:selected},m);
 blink(task.revisionMode?'Revised '+proofQuantity(selected.size)+' by '+revisionMetric(task).toLowerCase()+'. Undo restores the originals.':
   task.improve?'Proof complexity '+proofComplexityText(task.originalUnits)+' → '+
   proofComplexityText(task.winners[0].score)+'. Undo restores the original.':
   'Shortened '+proofQuantity(selected.size)+'. Saved '+shorterCount(task.saved)+'. Undo restores the originals.')
}
