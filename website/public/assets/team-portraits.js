/* Portrait-specific landmarks refer to the original 1254px artwork. ADA keeps
   the home page's 712px crop, in the coordinate system of the full logo. */
(() => {
  'use strict';
  const profiles = {
    ada: {
      hue:'#ff42ad', size:712, x:56.5, y:21.5,
      traces:[
        [[409,133],[428,109],[459,95],[476,70],[515,95],[551,141],[557,189],[546,216],[519,256],[505,275],[526,292],[520,316]],
        [[453,143],[472,116],[490,94],[515,95],[503,118],[526,124],[551,141],[534,148],[557,189]],
        [[272,220],[292,264],[356,274],[329,309],[292,264],[278,298],[304,342]],
        [[546,216],[551,253],[519,256],[469,248],[494,265],[471,304],[526,292],[535,303],[520,316],[507,349]]
      ],
      motif:[[410,407],[541,532],[410,659],[282,532],[410,407]]
    },
    leo:{
      hue:'#5994ff', lids:['#27151f','#96513b','#522418'],
      eyes:[[467,324,572,335,302,342],[793,322,682,335,301,342]],
      traces:[
        [[648,262],[690,207],[757,209],[794,166],[728,122],[690,207],[648,262],[757,209],[831,259],[841,327],[832,386],[793,440],[752,402],[832,386]],
        [[407,354],[441,402],[502,425],[446,480],[441,402]]
      ],
      symbol:globe
    },
    anna:{
      hue:'#20ff99', lids:['#311321','#b56649','#743925'], lashes:true,
      eyes:[[466,341,580,359,314,364],[805,338,693,358,311,363]],
      traces:[
        [[756,133],[814,185],[787,229],[699,227],[756,133]],
        [[461,491],[457,394],[522,431],[461,491]],
        [[699,227],[814,185],[858,265],[855,390],[823,440]]
      ],
      motif:[[455,893],[430,966],[546,1011],[600,987],[522,940],[527,861],[455,893],[522,940],[748,826],[734,765],[811,790],[839,844],[775,884],[726,917],[748,826],[811,790]]
    },
    cole:{
      hue:'#ff7317', lids:['#180e18','#743620','#451b11'],
      eyes:[[465,330,579,344,308,346],[794,325,679,343,304,346]],
      traces:[
        [[692,231],[736,135],[799,176],[801,231],[692,231],[799,176],[834,262],[850,376],[826,417],[763,377],[850,376]],
        [[433,421],[525,436],[478,480],[433,421]]
      ],
      motif:[[736,743],[622,785],[551,903],[619,907],[560,1043],[718,880],[652,879],[736,743]]
    },
    lisa:{
      hue:'#12edff', lids:['#24121b','#ac5b36','#68341f'], lashes:true,
      eyes:[[467,352,583,368,325,370],[795,348,681,368,324,370]],
      traces:[
        [[752,126],[812,180],[787,226],[696,227],[752,126]],
        [[451,469],[449,396],[521,424],[451,469]],
        [[696,227],[812,180],[858,268],[850,389],[816,443],[762,406],[850,389]]
      ],
      symbol:weave
    },
    jake:{
      hue:'#b855ff', lids:['#481c1c','#be7053','#763528'],
      eyes:[[480,333,585,346,311,349],[783,331,685,346,310,349]],
      traces:[
        [[685,231],[751,135],[815,175],[791,231],[685,231],[815,175],[844,263],[824,380],[790,419],[731,389],[824,380]],
        [[448,384],[514,430],[461,466],[448,384]]
      ],
      motif:[[480,803],[628,745],[773,802],[628,861],[480,803],[480,984],[628,1051],[628,861],[773,802],[773,983],[628,1051]]
    },
    iris:{
      hue:'#ff4b56', lids:['#210e17','#9b482f','#4b1b13'], lashes:true,
      eyes:[[473,349,582,368,325,372],[791,346,682,369,324,372]],
      traces:[
        [[737,152],[817,203],[796,250],[694,250],[737,152]],
        [[448,399],[512,437],[463,477],[448,399]],
        [[694,250],[817,203],[840,280],[837,384],[810,446],[766,412],[837,384]],
        [[796,250],[840,280]]
      ],
      symbol:blossom
    },
    tess:{
      hue:'#2affe1', lids:['#381e1c','#da8f6e','#8d4634'], lashes:true,
      eyes:[[503,406,593,416,388,419],[772,406,681,416,387,419]],
      traces:[
        [[730,229],[798,271],[821,340],[777,318],[696,315],[730,229],[798,271],[696,315]],
        [[471,445],[532,477],[491,512],[471,445]],
        [[754,465],[811,440],[796,498],[754,465]]
      ],
      symbol:rings
    },
    milo:{
      hue:'#ffcf21', lids:['#281015','#854022','#522216'],
      eyes:[[473,347,583,358,324,362],[789,342,683,358,322,362]],
      traces:[
        [[741,146],[792,197],[770,259],[690,248],[741,146]],
        [[452,390],[490,435],[517,395],[452,390]],
        [[690,248],[792,197],[832,286],[819,385],[786,426],[751,404],[819,385]]
      ],
      symbol:learn
    }
  };
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  const mix=(x,y,a)=>x+(y-x)*a;
  const face=new Path2D('M262 171 Q265 69 337 49 L397 72 L429 38 Q549 71 560 162 Q567 263 523 351 Q493 393 438 434 H385 Q310 389 285 320 Q252 238 262 171Z');
  function spark(hue,ambient=false) {
    const sheet=document.createElement('canvas');
    sheet.width=sheet.height=128;
    const g=sheet.getContext('2d'), falloff=g.createRadialGradient(64,64,0,64,64,64);
    const stops=ambient?[[0,hue],[.45,hue+'7e'],[1,hue+'00']]:
      [[0,'#fff'],[.11,'#fff'],[.21,hue+'dd'],[.48,hue+'62'],[1,hue+'00']];
    for(const [d,c] of stops)
      falloff.addColorStop(d,c);
    g.fillStyle=falloff;
    g.fillRect(0,0,128,128);
    return sheet;
  }
  function glow(p,x,y,r,a=1,sprite=p.flare) {
    p.g.globalAlpha=clamp(a)*p.intensity;
    p.g.drawImage(sprite,x-r,y-r,2*r,2*r);
  }
  function line(p,from,to,a=1,width=4,color='#fff') {
    const g=p.g;
    g.globalAlpha=clamp(a)*p.intensity;
    g.lineWidth=width;
    g.strokeStyle=color;
    g.beginPath();g.moveTo(...from);g.lineTo(...to);g.stroke();
  }
  // Trace a luminous pulse along the actual route, at constant speed, leaving
  // a short tail on the edge and a longer afterglow at the vertices.
  function route(points) {
    let length=0;
    const nodes=points.map(([x,y],i)=>{
      if(i)length+=Math.hypot(x-points[i-1][0],y-points[i-1][1]);
      return {x,y,d:length};
    });
    return {length,nodes};
  }
  function trace(p,{nodes,length},phase,size) {
    const d=phase*(length+size*3);
    for(let i=0;i<nodes.length;i++) {
      const a=nodes[i],b=nodes[i+1],age=(d-a.d)/size;
      if(age>-.25 && age<3)glow(p,a.x,a.y,size*1.6,Math.exp(-Math.abs(age)*(age<0?8:1.55)));
      if(!b || d<a.d || d>b.d+size*1.5)continue;
      const point=u=>{
        const t=clamp((u-a.d)/(b.d-a.d));
        return [mix(a.x,b.x,t),mix(a.y,b.y,t)];
      };
      const tip=point(d);
      line(p,point(d-1.5*size),tip,.88,size*.135);
      if(d<=b.d)glow(p,...tip,size);
    }
  }

  // The inner and outer corners stay fixed. The upper lid descends along the
  // cornea, and the lower lid meets it a little above the lower lash line.
  function eyelids({g,profile,blink}) {
    if(blink<.01)return;
    for(const [a,b,x,y,upper,lower] of profile.eyes){
      const sign=Math.sign(x-a),w=Math.abs(x-a);
      const top=upper-b, bottom=lower-b, inner=y-b;
      g.save();
      g.translate(a,b);g.scale(sign,1);
      const skin=g.createLinearGradient(0,0,w,0);
      profile.lids.forEach((c,i)=>skin.addColorStop(i/2,c));
      const edge=mix(top,bottom-4,blink);
      const lid=new Path2D();
      lid.moveTo(-4,-2);lid.bezierCurveTo(w*.18,top*1.67,w*.68,top*1.8,w+2,inner);
      lid.bezierCurveTo(w*.68,edge*1.22,w*.21,edge*1.2,-4,-2);
      lid.closePath();
      const base=new Path2D();
      base.moveTo(0,0);base.bezierCurveTo(w*.21,bottom*1.32,w*.68,bottom*1.35,w,inner);
      base.bezierCurveTo(w*.68,(bottom-5*blink)*1.16,w*.21,(bottom-5*blink)*1.16,0,0);
      g.fillStyle=skin;
      g.globalAlpha=clamp(blink*6);
      g.fill(lid);g.fill(base);
      g.save();
      g.clip(lid);
      const shadow=g.createLinearGradient(0,top*1.5,0,bottom);
      shadow.addColorStop(0,'#190620c4');shadow.addColorStop(.55,'#ffc39623');shadow.addColorStop(1,'#170810b0');
      g.fillStyle=shadow;g.fill(lid);
      g.restore();
      const seam=new Path2D();
      seam.moveTo(-7,-2);
      seam.bezierCurveTo(w*.21,edge*1.23,w*.68,edge*1.23,w+1,inner);
      seam.bezierCurveTo(w*.68,edge*1.23-3,w*.21,edge*1.23-(profile.lashes?7:4),-7,-2);
      g.fillStyle='#160c13';g.fill(seam);
      if(profile.lashes){
        for(let i=1;i<=8;i++){
          const u=i/14,v=1-u;
          const x=w*(3*v*v*u*.21+3*v*u*u*.68+u*u*u);
          const y=edge*1.23*3*v*u+inner*u*u*u;
          g.strokeStyle='#190e18';g.lineWidth=2-u;
          g.beginPath();g.moveTo(x,y-2);
          g.quadraticCurveTo(x-4,y+3*blink,x-9+5*u,y-5+11*blink);
          g.stroke();
        }
      }
      g.restore();
    }
  }

  // The rear half of Leo's gold orbit disappears behind the globe.
  const gold=spark('#ffb332');
  const orbit=[[479,997],[454,993],[445,983],[449,971],[475,955],[541,922],
    [626,882],[700,850],[767,819],[793,801],[798,791],[791,782],[753,776]];
  function globe(p,time) {
    const a=time%3.7, b=time*1.11;
    for(let i=0;i<14;i++){
      const u=(a-i*.015)*4.6,j=Math.floor(u);
      if(j<0||j>=orbit.length-1)continue;
      const [x,y]=orbit[j], [nx,ny]=orbit[j+1];
      glow(p,mix(x,nx,u-j),mix(y,ny,u-j),34-i, (1-i/14)*.57*ease(u)*ease(12-u),gold);
    }
    glow(p,624+176*Math.cos(b),894+32*Math.sin(b),42);
    glow(p,625+116*Math.cos(b),891+170*Math.sin(b),29,.82);
  }

  // The two strands pass over and under each other at the centre.
  function weave(p,time) {
    for(const phase of [0,Math.PI*.83]){
      for(let i=0;i<17;i++){
        const u=time*1.72+phase-i*.021;
        const x=625+210*Math.sin(u), y=926-(68-7*Math.cos(u))*Math.sin(2*u);
        glow(p,x,y,33-i,(1-i/17)*(.49+.15*Math.cos(u)));
      }
    }
  }

  // A travelling highlight on the six petal tips meets a pair of
  // simultaneous strokes on the equality sign.
  const petals=[[626,764],[754,838],[753,970],[627,1042],[500,971],[499,838]];
  function blossom(p,time) {
    const phase=(time%3.6)/3.6;
    for(const [i,tip] of petals.entries()){
      const age=(phase-i*.115+1)%1;
      if(age<.23)glow(p,...tip,44,Math.sin(age/.23*Math.PI)**2);
    }
    if(phase>.76){
      const u=(phase-.76)/.24;
      for(const y of [891,918])glow(p,593+67*ease(u),y,28,.74*Math.sin(u*Math.PI));
    }
  }

  // Two pulses leave opposite edges together and meet at each crossing.
  function rings(p,time) {
    for(const side of [-1,1]){
      for(let i=0;i<12;i++){
        const u=time*1.9-i*.025;
        glow(p,625+side*(60+85*Math.cos(u)),918+83*Math.sin(u),34-i,(1-i/12)*.6);
      }
    }
  }

  function learn(p,time) {
    const columns=[[[499,870],[499,940],[499,1007]],[[626,814],[626,891],[626,961],[626,1032]],[[754,893],[754,974]]];
    for(let c=0;c<3;c++){
      const t=(time%2.75)-c*.72;
      columns[c].forEach((a,i)=>{
        const u=(t-i*.072)/.72;
        if(u>-.18 && u<1)glow(p,...a,58,1-Math.abs(u)*1.27);
        if(c===2||u<0||u>=1)return;
        for(const b of columns[c+1]){
          const lerp=v=>[mix(a[0],b[0],v),mix(a[1],b[1],v)];
          const tip=lerp(u);
          line(p,lerp(Math.max(u-.33,0)),tip,.77,3);
          glow(p,...tip,23,.75);
        }
      });
    }
  }

  function advance(p,dt) {
    p.time+=dt;
    const t=p.time;
    const follow=(key,to,rate=10)=>p[key]=mix(p[key],to,1-Math.exp(-dt*rate));
    if(t>=p.nextBlink){
      p.blinkAt=t;
      p.nextBlink=t+3.8+2.1*Math.random();
    }
    const age=t-p.blinkAt;
    p.blink=ease(age/.1)*ease((.31-age)/.17);
    // Reversing direction mid-gesture retraces the same easing curve.
    for(const part of ['left','right','mouth']){
      const duration=part==='mouth' ? .34 : .43;
      const step=dt/duration*(p.zone===part?1:-1);
      p.progress[part]=clamp(p.progress[part]+step);
      p[part==='mouth'?'smile':part]=ease(p.progress[part]);
    }
    follow('light',+['mouth','eyes','face'].includes(p.zone));
    follow('focus',+(p.zone==='symbol'),6);
    if(p.pointer) {
      follow('lx',p.pointer.x,25);
      follow('ly',p.pointer.y,25);
    }
    p.travel+=dt*(1+1.5*p.focus);
    if(p.zone==='symbol'){
      p.spin=clamp(p.spin+dt/.19);
      p.rotation+=(p.profile===profiles.ada?1.15:2.1)*p.spin*p.spin*dt;
    }else if(p.settle){
      const {from,to,start,duration,opacity}=p.settle;
      const k=(t-start)/duration;
      p.rotation=mix(from,to,ease(k));
      p.spin=opacity*(1-ease((t-start-duration+.05)/.18));
      if(!p.spin){p.rotation=0;p.settle=null}
    }
  }

  function render(p,dt) {
    const {g,profile,time,travel}=p;
    const ada=profile===profiles.ada;
    g.clearRect(profile.x||0,profile.y||0,p.size,p.size);
    if(ada){
      window.adaStreams?.(g,time,p.pointer,dt);
      // Share the cover's eyelids and lighting. The team portraits
      // have separate open and closed mouth poses.
      window.adaFace?.(g,{blink:p.blink,smile:0,light:p.light,lx:p.lx,ly:p.ly},face);
      if(p.spin)window.adaGem?.(g,p.rotation,p.spin);
      if(p.left>.002 || p.right>.002)window.adaHands?.(g,p,time);
    }else{
      window.teamBackdrop?.(p,dt);
      if(p.spin>.001)window.teamEmblems?.draw(p);
      eyelids(p);
      if(p.left>.002 || p.right>.002)window.teamHands?.draw(p);
    }
    if(p.smile>.001)window.teamSmiles?.draw(p);
    g.save();
    g.globalCompositeOperation='lighter';
    for(const [i,path] of p.paths.entries()){
      const period=2.9+i*.63;
      trace(p,path,((time+i*1.37)%period)/period,ada?19:34);
    }
    p.intensity=1-p.spin;
    if(p.emblem && p.intensity){
      trace(p,p.emblem,(travel/(ada?3.5:profile===profiles.cole?1.85:3.6))%1,ada?31:52);
      if(profile===profiles.cole){
        const phase=(travel/1.85)%1;
        const energy=Math.pow(Math.sin(phase*Math.PI),8);
        for(let i=1;i<profile.motif.length;i++)
          line(p,profile.motif[i-1],profile.motif[i],energy*.45,10,'#ff9d3a');
      }
    }
    if(p.intensity)profile.symbol?.(p,travel);
    p.intensity=1;
    if(!ada){
      // Slow reflected light across the shoulders and hands.
      const breath=.5+.5*Math.sin(time*1.37);
      glow(p,625,909,305,.08+.1*breath+.15*p.focus,p.ambient);
      for(const side of [-1,1])
        glow(p,627+310*side,932,200,.045+.06*breath+.19*p.focus,p.ambient);
      if(p.light>.005)glow(p,p.lx,p.ly,210,.16*p.light,p.ambient);
    }else if(p.focus>.002)glow(p,410,531,180,.15*p.focus,p.ambient);
    g.restore();
  }

  function zoneAt(p,{x,y}) {
    if(p.profile===profiles.ada){
      if(Math.abs(x-410)/138+Math.abs(y-532)/135<1)return 'symbol';
      if(y>491 && y<750 && x>196 && x<638)return x<410?'left':'right';
      if(Math.abs(x-410)<77 && Math.abs(y-353)<33)return 'mouth';
      if((Math.abs(x-332)<57 || Math.abs(x-484)<57) && Math.abs(y-205)<34)return 'eyes';
      if(p.g.isPointInPath(face,(x-56.5)*p.scale,(y-21.5)*p.scale))return 'face';
      return '';
    }
    if(window.teamSmiles?.hit(p,x,y))return 'mouth';
    const hand=window.teamHands?.hit(p,x,y);
    if(hand)return hand;
    if(window.teamEmblems?.hit(p,x,y))return 'symbol';
    const eyeY=(p.profile.eyes[0][1]+p.profile.eyes[1][1])/2;
    if(Math.abs(y-eyeY)<62 && Math.abs(x-627)<200)return 'eyes';
    if(y>70 && y<698 && Math.abs(x-627)<250)return 'face';
    return '';
  }
  function point(p,event){
    let next=null;
    if(event){
      const r=p.host.getBoundingClientRect();
      const x=(event.clientX-r.left)/r.width,y=(event.clientY-r.top)/r.height;
      if(Math.hypot(x-.5,y-.5)<=.5)
        next={x:x*p.size+(p.profile.x||0),y:y*p.size+(p.profile.y||0)};
    }
    const zone=next?zoneAt(p,next):'';
    if(zone!==p.zone){
      if(zone==='eyes' && p.time-p.blinkAt>.4){
        p.blinkAt=p.time;
        p.nextBlink=p.time+5;
      }
      if(zone==='symbol')p.settle=null;
      if(p.zone==='symbol'){
        const period=p.profile===profiles.ada?Math.PI/2:Math.PI*2;
        const to=Math.round(p.rotation/period)*period;
        const duration=.13+.22*Math.abs(to-p.rotation);
        p.settle={from:p.rotation,to,start:p.time,opacity:p.spin,duration};
      }
      if(next){p.lx=next.x;p.ly=next.y}
      p.zone=zone;
    }
    p.pointer=next;
  }

  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const portraits=new Map();
  const controls=new Set();
  let paused=reduced.matches,frame=0,last=0;
  function tick(now) {
    const dt=Math.min(.09,(now-last)/1000);
    if(dt>=.015){
      last=now;
      for(const p of portraits.values()){
        if(!p.visible)continue;
        p.pending+=dt;
        if(!p.pointer && !p.blink && !p.spin && !p.left && !p.right && !p.smile && p.pending<.031)continue;
        advance(p,p.pending);
        render(p,p.pending);
        p.pending=0;
      }
    }
    frame=requestAnimationFrame(tick);
  }
  function sync(){
    cancelAnimationFrame(frame);
    last=performance.now();
    let active=false;
    for(const [host,p] of portraits){
      if(!host.isConnected){
        observer?.unobserve(host);
        portraits.delete(host);
      }else if(p.visible){
        active=true;
      }
      if(paused||!p.visible||document.hidden){
        point(p,null);
        p.progress.left=p.progress.right=p.progress.mouth=0;
        p.left=p.right=p.smile=p.light=p.spin=p.focus=p.rotation=p.pending=0;
        p.settle=p.handWave=null;
        p.g.clearRect(p.profile.x||0,p.profile.y||0,p.size,p.size);
      }
    }
    if(!paused && active && !document.hidden)frame=requestAnimationFrame(tick);
    for(const button of controls){
      const label=paused?'Play animations':'Pause animations';
      button.dataset.paused=String(paused);
      button.title=label;
      (button.querySelector('[data-team-motion-label]')||button).textContent=label;
    }
  }
  const observer='IntersectionObserver' in window?new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const p=portraits.get(target);
      if(p)p.visible=isIntersecting;
    }
    sync();
  }):null;
  function mount(root=document){
    for(const host of root.querySelectorAll('[data-team-portrait]')){
      const profile=profiles[host.dataset.teamPortrait];
      if(!profile||portraits.has(host))continue;
      const canvas=document.createElement('canvas');
      const g=canvas.getContext('2d');
      if(!g)continue;
      const size=profile.size||1254;
      canvas.width=canvas.height=Math.min(size,768);
      canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
      canvas.setAttribute('aria-hidden','true');
      const scale=canvas.width/size;
      g.scale(scale,scale);
      g.translate(-(profile.x||0),-(profile.y||0));
      g.lineCap='round';
      host.append(canvas);
      const p={
        host,profile,size,scale,g,visible:!observer,paths:profile.traces.map(route),flare:spark(profile.hue),ambient:spark(profile.hue,true),
        emblem:profile.motif?route(profile.motif):null,zone:'',pointer:null,time:0,pending:0,travel:0,
        blinkAt:-1,nextBlink:1.7+Math.random()*2,blink:0,lx:0,ly:0,light:0,left:0,right:0,
        focus:0,spin:0,rotation:0,settle:null,smile:0,progress:{left:0,right:0,mouth:0},intensity:1
      };
      portraits.set(host,p);
      observer?.observe(host);
      const enter=e=>{if(!paused)point(p,e)};
      const leave=()=>point(p,null);
      for(const type of ['pointerenter','pointermove','pointerdown'])host.addEventListener(type,enter);
      for(const type of ['pointerleave','pointercancel'])host.addEventListener(type,leave);
      host.addEventListener('pointerup',e=>{if(e.pointerType==='touch')leave()});
    }
    for(const button of root.querySelectorAll('[data-team-motion]')){
      if(controls.has(button))continue;
      controls.add(button);
      button.hidden=false;
      button.addEventListener('click',()=>{paused=!paused;sync()});
    }
    sync();
  }
  reduced.addEventListener('change',()=>{paused=reduced.matches;sync()});
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('blur',()=>portraits.forEach(p=>point(p,null)));
  window.AdaTeamPortraits={mount};
  mount();
})();
