// Loaded only by /milo. Every training run starts with the public catalogue.
globalThis.adaMiloTrain=(()=>{
 'use strict';
 const {allowed,bins,shape,predictor,key,valid}=adaMilo;
 function complete(p){
   const s=p?.proofStats,kernel=s?.kernel===undefined?'53':s.kernel;
   if(!s||!['53','54','55','57','58','59','60','61','62','63','64','65'].includes(kernel)||(p.kernel!==undefined&&p.kernel!==kernel))return false;
   const version=window.adaCheckerVersions?.[kernel]??(kernel==='53'?window.adaCheckerVersion:undefined);
   return !!version&&s.version===version&&
     (s.provenance==='publisher'&&(s.complete===undefined||s.complete===true)||
      s.provenance==='library'&&s.complete===true)&&
     Number.isSafeInteger(s.theorems)&&s.theorems>0&&s.theorems===s.confirmed
 }
 function example(line,record){
   if(!line||!allowed.has(record?.strategy))return null;
   const related=new Set();
   // A repeatedly used tactic is one observation per proof. Exclude
   // the root itself and never infer a temporal sequence from nesting.
   let remaining=1024;
   function visit(nodes,depth){
     if(!Array.isArray(nodes)||depth>64||nodes.length>remaining)return false;
     remaining-=nodes.length;
     for(const item of nodes){
       if(!allowed.has(item?.strategy)||!visit(item.children,depth+1))return false;
       if(item.strategy!==record.strategy)related.add(item.strategy)
     }
     return true
   }
   if(record.tree!==undefined&&!visit(record.tree,0))return null;
   return {features:shape(line),label:record.strategy,related:[...related]}
 }
 async function verified(p,id){
   const s=p?.proofStats;
   if(p?.id!==id||p.latestId!==id||!complete(p)||!Array.isArray(s.stamps)||
      s.stamps.length!==s.theorems||new Set(s.stamps).size!==s.theorems)return;
   const {verification:v}=await window.adaReadingModel(p.raw,p.ancestors,{kernel:s.kernel??'53'});
   if(v.unfinished||v.boolean||v.claims.length!==s.stamps.length||
      !v.claims.every((c,i)=>c.stamp===s.stamps[i]))return;
   return v
 }
 // Very large publications keep their method trees only in the sealed
 // manuscript. Ask the reader's worker for the missing records. Never add
 // credits to an indexed edition or load a previous edition for training.
 const originScript=globalThis.document?.currentScript?.src;
 async function withMethods(item,signal){
   if(!originScript||typeof Worker!=='function'||typeof item.raw!=='string')return item;
   const {raw,proofStats:report}=item;
   const confirmed=new Set(report.stamps);
   const credited=Array.isArray(item.adaProofs)?item.adaProofs.filter(s=>confirmed.has(s))
     :item.adaGenerated===true?report.stamps:[];
   const recoverProofOrigins=item.recoverProofOrigins===true&&!credited.length;
   const missing=credited.filter(s=>!item.adaStrategies?.[s]);
   if(!recoverProofOrigins&&!missing.length)return item;
   signal.throwIfAborted();
   const data=await new Promise(resolve=>{
     let worker,timer;
     const done=value=>{
       clearTimeout(timer);
       signal.removeEventListener('abort',cancel);
       worker?.terminate();
       resolve(value)
     };
     const cancel=()=>done(null);
     try{
       worker=new Worker(new URL('reader-origins.js?v=10',originScript));
       worker.onmessage=event=>done(event.data);
       worker.onerror=worker.onmessageerror=cancel;
       signal.addEventListener('abort',cancel,{once:true});
       timer=setTimeout(cancel,60000);
       worker.postMessage({raw,report,missing,recoverProofOrigins})
     }catch{cancel()}
   });
   signal.throwIfAborted();
   if(!data?.adaStrategies)return item;
   const adaProofs=recoverProofOrigins&&Array.isArray(data.adaProofs)
      ? data.adaProofs.filter(s=>confirmed.has(s)):credited;
   const adaStrategies={...item.adaStrategies};
   for(const stamp of recoverProofOrigins?adaProofs:missing){
     if(data.adaStrategies[stamp])adaStrategies[stamp]=data.adaStrategies[stamp]
   }
   return {...item,adaProofs,adaStrategies}
 }
 function recorded(p){
   return Array.isArray(p?.adaProofs)&&p.adaProofs.length&&p.adaStrategies
 }
 function strategies(p,v){
   if(!v||!recorded(p))return [];
   const credited=new Set(p.adaProofs),result=[];
   for(const {stamp,at} of v.claims){
     if(!credited.has(stamp)||!Object.hasOwn(p.adaStrategies,stamp))continue;
     const row=example(v.lines[at],p.adaStrategies[stamp]);
     if(row)result.push(row)
   }
   return result
 }
 async function examples(p,id){
   if(!recorded(p))return [];
   return strategies(p,await verified(p,id))
 }
 const theorem=/^\s*(?:Theorem|Lemma|Proposition|Corollary|Conclude|Conclusion)(?=[:\s])/i;
 // The reader resolves titles and displayed numbers to canonical addresses.
 // Its unit.refs covers local addresses only. Recover qualified addresses
 // and named import calls from the same commands, skipping raw ADA literals.
 function importedReferences(line,names,add){
   if(!line||!line.includes('@')&&!line.includes('$')||/^\s*(?:#|\/\/)/.test(line))return;
   let depth=0;
   for(const [token,ref,name] of line.matchAll(/[\[\]]|(?<![\p{L}\p{N}_@\\])(?:@([A-Za-z_]\w*\.\d+)|\$([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?))(?![\p{L}\p{N}_]|\.[\p{L}\p{N}_])/gu)){
     if(token==='[')depth++;
     else if(token===']')depth=Math.max(0,depth-1);
     else if(!depth)add(ref||names.get(name))
   }
 }
 function candidate(line){
   return {key:adaMilo.theoremKey(line),operators:adaMilo.theoremOperators(line)}
 }
 function scope(parent){
   // Share the list of distinct available patterns. Each proof uses only
   // the prefix present before its own claim was added.
   const addresses=new Map(),groups=new Map(),available=[];
   function add(ref,item){
     if(addresses.has(ref))return;
     addresses.set(ref,item);
     if(!groups.has(item.key)){groups.set(item.key,[]);available.push(item.key)}
     groups.get(item.key).push(item.operators)
   }
   for(const [ref,item] of parent)add(ref,item);
   return {addresses,available,groups,add}
 }
 function dependencyExample(line,keys,{available,groups}){
   const end=available.length,ops=adaMilo.theoremOperators(line);
   // Score exactly the representative the predictor would offer for this
   // pattern. Later additions to the same group cannot affect this example.
   const context=Uint8Array.from(groups.values(),group=>{
     let best=0;
     for(const item of group)best=Math.max(best,adaMilo.theoremOverlap(ops,item));
     return best
   });
   return {features:adaMilo.theoremFeatures(line),keys:[...keys],context,
     get available(){return available.slice(0,end)}}
 }
 function dependencies(v){
   if(!v||v.unfinished||v.boolean||!Array.isArray(v.units)||!Array.isArray(v.claims)||
      !Array.isArray(v.lines)||v.lines.length!==v.numbers?.length)return [];
   const imported=new Map(),names=new Map(),theories=new Map(),result=[];
   for(const item of v.imports||[]){
     if(item.python||item.useBoolean||!item.alias||!item.lines||item.lines.length!==item.numbers?.length)continue;
     // The proof may precede its claim in an import. Its first group
     // position is nevertheless always the claim, in checker coordinates.
     const heads=item.proofs?.filter(([,closed])=>closed).map(([at])=>at[0])??item.lines.keys();
     for(const at of heads){
       const line=item.lines[at],number=item.numbers[at];
       if(!/^\d+$/.test(number)||!theorem.test(line))continue;
       imported.set(item.alias+'.'+number,candidate(line))
     }
     for(const [name,number] of Object.entries(item.names||{})){
       const ref=item.alias+'.'+number;
       names.set(item.alias+'.'+name,ref);
       names.set(name,names.has(name)?null:ref)
     }
   }
   const claims=new Map(v.claims.map(c=>[c.at,c]));
   let current=scope(imported);
   for(const unit of v.units){
     const head=unit.at[0],line=v.lines[head],number=String(v.numbers[head]);
     if(/^\s*(?:Theory|Argument)\b/i.test(line)){
       current=scope(imported);
       theories.set(number,current.addresses);
       continue
     }
     const base=/^\s*Inherit\s+@(\d+)\s*$/i.exec(line);
     if(base){
       for(const [ref,item] of theories.get(base[1])||[])current.add(ref,item);
       continue
     }
     const claim=claims.get(head);
     if(!claim||claim.stamp!==unit.stamp||!theorem.test(line)||!/^\d+$/.test(number)||
        claim.paragraph&&(!claim.paragraph.closed||claim.paragraph.unfinished))continue;
     // Only theorem headings can be targets. In particular, the enclosing
     // proof, its substeps and its own Proof of ... by ... link add no edge.
     const keys=new Set();
     function add(ref){
       const key=current.addresses.get(ref)?.key;
       if(key)keys.add(key)
     }
     for(const ref of unit.refs||[])add(String(ref).replace(/^@/,''));
     for(const at of unit.at)importedReferences(v.lines[at],names,add);
     if(keys.size)result.push(dependencyExample(line,keys,current));
     current.add(number,candidate(line))
   }
   return result
 }
 function fit(data){
   const tally=new Map();
   for(const {features,label,related} of data){
     if(!tally.has(label))tally.set(label,[label,0,bins.map(n=>Array(n).fill(0)),new Map()]);
     const row=tally.get(label);
     row[1]++;
     features.forEach((x,i)=>row[2][i][x]++);
     for(const name of related)row[3].set(name,(row[3].get(name)||0)+1)
   }
   const byCount=(a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en');
   return [...tally.values()].sort(byCount).map(([l,n,h,c])=>[l,n,h,[...c].sort(byCount)])
 }
 async function evaluate(groups,signal){
   if(groups.length<2)return null;
   let size=0,hits=0,baseline=0;
   for(const holdout of groups){
     signal.throwIfAborted();
     const rows=fit(groups.filter(g=>g!==holdout).flat());
     const popular=new Set(rows.slice(0,3).map(r=>r[0])),rank=predictor(rows);
     for(const {features,label} of holdout){
       size++;
       if(rank(features).slice(0,3).some(([l])=>l===label))hits++;
       if(popular.has(label))baseline++
     }
     await new Promise(resolve=>setTimeout(resolve,0))
   }
   return {size,hits,baseline}
 }
 async function read(path,signal){
   const response=await fetch('/api/publications'+path,{credentials:'omit',cache:'no-store',signal});
   if(!response.ok)throw Error('The Lab could not load the public catalogue. Please try again.');
   return response.json()
 }
 async function fitCatalogue(progress=()=>{},signal=new AbortController().signal){
   const {publications}=await read('',signal);
   const ids=new Set(),groups=[],graphs=[];
   let proofs=0,theoremProofs=0,edges=0,done=0,skipped=0,failed=0;
   const editions=publications.filter(p=>{
     if(p.builtin||!p.id||p.id!==p.latestId||ids.has(p.id))return false;
     ids.add(p.id);return true
   });
   const report=title=>progress({done,total:editions.length,title,proofs,theoremProofs,dependencies:edges,skipped,failed});
   for(const p of editions){
     signal.throwIfAborted();
     report(p.title);
     try{
       const item=complete(p)?(await read('/'+encodeURIComponent(p.id),signal)).publication:null;
       const v=item&&await verified(item,p.id);
       const rows=v?strategies(await withMethods(item,signal),v):[],graph=dependencies(v);
       if(rows.length){groups.push(rows);proofs+=rows.length}
       if(graph.length){
         graphs.push(graph);theoremProofs+=graph.length;
         for(const row of graph)edges+=row.keys.length
       }
       if(!rows.length&&!graph.length)skipped++
     }catch(err){
       signal.throwIfAborted();
       failed++
     }
     done++
   }
   signal.throwIfAborted();
   report('Testing suggestions');
   const theorems=graphs.length?await adaMiloTrainTheorems.fit(graphs,signal):null;
   if(!proofs&&!theorems)throw Error(failed?'Could not read the published proofs. Please retry.':
     'No current, fully checked editions with proof strategies or theorem citations were found.');
   const validation=await evaluate(groups,signal);
   const all=groups.flat(),rows=fit(all);
   const pairs=rows.flatMap(([first,,,links])=>links.map(([second,count])=>({first,second,count})))
     .sort((a,b)=>b.count-a.count).slice(0,6);
   const model={version:1,trainedAt:new Date().toISOString(),proofs,editions:done-skipped-failed,skipped,failed,
     strategies:rows.length,paired:all.filter(ex=>ex.related.length).length,pairs,validation,rows};
   if(theorems)model.theorems=theorems;
   const raw=JSON.stringify(model);
   if(raw.length>1500000||!valid(model))throw Error('The new Milo model could not be validated.');
   signal.throwIfAborted();
   return model
 }
 // Standalone consumers can still run the combined operation. The page
 // keeps the fitted model in memory until the account acknowledges it.
 async function train(progress,signal){
   const storage=globalThis.adaMiloStorage;
   const snapshot=storage&&await storage.load();
   const model=await fitCatalogue(progress,signal);
   if(storage)await storage.save(snapshot,model,signal);
   else localStorage.setItem(key,JSON.stringify(model));
   return model
 }
 return {train,fitCatalogue,examples,example,dependencies,fit,evaluate}
})();
