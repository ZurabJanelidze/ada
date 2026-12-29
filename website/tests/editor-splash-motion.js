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
  const canvas=art.querySelector('canvas'),ctx=canvas.getContext('2d');
  const box=art.getBoundingClientRect();
  assert(canvas.width===712&&canvas.height===712&&box.width===box.height,'Incorrect crop');
  assert(art.querySelector('img').naturalWidth===2098,'Missing landing page artwork');
  assert(w.getComputedStyle(button).backgroundColor==='rgba(0, 0, 0, 0)','Obscured portrait');
  assert(!w.adaFace&&!w.adaGem&&!w.adaStreams&&!w.adaHands,'Renderer leaked into editor');
  const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const paused=()=>button.getAttribute('aria-label')==='Play logo animation';
  assert(paused()===reduced,'Incorrect initial playback state');
  if(paused())button.click();
  let draws=0;
  const layers=new Set(),draw=ctx.drawImage;
  ctx.drawImage=function(image,x,y,...args){
    draws++;layers.add(x+','+y);
    return draw.call(this,image,x,y,...args)
  };
  function point(x,y,type='pointermove',pointerType='mouse'){
    const clientX=box.left+(x-56.5)*box.width/712;
    const clientY=box.top+(y-21.5)*box.height/712;
    assert(d.elementFromPoint(clientX,clientY)===button,'Portrait is not interactive');
    button.dispatchEvent(new w.PointerEvent(type,{clientX,clientY,pointerType,bubbles:true}))
  }
  // Origins of the overlay canvases in the original logo coordinates.
  for(const [x,y,layer] of [[332,204,'268,154'],[409,353,'306,295'],
                            [245,540,'200,470'],[580,540,'395,470'],[410,532,'235.5,357']]){
    layers.clear();point(x,y);
    await until(()=>layers.has(layer),4000)
  }
  point(410,532,'pointerdown','touch');
  await wait(320);
  point(410,532,'pointerup','touch');
  button.dispatchEvent(new w.MouseEvent('click',{detail:1,bubbles:true}));
  assert(!paused(),'Long touch paused playback');
  button.click();
  const frozen=draws;
  await wait(150);
  assert(paused()&&draws===frozen,'Pause failed');
  button.click();
  await until(()=>draws>frozen);
  release();
  await until(()=>!splash.isConnected,30000);
  const end=draws;
  d.dispatchEvent(new w.Event('visibilitychange'));
  await wait(180);
  assert(draws===end,'Animation restarted after dismissal');
  assert(!d.documentElement.hasAttribute('data-editor-loading'),'Still loading');
  return {eyes:true,mouth:true,hands:true,diamond:true,touch:true,playback:true,disposed:true}
}finally{frame.remove()}
