// A revision is a single forward pass. Engines may run concurrently for
// one claim. They must finish before the next claim can use its new depth.
function reviseAllProofsControl(){
 const control=button('Revise all proofs…','list-checks',openProofRevision);
 control.id='reviseAllProofs';
 control.title='Try to reduce substantiality or proof complexity in manuscript order.';
 return control
}
function openProofRevision(){
 if(!batchAvailable())return;
 showDialog('Revise all proofs');
 const intro=el('p','','Choose what the engines should minimise. Ada will consider completed proofs in manuscript order.');
 const choices=el('fieldset','revisionModes');
 choices.append(el('legend','','Minimise'));
 function choice(id,name,description,checked){
   const label=el('label'),radio=el('input'),copy=el('span');
   radio.type='radio';radio.name='revisionMetric';radio.id=id;radio.checked=checked;
   copy.append(el('strong','',name),el('span','muted',description));
   label.append(radio,copy);choices.append(label);
   return radio
 }
 const substantial=choice('reviseSubstantiality','Substantiality',
   'Depth × proof complexity. Only citations within this theory add depth. Each revision updates the depth used for later proofs.',true);
 choice('reviseComplexity','Proof complexity','Measure the proof expression alone. Dependencies add no cost.',false);
 const note=el('p','muted','Each available engine gets the current search time per proof and uses your badge settings. Inherited proofs stay unchanged. You can review the results before applying them.');
 const controls=el('div','headingActions proofActions');
 const start=button('Start revision',null,()=>{
   const mode=substantial.checked?'substantiality':'complexity';
   closeDialog();compareProofs(true,true,undefined,mode)
 },'primary');
 start.id='startRevision';
 controls.append(el('span','grow'),button('Cancel',null,closeDialog),start);
 body.append(intro,choices,note,controls);substantial.focus()
}
function revisionMetric(task){return task.substantial?'Substantiality':'Proof complexity'}
function revisionNumber(task,value){
 return task.substantial?(value/10000n).toLocaleString('en')+'.'+String(value%10000n).padStart(4,'0'):
   proofComplexityText(value)
}
function revisionReport(task){
 const n=task.winners.length,skipped=task.claims-task.attempted;
 const result=n?n+(n===1?' revision':' revisions')+' selected.':
   'No strictly smaller verified alternative was found. The original proofs are unchanged.';
 const summary=revisionMetric(task)+' · '+proofQuantity(task.attempted)+' compared in manuscript order. '+result;
 const omissions=skipped?' Skipped '+skipped+' without an independently replaceable, verified and measured proof.':'';
 const missing=task.unmeasured?' Could not measure '+task.unmeasured+' alternative'+(task.unmeasured===1?'':'s')+'.':'';
 return summary+omissions+missing
}
function revisionDetail(task,winner){
 const {target}=winner;
 return proofEngineName(winner.engine)+' · '+revisionNumber(task,target.metric)+' → '+revisionNumber(task,winner.metric)
}
// A worker retains the original statement context at every proof boundary.
// Proofs are measured in those stable addresses. Their mutable costs and
// citation occurrences are evaluated here by the same resolver as the chart.
async function revisionScores(task){
 const imports=complexityImports(),id='editor:draft',plan=task.layout.plan;
 const reader=task.reader=complexitySession(task.sources);
 const draft={id,imports,lines:plan.lines,numbers:plan.numbers,boolean:task.boolean,
   revision:true,replayLines:task.recipes};
 const data=await reader.scores(draft);
 const {proofDepths,proofMetric,scores}=ADAArgumentComplexity;
 let depths=proofDepths(data);
 function baseline(target){
   const n=target.address;
   if(data.values[n]?.[1]!==target.score)return;
   return depths.get(n)?.substantialityUnits
 }
 async function candidate(target,written,units){
   const {plan,g}=written,from=plan.map[g.claim].at,n=target.address;
   if(String(plan.numbers[from])!==n)return;
   let raw;
   try{
     raw=await reader.read({trial:n,lines:plan.lines.slice(from),numbers:plan.numbers.slice(from)})
   }catch(error){
     if(reader.closed||running!==task||!comparisonCurrent(task))throw error;
     return
   }
   const local=scores(raw),value=local.values[n],uses=local.uses[n];
   if(value?.[1]!==units||value[3]||!uses)return;
   const metric=proofMetric(units,uses,depths)?.substantialityUnits;
   return metric==null?null:{metric,record:{value,uses}}
 }
 function select(target,winner){
   const n=target.address;
   data.values[n]=winner.record.value;
   data.uses[n]=winner.record.uses;
   depths=proofDepths(data);
   delete winner.record
 }
 async function verify(proposal){
   // Re-read the exact combined text with its new physical addresses.
   // A shifted reference must never make a different product pass review.
   const {edit,meta,plan,replay}=proposal;
   const final=await reader.scores({id,imports,lines:plan.lines,numbers:plan.numbers,
     boolean:task.boolean,replayLines:replay,endRevision:true});
   const result=proofDepths(final);
   for(const winner of task.winners){
     const at=edit.newDoc.lineAt(edit.changes.mapPos(task.meta[winner.target.claim].line.from,-1)).number-1;
     const n=String(meta[at].n);
     if(final.values[n]?.[1]!==winner.score||result.get(n)?.substantialityUnits!==winner.metric)
       throw Error('The combined revision changed the measured proof of '+winner.target.label+'. No changes were made.')
   }
 }
 return {baseline,candidate,select,verify}
}
