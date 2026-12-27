// The worker sends occasional expressions, never proof state. Build the
// picture on demand. Only compositor animations run between samples.
function proofEngineName(key){return key==='tess'?'Tess':key==='iris'?'Iris':key==='jake'?'Jake':key==='lisa'?'Lisa':key==='cole'?'Cole':key==='anna'?'Anna':'Leo'}
const proofLens=(()=>{
 const stage=$('#proofStage'),lens=$('#proofLens'),find=selector=>lens.querySelector(selector);
 const trail=find('.lensTrail'),front=find('.lensFocus'),space=find('.lensSpace');
 const parallel=$('#lensParallel');
 const counts=$('#lensTotals');
 const counters=Array.from(counts.querySelectorAll('b'));
 const exact=new Intl.NumberFormat('en');
 const compact=new Intl.NumberFormat('en',{notation:'compact',maximumSignificantDigits:3});
 // The controller supplies cumulative counts after selecting proofs. A
 // worker's success flash alone says nothing about which proof was kept.
 function totals(found=0,shortened=0,steps=0,saved=0){
   if(!session)return;
   session.hasTotals=false;
   for(const [i,n] of [found,shortened,steps,saved].entries()){
     const value=Number.isSafeInteger(n)&&n>=0?n:0;
     if(value)session.hasTotals=true;
     const field=counters[i],label=field.parentElement;
     if(field.dataset.count===String(value))continue;
     const full=exact.format(value);
     field.dataset.count=String(value);
     field.textContent=value>=1000000?compact.format(value):full;
     const description=full+' '+label.title.toLowerCase();
     label.setAttribute('aria-label',description);
     field.title=description
   }
 }
 const crest=find('.lensCrest'),crystal=find('.lensCrystal'),profile=find('.lensProfile'),mentor=find('.lensMentor');
 // Hosted portraits load only when a stream appears. The standalone
 // builder supplies the same small images without profile links.
 const embeddedPortraits=null;
 function portrait(key){
   const image=document.createElement('img');
   image.className='lensPortrait';image.alt='';image.draggable=false;
   image.src=embeddedPortraits?embeddedPortraits[key]:'../assets/portraits/'+key+'-sm.webp';
   return image
 }
 function showProfile(link,key){
   link.hidden=!key;
   if(!key||link.dataset.character===key)return;
   link.dataset.character=key;
   link.replaceChildren(portrait(key));
   if(!embeddedPortraits){
     link.href='../team.html#'+key;link.target='_blank';link.rel='noopener';
     link.title=key==='milo'?'Milo suggestions on · Meet Milo':'Meet '+characterName(key);
     link.setAttribute('aria-label',link.title)
   }
 }
 const reduced=matchMedia('(prefers-reduced-motion:reduce)');
 let session=null,open=false,painted=false,release,pending;
 function signal(){
   $('#adaChatToggle')?.dispatchEvent(new CustomEvent('ada:search-display',{
     detail:session?(open?'open':'active'):null
   }))
 }
 // Results arriving together prolong a single glow on the rim. Each
 // successful search also lights its own stamp independently.
 const flashes=new WeakMap();
 function glow(node){
   if(!node)return;
   clearTimeout(flashes.get(node));
   node.classList.add('lensFound');
   flashes.set(node,setTimeout(()=>node.classList.remove('lensFound'),165))
 }
 function found(id=1){
   if(document.hidden)return;
   const node=open?lens:$('#adaChatToggle');
   if(!node)return;
   if(!node.querySelector('.lensFlash')){
     const light=document.createElement('span');
     light.className='lensFlash';light.setAttribute('aria-hidden','true');
     node.append(light)
   }
   glow(node);
   if(open){
     glow(session?.streams.get(id)?.track);
     glow(crest)
   }
 }
 // Paint the sky once. The browser moves the layers using transforms and
 // opacity, with no search callback, animation loop or per-frame canvas work.
 function backdrop(){
   if(painted)return;
   painted=true;
   let seed=45;
   const rand=()=>((seed=seed*16807%2147483647)/2147483647);
   function sheet(name,w,h){
     const canvas=document.createElement('canvas');
     canvas.className=name;canvas.width=w;canvas.height=h;space.append(canvas);
     const c=canvas.getContext('2d');
     if(c){c.translate(w/2,h/2);c.scale(w/1000,w/1000)}
     return c
   }
   for(let j=0;j<3;j++){
     const c=sheet('lensStars stars'+j,800,800);
     if(!c)continue;
     for(let i=0;i<440;i++){
       const a=rand()*2*Math.PI,r=Math.sqrt(rand())*625;
       const x=r*Math.cos(a),y=r*Math.sin(a),size=.65+rand()**4*1.72;
       const color=['#fff','#d5bcff','#84ebff','#ffbce9'][i%4];
       c.fillStyle=c.strokeStyle=color;
       c.globalAlpha=.36+rand()*.62;
       c.beginPath();c.arc(x,y,size,0,Math.PI*2);c.fill();
       if(i%43===0){
         c.beginPath();c.moveTo(x-5,y);c.lineTo(x-1,y-1);c.lineTo(x,y-8);c.lineTo(x+1,y-1);
         c.lineTo(x+5,y);c.lineTo(x+1,y+1);c.lineTo(x,y+8);c.lineTo(x-1,y+1);c.fill()
       }else if(i%4===0){
         const k=1-(.012+rand()**3*.079)*(1+j*.3);
         c.globalAlpha*=.49;c.lineWidth=size;
         c.beginPath();c.moveTo(x,y);c.lineTo(x*k,y*k);c.stroke()
       }
     }
   }
   for(let j=0;j<2;j++){
     const c=sheet('lensWaves waves'+j,1100,396);
     if(!c)continue;
     const glow=c.createLinearGradient(-460,0,460,0);
     for(const [at,color] of [[0,'#ff67ca'],[.14,'#ff94ea'],[.38,'#885aff'],[.55,'#9549dd'],[.8,'#4496ff'],[1,'#72ffff']])glow.addColorStop(at,color);
     c.strokeStyle=glow;
     const dy=j===1?1:-1;
     for(let i=0;i<28;i++){
       const t=i/27;
       c.globalAlpha=i%7===0 ? .66 : .23;
       c.lineWidth=i%7===0?1.15:.74;
       c.beginPath();
       c.moveTo(-510,-35+60*t);
       c.bezierCurveTo(-320,dy*(280-130*t),-270,dy*(-185+150*t),0,dy*(-42+72*t));
       c.bezierCurveTo(205,dy*(115-240*t),335,dy*(-290+170*t),510,45-60*t);
       c.stroke();
       c.rotate(.0017)
     }
   }
   const c=find('.lensDial').getContext('2d');
   if(!c)return;
   c.translate(600,600);c.scale(1.2,1.2);
   c.strokeStyle='#c3b6ff';c.lineWidth=1;
   for(let i=0;i<240;i++){
     c.rotate(Math.PI/120);c.globalAlpha=i%10 ? .33 : .8;
     c.beginPath();c.moveTo(0,482);c.lineTo(0,i%10?478:469);c.stroke()
   }
   c.globalAlpha=.26;
   for(const r of [466,485]){c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.stroke()}
   // A pair of luminous scales follows the rim, outside the live controls.
   c.lineCap='round';c.globalAlpha=.9;
   for(const side of [-1,1]){
     c.save();c.scale(side,1);
     c.strokeStyle=c.shadowColor=side<0?'#ff74cf':'#59eaff';
     c.shadowBlur=9;
     for(const [start,end,width] of [[39,58,3],[60,64,3],[66,67,3],[118,134,2],[137,141,2]]){
       c.lineWidth=width;c.beginPath();
       c.arc(0,0,487,(start-90)*Math.PI/180,(end-90)*Math.PI/180);
       c.stroke()
     }
     c.restore()
   }
 }

 // Each lane owns one complete expression and one independent animation.
 // The only input is a bounded history of samples from this worker task.
 // Row, type size, speed per second and initial distance from the right,
 // all as percentages of the dial. Fill the three depths together.
 const lanes=[
   [50,4.5,38,22], [34.35,3.05,29,43], [63.85,3.15,31,17],
   [27.6,1.54,18,52], [58.5,2.25,23,63], [73.1,2,21,35],
   [41.6,2.45,26,19], [29.6,1.67,20,24], [66.75,1.5,17,65],
   [46.15,1.9,22,52], [53.9,1.8,19,28], [37.2,1.6,16,68],
   [60.9,1.5,18.5,40], [31.55,1.5,16.5,62], [70.8,1.5,17.5,22],
   [75.35,1.52,18,56], [44,1.52,16,32], [56.05,1.55,17,49],
   [39.15,1.52,16.5,46], [68.8,1.6,18,39]
 ];
 const flights=new Map();
 function removeFlight(lane){
   const item=flights.get(lane);
   if(!item)return;
   if(item.motion){item.motion.onfinish=null;item.motion.cancel()}
   item.node.remove();flights.delete(lane)
 }
 function stopFlights(){
   clearTimeout(pending);pending=null;
   for(const lane of flights.keys())removeFlight(lane);
   trail.replaceChildren()
 }
 // Keep display state with the actual assignment, even when a slider
 // moves an active search to another row or the lens is closed.
 const phases=new WeakMap(),solo=find('.lensSolo'),soloControls=$('#lensSoloControls');
 // Time the worker's search events, independently of the batch clock.
 // A team can reuse a worker for a different goal, or run several rounds
 // on the same goal. Count only time spent searching between those rounds.
 const channelTimes=new WeakMap();
 function search(work,message,teamId){
   if(!message.seconds){activity(work,'Finishing search');return}
   const prior=channelTimes.get(work);
   if(prior?.started!=null&&prior.teamId===teamId)return;
   const elapsed=teamId!=null&&prior?.teamId===teamId?prior.elapsed:0;
   channelTimes.set(work,{teamId,elapsed,started:performance.now()});
   activity(work,'Searching for a proof',true)
 }
 function activity(work,text,inSearch=false){
   if(!work||phases.get(work)===text)return;
   const clock=channelTimes.get(work);
   if(!inSearch&&clock?.started!=null){
     clock.elapsed+=performance.now()-clock.started;
     clock.started=null
   }
   phases.set(work,text);
   if(!session)return;
   const parallel=session.streams.size>1;
   if(work===running&&keyFor(work)===session.key){
     session.work=work;
     if(work.laneEngine&&!work.team)session.engine=work.laneEngine
   }
   const affected=Array.from(session.streams.values()).find(s=>s.work===work);
   if(parallel&&!affected)return;
   if(!parallel&&work!==(soloStream()?.work||session.work))return;
   if(affected)affected.text=null;
   if(!parallel||affected.id===1)session.history.length=0;
   if(parallel)removeFlight(affected.id);
   else stopFlights();
   if(open&&!document.hidden){
     readout();
     fill(true)
   }
 }
 function description(work){
   return phases.get(work)||(session.definition?'Preparing definition':
     session.checking?'Checking proof':'Preparing search')
 }
 // In a batch the lead can already be checking a proof while other
 // workers are still searching. Keep each helper's own assignment.
 function character(stream){
   const work=stream?.work||session.work;
   if(work===session.work&&(session.checking||session.definition)||
       (session.comparison||work===session.work)&&phases.get(work)?.startsWith('Checking '))return 'ada';
   if(session.comparison&&stream?.engine)return stream.engine;
   return work?.laneEngine||stream?.engine||session.engine
 }
 function characterName(key){return key==='ada'?'ADA':proofEngineName(key)}
 // The native picker handles the option list, including keyboard and
 // touch selection. A separate face keeps the goal and engine legible.
 function makeControls(host,id,work,engine,label){
   const picker=document.createElement('select'),skip=document.createElement('button');
   const choice=document.createElement('div'),name=document.createElement('span');
   choice.className='lensChoice';choice.dataset.engine=engine;
   if(host===soloControls)choice.dataset.character=engine;
   const stamp=document.createElement('span');stamp.className='lensStamp';
   name.className='lensName';name.textContent=proofEngineName(engine);
   stamp.append(name);
   if(host!==soloControls){
     const goal=document.createElement('span');
     goal.className='lensGoal';goal.textContent=label||'#'+id;
     stamp.append(goal)
   }
   const goal=label?' · '+label:'';
   picker.id='lensEngine'+id;picker.className='lensEnginePicker';
   picker.setAttribute('aria-label','Engine for stream '+id+goal);
   picker.title='Switch engine on this proof with the time left';
   for(const option of $('#searchEngine').options)picker.add(option.cloneNode(true));
   picker.value=engine;
   picker.onchange=()=>{
     if(picker.value===engine)return;
     changeSearchChannel(id,work,picker.value);
     acknowledge('Stream '+id+' · '+proofEngineName(picker.value))
   };
   skip.type='button';skip.id='lensSkip'+id;skip.className='lensSkip';
   skip.append('Skip');
   skip.title='Skip this search on stream '+id;
   skip.setAttribute('aria-label',skip.title+goal);
   skip.onclick=()=>{
     changeSearchChannel(id,work,null);
     acknowledge('Stream '+id+' skipped')
   };
   const elapsed=document.createElement('span');
   elapsed.className='lensElapsed';
   elapsed.setAttribute('role','timer');
   elapsed.setAttribute('aria-label','Search time on stream '+id+goal);
   elapsed.title='Seconds spent searching on this stream';
   choice.append(stamp,picker);
   host.append(choice,elapsed,skip);
   return {picker,elapsed,skip,work,choice,stamp,name}
 }
 function displayCharacter(controls,key){
   if(controls.choice.dataset.character===key)return;
   controls.choice.dataset.character=key;
   controls.name.textContent=characterName(key);
   controls.stamp.querySelector('.lensPortrait')?.remove();
   controls.stamp.prepend(portrait(key))
 }
 function displayElapsed(controls,now){
   if(!controls)return;
   const clock=channelTimes.get(controls.work);
   let value='';
   if(clock?.started!=null){
     const seconds=(clock.elapsed+now-clock.started)/1000;
     value=(seconds<100?seconds.toFixed(1):Math.floor(seconds))+'\u00a0s'
   }
   if(controls.elapsed.textContent!==value)controls.elapsed.textContent=value
 }
 function acknowledge(text){
   if(!open||!session)return;
   const current=session;
   current.notice=text;
   clearTimeout(current.noticeTimer);
   current.noticeTimer=setTimeout(()=>{
     if(session!==current)return;
     current.notice='';
     if(open)readout()
   },1400);
   readout()
 }
 function canChange(work){
   if(session.comparison||!work||work.skipped||work.failed)return false;
   if(work!==running)return true;
   return findingProof(work)&&!directDefinition(work)&&
     !['Checking proposed proof','Finishing search','Restarting search','Skipping proof'].includes(phases.get(work))
 }
 // A comparison may leave just one engine, with its original stream ID.
 function soloStream(){return session.streams.values().next().value}
 function showSolo(){
   const stream=soloStream(),work=stream?.work||session.work;
   solo.hidden=flights.size>0;
   if(!solo.hidden)solo.textContent=description(work);
   const controllable=!parallel.hidden&&work&&canChange(work)&&
     (work===running||running?.team?.pool[0]===work);
   soloControls.hidden=!controllable;
   if(!controllable){
     soloControls.replaceChildren();session.controls=null;return
   }
   if(session.controls?.work!==work){
     soloControls.replaceChildren();
     session.controls=makeControls(soloControls,1,work,stream?.engine||work.laneEngine||
       streamEngine(1,session.defaultEngine),session.reference)
   }
   displayElapsed(session.controls,performance.now())
 }
 // One row per parallel search. Keep surviving rows moving at their
 // current positions while the slider changes or another goal completes.
 function setLanes(labels){
   if(!session)return;
   const prior=session.streams,streams=new Map();
   for(const {id,label,engine,work} of labels){
     const stream=prior.get(id)||{id};
     if(stream.work!==work||stream.label!==label||stream.engine!==engine){
       stream.track?.remove();
       stream.work=work;
       if(prior.size>1)removeFlight(id);
       if((id===1&&prior.has(id))||(prior.size===1&&labels.length===1)){
         session.history.length=0;
         if(prior.size===1)stopFlights()
       }
       stream.label=label;
       stream.engine=engine;
       if(id===1&&engine)session.engine=engine;
       stream.text=id===1?session.history[0]:null
     }
     streams.set(id,stream)
   }
   session.streams=streams;
   if((streams.size>1)!==(prior.size>1)){
     stopFlights();
     session.history.length=0;
     if(streams.size>1){
       solo.hidden=soloControls.hidden=true;
       soloControls.replaceChildren();session.controls=null
     }
   }
   else if(prior.size>1)for(const [id,stream] of prior)if(!streams.has(id)){
     removeFlight(id);stream.track?.remove()
   }
   if(streams.size<2&&prior.size<2){
     if(open&&!document.hidden){readout();showSolo()}
     return
   }
   let i=0;
   for(const stream of streams.values()){
     const offset=(i++-(streams.size-1)/2)*Math.min(13,42/Math.max(1,streams.size-1));
     // Reserve a little more room above the rows for the heading on phones.
     stream.row=51.3+offset;
     stream.edge=50-Math.sqrt(43*43-(stream.row-50)**2)
   }
   if(open&&!document.hidden){readout();fill(true)}
 }
 function fillStreams(seed){
   const now=performance.now();
   for(const [id,stream] of session.streams){
     if(!stream.track?.isConnected){
       const track=stream.track=document.createElement('div');
       track.className='lensTrack';track.dataset.lane=id;
       stream.path=document.createElement('div');stream.path.className='lensPath';
       stream.status=document.createElement('span');stream.status.className='lensActivity';
       stream.path.append(stream.status);
       track.append(stream.path);
       // DOM order matches the displayed order even after replacing one worker.
       const next=Array.from(trail.children).find(n=>Number(n.dataset.lane)>id);
       trail.insertBefore(track,next||null);
       stream.controls=makeControls(track,id,stream.work,stream.engine,stream.label)
     }
     displayElapsed(stream.controls,now);
     displayCharacter(stream.controls,character(stream));
     stream.track.dataset.engine=stream.engine||'';
     const enabled=canChange(stream.work);
     stream.controls.picker.disabled=stream.controls.skip.disabled=!enabled;
     stream.track.classList.toggle('lensLocked',!enabled);
     const status=description(stream.work);
     if(stream.status.textContent!==status)stream.status.textContent=status;
     stream.track.classList.toggle('lensPaused',!!(stream.work?.skipped||stream.work?.failed));
     stream.track.style.top=stream.row+'%';
     stream.track.style.setProperty('--edge',stream.edge+'cqw');
     const flight=flights.get(id);
     if(flight&&(reduced.matches||!trail.animate)&&flight.text!==stream.text)removeFlight(id);
     if(stream.text&&!flights.has(id))fly(stream.text,id,seed?30+(id%4)*10:0,stream);
     stream.status.hidden=flights.has(id)
   }
 }
 function light(node,motion,on){
   node.classList.toggle('lit',on);
   if(!motion)return;
   // Changing the playback rate preserves the current position.
   const rate=on ? .1 : 1;
   if(motion.updatePlaybackRate)motion.updatePlaybackRate(rate);
   else motion.playbackRate=rate
 }
 function fly(text,lane,offset,stream){
   const depth=stream?lane-1:lane;
   const [row,type,speed]=lanes[depth],size=stream?Math.max(2.35,type):type;
   const node=document.createElement('div');
   node.className='lensFormula';
   if(stream)node.dataset.lane=lane;
   node.dataset.depth=size>4?'near':size>=2.4?'middle':'far';
   node.style.setProperty('--row',stream?'50%':row+'%');
   node.style.setProperty('--size',size+'cqw');
   const pink=[1,4,5,7,9,12,14,16,19].includes(depth);
   node.style.setProperty('--ink',pink?'#ffb3e9':'#a2f3ff');
   node.style.setProperty('--glow',pink?'#df47b982':'#59aeff87');
   // Colour punctuation on the nearest line without interpreting markup.
   // Keep very long expressions as one text node so punctuation-heavy
   // formulas do not allocate thousands of independent DOM elements.
   if(!depth&&text.length<=512){
     for(const token of text.split(/([\[\]]+|:+)/)){
       if(!token)continue;
       if(/^[\[\]:]/.test(token)){
         const mark=document.createElement(token[0]===':'?'b':'i');
         mark.textContent=token;node.append(mark)
       }else node.append(token)
     }
   }else node.textContent=text;
   (stream?.path||trail).append(node);
   const item={text,node};
   flights.set(lane,item);
   if(reduced.matches||!node.animate){
     node.style.left='50%';node.style.transform='translate(-50%,-50%)';
     node.style.maxWidth='82%';node.style.overflowX='auto';node.style.scrollbarWidth='none'
   }else{
     // Use container units so rescaling the window never needs a frame loop.
     // Estimate the duration from the monospaced width, not a layout read.
     const width=size*.56*text.length;
     // Include the timer gutter in the distance across the visible path.
     const distance=stream?100-2*stream.edge-(stream.controls.elapsed.textContent?48.5:38):100;
     const duration=1000*(distance+width)/speed;
     const motion=item.motion=node.animate([
       {transform:'translate3d('+distance+'cqw,-50%,0)'},
       {transform:'translate3d(-100%,-50%,0)'}
     ],{duration,easing:'linear',fill:'both'});
     if(offset)motion.currentTime=duration*Math.min(distance*.85,offset*distance/100+width/2)/(distance+width);
     motion.onfinish=()=>{
       if(flights.get(lane)!==item)return;
       flights.delete(lane);node.remove();
       // Show what the worker is doing after the last sample scrolls by.
       // A finished sample must not loop while a worker is waiting.
       if(stream&&stream.text===text)stream.text=null;
       if(session&&(!stream||lane===1)){
         const index=session.history.indexOf(text);
         if(index!==-1)session.history.splice(index,1)
       }
       fill()
     }
   }
   node.addEventListener('pointerenter',e=>{
     if(e.pointerType!=='touch')light(node,item.motion,true)
   });
   for(const type of ['pointerleave','pointercancel'])
     node.addEventListener(type,()=>light(node,item.motion,false))
 }
 function fill(seed=false){
   pending=null;
   if(!open||document.hidden||!session)return;
   if(session.streams.size>1){
     solo.hidden=soloControls.hidden=true;
     return fillStreams(seed)
   }
   const recent=session.history;
   const visible=new Set(Array.from(flights.values(),item=>item.text));
   if(reduced.matches||!trail.animate){
     // Keep the nearest row current without scrolling when motion is off.
     for(const [i,{node,text}] of flights){
       if(text!==recent[i]){node.remove();flights.delete(i)}
     }
     for(let i=0;i<Math.min(lanes.length,recent.length);i++)
       if(!flights.has(i))fly(recent[i],i,0);
     showSolo();return
   }
   for(let i=0;i<lanes.length;i++){
     if(flights.has(i))continue;
     const text=recent.find(value=>!visible.has(value));
     if(!text)break;
     // Seed each new row in view, even when the first samples arrive
     // after opening. Replacements then enter naturally from the rim.
     fly(text,i,seed?lanes[i][3]:0);
     visible.add(text)
   }
   showSolo()
 }
 function sample(text,id=1){
   if(!session||typeof text!=='string'||!text)return;
   const stream=session.streams.get(id);
   if(id!==1&&(!stream||stream.text===text))return;
   if(stream)stream.text=text;
   if(id===1||session.streams.size===1){
     // Keep this worker's history ready when the slider returns to one.
     const recent=session.history;
     if(recent[0]===text)return;
     const prior=recent.indexOf(text);
     if(prior!==-1)recent.splice(prior,1);
     recent.unshift(text);
     if(recent.length>2*lanes.length)recent.pop()
   }
   if(!open||document.hidden)return;
   if(reduced.matches||!trail.animate){
     if(!pending)pending=setTimeout(fill,600)
   }else if(session.streams.size>1?!flights.has(id):flights.size<lanes.length)fill(true)
 }
 function checked(text){
   if(!running||running.discovery)return;
   // Background edits do not take over chat simply for parsing a line.
   if(!session&&running.proofTotal&&$('#adaChat')?.hidden!==false)checking(running);
   if(session?.key===keyFor(running))sample(text)
 }
 function readout(){
   const parallel=session.streams.size>1;
   const active=Array.from(session.streams.values()).filter(s=>!s.work?.skipped&&!s.work?.failed);
   const people=parallel?active.map(character):[character(soloStream())];
   const key=people.length===1?people[0]:null;
   const heading=find('h2'),title=new Set(people).size===1?characterName(people[0]):'Team';
   crystal.style.display=key?'none':'';
   showProfile(profile,key);
   showProfile(mentor,session.milo&&people.some(person=>person!=='ada'&&person!=='tess')?'milo':null);
   if(heading.textContent!==title)heading.textContent=title;
   const kicker=find('.lensKicker');
   kicker.classList.toggle('lensNotice',!!session.notice);
   kicker.textContent=session.notice||(parallel?(active.length===1?'1 active search':
     active.length+(running?.team&&session.streams.size===running.team.pool.length?' searches together':' parallel searches')):
     session.definition?'Introduction by equality':
     key==='ada'?'Live proof check':'Live proof search');
   find('.lensReference').textContent=session.reference;
   find('.lensPhase').textContent=session.phase;
   find('.lensSeconds').textContent=session.seconds;
   front.textContent=session.progress||''
 }
 function tick(phase,seconds){
   if(!session||!phase)return;
   session.phase=phase;session.seconds=session.batch&&seconds?'Batch '+seconds:seconds;
   if(open&&!document.hidden){
     const status=find('.lensPhase');
     if(status.textContent!==phase)status.textContent=phase;
     find('.lensSeconds').textContent=session.seconds;
     // Share the editor's existing refresh tick. Reopening also paints
     // immediately from the original start times, even after a hidden tab.
     const now=performance.now();
     if(session.streams.size>1){
       for(const stream of session.streams.values())displayElapsed(stream.controls,now)
     }else displayElapsed(session.controls,now)
   }
 }
 function show(){
   if(!session||open)return;
   clearTimeout(release);
   const box=$('#adaChatToggle').getBoundingClientRect();
   lens.style.setProperty('--lx',(box.left+box.width/2-innerWidth/2)+'px');
   lens.style.setProperty('--ly',(box.top+box.height/2-innerHeight/2)+'px');
   stage.className='lensEntering';stage.hidden=false;
   stage.removeAttribute('inert');
   open=true;signal();readout();fill(true);
   void lens.offsetWidth;
   stage.className='lensVisible';
   lens.focus({preventScroll:true});
   backdrop()
 }
 function retire(){
   stage.hidden=true;stage.className='';
   stopFlights();front.replaceChildren();soloControls.replaceChildren();
   if(session)session.controls=null
 }
 function close(summary=false){
   if(!open)return;
   open=false;signal();
   for(const {node,motion} of flights.values())if(node.classList.contains('lit'))light(node,motion,false);
   if(stage.contains(document.activeElement))$('#adaChatToggle')?.focus({preventScroll:true});
   clearTimeout(pending);pending=null;
   // Keep the selected totals readable for the final second. All controls
   // return to the editor immediately, including while the lens fades.
   stage.setAttribute('inert','');
   function fade(){
     stage.className='';
     release=setTimeout(retire,reduced.matches?150:510)
   }
   if(summary){
     stage.className='lensSummary';
     release=setTimeout(fade,900)
   }else fade()
 }
 reduced.addEventListener('change',()=>{
   if(open){stopFlights();fill(true)}
 });

 document.addEventListener('ada:search-toggle',()=>open?close():show());
 document.addEventListener('pointerdown',e=>{
   if(open&&!lens.contains(e.target)&&!parallel.contains(e.target)&&!e.target.closest('#adaChatToggle'))close()
 },true);
 document.addEventListener('keydown',e=>{
   if(open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
 },true);
 document.addEventListener('visibilitychange',()=>{
   if(!open)return;
   if(document.hidden)stopFlights();
   else{readout();fill(true)}
 });
 function keyFor(task){
   return task?.batch||task?.single||task?.proposal?.compact?.done?.id||task?.id
 }
 function checking(task){
   begin(task,null,null,performance.now(),true)
 }
 function begin(task,index,label,started,checking=false){
   const b=task.batch,key=keyFor(task);
   if(session?.key!==key){
     if(!open&&!stage.hidden){
       clearTimeout(release);retire()
     }
     stopFlights();
     lens.classList.toggle('lensBatch',!!b);
     $('#lensSameProofControl').hidden=!b;
     parallel.hidden=!!task.comparison||!b&&!(task.single?.find&&!task.single.automatic&&!task.single.naming);
     const fallback=b?.searchEngine||task.single?.engine||selectedSearchEngine();
     const engine=task.laneEngine||((b||task.single)?streamEngine(1,fallback):fallback);
     session={key,owner:active,batch:!!b,comparison:!!task.comparison,defaultEngine:fallback,started:b?.started??started,engine,
       milo:b?!!b.miloModel:miloEnabled(),
       history:[],streams:new Map(),phase:checking?'Checking':'Searching',seconds:''};
     $('#lensSavings').hidden=!session.comparison;
     totals();
     signal()
   }
   if(!checking){
     session.searched=true;
     if(b?.started!=null)session.started=b.started;
     else if(searching?.id===task.id&&task.id!=null)session.started=started
   }
   if(session.work!==task&&session.streams.size<2){
     stopFlights();session.history.length=0
   }
   session.work=task;
   session.checking=checking;
   session.definition=directDefinition(task);
   counts.hidden=!session.searched;
   const i=b?.targets[b.index]?.claim??task.proposal?.i??task.single?.i??index;
   const row=(task.prior||task.meta)?.[i];
   session.reference=row?.proofBadge?currentNums().text(resultLabel(row)):
     label!=null?'Line '+label:task.proofTotal?proofCount(task.proofTotal):'';
   if(open){readout();fill(true)}
 }
 function proofCount(n){return n+(n===1?' proof':' proofs')}
 function preparing(name,checked,total){
   if(!session)return;
   if(name&&!running?.team)activity(running,'Checking inherited proofs');
   else if(!name&&phases.get(running)==='Checking inherited proofs')
     activity(running,session.definition?'Preparing definition':'Preparing context');
   const text=name?name+' · '+checked+' of '+total+' checked':'';
   if(session.progress===text)return;
   session.progress=text;
   if(open&&!document.hidden)front.textContent=text
 }
 function progress(n){
   if(!session)return;
   session.progress=n?n+(n===1?' shared subproof':' shared subproofs'):'';
   if(open&&!document.hidden)front.textContent=session.progress
 }
 function settle(){
   const old=session;
   if(!old)return;
   const ended=performance.now();
   // The next step can start in the same turn, e.g. a written proof check.
   queueMicrotask(()=>{
     if(session!==old||keyFor(running)===old.key||keyFor(forceRequest)===old.key)return;
     clearTimeout(old.noticeTimer);
     session=null;
     if(old.searched)rememberSearchTime(old.owner,ended-old.started);
     if(open)close(old.searched&&old.hasTotals);else signal()
   })
 }
 return {begin,sample,checking,checked,tick,preparing,settle,lanes:setLanes,found,totals,progress,activity,search}
})();
