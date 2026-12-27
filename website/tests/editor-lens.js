// Run using tools/preview_test.py with the hosted or standalone editor.
// Hold only delivery of worker responses. Both engines do real proof searches.
const get=id=>document.getElementById(id),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>get('stopCompute').disabled;
await until(()=>get('adaChatToggle')&&document.querySelector('.cm-content')&&idle());
const logo=get('adaChatToggle'),stage=get('proofStage'),lens=get('proofLens'),chat=get('adaChat');
const trail=lens.querySelector('.lensTrail'),timer=get('timing');
const formulas=()=>Array.from(trail.querySelectorAll('.lensFormula')),values=()=>formulas().map(n=>n.textContent);
async function checkProfile(key){
  const link=lens.querySelector('.lensProfile'),image=link.querySelector('img');
  assert(!link.hidden&&link.dataset.character===key&&image,'Missing large portrait for '+key);
  await until(()=>image.complete,3500);
  assert(image.naturalWidth===image.naturalHeight&&image.naturalWidth>=128&&
    image.offsetWidth>lens.offsetWidth*.1,'Invalid solo portrait for '+key);
  if(get('library-back')){
    assert(link.getAttribute('href')==='../team.html#'+key&&link.target==='_blank'&&link.relList.contains('noopener'),
      'Wrong profile link for '+key)
  }else assert(!link.hasAttribute('href')&&image.src.startsWith('data:image/webp;'),'Offline portrait needs the Lab');
  assert(lens.querySelector('.lensMentor').hidden,'Milo appeared without suggestions');
}
function checkPortrait(){
  const face=logo.querySelector('.adaChatFace');
  assert(face.offsetWidth>0&&face.offsetWidth===face.offsetHeight&&
    logo.offsetWidth===face.offsetWidth&&logo.offsetHeight===face.offsetHeight,'Toolbar stretched the portrait');
  for(const layer of ['::before','::after']){
    const ring=getComputedStyle(logo,layer);
    assert(ring.width===ring.height&&parseFloat(ring.width)>face.offsetWidth,'Distorted proof ring '+layer);
  }
}
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const post=Worker.prototype.postMessage,results=[];
let flashes=0;
const watch=new MutationObserver(entries=>{
  for(const change of entries)if(change.target.classList.contains('lensFound'))flashes++;
});
for(const target of [lens,logo])watch.observe(target,{attributes:true,attributeFilter:['class']});
let pause=false,held,opening;
Worker.prototype.postMessage=function(packet,...args){
  const checking=pause==='check';
  if(pause&&(checking?packet.watchCheck&&!packet.seconds:packet.watchSearch&&packet.lines.some(x=>/^Prove\b/.test(x)))){
    pause=false;
    const receive=this.onmessage,events=[];
    this.onmessage=event=>{
      if(held){events.push(event);return}
      receive.call(this,event);
      const m=event.data;
      if(m.kind==='search'&&m.seconds>0)opening=logo.dataset.search;
      if(m.kind===(checking?'check-sample':'search-sample')){
        held={text:m.expression,
          send:details=>receive.call(this,{data:{...m,...details}}),
          resume:()=>{
            this.onmessage=receive;
            for(const e of events)receive.call(this,e)
          }}
      }
    }
  }
  return post.call(this,packet,...args)
};
try{
 for(const engine of ['anna','leo']){
  const source=['Theory 1 (View '+engine+').','Formulators 1.1. P(), Q(), R(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
    'Axiom 1.4. For any x, if Q(x) then R(x).',
    'Lemma 1.5. Q(a).','Corollary 1.6. R(a).'].join('\n');
  const upload=get('upload'),files=new DataTransfer();
  files.items.add(new File([source],engine+'.ada',{type:'text/plain'}));
  upload.files=files.files;await upload.onchange({target:upload});
  const badge=()=>document.querySelector('.proofBadge[data-line="6"]');
  await until(()=>idle()&&badge());
  assert(!timer.textContent,'Timer leaked between drafts');
  const picker=get('searchEngine');
  picker.value=engine;picker.dispatchEvent(new Event('change',{bubbles:true}));
  get('limit').value='12';
  for(const type of ['input','change'])get('limit').dispatchEvent(new Event(type,{bubbles:true}));
  logo.click();assert(!chat.hidden,'No chat before search');
  chat.querySelector('textarea').value='draft question';
  pause=true;held=null;opening='';
  if(engine==='anna')get('computeAllProofs').click();else badge().click();
  await until(()=>held||idle(),30000);
  assert(held&&opening==='active'&&chat.hidden&&stage.hidden,'Expected an animated portrait and a closed screen');
  checkPortrait();
  assert(logo.getAttribute('aria-controls')===lens.id,'Wrong disclosure target');
  logo.click();await wait(1160);
  assert(!stage.hidden&&chat.hidden&&logo.dataset.search==='open','Did not open');
  const counts=[...get('lensTotals').querySelectorAll('span:not([hidden]) b')];
  assert(!get('lensStepsSaved').getClientRects().length,'Ordinary search displayed the savings counter');
  assert(counts.length===3&&counts.every(n=>n.getClientRects().length&&n.dataset.count==='0'),
    'Each search must start with three visible zero counts');
  assert(getComputedStyle(lens).opacity==='0.95','Expected a 5% transparent visualizer');
  assert([stage,lens].every(n=>getComputedStyle(n).backdropFilter==='none'),'Blurred editor behind visualizer');
  const streamTime=lens.querySelector('#lensSoloControls .lensElapsed');
  assert(streamTime?.getClientRects().length&&parseFloat(streamTime.textContent)>0,'Missing active search timer');
  const total=lens.querySelector('.lensSeconds');
  assert(engine==='anna'?total.textContent.startsWith('Batch '):!total.getClientRects().length,
    'Duplicate or ambiguous elapsed time');
  assert(values().includes(held.text)&&held.text.includes('Q[a]'),'Current expression '+values());
  assert(lens.querySelector('h2').textContent.toLowerCase()===engine,'Incorrect engine');
  await checkProfile(engine);
  assert(lens.querySelector('.lensReference').textContent==='Lemma 1.5','Wrong reference '+lens.querySelector('.lensReference').textContent);
  const rect=lens.getBoundingClientRect();
  assert(Math.abs(rect.height-rect.width)<1&&rect.left>=-1&&rect.right<=innerWidth+1,'Viewport clipping');
  assert(!lens.querySelector('.lensHide')&&lens.getAttribute('role')==='group'&&lens.tabIndex===0,'Circle should group search controls');
  assert(!lens.querySelector('.lensBeacon,.lensSpark,.lensHalo'),'Pointer follower is still mounted');
  const real=formulas().find(n=>n.textContent===held.text);
  assert(real,'Missing real sample');
  const hit=()=>{
    const box=real.getBoundingClientRect();
    return document.elementFromPoint(box.left+box.width/2,box.top+box.height/2)?.closest('.lensFormula')===real
  };
  await until(hit,1400);
  const before=values();
  held.send({id:-1,expression:'stale'});held.send({line:'other',expression:'wrong'});
  held.send({id:-1,kind:'proof-found'});
  await wait(60);
  assert(!lens.classList.contains('lensFound'),'Stale success triggered a flash');
  assert(values().join()===before.join(),'Accepted a foreign response');
  // Exercise the renderer with deterministic message fixtures after first
  // checking the exact real worker sample above.
  const literal='[<img src=x>]:[Q[a]]';
  const burst=[literal,'[P[a]]:[Q[a]]','[Q[a]]:[R[a]]','[P[a]]:[R[a]]'];
  burst.forEach(expression=>held.send({expression}));
  await until(()=>burst.every(t=>values().includes(t)),2200);
  assert(!trail.querySelector('img'),'An expression was parsed as HTML');
  const near=trail.querySelector('[data-depth="near"]'),far=trail.querySelector('[data-depth="far"]');
  assert(parseFloat(getComputedStyle(near).fontSize)>1.8*parseFloat(getComputedStyle(far).fontSize),'No variation in depth');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const motion=node=>node.getAnimations().find(a=>a.effect.getKeyframes()[0].transform);
  const hover=(node,type)=>node.dispatchEvent(new PointerEvent(type,{pointerType:'mouse'}));
  if(!reduced){
    const x=node=>node.getBoundingClientRect().left;
    const a=x(near),b=x(far);
    await until(()=>x(near)<a-1&&x(far)<b-1,1600);
    assert(x(near)<a&&x(far)<b,'Both depths must move from right to left');
    const slow=motion(near),regular=motion(far);
    // Crossing a dial plus the length of the expression should now be
    // appreciably faster at both depths. Use the actual animation timing.
    const speed=(node,animation)=>(rect.width+node.getBoundingClientRect().width)/
      rect.width*1000/animation.effect.getTiming().duration;
    assert(speed(near,slow)>.32&&speed(far,regular)>.15,'Formulas scroll too slowly');
    hover(near,'pointerenter');
    await until(()=>slow.playbackRate>0&&slow.playbackRate<.5,1300);
    assert(near.classList.contains('lit')&&!far.classList.contains('lit')&&regular.playbackRate===1,
      'Hover must only slow and light the selected expression');
    const t1=slow.currentTime,t2=regular.currentTime;
    await until(()=>regular.currentTime>t2+160&&slow.currentTime>t1,1800);
    assert(regular.currentTime>t2&&slow.currentTime>t1&&slow.currentTime-t1<(regular.currentTime-t2)*.5,'Playback rates did not diverge');
    hover(near,'pointerleave');
    await until(()=>slow.playbackRate===1&&!near.classList.contains('lit'),1300);
    hover(far,'pointerenter');
    await until(()=>motion(far).playbackRate<.5,1300);
    assert(motion(near).playbackRate===1,'Distant hover affected foreground');
    hover(far,'pointercancel');
    await until(()=>regular.playbackRate===1&&!far.classList.contains('lit'),1300)
  }else assert(!motion(near)&&!motion(far),'Motion preference ignored');
  for(let i=0;i<100;i++)held.send({expression:'[P['+i+']]:[R['+i+']]'});
  await until(()=>formulas().length>=20,1400);
  assert(formulas().length===20&&new Set(values()).size===20,'Expected 20 distinct rows');
  const rows=formulas().map(n=>n.getBoundingClientRect()).sort((a,b)=>a.top-b.top);
  assert(rows.every((r,i)=>!i||r.top>=rows[i-1].bottom-1),'Overlapping rows');
  assert(rows[0].top>=lens.querySelector('.lensHead').getBoundingClientRect().bottom&&
    rows.at(-1).bottom<=lens.querySelector('.lensFocus').getBoundingClientRect().top,'Rows cover proof details');
  assert(rows.filter(r=>r.left<rect.right-rect.width*.1&&r.right>rect.left+rect.width*.1).length>=15,
    'New rows wait outside the circle');
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert(logo.dataset.search==='active'&&!idle()&&stage.inert,'Escape stopped proof search');
  logo.click();lens.click();
  assert(logo.dataset.search==='open'&&!idle()&&!stage.inert,'Click on circle dismissed search');
  lens.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));
  assert(logo.dataset.search==='open'&&!stage.inert,'Space on the circle dismissed the visualizer');
  stage.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  assert(logo.dataset.search==='active'&&stage.inert,'Outside click did not close the visualizer');
  logo.click();
  assert(logo.dataset.search==='open','Could not reopen');
  assert(lens.querySelectorAll('.lensStars').length===3,'Sky duplicated on reopening');
  const priorFlashes=flashes;
  held.resume();await until(idle,30000);
  assert(flashes>priorFlashes&&lens.querySelector('.lensFlash'),'No flash on successful search');
  assert(!logo.dataset.search&&logo.getAttribute('aria-controls')==='adaChat','Portrait did not reset');
  assert(stage.inert,'The final counts blocked the editor');
  logo.click();await until(()=>stage.hidden,2400);
  assert(!chat.hidden&&chat.querySelector('textarea').value==='draft question','Lost chat state');
  assert(stage.hidden&&!formulas().length,'Lens did not fade');
  logo.click();
  const time=timer.textContent;
  assert(time.startsWith('Last ')&&parseFloat(time.slice(5))>=1,'Missing duration '+time);
  const found=flashes;
  get('run').click();await until(idle,30000);
  assert(flashes===found,'Checking flashed the same proof again');
  assert(timer.textContent===time&&!logo.dataset.search,'Recheck erased last search duration');
  results.push({engine,sample:held.text,time})
 }
 // Use a new draft to require a real check, with searching disabled.
 const proof=['Theory 1 (Checking).','Formulators 1.1. Z(), Y(), b.',
   'Axiom 1.2. Z(b).','Axiom 1.3. For any x, if Z(x) then Y(x).',
   'Theorem 1.4. Y(b).','Conclude by Axiom 1.3 with b: Y(b). QED.'].join('\n');
 const dt=new DataTransfer(),file=get('upload');
 dt.items.add(new File([proof],'Checking.ada',{type:'text/plain'}));
 file.files=dt.files;await file.onchange({target:file});await until(idle);
 get('limit').value='0';
 for(const type of ['input','change'])get('limit').dispatchEvent(new Event(type,{bubbles:true}));
 held=null;pause='check';get('run').click();
 await until(()=>held||idle(),30000);
 assert(held&&held.text==='[Z[b]]'&&logo.dataset.search==='active','No real check-only sample '+held?.text);
 checkPortrait();
 logo.click();await wait(150);
 await checkProfile('ada');
 assert(get('lensTotals').hidden,'Checking displayed search counts');
 assert(values().includes(held.text)&&lens.querySelector('.lensKicker').textContent==='Live proof check',
   'Check-only expression not shown '+values());
 held.send({id:-1,expression:'wrong'});
 assert(!values().includes('wrong'),'Stale check expression');
 held.resume();await until(idle,30000);await wait(650);
 assert(!logo.dataset.search&&stage.hidden&&!timer.textContent&&!formulas().length,'Check leaked activity or search time');
 results.push({check:held.text,seconds:0});
 return results
}finally{watch.disconnect();Worker.prototype.postMessage=post}
