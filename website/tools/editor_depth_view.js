// The chart, margin and classification dialog share one read-only snapshot.
// Edits invalidate the snapshot immediately, including edits made in Notebook.
let scoresVisible=false,viewScores=null,scoreTimer,scoreRequest,marginRequest,scoreGeneration=0;
const scoreRedraw=StateEffect.define(),scorePreference='ada-editor-margin-scores';
try{scoresVisible=localStorage.getItem(scorePreference)==='true'}catch{}
function scoreContext(doc){
 return {doc,owner:active,context:importSet,selected:sources,boolean:active.boolean,leo:leoArgumentInput()}
}
function sameScoreContext(reading){
 return !!reading&&reading.owner===active&&reading.context===importSet&&
   reading.selected===sources&&reading.boolean===active.boolean&&reading.leo===leoArgumentInput()
}
function currentReading(reading,doc=editor?.state.doc){
 return sameScoreContext(reading)&&reading.doc===doc
}
// Moving a paragraph must not discard the presentation of later results.
// Match by the surviving source positions, never by a reused statement number.
// These pending labels are only for display until scores arrive.
const pendingRanks=new WeakMap();
// Mapping surviving positions cannot recover a deleted heading on Undo.
// Keep its presentation with the isolated deletion, including implicit
// omissions. This has no effect on proof results or the verification plan.
const restoreRanks=StateEffect.define();
const rankHistory=invertedEffects.of(tr=>{
 if(!tr.docChanged||!tr.isUserEvent('input.notebook.delete')&&
    !tr.effects.some(e=>e.is(restoreRanks)))return [];
 const {depthClasses:choice,observationUses}=active.displays;
 if(!choice&&!observationUses)return [];
 const rows=structure(tr.startState.doc).rows,labels=displayNumbering(rows).depthLabels;
 const source=depthDisplaySource(rows);
 let measured=measuredStepUses(rows);
 if(!measured&&observationUses?.source===source){
   const addresses=new Map([...observedAddresses(rows,labels)].map(([n,stamp])=>[stamp,n]));
   measured=Object.fromEntries(observationUses.steps.filter(([,stamp])=>addresses.has(stamp))
     .map(([step,stamp])=>[step,[addresses.get(stamp)]]))
 }
 return [restoreRanks.of({owner:active.id,context:importSet,source,labels,measured,
   metric:choice?.metric,limits:choice?.limits.join()})]
});
function pendingRankData(rows){
 const data=pendingRanks.get(rows);
 if(data&&data.owner===active&&data.context===importSet&&data.choice===active.displays.depthClasses)return data
}
function retainRanks(tr){
 if(!tr.docChanged)return;
 const choice=active?.displays?.depthClasses,leo=leoArgumentInput();
 // Leo displays all observation steps. Mapping their uses would touch
 // every proof's steps during each transaction, even with scores hidden.
 if(!choice&&(leo||![...importedSource.values()].some(s=>importsWithObservations.has(s))))return;
 const doc=tr.startState.doc,prior=structure(doc).rows,oldLabels=displayNumbering(prior).depthLabels;
 const rows=changedStructure(tr).rows,labels=new Map();
 const restored=tr.effects.find(e=>e.is(restoreRanks))?.value;
 if(restored&&restored.owner===active.id&&restored.context===importSet&&
    restored.metric===choice?.metric&&restored.limits===choice?.limits.join()&&
    restored.source===depthDisplaySource(rows)){
   pendingRanks.set(rows,{owner:active,context:importSet,choice,labels:restored.labels,measured:restored.measured});
   return
 }
 if(choice&&(tr.isUserEvent('undo')||tr.isUserEvent('redo'))){
   const saved=depthLabelsFromFile(rows,choice);
   if(saved){pendingRanks.set(rows,{owner:active,context:importSet,choice,labels:saved});return}
 }
 const uses=!leo&&measuredStepUses(prior),saved=!leo&&!uses&&active.displays.observationUses;
 const recorded=saved&&saved.source===depthDisplaySource(prior)?new Map(saved.steps):null;
 const positions=[];
 tr.changes.iterGaps((a,b,size)=>{
   if(size)positions.push({from:a,to:a+size,delta:tr.newDoc.lineAt(b).number-doc.lineAt(a).number})
 });
 const moved=new Map(),steps=[];
 let j=0;
 for(const [i,old] of prior.entries()){
   const label=oldLabels?.get(old.stamp);
   if(!label&&(!uses&&!recorded||!old.depth))continue;
   const pos=old.line.from+old.line.text.search(/\S|$/);
   while(j<positions.length&&positions[j].to<=pos)j++;
   if(j===positions.length)break;
   const span=positions[j],row=rows[i+span.delta];
   if(pos<span.from||!row||row.cmd!==old.cmd)continue;
   const same=row.line.text===old.line.text;
   if(label&&depthClassifiable(row)&&depthClassifiable(old)&&
      (same||row.stamp!==old.stamp&&row.name===old.name&&citationBody(row).s===citationBody(old).s)){
     labels.set(row.stamp,label);
     if(uses||recorded)moved.set(String(old.n),String(row.n))
   }
   if(!same||!old.depth||!uses&&!recorded)continue;
   const before=old.steps||[old],after=row.steps||[row];
   if(before.length!==after.length)continue;
   for(let k=0;k<before.length;k++){
     const n=before[k].n;
     if(uses?.[n]||recorded?.has(n))steps.push([n,after[k].n])
   }
 }
 const measured=Object.create(null);
 const addresses=recorded&&new Map([...observedAddresses(prior,oldLabels)].map(([n,stamp])=>[stamp,n]));
 for(const [n,next] of steps){
   const refs=uses?.[n]||[addresses?.get(recorded?.get(n))];
   const shifted=refs.map(id=>moved.get(id)||(/^[A-Za-z_]/.test(id)?id:null)).filter(Boolean);
   if(shifted.length)measured[next]=shifted
 }
 pendingRanks.set(rows,{context:importSet,owner:active,choice,labels,measured})
}
// Without an automatic measurement, keep confirmed display choices on
// surviving headings across saves. A new or changed claim has no band yet.
function saveLeoDepthLabels(doc){
 if(!leoArgumentInput()||!active.displays.depthClasses?.classes)return;
 const rows=structure(doc).rows,pending=pendingRankData(rows);
 if(!pending||pending.saved)return;
 pending.saved=true;
 const source=depthDisplaySource(rows);
 if(source===pending.choice.source)return;
 const stamps=[];
 let classes='';
 for(const row of rows)if(depthClassifiable(row)){
   stamps.push(row.stamp);
   const band=depthNames.indexOf(pending.labels.get(row.stamp));
   classes+=band<0?'-':String(band)
 }
 const depthClasses={...pending.choice,source,classes,stamps};
 active.displays={...active.displays,depthClasses};
 pending.choice=depthClasses
}
function theoryDepthLabels(rows){
 if(!active?.displays?.depthClasses)return null;
 if(rows===viewScores?.rows&&currentReading(viewScores))return viewScores.labels;
 return pendingRankData(rows)?.labels||savedDepthLabels(rows)
}
function theoryMarginScore(doc,i){
 if(!scoresVisible)return;
 if(currentReading(viewScores,doc))return viewScores.margin.get(i);
 const row=structure(doc).rows[i];
 if(row&&(scoreItem(row)||scoreHeading(row)))
   return leoArgumentInput()&&!currentReading(marginRequest,doc)?unmeasuredTheoryScore:pendingTheoryScore
}
function depthDecimal(value){
 if(value==null)return '';
 const n=BigInt(value);
 return (n/100n)+'.'+String(n%100n).padStart(2,'0')
}
function shortScore(value){
 if(!value)return '–';
 if(value.length<=6)return value;
 const places=value.indexOf('.')-1;
 return value[0]+'.'+value[1]+'e'+places
}
function marginScore(complexity,depth,kind){
 const fullC=depthDecimal(complexity),fullD=depthDecimal(depth);
 const title=kind+' complexity '+(fullC||'unavailable')+' · Depth '+(fullD||(kind==='Proof'?'unavailable':'not applicable'));
 return {fullC,fullD,c:shortScore(fullC),d:shortScore(fullD),key:title,title}
}
function scoreElement(score,i){
 const cell=el('span','theoryScore');
 cell.title=score.title;cell.setAttribute('aria-label',score.title);
 Object.assign(cell.dataset,{line:i+1,complexity:score.fullC,depth:score.fullD});
 for(const [key,value] of [['C',score.c],['D',score.d]]){
   const item=el('span');
   item.append(el('b','',key),document.createTextNode(value));
   cell.append(item)
 }
 return cell
}
class TheoryScoreMarker extends GutterMarker{
 constructor(i,score){super();this.i=i;this.score=score}
 eq(other){return this.i===other.i&&this.score.key===other.score.key}
 toDOM(){return scoreElement(this.score,this.i)}
}
const theoryScoreGutter=gutter({
 class:'theoryScores',
 lineMarker(view,line){
   if(!scoresVisible)return null;
   const {doc}=view.state,i=doc.lineAt(line.from).number-1,score=theoryMarginScore(doc,i);
   return score?new TheoryScoreMarker(i,score):null
 },
 lineMarkerChange:update=>update.docChanged||update.transactions.some(tr=>tr.effects.some(e=>e.is(scoreRedraw)))
});
const pendingTheoryScore={fullC:'',fullD:'',c:'…',d:'…',key:'pending',title:'Measuring complexity and depth…'};
const unmeasuredTheoryScore={fullC:'',fullD:'',c:'–',d:'–',key:'unmeasured',
 title:'Choose Theory → Complexity to refresh the scores for this draft.'};
