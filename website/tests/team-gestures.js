// Run against public/team.html with tools/preview_test.py. Inspect the overlay
// alone so the original portrait and the ambient lights cannot satisfy a hover.
const check=(ok,why)=>{if(!ok)throw Error(why)};
const motion=document.querySelector('[data-team-motion]');
const initial=document.querySelector('.teamPicker [aria-selected=true]');
const paused=()=>motion.dataset.paused==='true';
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
check(motion&&!motion.hidden&&paused()===reduced,'Unexpected initial motion setting');
const sample=document.createElement('canvas');
sample.width=96;sample.height=48;
const g=sample.getContext('2d',{willReadFrequently:true});
const areas={
  mouth:[.402,.39,.196,.135],
  left:[.214,.8,.158,.128],
  right:[.628,.8,.158,.128]
};
function pixels(canvas,part){
  const [x,y,w,h]=areas[part].map(v=>v*canvas.width);
  g.clearRect(0,0,sample.width,sample.height);
  g.drawImage(canvas,x,y,w,h,0,0,sample.width,sample.height);
  return g.getImageData(0,0,sample.width,sample.height).data;
}
function coverage(data,threshold=217){
  let count=0;
  for(let i=3;i<data.length;i+=4)if(data[i]>threshold)count++;
  return count;
}
// Detect changing contours or shading on the solid detail. A static overlay
// surrounded by flickering light should fail.
function moving(a,b){
  let changed=0;
  for(let i=0;i<a.length;i+=4){
    if(Math.max(a[i+3],b[i+3])<217)continue;
    if(Math.abs(a[i+3]-b[i+3])>60 ||
       Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>70)changed++;
  }
  return changed>8;
}
const checked=[];
for(const [name,mouthY] of Object.entries({ada:.465,leo:.438,anna:.455,cole:.43,lisa:.44,jake:.44,iris:555/1254,tess:583/1254,milo:.43})){
  document.querySelector('.teamPicker [data-member="'+name+'"]').click();
  const host=document.querySelector('[data-team-portrait="'+name+'"]');
  host.scrollIntoView({block:'center'});
  const canvas=host.querySelector('canvas');
  await until(()=>host.querySelector('img').naturalWidth&&host.offsetWidth&&canvas.width);
  const points={mouth:[.5,mouthY],left:[.28,.85],right:[.72,.85]};
  function hover(part){
    const [x,y]=points[part],rect=host.getBoundingClientRect();
    host.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',
      clientX:rect.left+x*rect.width,clientY:rect.top+y*rect.height}));
  }
  function leave(){host.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}))}
  if(paused())motion.click();
  // Let scrolling and IntersectionObserver settle before positioning the pointer.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  for(const part of Object.keys(points)){
    const label=name+' '+part;
    const frame=()=>pixels(canvas,part);
    const idle=coverage(frame(),90);
    hover(part);
    try{await until(()=>coverage(frame())>96,2500)}
    catch{throw Error(label+' did not draw solid detail on hover')}
    const early=frame();
    await wait(220);
    const active=frame();
    check(coverage(active)>96,label+' hover did not hold');
    for(const other of Object.keys(points))if(part!==other)
      check(coverage(pixels(canvas,other))<48,label+' also moved '+other);
    if(part==='mouth'){
      check(moving(early,active),label+' smile stayed fixed');
    }else{
      // A smile settles. Fingers keep moving after the initial lift.
      try{await until(()=>moving(active,frame()),900)}
      catch{throw Error(label+' fingers stayed fixed')}
    }
    leave();
    await wait(45);
    check(coverage(frame(),90)>idle+32,label+' vanished without easing');
    try{await until(()=>coverage(frame(),90)<=idle+16,2000)}
    catch{throw Error(label+' did not settle after pointerleave')}
  }
  motion.click();
  check(paused(),name+' did not pause');
  for(const part of Object.keys(points)){
    const before=pixels(canvas,part);
    hover(part);
    await wait(100);
    const after=pixels(canvas,part);
    check(before.every((value,i)=>value===after[i]),name+' '+part+' changed while paused');
    leave();
  }
  checked.push(name);
}
if(paused()!==reduced)motion.click();
initial.click();
return {checked,gestures:checked.length*3,reduced};
