// Shared by Source, Notebook and the print renderers. The reveal switch
// only affects the two editable views. [ADA] and replay use the full source.
let showObservationSteps=false;
const omissionCache=new WeakMap();
// Retain the measured uses of observations for published editions.
// Addresses identify individual steps, even within one paragraph.
function observedAddresses(rows,labels){
 const addresses=new Map();
 function collect(source,ranks,prefix){
   if(!ranks)return;
   for(const r of source)if(!r.depth&&!r.hidden&&ranks.get(r.stamp)==='Observation')
     addresses.set(prefix+r.n,prefix+r.stamp)
 }
 collect(rows,labels,'');
 for(const [prefix,source] of importedSource)if(importsWithObservations.has(source))
   collect(source,inheritedDepthLabels.get(source),prefix);
 return addresses
}
function observationStatementText(text,spans){
 for(const {from,to} of spans.slice().reverse())text=text.slice(0,from)+text.slice(to);
 return text
}
function importedStatement(rows,i){
 const row=rows?.[i];
 if(!row)return '';
 if(active.displays.writer==='ada'||inheritedDepthLabels.get(rows)?.get(row.stamp)!=='Observation')return citationBody(row).s;
 const text=observationStatementText(row.line.text,inlineProofSpans(rows,i)||[]);
 return citationBody({...row,line:{text}}).s
}
function observationOmissions(rows,show=showObservationSteps){
 const nums=displayNumbering(rows),prior=omissionCache.get(rows);
 const writer=active.displays.writer;
 if(writer==='ada')show=true;
 const confirmations=!show&&nums.hasObservations&&writer==='leo'?writerConfirmations(rows):null;
 // Publication downloads have only the recorded uses in the .ada file.
 const measured=typeof measuredStepUses==='function'?measuredStepUses(rows):undefined;
 if(prior?.nums===nums&&prior.measured===measured&&prior.show===show&&prior.confirmations===confirmations)return prior.ranges;
 const ranges=new Map(),hidden=ranges.hidden=new Set(),proofs=ranges.proofs=new Set();
 omissionCache.set(rows,{nums,measured,show,confirmations,ranges});
 if(show||!nums.hasObservations)return ranges;
 // The measuring reader tracks uses even when the author did not
 // name the premise. Keep qualified addresses distinct from local ones.
 const observations=observedAddresses(rows,nums.depthLabels);
 for(const [i,r] of rows.entries())if(!r.depth&&!r.hidden&&nums.kind(r)==='Observation')proofs.add(i);
 const saved=!measured&&active.displays.observationUses;
 let recorded;
 if(saved&&saved.source===depthDisplaySource(rows)){
   const stamps=new Set(observations.values());
   recorded=new Set(saved.steps.filter(([,stamp])=>stamps.has(stamp)).map(([step])=>step))
 }
 function hideRow(i){
   const row=rows[i];
   ranges.set(i,[{from:0,to:row.line.length}]);
   hidden.add(row);
   for(const step of row.steps||[])hidden.add(step)
 }
 // Always retain the assertion, even when its justification is inline.
 if(proofs.size){
   const {removed,changes}=proofExtents(rows,proofs);
   let end=-1;
   for(const [i,row] of rows.entries()){
     if(!removed.has(i)&&i>end)continue;
     if(row.cmd==='proof')end=Math.max(end,row.end);
     hideRow(i)
   }
   // Inline changes are in document order. Keep the original full stop.
   let at=0;
   for(const {from,to} of changes){
     while(rows[at].line.to<from)at++;
     const offset=rows[at].line.from;
     if(!ranges.has(at))ranges.set(at,[]);
     ranges.get(at).push({from:from-offset,to:to-offset})
   }
 }
 let scope,group;
 // Most sentences already have a resolved citation list from the proof
 // plan. Only build the paragraph's temporary scope when necessary.
 function context(){return group?(scope??=stepContext(rows,group)):rows}
 function usesObservation(r,k){
   if(r.waiting||r.comment||r.malformed||r.cmd==='qed'||!resultCommand.test(r.cmd))return false;
   if(recorded?.has(String(r.n))||measured?.[r.n]?.some(address=>observations.has(address)))return true;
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
   if(hidden.has(row)||row.hidden||!row.depth&&rows[row.root]?.cmd!=='argument')continue;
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
 // Suppress the proof frame only when a completed proof actually lost
 // every deduction. An empty draft or an unfinished step must stay editable.
 // Leo may also drop the introductory assumptions of a confirmed proof
 // whose deductions all disappeared. Resolve detached numbered arguments
 // through the same proof-of links used for checking, never by proximity.
 let layout;
 function entirelyOmitted(steps,claim,argument){
   let omitted=false,setup=false;
   for(const s of steps){
     if(s.comment||s.cmd==='qed'||s.cmd==='proof'||!s.line.text.trim()||isComment(s.line.text))continue;
     if(hidden.has(s))omitted=true;
     else if(confirmations?.size&&s.cmd==='assume'&&!s.waiting&&!s.malformed)setup=true;
     else return false
   }
   if(!omitted||!setup)return omitted;
   if(argument!=null){
     layout??=localLayout(rows,proofPlan(rows));
     claim=layout.units[layout.owner[layout.plan.map[argument].at]]?.claim
   }
   return claim!=null&&proofClaim(rows[claim])&&writerConfirmed(rows,rows[claim])
 }
 const emptyArguments=new Set();
 for(const [i,row] of rows.entries()){
   const g=row.paragraph;
   if(g?.attached&&i===g.start&&g.closed&&!proofs.has(g.claim)&&entirelyOmitted(g.steps,g.claim)){
     proofs.add(g.claim);
     for(let j=g.start;j<=g.end;j++)hideRow(j)
   }
   if(!row.depth&&row.cmd==='proof'&&!hidden.has(row)&&rows[row.end]?.cmd==='qed'&&
      entirelyOmitted(rows.slice(i+1,row.end),null,i)){
     emptyArguments.add(i);
     for(let j=i;j<=row.end;j++)hideRow(j)
   }
 }
 if(emptyArguments.size)for(const [i,row] of rows.entries())if(row.cmd==='prooflink'){
   const target=referenceSites(rows,i)[1]?.target;
   if(target&&!target.prefix&&emptyArguments.has(target.index))hideRow(i)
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
   if(!tr.docChanged&&!tr.effects.some(e=>e.is(visualRefresh)||e.is(scoreRedraw)||
      active.displays.writer==='leo'&&e.is(proofVerdicts)))return previous;
   retainRanks(tr);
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
 buttonView.title='Reveal observation proofs and steps using observations in Notebook and Source';
 buttonView.setAttribute('role','switch');buttonView.setAttribute('aria-checked',String(showObservationSteps));
 buttonView.append(el('span','switch'));
 return buttonView
}
