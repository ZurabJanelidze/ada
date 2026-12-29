// Keep the kernel's complete, original command sequence. In particular, do
// not reparse an isolated subproof with different bindings or new addresses.
function leoFitchCommands(plan,group,range){
 const {steps,start,end}=group,cells=new Map();
 const block=plan.map[start].block;
 for(let i=start;i<=end;i++){
   const cell=plan.map[i];
   for(const part of cell.steps||[])if(!part.fragment)cells.set(part.step,part)
 }
 const at=step=>group.numbered?plan.map[step.physical]:cells.get(step);
 const nested=range?.from>0&&steps[range.from-1]?.argumentMarker==='open';
 const from=nested?at(steps[range.from-1]).at:block?.begin??plan.map[start].at;
 const closing=nested&&steps[range.to];
 const to=closing?at(closing).at+Number(closing.argumentMarker==='close'||!!closing.closesMarker):
   nested?plan.map[end].at+1:(block?.link??plan.map[end].implicitClose??plan.map[end].at)+1;
 const lines=[];
 for(const step of steps.slice(range?.from??0,range?.to)){
   if(step.argumentMarker||step.sectionMarker)continue;
   if(step.argumentContinuation&&lines.length){
     lines.at(-1).raw+='\n'+step.raw;
     continue
   }
   const part=at(step);
   if(part)lines.push({step,raw:step.raw,at:part.at,from:part.structureStart??part.at})
 }
 // Openings go with the first sentence inside them. Closings go with the
 // last, including an implicit final QED and the proof/claim association.
 for(const [i,line] of lines.entries()){
   let k=lines[i+1]?.from??to;
   if(!i)line.from=from;
   if(lines[i+1]){
     while(k>line.at+1&&plan.lines[k-1]==='Proof')k--;
     lines[i+1].from=k
   }
   line.to=k
 }
 return {from,to,lines}
}

// The same address comments delimit commands in a downloaded replay.
// Keep multiline blocks intact and omit the module's final export list.
function leoFitchPython(cache,locations,from,to,boundaries){
 const {plan,m}=cache,commands=new Map(),byNumber=new Map();
 if(!m.pythonTheory)throw Error(m.pythonTheoryError||'No Python commands available for this draft.');
 for(let k=from;k<to;k++){
   const comment=languagePythonComment(cache,k,locations[k]);
   if(comment)commands.set(k,comment);
   byNumber.set(String(plan.numbers[k]),k)
 }
 // Synthetic checker addresses have no manuscript index. Store them
 // under string keys, separate from the numeric command indices.
 for(const {row} of boundaries){
   const n=String(row.number);
   if(!byNumber.has(n))byNumber.set(n,n)
 }
 const code=m.pythonTheory;
 let at,start;
 function save(end){
   if(at!=null){
     const text=code.slice(start,end).trimEnd().replace(/^\n/,'');
     if(text)commands.set(at,text)
   }
 }
 for(const mark of code.matchAll(/^# @(\d+(?:\.\d+)*)$|^theories = \(/gm)){
   save(mark.index);
   at=byNumber.get(mark[1]);
   if(!mark[1])break;
   start=mark.index+mark[0].length
 }
 save(code.length);
 return commands
}

async function leoFitchLanguages(doc,group,mode,range,boundaries=[]){
 const cache=await languageTranslation(doc,group);
 if(!cache||editor.state.doc!==doc||cache!==languageCache)throw Error('The manuscript changed. Reopen the proof.');
 const {meta,plan,m}=cache,locations=manuscriptCommands(meta,plan);
 const {from,to,lines}=leoFitchCommands(plan,group,range);
 const python=mode==='python',commands=python?leoFitchPython(cache,locations,from,to,boundaries):new Map();
 if(!python)fitchCommands(el('div'),m.rows,plan.lines,plan.numbers,meta,locations,null,{from,to,commands});
 const map=new Map();
 map.before=new Map();
 map.boundaries=commands;
 const splitBefore=new Set(boundaries.map(b=>b.owner.step));
 map.requests=new Map();
 map.searched=new Map();
 map.prefix=new Map();
 map.suffix=new Map();
 for(const line of lines){
   const {step}=line,full=[],request=[],before=[];
   let first,last,goal;
   for(let k=line.from;k<line.to;k++){
     const text=commands.get(k),r=m.rows[k];
     if(!text)continue;
     // The outer proof header must still precede an inferred first scope.
     if(k<line.at&&splitBefore.has(step)){before.push(text);continue}
     // A search is emitted as its actual operations, without a Python
     // request instruction. Keep the user's goal as a comment when the
     // generated steps are filtered out. Never synthesize an operation.
     if(!r.gap&&(r.kind==='compute'||r.kind==='prove')){
       if(first==null){
         first=full.length;
         goal=python?'# '+line.raw.trim().replace(/[\r\n]+/g,'\n# '):text;
         request.push(goal)
       }
       last=full.length
     }else request.push(text);
     full.push(text)
   }
   if(before.length)map.before.set(step,before.join('\n'));
   if(full.length)map.set(step,full.join('\n'));
   if(first!=null){
     // Insert expanded rows after the request, before an adjacent QED.
     map.prefix.set(step,(python?[...full.slice(0,first),goal]:full.slice(0,last+1)).join('\n'));
     if(last+1<full.length)map.suffix.set(step,full.slice(last+1).join('\n'));
     if(python){
       map.requests.set(step,request.join('\n'));
       map.searched.set(step,full.slice(first,last+1).join('\n'))
     }
   }
 }
 return map
}
