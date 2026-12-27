// These preferences apply to new searches on this device. Freeze them per
// request so that parallel attempts and their final replay agree.
const uniformNext=$('#nextNonuniform');
function searchPreference(name,defaultValue){
 const button=$('#'+name+'Search'),key='ada-proof-editor-'+name+'-search';
 let value=defaultValue;
 try{value=(localStorage.getItem(key)??String(defaultValue))==='true'}catch{}
 button.onclick=()=>{
   if(button.disabled)return;
   value=!value;
   try{localStorage.setItem(key,String(value))}catch{}
   refreshSearchFilters();
   const on={uniform:'New proofs must use uniform steps.',
     saturated:'New proofs must be saturated. This includes uniformity.',
     standard:'New proofs must use only standard specialisations.'};
   const off={uniform:'Uniform search is off. Jake and Iris still require saturation.',
     saturated:'The saturation filter is off. Jake and Iris still require saturation.',
     standard:'Search may use non-standard specialisations.'};
   blink((value?on:off)[name])
 };
 return {button,get enabled(){return value}}
}
const uniformFilter=searchPreference('uniform',true);
const saturatedFilter=searchPreference('saturated',false);
const standardFilter=searchPreference('standard',false);
function searchFilters(snapshot){
 const saturatedSearch=snapshot?.saturatedSearch??saturatedFilter.enabled;
 return {
   uniformSearch:saturatedSearch||(snapshot?.uniformSearch??uniformFilter.enabled),
   saturatedSearch,
   standardSearch:supportsStandard()&&(snapshot?.standardSearch??standardFilter.enabled)
 }
}
function refreshSearchFilters(busy=$('#searchEngine').disabled){
 const options=searchFilters();
 const reflect=(item,value,locked=false)=>{
   item.button.setAttribute('aria-checked',String(value));
   item.button.disabled=busy||locked
 };
 reflect(uniformFilter,options.uniformSearch,options.saturatedSearch);
 reflect(saturatedFilter,options.saturatedSearch);
 reflect(standardFilter,options.standardSearch,!supportsStandard());
 $('#deleteNonstandardProofs').disabled=busy||!supportsStandard();
 uniformFilter.button.title=options.saturatedSearch?'Saturated proofs are always uniform. Turn off Saturated proofs only to change this setting.':
   'Require uniform steps and specialisation templates.';
 standardFilter.button.title=supportsStandard()?'Use formal inputs at most once each, in their original order. Unused inputs are allowed.':
   'Select kernel v57 or later to search for standard specialisations.';
}
refreshSearchFilters();
$('#checkUniformity').onclick=()=>requestCheck(true,true,false,true);

