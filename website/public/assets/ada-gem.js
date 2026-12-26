/* Rotating octahedron, drawn in the coordinates of ada-logo.png. */
(() => {
  'use strict';
  const cx=410.5, cy=532, rx=128.5, ry=125, half=175;
  const layer=()=>{
    const c=document.createElement('canvas');
    c.width=c.height=2*half;
    return c.getContext('2d');
  };
  const clamp=t=>Math.max(0,Math.min(1,t));
  const smooth=t=>clamp(t)**2*(3-2*clamp(t));
  const surface=layer(), ground=layer(), glow=layer();
  surface.translate(half,half);
  surface.lineJoin=surface.lineCap='round';

  // Replace the fixed lattice with the colour of the space between her hands.
  // The soft edge is narrow near her fingers and chin. Blend the entire scene
  // once at the end so the overlay never darkens the face during a transition.
  const mask=ground.createImageData(2*half,2*half);
  for(let i=0;i<mask.data.length;i+=4){
    const x=Math.abs((i/4)%(2*half)-half+.5);
    const y=Math.floor(i/(8*half))-half+.5;
    const edge=(x/rx+Math.abs(y)/ry-1)*89.6;
    const feather=y<0 ? 18-13*smooth((-y-54)/36) : 11-8*smooth((y-43)/35);
    const side=smooth((x-104)/22)*(1-smooth(Math.abs(y)/30));
    const opacity=(1-smooth((edge-4.5-6*side)/(feather+5*side)))*(1-smooth((x-139)/6));
    if(!opacity) continue;
    const reflection=Math.exp(-(x*x+y*y)/17000);
    const warmth=smooth((y+18)/145);
    const chin=smooth((-y-98)/27);
    mask.data[i]=22+28*reflection+40*warmth+89*chin;
    mask.data[i+1]=5+6*reflection+10*warmth+31*chin;
    mask.data[i+2]=33+27*reflection+32*warmth+53*chin;
    mask.data[i+3]=255*opacity;
  }
  ground.putImageData(mask,0,0);
  const radiance=glow.createRadialGradient(half,half,0,half,half,half);
  radiance.addColorStop(0,'#fff8ff');
  radiance.addColorStop(.12,'#ffbcf3ee');
  radiance.addColorStop(.25,'#ff48b88a');
  radiance.addColorStop(.54,'#ff1da62f');
  radiance.addColorStop(1,'#ff198e00');
  glow.fillStyle=radiance;
  glow.fillRect(0,0,half*2,half*2);
  const g=surface;
  function light(p,r,strength){
    g.globalAlpha=strength;
    g.drawImage(glow.canvas,p.x-r,p.y-r,2*r,2*r);
  }
  function stroke(path,width,color,alpha){
    g.lineWidth=width;
    g.strokeStyle=color;
    g.globalAlpha=alpha;
    g.stroke(path);
  }
  function segment(path,a,b){
    path.moveTo(a.x,a.y);
    path.lineTo(b.x,b.y);
  }
  function node(p,r,strength){
    light(p,r*6.8,.78*strength);
    g.beginPath();
    g.arc(p.x,p.y,r,0,2*Math.PI);
    g.globalAlpha=strength;
    g.fillStyle='#fff4ff';
    g.fill();
  }
  function crystal(angle){
    const turn=Math.sin(2*angle)**2;
    const tilt=.177*turn, sin=Math.sin(tilt), cos=Math.cos(tilt);
    // Camera distance varies continuously to reproduce the orthographic
    // pose of the still artwork at multiples of a quarter turn.
    function project(x,y,z){
      const depth=z*cos+y*sin;
      const k=1/(1-.092*turn*depth);
      return {x:rx*x*k, y:ry*(y*cos-z*sin)*k,z:depth};
    }
    const ring=Array.from({length:4},(_,i)=>{
      const t=angle+i*Math.PI/2;
      return {x:Math.sin(t),z:Math.cos(t)};
    });
    const corners=ring.map(v=>project(v.x,0,v.z));
    const faces=[];
    for(let i=0;i<4;i++){
      const a=ring[i], b=ring[(i+1)%4];
      for(const sign of [-1,1]){
        const at=(u,v)=>project(a.x*u+b.x*v,sign*(1-u-v),a.z*u+b.z*v);
        const facing=((a.z+b.z)*cos+sign*sin)/Math.sqrt(3);
        faces.push({at,facing});
      }
    }
    faces.sort((a,b)=>a.facing-b.facing);
    g.globalCompositeOperation='lighter';
    for(const {at,facing} of faces){
      const front=smooth((facing+.06)/.40);
      const power=.19+.81*front;
      const apex=at(0,0), a=at(1,0), b=at(0,1);
      const face=new Path2D();
      segment(face,apex,a);
      face.lineTo(b.x,b.y);
      face.closePath();
      g.fillStyle='#ee409a';
      g.globalAlpha=.015+front*(.036+.11*Math.max(0,facing-.4));
      g.fill(face);
      // Barycentric subdivisions follow the faces, including their back edges.
      const grid=new Path2D(), acrossA=new Path2D(), acrossB=new Path2D();
      for(let i=1;i<5;i++){
        const f=i/5;
        segment(grid,at(f,0),at(0,f));
        segment(acrossA,at(0,f),at(1-f,f));
        segment(acrossB,at(f,0),at(f,1-f));
      }
      stroke(grid,3,'#ff2188',power*.15);
      stroke(grid,1.1,'#ff95d2',power*.64);
      for(const [lines,end] of [[acrossA,a],[acrossB,b]]){
        const emphasis=clamp(end.z**2);
        stroke(lines,3,'#ff2188',power*.15*emphasis);
        stroke(lines,.83+.27*emphasis,'#ff9edc',power*.32*(1+emphasis));
      }
      for(let i=1;i<5;i++) for(let j=1;j<5-i;j++){
        const p=at(i/5,j/5);
        node(p,1.35+Math.max(0,p.z)*.65,power*.86);
      }
    }
    const top=project(0,-1,0), bottom=project(0,1,0);
    for(let i=0;i<4;i++){
      const a=corners[i], b=corners[(i+1)%4];
      for(const [end,depth] of [[b,(a.z+b.z)/2],[top,a.z],[bottom,a.z]]){
        const edge=new Path2D();
        segment(edge,a,end);
        const energy=.26+.74*smooth((depth+.58)/.57);
        stroke(edge,18,'#ff009a',.055*energy);
        stroke(edge,8,'#ff1789',.15*energy);
        stroke(edge,4,'#ff3fb1',.36*energy);
        stroke(edge,1.8,'#ffdfef',energy);
        for(let j=1;j<5;j++){
          // Project the divisions at their physical distance along the edge.
          const t=j/5;
          const f=t*(1-.092*turn*end.z)/(1-.092*turn*(a.z+(end.z-a.z)*t));
          const p={x:a.x+(end.x-a.x)*f,y:a.y+(end.y-a.y)*f};
          node(p,1.8+Math.max(0,depth)*.9,energy*.86);
        }
      }
    }
    for(const p of [...corners,top,bottom]){
      const energy=.23+.77*smooth((p.z+.68)/.68);
      light(p,44,.46*energy);
      node(p,5.25,energy);
    }
    g.globalAlpha=1;
    g.globalCompositeOperation='source-over';
  }
  window.adaGem=function(ctx,angle,amount){
    if(amount<=0) return;
    g.clearRect(-half,-half,2*half,2*half);
    g.drawImage(ground.canvas,-half,-half);
    crystal(angle);
    ctx.save();
    ctx.globalAlpha=clamp(amount);
    ctx.drawImage(g.canvas,cx-half,cy-half);
    ctx.restore();
  };
})();
