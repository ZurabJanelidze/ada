// An edition id alone is a citation, not evidence for an embedded source.
// Keep the catalogue read by the workspace loader for its next preparation.
// No editable manuscript metadata enters this map.
const openingCatalogues=new WeakMap();
function rememberPublishedImports(items,editions){
 if(items?.length&&Array.isArray(editions))openingCatalogues.set(items,editions)
}
function completePublishedImport(p){
 // The history endpoint omits individual proof stamps and sourceHash.
 // Publisher records predate the explicit completion flag. The independent
 // checker always supplies it. A theory with zero obligations is legitimate.
 const report=p.proofStats;
 if(!report||!Number.isSafeInteger(report.theorems)||report.theorems<0||
    report.confirmed!==report.theorems||typeof report.version!=='string'||
    !/^[a-f0-9]{64}$/.test(report.version))return false;
 const kernel=report.kernel??'53';
 if(!['53','54','55','57','58','59','60','61','62','63','64','65'].includes(kernel)||
    p.kernel!=null&&p.kernel!==kernel)return false;
 return report.provenance==='publisher'?report.complete===undefined||report.complete===true:
   report.provenance==='library'&&report.complete===true
}
async function publishedImportIdentities(items,signal){
 const result=items.map(()=>null),known=openingCatalogues.get(items);
 openingCatalogues.delete(items);
 const eligible=item=>item?.inherited===true&&!item.python&&item.branch==null&&
   !item.useBoolean&&item.boundAncestors===undefined&&!Object.keys(item.names||{}).length&&
   typeof item.source==='string'&&item.source.length>0&&typeof item.alias==='string'&&
   /^[A-Za-z_]\w*$/.test(item.alias)&&Array.isArray(item.parents??[])&&
   (item.publicationId==null||validLibraryId(item.publicationId));
 if(signal?.aborted||!globalThis.crypto?.subtle||!items.some(eligible))return result;
 const lookup=new AbortController(),stop=()=>lookup.abort();
 signal?.addEventListener('abort',stop,{once:true});
 const timer=setTimeout(stop,5000);
 try{
   // Always request the same public list. Even legacy files with no pins
   // are resolved locally, without transmitting a draft, id or digest.
   const catalogue=known||await publishedEditions(lookup.signal,true);
   if(lookup.signal.aborted)return result;
   const byId=new Map(),byHash=new Map(),aliases=new Map(),lineages=new Map();
   for(const p of catalogue){
     byId.set(p.id,p);
     for(const h of inheritedVersions(p)){
       // Count even unavailable editions when checking for ambiguity.
       if(!byHash.has(h))byHash.set(h,p);
       else if(byHash.get(h)!==p)byHash.set(h,null)
     }
   }
   // Match each body in its own namespace. An unrelated sibling need not
   // share the parent's ancestry, but a missing parent blocks its children.
   for(const [i,item] of items.entries()){
     if(!eligible(item)||aliases.has(item.alias))continue;
     const hash=await inheritedDigest(item.source,item.displays);
     if(lookup.signal.aborted)return items.map(()=>null);
     const p=item.publicationId==null?byHash.get(hash):byId.get(item.publicationId);
     if(!p||lineages.has(p.id)||!completePublishedImport(p))continue;
     const ids=(item.parents||[]).map(alias=>aliases.get(alias));
     if(ids.some(id=>!id)||new Set(ids).size!==ids.length||
        !matchesInheritance(p,hash,ids,lineages,true))continue;
     const current=hash===p.manuscriptHash&&sameLineage(p.ancestors||p.parents,ids);
     aliases.set(item.alias,p.id);
     lineages.set(p.id,expandedLineage(ids,id=>lineages.get(id)));
     // An in-place update can have added theorems. Its new proof counts
     // and kernel cannot describe the previously published source.
     result[i]={id:p.id,manuscriptHash:hash,ancestors:ids,current,
       kernel:current?(p.proofStats.kernel??'53'):null,
       proofStats:current?p.proofStats:null}
   }
   return result
 }catch{
   // Connectivity or an unusable catalogue cannot certify a source.
   return items.map(()=>null)
 }finally{
   clearTimeout(timer);signal?.removeEventListener('abort',stop)
 }
}
