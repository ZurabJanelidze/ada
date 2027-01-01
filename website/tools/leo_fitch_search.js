// Keep the three records of a search separate. The insertion preview gives
// the words and the nesting. The worker supplies the printed derivation and
// Python. Neither trace is executed or used to decide whether a line holds.
function fitchSearchTrace(result){
 const rows=[];
 let closing=false;
 for(const raw of (result.trace||'').split('\n')){
   const line=raw.trim().replace(/^║*/,'');
   if(line.startsWith('╔')){rows.push({type:'open'});continue}
   // The selected final statement is printed twice. The line following
   // the lower corner is the exported result, in the enclosing scope.
   if(line.startsWith('╚')){closing=true;continue}
   const premise=line.startsWith('╠');
   const text=(premise?line.slice(1):line).trim().replace(/(?: \d+(?:\.\d+)*|\.)$/,'');
   if(!text.startsWith('['))continue;
   const end=text.search(/ · (?:Apply|Reformulate|Citation|Closure|Subargument|Request|Introduce|Rewrite)\b/);
   const displayAda=end<0?text:text.slice(0,end);
   if(!displayAda.endsWith(']'))continue;
   rows.push({type:closing?'close':premise?'assume':'conclude',displayAda,
     reason:end<0?'':text.slice(end+3)});
   closing=false
 }
 return rows
}
function fitchSearchPython(result){
 const rows=[];
 for(const line of (result.pythonProof||'').split('\n')){
   if(!line.trim()||/^(?:#|import )/.test(line))continue;
   // The Python renderer ends a child and exports it to its parent in
   // two statements. In the manuscript this is a single conclusion.
   const prior=rows.at(-1);
   if(prior?.type==='close'&&/\.conclude\(p\d+\)$/.test(line)){
     prior.python+='\n'+line;continue
   }
   const type=/ = ada\.argument\(/.test(line)?'open':/^\w+\.end\(/.test(line)?'close':
     /\.assume\(/.test(line)?'assume':'conclude';
   rows.push({type,python:line})
 }
 return rows
}
// Saved confirmations sometimes contain the checked operations without
// the insertion preview. Retain their native names and avoid guessing an
// output by applying a rule a second time in JavaScript.
function fitchSearchOperations(result){
 const rows=[];
 function collect(ops){
   for(const [kind,value,args,outputs] of ops){
     if(kind==='argument'){
       rows.push({type:'open',text:'Argument.'});
       collect(value);
       rows.push({type:'close',text:'QED'+(args?' '+args:'')+'.'})
     }else if(kind==='assume')rows.push({type:'assume',ada:value,text:'Assume '+value+'.'});
     else if(kind==='restate')rows.push({type:'conclude',ada:value,text:'Conclude '+value+'.',reason:'Citation'});
     else if(kind==='apply'&&args.every(a=>typeof a==='string')){
       const suffix=outputs?.length?' as '+outputs.join(', '):'';
       rows.push({type:'conclude',text:'Conclude apply ['+value+']('+args.join(', ')+')'+suffix+'.',
         reason:'Apply '+value})
     }else rows.push({type:'conclude'})
   }
 }
 collect(result.checkedSteps||result.publicationSteps||[]);
 return rows
}
function fitchSearchedSteps(step,r){
 if(r?.status!=='ok'||r.directCitation||r.definitionUse||!['compute','prove'].includes(r.kind)||step.physical==null)return [];
 const ops=fitchSearchOperations(r),derivation=fitchSearchTrace(r);
 let commands=computedSteps(r);
 if(!commands?.length&&ops.length&&ops.every(op=>op.text)){
   commands=ops.map(op=>op.text);
   if(r.kind==='prove')commands=['Argument.',...commands,'QED.']
 }
 if(!commands?.length){
   // Some older receipts have only the worker's printed tree. Preserve
   // the recorded scopes and expressions without inventing citations.
   const rows=[];
   let depth=0;
   for(const {type,displayAda,reason} of derivation){
     if(type==='open'){depth++;continue}
     if(type==='close')depth=Math.max(0,depth-1);
     const assume=type==='assume';
     rows.push({text:(assume?'Assume ':'Conclude ')+displayAda+'.',depth,displayAda,
       reason:reason||(assume?'Assumption':type==='close'?'Subargument conclusion':'Conclusion')})
   }
   return rows
 }
 const meta=structure(editor.state.doc).rows;
 const parts=writtenProofRows(commands,r,step.physical,step,meta);
 // The manuscript suppresses redundant restatements and can collapse an
 // entire Argument ... QED pair into “We have shown ...”. Match by the
 // private checker address, never by the visible row's ordinal.
 const numbers=r.proofNumbersByStep||proofNumbers(step.n,commands);
 const index=new Map(numbers.map((n,k)=>[n,k])),stack=[],ends=new Map();
 const types=commands.map((s,i)=>{
   if(opensArgument(s)){stack.push(i);return 'open'}
   if(/^QED\b/i.test(s)){if(stack.length)ends.set(stack.pop(),i);return 'close'}
   return /^(?:Assume|Suppose|Let)\b/i.test(s)?'assume':'conclude'
 });
 function aligned(records){
   // The recipe for Prove records only the operations inside its wrapper.
   if(r.kind==='prove'&&records.length+2===types.length&&ends.get(0)===types.length-1)
     records=[{type:'open'},...records,{type:'close'}];
   return records.length===types.length&&records.every((rec,i)=>rec.type===types[i])?records:[]
 }
 const trace=aligned(derivation),python=aligned(fitchSearchPython(r)),checked=aligned(ops);
 return parts.map(part=>{
   const address=part.rows[part.at].n;
   let at=index.get(address);
   if(ends.has(at)&&!opensArgument(part.text))at=ends.get(at);
   if(at==null&&address===step.n+'.end')at=ends.get(0);
   const type=types[at],final=at===commands.length-1;
   const reason=address===step.n+'.end'?'End of proof':trace[at]?.reason||checked[at]?.reason||({open:'Subargument',assume:'Assumption',
     close:'Subargument conclusion',conclude:'Conclusion'})[type]||'End of proof';
   return {text:part.text,depth:part.depth,address,reason,
     ada:checked[at]?.ada||(final?r.value:undefined),displayAda:trace[at]?.displayAda,python:python[at]?.python}
 })
}
