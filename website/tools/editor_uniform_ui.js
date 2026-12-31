// These preferences apply to new searches on this device. Freeze them per
// request so that parallel attempts and their final replay agree.
const badgeSaturated=$('#badgeSaturated'),badgeBound=$('#badgeBound'),badgeInjection=$('#badgeInjection');
const badgePreference='ada-proof-editor-badge-search';
const badgeStops=[...document.querySelectorAll('#badgeStops button')];
let requireS=false;
try{
 const saved=JSON.parse(localStorage.getItem(badgePreference));
 const code=typeof saved?.code==='string'&&/^S?(?:I[012])?$/.test(saved.code)?saved.code:'';
 requireS=code.startsWith('S');
 let rank=code.includes('I')?Number(code.at(-1)):3;
 if(saved?.version!==2){
   // Old profiles could combine several switches with the badge selector.
   requireS||=localStorage.getItem('ada-proof-editor-saturated-search')==='true';
   if(localStorage.getItem('ada-proof-editor-standard-search')==='true')rank=Math.min(rank,1)
 }
 badgeInjection.value=rank;
 if(Number.isSafeInteger(saved?.bound)&&saved.bound>=0)badgeBound.value=saved.bound
}catch{}
function badgeLimit(){
 return badgeBound.validity.valid&&Number.isSafeInteger(badgeBound.valueAsNumber)?badgeBound.valueAsNumber:null
}
function saveBadgeChoice(){
 if(badgeBound.validity.badInput||badgeBound.value!==''&&badgeLimit()===null){
   badgeBound.value=badgeBound.dataset.previous||'';
   blink('Enter a whole number from zero upwards, or leave the limit empty.')
 }
 badgeBound.dataset.previous=badgeBound.value;
 const code=(requireS?'S':'')+(badgeInjection.value==='3'?'':'I'+badgeInjection.value);
 try{localStorage.setItem(badgePreference,JSON.stringify({version:2,code,bound:badgeLimit()}))}catch{}
 refreshSearchFilters()
}
badgeBound.dataset.previous=badgeBound.value;
badgeSaturated.onclick=()=>{requireS=!requireS;saveBadgeChoice()};
badgeBound.oninput=badgeInjection.oninput=saveBadgeChoice;
for(const button of badgeStops)button.onclick=()=>{
 badgeInjection.value=button.dataset.position;saveBadgeChoice()
};
function searchFilters(snapshot){
 const saturatedSearch=snapshot?.saturatedSearch??requireS;
 // Keep explicit nulls in packets for a search with an unbounded S or I off.
 const badgeBound=snapshot&&'badgeBound' in snapshot?snapshot.badgeBound:saturatedSearch?badgeLimit():null;
 const badgeInjection=snapshot&&'badgeInjection' in snapshot?snapshot.badgeInjection:currentI();
 return {uniformSearch:saturatedSearch,saturatedSearch,badgeBound,badgeInjection}
}
function currentI(){
 return badgeInjection.value==='3'?null:badgeInjection.valueAsNumber
}
function refreshSearchFilters(busy=$('#searchEngine').disabled){
 badgeSaturated.disabled=badgeBound.disabled=badgeInjection.disabled=busy;
 badgeSaturated.setAttribute('aria-checked',String(requireS));
 $('#badgeLimitRow').hidden=!requireS;
 const rank=currentI(),n=requireS?badgeLimit():null;
 for(const button of badgeStops){
   button.disabled=busy;
   button.setAttribute('aria-pressed',String(button.dataset.position===badgeInjection.value))
 }
 const label=rank===null?'Off':'I'+rank;
 badgeInjection.setAttribute('aria-valuetext',label);
 const code=(requireS?'S'+(n??''):'')+(rank===null?'':label)+'A';
 $('#badgeSearchHelp strong').textContent=code;
 const descriptions=[
   'Pass on all arguments in order or none.',
   'Keep arguments in order without repetition. Omissions are allowed.',
   'Allow omissions and reordering without repetition.',
   'Arguments may be repeated, reordered or omitted.'
 ];
 $('#badgeExplanation').textContent=n===0?'No replacement may pass on any arguments.':descriptions[rank??3]
}
refreshSearchFilters();
$('#assignBadges').onclick=()=>requestCheck(true,true,false,true);