function scoreHeading(r){
 return !r.depth&&!r.paragraph&&!r.hidden&&(r.cmd==='theory'||r.theory&&['Section','Subsection'].includes(r.cluster?.kind))
}
function scoreItem(r){
 return !r.hidden&&!r.depth&&!r.paragraph&&citationLabels[r.cmd]&&!['proof','prove','compute'].includes(r.cmd)
}
function theoryItems(rows){
 return rows.flatMap((r,i)=>scoreItem(r)?[i]:[])
}
function scoreTable(reading,result){
 const {rows,items}=reading,depths=ADAArgumentComplexity.proofDepths(result);
 const margin=new Map(),claims=[];
 for(const i of items){
   const r=rows[i],value=result.values[r.n],depth=depths.get(String(r.n))?.depthUnits;
   const proof=proofClaim(r)||value?.[1]!=null;
   margin.set(i,marginScore(value?.[proof?1:0],depth,proof?'Proof':'Statement'));
   if(depthClassifiable(r)){
     const proofUnits=!value?.[3]&&Number.isSafeInteger(value?.[1])?BigInt(value[1]):null;
     claims.push({i,stamp:r.stamp,depth,depthUnits:depth,proofUnits,
       substantialityUnits:depths.get(String(r.n))?.substantialityUnits})
   }
 }
 // A section owns its declarations once, including those inside a
 // subsection. A missing proof leaves the corresponding sum unknown.
 for(const [i,r] of rows.entries()){
   if(!scoreHeading(r))continue;
   if(r.cmd==='theory'){
     margin.set(i,marginScore(result.values[r.n]?.[1],null,'Theory'));
     continue
   }
   let total=0;
   for(let j=i+1;j<=r.end&&j<rows.length;j++){
     if(!scoreItem(rows[j]))continue;
     const item=result.values[rows[j].n];
     if(item?.[0]==null||item[3]){total=null;break}
     total+=item[0]+(item[1]??0)
   }
   margin.set(i,marginScore(total,null,r.cluster.kind))
 }
 // A missing replay can leave individual proof steps unmeasured. Keep
 // recorded implicit uses for the same manuscript as display data only.
 const stored=active.displays.observationUses;
 let stepUses=result.stepUses;
 if(result.theoryUnits==null&&stored?.source===depthDisplaySource(rows)){
   const addresses=new Map([...observedAddresses(rows,savedDepthLabels(rows))].map(([n,stamp])=>[stamp,n]));
   stepUses={...stepUses};
   for(const [step,stamp] of stored.steps)if(addresses.has(stamp))stepUses[step]??=[addresses.get(stamp)]
 }
 return {...reading,result,margin,claims,stepUses}
}
// Compare the actual commands in order. Comments can move every following
// address, including the addresses of implicit premises and replay recipes.
function scorePlan(plan,replayLines,addresses){
 const numbers=[],lines=[],replays=[];
 for(const [k,line] of plan.lines.entries()){
   // The reader also scans for reserved witness spellings before parsing.
   if(/^\s*(?:$|#|\/\/)/.test(line)&&!/calling the witness /i.test(line))continue;
   const n=String(plan.numbers[k]);
   numbers.push(n);lines.push(line);
   if(replayLines&&Object.hasOwn(replayLines,n))replays.push([numbers.length,replayLines[n]])
 }
 return {numbers,lines,addresses:addresses.map(String),replays:JSON.stringify(replays)}
}
function scoreRemap(before,after){
 if(before.lines.length!==after.lines.length||before.replays!==after.replays||
    before.addresses.length!==after.addresses.length)return;
 const move=new Map(before.numbers.map((n,i)=>[n,after.numbers[i]]));
 if(move.size!==before.numbers.length||new Set(after.numbers).size!==move.size||
    before.addresses.some((n,i)=>move.get(n)!==after.addresses[i]))return;
 let unresolved=false;
 for(const [i,line] of before.lines.entries()){
   const mapped=localReferences(line,n=>{
     if(!move.has(n))unresolved=true;
     return '@'+move.get(n)
   });
   if(unresolved||mapped!==after.lines[i])return
 }
 return move
}
function movedScores(result,move){
 if(!move||[...move].every(([a,b])=>a===b))return result;
 const address=n=>move.get(n)??n;
 const remap=(data,refs)=>Object.fromEntries(Object.entries(data).map(([n,v])=>
   [address(n),refs?v.map(address):v]));
 return {...result,values:remap(result.values,false),uses:remap(result.uses,true),
   stepUses:result.stepUses&&remap(result.stepUses,true)}
}
function clearScoreRequest(){
 const prior=scoreRequest;
 scoreRequest=null;
 clearTimeout(prior?.timer);
 prior?.reader?.close()
}
function scoreRequestFor(doc,rows,plan,items,progress){
 const replayLines=structureScanOptions(plan).structureReplay,evidence=JSON.stringify(replayLines||{});
 const cached=measuredManuscripts.get(doc);
 if(currentReading(cached,doc)&&cached.evidence===evidence)return {promise:Promise.resolve(cached),release(){}};
 const reading={...scoreContext(doc),rows,items,evidence};
 const addresses=items.map(i=>rows[i].n);
 for(const r of rows)if(r.cmd==='theory'&&!r.depth)addresses.push(r.n);
 const input=scorePlan(plan,replayLines,addresses);
 if(scoreRequest&&!sameScoreContext(scoreRequest))clearScoreRequest();
 const move=scoreRequest&&scoreRemap(scoreRequest.input,input);
 if(!move){
   // Only reuse an idle reader. A pending worker has one response handler.
   if(scoreRequest&&!scoreRequest.done)clearScoreRequest();
   clearTimeout(scoreRequest?.timer);
   const reader=scoreRequest?.reader||complexitySession(sources,(_,done)=>{
     if(scoreRequest?.reader===reader)for(const notify of scoreRequest.listeners)notify(done)
   });
   const job=scoreRequest={...scoreContext(doc),
     input,reader,listeners:new Set()};
   const draft={id:'editor:draft',lines:plan.lines,numbers:plan.numbers,imports:complexityImports(),
     replayLines,boolean:active.boolean,stepUses:true,incremental:true};
   job.promise=reader.scores(draft,addresses).then(result=>{
     job.done=true;
     // Release the Python heap after inactivity. Keep the small score table.
     job.timer=setTimeout(()=>{reader.close();job.reader=null},45000);
     return result
   },error=>{
     if(scoreRequest===job)clearScoreRequest();
     throw error
   })
 }
 const job=scoreRequest,listener=progress||(()=>{});
 job.listeners.add(listener);
 const promise=job.promise.then(result=>{
   if(!currentReading(reading)||scoreRequest!==job)throw Error('The manuscript changed.');
   const existing=measuredManuscripts.get(doc);
   if(currentReading(existing,doc)&&existing.evidence===evidence)return existing;
   const data=scoreTable(reading,movedScores(result,move));
   measuredManuscripts.set(doc,data);
   return data
 });
 return {promise,release(){
   job.listeners.delete(listener);
   if(!job.listeners.size&&!job.done&&scoreRequest===job)clearScoreRequest()
 }}
}
function requestCurrentScores(){
 const doc=editor.state.doc,rows=structure(doc).rows;
 return scoreRequestFor(doc,rows,checkingPlan({meta:rows}),theoryItems(rows))
}
const {depthBand}=ADAArgumentComplexity;
function measuredStepUses(rows){
 return rows===viewScores?.rows&&currentReading(viewScores)?viewScores.stepUses:pendingRankData(rows)?.measured
}
function measuredObservations(reading,assigned){
 if(!reading.stepUses)return;
 const addresses=observedAddresses(reading.rows,assigned?.labels);
 if(!addresses.size)return;
 const steps=[];
 for(const [step,uses] of Object.entries(reading.stepUses)){
   const address=uses.find(n=>addresses.has(n));
   if(address)steps.push([step,addresses.get(address)])
 }
 if(steps.length)return {source:assigned?.settings.source||depthDisplaySource(reading.rows),steps}
}
function assignedDepthClasses(reading,cuts,metric='depthUnits'){
 const labels=new Map();
 // A missing measurement is not a request to clear a saved label. Use
 // only a classification bound to the exact same source on disk.
 const saved=reading.claims.some(c=>c[metric]==null)&&savedDepthLabels(reading.rows);
 let classes='';
 for(const claim of reading.claims){
   const {stamp}=claim;
   let band=depthBand(claim[metric],cuts);
   if(band<0&&saved)band=depthNames.indexOf(saved.get(stamp));
   classes+=band<0?'-':String(band);
   if(band>=0)labels.set(stamp,depthNames[band])
 }
 return {labels,settings:{metric,limits:cuts.map(String),classes,stamps:reading.claims.map(c=>c.stamp),source:depthDisplaySource(reading.rows)}}
}
function repaintTheoryScores(labels=false){
 if(!editor)return;
 document.body.classList.toggle('showTheoryScores',scoresVisible);
 editor.dispatch({effects:scoreRedraw.of(null)});
 if(labels)refreshVisuals();
 editor.requestMeasure();
 if(languageMode==='notebook'){
   if(labels)notebook?.refresh();
   notebook?.updateMargins(true)
 }
 if(languageMode==='ada'&&languageCache?.doc===editor.state.doc){
   const pane=$('#languageView'),top=pane.scrollTop;
   paintLanguage(languageCache);pane.scrollTop=top
 }
}
function showMeasuredScores(reading,choice=active.displays.depthClasses){
 if(!currentReading(reading))return;
 const assigned=choice&&assignedDepthClasses(reading,choice.limits.map(BigInt),choice.metric);
 // A half-written sentence can make later scores temporarily unavailable.
 // Keep the last label on surviving claims until their scores are readable.
 // Only measured classifications are eligible for persistence.
 const pending=pendingRankData(reading.rows);
 const labels=assigned&&pending?new Map([...pending.labels,...assigned.labels]):assigned?.labels;
 viewScores={...reading,labels:labels??null};
 // Refresh only the saved presentation for an edited manuscript. Loading
 // a file or showing its scores must never affect its proof certificates.
 const observationUses=measuredObservations(reading,assigned);
 const changed=assigned&&(choice.source!==assigned.settings.source||choice.classes!==assigned.settings.classes||!choice.stamps);
 if(labels?.size!==assigned?.labels.size){repaintTheoryScores(true);return}
 if(changed||JSON.stringify(observationUses)!==JSON.stringify(active.displays.observationUses)){
   const next={...active.displays,depthClasses:assigned?.settings,observationUses};
   // A cache hit can beat the draft save timer. Include the new signature
   // in that save, without writing the document twice while typing.
   if(pendingSave)active.displays=displayData(next)||active.displays;
   else if(active.source===reading.doc.toString())saveDisplays(next)
 }
 repaintTheoryScores(!!choice||displayNumbering(reading.rows).hasObservations)
}
function scheduleTheoryScores(delay=0,requested=false){
 // A persisted margin preference and classification are presentation
 // data. Neither authorizes a replay of Leo's draft on open or edit.
 const passive=leoArgumentInput()&&!requested;
 if(passive&&currentReading(marginRequest))return;
 clearTimeout(scoreTimer);
 marginRequest=null;
 const generation=++scoreGeneration;
 if(scoreRequest&&(!sameScoreContext(scoreRequest)||passive&&!scoreRequest.done&&!currentReading(scoreRequest)))
   clearScoreRequest();
 if(viewScores&&!currentReading(viewScores))viewScores=null;
 if(!editor||passive||(!scoresVisible&&!active.displays.depthClasses&&
   ![...importedSource.values()].some(rows=>importsWithObservations.has(rows))))return;
 marginRequest=scoreContext(editor.state.doc);
 scoreTimer=setTimeout(async()=>{
   if(generation!==scoreGeneration||!currentReading(marginRequest))return;
   let request;
   try{
     request=requestCurrentScores();
     const reading=await request.promise;
     if(generation!==scoreGeneration||!currentReading(reading))return;
     if(currentReading(viewScores)&&viewScores.result===reading.result)return;
     showMeasuredScores(reading)
   }catch{
     if(generation===scoreGeneration&&!currentReading(viewScores)){
       viewScores={...scoreContext(editor.state.doc),margin:new Map()};
       repaintTheoryScores();
       blink('Complexity and depth are unavailable for this draft.')
     }
   }finally{
     if(generation===scoreGeneration)marginRequest=null;
     request?.release()
   }
 },delay)
}
function theoryDepthControls(){
 const show=button('Complexity and depth',null,()=>{
   if(!scoresVisible)commitInput();
   scoresVisible=!scoresVisible;
   show.setAttribute('aria-checked',String(scoresVisible));
   try{localStorage.setItem(scorePreference,String(scoresVisible))}catch{}
   scheduleTheoryScores(0,scoresVisible);
   repaintTheoryScores()
 });
 show.id='showTheoryScores';show.type='button';
 show.title='Show C for complexity and D for depth in the margin. Axioms show statement complexity.';
 show.setAttribute('role','switch');show.setAttribute('aria-checked',String(scoresVisible));
 show.append(el('span','switch'));
 document.body.classList.toggle('showTheoryScores',scoresVisible);
 const choose=button('Classify theorems…',null,openDepthClassification);
 choose.id='classifyTheorems';choose.type='button';
 choose.title='Classify results by proof complexity, depth or substantiality';
 choose.insertAdjacentHTML('afterbegin',complexityIcon('chart',18));
 return [show,choose,observationStepControl()]
}
