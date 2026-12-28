// Canvas rendering keeps the DOM independent of manuscript size. Model
// coordinates stay in 3D, including when a drag moves a whole branch.
(() => {
  'use strict';
  const colors={
    root:'#c3a3ff', import:'#ff686c', inheritor:'#4fe4a1',
    section:'#ffffff',subsection:'#a5afc4',
    axiom:'#ff5b63',assumption:'#ff5b63',theorem:'#ffdc54',conclusion:'#ffdc54',
    subargument:'#ff993d',axiomFormulator:'#4ca5ff',theoremFormulator:'#ff80cb'
  };
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const tau=Math.PI*2;
  const hierarchyColor='#ffc05c';
  function arrowhead(path,x,y,u,v,size){
    path.moveTo(x,y);
    path.lineTo(x-size*(u-.47*v),y-size*(v+.47*u));
    path.lineTo(x-size*(u+.47*v),y-size*(v-.47*u));
    path.closePath();
  }
  // Place the marker along the exposed shaft, clear of the child's
  // expansion ring and the label normally drawn just below it.
  function hierarchyArrow(lines,heads,a,b,size){
    const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
    const gap=length-a.r-b.r;
    if(gap<=0)return;
    const u=dx/length,v=dy/length;
    lines.moveTo(a.x+a.r*u,a.y+a.r*v);
    lines.lineTo(b.x-b.r*u,b.y-b.r*v);
    const s=Math.min(size,gap*.4);
    if(s<2)return;
    const d=a.r+gap*.54+s*.5;
    arrowhead(heads,a.x+d*u,a.y+d*v,u,v,s);
  }
  function basis(yaw,pitch){
    const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
    return {
      rotate:({x,y,z})=>({x:c*x+s*z,y:b*s*x+a*y-b*c*z,z:-a*s*x+b*y+a*c*z}),
      inverse:(x,y,z)=>({x:c*x+s*b*y-s*a*z,y:a*y+b*z,z:s*x-c*b*y+c*a*z})
    };
  }
  function sprite(color){
    const img=document.createElement('canvas');
    img.width=img.height=128;
    const pen=img.getContext('2d');
    let glow=pen.createRadialGradient(64,64,22,64,64,64);
    glow.addColorStop(0,color+'58');glow.addColorStop(1,color+'00');
    pen.fillStyle=glow;pen.fillRect(0,0,128,128);
    const g=pen.createRadialGradient(54,50,1,62,61,34);
    g.addColorStop(0,'white');g.addColorStop(.42,color);g.addColorStop(.72,color);g.addColorStop(1,color+'91');
    pen.fillStyle=g;pen.beginPath();pen.arc(64,64,30,0,tau);pen.fill();
    return img;
  }
  class Space {
    constructor(canvas,actions){
      this.canvas=canvas;
      this.pen=canvas.getContext('2d');
      this.actions=actions;
      this.mode='orbit';
      this.labels=true;
      this.sprites=new Map([...new Set(Object.values(colors))].map(c=>[c,sprite(c)]));
      this.points=new Map();
      this.offsets=new Map();
      this.reset();
      this.bind();
      this.resize=new ResizeObserver(()=>this.size());
      this.resize.observe(canvas);
      this.size();
    }
    size(){
      const rect=this.canvas.getBoundingClientRect();
      this.w=rect.width;this.h=rect.height;
      const dpr=Math.min(devicePixelRatio||1,2);
      this.canvas.width=Math.round(this.w*dpr);
      this.canvas.height=Math.round(this.h*dpr);
      this.pen.setTransform(dpr,0,0,dpr,0,0);
      if(this.graph)this.places=ADAArgumentGraph.layout(this.graph,this.w/this.h);
      this.fit();
    }
    reset(){
      this.offsets.clear();
      // Keep screen height independent of horizontal distance in the
      // initial view, even for a band thousands of nodes across.
      this.yaw=-.14;this.pitch=0;this.scale=1;this.x=this.y=0;
      this.hover=null;
      this.actions.hover(null);
      this.fit();
    }
    get tree(){return this.graph.tree}
    setGraph(graph,reset=false){
      const anchor=[...graph.selected][0];
      const previous=this.points.get(anchor);
      const zoom=this.scale;
      const retain=!reset&&previous&&this.scale>this.baseScale*1.2;
      this.graph=graph;
      if(reset) this.reset();
      this.hover=null;
      this.actions.hover(null);
      this.places=ADAArgumentGraph.layout(graph,this.w/this.h);
      this.visible=[];this.labelBoxes=[];
      this.points=new Map(graph.shown.map(n=>[n.id,{n}]));
      this.fit();
      // Keep the active branch under the pointer when exploring up close.
      if(retain&&this.points.has(anchor)){
        const p=this.points.get(anchor);
        this.scale=Math.max(zoom,this.baseScale);
        this.x=previous.x-this.w/2-p.u*this.scale;
        this.y=previous.y-this.h/2-p.v*this.scale;
      }
    }
    positions(){
      const view=basis(this.yaw,this.pitch);
      // Offsets are local to the parent. Hidden descendants therefore
      // follow their branch without accumulating rounding errors.
      for(const [id,p] of this.points){
        const base=this.places.get(id),parent=this.points.get(p.n.parent);
        const local=this.offsets.get(id);
        const dx=p.dx=(local?.x||0)+(parent?.dx||0);
        const dy=p.dy=(local?.y||0)+(parent?.dy||0);
        const dz=p.dz=(local?.z||0)+(parent?.dz||0);
        const pos=view.rotate({x:base.x+dx,y:base.y+dy,z:base.z+dz});
        p.u=pos.x;p.v=pos.y;p.depth=pos.z;
      }
    }
    fit(){
      if(!this.points.size||!this.w||!this.h)return;
      this.positions();
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,z=100;
      for(const p of this.points.values()){
        x0=Math.min(x0,p.u);x1=Math.max(x1,p.u);
        y0=Math.min(y0,p.v);y1=Math.max(y1,p.v);
        z=Math.max(z,Math.abs(p.depth));
      }
      this.depthRange=Math.max(z,(x1-x0+y1-y0)*.19);
      const marginX=Math.min(this.w*.17,122),marginY=Math.min(this.h*.22,112);
      this.baseScale=this.scale=Math.min(2.6,(this.w-2*marginX)/Math.max(1,x1-x0),(this.h-2*marginY)/Math.max(1,y1-y0));
      this.x=-(x0+x1)/2*this.scale;
      this.y=-(y0+y1)/2*this.scale;
      this.draw();
    }
    framePair(from,to){
      const a=this.points.get(from),b=this.points.get(to);
      if(!a||!b)return;
      this.scale=Math.min(3,this.w*.65/Math.max(Math.abs(a.u-b.u),1),this.h*.56/Math.max(Math.abs(a.v-b.v),1));
      this.x=-(a.u+b.u)/2*this.scale;
      this.y=-(a.v+b.v)/2*this.scale;
      this.draw();
    }
    focus(id,zoom=true){
      if(!this.points.has(id))return;
      this.positions();
      const p=this.points.get(id);
      if(zoom)this.scale=Math.max(this.scale,1.35);
      this.x=-p.u*this.scale;
      this.y=-p.v*this.scale;
      this.draw();
    }
    orbit(dx,dy){
      const id=this.graph?.selected.values().next().value;
      const anchor=this.points.get(id);
      const previous=basis(this.yaw,this.pitch);
      this.yaw+=dx;this.pitch+=dy;
      if(anchor&&this.scale>this.baseScale*1.2){
        const world=previous.inverse(anchor.u,anchor.v,anchor.depth);
        const after=basis(this.yaw,this.pitch).rotate(world);
        this.x+=(anchor.u-after.x)*this.scale;
        this.y+=(anchor.v-after.y)*this.scale;
        anchor.u=after.x;anchor.v=after.y;anchor.depth=after.z;
      }
    }
    zoom(factor,px=0,py=0){
      if(!this.points.size)return;
      const next=clamp(this.scale*factor,this.baseScale*.15,14);
      this.x=px+(this.x-px)*next/this.scale;
      this.y=py+(this.y-py)*next/this.scale;
      this.scale=next;this.draw();
    }
    move(ids,x,y,z){
      const d=basis(this.yaw,this.pitch).inverse(x/this.scale,y/this.scale,z/this.scale);
      for(const id of ids){
        const o=this.offsets.get(id)||{x:0,y:0,z:0};
        o.x+=d.x;o.y+=d.y;o.z+=d.z;
        this.offsets.set(id,o);
      }
      this.draw();
    }
    draw(){
      if(this.frame)return;
      this.frame=requestAnimationFrame(()=>{this.frame=0;this.paint()});
    }
    paint(){
      if(!this.points.size)return;
      const g=this.graph,ctx=this.pen,w=this.w,h=this.h;
      ctx.clearRect(0,0,w,h);
      this.positions();
      const selected=g.selected,hover=this.hover;
      // Reserve individual highlights for readable selections. When a
      // lasso encloses thousands of nodes, keep the edge batches intact.
      const bulk=selected.size>350;
      const hot=id=>id===hover||(!bulk&&selected.has(id));
      // The entire directional branch belongs to its focus theory. Keep
      // distant levels readable until another node is selected or hovered.
      const wholeBranch=g.direction&&selected.size===1&&selected.has(g.root);
      const focus=!!hover||selected.size>0&&!wholeBranch,neighbors=new Set();
      const size=clamp(Math.pow(this.scale,.52),.18,1.65);
      const visible=[];
      let peak=0;
      for(const p of this.points.values()){
        p.x=this.x+w/2+p.u*this.scale;
        p.y=this.y+h/2+p.v*this.scale;
        p.z=clamp(p.depth/this.depthRange,-1,1);
        // Rescale as large theories leave the viewport, so a zoomed-in
        // proof can show the differences between its individual steps.
        const outside=Math.max(-p.x,p.x-w,-p.y,p.y-h)-38;
        if(outside<=0)visible.push(p);
        if(p.n.complexityUnits&&outside<140){
          const weight=outside<=0?1:(1-outside/140)**2;
          peak=Math.max(peak,p.n.complexityUnits*weight);
        }
      }
      for(const p of this.points.values()){
        const n=p.n;
        // Encode complexity in projected area, independent of depth and
        // selection. A small minimum marker keeps tiny steps selectable.
        const measured=Number.isSafeInteger(n.complexityUnits)&&peak;
        const radius=measured?22*Math.sqrt(Math.min(1,n.complexityUnits/peak)):
          n.kind==='root'?15:['section','inheritor','import'].includes(n.kind)?11:n.children.length?8:6;
        p.r=Math.max(size*radius,Math.min(4,size*5),1.5);
      }
      const sparse=visible.length<900;
      if(this.tree.length)this.paintHierarchy(sparse,focus,hot,neighbors);
      // Render selected links last, so a dense bundle cannot cover them.
      const accents=[],batches=[new Path2D(),new Path2D()];
      const batch=!sparse&&g.links.length>1500;
      const strength=clamp(4/Math.sqrt(g.links.length||1),.19,.74);
      for(const link of g.links){
        const a=this.points.get(link.from),b=this.points.get(link.to);
        if(hot(link.from)||hot(link.to)){
          neighbors.add(link.from);neighbors.add(link.to);
          accents.push(link);
        }else if(this.inBounds(a,b)){
          if(batch){
            // Draw each layer in one stroke. This limits overdraw and
            // keeps the individual branches legible at book scale.
            const path=batches[+link.direct],dx=b.x-a.x,dy=b.y-a.y;
            const length=Math.hypot(dx,dy);
            if(length<a.r+b.r+2)continue;
            const u=dx/length,v=dy/length;
            const tx=b.x-u*(b.r+1),ty=b.y-v*(b.r+1);
            path.moveTo(a.x,a.y);path.lineTo(tx,ty);
            path.lineTo(tx-u*4-v*2,ty-v*4+u*2);path.moveTo(tx,ty);
            path.lineTo(tx-u*4+v*2,ty-v*4-u*2);
          }else this.arrow(a,b,link,focus?.1:strength,sparse);
        }
      }
      if(batch){
        ctx.lineWidth=.7;ctx.globalAlpha=focus?.12:.28;
        ctx.strokeStyle='#73e4ed';ctx.stroke(batches[0]);
        ctx.strokeStyle='#ff9dce';ctx.stroke(batches[1]);ctx.globalAlpha=1;
      }
      for(const link of accents)this.arrow(this.points.get(link.from),this.points.get(link.to),link,1,true);
      visible.sort((a,b)=>a.depth-b.depth);
      this.visible=visible;
      for(const p of visible){
        const n=p.n,id=n.id,c=colors[n.kind]||colors.conclusion;
        const {x,y,r}=p,chosen=hot(id);
        const alpha=focus&&!chosen&&!selected.has(id)&&!neighbors.has(id)?.38:.93+p.z*.07;
        ctx.globalAlpha=alpha;
        if(bulk&&selected.has(id)){
          ctx.fillStyle='#fcfaffab';ctx.beginPath();ctx.arc(x,y,r+1.2,0,tau);ctx.fill();
        }
        if(r<3.2&&!chosen){
          ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
          continue;
        }
        if(chosen||neighbors.has(id)){
          ctx.strokeStyle=chosen?'#fff':'#d0e7ff97';ctx.lineWidth=chosen?2:1;
          ctx.beginPath();ctx.arc(x,y,r+6,0,tau);ctx.stroke();
        }
        const sphere=(x,y,r,c)=>ctx.drawImage(this.sprites.get(c),x-2.13*r,y-2.13*r,4.26*r,4.26*r);
        sphere(x,y,r,c);
        if(n.children.length){
          ctx.strokeStyle=c+'b0';ctx.lineWidth=1.05;
          ctx.beginPath();ctx.arc(x,y,r+2.6,0,tau);ctx.stroke();
          if(r>5){
            ctx.strokeStyle='#131935bf';ctx.lineWidth=1.5;
            ctx.beginPath();ctx.moveTo(x-r*.37,y);ctx.lineTo(x+r*.37,y);
            if(!g.open.has(id)){ctx.moveTo(x,y-r*.37);ctx.lineTo(x,y+r*.37)}
            ctx.stroke();
          }
        }
        if(n.components.length&&!g.open.has(id)){
          const k=n.components.length;
          for(let j=0;j<k;j++){
            const theta=-Math.PI/4+j*tau/k;
            const radius=Math.min(.48,3/k)*r;
            sphere(x+1.18*r*Math.cos(theta),y+1.18*r*Math.sin(theta),radius,colors[g.nodes.get(n.components[j]).kind]||c);
          }
        }
      }
      ctx.globalAlpha=1;
      this.paintLabels(visible,hot,neighbors,focus);
      this.axes();
      if(this.drag?.mode==='box'){
        const {sx,sy,px,py}=this.drag;
        ctx.fillStyle='#80deed24';ctx.strokeStyle='#9df3ff';ctx.lineWidth=1;
        ctx.fillRect(sx,sy,px-sx,py-sy);ctx.strokeRect(sx,sy,px-sx,py-sy);
      }
      this.actions.zoom(Math.round(this.scale/this.baseScale*100));
    }
    inBounds(a,b){
      return !(Math.max(a.x,b.x)<0||Math.min(a.x,b.x)>this.w||Math.max(a.y,b.y)<0||Math.min(a.y,b.y)>this.h);
    }
    paintHierarchy(sparse,focus,hot,neighbors){
      const ctx=this.pen,lines=new Path2D(),heads=new Path2D();
      const activeLines=new Path2D(),activeHeads=new Path2D();
      for(const {from,to} of this.tree){
        const a=this.points.get(from),b=this.points.get(to);
        if(!this.inBounds(a,b))continue;
        if(focus&&(hot(from)||hot(to))){
          neighbors.add(from);neighbors.add(to);
          hierarchyArrow(activeLines,activeHeads,a,b,11);
        }else hierarchyArrow(lines,heads,a,b,sparse?8:4);
      }
      // Two batches per emphasis level, including shared parents.
      ctx.fillStyle=ctx.strokeStyle=hierarchyColor;
      ctx.lineWidth=sparse?1.15:.65;
      ctx.globalAlpha=focus?.18:sparse?.55:.28;ctx.stroke(lines);
      ctx.globalAlpha=focus?.27:sparse?.95:.52;ctx.fill(heads);
      if(focus){
        ctx.lineWidth=1.75;
        ctx.globalAlpha=.92;ctx.stroke(activeLines);
        ctx.globalAlpha=1;ctx.fill(activeHeads);
      }
      ctx.globalAlpha=1;
    }
    arrow(a,b,link,alpha,detail){
      const ctx=this.pen,dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);
      if(L<a.r+b.r+3)return;
      const ux=dx/L,uy=dy/L;
      const bend=detail?Math.min(34,L*.13):0;
      const mx=(a.x+b.x)/2-uy*bend,my=(a.y+b.y)/2+ux*bend;
      const len=Math.hypot(b.x-mx,b.y-my),vx=(b.x-mx)/len,vy=(b.y-my)/len;
      const tx=b.x-vx*(b.r+3),ty=b.y-vy*(b.r+3);
      ctx.globalAlpha=alpha;
      ctx.strokeStyle=ctx.fillStyle=link.direct?'#ff9dce':'#73e4ed';
      ctx.lineWidth=alpha===1?2.05:detail?1.35:.7;
      const s=Math.min(alpha===1?11:detail?8:4,(L-a.r-b.r)*.42);
      ctx.beginPath();ctx.moveTo(a.x+ux*a.r,a.y+uy*a.r);
      ctx.quadraticCurveTo(mx,my,tx-vx*s*.65,ty-vy*s*.65);ctx.stroke();
      ctx.beginPath();arrowhead(ctx,tx,ty,vx,vy,s);ctx.fill();
      ctx.globalAlpha=1;
    }
    paintLabels(visible,hot,neighbors,focus){
      const ctx=this.pen,w=this.w,h=this.h;
      const rank=p=>hot(p.n.id)?-2:neighbors.has(p.n.id)?-1:p.n.depth;
      const candidates=visible.filter(p=>hot(p.n.id)||(this.labels&&(visible.length<95||p.r>4.3||p.n.depth<=1||neighbors.has(p.n.id))));
      candidates.sort((a,b)=>rank(a)-rank(b)||
        Number(b.n.kind==='inheritor')-Number(a.n.kind==='inheritor')||
        (w<550&&a.n.kind==='inheritor'?a.x-b.x:b.depth-a.depth));
      const boxes=this.labelBoxes=[];
      const intersects=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
      // Group obstacles by screen row so a large selection does not turn
      // label placement into an all-pairs scan.
      const obstacles=new Map();
      for(const p of visible)if(visible.length<95||p.r>3){
        const box={x:p.x-p.r-3,y:p.y-p.r-3,w:2*p.r+6,h:2*p.r+6};
        for(let i=Math.floor(box.y/24);i<=Math.floor((box.y+box.h)/24);i++){
          if(!obstacles.has(i))obstacles.set(i,[]);
          obstacles.get(i).push(box);
        }
      }
      const blocked=rect=>{
        for(let i=Math.floor(rect.y/24);i<=Math.floor((rect.y+rect.h)/24);i++){
          if(obstacles.get(i)?.some(b=>intersects(b,rect)))return true;
        }
        return false;
      };
      ctx.textAlign='center';ctx.textBaseline='middle';
      for(const p of candidates){
        if(boxes.length>Math.min(230,w*h/3100))break;
        const n=p.n,active=hot(n.id),focal=active||neighbors.has(n.id);
        const primary=n.depth===0||n.kind==='section'||n.kind==='inheritor'||n.kind==='import';
        let label=n.label;
        if(w<550&&!active&&n.kind==='inheritor')label=label.replace(/ · v\d+$/,'');
        if(n.stamp&&label.includes(' · ')&&!n.component)label=label.replace(/^[A-Za-z-]+\s+(?=\d)/,'');
        if(w<550&&!primary&&n.stamp&&!n.component)label=label.split(' · ')[0];
        const max=active?44:w<550&&n.kind==='section'?15:primary?27:w<640?14:27;
        if(label.length>max)label=label.slice(0,max-1).trimEnd()+'…';
        ctx.font=(primary||active?'600 ':'500 ')+(primary?13:12)+'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';
        const width=ctx.measureText(label).width+12;
        const offset=p.r+8;
        let box;
        const placements=[[-width/2,offset],[-width/2,-offset-21],[offset,-10],[-offset-width,-10]];
        if(w<550&&primary)placements.push([-width+8,offset],[-width+8,-offset-21],[-8,offset],[-8,-offset-21]);
        for(const [x,y] of placements){
          const rect={x:clamp(p.x+x,3,w-width-3),y:p.y+y,w:width,h:21};
          if(rect.y<2||rect.y+21>h-2||boxes.some(b=>intersects(b,rect))||blocked(rect))continue;
          box=rect;break;
        }
        if(!box)continue;
        box.id=n.id;boxes.push(box);
        ctx.globalAlpha=focus&&!focal?.55:1;
        ctx.fillStyle=active?'#393859f5':'#10162cdb';
        ctx.beginPath();ctx.roundRect(box.x+1,box.y+1,width-2,19,5);ctx.fill();
        ctx.fillStyle=primary||active?'#fff':'#d3d9ea';
        ctx.fillText(label,box.x+width/2,box.y+11);
      }
      ctx.globalAlpha=1;
    }
    axes(){
      if(this.w<530||this.h<320)return;
      const ctx=this.pen,view=basis(this.yaw,this.pitch);
      ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
      const x=48,y=this.h-45;
      for(const [a,b,c,label,color] of [[1,0,0,'X','#ff93a0'],[0,-1,0,'Y','#72e0be'],[0,0,1,'Z','#85b8ff']]){
        const p=view.rotate({x:a,y:b,z:c});
        ctx.lineWidth=1.3;ctx.strokeStyle=ctx.fillStyle=color;
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+p.x*24,y+p.y*24);ctx.stroke();
        ctx.fillText(label,x+p.x*32,y+p.y*32);
      }
    }
    hit(x,y){
      let best,distance=Infinity;
      for(const p of this.visible||[]){
        const d=Math.hypot(p.x-x,p.y-y);
        if(d<Math.max(11,p.r+6)&&d<=distance){best=p.n.id;distance=d}
      }
      return best||this.labelBoxes?.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)?.id;
    }
    bind(){
      const canvas=this.canvas,pointers=new Map();
      const at=e=>{
        const r=canvas.getBoundingClientRect();
        return {x:e.clientX-r.left,y:e.clientY-r.top};
      };
      const multi=e=>e.shiftKey||e.metaKey||e.ctrlKey;
      canvas.addEventListener('wheel',e=>{
        e.preventDefault();
        const {x,y}=at(e);
        this.zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-200,200)*.0025),x-this.w/2,y-this.h/2);
      },{passive:false});
      canvas.addEventListener('contextmenu',e=>e.preventDefault());
      canvas.addEventListener('pointerdown',e=>{
        if(!this.points.size)return;
        canvas.focus({preventScroll:true});
        try{canvas.setPointerCapture(e.pointerId)}catch{}
        const {x,y}=at(e);
        pointers.set(e.pointerId,{x,y});
        this.hover=null;this.actions.hover(null);
        if(pointers.size>1){this.drag=null;this.tapped=null;return}
        const id=this.hit(x,y);
        const mode=e.button?'pan':id?'move':multi(e)?'box':this.mode;
        this.drag={id,mode,sx:x,sy:y,px:x,py:y,multi:multi(e),moved:false,
          ids:id&&this.graph.selected.has(id)?this.graph.targets():[id]};
        this.draw();
      });
      canvas.addEventListener('pointermove',e=>{
        const {x,y}=at(e),d=this.drag;
        if(pointers.has(e.pointerId)){
          const old=pointers.get(e.pointerId);
          pointers.set(e.pointerId,{x,y});
          if(pointers.size>1){
            const o=[...pointers].find(([i])=>i!==e.pointerId)[1];
            const dist=p=>Math.max(Math.hypot(p.x-o.x,p.y-o.y),1);
            this.zoom(dist({x,y})/dist(old),(old.x+o.x-this.w)/2,(old.y+o.y-this.h)/2);
            this.x+=(x-old.x)/2;this.y+=(y-old.y)/2;return;
          }
        }
        if(!d){
          const previous=this.hover;
          this.hover=this.hit(x,y);
          canvas.style.cursor=this.hover?'pointer':this.mode==='box'?'crosshair':this.mode==='pan'?'move':'grab';
          this.actions.hover(this.graph?.nodes.get(this.hover),x,y);
          if(previous!==this.hover)this.draw();
          return;
        }
        if(!d.moved&&Math.hypot(x-d.sx,y-d.sy)<4)return;
        d.moved=true;
        const dx=x-d.px,dy=y-d.py;
        d.px=x;d.py=y;
        if(d.mode==='move')this.move(d.ids,dx,e.altKey?0:dy,e.altKey?-dy:0);
        if(d.mode==='pan'){this.x+=dx;this.y+=dy}
        if(d.mode==='orbit')this.orbit(dx*.008,-dy*.008);
        this.draw();
      });
      const finish=e=>{
        pointers.delete(e.pointerId);
        const d=this.drag;
        this.drag=null;
        if(!d||e.type!=='pointerup'){this.draw();return}
        if(d.moved){
          if(d.mode==='box'){
            const ids=this.visible.filter(p=>(p.x-d.sx)*(p.x-d.px)<=0&&(p.y-d.sy)*(p.y-d.py)<=0);
            this.actions.select(ids.map(p=>p.n.id),d.multi,false);
          }
          this.tapped=null;
        }else if(d.id&&!d.multi&&this.tapped?.id===d.id&&performance.now()-this.tapped.time<390){
          this.tapped=null;this.actions.toggle(d.id);
        }else{
          this.actions.select(d.id?[d.id]:[],d.multi,d.multi);
          this.tapped={time:performance.now(),id:d.id};
        }
        this.draw();
      };
      for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,finish);
      canvas.addEventListener('pointerleave',()=>{
        this.hover=null;this.actions.hover(null);this.draw();
      });
      canvas.addEventListener('keydown',e=>{
        if(!this.points.size)return;
        const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
        const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
        if(dx||dy){
          if(e.shiftKey&&this.graph.selected.size)this.move(this.graph.targets(),dx*14,e.altKey?0:dy*14,e.altKey?-dy*14:0);
          else this.orbit(dx*.14,-dy*.14);
        }else if(e.key==='Home')this.fit();
        else if(e.key==='+'||e.key==='=')this.zoom(1.25);
        else if(e.key==='-')this.zoom(.8);
        else if(e.key==='Escape')this.actions.select([]);
        else if((e.metaKey||e.ctrlKey)&&e.key==='a')this.actions.select([...this.points.keys()]);
        else if(e.key==='Enter'&&this.graph.selected.size===1)this.actions.toggle([...this.graph.selected][0]);
        else return;
        e.preventDefault();this.draw();
      });
    }
  }
  globalThis.ADAArgumentSpace={Space,colors,basis};
})();