// Keep all diagnostics for explicit scans, navigation and badge calculation.
// Changing the display preference only redraws the existing results.
const saturationWarningToggle=$('#saturationWarnings');
const saturationWarningKey='ada-proof-editor-saturation-warnings';
const saturationWarningRedraw=StateEffect.define();
let showSaturationWarnings=true;
try{showSaturationWarnings=localStorage.getItem(saturationWarningKey)!=='false'}catch{}
saturationWarningToggle.setAttribute('aria-checked',String(showSaturationWarnings));
saturationWarningToggle.onclick=()=>{
 showSaturationWarnings=!showSaturationWarnings;
 saturationWarningToggle.setAttribute('aria-checked',String(showSaturationWarnings));
 try{localStorage.setItem(saturationWarningKey,String(showSaturationWarnings))}catch{}
 editor.dispatch({effects:saturationWarningRedraw.of(null)});
 notebook?.updateMargins(true);
 for(const note of document.querySelectorAll('#steps .structureNotice'))note.refreshWarning()
};

function structureDiagnostics(cell,raw,results){
 for(const [i,entry] of cell.steps.entries()){
   const end=(i===results.length-1?cell.implicitClose:null)??entry.finish?.at(-1)??entry.at;
   if(end<=entry.structureStart)continue;
   const stages=raw.slice(entry.structureStart,end+1);
   if(!stages.some(r=>r.saturation?.length||r.uniformity?.length||incompleteStructure(r)))continue;
   const report={...results[i].result};
   for(const key of ['saturation','uniformity']){
     const reasons=stages.flatMap(r=>r[key]||[]);
     if(reasons.length)report[key]=[...new Set(reasons)]
   }
   if(stages.some(incompleteStructure))report.structureIncomplete=true;
   results[i].result=report
 }
}
function incompleteStructure(r){
 return r.structureIncomplete||r.deferred||r.searchDeferred||r.pending||r.provisional||
   r.proofOpen||r.dependencies?.length||['preview','open','error','miss'].includes(r.status)
}
function expressionVerdict({saturated,uniform}){
 const label=el('div','structureVerdict');
 label.append(el('span',saturated?'pass':'openSlots',saturated?'Saturated':'Unsaturated'),
              el('span',uniform?'pass':'mixed',uniform?'Uniform':'Non-uniform'));
 return label
}
// A paragraph can contain several flagged steps. Keep separate jump targets
// for each property, while counting a physical line only once per property.
function uniformLine(row,index,meta,keys=['saturation','uniformity']){
 if(!row.steps&&!row.uniformity?.length&&!row.saturation?.length)return null;
 const issue={index,n:meta[index].n,steps:[]};
 for(const {result,step} of row.steps||[{result:row,step:meta[index]}]){
   const messages=[];
   for(const key of keys){
     if(!result[key]?.length)continue;
     issue[key]??=step.from??meta[index].line?.from??0;
     messages.push(...result[key])
   }
   if(messages.length)issue.steps.push({at:step.from,label:stepDisplay(meta,step),
     text:[...new Set(messages)].join('\n')})
 }
 if(!issue.steps.length)return null;
 issue.at=issue.steps[0].at;
 issue.text=issue.steps.map(s=>(s.label?s.label+' · ':'')+s.text).join('\n');
 // A mixed paragraph can have different first steps for each warning.
 if(issue.saturation!=null&&issue.uniformity!=null)
   issue.uniformOnly=uniformLine(row,index,meta,['uniformity']);
 return issue
}
function visibleStructureIssue(issue){
 return showSaturationWarnings||issue?.saturation==null?issue:issue.uniformOnly
}
function uniformNotice({saturation=[],uniformity=[]}){
 const mixed=!!uniformity.length;
 const note=el('div','structureNotice');
 note.setAttribute('role','note');
 note.refreshWarning=()=>{
   const slots=showSaturationWarnings&&saturation.length;
   note.hidden=!slots&&!mixed;
   if(note.hidden){note.className='structureNotice';note.replaceChildren();return}
   note.className='structureNotice formulatorWarning '+(mixed?'uniformityWarning':'saturationWarning');
   const detail=el('div');
   const title=mixed?(slots?'Unsaturated and non-uniform':'Non-uniform'):'Unsaturated';
   const messages=slots?[...saturation,...uniformity]:uniformity;
   detail.append(el('strong','',title),el('div','uniformDetails',[...new Set(messages)].join('\n')));
   note.replaceChildren(icon(mixed?'triangle-alert':'circle-dashed'),detail)
 };
 note.refreshWarning();
 return note
}

