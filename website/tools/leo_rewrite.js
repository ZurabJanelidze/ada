// Generate only reversible proof sentences. A proposed spelling has to pass
// through the real manuscript parser and citation resolver before it is offered.
// No marker, stored wording or certificate can override that interpretation.
const leoReadings=[
 {id:'original',title:'As written',description:'Keep the words in the manuscript.'},
 {id:'leo',title:'Leo',description:'Use “Suppose that” and “Thus”, with the reason before the result.'},
 {id:'concise',title:'Concise',description:'Use short openings and keep deductions direct.'},
 {id:'explicit',title:'Explicit',description:'State the role of each deduction in full.'}
];
function leoWriteStep(step,style){
 const raw=step.raw;
 if(style==='original'||step.comment||step.argumentMarker||step.argumentContinuation||
    step.waiting||step.malformed||step.next||step.easy||step.namedProof||step.choice||step.completes||
    step.sibling||step.fill)return raw;
 const first=step.mark&&step.mark.from===0?step.mark.to:0;
 const body=raw.slice(first).trimStart(),head=raw.slice(0,raw.length-body.length);
 const standard=style==='leo',brief=style==='concise';
 function replace(pattern,words){
   if(!pattern.test(body))return raw;
   return head+body.replace(pattern,()=>words)
 }
 if(step.close)return replace(/^(?:We have shown|This proves)(?: that)? /,
   brief?'This proves ':standard?'We have shown that ':'This proves that ');
 if(step.cmd==='assume'){
   const lead=/^(?:Suppose that|Consider that|Assume that|Consider|Case|Suppose|Assume)(?= |:|$)/;
   if(/^(?:Assume|Suppose) (?:further|moreover|furthermore)\b/.test(body))return raw;
   if(/^(?:Assume|Suppose|Consider) (?:the )?Law of Excluded Middle\.$/.test(body))
     return head+(brief?'Assume the ':standard?'Suppose the ':'Assume that the ')+'Law of Excluded Middle.';
   const word=brief?'Assume':standard?'Suppose that':'Assume that';
   return replace(lead,word)
 }
 if(step.cmd==='conclude'){
   const direct=/^(?:Conclude|Thus|We (?:therefore )?conclude(?: that)?|It follows directly that)\b/;
   const by=body.match(/^By (.+?), (?:we obtain|it follows that) (.+)$/);
   const command=by?'Conclude by '+by[1]+': '+by[2]:body;
   const cite=command.replace(direct,'Conclude').match(/^Conclude by (.+?): (.+)$/);
   if(cite)return head+(brief?'Conclude by '+cite[1]+': '+cite[2]:
     'By '+cite[1]+(standard?', we obtain ':', it follows that ')+cite[2]);
   if(/^(?:(?:Conclude|Thus|We conclude that) contradiction|This gives a contradiction)\.$/.test(body))
     return head+(standard?'This gives a contradiction.':brief?'Conclude contradiction.':'It follows directly that contradiction.');
   return replace(direct,standard?'Thus':brief?'Conclude':'We conclude that')
 }
 if(isProofStep(step.cmd)){
   return replace(/^(?:Notice(?: that)?|Then|Hence|Therefore|So|It follows that|We obtain|We have|This yields|This gives)\b,?/,
     standard?'Hence':brief?'Then':'It follows that')
 }
 return raw
}
function leoReadback(rows,group){
 if(!group?.closed||group.steps.some(s=>s.malformed||s.waiting&&!s.comment))return;
 const plan=proofPlan(rows),block=plan.blocks.find(b=>b.g===group);
 if(!block)return;
 const start=block.begin,end=1+(block.link??block.checks.at(-1)??start);
 const lines=plan.lines.slice(start,end);
 if(lines.some(line=>line.startsWith('!citation-error')))return;
 // Include paths and role labels in addition to the exact checker inputs.
 // Different prose can have the same conclusion but a different proof.
 return JSON.stringify([lines,plan.numbers.slice(start,end),group.steps.map(s=>[
   s.open,s.close,s.path,s.visibleIn,s.stamp,s.mark?.num,s.tags.map(t=>t.num)
 ])])
}
function leoCandidate(state,rows,group,style,expected){
 const changes=[];
 for(const step of group.steps){
   const insert=leoWriteStep(step,style);
   if(insert!==step.raw)changes.push({from:step.from,to:step.to,insert})
 }
 const doc=state.changes(changes).apply(state.doc);
 if(!changes.length)return {rows,doc,group,changes};
 const parsed=nbReparse(state.doc,doc,group.start,group.end)??structure(doc,false,{...structure(state.doc),rows},group.start);
 const next=parsed.rows[group.start]?.paragraph;
 if(!next||next.claim!==group.claim||next.start!==group.start||next.end!==group.end||
    !expected||leoReadback(parsed.rows,next)!==expected)return;
 return {rows:parsed.rows,doc,group:next,changes}
}
function leoReadingBlocks({rows,group,doc}){
 const blocks=[];
 for(let i=group.start;i<=group.end;i++){
   const row=rows[i],text=row.line.text;
   if(!text.trim())continue;
   const runs=[],bullet=row.argumentMarkers?.find(m=>m.kind==='bullet');
   const env=visualEnv(i,'',doc);
   let at=0;
   function literal(to){
     if(at<to)runs.push({text:text.slice(at,to)});
     at=to
   }
   for(const s of row.steps){
     const start=s.from-row.line.from;
     literal(start);
     if(s.argumentMarker||s.cmd==='qed'&&/^QED\.?$/i.test(s.raw)){
       if(s.argumentMarker==='header')runs.push({text:'Proof.',italic:true});
       else if(s.argumentMarker)runs.push({text:s.argumentMarker==='open'?'∵':'∴'});
       else runs.push({leoEnd:true});
       at=start+s.raw.length;continue
     }
     if(bullet&&s.from===bullet.from){runs.push({text:'• '});at+=bullet.level+1}
     if(s.comment||!env)continue;
     const marks=s.mark?[{...s.mark,cls:'label'}]:[];
     for(const span of visualSpans(s.raw,expressionMask(s.raw,marks),env,marks)){
       if(!span.tex||start+span.from<at)continue;
       literal(start+span.from);
       runs.push({tex:span.tex});at=start+span.to
     }
   }
   literal(text.length);
   blocks.push({kind:'proof',runs,indent:bullet?.level||0})
 }
 return blocks
}
function leoRewriteOptions(){
 if(!leoArgumentInput())return;
 const i=notebook?.edit?.key??editor.state.doc.lineAt(editor.state.selection.main.head).number-1;
 notebook?.finish(false);
 const state=editor.state,owner=active,{rows}=structure(state.doc);
 const group=rows[i]?.paragraph||rows[i]?.proofGroup;
 if(!group)return;
 const expected=leoReadback(rows,group);
 const candidates=new Map(),seen=new Set(),options=[];
 for(const style of leoReadings){
   if(style.id!=='original'&&!expected)continue;
   const candidate=leoCandidate(state,rows,group,style.id,expected);
   if(!candidate)continue;
   const text=candidate.doc.sliceString(rows[group.start].line.from,candidate.rows[group.end].line.to);
   if(seen.has(text))continue;
   seen.add(text);
   candidates.set(style.id,candidate);
   options.push({...style,blocks:leoReadingBlocks(candidate)})
 }
 if(options.length===1)options[0].description=expected?'Leo found no other wording that preserves every proof step.':
   'Finish the proof and resolve missing references to compare alternative wordings.';
 const claim=rows[group.claim];
 return {title:claim?resultLabel(citationRecord(claim,group.claim)):'Argument '+group.stamp,current:'original',options,apply(id){
   if(owner!==active||!leoArgumentInput()||editor.state.doc!==state.doc){
     blink('The proof changed. Open Rewrite with Leo again.');return
   }
   const choice=candidates.get(id);
   if(!choice||!choice.changes.length)return;
   const tr=editor.state.update({changes:choice.changes,userEvent:'input.leoRewrite',annotations:isolateHistory.of('full')});
   // Editor filters can renumber labels or move a citation. Check the
   // transaction that will actually be applied, not just the preview.
   const updated=structure(tr.newDoc).rows;
   if(!expected||leoReadback(updated,updated[group.start]?.paragraph)!==expected){
     blink('The final edit would change the formal argument. Your words are unchanged.');return
   }
   editor.dispatch(tr);
   refreshVisuals();
   notebook?.refresh();
   blink('Leo rewrote this proof. The formal argument is unchanged.')
 }}
}

