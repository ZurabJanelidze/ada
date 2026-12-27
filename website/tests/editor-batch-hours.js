// Run with tools/preview_test.py. Use the real search engine on tiny goals.
// Advance only the editor's clock to exercise the full overnight countdown.
const id=s=>document.getElementById(s),idle=()=>id('stopCompute').disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>document.querySelector('.cm-content')&&idle());
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const limit=id('limit'),output=id('duration');
const move=(p,save=true)=>{
 limit.value=String(p);
 limit.dispatchEvent(new Event('input',{bubbles:true}));
 if(save)limit.dispatchEvent(new Event('change',{bubbles:true}))
};
const seconds=()=>{
 const label=limit.getAttribute('aria-valuetext').split(' for ')[0];
 return Array.from(label.matchAll(/(\d+) (hour|minute|second)/g))
   .reduce((s,[,n,u])=>s+Number(n)*({hour:3600,minute:60,second:1})[u],0)
};
const stops=[];
for(let p=0;p<=+limit.max;p++){
 move(p,false);
 const s=seconds();
 assert(p<=60?s===p:s>stops.at(-1),'Invalid stop '+p+' at '+s);
 stops.push(s)
}
assert(stops.at(-1)===36000&&output.value==='10 h','Wrong maximum '+output.value);
assert([120,300,600,1800,3600,7200,18000].every(n=>stops.includes(n)),'Missing useful durations');
assert(document.querySelector('#proofTime label').textContent==='Proof search time','Time label must cover individual and batch searches');
move(limit.max);
const prefs=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
assert(prefs.proofSeconds===36000&&prefs.seconds===600,'Saved positions instead of durations');
const transfer=new DataTransfer(),input=id('upload');
transfer.items.add(new File([[
 'Theory 1 (Time).','Formulators 1.1. P(), Q(), a, b, c.',
 'Axiom 1.2. For any x, P(x).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Theorem 1.4. Q(a).','Theorem 1.5. Q(b).','Theorem 1.6. Q(c).'
].join('\n')],'Hours.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});await until(idle);
const post=Worker.prototype.postMessage,now=performance.now.bind(performance);
const schedule=window.setTimeout,requests=[],events=[],workers=new Set();
let delay=0,resume,hold=true,alarm;
window.setTimeout=function(fn,ms,...args){
 if(ms>35990000&&ms<=36000000)alarm=fn;
 return schedule.call(this,fn,ms,...args)
};
performance.now=()=>now()+delay;
Worker.prototype.postMessage=function(p,...args){
 if(!workers.has(this)){
   workers.add(this);
   this.addEventListener('message',({data})=>{
     if(data.kind==='search'&&data.seconds>0)events.push(data.seconds)
   })
 }
 // Hold delivery after the first worker starts a one-hour Find proof.
 // Changing the slider must restart just that goal with the new allowance.
 if(!p.batchPartial&&p.searchLines?.length&&p.seconds===3600){
   const receive=this.onmessage;
   let started=false;
   this.onmessage=e=>{
     if(!started)receive.call(this,e);
     if(e.data.kind==='search'&&e.data.seconds>0)started=true
   }
 }
 if(p.batchPartial&&p.searchLines?.length&&typeof p.id==='number'){
   requests.push(p.seconds);
   if(hold){hold=false;resume=()=>post.call(this,p,...args);return}
 }
 return post.call(this,p,...args)
};
try{
 move(stops.indexOf(3600));
 document.querySelector('#editor .proofBadge[data-line="5"]').click();
 await until(()=>events.length);
 assert(events[0]===3600&&!idle()&&/1:00:00|0:59:5/.test(id('timeLeft').textContent),'Individual countdown '+events);
 move(limit.max);
 await until(()=>events.length>=2&&idle());
 assert(events.length===2&&events[1]===36000,'Restarted single-proof limit '+events);
 assert(document.querySelectorAll('.proofBadge[data-state="confirmed"]').length===1,'Changing a single search started a batch');
 id('computeAllProofs').click();await until(()=>resume);
 assert(requests[0]>35990&&requests[0]<=36000&&alarm,'Not given 10 hours '+requests);
 move(stops.indexOf(3600));
 await until(()=>/1:00:00|0:59:5/.test(id('timeLeft').textContent));
 move(limit.max);
 delay=9*3600000;
 await until(()=>/9:00:0/.test(id('timing').textContent));
 const remaining=id('timeLeft').textContent;
 assert(!idle()&&/1:00:00|0:59:5/.test(remaining),'Incorrect time after 9h '+remaining);
 resume();await until(idle);
 assert(events[2]>35990&&requests[1]>3590&&requests[1]<=3600,'Lost shared budget '+JSON.stringify({events,requests}));
 assert(document.querySelectorAll('.proofBadge[data-state="confirmed"]').length===3,'Unconfirmed proof');
 id('deleteProofs').click();
 await until(()=>id('keepNoProofs')&&!id('keepNoProofs').disabled,30000);
 id('keepNoProofs').click();id('confirmDeleteProofs').click();await until(idle);
 hold=true;resume=null;alarm=null;id('computeAllProofs').click();await until(()=>resume&&alarm);
 delay+=36001000;alarm();await until(idle);
 assert(id('checkStatus').textContent.includes('Batch time limit reached (10 h)'),id('checkStatus').textContent);
 return {positions:stops.length,events,requests,remaining,expired:true}
}finally{
 performance.now=now;window.setTimeout=schedule;Worker.prototype.postMessage=post
}
