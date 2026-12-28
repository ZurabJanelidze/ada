// The transcript is display data only. Its keys are the checker's dotted
// addresses, independent of printed numbering, headings and result labels.
function nativeTranscriptData(data){
 if(!data||typeof data.source!=='string'||!/^1\.[a-z0-9]+\.[a-z0-9]+$/.test(data.source)||
    typeof data.kernel!=='string'||!/^\d{1,6}$/.test(data.kernel)||
    !data.values||typeof data.values!=='object'||Array.isArray(data.values))return null;
 const values=Object.create(null);
 let length=0;
 for(const [number,text] of Object.entries(data.values)){
   if(!/^\d+(?:\.\d+)*$/.test(number)||typeof text!=='string'||/[\r\n\0]/.test(text))return null;
   length+=number.length+text.length+6;
   if(length>4000000)return null;
   values[number]=text
 }
 return {source:data.source,kernel:data.kernel,values}
}

// Invalidate even an unchanged sentence when an earlier binder, alias or
// inherited declaration changes. The print reader uses the same source as
// the editor after expanding naming proofs and normalising headings.
function nativeWriterSource(rows,owner=active){
 const cache=nativeWriterSource.cache??=new WeakMap();
 const prior=cache.get(rows),imports=owner.imports;
 if(prior&&prior.imports===imports&&prior.boolean===owner.boolean)return prior.source;
 let a=5381,b=2166136261;
 function add(s){
   for(let i=0;i<=s.length;i++){
     const c=i===s.length?65536:s.charCodeAt(i);
     a=Math.imul(a,33)^c;
     b=Math.imul(b^c,16777619)
   }
 }
 add(String(!!owner.boolean));
 for(const item of imports||[]){
   add(JSON.stringify([item.alias,item.branch,item.names||{},!!item.python,!!item.useBoolean,item.inherited]));
   add(item.source)
 }
 if(typeof rows==='string')for(const line of rows.split('\n'))add(line);
 else for(const r of rows)add(r.line.text);
 const source='1.'+(a>>>0).toString(36)+'.'+(b>>>0).toString(36);
 if(typeof rows!=='string')cache.set(rows,{imports,boolean:owner.boolean,source});
 return source
}
function nativeWriterTranscript(rows){
 const data=active.displays?.nativeTranscript;
 if(active.displays?.writer!=='ada'||!data||!rows||
    typeof kernelVersion!=='undefined'&&data.kernel!==String(kernelVersion))return null;
 return nativeWriterSource(rows)===data.source?data:null
}
function nativeWriterValue(rows,unit){
 if(!unit||unit.comment||unit.hidden)return '';
 return nativeWriterTranscript(rows)?.values[unit.n]||''
}
