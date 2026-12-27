// Run with tools/preview_test.py against public/team.html. The artwork is a
// static image, so inspect only the transparent animation over it.
const check=(condition,message)=>{if(!condition)throw Error(message)};
const button=document.querySelector('[data-team-motion]');
const paused=()=>button.dataset.paused==='true';
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const initial=document.querySelector('.teamPicker [aria-selected=true]');
check(button && !button.hidden && initial,'Missing team controls');
check(paused()===reduced,'Initial state did not respect the motion preference');
const thumbnail=document.createElement('canvas');
thumbnail.width=thumbnail.height=64;
const g=thumbnail.getContext('2d',{willReadFrequently:true});
const results=[];
for(const name of ['ada','leo','anna','cole','lisa','jake','iris','tess','milo']){
  document.querySelector('.teamPicker [data-member="'+name+'"]').click();
  const host=document.querySelector('[data-team-portrait="'+name+'"]');
  host.scrollIntoView({block:'center'});
  await until(()=>host.querySelector('img').naturalWidth && host.offsetWidth);
  const canvas=host.querySelector('canvas');
  check(canvas&&canvas.getAttribute('aria-hidden')==='true',name+' has no decorative animation');
  const frame=()=>{
    g.clearRect(0,0,64,64);
    g.drawImage(canvas,0,0,64,64);
    return thumbnail.toDataURL();
  };
  const changed=async()=>{
    const previous=frame();
    await until(()=>previous!==frame(),5000);
  };
  const still=async()=>{
    const previous=frame();
    await wait(200);
    check(previous===frame(),name+' continued animating while paused');
  };
  if(paused()){
    await still();
    button.click();
  }
  await changed();
  check(getComputedStyle(host.querySelector('img')).animationName==='none',name+' moves the whole portrait');
  // The bridge of the nose is clear of both the travelling points of light
  // and the blinking lids. Only the pointer should light up this area.
  const alpha=(x=.5,y=.365)=>{
    g.clearRect(0,0,1,1);
    g.drawImage(canvas,canvas.width*x,canvas.height*y,1,1,0,0,1,1);
    return g.getImageData(0,0,1,1).data[3];
  };
  const rect=host.getBoundingClientRect();
  if(name==='iris'||name==='tess'){
    // A pointer over one pupil should close both lids. Sample the solid
    // overlays to distinguish the blink from ambient pointer illumination.
    const [left,right,y]=name==='tess'?[550,722,403]:[530,731,353];
    const lids=()=>[left,right].map(x=>alpha(x/1254,y/1254));
    host.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',
      clientX:rect.left+rect.width*left/1254,clientY:rect.top+rect.height*y/1254}));
    await until(()=>lids().every(a=>a>180),1500);
    host.dispatchEvent(new PointerEvent('pointerleave'));
    await until(()=>lids().every(a=>a<12),1500);
  }
  const point={clientX:rect.x+rect.width*.5,clientY:rect.y+rect.height*.365,pointerType:'mouse'};
  host.dispatchEvent(new PointerEvent('pointerleave'));
  await until(()=>alpha()<8,3000);
  host.dispatchEvent(new PointerEvent('pointermove',point));
  await until(()=>alpha()>15,3000);
  host.dispatchEvent(new PointerEvent('pointerleave'));
  await until(()=>alpha()<8,3000);
  button.click();
  check(paused()&&button.textContent.includes('Play'),name+' did not pause');
  host.dispatchEvent(new PointerEvent('pointermove',point));
  await still();
  button.click();
  check(!paused()&&button.textContent.includes('Pause'),name+' did not resume');
  await changed();
  results.push(name);
}
if(paused()!==reduced)button.click();
initial.click();
return {reduced,animated:results};
