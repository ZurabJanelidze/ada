// A worker command is not a manuscript line. The same projection is used
// in the live editor and when deriving badges for an existing manuscript.
// Keep this code portable: no DOM, checker, or mutable editor dependencies.
function structureLayout(meta,plan){
 const lines=Array(meta.length).fill(null);
 let incomplete=false,content=false;
 for(let i=0;i<meta.length;i++){
   const r=meta[i],cell=plan.map[i];
   if(!cell.block){
     // A spelling for future introductions carries no ADA expression.
     if(r.reservation||r.announcement)continue;
     if(r.hidden||r.cluster||/^(?: *\t|\s*(?:#|\/\/|This\s+means\s+that\b|$))/i.test(r.line.text))continue;
     // A declaration with no uses still counts. A title alone is not a
     // manuscript on which to award a positive theory badge.
     if(!['theory','argument','inherit','proof','prooflink','qed'].includes(r.cmd))content=true;
     if(r.cmd==='proof'&&meta[r.end]?.cmd!=='qed')incomplete=true;
     lines[i]={at:r.waiting?-1:cell.at};
     continue
   }
   // A single sentence can open a scope, discharge preceding scopes,
   // and run several commands. Keep their full ranges, including the
   // implicit Proof, automatic QED and attachment to the claimed theorem.
   const {g,begin,link}=cell.block;
   if(!g.closed)incomplete=true;
   let start=begin,last=null;
   for(let j=g.start;j<=g.end;j++){
     const steps=plan.map[j].steps.map(({step,at,finish})=>{
       if(step.comment||step.sectionMarker)return null;
       content=true;
       const end=finish?.at(-1)??at;
       const span=[start,end];
       start=end+1;
       last=span;
       if(step.waiting)span[0]=-1;
       return span
     });
     if(steps.some(Boolean))lines[j]={steps}
   }
   if(last)last[1]=link??(plan.map[g.end].at+(g.automatic?1:0));
   else incomplete=true;
   i=g.end
 }
 return {lines,content,incomplete,count:plan.lines.length}
}

// Incomplete evidence never justifies either positive property. A
// counterexample to uniformity suffices even in a partially read argument.
function structureJoin(values){
 let result=null;
 for(const value of values){
   if(!value)continue;
   if(value==='N')return 'N';
   if(value==='?'||result==='?')result='?';
   else if(value==='U'||!result)result=value
 }
 return result||'?'
}

function structureReport(layout,rawRows){
 let incomplete=layout.incomplete||rawRows.length!==layout.count;
 let completeRanges=true;
 function stage(k,insideStep=false){
   const row=rawRows[k];
   if(!row)completeRanges=false;
   if(!row||row.deferred||row.restored||row.structureIncomplete||row.searchDeferred)return '?';
   // A closed inference is copied to its Proof header for the expression
   // viewer. An implicit header has no sentence of its own. Account for
   // the inference at its QED, never on the following first assumption.
   const expression=insideStep&&row.kind==='proof'?null:row.expressionStructure;
   if(row.uniformity?.length||expression?.uniform===false)return 'N';
   if(row.pending||row.provisional||row.dependencies?.length||row.proofOpen||
      !['ok','note'].includes(row.status)){
     // The statement can already be inspected while its proof is missing.
     // Never infer a property of an unfinished deduction from its goal.
     incomplete=true;
     if(!(row.kind==='theorem'&&row.expressionStructure))return '?'
   }
   return row.saturation?.length||expression?.saturated===false?'U':'S'
 }
 function step(span){
   if(!span)return null;
   const [from,to]=span;
   if(from<0||to<from){completeRanges=false;return '?'}
   const values=[];
   for(let k=from;k<=to;k++){
     const row=rawRows[k];
     if(row?.status==='idle'&&['comment','blank'].includes(row.kind))continue;
     values.push(stage(k,true))
   }
   return structureJoin(values)
 }
 const structureLines=layout.lines.map(line=>{
   if(!line)return null;
   if(!line.steps)return {value:stage(line.at)};
   const steps=line.steps.map(step);
   return {value:structureJoin(steps),steps}
 });
 const all=structureLines.map(r=>r?.value);
 if(incomplete||!layout.content)all.push('?');
 const report={structure:structureJoin(all),structureLines};
 // Specialisation is independent of S/U/N. Check the whole command stream,
 // even when a non-uniform line already decides the structural summary.
 if(incomplete||!layout.content||!completeRanges)return report;
 let inspected=false,standard=true;
 for(const row of rawRows){
   if(!row||row.deferred||row.restored||row.structureIncomplete||row.searchDeferred||
      row.pending||row.provisional||row.dependencies?.length||row.proofOpen)return report;
   if(row.status==='idle'&&['comment','blank'].includes(row.kind))continue;
   if(!['ok','note'].includes(row.status))return report;
   // Headers and links check scope and attachment. The actual proof commands
   // (including the QED) carry their own positive or negative inspections.
   if(['proof','prooflink'].includes(row.kind))continue;
   if(typeof row.standard!=='boolean')return report;
   inspected=true;
   if(!row.standard)standard=false
 }
 if(inspected)report.standard=standard;
 return report
}