// Human edits opt the affected proof out of automatic changes of wording.
// Generated proofs and untouched manuscripts retain the normal Leo display.
const leoOriginals=new WeakMap();
function leoRememberInput(update){
 if(!leoArgumentInput()||!update.transactions.some(tr=>nbInput(tr)||
   ['input.type','input.paste','input.leoRewrite','input.expressionTree','delete','undo','redo'].some(event=>tr.isUserEvent(event))))return;
 const doc=update.state.doc,{rows}=structure(doc),prior=update.startState.doc,old=structure(prior).rows;
 const rewrite=update.transactions.some(tr=>tr.isUserEvent('input.leoRewrite'));
 update.changes.iterChangedRanges((a,b,from,to)=>{
   const last=doc.lineAt(to).number;
   for(let i=doc.lineAt(from).number-1;i<last;i++){
     const row=rows[i],group=row?.paragraph;
     if(!group)continue;
     if(rewrite){
       for(const step of group.steps)if(step.stamp)(active.displays.leoWording??={})[step.stamp]=leoWordingKey(step);
       i=group.end;continue
     }
     for(const step of row.steps){
       if(!step.stamp||step.to<from||step.from>to)continue;
       const previous=old[prior.lineAt(a).number-1];
       const priorStep=previous.steps?.find(s=>s.from<=a&&s.to>=a);
       let original=leoOriginals.get(active);
       if(!original){original=new Map();leoOriginals.set(active,original)}
       if(priorStep?.stamp===step.stamp&&!original.has(step.stamp)&&!leoKeepsWords(previous.paragraph,priorStep))
         original.set(step.stamp,leoWordingKey(priorStep));
       if(original.get(step.stamp)===leoWordingKey(step)){
         if(active.displays.leoWording)delete active.displays.leoWording[step.stamp];
         continue
       }
       // Editing a formula inside a previously generated sentence should
       // leave untouched generated words in place. A newly written command,
       // including a pasted one, always gets its own wording.
       if(priorStep&&!leoKeepsWords(previous.paragraph,priorStep)&&
          priorStep.cmd===step.cmd&&priorStep.raw.split(/\s/,1)[0]===step.raw.split(/\s/,1)[0]&&
          a>priorStep.from&&b<priorStep.to)continue;
       (active.displays.leoWording??={})[step.stamp]=leoWordingKey(step)
     }
   }
 })
}
