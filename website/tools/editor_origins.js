// Who wrote a proof and whether it checks are separate questions. Only
// generation of a complete proof may add an origin. In particular, neither
// verification nor a search for one line in a handwritten proof does so.
function markGenerated(view,i){
 if(!view.states[i])return;
 (view.generated??=new Set()).add(i);
 view.formerOrigins?.delete(i);
 view.formerCertificates?.delete(i);
}
function applyPublishedOrigins(view,adaProofs){
 if(!Array.isArray(adaProofs)||!adaProofs.length)return view;
 const stamps=new Set(adaProofs),{meta,units}=view.layout;
 for(const u of units)if(stamps.has(meta[u.claim].stamp))markGenerated(view,u.index);
 return view
}
// Keep the last generated proof for each claim when the author tries
// another proof. Only reverting to those same deductions restores credit.
function matchOrigin(view,i,identity,certificate){
 if(!identity||!view.states[i])return;
 if(proofIdentities(view.layout)[i]===identity){
   markGenerated(view,i);
   if(certificate&&!view.strategies?.has(i))putStrategy(view,i,certificate)
 }else{
   (view.formerOrigins??=new Map()).set(i,identity);
   // Keep the displaced certificate in this editing session for Undo.
   // An edited manuscript must never publish a discarded proof's record.
   if(certificate)(view.formerCertificates??=new Map()).set(i,certificate)
 }
}
function priorCertificate(view,i){
 return view.generated?.has(i)?view.strategies?.get(i):view.formerCertificates?.get(i)
}
function priorOrigin(view,i){
 return view.generated?.has(i)?proofIdentities(view.layout)[i]:view.formerOrigins?.get(i)
}
function projectOrigins(base,view,{matches,statements,proofs}){
 if(!base.generated?.size&&!base.formerOrigins?.size)return;
 for(const [i,old] of matches){
   // compareLocal can also follow a renumbered citation to a moved claim.
   if(base.generated?.has(old)&&!statements.has(i)&&!proofs.has(i)&&proofIdentities(view.layout)[i])
     markGenerated(view,i);
   else matchOrigin(view,i,priorOrigin(base,old),priorCertificate(base,old))
 }
}
function retainOrigins(view){
 const prior=currentProofView();
 if(!prior?.generated?.size&&!prior?.formerOrigins?.size)return;
 // The result is for this exact editor document, including any newly
 // inserted proof paragraphs. Do not copy a different unit's origin.
 for(const u of view.layout.units)if(prior.layout.units[u.index]?.claim===u.claim)
   matchOrigin(view,u.index,priorOrigin(prior,u.index),priorCertificate(prior,u.index))
}
function inheritOrigins(base,view){
 if(!base.generated?.size&&!base.formerOrigins?.size)return;
 const byClaim=new Map(view.layout.units.map(u=>[u.claim,u]));
 for(const old of base.layout.units){
   const next=byClaim.get(old.claim);
   if(!next)continue;
   if(base.generated?.has(old.index)&&writtenProofKey(base.layout,old)===writtenProofKey(view.layout,next))
     markGenerated(view,next.index);
   else matchOrigin(view,next.index,priorOrigin(base,old.index),priorCertificate(base,old.index));
   if(view.generated?.has(next.index))putStrategy(view,next.index,base.strategies?.get(old.index))
 }
}
// The checker's keys include physical addresses. Keep separate keys for
// origins so inserting headings in a text editor also preserves authorship.
// Never use these keys to recover a verdict or to skip verification.
function originKeys(layout,generated){
 const {plan,meta,units,owner}=layout,formal=new Map(),keys=[];
 owner.forEach((_,k)=>formal.set(String(plan.numbers[k]),formal.size));
 for(const u of units)if(generated[u.index]==='1'){
   const r=meta[u.claim],g=r.proofGroup;
   keys.push(proofFingerprint([u.kind,g?.closed,!!g?.steps.some(s=>s.waiting&&!s.comment),
     u.at.map(k=>localReferences(plan.lines[k],n=>formal.has(n)?'@#'+formal.get(n):'@'+n))]))
 }
 return keys
}
function packOrigins(view,record){
 const generated=view.states.map((s,i)=>!s?'-':view.generated?.has(i)?'1':'0').join('');
 const originSeal=proofFingerprint([record.seal,generated]);
 let saved={...record,generated,originSeal};
 if(view.generated?.size||view.formerOrigins?.size){
   const originProofs=[];
   for(const u of view.layout.units){
     const key=priorOrigin(view,u.index);
     if(key)originProofs.push([u.index,key,originClaim(view.layout,u)])
   }
   const portable={...saved,originProofs,originProofSeal:proofFingerprint([originSeal,originProofs])};
   if(headerJSON(portable).length<=2000000)saved=portable
 }
 if(generated.includes('1')){
   const keys=originKeys(view.layout,generated);
   const full={...saved,originKeys:keys,originKeySeal:proofFingerprint([originSeal,keys])};
   if(importList().length){
     const written=view.layout.units.filter(u=>generated[u.index]==='1').map(u=>writtenProofKey(view.layout,u));
     const portable={...full,writtenKeys:written,writtenSeal:proofFingerprint([originSeal,written])};
     if(headerJSON(portable).length<=2000000)return portable
   }
   if(headerJSON(full).length<=2000000)return full
 }
 return saved
}
function readOrigins(view,record,fresh){
 const {generated,originSeal,originKeys:keys,originKeySeal,originProofs,originProofSeal}=record;
 const moved=record.keys.length!==view.states.length;
 // Older editors recorded successful whole-proof searches only.
 if(generated===undefined&&originSeal===undefined){
   if(moved)return;
   const prior=record.context===view.context?view:{states:Array.from(record.codes,c=>proofStates[c])};
   readStrategies(prior,record);
   for(const i of prior.strategies?.keys()||[])if(fresh[i]===record.keys[i])markGenerated(view,i);
   return
 }
 if(typeof generated!=='string'||generated.length!==record.keys.length||!/^[01-]*$/.test(generated)||
    originSeal!==proofFingerprint([record.seal,generated]))return;
 if(Array.isArray(originProofs)&&originProofs.length<=generated.length&&
    originProofSeal===proofFingerprint([originSeal,originProofs])){
   // Outside the editor there is no transaction remapping. Match moved
   // proofs by a unique claim only, never by similar-looking proof text.
   const byClaim=new Map();
   if(moved)for(const u of view.layout.units)if(view.states[u.index]){
     const key=originClaim(view.layout,u);
     byClaim.set(key,byClaim.has(key)?null:u.index)
   }
   // Recover a moved certificate by the same exact claim and deduction
   // identity used for the badge. This never restores a checker verdict.
   const history={states:Array.from(record.codes,c=>proofStates[c]),generated:new Set()};
   if(moved){
     for(let k=0;k<generated.length;k++)if(generated[k]==='1')history.generated.add(k);
     readStrategies(history,record)
   }
   const seen=new Set();
   for(const row of originProofs){
     if(!Array.isArray(row)||row.length!==3)continue;
     const [old,identity,claim]=row;
     if(!Number.isInteger(old)||!['0','1'].includes(generated[old])||typeof identity!=='string'||
        typeof claim!=='string'||identity.length>32)continue;
     // An appended theorem may repeat the same statement. Its presence
     // cannot invalidate an earlier proof whose entire unit still matches.
     const i=moved&&fresh[old]!==record.keys[old]?byClaim.get(claim):old;
     if(i==null||seen.has(i))continue;
     seen.add(i);
     matchOrigin(view,i,identity,moved&&generated[old]==='1'?history.strategies?.get(old):null)
   }
 }
 if(moved)return;
 const canonical=Array.isArray(keys)&&originKeySeal===proofFingerprint([originSeal,keys])?
   originKeys(view.layout,generated):null;
 const written=record.context!==view.context&&Array.isArray(record.writtenKeys)&&
   record.writtenSeal===proofFingerprint([originSeal,record.writtenKeys])?record.writtenKeys:null;
 let j=0;
 for(let i=0;i<generated.length;i++)if(generated[i]==='1'){
   if(written?written[j]===writtenProofKey(view.layout,view.layout.units[i]):
      fresh[i]===record.keys[i]||canonical&&canonical[j]===keys[j])markGenerated(view,i);
   j++
 }
}