const saturationNext=$('#nextUnsaturated');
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
function uniformLine(row,index,meta){
 if(!row.steps&&!row.uniformity?.length&&!row.saturation?.length)return null;
 const issue={index,n:meta[index].n,steps:[]};
 for(const {result,step} of row.steps||[{result:row,step:meta[index]}]){
   const messages=[];
   for(const key of ['saturation','uniformity']){
     if(!result[key]?.length)continue;
     issue[key]??=step.from??meta[index].line?.from??0;
     messages.push(...result[key])
   }
   if(messages.length)issue.steps.push({at:step.from,n:row.steps?step.n:null,
     text:[...new Set(messages)].join('\n')})
 }
 if(!issue.steps.length)return null;
 issue.at=issue.steps[0].at;
 issue.text=issue.steps.map(s=>(s.n?'Step '+s.n+' · ':'')+s.text).join('\n');
 return issue
}
function uniformNotice(result){
 const mixed=!!result.uniformity?.length;
 const note=el('div','formulatorWarning '+(mixed?'uniformityWarning':'saturationWarning'));
 note.setAttribute('role','note');
 const detail=el('div');
 const title=mixed?(result.saturation?.length?'Unsaturated and non-uniform':'Non-uniform'):'Unsaturated';
 const messages=[...(result.saturation||[]),...(result.uniformity||[])];
 detail.append(el('strong','',title),el('div','uniformDetails',[...new Set(messages)].join('\n')));
 note.append(icon(mixed?'triangle-alert':'circle-dashed'),detail);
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
function refreshUniformity(state){
 const issues=uniformIssues(state);
 for(const [control,key,label] of [[uniformNext,'uniformity','non-uniform'],[saturationNext,'saturation','unsaturated']]){
   const count=issues[key].length;
   control.hidden=!count;
   control.querySelector('.uniformCount').textContent=count;
   control.title='Next '+label+' line · '+count+' in this document';
   control.setAttribute('aria-label',control.title)
 }
}
function uniformGutter(state,row,i){
 const prior=state.field(statuses)[i]||'';
 if(prior.uniformity||row.end<=i||!folded(state,row.line.to))return prior;
 const child=uniformIssues(state).all.find(d=>i<d.index&&d.index<=row.end);
 return child?{status:prior.status||prior,warning:prior.warning,uniformity:child}:prior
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
 if(next)revealUniformLine(next,next[key])
}
uniformNext.onclick=()=>nextStructureLine('uniformity');
saturationNext.onclick=()=>nextStructureLine('saturation');

function showUniformity(issues,details,clash){
 showDialog('Saturation and uniformity');
 if(details){
   const report=el('div','structureVerdict');
   for(const [label,count,kind] of [['Unsaturated',details.saturation,'openSlots'],['Non-uniform',details.uniformity,'mixed']]){
     const name=label==='Unsaturated'?'Saturated':'Uniform';
     const text=count?count+' '+label.toLowerCase()+' '+(count===1?'line':'lines'):
       details.incomplete?(name==='Saturated'?'Saturation':'Uniformity')+' undetermined':name;
     report.append(el('span',count?kind:details.incomplete?'unknown':'pass',text))
   }
   if(supportsStandard()){
     const standard=details.standard;
     report.append(el('span',standard==null?'unknown':standard?'pass':'mixed',
       standard==null?'Specialisation undetermined':standard?'Standard specialisation':'Non-standard specialisation'))
   }
   if(supportsFreeSlots()){
     const fs=details.freeSlots;
     report.append(el('span',fs==null?'unknown':fs?'pass':'mixed',
       fs==null?'Free slots undetermined':fs?'Free slots only':'Outside the free-slot convention'))
   }
   body.append(report);
   if(details.incomplete)body.append(el('p','structurePartial','Scan incomplete. Some statements or steps are unfinished or could not be inspected. Counts cover only the lines ADA could read.'));
   body.append(el('p','muted','This scan covers the current manuscript and its proofs. Inherited manuscripts were not rescanned. Proof verdicts are unchanged.'));
   if(details.saturation&&details.uniformity)
     body.append(el('p','muted','A line can appear in both counts.'))
 }
 if(clash)body.append(el('p','uniformDetails','Formulator clash\n'+clash));
 for(const issue of issues){
   const card=el('div',issue.uniformity!=null?'uniformCard':'saturationCard');
   for(const step of issue.steps){
     const link=button('Go to line '+issue.n+(step.n?' · Step '+step.n:''),'arrow-right',()=>{
       closeDialog();revealUniformLine(issue,step.at)
     });
     card.append(link,el('div','uniformDetails',step.text))
   }
   body.append(card)
 }
 const hint=el('details','structureHint');
 hint.append(el('summary','','What do these checks mean?'),
   el('p','','A standard specialisation uses each formal input at most once and keeps the original order. For example, selecting inputs 1 and 3 is standard. Selecting 3 and 1, or 1 twice, is not.'),
   el('p','','FS (v58 and later) requires plain templates. Free slots receive arguments in order, skipping declarations. A unary argument may occur zero, one or two times. Every other argument must occur exactly once. Named abstractions and explicit position lists are excluded. Choose No FS in the proof dropdown to find exceptions.'),
   el('p','','In v60, disregard the empty brackets of one declaration of each local formulator in its scope, wherever it is declared. The number of remaining empty bracket pairs is the order. An expression is saturated exactly when its order is zero. An argument is saturated when its complete expression and every replacement in its deductions, including all subarguments, are saturated.'),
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
 const {standard,freeSlots}=captureStructure(m)??{};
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
 showUniformity(issues.all,{incomplete,saturation,uniformity,standard,freeSlots})
}
