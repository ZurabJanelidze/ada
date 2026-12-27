// Run via tools/preview_test.py. Hold outbound proof work so that an engine
// change or Skip can be attributed to exactly one channel. Let the worker
// that advances to the final theorem actually search for its proof.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const states=()=>Array.from(document.querySelectorAll('#editor .proofBadge'),b=>b.dataset.state).join();
const stage=get('proofStage'),lens=get('proofLens'),logo=get('adaChatToggle');
const open=()=>!stage.hidden&&!stage.inert&&logo.dataset.search==='open';
async function checkFaces(...keys){
 assert(lens.querySelector('.lensProfile').hidden,'Large portrait obscures a team');
 const faces=Array.from(lens.querySelectorAll('.lensTrack .lensPortrait'));
 assert(faces.length===keys.length,'Missing stream portrait');
 await until(()=>faces.every(face=>face.complete),3500);
 for(const [i,face] of faces.entries()){
   const row=face.closest('.lensChoice'),r=face.getBoundingClientRect();
   assert(row.dataset.character===keys[i]&&face.naturalWidth===256&&face.naturalHeight===256&&r.width>0&&r.width<lens.offsetWidth*.09&&
     row.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),'Wrong portrait on stream '+(i+1));
 }
}
function seconds(i){
 const timer=lens.querySelector('.lensTrack[data-lane="'+i+'"] .lensElapsed');
 if(!timer?.getClientRects().length||getComputedStyle(timer).visibility==='hidden')return null;
 const value=timer.textContent.trim().match(/^(\d+(?:\.\d+)?)\s*s$/);
 return value?Number(value[1]):null
}
function set(id,value){
 const node=get(id);
 assert(node&&!node.disabled,'Unavailable control '+id);
 node.value=String(value);
 for(const type of ['input','change'])node.dispatchEvent(new Event(type,{bubbles:true}))
}
function press(node){
 const r=node.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 node.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX,clientY}));
 node.click();
 assert(open()&&!idle(),'Using '+node.id+' dismissed the search')
}
function reachable(node){
 if(!node||node.disabled)return false;
 const r=node.getBoundingClientRect();
 return r.width>0&&r.height>0&&node.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
}
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
const text=['Theory 1 (Channels).','Formulators 1.1. P(), Q(), R(), S(), T(), U(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if P(x) then R(x).','Axiom 1.5. For any x, if Q(x), R(x) then S(x).',
 'Axiom 1.6. For any x, if S(x) then T(x).','Axiom 1.7. For any x, if T(x) then U(x).',
 'Theorem 1.8. S(a).','Theorem 1.9. T(a).','Theorem 1.10. U(a).'].join('\n');