// Automatic naming paragraphs are created by the editor itself. Record
// that insertion event, never infer it from matching text typed by a user.
const namingClaims=StateEffect.define(),loadedNames=new WeakMap();
function recordNamingClaims(claims){
 if(!claims?.length)return;
 const view=currentProofView();
 if(!view)return;
 const selected=new Set(claims);
 for(const u of view.layout.units)if(u.kind==='introduce'&&selected.has(u.claim))markGenerated(view,u.index);
 setProofView(view)
}

// Read-only adornments. Neither the editor document, the proof transcript,
// nor the export routines ever receive badge markup or extra source text.
function adaQedBadge(record,context,code='A'){
 const badge=el('button','structureBadge adaQedBadge');
 badge.contentEditable='false';
 badge.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation()};
 window.ADAProofBadge.attach(badge,record,context);
 badge.dataset.structure=code[0];
 badge.dataset.saturationBadge=code;
 const detail=window.ADAStructure.title(code,'Proof').split(' Learn about')[0];
 badge.title=detail+' Open the proof certificate.';
 badge.setAttribute('aria-label',code+' · '+badge.title)
 return badge
}
function proofUnitBadge(index,code=proofCode(liveStructure(),badgeView(editor.state.doc),index)){
 if(!code.endsWith('A')){
   return editorStructureBadge(code,'Proof')||el('span')
 }
 // Rechecking or restoring metadata can update the record without
 // rebuilding visible CodeMirror widgets. Resolve it only on activation.
 const badge=adaQedBadge(()=>{
   const view=proofRecord?.doc===editor.state.doc&&proofRecord.view;
   if(!view?.generated?.has(index))return null;
   return view.strategies?.get(index)??(view.layout.units[index]?.kind==='introduce'?{automatic:'naming'}:null)
 },()=>{
   const view=proofRecord?.doc===editor.state.doc&&proofRecord.view;
   if(!view?.generated?.has(index))return;
   const row=view.layout.meta[view.layout.units[index].claim];
   const label=displayNumbering(view.layout.meta).citation(row,resultLabel(row));
   return {label:label+(row.name?' · '+row.name:''),state:view.states[index]}
 },code);
 badge.dataset.proofUnit=index;
 return badge
}
class GeneratedProofMark extends WidgetType{
 constructor(index,state){
   super();this.index=index;
   this.code=proofCode(liveStructure(state),badgeView(state.doc),index)
 }
 eq(other){return other.index===this.index&&other.code===this.code}
 toDOM(){return proofUnitBadge(this.index,this.code)}
}
function generatedEndings(doc){
 const view=proofRecord?.doc===doc&&proofRecord.view;
 if(!view)return;
 if(view.proofEndings)return view.proofEndings;
 const {meta,units}=view.layout,positions=new Map();
 for(const index of units.keys()){
   if(!view.states[index])continue;
   const u=units[index],g=meta[u.claim].proofGroup;
   if(g){
     const end=g.closed&&g.steps.findLast(s=>s.cmd==='qed'&&!s.waiting);
     if(end)positions.set(end.physical,{to:end.to,index})
   }else{
     const end=u.rows.findLast(j=>meta[j].cmd==='qed'&&!meta[j].waiting);
     if(end!=null)positions.set(end,{to:meta[end].line.to,index})
   }
 }
 return view.proofEndings=positions
}
function generatedPreview(box,physical){
 const view=proofRecord?.doc===editor.state.doc&&proofRecord.view;
 if(!view?.generated?.size)return;
 const proof=box.querySelector('.writtenStep:last-child');
 if(!proof||!/^QED\b/i.test(proof.textContent))return;
 for(const i of view.generated)if(view.layout.units[i].rows.includes(physical)){
   proof.append(proofUnitBadge(i));return
 }
}
