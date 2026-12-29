// A paragraph can contain many sentences on one physical line. Replace
// only a checked request for a goal in its current or an enclosing scope.
// The compiler resolves both visible labels and saved bracket references.
function leoGoalExpansion(meta,rows,selected){
 if(!leoArgumentInput())return;
 const edits=[],blocks=[],goals=[];
 for(const [i,row] of meta.entries()){
   const group=row.paragraph;
   if(!group?.leo||selected&&!selected.has(i)||!rows[i]?.steps)continue;
   for(const {step,result} of rows[i].steps){
     if(step.cmd!=='prove'||step.waiting||step.malformed||step.next||step.argumentContinuation||
        result.kind!=='prove'||result.proofMode!=='computed'||!verifiedResult(result)||
        !result.target||editor.state.sliceDoc(step.from,step.to)!==step.raw)continue;
     const target=group.steps.find(s=>'@'+s.n===result.target);
     if(target?.cmd!=='goal'||target.index>=step.index||target.visibleIn.some((id,n)=>step.path[n]!==id))continue;
     const steps=computedSteps(result);
     if(!steps||!opensArgument(steps[0])||steps.at(-1)!=='QED.')continue;
     const parts=writtenProofRows(steps,result,i,step,meta);
     if(!parts.length||parts.some(p=>!p.text||isComment(p.text)||/\n/.test(p.text)||
        /^(?:QED|Proof|Argument|Prove|Compute)\b/i.test(p.text)))continue;
     // The ordinary preview elides its wrapper and uses indentation to
     // signal inner premises. Leo needs explicit depth markers in text.
     const words=['\\subproof'];
     let depth=0;
     for(const part of parts){
       while(depth<part.depth){words.push('\\subproof');depth++}
       const closing=part.depth<depth;
       while(depth>part.depth){words.push('\\qed');depth--}
       if(!closing||!/^We have shown \.{3}$/.test(part.text))words.push(part.text)
     }
     if(depth)continue;
     words.push('\\qed');
     if(step.mark){
       // Keep a referenceable closing sentence if the request itself
       // supplied a label. A standalone exit marker has no result label.
       if(!result.language)continue;
       const mark=step.raw.slice(step.mark.from,step.mark.to);
       words.push(mark+' This shows that '+embeddedReading(result.language)+'.')
     }
     edits.push({from:step.from,to:step.to,insert:words.join(' ')});
     goals.push({i,step,value:result.value});
     if(blocks.at(-1)?.index!==i)blocks.push({index:i,start:i,end:i,result:i})
   }
 }
 if(!edits.length)return;
 const tr=editor.state.update({changes:edits,userEvent:'input.compute'});
 const fresh=structure(tr.newDoc).rows;
 if(meta.length!==fresh.length)return;
 for(const goal of goals){
   const from=tr.changes.mapPos(goal.step.from,-1),to=tr.changes.mapPos(goal.step.to,1);
   const row=fresh[goal.i];
   leoPaperGroup(fresh,row.paragraph);
   const steps=row.steps;
   if(!steps||row.paragraph.claim!==meta[goal.i].paragraph.claim)return;
   goal.first=steps.findIndex(s=>s.from===from);
   goal.last=steps.findIndex(s=>s.to===to);
   if(steps[goal.first]?.argumentMarker!=='open'||
      !steps.slice(goal.first,goal.last+1).some(s=>s.argumentMarker==='close')||
      steps.slice(goal.first,goal.last+1).some(s=>s.malformed||s.waiting||isSearch(s.cmd)))return
 }
 return {meta:fresh,edits,blocks,goals,doc:tr.newDoc,results:meta.map((_,i)=>i),remap:new Map()}
}
function leoGoalResults(before,after,plan){
 // Paragraph-level equivalence alone can hide a different intermediate
 // assertion. Check the value exported by each inserted child as well.
 for(const {i,value,first,last} of plan.goals){
   const steps=after[i]?.steps,claim=plan.meta[i].paragraph.claim;
   if(!steps||steps[last]?.result.value!==value||
      steps.slice(first,last+1).some(({result})=>!verifiedResult(result))||
      claim>=0&&before[claim]?.verdict?.state==='confirmed'&&after[claim]?.verdict?.state!=='confirmed')return false
 }
 // Cursor movement during replay can affect a transaction filter.
 return editor.state.update({changes:plan.edits,userEvent:'input.compute'}).newDoc.eq(plan.doc)
}