const files=new DataTransfer(),upload=get('upload');
files.items.add(new File([text],'Channels.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});
await until(()=>idle()&&states()==='missing,missing,missing');
set('limit',90);set('searchEngine','leo');
set('parallelSearches',3);set('sameProofSearches',2);set('streamEngine3','tess');

const post=Worker.prototype.postMessage,terminate=Worker.prototype.terminate;
const jobs=[],stopped=new Set(),alive=job=>!stopped.has(job.worker);
Worker.prototype.terminate=function(){
 stopped.add(this);return terminate.call(this)
};
Worker.prototype.postMessage=function(p,...args){
 if(p.probeAt!=null){
   jobs.push({worker:this,index:p.cooperate?.index,scope:p.provisionalLines?.join(),
     emit:data=>this.onmessage({data:{id:p.id,line:p.searchLines[0],...data}}),
     line:p.searchLines[0],engine:p.searchEngine,send:()=>post.call(this,p,...args)});
   return
 }
 return post.call(this,p,...args)
};
try{
 get('computeAllProofs').click();logo.click();
 await until(()=>open()&&jobs.length>=3,30000);
 const lead=jobs.find(j=>j.index===0),peer=jobs.find(j=>j.index===1),ahead=jobs.find(j=>j.index==null);
 assert(jobs.length===3&&lead?.engine==='leo'&&peer?.engine==='leo'&&ahead?.engine==='tess'&&
   lead.line===peer.line&&ahead.scope==='9','Wrong initial channel assignments');
 // The offscreen browser can pause the opening zoom while workers
 // are held. Test the controls at their final displayed positions.
 for(const node of [stage,lens])for(const animation of node.getAnimations())animation.finish();
 await until(()=>[1,2,3].every(i=>reachable(get('lensEngine'+i))&&reachable(get('lensSkip'+i))),4000);
 await checkFaces('leo','leo','tess');
 for(const i of [1,2,3]){
   const picker=get('lensEngine'+i);
   assert(picker.value===(i===3?'tess':'leo')&&['leo','anna','cole','lisa','jake','iris','tess'].every(key=>
     Array.from(picker.options).some(option=>option.value===key)),'Missing engine choice on channel '+i)
 }
 // Start the held assignments at different times. Durations must belong
 // to the active workers even while the batch clock continues throughout.
 const start=job=>job.emit({kind:'search',seconds:40});
 start(lead);
 await until(()=>seconds(1)>=.6,3500);
 start(peer);start(ahead);
 await until(()=>seconds(2)>=.2&&seconds(3)>=.2,3500);
 const initial=[1,2,3].map(seconds);
 assert(initial[0]>=Math.max(initial[1],initial[2])+.3,'Shared elapsed time '+initial);
 lead.emit({kind:'search-sample',expression:'[S[a]]'});
 await until(()=>seconds(1)>initial[0],2500);
 assert(seconds(1)>=seconds(2)+.3,'A sample restarted the channel clock');
 press(lens);
 press(get('lensEngine2'));set('lensEngine2','iris');
 await until(()=>jobs.length>=4,20000);
 const replacement=jobs[3];
 await checkFaces('leo','iris','tess');
 assert(open()&&jobs.length===4&&replacement.index===1&&replacement.engine==='iris'&&
   replacement.line===peer.line&&!alive(peer)&&alive(lead)&&alive(ahead),
   'Changing a team engine affected other channels or changed the target');
 assert(!seconds(2)&&seconds(1)>=initial[0]&&seconds(3)>=initial[2],
   'Replacing an engine carried over a timer or reset an unrelated search');

 press(get('lensEngine3'));set('lensEngine3','lisa');
 await until(()=>jobs.length>=5,20000);
 const retry=jobs[4];
 await checkFaces('leo','iris','lisa');
 assert(open()&&jobs.length===5&&retry.index==null&&retry.engine==='lisa'&&
   retry.line===ahead.line&&retry.scope===ahead.scope&&!alive(ahead)&&alive(lead)&&alive(replacement),
   'Changing a look-ahead engine abandoned its target or interrupted the team');

 press(get('lensSkip3'));
 await until(()=>jobs.length>=6,20000);
 const next=jobs[5];
 assert(open()&&jobs.length===6&&next.index==null&&next.engine==='lisa'&&next.line!==ahead.line&&next.scope==='9,10'&&
   !alive(retry)&&alive(lead)&&alive(replacement),'Skip did not move just the helper to theorem 1.10');
 press(get('lensSkip2'));
 await until(()=>!alive(replacement));
 assert(open()&&jobs.length===6&&alive(lead)&&alive(next)&&states()==='missing,missing,missing',
   'Skipping one team member disturbed the rest of the batch');

 const beforeClose=seconds(1);
 stage.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:2,clientY:2}));
 await Promise.all([until(()=>stage.hidden,3000),wait(450)]);
 assert(!idle()&&alive(lead)&&alive(next),'Outside dismissal stopped the search');
 logo.click();await until(open);
 assert(seconds(1)>=beforeClose+.3&&!seconds(3),'Reopening lost elapsed time or a new goal inherited it');
 next.send();
 await until(()=>states()==='missing,missing,dependent'||idle(),20000);
 assert(open()&&alive(lead)&&jobs.length===6&&states()==='missing,missing,dependent',
   'The new target failed to produce a pending proof or a skipped task restarted');
 get('stopCompute').click();await until(idle);
 assert(jobs.every(j=>!alive(j))&&states()==='missing,missing,dependent',
   'Stop leaked a channel or discarded the pending proof');
 return {changed:[replacement.engine,retry.engine],advanced:[ahead.line,next.line],states:states()}
}catch(error){
 console.error(JSON.stringify({states:states(),open:open(),toast:get('toast').textContent,
   jobs:jobs.map(j=>[j.index,j.engine,j.line,j.scope,alive(j)])}));
 throw error
}finally{Worker.prototype.postMessage=post;Worker.prototype.terminate=terminate}
