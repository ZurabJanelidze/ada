// Structure is advisory, independent of proof verdicts, certificates and
// undo history. Invalidation is synchronous with the CodeMirror transaction.
const structureEffect=StateEffect.define();
const structureState=StateField.define({
 create:()=>null,
 update(old,tr){
   const effect=tr.effects.find(e=>e.is(structureEffect));
   return effect?effect.value:tr.docChanged||old?.imports!==importSet?null:old
 }
});
function supportsFreeSlots(version=kernelVersion){return ['58','59','60'].includes(version)}
function supportsStandard(version=kernelVersion){return version==='57'||supportsFreeSlots(version)}
function liveStructure(state=editor?.state){
 const record=state?.field(structureState,false);
 return record?.imports===importSet?record:null
}
window.adaCurrentStructure=()=>{
 const data=liveStructure();
 return data?{...data.report,source:editor.state.doc.toString()}:null
};
function editorStructureBadge(value,scope){
 const mark=value==='FS'?window.ADAStructure?.freeSlotsBadge?.(true,scope):window.ADAStructure?.badge(value,scope);
 if(!mark)return null;
 mark.contentEditable='false';
 mark.onmousedown=e=>e.stopPropagation();
 mark.onclick=e=>e.stopPropagation();
 mark.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation()};
 return mark
}
function setStructureBadge(node,value,scope){
 const prior=node.querySelector(':scope > .structureBadge');
 if(prior&&prior.dataset.structure===value)return;
 prior?.remove();
 const mark=editorStructureBadge(value,scope);
 if(mark)node.append(mark)
}
function setFreeSlotsBadge(node,eligible,scope){
 const prior=node.querySelector(':scope > .freeSlotsBadge');
 if(!eligible)prior?.remove();
 else if(!prior){
   const badge=editorStructureBadge('FS',scope);
   if(badge)node.append(badge)
 }
}
class StructureMark extends WidgetType{
 constructor(value,scope){super();this.value=value;this.scope=scope}
 eq(other){return this.value===other.value&&this.scope===other.scope}
 toDOM(){return editorStructureBadge(this.value,this.scope)||el('span')}
}
function manuscriptStructureMarks(state,row,i,visible,ranges){
 const snapshot=liveStructure(state);
 if(!snapshot||!window.ADAStructure)return;
 const line=snapshot.report.structureLines[i];
 if(!line)return;
 const put=(pos,value,scope)=>{
   if(value&&visibleProofMark(state,visible,pos))
     ranges.push(Decoration.widget({widget:new StructureMark(value,scope),side:folded(state,pos)?-3:2}).range(pos))
 };
 // Single sentences already have the line seal in the margin. On a
 // multi-sentence line show the individual readings beside the sentences.
 if(line.steps?.filter(Boolean).length>1)
   row.steps.forEach((step,k)=>put(step.to,line.steps[k],'Step'));
 if(snapshot.theorems.has(i))put(row.line.to,snapshot.theorems.get(i),'Theorem');
 if(snapshot.proofs.freeSlots.has(i))put(row.line.to,'FS','Proof')
}
function refreshStructureMarks(state){
 const snapshot=liveStructure(state);
 refreshProofCounts(snapshot);
 const holder=$('#manuscriptStructure');
 setStructureBadge(holder,snapshot?.report.structure,'Theory');
 const prior=holder.querySelector('.standardBadge');
 if(snapshot?.report.standard!==true)prior?.remove();
 else if(!prior){
   const badge=window.ADAStructure?.standardBadge?.(true);
   if(badge)holder.append(badge)
 }
 setFreeSlotsBadge(holder,snapshot?.report.freeSlots===true,'Theory');
 for(const page of editor.dom.querySelectorAll('.fitchPage'))page.refreshStructure?.();
 for(const bar of document.querySelectorAll('#steps .stepbar[data-structure-line]')){
   const line=snapshot?.report.structureLines[+bar.dataset.structureLine];
   const k=bar.dataset.structureStep;
   setStructureBadge(bar,k==null?line?.value:line?.steps?.[+k],k==null?'Line':'Step')
 }
}
// Index local proofs by their claim, including folded and explicitly linked
// arguments. The theorem seal also covers the statement. Proof actions
// concern only the deduction, so a defect in the claim cannot erase a proof.
function structureProofs(report,view){
 const index={unsaturated:new Set(),nonstandard:new Set(),noFreeSlots:new Set(),freeSlots:new Set(),
   total:0,unknown:{unsaturated:0,nonstandard:0,noFreeSlots:0}};
 if(!view)return index;
 const {structureLines:lines}=report,{meta,units}=view.layout;
 for(const u of units){
   if(!unitHasWrittenProof(view,u))continue;
   const {claim}=u,g=meta[claim].proofGroup;
   const rows=u.rows.filter(j=>j!==claim&&lines[j]);
   // A one-line citation and its conclusion share one command. A bare
   // statement with no proof has no separate deduction to inspect.
   if(!u.body.length){
     const body=citationBody(meta[claim]);
     if(inlineProofStart(meta,claim,body)<0&&!proofPrefixLength(body.s))continue;
     rows.push(claim)
   }
   index.total++;
   const body=rows.map(j=>lines[j]);
   const open=g?.closed===false||rows.some(j=>meta[j].cmd==='proof'&&meta[meta[j].end]?.cmd!=='qed');
   if(open||!body.length||body.some(r=>!r||r.value==='?'||r.steps?.includes('?'))){
     index.unknown.unsaturated++;index.unknown.nonstandard++;index.unknown.noFreeSlots++;continue
   }
   if(body.some(r=>r.value==='U'||r.value==='N'))index.unsaturated.add(claim);
   if(report.standard!==true){
     if(body.some(r=>r.standard===false))index.nonstandard.add(claim);
     else if(body.some(r=>r.standard!==true))index.unknown.nonstandard++
   }
   if(report.freeSlots===true||body.every(r=>r.freeSlots===true))index.freeSlots.add(claim);
   else if(body.some(r=>r.freeSlots===false))index.noFreeSlots.add(claim);
   else index.unknown.noFreeSlots++
 }
 return index
}
function showStructureReport(report,layout,notify=true){
 const lines=report.structureLines,theorems=new Map();
 for(const u of layout.units){
   if(!u.body.length||!proofClaim(layout.meta[u.claim]))continue;
   const values=u.rows.map(j=>lines[j]?.value);
   if(layout.meta[u.claim].proofGroup?.closed===false)values.push('?');
   theorems.set(u.claim,structureJoin(values))
 }
 clearTimeout(structureTimer);
 const view=currentProofView(),proofs=structureProofs(report,view);
 const replay=JSON.stringify(view?.replayLines??{});
 editor.dispatch({effects:structureEffect.of({report,imports:importSet,theorems,replay,proofs})});
 if(notify)window.dispatchEvent(new Event('ada-structure-ready'))
}
// The workspace passes only metadata bound to the exact saved source.
// Reject stale shapes after legacy normalisation or changes in parsing.
window.adaRestoreStructure=record=>{
 const lines=record?.structureLines;
 if(!editor||!Array.isArray(lines)||lines.length!==editor.state.doc.lines)return false;
 if(record.source!=null&&record.source!==editor.state.doc.toString())return false;
 const meta=structure(editor.state.doc).rows;
 const layout=localLayout(meta,checkingPlan({meta})),shape=structureLayout(meta,layout.plan);
 const known=v=>['S','U','N','?'].includes(v);
 const values=[];
 for(const [i,entry] of shape.lines.entries()){
   const line=lines[i];
   if(!entry){if(line!=null)return false;continue}
   if(!known(line?.value))return false;
   for(const key of ['standard','freeSlots']){
     if(line[key]!==undefined&&typeof line[key]!=='boolean'||record[key]===true&&line[key]===false)return false
   }
   if(entry.steps){
     if(!Array.isArray(line.steps)||entry.steps.length!==line.steps.length||
        entry.steps.some((step,k)=>step?!known(line.steps[k]):line.steps[k]!=null)||
        structureJoin(line.steps)!==line.value)return false
   }else if(line.steps?.length)return false;
   values.push(line.value)
 }
 if(!shape.content||shape.incomplete)values.push('?');
 const summary=structureJoin(values);
 if(!known(record.structure)||record.structure!==summary&&record.structure!=='?')return false;
 const report={structure:record.structure,structureLines:supportsFreeSlots()?lines:
   lines.map(line=>{
     if(!line)return null;
     const {standard,freeSlots,...grade}=line;
     if(kernelVersion==='57'&&typeof standard==='boolean')grade.standard=standard;
     return grade
   })};
 if(shape.content&&!shape.incomplete&&record.structure!=='?'&&!lines.some(r=>r?.value==='?'||r?.steps?.includes('?'))){
   if(supportsStandard()&&typeof record.standard==='boolean')report.standard=record.standard;
   if(supportsFreeSlots()&&typeof record.freeSlots==='boolean')report.freeSlots=record.freeSlots
 }
 showStructureReport(report,layout,false);
 return true
};

