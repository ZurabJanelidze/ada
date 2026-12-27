// Run with tools/preview_test.py against public/team.html. Check the masks
// independently, then exercise the actual pointer path for each emblem.
const check=(ok,why)=>{if(!ok)throw Error(why)};
const controls=document.querySelector('[data-team-motion]');
const paused=()=>controls.dataset.paused==='true';
const resume=paused();
const initial=document.querySelector('.teamPicker [aria-selected=true]');
if(!paused())controls.click();
const ink=document.createElement('canvas');
ink.width=ink.height=1254;
const g=ink.getContext('2d',{willReadFrequently:true});
function visible(x,y,w,h){
  const data=g.getImageData(x,y,w,h).data;
  for(let i=3;i<data.length;i+=4)if(data[i]>6)return true;
  return false;
}
const windows={
  leo:[395,545,432,541,325,677,430,680],
  anna:[137,485,245,485,325,722,399,633],
  cole:[350,507,455,510,918,633,817,636],
  lisa:[201,479,350,410,1089,727,922,729],
  jake:[356,553,462,555,935,668,795,654],
  iris:[154,315,311,291,1096,320,946,291,296,674,508,671,923,666,749,666],
  tess:[196,408,448,408,1028,487,799,487,238,722,551,722,883,716,733,716],
  milo:[311,502,486,491,991,686,884,688]
};
const streams=window.adaStreams;
let mask;
window.adaStreams=(sky,t,pointer,dt,outline)=>{
  mask=outline;
  streams(sky,t,pointer,dt,outline);
};
try{
  for(const [name,points] of Object.entries(windows)){
    const host=document.querySelector('[data-team-portrait="'+name+'"]');
    g.clearRect(0,0,1254,1254);
    window.teamBackdrop({host,profile:{hue:'#fff'},g,pointer:null,time:1.44},.02);
    check(!visible(489,0,276,820)&&!visible(180,888,885,340),name+' streams cover body');
    check(visible(169,260,57,61)&&visible(1008,265,59,64),name+' missing sky');
    const exposed=(x,y)=>g.isPointInPath(mask,56.5+x*712/1254,21.5+y*712/1254);
    for(let i=0;i<points.length;i+=4){
      check(exposed(points[i],points[i+1]),name+' cropped sky');
      check(!exposed(points[i+2],points[i+3]),name+' body exposed');
    }
  }
}finally{window.adaStreams=streams}

const draw=window.teamEmblems.draw,gem=window.adaGem;
let frame;
window.teamEmblems.draw=p=>{frame=p;draw(p)};
window.adaGem=(g,rotation,spin)=>{frame={rotation,spin};gem(g,rotation,spin)};
const checked=[];
try{
  controls.click();
  for(const name of ['ada',...Object.keys(windows)]){
    document.querySelector('.teamPicker [data-member="'+name+'"]').click();
    const host=document.querySelector('[data-team-portrait="'+name+'"]');
    host.scrollIntoView({block:'center'});
    await until(()=>host.querySelector('img').naturalWidth&&host.offsetWidth);
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const rect=host.getBoundingClientRect();
    const y=name==='ada'?.718:name==='iris'?904/1254:name==='tess'?918/1254:name==='milo'||name==='lisa'?.736:.711;
    frame=null;
    host.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',
      clientX:rect.left+.5*rect.width,clientY:rect.top+y*rect.height}));
    await until(()=>frame&&frame.spin>.98);
    const angle=frame.rotation;
    await until(()=>frame.rotation>angle+.4);
    host.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
    await until(()=>frame.spin<.04&&Math.abs(frame.rotation)<.02);
    checked.push(name);
  }
}finally{
  window.teamEmblems.draw=draw;
  window.adaGem=gem;
  if(paused()!==resume)controls.click();
  initial.click();
}
return {silhouettes:Object.keys(windows).length,rotations:checked};
