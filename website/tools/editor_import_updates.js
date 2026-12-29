// A published edition may gain proofs and theorems without changing ID.
// Only the public history of that exact ID may authorize a replacement.
// Cache addresses, authorship and the editable child text stay separate.
const refreshedImports=new WeakSet();
async function inheritedDigest(source,displays){
 // Match the publication service. Only the grammar changes the meaning
 // of the same source, so changing writers leaves this identity intact.
 if(displays?.groupedConjunction===true)source='// @displays v1 {"groupedConjunction":true}\n'+source;
 if(displays?.writer==='leo'&&Array.isArray(displays.commandProofs)&&displays.commandProofs.length)
   source='// @commandProofs '+JSON.stringify(displays.commandProofs)+'\n'+source;
 const bytes=new TextEncoder().encode(source);
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
function inheritedVersions(p){
 return [p.manuscriptHash,...(p.previousManuscriptHashes||[])]
}
function sameLineage(left,right){
 return left.length===right.length&&left.every((id,i)=>id===right[i])
}
// An unchanged publication may still embed the old closure of its parents.
// Append each newly inherited prerequisite before the theory which needs it.
function expandedLineage(ids,parentsOf){
 const ordered=new Set();
 for(const id of ids){
   for(const parent of parentsOf(id)||[])ordered.add(parent);
   ordered.add(id)
 }
 return [...ordered]
}
function sourceLineages(p,hash){
 const candidates=[];
 if(hash===p.manuscriptHash||!p.previousSources&&inheritedVersions(p).includes(hash))
   candidates.push(p.ancestors||p.parents);
 for(const prior of p.previousSources||[])
   if(prior.hashes.includes(hash))candidates.push(prior.ancestors);
 return candidates
}
function matchesInheritance(p,hash,ids,lineages,ordered=true){
 const candidates=sourceLineages(p,hash);
 // The publication service checks membership. Rewriting a draft also
 // requires the original order, so physical references cannot move.
 const same=chain=>ordered?sameLineage(chain,ids):
   chain.length===ids.length&&new Set(ids).size===ids.length&&chain.every(id=>ids.includes(id));
 return candidates.some(chain=>same(chain)||same(expandedLineage(chain,id=>lineages.get(id))))
}
// A checked substitution must identify both the original ordered dependencies
// of this source and one actual edition of each of those same histories.
function matchesBinding(item,p,hash,parents,byId){
 const original=item.boundAncestors;
 return item.publicationId===p.id&&Array.isArray(original)&&original.length>0&&
   original.length===parents.length&&new Set(original).size===original.length&&
   new Set(parents).size===parents.length&&original.some((id,i)=>id!==parents[i])&&
   sourceLineages(p,hash).some(ids=>sameLineage(ids,original))&&original.every((id,i)=>{
     const from=byId.get(id),to=byId.get(parents[i]);
     return from&&to&&(from.latestId||from.id)===(to.latestId||to.id)
   })
}
// Compare saved copies locally with the public history. Never identify a
// theory by title. Report every conflict so one bad copy cannot hide another.
async function inspectInheritance(items,editions,{ids,refresh=false}={}){
 const byId=new Map(editions.map(p=>[p.id,p]));
 const aliases=new Map(),lineages=new Map(),records=[];
 for(const [i,item] of items.entries()){
   const record={item};
   records.push(record);
   if(!ids&&refresh&&!item.inherited)continue;
   if(!item.inherited||item.python||item.branch||item.useBoolean){
     record.problem='Only published theories can be inherited when publishing.';
     continue
   }
   const hash=await inheritedDigest(item.source,item.displays),id=ids?.[i]||item.publicationId;
   const matches=id?[byId.get(id)]:editions.filter(p=>inheritedVersions(p).includes(hash));
   const p=matches[0],parents=(item.parents||[]).map(alias=>aliases.get(alias));
   if(!p||!inheritedVersions(p).includes(hash)||item.publicationId&&item.publicationId!==p.id)
     record.problem=id?'The saved copy does not match its linked edition or its history.':
       'No published edition matches this saved copy.';
   else if(matches.length!==1)record.problem='Several editions match. Choose the intended edition.';
   else if(lineages.has(p.id))record.problem='This edition is inherited more than once.';
   else if(item.boundAncestors!==undefined?!matchesBinding(item,p,hash,parents,byId):
           !matchesInheritance(p,hash,parents,lineages,refresh)){
     record.problem='This copy requires a different set of inherited editions.';
     const required=sourceLineages(p,hash);
     const names=chain=>chain.map(id=>byId.get(id)).map(q=>q?q.title+' '+editionLabel(q):'unresolved copy').join(', ')||'none';
     if(!refresh&&required.length===1){
       const chain=required[0];
       record.problem=editionLabel(p)+' requires '+names(chain)+'. This draft has '+names(parents)+'.';
       // Offer a specific replacement only for a single, unambiguous
       // version conflict in the same history. Never change it on load.
       const missing=chain.filter(id=>!parents.includes(id)),extra=parents.filter(id=>!chain.includes(id));
       if(missing.length===1&&extra.length===1){
         const want=byId.get(missing[0]),have=byId.get(extra[0]);
         if(want&&have&&(want.latestId||want.id)===(have.latestId||have.id)&&
            !(want.ancestors||want.parents).length&&!(have.ancestors||have.parents).length)
           record.repair={want,have}
       }
     }
   }
   else{
     aliases.set(item.alias,p.id);
     lineages.set(p.id,expandedLineage(parents,id=>lineages.get(id)));
     record.p=p
   }
 }
 return records
}
// A replacement is staged in memory until every dependent copy agrees.
async function restorePrerequisite(records,editions,{want,have},signal){
 const entry=await publishedEdition(want.id,signal);
 const pack=await decodeSource(entry.raw);
 if(entry.id!==want.id||pack.boolean||pack.imports.length||await inheritedDigest(pack.source,pack.displays)!==want.manuscriptHash)
   throw Error('The published copy changed. Review the inherited theories again.');
 const next=records.map(({item,p})=>{
   if(p?.id!==have.id)return item;
   if(Object.keys(item.names||{}).length)throw Error('This copy has custom names. Review the inherited theories first.');
   return {title:want.title,filename:entry.file||want.title+'_'+editionLabel(want)+'.ada',alias:item.alias,
     inherited:true,publicationId:want.id,parents:[],source:pack.source,
     ...(pack.proofs?.replayLines?{replayLines:pack.proofs.replayLines}:{}),
     ...(pack.cover?{cover:pack.cover}:{}),...(hasDisplays(pack.displays)?{displays:pack.displays}:{})}
 });
 if((await inspectInheritance(next,editions)).some(r=>r.problem))
   throw Error('The replacement would leave conflicting prerequisites. The draft is unchanged.');
 checkLineage(next);
 return next
}
async function currentInheritance(items,source,editions,signal){
 const updated=p=>p.updated||p.previousManuscriptHashes?.length;
 // Do not silently replace a prerequisite after it has been checked in a
 // combination different from its publisher's. Freeze just that branch.
 const pinned=new Set(items.filter(item=>item.boundAncestors).flatMap(item=>[item.alias,...item.parents]));
 const refreshable=({item,p})=>p&&updated(p)&&!pinned.has(item.alias);
 if(!editions.some(updated))return items;
 const family=p=>p.latestId||p.id;
 function requireMatch(ok){
   if(!ok)throw Error('Inherited snapshots conflict.')
 }
 // Authenticate each flattened list in its own namespace. Resolve legacy
 // citations by unique hash only, without sending any draft content.
 async function identify(list,ids=null){
   if(ids)requireMatch(ids.length===list.length);
   const records=await inspectInheritance(list,editions,{ids,refresh:true});
   requireMatch(!records.some(r=>r.problem));
   return records
 }
 const records=await identify(items);
 if(!records.some(refreshable))return items;
 const reserved=new Set(items.map(item=>item.alias));
 const histories=new Set(records.flatMap(({p})=>p?[family(p)]:[]));
 const installed=new Map(),next=[],packs=new Map();
 async function read(p){
   const entry=await publishedEdition(p.id,signal);
   const pack=await decodeSource(entry.raw),ids=p.ancestors||p.parents;
   requireMatch(entry.manuscriptHash===p.manuscriptHash&&sameLineage(entry.ancestors||entry.parents,ids)&&
     !pack.boolean&&await inheritedDigest(pack.source,pack.displays)===p.manuscriptHash);
   return {pack,dependencies:await identify(pack.imports,ids)}
 }
 async function install({item,p},added=false){
   if(!p){next.push(item);return}
   if(added){
     const old=installed.get(item.alias);
     if(old){requireMatch(old.id===p.id);return}
     // Never rename an existing citation or move one past another. A later
     // copy, a different version or an unrelated alias must stay untouched.
     requireMatch(!reserved.has(item.alias)&&!histories.has(family(p))&&
       item.source.trim()!==source.trim()&&reserved.size<30);
     reserved.add(item.alias);histories.add(family(p))
   }
   let copy=item,parents=item.parents||[];
   if(refreshable({item,p})){
     if(!packs.has(p.id))packs.set(p.id,await read(p));
     const {pack,dependencies}=packs.get(p.id);
     if(pack.source!==item.source&&!pack.source.startsWith(item.source.trimEnd()+'\n')){
       // Physical references in old files may move. Named citations resolve
       // against the refreshed import plan on the next check.
       const numeric=new RegExp('@'+item.alias+'\\.\\d','i');
       requireMatch(!Object.keys(item.names||{}).length&&!numeric.test(source)&&
         !items.some(x=>x.parents?.includes(item.alias)&&numeric.test(x.source)))
     }
     for(const dep of dependencies)await install(dep,true);
     parents=pack.imports.map(dep=>dep.alias);
     const displays=hasDisplays(pack.displays)?pack.displays:undefined;
     const replayLines=pack.proofs?.replayLines;
     if(pack.source!==item.source||JSON.stringify(item.displays)!==JSON.stringify(displays)||
        JSON.stringify(item.replayLines)!==JSON.stringify(replayLines))
       copy={...item,source:pack.source,displays,replayLines}
   }
   parents=expandedLineage(parents,alias=>installed.get(alias)?.parents);
   // All original aliases must survive even when a parent gained imports.
   const before=item.parents||[];
   requireMatch(sameLineage(before,parents.filter(alias=>before.includes(alias))));
   if(added||copy!==item||!sameLineage(before,parents))copy={...copy,publicationId:p.id,parents};
   installed.set(item.alias,{id:p.id,parents});
   next.push(copy)
 }
 // Requests can overlap. Installation stays in the child's original order.
 await Promise.all(records.filter(refreshable).map(async({p})=>packs.set(p.id,await read(p))));
 for(const record of records)await install(record);
 if(signal.aborted||!next.some((item,i)=>item!==items[i]))return items;
 checkLineage(next);
 refreshedImports.add(next);
 return next
}
async function refreshedInheritance(items,source,catalogue,signal){
 if(!items?.some(x=>x.inherited)||!globalThis.crypto?.subtle)return items;
 const controller=new AbortController(),abort=()=>controller.abort();
 if(signal?.aborted)return items;
 signal?.addEventListener('abort',abort,{once:true});
 const timeout=setTimeout(abort,5000);
 try{
   const editions=catalogue||await publishedEditions(controller.signal,true);
   const result=await currentInheritance(items,source,editions,controller.signal);
   if(typeof rememberPublishedImports==='function')rememberPublishedImports(result,editions);
   return result
 }catch{
   // A saved theory stays usable offline and during an interrupted update.
   return items
 }finally{
   clearTimeout(timeout);signal?.removeEventListener('abort',abort)
 }
}
async function refreshActiveInheritance(signal,catalogue){
 const owner=active,rev=revision,imports=importList(),doc=editor.state.doc;
 if(!imports.length)return false;
 const next=await refreshedInheritance(imports,doc.toString(),catalogue,signal);
 if(next!==imports)await cacheImports(next);
 if(signal?.aborted||owner!==active||revision!==rev||editor.state.doc!==doc||imports!==importList())
   throw Error('The draft changed while checking inherited editions. Please try again.');
 if(next===imports)return false;
 if(running||queued)throw Error('A proof is running. Finish it before refreshing inherited editions.');
 changeImports(next);
 return true
}