// One index per immutable CodeMirror status list, reused by folded headings.
const uniformIndex=new WeakMap();
function uniformIssues(state){
 const rows=state.field(statuses);
 if(!uniformIndex.has(rows)){
   const all=rows.filter(r=>r?.uniformity).map(r=>r.uniformity);
   uniformIndex.set(rows,{all,saturation:all.filter(x=>x.saturation!=null),
     uniformity:all.filter(x=>x.uniformity!=null)})
 }
 return uniformIndex.get(rows)
}
function uniformGutter(state,row,i){
 const prior=state.field(statuses)[i]||'';
 let issue=visibleStructureIssue(prior.uniformity);
 if(!issue&&row.end>i&&folded(state,row.line.to)){
   const child=uniformIssues(state).all.find(d=>i<d.index&&d.index<=row.end&&visibleStructureIssue(d));
   issue=visibleStructureIssue(child)
 }
 return issue===prior.uniformity?prior:{status:prior.status||prior,warning:prior.warning,uniformity:issue}
}
function uniformNumber(n,issue,warning,compact){
 const mixed=issue.uniformity!=null;
 const b=button(n,compact?null:mixed?'triangle-alert':'circle-dashed',e=>{
   e.preventDefault();e.stopPropagation();
   showUniformity([issue],null,warning)
 },'num formulatorAlert '+(mixed?'uniformAlert':'saturationAlert')+(compact?'':' full'));
 b.title=(mixed?'Non-uniform':'Unsaturated')+' line '+issue.n+'\n'+issue.text+
   (warning?'\nFormulator clash\n'+warning:'');
 b.setAttribute('aria-label','Line '+n+'. '+b.title);
 b.onmousedown=e=>{e.preventDefault();e.stopPropagation()};
 return b
}
function revealUniformLine(issue,at=issue.at){
 if(languageMode==='notebook'){notebookGo(issue.index);return}
 chooseView('source');
 const state=editor.state,target=state.doc.line(issue.index+1),effects=[];
 foldedRanges(state).between(target.from,target.from,(from,to)=>{
   if(from<target.from&&target.from<=to)effects.push(unfoldEffect.of({from,to}))
 });
 const pos=Number.isInteger(at)&&target.from<=at&&at<=target.to?at:target.from;
 effects.push(EditorView.scrollIntoView(pos,{y:'center'}));
 editor.dispatch({selection:{anchor:pos},effects});
 editor.focus()
}
function nextStructureLine(key){
 const state=editor.state,issues=uniformIssues(state)[key];
 const here=state.doc.lineAt(state.selection.main.head).number-1;
 const next=issues.find(d=>d.index>here)||issues[0];
 if(next)revealUniformLine(next,next[key]);
 else blink('No '+(key==='uniformity'?'non-uniform':'unsaturated')+' line found. Use Proof → Assign badges to scan the manuscript.')
}
function showUniformity(issues,details,clash){
 showDialog(details?'Proof badges':'Saturation and uniformity');
 if(details){
   const report=el('div','structureVerdict');
   for(const [label,count,kind] of [['Unsaturated',details.saturation,'openSlots'],['Non-uniform',details.uniformity,'mixed']]){
     const name=label==='Unsaturated'?'Saturated':'Uniform';
     const text=count?count+' '+label.toLowerCase()+' '+(count===1?'line':'lines'):
       details.incomplete?(name==='Saturated'?'Saturation':'Uniformity')+' undetermined':name;
     report.append(el('span',count?kind:details.incomplete?'unknown':'pass',text))
   }
   if(details.badge)report.append(editorStructureBadge(details.badge,'Theory'));
   body.append(report);
   if(details.groups?.length){
     const totals=el('div');totals.id='badgeTotals';
     const count=details.groups.reduce((sum,[,claims])=>sum+claims.length,0);
     body.append(el('strong','',proofQuantity(count)+' in this manuscript'),totals);
     for(const [code,claims] of details.groups){
       const item=el('span');
       item.append(proofGroupMark(code),el('span','proofGroupCount',String(claims.length)));
       totals.append(item)
     }
   }
   if(details.incomplete)body.append(el('p','structurePartial','Scan incomplete. Some statements or steps are unfinished or could not be inspected. Counts cover only the lines ADA could read.'));
   body.append(el('p','muted','Badges describe the local deductions. This scan leaves proof verdicts and Ada generation credit unchanged.'));
   if(details.saturation&&details.uniformity)
     body.append(el('p','muted','A line can appear in both counts.'))
 }
 if(clash)body.append(el('p','uniformDetails','Formulator clash\n'+clash));
 for(const issue of issues){
   const card=el('div',issue.uniformity!=null?'uniformCard':'saturationCard');
   for(const step of issue.steps){
     const link=button('Go to line '+issue.n+(step.label?' · '+step.label:''),'arrow-right',()=>{
       closeDialog();revealUniformLine(issue,step.at)
     });
     card.append(link,el('div','uniformDetails',step.text))
   }
   body.append(card)
 }
 const hint=el('details','structureHint');
 hint.append(el('summary','','What do these checks mean?'),
   el('p','','A standard specialisation uses each formal input at most once and keeps the original order. For example, selecting inputs 1 and 3 is standard. Selecting 3 and 1, or 1 twice, is not.'),
   el('p','','S means saturated. Its number counts the most argument occurrences passed on in a single replacement. Repeated occurrences count separately. I0 means each replacement passes on all its arguments in order or none. I1 allows omissions but requires strictly increasing positions. I2 allows reordering but excludes repetition. Only the strongest applicable I qualifier appears. A means Ada generated all local proofs. The I qualifier and A are independent of saturation.'),
   el('p','','From v60 onward, disregard the empty brackets of one declaration of each local formulator in its scope, wherever it is declared. The number of remaining empty bracket pairs is the order. An expression is saturated exactly when its order is zero. An argument is saturated when its complete expression and every replacement in its deductions, including all subarguments, are saturated.'),
   el('p','','A uniform expression fills the same places at every use of a given formulator in the same scope. For an already declared P(), M(P(),P()) is uniform but unsaturated. M(P(),P(a)) is neither. From v58 onward, the checker treats free slots in a plain template as filled by the supplied arguments. In v57, a positional template must reserve the same places consistently to be uniform.'));
 body.append(hint)
}
function finishUniformity(task,m){
 setVerification();
 if(task.revision!==revision||task.importSet!==importSet){
   blink('The document changed. Run the structure check again.');
   return
 }
 if(!m.rows||m.rows.length!==task.meta.length||m.importError||m.expired){
   summary('incomplete','Saturation and uniformity scan incomplete.');
   showDialog('Scan incomplete');
   body.append(el('p','',m.importError||'The scan could not finish. Please try again.'));
   return
 }
 const report=captureStructure(m);
 const view=currentProofView();
 const badge=qualifiedBadge(report?.saturationBadge,generatedTheory(view));
 const groups=report&&view?proofBadgeGroups(view,structureProofs(report,view)):[];
 const prior=editor.state.field(statuses);
 // Preserve confirmation states, pending proofs and unrelated warnings.
 const next=m.rows.map((r,i)=>{
   const old=prior[i]||'idle',issue=uniformLine(r,i,task.meta);
   if(!issue&&!old.uniformity)return old;
   return {status:old.status??old,warning:old.warning,uniformity:issue}
 });
 editor.dispatch({effects:validate.of(next)});
 const issues=uniformIssues(editor.state);
 const incomplete=m.rows.some((r,i)=>unfinishedLine(task.meta[i])||incompleteStructure(r)||
   r.steps?.some(s=>incompleteStructure(s.result)));
 const saturation=issues.saturation.length,uniformity=issues.uniformity.length;
 const text=incomplete?'Scan incomplete.':issues.all.length?
   saturation+' unsaturated · '+uniformity+' non-uniform':'Saturated and uniform.';
 summary(issues.all.length||incomplete?'incomplete':'good',text);
 showUniformity(issues.all,{incomplete,saturation,uniformity,badge,groups})
}