// Use a complete ordinary check when one is already available. A reduced
// check may contain placeholders, which must never certify a proof.
function captureStructure(m){
 const {localLayout:layout,localRaw:raw}=m;
 if(!layout||!raw?.rows||m.importError||m.pendingEdits||m.blocked?.size||
    raw.rows.length!==layout.plan.lines.length||
    raw.rows.some(r=>!r||r.deferred||r.restored||r.searchDeferred))return;
 const doc=editor.state.doc,owner=active,imports=importSet,kernel=kernelVersion;
 const meta=structure(doc).rows;
 if(layout.meta.length!==meta.length||layout.meta.some((r,i)=>r.line.text!==meta[i].line.text))return;
 const report=structureReport(structureLayout(layout.meta,layout.plan),raw.rows);
 // localSave can run during a transaction. Dispatch after its commit.
 queueMicrotask(()=>{
   if(owner===active&&doc===editor.state.doc&&imports===importSet&&kernel===kernelVersion)
     showStructureReport(report,layout)
 });
 return report
}

// A published proof may abbreviate a deduction. Send its actual steps,
// never the saved verdict. Both scans replay them under the current
// assumptions with search disabled and without a provisional draft pass.
function structureScanOptions(plan){
 if(!supportsStandard())return {};
 const stored=currentProofView()?.replayLines;
 if(stored&&Object.keys(stored).length)return {structureReplay:stored,strictInsertion:true};
 // An open manuscript can also have strictly checked steps from this
 // session. Reuse only those from the exact same checking plan.
 const base=currentBase(),prior=base?.layout.plan;
 if(!prior||prior.lines.length!==plan.lines.length||
    !plan.lines.every((s,k)=>s===prior.lines[k]&&plan.numbers[k]===prior.numbers[k]))return {};
 const steps={};
 for(const [k,line] of plan.lines.entries()){
   if(!/^(?:Prove|Compute|Similarly)\b/i.test(line))continue;
   const row=base.raw.rows[k];
   if(!verifiedResult(row))continue;
   if(row.checkedSteps?.length)steps[plan.numbers[k]]=row.checkedSteps;
   else if(/^Prove !choose /i.test(line))steps[plan.numbers[k]]=[['choice']]
 }
 return Object.keys(steps).length?{structureReplay:steps,strictInsertion:true}:{}
}

