// Preserve raw ADA bracket groups and component selectors. Only remap
// the physical address in a resolved citation outside a bracket group.
function mapFormalAddresses(line,callback){
 if(!line.includes('@'))return line;
 let depth=0;
 return line.replace(/[\[\]]|(?<![\p{L}\p{N}_@\\])@([a-z_]\w*\.)?(\d+(?:\.\d+)*)(?![\p{L}\p{N}_]|\.[\p{L}\p{N}_])/giu,(token,alias,n)=>{
   if(token==='[')depth++;
   else if(token===']')depth=Math.max(0,depth-1);
   return depth||!n?token:callback(token,alias,n)
 })
}

// Attribution is local to a proof. A previous paragraph may change length,
// so physical command numbers cannot identify what the author actually cited.
// This key is never used for checking, proof replay or resolving references.
const proofIdentityCache=new WeakMap();
function originClaim(layout,u){
 return proofFingerprint([u.kind,layout.plan.lines[u.head]])
}
// An unchanged named citation can resolve to a different line and number
// in a new inherited edition. Keep the author's own rows for comparison.
// This key never restores a proof verdict or prerequisite information.
function writtenProofKey(layout,u){
 const {meta}=layout,g=meta[u.claim].proofGroup;
 return proofFingerprint([u.kind,g?.closed,!!g?.steps.some(s=>s.waiting&&!s.comment),
   u.rows.map(j=>meta[j].line.text)])
}
function proofIdentities(layout,targets){
 const cached=proofIdentityCache.get(layout);
 if(cached&&!targets)return cached;
 const {plan,units,meta}=layout,refs=new Map();
 for(const unit of units)unit.at.forEach((k,step)=>{
   const stamp=meta[unit.claim].stamp||'unit'+unit.index;
   refs.set(String(plan.numbers[k]),{unit,step,stamp})
 });
 function normalize(line,unit){
   return mapFormalAddresses(line,(token,alias,n)=>{
     if(alias){
       const row=importedSource.get(alias)?.[Number(n)-1];
       // A later parent may reuse the old number for a different result.
       // Compare its name independently so saved fingerprints stay valid.
       if(targets)targets[unit.index].push([alias,row?.name||row?.stamp||n]);
       return row?.stamp&&String(row.n)===n?'@'+alias+'#'+row.stamp:token
     }
     const ref=refs.get(n);
     if(!ref)return token;
     return (ref.unit===unit?'@self':'@#'+ref.stamp)+'/'+ref.step
   })
 }
 const identities=units.map(u=>{
   const group=meta[u.claim].proofGroup;
   if(!u.body.length||group&&(!group.closed||group.steps.some(s=>s.waiting&&!s.comment)))return '';
   // Ignore the claim that the editor appends to a closing QED when
   // both directions are implicit. The proofs of the directions remain.
   return proofFingerprint(u.body.map(k=>normalize(plan.lines[k].replace(/^(Proof !checking @[\d.]+)\uFE02$/,'$1').replace(/^QED !directions .+$/,'QED'),u)))
 });
 proofIdentityCache.set(layout,identities);
 return identities
}
