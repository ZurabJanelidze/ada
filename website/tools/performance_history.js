// Five minutes of one-second buckets. Mark only real events, without a
// background sample timer, URLs, file names, request data or proof text.
(()=>{
 const bins=new Array(301);
 function bucket(s){
   const i=s%bins.length,prior=bins[i];
   if(prior?.s===s)return prior;
   if(prior?.s>s)return; // a late observer callback outside the window
   return bins[i]={s,busy:0,main:0,sent:0,received:0}
 }
 function work(key,from,to,n=1){
   // Split a task at second boundaries, including when two workers overlap.
   const last=Math.floor(to/1000);
   for(let s=Math.max(0,last-300,Math.floor(from/1000));s*1000<to;s++){
     const b=bucket(s);
     if(b)b[key]+=n*(Math.min(to,1000*(s+1))-Math.max(from,1000*s))
   }
 }
 function bytes(key,n){
   const b=bucket(Math.floor(performance.now()/1000));
   if(b)b[key]+=n
 }
 function series(now,since){
   const end=Math.floor(now/1000),points=[];
   for(let s=Math.max(Math.ceil(since/1000),end-300);s<end;s++){
     const b=bins[s%bins.length];
     const {busy=0,main=0,sent=0,received=0}=b?.s===s?b:{};
     points.push({at:1000*(s+1),cpu:Math.round((busy+main)/10),main:Math.round(main/10),sent,received})
   }
   return points
 }
 window.adaLabHistory=Object.freeze({work,bytes,series})
})();