// With automatic proof checking off, or only a partial check, use a
// separate read-only worker. It cannot insert steps, publish facts or
// change the search worker's cache. Reuse its prefix across nearby edits.
let structureTimer,structureWorker;
function stopStructureWorker(){
 const session=structureWorker;
 if(session){clearTimeout(session.timer);session.engine.terminate();structureWorker=null}
}
function scheduleStructure(delay=650){
 clearTimeout(structureTimer);
 structureTimer=setTimeout(scanStructure,delay)
}
function scanStructure(){
 if(!editor||liveStructure()||!editor.state.doc.length)return;
 if(running||queued||structureWorker?.busy){scheduleStructure();return}
 const doc=editor.state.doc,owner=active,imports=importSet;
 const meta=structure(doc).rows,plan=checkingPlan({meta}),shape=structureLayout(meta,plan);
 const layout=localLayout(meta,plan);
 if(!shape.lines.some(Boolean)){
   showStructureReport(structureReport(shape,[]),layout);return
 }
 const current=()=>owner===active&&doc===editor.state.doc&&imports===importSet&&!liveStructure();
 if(structureWorker?.imports!==imports)stopStructureWorker();
 const reuse=!!structureWorker;
 if(!reuse){
   let engine;
   try{engine=workerEngine()}catch{engine=pageEngine()}
   structureWorker={engine,imports}
 }
 const session=structureWorker,{engine}=session;
 clearTimeout(session.timer);session.busy=true;
 function fail(){
   if(session!==structureWorker)return;
   stopStructureWorker();
   if(current())showStructureReport(structureReport(shape,[]),layout)
 }
 function send(){
   engine.postMessage({id:'structure',boolean:active.boolean,seconds:0,searchLines:[],...structureScanOptions(plan),
     lines:plan.lines,numbers:plan.numbers,...(reuse?{previous:'structure'}:{imports:importPayload})})
 }
 engine.onerror=engine.onmessageerror=fail;
 engine.onmessage=({data:m})=>{
   if(session!==structureWorker)return;
   if(m.kind==='ready'){send();return}
   if(m.kind==='failed'||m.importError){fail();return}
   if(m.kind!=='result')return;
   session.busy=false;
   if(current())showStructureReport(structureReport(shape,m.rows||[]),layout);
   session.timer=setTimeout(()=>{if(session===structureWorker)stopStructureWorker()},30000)
 };
 if(reuse)send();else engine.postMessage({packed,sources})
}
