// Only the UI reads these fields. The kernel and the publication verifier
// never accept an editor verdict as a proof or an assumption.
const declarationProfiles=new WeakMap();
function inheritedDeclarations(){
 if(declarationProfiles.has(importPayload))return declarationProfiles.get(importPayload);
 // Changes to pins or definitions can alter even a proof with no citations.
 // Ordinary imported results and their proofs do not introduce vocabulary.
 const declarations=importPayload.map(item=>{
   if(item.python||item.branch)return item;
   const rows=importedSource.get(item.alias+'.')||[];
   return [item.alias,rows.flatMap(r=>r.hidden||r.depth||r.paragraph||!r.cmd||isComment(r.line.text)||
     theoremWords.has(r.cmd)||isNote(r.cmd)?[]:[r.clean])]
 });
 const key=proofFingerprint([!!active.boolean,declarations]);
 declarationProfiles.set(importPayload,key);
 return key
}
// Formal offsets ignore blank lines, prose comments and the choice of
// paragraph wrapping. The addressed command itself and its scope still
// matter, including detached proofs and references to other statements.
function displayKeys(layout){
 const {meta,plan,owner}=layout,positions=new Map();
 owner.forEach((_,k)=>positions.set(String(plan.numbers[k]),positions.size));
 return layout.units.map(u=>{
   const r=meta[u.claim],g=r.proofGroup;
   return (localStatement(u)?'L':'D')+proofFingerprint([u.kind,r.stamp,g?.closed,!!g?.steps.some(s=>s.waiting&&!s.comment),
     u.at.map(k=>[positions.get(String(plan.numbers[k])),k===u.head&&theoryHeading(r,plan.lines[k])?'Theory':
       localReferences(plan.lines[k].replace(/^(Proof !checking @[\d.]+)\uFE02$/,'$1'),n=>positions.has(n)?'@#'+positions.get(n):'@'+n)])])
 })
}
function packDisplayStatus(view,record){
 const keys=displayKeys(view.layout),declarations=view.declarations;
 const local=view.states.map((s,i)=>s==='confirmed'&&view.independent?.has(i)?'1':'0').join('');
 // Record the address of each shortened command in the old plan. Neither
 // the editable proof body nor its operations are copied into this index.
 const {plan,units}=view.layout,commands=[];
 for(const u of units)for(const [j,k] of u.at.entries())
   if(/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[k]))commands.push([u.index,j,String(plan.numbers[k])]);
 const status={keys,declarations,local,commands,seal:proofFingerprint([record.seal,keys,declarations,local,commands])};
 // Persist the distinction between a suspended confirmation and an
 // unverified pending citation. Older records have no such confirmations.
 if(view.suspended?.size){
   status.suspended=[...view.suspended].filter(i=>view.states[i]==='dependent');
   status.suspensionSeal=proofFingerprint([status.seal,status.suspended])
 }
 const updated={...record,status};
 return headerJSON(updated).length<=2000000?updated:record
}
function reviewInheritedUses(view,prior){
 const changed=new Set();
 for(const [i,s] of view.states.entries())
   if(s&&(prior!==view.declarations||!view.independent.has(i)))changed.add(i);
 invalidateProofs(view,changed);
 for(const i of view.independent)if(view.states[i]!=='confirmed')view.independent.delete(i);
 if(view.replayLines)for(const u of view.layout.units)if(!view.independent.has(u.index))
   for(const k of u.at)delete view.replayLines[view.layout.plan.numbers[k]]
}
function restoreDisplayStatus(view,record,fresh,paper){
 const {states,layout,children}=view,{keys,codes,edges,status}=record;
 const sameContext=record.context===view.context;
 const portable=Array.isArray(status?.keys)&&status.keys.length===keys.length&&
   typeof status.local==='string'&&status.local.length===keys.length&&/^[01]*$/.test(status.local)&&
   Array.isArray(status.commands)&&
   status.seal===proofFingerprint([record.seal,status.keys,status.declarations,status.local,status.commands]);
 const sameSize=states.length===keys.length;
 if(!portable&&(!sameContext||!sameSize)){
   view.states=states.map(s=>s?'review':'');
   return
 }
 const normalized=portable?displayKeys(layout):null,changed=new Set();
 // Only an unchanged prefix can be aligned after an insertion or deletion
 // outside the editor. A detached later justification may point backwards.
 const stale=new Set();
 let aligned=true;
 for(let i=0;i<Math.max(states.length,keys.length);i++){
   if(i<states.length&&states[i])states[i]=proofStates[codes[i]]||states[i];
   const matches=paper?paper.same.has(i)||paper.edited.has(i):
     fresh[i]===keys[i]||portable&&normalized[i]===status.keys[i];
   if(i>=states.length||i>=keys.length||!aligned||!matches){
     stale.add(i);
     if(!sameSize||!localStatement(layout.units[i])||portable&&status.keys[i]?.[0]!=='L')aligned=false;
   }else if(portable&&states[i]==='confirmed'&&status.local[i]==='1')view.independent.add(i)
 }
 const graph=keys.map(()=>new Set());
 for(const [i,...destinations] of edges)for(const j of destinations){
   graph[i].add(j);
   if(i<states.length&&j<states.length)children[i].add(j)
 }
 for(const i of reach(graph,stale))if(i<states.length&&i<keys.length)changed.add(i);
 if(portable&&sameContext&&sameSize&&Array.isArray(status.suspended)&&
    status.suspensionSeal===proofFingerprint([status.seal,status.suspended])){
   view.suspended=new Set(status.suspended.filter(i=>Number.isInteger(i)&&states[i]==='dependent'))
 }
 invalidateProofs(view,changed);
 if(paper)suspendProofDependents(view,paper.edited);
 if(!sameContext)reviewInheritedUses(view,status.declarations);
 // A physical manuscript line can expand to several formal commands.
 // Their old offsets cannot safely be mapped from an outline.
 if(paper)return;
 if(!portable||!record.replayLines||record.checkContext!==proofCheckContext(record.seal)||
    sameContext&&sameSize&&fresh.every((key,i)=>key===keys[i]))return;
 const steps={};
 for(const item of status.commands){
   if(!Array.isArray(item))continue;
   const [i,j,n]=item;
   if(!Number.isInteger(i)||!Number.isInteger(j)||view.states[i]!=='confirmed'||typeof n!=='string')continue;
   const k=layout.units[i]?.at[j],recipe=record.replayLines[n];
   if(k!=null&&Array.isArray(recipe)&&recipe.length&&/^(?:Prove|Compute|Similarly)\b/i.test(layout.plan.lines[k]))
     steps[layout.plan.numbers[k]]=recipe
 }
 if(Object.keys(steps).length)view.replayLines=steps
}
function projectDisplayStatus(base,view,{matches,proofs,affected}){
 // A proof may also have changed its closing boundary on the main thread.
 if(affected)for(const i of proofs)if(!affected.has(i)){affected=null;break}
 suspendProofDependents(view,proofs,affected);
 const steps={},prefixes=new Map();
 for(const [i,old] of matches){
   if(view.states[i]!=='confirmed')continue;
   if(base.independent?.has(old))view.independent.add(i);
   if(view.layout.paper&&base.receiptKeys?.[old])
     (view.receiptKeys??=[])[i]=base.receiptKeys[old];
   if(!base.replayLines)continue;
   const before=base.layout,now=view.layout;
   const priorGroup=before.meta[before.units[old].claim].proofGroup;
   const group=now.meta[now.units[i].claim].proofGroup;
   if(now.paper&&group?.paper&&priorGroup){
     // The hidden command numbers belong to a proof, not a printed
     // line. Keep their suffix when the complete proof moves.
     prefixes.set(priorGroup.number,group.number);
     continue
   }
   for(const [j,k] of now.units[i].at.entries()){
     const prior=before.units[old].at[j],saved=base.replayLines[before.plan.numbers[prior]];
     if(saved?.length)steps[now.plan.numbers[k]]=saved
   }
 }
 if(prefixes.size)for(const [n,recipe] of Object.entries(base.replayLines)){
   const root=n.split('.',1)[0];
   if(prefixes.has(root))steps[prefixes.get(root)+n.slice(root.length)]=recipe
 }
 if(Object.keys(steps).length)view.replayLines=steps
}
function recordDisplayStatus(base,view){
 const {layout,raw}=base,{plan}=layout,prior=currentProofView(),steps={};
 for(const u of layout.units){
   const i=u.index;
   if(view.states[i]!=='confirmed')continue;
   const rows=u.at.map(k=>raw.rows[k]),deferred=raw.rows[u.head].deferred;
   if(deferred?prior?.independent?.has(i):
      rows.some(r=>Array.isArray(r.inheritedUses))&&!rows.some(r=>r.inheritedUses?.length)&&
      !u.at.some(k=>/\$|@[A-Za-z_]\w*\./.test(plan.lines[k])))view.independent.add(i);
   if(!supportsStandard())continue;
   for(const k of u.at){
     if(!/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[k]))continue;
     const n=plan.numbers[k],row=raw.rows[k];
     const recipe=deferred?prior?.replayLines?.[n]:row.publicationSteps||row.checkedSteps;
     if(recipe?.length)steps[n]=recipe;
     else if(!deferred&&verifiedResult(row)&&/^Prove !choose /i.test(plan.lines[k]))steps[n]=[['choice']]
   }
 }
 if(Object.keys(steps).length)view.replayLines=steps
}

// A publication report can supply local proof dependencies without stating
// which proofs used imports. Keep the editor observation only for exactly
// the same confirmed proof, including any abbreviated operations.
function preservePublicationStatus(view,report){
 const prior=currentProofView();
 if(prior?.context!==view.context||!prior.independent?.size)return;
 const before=proofKeys(prior.layout),after=proofKeys(view.layout),{plan,units}=view.layout;
 for(const i of prior.independent){
   if(view.states[i]!=='confirmed'||prior.states[i]!=='confirmed'||before[i]!==after[i])continue;
   if(units[i].at.every(k=>{
     const n=plan.numbers[k];
     return JSON.stringify(prior.replayLines?.[n])===JSON.stringify(report.replayLines?.[n])
   }))view.independent.add(i)
 }
}
