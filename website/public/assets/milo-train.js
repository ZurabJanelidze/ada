// Loaded only by /milo. Every training run starts with the public catalogue.
globalThis.adaMiloTrain=(()=>{
 'use strict';
 const {allowed,bins,shape,predictor,key,valid}=adaMilo;
 function complete(p){
   const s=p?.proofStats,kernel=s?.kernel===undefined?'53':s.kernel;
   if(!s||!['53','54','55','57','58','59','60'].includes(kernel)||(p.kernel!==undefined&&p.kernel!==kernel))return false;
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
 async function examples(p,id){
   const s=p?.proofStats;
   if(p?.id!==id||p.latestId!==id||!complete(p)||!Array.isArray(s.stamps)||
      s.stamps.length!==s.theorems||new Set(s.stamps).size!==s.theorems||
      !Array.isArray(p.adaProofs)||!p.adaProofs.length||!p.adaStrategies)return [];
   const {verification:v}=await window.adaReadingModel(p.raw,p.ancestors);
   if(v.unfinished||v.boolean||v.claims.length!==s.stamps.length||
      !v.claims.every((c,i)=>c.stamp===s.stamps[i]))return [];
   const credited=new Set(p.adaProofs),result=[];
   for(const {stamp,at} of v.claims){
     if(!credited.has(stamp)||!Object.hasOwn(p.adaStrategies,stamp))continue;
     const row=example(v.lines[at],p.adaStrategies[stamp]);
     if(row)result.push(row)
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
 async function train(progress=()=>{},signal=new AbortController().signal){
   const {publications}=await read('',signal);
   const ids=new Set(),groups=[];
   let proofs=0,done=0,skipped=0,failed=0;
   const editions=publications.filter(p=>{
     if(p.builtin||!p.id||p.id!==p.latestId||ids.has(p.id))return false;
     ids.add(p.id);return true
   });
   const report=title=>progress({done,total:editions.length,title,proofs,skipped,failed});
   for(const p of editions){
     signal.throwIfAborted();
     report(p.title);
     try{
       const rows=complete(p)?
         await examples((await read('/'+encodeURIComponent(p.id),signal)).publication,p.id):[];
       if(rows.length){groups.push(rows);proofs+=rows.length}
       else skipped++
     }catch(err){
       signal.throwIfAborted();
       failed++
     }
     done++
   }
   signal.throwIfAborted();
   if(!proofs)throw Error(failed?'Could not read the published strategy records. Please retry.':
     'No current, fully checked editions with recorded proof strategies were found.');
   report('Testing suggestions');
   const validation=await evaluate(groups,signal);
   const all=groups.flat(),rows=fit(all);
   const pairs=rows.flatMap(([first,,,links])=>links.map(([second,count])=>({first,second,count})))
     .sort((a,b)=>b.count-a.count).slice(0,6);
   const model={version:1,trainedAt:new Date().toISOString(),proofs,editions:groups.length,skipped,failed,
     strategies:rows.length,paired:all.filter(ex=>ex.related.length).length,pairs,validation,rows};
   const raw=JSON.stringify(model);
   if(raw.length>1500000||!valid(model))throw Error('The new strategy model could not be validated.');
   signal.throwIfAborted();
   try{localStorage.setItem(key,raw)}
   catch{throw Error('Milo needs browser storage to save the model. Check the available space and site permissions.')}
   return model
 }
 return {train,examples,example,fit,evaluate}
})();
