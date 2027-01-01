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
function supportsStandard(version=kernelVersion){return ['57','58','59','60','61','62','63','64','65'].includes(version)}
function liveStructure(state=editor?.state){
 const record=state?.field(structureState,false);
 return record?.imports===importSet?record:null
}
// Only an actual generated proof earns A. A manuscript of declarations
// alone has no generation record. Confirmation does not change authorship.
function generatedTheory(view){
 return !!view?.generated?.size&&view.states.every((status,i)=>!status||view.generated.has(i))
}
function qualifiedBadge(base,generated){
 return (base??'')+(generated?'A':'')
}
function badgeView(doc){
 return proofRecord?.doc===doc&&proofRecord.importSet===importSet?proofRecord.view:null
}
function theoryBadge(snapshot,view){
 return qualifiedBadge(snapshot?.report.saturationBadge,generatedTheory(view))
}
function proofCode(snapshot,view,index){
 return qualifiedBadge(snapshot?.proofs.codes.get(index),view?.generated?.has(index))
}
// The narrow line-number margin describes the expression. A theorem,
// proof or theory gets its full replacement code beside its own heading.
function gutterCode(line){
 return line?.value==='S'?line?.value:null
}
function lineCode(line,k){
 return k==null?line?.saturationBadge:line?.stepBadges?.[k]
}
// A same-session reading can be restored after an undo. Keep its trusted
// inspection separate from the copy a caller may edit or serialise.
const structureReadings=new WeakMap();
window.adaCurrentStructure=()=>{
 const data=liveStructure();
 if(!data)return null;
 const source=editor.state.doc.toString();
 const report={...structuredClone(data.report),source,adaGenerated:generatedTheory(badgeView(editor.state.doc))};
 structureReadings.set(report,{source,data,owner:active});
 return report
};
function editorStructureBadge(value,scope){
 const mark=window.ADAStructure?.badge(value,scope);
 if(!mark)return null;
 mark.contentEditable='false';
 mark.onmousedown=e=>e.stopPropagation();
 mark.onclick=e=>e.stopPropagation();
 mark.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation()};
 return mark
}
function setStructureBadge(node,value,scope){
 const prior=node.querySelector(':scope > .structureBadge');
 if(prior&&(prior.dataset.saturationBadge??prior.dataset.structure)===value)return;
 prior?.remove();
 const mark=editorStructureBadge(value,scope);
 if(mark)node.append(mark)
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
 if(snapshot.theorems.has(i)){
   const grade=snapshot.theorems.get(i),index=snapshot.proofs.claims.get(i);
   put(row.line.to,qualifiedBadge(grade,badgeView(state.doc)?.generated?.has(index)),'Theorem')
 }
}
function refreshStructureMarks(state){
 const snapshot=liveStructure(state);
 const holder=$('#manuscriptStructure');
 setStructureBadge(holder,theoryBadge(snapshot,badgeView(state.doc)),'Theory');
 for(const page of editor.dom.querySelectorAll('.fitchPage')){
   page.refreshStructure?.();
   page.refreshOrigin?.()
 }
 refreshSubsectionBadges(editor);
 for(const bar of document.querySelectorAll('#steps .stepbar[data-structure-line]')){
   const line=snapshot?.report.structureLines[+bar.dataset.structureLine];
   const k=bar.dataset.structureStep;
   setStructureBadge(bar,lineCode(line,k==null?null:+k),k==null?'Line':'Step')
 }
}
// Index local proofs by their claim, including folded and explicitly linked
// arguments. The theorem seal also covers the statement. Proof actions
// concern only the deduction, so a defect in the claim cannot erase a proof.
function structureProofs(report,view){
 const index={codes:new Map(),claims:new Map(),unsaturated:new Set(),nonstandard:new Set(),
   total:0,unknown:{unsaturated:0,nonstandard:0}};
 if(!view)return index;
 const {structureLines:lines}=report,{meta,units}=view.layout;
 for(const u of units){
   if(!unitHasWrittenProof(view,u))continue;
   const {claim}=u,g=meta[claim].proofGroup;
   index.claims.set(claim,u.index);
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
     index.unknown.unsaturated++;index.unknown.nonstandard++;continue
   }
   if(body.some(r=>r.value==='U'||r.value==='N'))index.unsaturated.add(claim);
   const grade=window.ADAStructure.combineBadges(body.map(r=>r.saturationBadge));
   index.codes.set(u.index,grade);
   // The optional deletion command still uses strict monotonicity.
   if(grade==null)index.unknown.nonstandard++;
   else if(!/I[01]$/.test(grade))index.nonstandard.add(claim)
 }
 return index
}
function showStructureReport(report,layout,notify=true,input){
 const lines=report.structureLines,theorems=new Map();
 for(const u of layout.units){
   if(!proofClaim(layout.meta[u.claim]))continue;
   const rows=u.rows.map(j=>lines[j]).filter(Boolean);
   if(layout.meta[u.claim].proofGroup?.closed!==false&&rows.length)
     theorems.set(u.claim,window.ADAStructure.combineBadges(rows.map(r=>r.saturationBadge)));
 }
 clearTimeout(structureTimer);
 const view=currentProofView(),proofs=structureProofs(report,view);
 const replay=JSON.stringify(view?.replayLines??{});
 // Keep just the latest complete inspection. A draft, a failed scan or a
 // partial check cannot supply evidence for another document revision.
 previousInspection=report.saturationBadge==null?null:{
   owner:active,selected:sources,context:importSet,boolean:active.boolean,
   input:input??inspectionInput(layout.plan,structureLayout(layout.meta,layout.plan),structureScanOptions(layout.plan)),
   report
 };
 editor.dispatch({effects:structureEffect.of({report,imports:importSet,theorems,replay,proofs})});
 if(notify)window.dispatchEvent(new Event('ada-structure-ready'))
}
// Reloaded files have no entry in this table. Recompute them from the
// manuscript and proof records, even if the old source text is identical.
window.adaRestoreStructure=record=>{
 const saved=structureReadings.get(record);
 if(!saved||saved.owner!==active||saved.data.imports!==importSet||
    saved.data.report.saturationKernel!==kernelVersion||
    saved.source!==editor.state.doc.toString())return false;
 const view=currentProofView();
 if(!view||saved.data.replay!==JSON.stringify(view.replayLines??{}))return false;
 showStructureReport(saved.data.report,view.layout,false);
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
 const report=structureReport(structureLayout(layout.meta,layout.plan),raw.rows,kernel,true);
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

// A comment can move every subsequent address. Match the commands and
// replay recipes just as for depth, then check which commands belong to
// each printed line and each sentence. Ignore only uninspected positions.
let previousInspection;
function inspectionInput(plan,shape,options){
 const commands=scorePlan(plan,options.structureReplay,[]);
 const formal=new Set(commands.numbers),offsets=[0];
 for(const n of plan.numbers)offsets.push(offsets.at(-1)+Number(formal.has(String(n))));
 const spans=shape.lines.filter(Boolean).map(line=>line.steps?
   line.steps.map(s=>s&&[offsets[s[0]],offsets[s[1]+1]]):offsets[line.at]);
 return {commands,spans:JSON.stringify(spans)}
}
function movedInspection(input,shape){
 const prior=previousInspection;
 if(!prior||shape.incomplete||!shape.content||prior.owner!==active||prior.context!==importSet||
    prior.selected!==sources||prior.boolean!==active.boolean||prior.report.saturationKernel!==kernelVersion||
    prior.input.spans!==input.spans||!scoreRemap(prior.input.commands,input.commands))return;
 const graded=prior.report.structureLines.filter(Boolean);
 let i=0;
 return {...prior.report,structureLines:shape.lines.map(line=>line?graded[i++]:null)}
}

// With automatic proof checking off, or only a partial check, use a
// separate read-only worker. It cannot insert steps, publish facts or
// change the search worker's cache. Reuse its prefix across nearby edits.
let structureTimer,structureWorker;
function stopStructureWorker(){
 const session=structureWorker;
 if(session){
   clearTimeout(session.timer);session.engine.terminate();structureWorker=null;
   if(session.reader===notebook)session.reader?.reading(false,true)
 }
}
function scheduleStructure(delay=650,requested=false){
 // Computing badges replays every proof. For Leo, reuse reports produced
 // by explicit checks or read the draft on demand in the proof selector.
 if(!requested&&argumentPaper(editor?.state.doc)){
   if(structureWorker&&(!structureWorker.requested||!structureWorker.current()))stopStructureWorker();
   return
 }
 clearTimeout(structureTimer);
 const doc=editor?.state.doc,owner=active;
 structureTimer=setTimeout(()=>{
   if(owner===active&&doc===editor?.state.doc)scanStructure(requested)
 },delay)
}
function scanStructure(requested=false){
 if(!requested&&argumentPaper(editor?.state.doc))return;
 if(!editor||liveStructure()||!editor.state.doc.length)return;
 // A native draft is already newer than the last committed document.
 // Its commit will schedule a fresh scan. Never show a late result over it.
 if(notebook?.typingBatch||running||queued||structureWorker?.busy){scheduleStructure(650,requested);return}
 // A background badge scan must not initiate proof verification of an
 // uncertified local file. Preparation reschedules it when a scope is ready.
 if(typeof inheritanceJob!=='undefined'&&inheritanceJob&&
    (inheritanceJob.ready||inheritanceJob.deferred||inheritanceJob.failure))return;
 const doc=editor.state.doc,owner=active,imports=importSet;
 const meta=structure(doc).rows,plan=checkingPlan({meta}),shape=structureLayout(meta,plan);
 const layout=localLayout(meta,plan);
 if(!shape.lines.some(Boolean)){
   showStructureReport(structureReport(shape,[],kernelVersion,true),layout);return
 }
 const options=structureScanOptions(plan),input=inspectionInput(plan,shape,options);
 const moved=movedInspection(input,shape);
 if(moved){showStructureReport(moved,layout,true,input);return}
 const current=()=>!notebook?.typingBatch&&owner===active&&doc===editor.state.doc&&imports===importSet&&!liveStructure();
 if(structureWorker?.imports!==imports)stopStructureWorker();
 const reuse=!!structureWorker;
 if(!reuse){
   let engine;
   try{engine=workerEngine()}catch{engine=pageEngine()}
   structureWorker={engine,imports}
 }
 const session=structureWorker,{engine}=session;
 clearTimeout(session.timer);session.busy=true;session.requested=requested;session.current=current;
 // Associate the signal with the open notebook only. A late reply from
 // an old draft must never clear activity on a different manuscript.
 session.reader=notebook?.lastInput===doc?notebook:null;
 session.reader?.reading(true,true);
 function fail(){
   if(session!==structureWorker)return;
   stopStructureWorker();
   if(current())showStructureReport(structureReport(shape,[],kernelVersion,true),layout)
 }
 function send(){
   if(!requested&&argumentPaper(editor?.state.doc)){stopStructureWorker();return}
   engine.postMessage({id:'structure',boolean:active.boolean,seconds:0,searchLines:[],...options,
     lines:plan.lines,numbers:plan.numbers,...(reuse?{previous:'structure'}:{imports:importPayload})})
 }
 engine.onerror=engine.onmessageerror=fail;
 engine.onmessage=({data:m})=>{
   if(session!==structureWorker)return;
   if(m.kind==='ready'){send();return}
   if(m.kind==='failed'||m.importError){fail();return}
   if(m.kind!=='result')return;
   session.busy=false;
   if(session.reader===notebook)session.reader?.reading(false,true);
   session.reader=null;
   if(current())showStructureReport(structureReport(shape,m.rows||[],kernelVersion,true),layout,true,input);
   session.timer=setTimeout(()=>{if(session===structureWorker)stopStructureWorker()},30000)
 };
 if(reuse)send();else engine.postMessage({packed,sources})
}
