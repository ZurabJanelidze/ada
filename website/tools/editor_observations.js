// Only the three editor views use these ranges. The checker, replay,
// exports and the saved manuscript retain every original deduction.
let showObservationSteps=false;
const omissionCache=new WeakMap();
function observationOmissions(rows){
 const nums=displayNumbering(rows),prior=omissionCache.get(rows);
 const measured=rows===viewScores?.rows&&currentReading(viewScores)?viewScores.result?.stepUses:rankPrefix(rows)?.measured;
 if(prior?.nums===nums&&prior.measured===measured&&prior.show===showObservationSteps)return prior.ranges;
 const ranges=new Map(),hidden=ranges.hidden=new Set();
 omissionCache.set(rows,{nums,measured,show:showObservationSteps,ranges});
 if(showObservationSteps||!nums.hasObservations)return ranges;
 // The measuring reader tracks uses even when the author did not
 // name the premise. Keep qualified addresses distinct from local ones.
 const observations=new Set();
 if(measured){
   for(const r of rows)if(nums.kind(r)==='Observation')observations.add(String(r.n));
   for(const [prefix,source] of importedSource){
     const labels=inheritedDepthLabels.get(source);
     if(labels)for(const r of source)if(!r.depth&&!r.hidden&&labels.get(r.stamp)==='Observation')
       observations.add(prefix+r.n)
   }
 }
 let scope,group;
 // Most sentences already have a resolved citation list from the proof
 // plan. Only build the paragraph's temporary scope when necessary.
 function context(){return group?(scope??=stepContext(rows,group)):rows}
 function usesObservation(r,k){
   if(r.waiting||r.comment||r.malformed||r.cmd==='qed'||!resultCommand.test(r.cmd))return false;
   if(measured?.[r.n]?.some(address=>observations.has(address)))return true;
   // A search hint or a target alone does not establish actual use.
   const hits=resolvedSites.get(r)||referenceSites(context(),k);
   if(hits.hint||isSearch(r.cmd))return false;
   if(hits.some(hit=>hit.error))return false;
   if(hits.some(({target})=>target&&nums.kind(target)==='Observation'))return true;
   // An explicit margin address can bypass the named citation parser.
   // Bracketed literals and unresolved references must stay visible.
   const text=r.clean;
   if(!text?.includes('@'))return false;
   let level=0;
   for(const [token] of text.matchAll(/[\[\]]|(?<![\p{L}\p{N}_@\\])@(?:[A-Za-z_]\w*\.)?\d+(?:\.\d+)*(?![\p{L}\p{N}_]|\.[\p{L}\p{N}_])/gu)){
     if(token==='[')level++;
     else if(token===']')level=Math.max(0,level-1);
     else if(!level&&citationOptions(context(),k,token).some(entry=>entry.ref===token&&nums.kind(entry)==='Observation'))return true
   }
   return false
 }
 for(const [i,row] of rows.entries()){
   if(row.hidden||!row.depth&&rows[row.root]?.cmd!=='argument')continue;
   const {line,paragraph,steps}=row;
   const spans=[];
   if(group!==paragraph){group=paragraph;scope=null}
   if(paragraph){
     for(const step of steps){
       if(!usesObservation(step,step.index))continue;
       hidden.add(step);
       let from=step.from-line.from,to=step.to-line.from;
       while(to<line.length&&/\s/.test(line.text[to]))to++;
       if(to===line.length)while(from>0&&/\s/.test(line.text[from-1]))from--;
       const last=spans.at(-1);
       if(last&&last.to>=from)last.to=to;
       else spans.push({from,to})
     }
     if(!spans.length)continue;
     if(spans.length===1&&spans[0].to===line.length&&!line.text.slice(0,spans[0].from).trim())spans[0].from=0
   }else if(usesObservation(row,i))spans.push({from:0,to:line.length});
   else continue;
   ranges.set(i,spans);
   if(spans.length===1&&!spans[0].from&&spans[0].to===line.length)hidden.add(row)
 }
 return ranges
}
// A state field can replace complete physical lines as well as individual
// sentences. Never join the text on opposite sides of a hidden paragraph.
function observationDecorations(state){
 const rows=structure(state.doc).rows,omissions=observationOmissions(rows);
 const marks=[];
 for(const [i,spans] of omissions){
   const {line}=rows[i];
   for(const span of spans){
     const whole=omissions.hidden.has(rows[i]);
     const from=whole&&i?line.from-1:line.from+span.from,to=line.from+span.to;
     if(from<to)marks.push(Decoration.replace({}).range(from,to))
   }
 }
 return Decoration.set(marks,true)
}
const observationSteps=StateField.define({
 create:observationDecorations,
 update(previous,tr){
   if(!tr.docChanged&&!tr.effects.some(e=>e.is(visualRefresh)||e.is(scoreRedraw)))return previous;
   retainRankPrefix(tr);
   return observationDecorations(tr.state)
 },
 provide:field=>[EditorView.decorations.from(field),EditorView.atomicRanges.of(view=>view.state.field(field)),
   // CodeMirror can otherwise delete an entire atomic range when the
   // cursor is just beside it. An intentional selection remains editable.
   EditorState.changeFilter.of(tr=>{
     if(!tr.isUserEvent('delete')||!tr.startState.selection.main.empty)return true;
     const marks=tr.startState.field(field);
     let hidden=false;
     tr.changes.iterChangedRanges((from,to)=>{
       marks.between(from,to,(a,b)=>{if(a<to&&b>from)hidden=true})
     });
     if(hidden)queueMicrotask(()=>blink('Use View → Show omitted proof steps to edit this deduction.'));
     return !hidden
   })]
});
function observationStepControl(){
 const buttonView=button('Show omitted proof steps',null,()=>{
   showObservationSteps=!showObservationSteps;
   buttonView.setAttribute('aria-checked',String(showObservationSteps));
   repaintTheoryScores(true)
 });
 buttonView.type='button';buttonView.id='showObservationSteps';
 buttonView.title='Reveal proof steps citing observations for inspection or editing';
 buttonView.setAttribute('role','switch');buttonView.setAttribute('aria-checked',String(showObservationSteps));
 buttonView.append(el('span','switch'));
 return buttonView
}
