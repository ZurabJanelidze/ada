/* Coordinates follow the original logo, so the drawing stays registered as the portrait scales. */
(() => {
  'use strict';

  // Shared by the landing page and the editor's opening screen. Everything
  // needed to draw a frame lives here, independent of the document.
  function createRenderer(canvas,art,makeCanvas,fullRate=false){
    const size=canvas.width,ctx=canvas.getContext('2d');
    if(!ctx)throw new Error('Portrait canvas unavailable');
    ctx.translate(-56.5,-21.5);
    let elapsed=0,previous=0,frame=null,playing=false;

    // Trace the portrait's actual edges. A travelling light excites each node it reaches.
    function route(points,period,phase,speed) {
      let length=0;
      const nodes=points.map(([x,y],i)=>{
        if(i)length+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
        return {x,y,d:length};
      });
      return {nodes,length,period,phase,speed};
    }
    const paths = [
      route([[409,133],[428,109],[459,95],[476,70],[515,95],[551,141],[557,189],[546,216],[519,256],[505,275],[526,292],[520,316]],3.9,.18,104),
      route([[453,143],[472,116],[490,94],[515,95],[503,118],[526,124],[551,141],[534,148],[557,189]],3.9,2.16,101),
      route([[428,109],[472,116],[489,137],[503,118],[490,94],[476,70]],4.8,1.4,84),
      route([[546,216],[551,253],[519,256],[469,248],[494,265],[471,304],[526,292],[535,303],[520,316],[507,349]],4.5,1.73,94),
      route([[471,304],[495,284],[505,275],[519,256],[526,292]],3.9,.7,87),
      route([[272,220],[292,264],[356,274],[329,309],[292,264],[278,298],[304,342]],4.2,1.3,92),
      route([[329,309],[292,264],[264,253],[278,298],[304,342]],5.4,.18,100)
    ];
    const flare = makeCanvas();
    flare.width=flare.height=96;
    const light=flare.getContext('2d');
    const halo=light.createRadialGradient(48,48,0,48,48,48);
    halo.addColorStop(0,'#ffffff');
    halo.addColorStop(.1,'#fff4fa');
    halo.addColorStop(.22,'#ff8bdaaa');
    halo.addColorStop(.5,'#ff25af55');
    halo.addColorStop(1,'#fd159500');
    light.fillStyle=halo;
    light.fillRect(0,0,96,96);
    function glow(x,y,r,alpha){
      ctx.globalAlpha=alpha;
      ctx.drawImage(flare,x-r,y-r,2*r,2*r);
    }
    function drawNetwork(time) {
      ctx.save();
      ctx.globalCompositeOperation='lighter';
      ctx.lineCap='round';
      ctx.strokeStyle='#ffd6f5';
      for (const {nodes,length,period,phase,speed} of paths){
        const d=((time+phase)%period)*speed;
        if (d>length+55) continue;
        for (let i=0; i<nodes.length; i++) {
          const a=nodes[i], b=nodes[i+1];
          const delta=d-a.d;
          if(delta>-12 && delta<54){
            const energy=Math.exp(-Math.abs(delta)/(delta<0?7:17));
            glow(a.x,a.y,13+energy*15,energy*.85);
          }
          if(!b || d<a.d || d>b.d+23) continue;
          const at=x=>Math.min(1,Math.max(0,(x-a.d)/(b.d-a.d)));
          const u=at(d), v=at(d-23);
          const dx=b.x-a.x,dy=b.y-a.y;
          const x=a.x+u*dx, y=a.y+u*dy;
          ctx.globalAlpha=.83*Math.min(1,1+(b.d-d)/23);
          ctx.lineWidth=2.3;
          ctx.beginPath();ctx.moveTo(a.x+v*dx,a.y+v*dy);ctx.lineTo(x,y);ctx.stroke();
          if(d<b.d) glow(x,y,17,.98);
        }
      }
      ctx.restore();
    }
    const state={
      pointer:null, zone:null, lidPhase:0, holdUntil:0, blink:0, smile:0, light:0,
      left:0, right:0, spin:0, rotation:0, settle:null
    };
    const hit=makeCanvas().getContext('2d');
    const hands=[
      new Path2D('M202 497 Q222 460 255 490 L287 559 L366 605 L414 660 L414 756 H208 L199 631 L224 603 Z'),
      new Path2D('M627 497 Q600 460 567 490 L539 559 L455 605 L410 660 L410 756 H620 L630 631 L598 603 Z')
    ];
    const face=new Path2D('M262 171 Q265 69 337 49 L397 72 L429 38 Q549 71 560 162 Q567 263 523 351 Q493 393 438 434 H385 Q310 389 285 320 Q252 238 262 171Z');
    function zoneAt(x,y){
      const ellipse=(cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
      if(Math.abs(x-410)/136 + Math.abs(y-532)/134<=1) return 'diamond';
      if(hit.isPointInPath(hands[0],x,y)) return 'left';
      if(hit.isPointInPath(hands[1],x,y)) return 'right';
      if(ellipse(409,353,73,37))return 'mouth';
      if(ellipse(332,204,53,33)||ellipse(484,204,53,33))return 'eyes';
      return hit.isPointInPath(face,x,y)?'face':'back';
    }
    function locate(point){
      const next=point?zoneAt(point.x,point.y):null;
      // Finish closing even on a fast pass across one eye.
      if(next==='eyes' && state.zone!=='eyes')state.holdUntil=elapsed+.175;
      if(next!==state.zone){
        if(next==='diamond')state.settle=null;
        if(state.zone==='diamond'){
          const quarter=Math.PI/2;
          const end=Math.round(state.rotation/quarter)*quarter;
          state.settle={from:state.rotation,end,start:elapsed};
        }
        state.zone=next;
      }
      state.pointer=point;
    }
    const ease=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
    function advance(dt){
      const {zone,pointer}=state;
      const follow=(k,target,rate)=>{
        state[k]+=(target-state[k])*(1-Math.exp(-rate*dt));
        if(Math.abs(state[k]-target)<.001)state[k]=target;
      };
      // Keep the original closing and opening times. The short hold lets the
      // light travel across the bridge of the nose without a second blink.
      if(zone==='eyes')state.holdUntil=Math.max(state.holdUntil,elapsed+.115);
      const closing=zone==='eyes'||elapsed<state.holdUntil;
      state.lidPhase=Math.max(0,Math.min(1,state.lidPhase+dt/(closing ? .105 : -.175)));
      state.blink=ease(state.lidPhase);
      follow('smile',+(zone==='mouth'),zone==='mouth'?8.5:7);
      follow('left',+(zone==='left'),10);
      follow('right',+(zone==='right'),10);
      const onFace=['mouth','eyes','face'].includes(zone);
      if(onFace){
        if(!state.light){state.lx=pointer.x;state.ly=pointer.y}
        follow('lx',pointer.x,29);
        follow('ly',pointer.y,29);
      }
      follow('light',+onFace,15);
      if(zone==='diamond'){
        follow('spin',1,12);
        state.rotation+=dt*1.14*state.spin;
      }else if(state.settle){
        const {from,end,start}=state.settle;
        const k=ease((elapsed-start)/.42);
        state.rotation=from+(end-from)*k;
        follow('spin',0,2+k*10);
        if(!state.spin){state.rotation=0;state.settle=null}
      }
    }
    function render(t,dt){
      ctx.clearRect(56.5,21.5,size,size);
      art.adaStreams(ctx,t,state.pointer,dt);
      if(state.blink || state.smile || state.light)art.adaFace(ctx,state,face);
      drawNetwork(t);
      if(state.spin)art.adaGem(ctx,state.rotation,state.spin);
      if(state.left || state.right)art.adaHands(ctx,state,t);
    }

    let useTimer=typeof requestAnimationFrame!=='function';
    function schedule(){
      if(!useTimer){
        try{frame=requestAnimationFrame(tick);return}
        catch{useTimer=true}
      }
      frame=setTimeout(()=>tick(performance.now()),1000/60);
    }
    function tick(now){
      if(!playing)return;
      if(!previous)previous=now;
      const dt=Math.min(.08,(now-previous)/1000);
      if(fullRate||dt>=(state.pointer || state.spin || state.blink || state.smile ? .015 : .031)){
        previous=now;elapsed+=dt;
        advance(dt);render(elapsed,dt);
      }
      schedule();
    }
    function play(active){
      if(playing===active)return;
      playing=active;
      previous=0;
      if(active)schedule();
      else if(useTimer)clearTimeout(frame);
      else cancelAnimationFrame(frame);
    }
    render(0,0);
    return {locate,play,stop:()=>play(false)};
  }

  const portrait = document.querySelector('.heroArt');
  if (!portrait) return;
  const canvas = document.createElement('canvas');
  const size = 712;
  canvas.width = canvas.height = size;
  canvas.setAttribute('aria-hidden','true');
  portrait.append(canvas);
  const player=portrait.createPlayer
    ? portrait.createPlayer(canvas,createRenderer)
    : createRenderer(canvas,window,()=>document.createElement('canvas'));
  const {locate}=player;
  const toggle=document.createElement('button');
  toggle.className='motionToggle';
  toggle.type='button';
  portrait.append(toggle);
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  let paused=reduced.matches,visible=true;
  const lifetime=new AbortController();
  const {signal}=lifetime;
  let touchStart=0,held=false;
  function pointAt(e){
    const box=portrait.getBoundingClientRect();
    const x=56.5+size*(e.clientX-box.left)/box.width;
    const y=21.5+size*(e.clientY-box.top)/box.height;
    locate(Math.hypot(x-412.5,y-377.5)<=356?{x,y}:null);
  }
  portrait.addEventListener('pointerenter',pointAt,{signal});
  portrait.addEventListener('pointermove',pointAt,{signal});
  portrait.addEventListener('pointerleave',()=>locate(null),{signal});
  portrait.addEventListener('pointercancel',()=>locate(null),{signal});
  portrait.addEventListener('pointerdown',e=>{
    held=false;
    if(e.pointerType==='touch')touchStart=e.timeStamp;
    pointAt(e);
  },{signal});
  portrait.addEventListener('pointerup',e=>{
    if(e.pointerType==='touch'){
      held=e.timeStamp-touchStart>270;
      locate(null);
    }
  },{signal});
  window.addEventListener('blur',()=>locate(null),{signal});
  function sync(){
    if(signal.aborted)return;
    toggle.setAttribute('aria-label',paused?'Play logo animation':'Pause logo animation');
    toggle.classList.toggle('paused',paused);
    player.play(!paused&&!document.hidden&&visible);
  }
  toggle.addEventListener('click',e=>{
    if(held && e.detail){held=false;return}
    paused=!paused;sync();
  },{signal});
  reduced.addEventListener('change',()=>{paused=reduced.matches;sync()},{signal});
  document.addEventListener('visibilitychange',sync,{signal});
  let observer;
  if('IntersectionObserver' in window) {
    observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
    observer.observe(portrait);
  }
  // The same portrait can be mounted temporarily while the editor opens.
  portrait.stopMotion=()=>{
    lifetime.abort();
    observer?.disconnect();
    player.stop();
  };
  sync();
})();
