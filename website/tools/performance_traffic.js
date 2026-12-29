// Tab-local totals for Lab API traffic. Never retain an address, a body or
// a Response. The browser decodes compressed replies before the app sees
// them, so count the encoded bytes from Resource Timing on completion.
(()=>{
 'use strict';
 if(window.adaLabTraffic)return;
 const offline=!/^https?:$/.test(location.protocol);
 let sent=0,received=0,requests=0,pending=0,failed=0,unknown=0;
 let responses=0,measured=0,timing;
 window.adaLabTraffic=Object.freeze({snapshot(){
   return {sent,received,requests,pending,failed,offline,
     unmeasured:unknown+Math.max(0,responses-measured)}
 }});
 const original=window.fetch;
 if(offline||typeof original!=='function')return;

 function api(target){
   try{
     const url=typeof target==='string'?new URL(target,location.href):
       target instanceof URL?target:target instanceof Request?new URL(target.url):null;
     return url?.origin===location.origin&&url.pathname.startsWith('/api/')
   }catch{return false}
 }
 function record(entries){
   for(const entry of entries.getEntries()){
     if(entry.initiatorType!=='fetch'||!api(entry.name)||entry.responseStatus===0)continue;
     // A same-origin cache hit can report the original encoded size.
     if(entry.transferSize===0)measured++;
     else if(Number.isFinite(entry.encodedBodySize)){
       received+=entry.encodedBodySize;
       window.adaLabHistory?.bytes('received',entry.encodedBodySize);
       measured++
     }
   }
 }
 try{
   if('encodedBodySize' in PerformanceResourceTiming.prototype){
     const observer=new PerformanceObserver(record);
     observer.observe({entryTypes:['resource']});
     timing=observer
   }
 }catch{} // Older browsers only expose response headers.

 function bytes(body){
   if(body==null)return 0;
   if(body instanceof URLSearchParams)body=body.toString();
   if(typeof body==='string'){
     // Workspace saves can be many megabytes. Bound the temporary
     // conversion buffer, keeping astral characters in one chunk.
     const encoder=new TextEncoder();
     if(body.length<=32768||!encoder.encodeInto)return encoder.encode(body).byteLength;
     const scratch=new Uint8Array(32768);
     let at=0,size=0;
     while(at<body.length){
       let end=Math.min(at+scratch.length,body.length);
       if(end<body.length&&/[\uD800-\uDBFF]/.test(body[end-1]))end--;
       const {read,written}=encoder.encodeInto(body.slice(at,end),scratch);
       size+=written;at+=read
     }
     return size
   }
   if(body instanceof Blob)return body.size;
   if(body instanceof ArrayBuffer||ArrayBuffer.isView(body))return body.byteLength;
   // A Request stream or multipart body has no reliable size available
   // here. Leave the stream untouched for fetch.
 }
 function finish(response){
   pending--;
   if(!response?.ok)failed++;
   if(!response)return;
   responses++;
   if(timing)return;
   const length=response.headers?.get('content-length');
   if(response.body===null||response.status===204||response.status===304)measured++;
   else if(length!=null&&/^\d+$/.test(length)&&Number.isSafeInteger(Number(length))){
     received+=Number(length);measured++;
     window.adaLabHistory?.bytes('received',Number(length))
   }
 }
 window.fetch=function fetch(input,init){
   const result=original.apply(this,arguments);
   if(!api(input))return result;
   requests++;pending++;
   let size;
   try{size=bytes(init?.body??(input instanceof Request?input.body:null))}catch{}
   if(size==null)unknown++;
   else if(size){sent+=size;window.adaLabHistory?.bytes('sent',size)}
   result.then(finish,()=>finish());
   return result
 }
})();
