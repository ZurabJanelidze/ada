// These are presentation choices. No assigned name, display threshold or
// saved class ever enters a command, proof certificate or checking plan.
const depthNames=['Observation','Lemma','Proposition','Theorem'];
function depthClassifiable(r){
 return r.theory&&r.cmd!=='introduce'&&proofClaim(r)
}
function depthDisplayData(value){
 const limits=value?.limits;
 if(!Array.isArray(limits)||limits.length!==3||
    !limits.every(x=>typeof x==='string'&&/^[1-9]\d{0,8191}$/.test(x))||
    !(BigInt(limits[0])<BigInt(limits[1])&&BigInt(limits[1])<BigInt(limits[2])))return;
 const copy={limits:limits.slice()};
 if(typeof value.classes==='string'&&/^[0123-]{0,1000000}$/.test(value.classes)&&
    typeof value.source==='string'&&/^[a-z0-9]{1,8}\.[a-z0-9]{1,8}$/.test(value.source)){
   copy.classes=value.classes;
   copy.source=value.source
 }
 return copy
}
// The reader and the PDF downloader have no proof engine. Only use a
// saved sequence of labels when the corresponding source still matches.
function depthDisplaySource(rows){
 let sum=5381;
 for(const r of rows){
   const s=r.line.text;
   for(let i=0;i<s.length;i++)sum=Math.imul(sum,33)^s.charCodeAt(i);
   sum=Math.imul(sum,33)^10
 }
 return rows.length.toString(36)+'.'+(sum>>>0).toString(36)
}
const depthDisplayCache=new WeakMap();
function savedDepthLabels(rows){
 const data=active?.displays?.depthClasses;
 if(!data?.classes||!editor||structure(editor.state.doc).rows!==rows)return null;
 const prior=depthDisplayCache.get(rows);
 if(prior?.data===data)return prior.labels;
 const labels=new Map();
 if(depthDisplaySource(rows)===data.source){
   let j=0;
   for(const r of rows)if(depthClassifiable(r)){
     const label=depthNames[data.classes[j++]];
     if(label)labels.set(r.stamp,label)
   }
   if(j!==data.classes.length)labels.clear()
 }
 depthDisplayCache.set(rows,{data,labels});
 return labels
}
