// Run with tools/preview_test.py on a local or hosted editor build.
// Hold startup while exercising genuine canvas layers through the hit target.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>!document.getElementById('editorSplash'),30000);
const frame=document.createElement('iframe');
frame.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;border:0;z-index:99999';
const loaded=new Promise(resolve=>frame.onload=resolve);
frame.src=location.href;
document.body.append(frame);
try{
  await loaded;
  const w=frame.contentWindow,d=w.document,splash=d.getElementById('editorSplash');
  let release;
  splash.track(new Promise(done=>release=done));
  const art=splash.querySelector('.adaPortrait.heroArt'),button=art.querySelector('.motionToggle');
  const canvas=art.querySelector('canvas');
  const sampler=d.createElement('canvas');
  sampler.width=sampler.height=712;
  const ctx=sampler.getContext('2d',{willReadFrequently:true});
  const sample=(x=56.5,y=21.5,w=712,h=712)=>{
    const a=Math.floor(x-56.5),b=Math.floor(y-21.5);
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(canvas,a,b,w,h,0,0,w,h);
    const data=new Uint32Array(ctx.getImageData(0,0,w,h).data.buffer);
    let n=0;
    for(const pixel of data)if(pixel)n=(Math.imul(31,n)+pixel)>>>0;
    return n
  };
  const box=art.getBoundingClientRect();
  assert(canvas.width===712&&canvas.height===712&&box.width===box.height,'Incorrect crop');
  assert(art.querySelector('img').naturalWidth===2098,'Missing landing page artwork');
  assert(w.getComputedStyle(button).backgroundColor==='rgba(0, 0, 0, 0)','Obscured portrait');
  assert(!w.adaFace&&!w.adaGem&&!w.adaStreams&&!w.adaHands,'Renderer leaked into editor');
  const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paused=()=>button.getAttribute('aria-label')==='Play logo animation';
  assert(paused()===reduced,'Incorrect initial playback state');
  if(paused())button.click();
  let transferred=false;
  try{canvas.getContext('2d')}catch(e){transferred=e.name==='InvalidStateError'}
  if(w.OffscreenCanvas&&canvas.transferControlToOffscreen)
    assert(transferred,'The main thread still owns this canvas');
  await until(()=>sample()!==0);
  function point(x,y,type='pointermove',pointerType='mouse'){
    const clientX=box.left+(x-56.5)*box.width/712;
    const clientY=box.top+(y-21.5)*box.height/712;
    assert(d.elementFromPoint(clientX,clientY)===button,'Portrait is not interactive');
    button.dispatchEvent(new w.PointerEvent(type,{clientX,clientY,pointerType,bubbles:true}))
  }
  // Read the frames that reached the display, across the worker boundary.
  for(const [x,y,sx,sy,w,h] of [[332,204,315,190,38,20],[409,353,390,343,34,21],
     [245,540,260,612,42,43],[580,540,538,610,40,40],[410,532,350,480,105,100]]){
    const before=sample(sx,sy,w,h);
    point(x,y);
    await until(()=>sample(sx,sy,w,h)!==before,4000);
  }
  point(410,532,'pointerdown','touch');
  await wait(320);
  point(410,532,'pointerup','touch');
  button.dispatchEvent(new w.MouseEvent('click',{detail:1,bubbles:true}));
  assert(!paused(),'Long touch paused playback');
  button.click();
  await wait(120);
  const frozen=sample();
  await wait(150);
  assert(paused()&&sample()===frozen,'Pause failed');
  button.click();
  await until(()=>sample()!==frozen);
  release();
  await until(()=>!splash.isConnected,30000);
  const end=sample();
  d.dispatchEvent(new w.Event('visibilitychange'));
  await wait(180);
  assert(sample()===end,'Animation restarted after dismissal');
  assert(!d.documentElement.hasAttribute('data-editor-loading'),'Still loading');
  return {transferred,eyes:true,mouth:true,hands:true,diamond:true,touch:true,playback:true,disposed:true}
}finally{frame.remove()}
