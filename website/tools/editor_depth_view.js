// The chart, margin and classification dialog share one read-only snapshot.
// Edits invalidate the snapshot immediately, including edits made in Notebook.
let scoresVisible=false,viewScores=null,scoreTimer,scoreRequest,scoreGeneration=0;
const scoreRedraw=StateEffect.define(),scorePreference='ada-editor-margin-scores';
try{scoresVisible=localStorage.getItem(scorePreference)==='true'}catch{}
function currentReading(reading,doc=editor?.state.doc){
 return !!reading&&reading.doc===doc&&reading.owner===active&&reading.context===importSet&&
   reading.selected===sources&&reading.boolean===active.boolean
}
// Moving a paragraph must not discard the presentation of later results.
// Match by the surviving source positions, never by a reused statement number.
// These pending labels are only for display until scores arrive.
const pendingRanks=new WeakMap();
function pendingRankData(rows){
 const data=pendingRanks.get(rows);
 if(data&&data.owner===active&&data.context===importSet&&data.choice===active.displays.depthClasses)return data
}
function retainRanks(tr){
 if(!tr.docChanged)return;
 const choice=active?.displays?.depthClasses;
 if(!choice&&![...importedSource.values()].some(s=>importsWithObservations.has(s)))return;
 const doc=tr.startState.doc,prior=structure(doc).rows,oldLabels=displayNumbering(prior).depthLabels;
 const rows=changedStructure(tr).rows,labels=new Map();
 const uses=measuredStepUses(prior),saved=!uses&&active.displays.observationUses;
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
function theoryDepthLabels(rows){
 if(!active?.displays?.depthClasses)return null;
 if(rows===viewScores?.rows&&currentReading(viewScores))return viewScores.labels;
 return pendingRankData(rows)?.labels||savedDepthLabels(rows)
}
function theoryMarginScore(doc,i){
 if(!scoresVisible)return;
 if(currentReading(viewScores,doc))return viewScores.margin.get(i);
 const row=structure(doc).rows[i];
 if(row&&(scoreItem(row)||scoreHeading(row)))return pendingTheoryScore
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
 return {...reading,result,margin,claims}
}
function scoreRequestFor(doc,rows,plan,items,progress){
 const replayLines=structureScanOptions(plan).structureReplay,evidence=JSON.stringify(replayLines||{});
 const match=r=>currentReading(r,doc)&&r.evidence===evidence;
 const cached=measuredManuscripts.get(doc);
 if(match(cached))return {promise:Promise.resolve(cached),release(){}};
 if(!match(scoreRequest)){
   scoreRequest?.reader.close();
   const listeners=new Set(),reader=complexitySession(sources,(_,done)=>{
     for(const notify of listeners)notify(done)
   });
   const request=scoreRequest={doc,rows,items,evidence,context:importSet,selected:sources,
     owner:active,boolean:active.boolean,reader,listeners};
   const draft={id:'editor:draft',lines:plan.lines,numbers:plan.numbers,imports:complexityImports(),
     replayLines,boolean:active.boolean,stepUses:true};
   const addresses=items.map(i=>rows[i].n);
   for(const r of rows)if(r.cmd==='theory'&&!r.depth)addresses.push(r.n);
   request.promise=reader.scores(draft,addresses).then(result=>{
     if(!currentReading(request))throw Error('The manuscript changed.');
     const {owner,context,selected,boolean}=request;
     const data=scoreTable({doc,rows,items,evidence,owner,context,selected,boolean},result);
     measuredManuscripts.set(doc,data);
     return data
   }).finally(()=>{
     reader.close();
     if(scoreRequest===request)scoreRequest=null
   })
 }
 const request=scoreRequest,listener=progress||(()=>{});
 request.listeners.add(listener);
 return {promise:request.promise,release(){
   request.listeners.delete(listener);
   if(!request.listeners.size&&scoreRequest===request){scoreRequest=null;request.reader.close()}
 }}
}
function requestCurrentScores(){
 const doc=editor.state.doc,rows=structure(doc).rows;
 return scoreRequestFor(doc,rows,checkingPlan({meta:rows}),theoryItems(rows))
}
const {depthBand}=ADAArgumentComplexity;
function measuredStepUses(rows){
 return rows===viewScores?.rows&&currentReading(viewScores)?viewScores.result?.stepUses:pendingRankData(rows)?.measured
}
function measuredObservations(reading,assigned){
 if(!reading.result.stepUses)return;
 const addresses=observedAddresses(reading.rows,assigned?.labels);
 if(!addresses.size)return;
 const steps=[];
 for(const [step,uses] of Object.entries(reading.result.stepUses)){
   const address=uses.find(n=>addresses.has(n));
   if(address)steps.push([step,addresses.get(address)])
 }
 if(steps.length)return {source:assigned?.settings.source||depthDisplaySource(reading.rows),steps}
}
function assignedDepthClasses(reading,cuts,metric='depthUnits'){
 const labels=new Map();
 let classes='';
 for(const claim of reading.claims){
   const {stamp}=claim;
   const band=depthBand(claim[metric],cuts);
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
 if((changed||JSON.stringify(observationUses)!==JSON.stringify(active.displays.observationUses))&&
    active.source===reading.doc.toString())
   saveDisplays({...active.displays,depthClasses:assigned?.settings,observationUses});
 repaintTheoryScores(!!choice||displayNumbering(reading.rows).hasObservations)
}
function scheduleTheoryScores(delay=0){
 clearTimeout(scoreTimer);
 const generation=++scoreGeneration;
 if(scoreRequest&&!currentReading(scoreRequest))scoreRequest.reader.close();
 if(viewScores&&!currentReading(viewScores))viewScores=null;
 if(!editor||(!scoresVisible&&!active.displays.depthClasses&&
   ![...importedSource.values()].some(rows=>importsWithObservations.has(rows))))return;
 scoreTimer=setTimeout(async()=>{
   if(generation!==scoreGeneration)return;
   let request;
   try{
     request=requestCurrentScores();
     const reading=await request.promise;
     if(generation!==scoreGeneration||!currentReading(reading))return;
     if(currentReading(viewScores)&&viewScores.result===reading.result)return;
     showMeasuredScores(reading)
   }catch{
     if(generation===scoreGeneration&&!currentReading(viewScores)){
       viewScores={doc:editor.state.doc,context:importSet,owner:active,selected:sources,
         boolean:active.boolean,margin:new Map()};
       repaintTheoryScores();
       blink('Complexity and depth are unavailable for this draft.')
     }
   }finally{request?.release()}
 },delay)
}
function theoryDepthControls(){
 const show=button('Complexity and depth',null,()=>{
   scoresVisible=!scoresVisible;
   show.setAttribute('aria-checked',String(scoresVisible));
   try{localStorage.setItem(scorePreference,String(scoresVisible))}catch{}
   repaintTheoryScores();
   scheduleTheoryScores()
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
