// Shared by the training page and the interactive worker. Only this inference
// code and the catalogue are bundled with the editor. Training stays separate.
globalThis.adaMilo=(()=>{
 'use strict';
 const labels=/* STRATEGY LABELS */[];
 const allowed=new Set(labels),key='ada-milo-v1';
 const bins=[4,4,4,4,4,4,4,4,4,4,4,4,4,4,4,4];
 const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
 const limited=n=>Math.min(3,n);
 function shape(line){
   // Both entry points use ADA's normalized checking plan. Discard aliases,
   // addresses, heading names and all token spellings. Repeated names only
   // contribute counts within this one statement.
   const source=line.trim().replace(/^(?:theorem|lemma|proposition|corollary|prove|compute|conclude)\b\s*/i,'')
     .replace(/[@#][\w.]+/gu,' ').replace(/!rest\s+\d+\s*/i,'');
   const tokens=source.match(/[\p{L}\p{N}_'′]+|[(),:=\[\]]/gu)||[];
   const words=new Set(['if','then','for','any','there','exists','exist','such','that','and','or','not','iff','is','false','true','implies','contradiction']);
   const names=new Map(),before=new Set(),after=new Set();
   let depth=0,max=0,commas=0,slots=0,calls=0,eq=0,test=0,bound=0,exist=0,logic=0,neg=0,output=false,goalEq=0;
   for(let i=0;i<tokens.length;i++){
     const t=tokens[i],w=t.toLowerCase();
     if(t==='('||t==='['){max=Math.max(max,++depth);continue}
     if(t===')'||t===']'){depth=Math.max(0,depth-1);continue}
     if(t===','){if(!depth)commas++;continue}
     if(t==='='){eq++;if(output)goalEq++;continue}
     if(w==='for'&&tokens[i+1]?.toLowerCase()==='any')bound++;
     if(w==='if'||w==='implies'||t===':')test++;
     if(w==='then'||w==='implies'||t===':')output=true;
     if(w==='exists'||w==='exist')exist++;
     if(['and','or','iff'].includes(w))logic++;
     if(['not','false','contradiction'].includes(w))neg++;
     if(words.has(w)||t===':')continue;
     if(tokens[i+1]==='('||tokens[i+1]==='['){
       calls++;
       if([')',']',','].includes(tokens[i+2]))slots++
     }
     names.set(t,(names.get(t)||0)+1);
     (output?after:before).add(t)
   }
   let common=0,repeats=0;
   for(const [t,n] of names){if(after.has(t)&&before.has(t))common++;if(n>1)repeats++}
   return [bound,test,exist,logic,neg,eq,output?goalEq:eq,slots,max,commas,
     Math.floor(calls/2),Math.floor(names.size/3),common,repeats,
     Math.floor(tokens.length/16),Math.floor(after.size/2)].map(limited)
 }
 function valid(m){
   if(m?.version!==1||!Number.isFinite(Date.parse(m.trainedAt))||!count(m.proofs)||!m.proofs||
      !count(m.editions)||!m.editions||!count(m.paired)||m.paired>m.proofs||
      !count(m.failed)||!count(m.skipped)||!Array.isArray(m.rows)||!m.rows.length||
      m.rows.length!==m.strategies||m.rows.length>labels.length||
      !Array.isArray(m.pairs)||m.pairs.length>10||!m.pairs.every(p=>allowed.has(p.first)&&allowed.has(p.second)&&count(p.count)))return false;
   const v=m.validation;
   if(v!==null&&(!count(v.size)||!v.size||!count(v.hits)||!count(v.baseline)||v.hits>v.size||v.baseline>v.size))return false;
   const seen=new Set();
   let total=0;
   for(const [label,n,hist,links] of m.rows){
     if(!allowed.has(label)||seen.has(label)||!count(n)||!n||
        !Array.isArray(hist)||hist.length!==bins.length||
        !hist.every((h,i)=>Array.isArray(h)&&h.length===bins[i]&&h.every(count)&&h.reduce((a,b)=>a+b,0)===n)||
        !Array.isArray(links)||links.length>labels.length||
        !links.every(([l,k])=>allowed.has(l)&&l!==label&&count(k)&&k>0&&k<=n))return false;
     seen.add(label);total+=n
   }
   return total===m.proofs
 }
 function load(){
   try{
     const raw=localStorage.getItem(key);
     if(raw&&raw.length<=1500000){
       const model=JSON.parse(raw);
       if(valid(model))return model
     }
   }catch{}
   return null
 }
 // Categorical naive Bayes. Shrink sparse strategy counts towards the
 // corpus distribution. Temper the likelihood for correlated features.
 function predictor(rows){
   const global=bins.map(n=>Array(n).fill(1));
   let total=0;
   for(const [,n,hist] of rows){
     total+=n;
     hist.forEach((h,i)=>h.forEach((x,j)=>global[i][j]+=x))
   }
   const weights=rows.map(([label,n,hist,links])=>({
     label,prior:Math.log(n),links,
     log:hist.map((h,i)=>h.map((x,j)=>.65*Math.log((x+5*global[i][j]/(total+bins[i]))/(n+5))))
   }));
   // Each policy decides when to try a method from the shared catalogue.
   return vector=>{
     const scores=[];
     for(const {label,prior,links,log} of weights){
       if(!allowed.has(label))continue;
       let score=prior;
       for(let i=0;i<log.length;i++)score+=log[i][vector[i]];
       const pair=links.find(([name])=>allowed.has(name));
       scores.push({label,score,with:pair?.[0]})
     }
     return scores.sort((a,b)=>b.score-a.score).slice(0,5).map(s=>s.with?[s.label,s.with]:[s.label])
   }
 }
 return {key,allowed,bins,shape,predictor,load,valid,clear:()=>localStorage.removeItem(key)}
})();
