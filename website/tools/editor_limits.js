// Slider positions are not seconds. Keep exact seconds for short runs, then
// sample an exponential curve, rounding to useful times and merging repeats.
const automaticSearchLimit=10*60,maximumProofTime=10*60*60;
const searchTimes=Array.from({length:61},(_,i)=>i);
for(let i=1;i<=128;i++){
 const seconds=60*(maximumProofTime/60)**(i/128);
 const step=seconds<120?5:seconds<300?15:seconds<600?30:seconds<1200?60:
   seconds<1800?120:seconds<3600?300:seconds<7200?600:seconds<14400?900:1800;
 const value=Math.round(seconds/step)*step;
 if(value>searchTimes.at(-1))searchTimes.push(value)
}
function limitText(seconds,verbose=false){
 if(!seconds)return verbose?'Proof search off':'Off';
 const units=[[Math.floor(seconds/3600),'hour'],[Math.floor(seconds/60)%60,'minute'],[seconds%60,'second']];
 const parts=units.filter(([n])=>n);
 return parts.map(([n,unit])=>verbose?n+' '+unit+(n===1?'':'s'):
   n+(parts.length===1?' ':'')+unit[0]).join(verbose?' ':'')
}
function showLimit(){
 const description=limitText(store.proofSeconds,true);
 const duration=$('#duration');
 duration.textContent=limitText(store.proofSeconds);
 limit.setAttribute('aria-valuetext',description);
 duration.title=limit.title=description+'. Allow up to 10 hours for Find proof or Compute all proofs. Slide to zero to stop.';
 insertToggle.setAttribute('aria-checked',String(!!store.insertSteps))
}
function setSearchTime(seconds){
 store.proofSeconds=Math.max(0,Math.min(maximumProofTime,seconds));
 // Typing, automatic retries and individual steps retain their shorter limit.
 store.seconds=Math.min(automaticSearchLimit,store.proofSeconds);
 showLimit()
}
// Older workspaces store an exact time which might fall between stops.
// Keep that budget until the slider actually moves.
const savedTime=[store.proofSeconds,store.batchSeconds,store.seconds].find(Number.isInteger);
delete store.batchSeconds;
limit.max=searchTimes.length-1;
setSearchTime(savedTime??60);
limit.value=searchTimes.reduce((best,value,i)=>
 Math.abs(value-store.proofSeconds)<Math.abs(searchTimes[best]-store.proofSeconds)?i:best,0);
