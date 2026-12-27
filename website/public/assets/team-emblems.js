/* Rotating light sculptures, registered to the 1254px portraits.
   Each model projects onto the painted emblem at angle zero. */
(() => {
  'use strict';
  const tau=2*Math.PI;
  const models={
    // The last path follows the part of the shirt lit by the original drawing.
    leo:{render:globe,x:625,y:891,rx:218,ry:197,ink:'#3978ff',cloth:['#111033','#080724','#15102e'],
      cover:'M397 815 Q413 751 509 743 Q631 672 728 741 Q836 753 850 828 L847 954 Q802 995 771 1014 Q750 1027 701 1057 L649 1105 L606 1105 L554 1056 Q512 1021 469 1011 Q434 981 398 966Z'},
    anna:{render:constellation,x:632,y:891,rx:239,ry:176,ink:'#34fc98',cloth:['#060715','#091217','#102024'],
      cover:'M402 948 Q420 817 544 809 Q621 798 710 749 Q853 726 883 862 L757 958 L619 1020 L533 1034 L448 992Z'},
    cole:{render:bolt,x:644,y:891,rx:161,ry:180,ink:'#ff7113',cloth:['#0b0611','#150a13','#1d0e15'],
      cover:'M441 823 Q580 752 711 731 L794 722 L812 914 L723 1024 L614 1054 L563 1062 L475 995Z'},
    lisa:{render:ribbon,x:625,y:925,rx:241,ry:118,ink:'#0aeaff',cloth:['#071525','#081b2a','#10272f'],
      cover:'M389 935 C387 806 503 821 607 824 C741 833 868 777 860 945 Q828 980 769 1025 Q635 1052 490 1023 Q426 975 389 935Z'},
    jake:{render:cube,x:626,y:896,rx:191,ry:184,ink:'#bd5cff',cloth:['#100828','#180d34','#25113d'],
      cover:'M428 835 Q464 765 629 736 Q803 753 830 846 L803 992 L647 1081 L574 1063 L455 987Z'},
    iris:{render:flower,x:626,y:904,rx:146,ry:149,ink:'#ff433e',cloth:['#130913','#1a0b19','#280f19'],
      cover:'M467 845 Q487 786 566 792 Q577 741 626 735 Q679 741 686 792 Q761 786 786 845 L786 976 Q767 1012 685 1010 Q660 1068 626 1070 Q588 1067 567 1010 Q481 1012 467 976Z'},
    tess:{render:rings,x:625,y:918,rx:153,ry:100,ink:'#23ffcf',cloth:['#0a0d17','#090c14','#100e1a'],
      cover:'M464 904 Q473 782 623 833 Q757 785 787 898 Q810 1042 631 1005 Q455 1046 464 904Z'},
    milo:{render:network,x:626,y:923,rx:168,ry:151,ink:'#ffb117',cloth:['#0f080c','#211313','#2b1c14'],
      cover:'M440 849 L625 794 L808 847 L810 991 L699 1059 L578 1075 L516 1013 L469 996Z'}
  };
  function layer(){
    const canvas=document.createElement('canvas');
    canvas.width=600;canvas.height=520;
    const ctx=canvas.getContext('2d');
    ctx.translate(-326,-638);
    ctx.lineJoin=ctx.lineCap='round';
    return ctx;
  }
  const g=layer();
  // Cache only the shirt patch. Feather its border, keeping the hands and
  // collar clear. Composite the patch and its new geometry as a single frame.
  function backdrop(model){
    if(model.patch)return model.patch;
    const ctx=layer(),cover=new Path2D(model.cover);
    const shade=ctx.createLinearGradient(0,model.y-model.ry,0,model.y+model.ry);
    model.cloth.forEach((color,i)=>shade.addColorStop(i/2,color));
    ctx.strokeStyle=ctx.fillStyle=shade;
    for(let width=48;width>0;width-=3){
      ctx.globalAlpha=(1-width/50)**2.4;
      ctx.lineWidth=width;
      ctx.stroke(cover);
    }
    ctx.globalAlpha=1;
    ctx.fill(cover);
    model.patch=ctx.canvas;
    return model.patch;
  }
  const clamp=x=>Math.max(0,Math.min(1,x));
  function beam(curve,color,width,power=1){
    g.strokeStyle=color;
    for(const [w,a] of [[26,.015],[19,.024],[14,.035],[10,.054],[7,.087],[4.6,.145],[3,.25],[1.95,.31]]){
      g.lineWidth=w*width;g.globalAlpha=clamp(a*power);g.stroke(curve);
    }
    g.strokeStyle='#fff';
    g.lineWidth=1.32*width;g.globalAlpha=clamp(power*.70);g.stroke(curve);
  }
  function segment(a,b,color,width,power){
    const path=new Path2D();
    path.moveTo(a[0],a[1]);path.lineTo(b[0],b[1]);
    beam(path,color,width,power);
  }
  function star([x,y,z=0],color,radius=6,power=1){
    const r=radius*(1+z*.0008),h=6*r;
    const shine=g.createRadialGradient(x,y,r*.5,x,y,h);
    shine.addColorStop(0,'#fff');
    shine.addColorStop(.12,color);
    shine.addColorStop(.3,color+'78');
    shine.addColorStop(.6,color+'22');
    shine.addColorStop(1,color+'00');
    g.globalAlpha=clamp(power);
    g.fillStyle=shine;g.fillRect(x-h,y-h,2*h,2*h);
    g.beginPath();g.arc(x,y,r,0,tau);g.fillStyle='#fff';g.fill();
  }
  // Rotate about an axis in the xz plane, then project from a finite
  // distance. A positive z brings a vertex nearer to the viewer.
  function camera(model,angle,inclination,shrink=0){
    const s=Math.sin(inclination),c=Math.cos(inclination);
    const a=Math.sin(angle),b=Math.cos(angle);
    return (px,py,z=0)=>{
      const x=px-model.x,y=py-model.y;
      const orbit=x*c-z*s,axis=x*s+z*c;
      const across=orbit*b-y*a,down=orbit*a+y*b;
      const depth=c*axis-s*across;
      const scale=(1-shrink*a*a)/(1-depth/1250);
      // The two wide clusters lift together to clear Anna’s fingertips.
      const rise=model===models.anna?24*(1-b**8):0;
      return [model.x+scale*(s*axis+c*across),model.y+scale*down-rise,depth];
    };
  }
  function lattice(points,edges,color,width,intensity,radius){
    for(const [i,j] of edges){
      const a=points[i],b=points[j];
      segment(a,b,color,width,intensity*(1+(a[2]+b[2])/780));
    }
    points.forEach((point,i)=>{
      const r=Array.isArray(radius)?radius[i]:radius;
      if(r)star(point,color,r,.95+point[2]/520);
    });
  }
  function constellation(m,t){
    const project=camera(m,t,.65,.12);
    const points=[[455,890],[430,966],[546,1011],[600,987],[524,940],[527,861],
      [748,826],[734,765],[811,790],[840,844],[775,884],[727,917]].map(p=>project(...p));
    const edges=[[0,1],[1,2],[2,3],[2,4],[3,4],[4,0],[4,1],[4,5],[5,0],
      [6,7],[7,8],[8,9],[9,10],[10,11],[6,8],[6,9],[6,10],[6,11]];
    segment(points[4],points[6],m.ink,1.45,1);
    lattice(points,edges,m.ink,.78,.45,[5,4,5,4,10,4,10,4,4,4,4,4]);
  }
  function bolt(m,t){
    const project=camera(m,t,.47,.1);
    const points=[[736,743],[624,784],[553,902],[618,906],[560,1044],[718,880],[654,879],
      [681,794],[643,963],[601,968]].map(p=>project(...p));
    for(let i=0;i<7;i++)segment(points[i],points[(i+1)%7],m.ink,1.24,1);
    lattice(points,[[1,7],[7,2],[1,6],[2,6],[6,3],[3,5],[3,8],[8,9],[9,4]],m.ink,.72,.53,
      [6,5,5,5,6,5,5,1.4,1.4,1.4]);
  }
  // The six petals are two continuous contours with shared points of
  // light. Reflect each quarter before projecting so that the lower
  // petals end just above the resting fingertips.
  function flower(m,t){
    const project=camera(m,t,.52,.06);
    const outer=new Path2D(),inner=new Path2D();
    const xy=([x,y])=>[x,y];
    for(const side of [-1,1])for(const end of [-1,1]){
      const at=(x,y)=>project(m.x+side*x,906+(end<0?-y:y*136/142));
      const tip=at(0,142),corner=at(127,68);
      outer.moveTo(...xy(tip));
      outer.bezierCurveTo(...xy(at(29,132)),...xy(at(61,86)),...xy(at(29,60)));
      outer.bezierCurveTo(...xy(at(56,92)),...xy(at(95,92)),...xy(corner));
      outer.bezierCurveTo(...xy(at(129,36)),...xy(at(113,-3)),...xy(at(74,0)));
      inner.moveTo(...xy(tip));
      inner.bezierCurveTo(...xy(at(17,130)),...xy(at(44,84)),...xy(at(19,47)));
      inner.bezierCurveTo(...xy(at(50,81)),...xy(at(91,77)),...xy(corner));
      inner.bezierCurveTo(...xy(at(119,35)),...xy(at(93,0)),...xy(at(56,0)));
      if(side<0)star(tip,m.ink,7.6,1.13);
      star(corner,m.ink,7.6,1.13);
    }
    beam(outer,m.ink,1.22,1);
    beam(inner,m.ink,.95,.92);
    for(const y of [891,918]){
      segment(project(595,y),project(658,y),m.ink,2.9,1.24);
      const bar=new Path2D();
      for(const [u,v] of [[593,-4],[660,-4],[660,4],[593,4]]){
        const [x,b]=project(u,y+v);
        bar.lineTo(x,b);
      }
      g.globalAlpha=1;
      g.fillStyle='#fff';
      g.fill(bar);
    }
  }
  // The two ring planes tilt in opposite directions. Their front and
  // back arcs exchange places at the two crossings.
  function rings(m,t){
    const project=camera(m,t,.52,.2);
    for(const side of [-1,1]){
      const points=[];
      for(let j=0;j<=84;j++){
        const a=tau*j/84, y=Math.sin(a);
        points.push(project(m.x+side*(60+85*Math.cos(a)),m.y+83*y,side*25*y));
      }
      for(const near of [false,true]){
        const arc=new Path2D();
        for(let j=1;j<points.length;j++){
          const [x,y,z]=points[j],prev=points[j-1];
          if(((prev[2]+z)>0)!==near)continue;
          arc.moveTo(prev[0],prev[1]);arc.lineTo(x,y);
        }
        beam(arc,m.ink,2.4,near?1.2:.87);
      }
      for(const index of [5,21,57]){
        const node=points[index];
        star(node,m.ink,5,.95+node[2]/420);
      }
    }
  }
  function network(m,t){
    const project=camera(m,t,.57);
    const points=[[499,871],[499,939],[499,1006],[627,814],[627,888],[627,960],
      [627,1036],[754,894],[754,974]].map(p=>project(...p));
    const links=[[0,1],[1,2],[3,4],[4,5],[5,6],[7,8]];
    for(let mid=3;mid<=6;mid++)for(const end of [0,1,2,7,8])links.push([mid,end]);
    lattice(points,links,m.ink,.81,.41,7.7);
  }
  // Three intertwining threads twist about the long axis of the infinity sign.
  function ribbon(m,t){
    const c=Math.cos(t),s=Math.sin(t);
    const threads=[];
    for(let k=0;k<3;k++){
      const path=new Path2D();
      for(let j=0;j<=120;j++){
        const u=tau*j/120;
        const y=-(72-k*k*7)*Math.sin(2*u)-4*Math.sin(u);
        const z=(52+12*k)*Math.cos(u);
        const depth=y*s+z*c;
        const x=212*Math.sin(u)*Math.sqrt(1-depth*depth/520000);
        path.lineTo(m.x+x,m.y+y*c-z*s);
        if(k===0&&j<120&&j%15===0&&j!==60)
          threads.push([m.x+x,m.y+y*c-z*s,depth]);
      }
      beam(path,m.ink,k===0?2.25:1.52,k===0?.83:.61);
    }
    threads.forEach(p=>star(p,m.ink,7.45,.98+p[2]/290));
  }
  // Opposing faces of the cube have different edge intensities. The rear
  // corner disappears gradually as it rotates out behind a lit face.
  function cube(m,t){
    const s=Math.sin(t+Math.PI/4),c=Math.cos(t+Math.PI/4);
    const tilt=.407+.16*Math.sin(t),ct=Math.cos(tilt),st=Math.sin(tilt);
    const points=Array.from({length:8},(_,i)=>{
      const x=i&1?1:-1,y=i&2?1:-1,z=i&4?1:-1;
      const depth=x*s+z*c;
      const faces=[x*s*ct,-y*st,z*c*ct];
      return [m.x+104*(x*c-z*s),m.y+104*(y*ct+depth*st),104*(depth*ct-y*st),faces];
    });
    points.forEach((point,i)=>{
      for(let axis=0;axis<3;axis++){
        if(i&(1<<axis))continue;
        const end=points[i|(1<<axis)];
        const front=Math.max(point[3][(axis+1)%3],point[3][(axis+2)%3]);
        segment(point,end,m.ink,1.22,.28+.72*clamp(.5+2*front));
      }
      star(point,m.ink,6.3,.06+.92*clamp(.5+2*Math.max(...point[3])));
    });
  }
  // A tilted globe with a gold ring. The far side of the ring is occulted
  // by the sphere, while the foreground arc passes over the meridians.
  function globe(m,t){
    const a=Math.cos(t),b=Math.sin(t),r=174-8*b*b;
    const tilt=.181+.31*b,ct=Math.cos(tilt),st=Math.sin(tilt);
    const project=(x,y,z)=>[m.x+r*(x*a-y*b),m.y+r*(y*a+x*b),r*z];
    const onSphere=(lon,lat)=>{
      const x=Math.sin(lon)*Math.cos(lat),y=Math.sin(lat),z=Math.cos(lon)*Math.cos(lat);
      return project(x,y*ct+z*st,z*ct-y*st);
    };
    function curve(fn,color,width,strength,visibleSide=0){
      const path=new Path2D();
      let join=false;
      for(let j=0;j<=100;j++){
        const [x,y,z]=fn(tau*j/100);
        if(z*visibleSide<0&&Math.hypot(x-m.x,y-m.y)<r){join=false;continue}
        if(join)path.lineTo(x,y);
        else path.moveTo(x,y);
        join=true;
      }
      beam(path,color,width,strength);
    }
    const edge=new Path2D();
    edge.arc(m.x,m.y,r,0,tau);
    beam(edge,m.ink,1.22,.91);
    for(let i=0;i<3;i++)
      curve(u=>onSphere(t+(i-1)*Math.PI/4,u),m.ink,1,.76);
    for(const latitude of [-.61,0,.61])
      curve(u=>onSphere(u,latitude),m.ink,1,.81,Math.sign(latitude));
    const gold='#ffae41';
    const orbit=u=>{
      const x=1.13*Math.cos(u),z=1.13*Math.sin(u),y=z*(-.065+.15*b);
      return project(x*.898+y*.44,y*.898-x*.44,z);
    };
    curve(orbit,gold,1.03,1,1);
    for(let i=0;i<4;i++)star(project(Math.cos(i*tau/4),Math.sin(i*tau/4),0),gold,6.7);
    for(let i=0;i<4;i++)star(onSphere(t+i*Math.PI/2,0),m.ink,3.1);
  }
  function draw(p){
    const model=models[p.host.dataset.teamPortrait];
    if(!model||!g||p.spin<=0)return;
    g.clearRect(326,638,600,520);
    g.drawImage(backdrop(model),326,638);
    g.save();
    g.globalCompositeOperation='lighter';
    model.render(model,p.rotation);
    g.restore();
    p.g.save();
    p.g.globalAlpha=clamp(p.spin);
    p.g.drawImage(g.canvas,326,638);
    p.g.restore();
  }
  function hit(p,x,y){
    const m=models[p.host.dataset.teamPortrait];
    if(!m)return false;
    const dx=x-m.x,dy=y-m.y;
    // Allow the pointer to follow the rotating extremities of long objects.
    if(p.zone==='symbol'&&Math.hypot(dx,dy)<Math.max(m.rx,m.ry))return true;
    return (dx/m.rx)**2+(dy/m.ry)**2<1.24;
  }
  window.teamEmblems={draw,hit};
})();
