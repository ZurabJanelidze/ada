// Only Train Milo fits these distributions. No goal, proof, address or
// formulator name is retained in the model.
globalThis.adaMiloTrainTheorems=(()=>{
 'use strict';
 function distributions(groups,omit){
   const rows=new Map();
   for(const group of groups){
     if(group===omit)continue;
     for(const {features,keys} of group)for(const id of keys){
       if(!rows.has(id))rows.set(id,[id,0,features.map(()=>[0,0,0,0])]);
       const row=rows.get(id);
       row[1]++;
       for(let i=0;i<features.length;i++)row[2][i][features[i]]++
     }
   }
   return [...rows.values()].sort((a,b)=>b[1]-a[1])
 }
 // Count opportunities as well as citations. An operator shared by almost
 // every candidate provides little information about which one to choose.
 function opportunities(group){
   const bins=Array.from({length:adaMilo.overlapBins},()=>[0,0]);
   for(const {available,context,keys} of group){
     const cited=new Set(keys);
     for(let i=0;i<available.length;i++){
       const pair=bins[context[i]];
       pair[1]++;
       if(cited.has(available[i]))pair[0]++
     }
   }
   return bins
 }
 async function fit(groups,signal=new AbortController().signal){
   if(!groups.length)return null;
   signal.throwIfAborted();
   const byGroup=new Map(groups.map(group=>[group,opportunities(group)]));
   function pooled(omit){
     const totals=Array.from({length:adaMilo.overlapBins},()=>[0,0]);
     for(const [group,bins] of byGroup)if(group!==omit)
       bins.forEach(([hits,n],i)=>{totals[i][0]+=hits;totals[i][1]+=n});
     return totals
   }
   let size=0,hits=0,baseline=0;
   if(groups.length>1)for(const held of groups){
     signal.throwIfAborted();
     const other=distributions(groups,held),rank=adaMilo.theoremRanker(other,pooled(held));
     const frequency=new Map(other.map(([id,n])=>[id,n]));
     for(const {features,available,context,keys} of held){
       if(!available.length)continue;
       const popular=available.filter(id=>frequency.has(id))
         .sort((a,b)=>frequency.get(b)-frequency.get(a)).slice(0,3);
       size++;
       if(rank(features,available,3,context).some(id=>keys.includes(id)))hits++;
       if(popular.some(id=>keys.includes(id)))baseline++;
     }
     await new Promise(resolve=>setTimeout(resolve,0))
   }
   signal.throwIfAborted();
   const rows=distributions(groups);
   if(!rows.length)return null;
   return {proofs:groups.reduce((n,group)=>n+group.length,0),editions:groups.length,
     overlap:pooled(),edges:rows.reduce((n,row)=>n+row[1],0),rows,validation:size?{size,hits,baseline}:null}
 }
 return {fit}
})();
