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
 const metric=value.metric??'depthUnits';
 if(!['proofUnits','depthUnits','substantialityUnits'].includes(metric))return;
 const copy={metric,limits:limits.slice()};
 if(typeof value.classes==='string'&&/^[0123-]{0,1000000}$/.test(value.classes)&&
    typeof value.source==='string'&&/^[a-z0-9]{1,8}\.[a-z0-9]{1,8}$/.test(value.source)){
   copy.classes=value.classes;
   copy.source=value.source;
   // Canonical stamps let readers resolve imported references without
   // rechecking or reformatting the parent theory.
   if(Array.isArray(value.stamps)&&value.stamps.length===value.classes.length&&
      value.stamps.every(n=>typeof n==='string'&&/^\d+(?:\.\d+)+$/.test(n)))
     copy.stamps=value.stamps.slice()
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
const depthDisplayCache=new WeakMap(),inheritedDepthLabels=new WeakMap(),importsWithObservations=new WeakSet();
function depthLabelsFromFile(rows,data){
 if(!data?.classes||depthDisplaySource(rows)!==data.source)return null;
 const labels=new Map();
 let j=0;
 for(const r of rows)if(depthClassifiable(r)){
   const label=depthNames[data.classes[j++]];
   if(label)labels.set(r.stamp,label)
 }
 return j===data.classes.length?labels:null
}
function savedDepthLabels(rows){
 const data=active?.displays?.depthClasses;
 // CodeMirror creates the new state before assigning it to the editor.
 const opening=typeof initialisingDraft!=='undefined'&&initialisingDraft;
 if(!data?.classes||!opening&&(!editor||structure(editor.state.doc).rows!==rows))return null;
 const prior=depthDisplayCache.get(rows);
 if(prior?.data===data)return prior.labels;
 const labels=depthLabelsFromFile(rows,data);
 depthDisplayCache.set(rows,{data,labels});
 return labels
}
