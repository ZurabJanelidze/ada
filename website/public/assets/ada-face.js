/* Local, articulated eyelids and lips. Geometry is in the coordinates of ada-logo.png. */
(() => {
  'use strict';
  function layer(x,y,w,h){
    const canvas=document.createElement('canvas');
    canvas.width=w*2;canvas.height=h*2;
    const g=canvas.getContext('2d');
    g.scale(2,2);g.translate(-x,-y);g.lineCap='round';
    return {g,paint(ctx,amount,draw){
      g.save();g.clearRect(x,y,w,h);draw(g);g.restore();
      ctx.save();ctx.globalAlpha=amount;ctx.drawImage(canvas,x,y,w,h);ctx.restore();
    }};
  }
  const lids=layer(268,154,275,88), lips=layer(306,295,206,107);
  function shades(grad,colors){
    colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
    return grad;
  }
  function soft(g,x,y,rx,ry,color){
    g.save();g.translate(x,y);g.scale(rx,ry);
    g.fillStyle=shades(g.createRadialGradient(0,0,0,0,0,1),[color,color.slice(0,7)+'00']);
    g.fillRect(-1,-1,2,2);g.restore();
  }
  function stroke(g,path,c,w){
    g.strokeStyle=c;g.lineWidth=w;g.stroke(path);
  }
  function eye(g,f,mirror){
    g.save();
    if(mirror){g.translate(816.5,-1.8);g.scale(-1,1)}
    // The outer canthus lifts slightly, the upper lid covers most of the iris,
    // and the lower lid rises just enough to meet it.
    const outer=202+f*3;
    const a=184+f*37,b=185+f*39;
    const inner=219-2*f;
    const skin=shades(g.createLinearGradient(293,200,371,200),['#17071e','#351126','#683034','#844444']);
    const top=new Path2D();
    top.moveTo(288,198);
    top.bezierCurveTo(313,170,354,177,372,218);
    top.lineTo(371,inner);
    top.bezierCurveTo(354,b,318,a,294,outer);
    top.closePath();
    g.fillStyle=skin;g.fill(top);
    g.save();g.clip(top);
    soft(g,331,197,36,23,'#e2a072a6');
    soft(g,304,189,25,18,'#2403199a');
    g.restore();
    const bottom=new Path2D();
    bottom.moveTo(294,outer);
    bottom.bezierCurveTo(318,221+3*(1-f),354,224-1*(1-f),371,inner);
    bottom.lineTo(371,221);
    bottom.bezierCurveTo(333,230,308,226,294,outer);
    g.fillStyle=skin;g.fill(bottom);
    const fold=new Path2D();
    fold.moveTo(291,197);
    fold.bezierCurveTo(316,174+6*f,352,176+4*f,371,217);
    stroke(g,fold,'#1c071ae0',1.45);
    const line=new Path2D();
    line.moveTo(282,outer-7+f*7);
    line.quadraticCurveTo(290,outer,298,outer-2*(1-f));
    line.bezierCurveTo(318,a,354,b,371,inner);
    line.bezierCurveTo(353,b-3,319,a-5,298,outer-5+2*f);
    line.quadraticCurveTo(288,outer-4,282,outer-7+f*7);
    g.fillStyle='#0b0416';g.fill(line);
    stroke(g,line,'#100315',1.6);
    for(let i=0;i<13;i++){
      const u=i/18+.02,v=1-u;
      const x=294*v*v*v+3*318*v*v*u+3*354*v*u*u+371*u*u*u;
      const y=outer*v*v*v+3*a*v*v*u+3*b*v*u*u+inner*u*u*u;
      const lash=new Path2D();
      lash.moveTo(x,y-1);
      lash.quadraticCurveTo(x-6*(1-u),y-1+4*f,x-(11-9*u),y-6+13*f-u);
      stroke(g,lash,'#0e0318ec',1.4-u);
    }
    g.restore();
  }
  function mouth(g,s){
    // The smile and neutral references share a resting centre and full lower
    // lip. Lift the corners a little more on her left, with a shallow bow.
    const l=351-4.7*s, r=469+4*s;
    const yl=350.8-10.6*s, yr=350.4-12.1*s;
    const mid=354.2+.65*s, base=382.4-2.8*s;
    const bow=331.5+.25*s;
    // Matching local skin tones and the soft occlusion below the lower lip.
    const skin=g.createLinearGradient(0,321,0,390);
    for(const [at,col] of [[0,'#81483f'],[.17,'#733734'],[.4,'#52202d'],[.6,'#592432'],[1,'#501d2c']])skin.addColorStop(at,col);
    const cover=new Path2D('M348 347 Q366 338 381 328 Q391 320 402 325 Q410 329 418 325 Q428 319 446 331 L472 346 Q452 390 411 387 Q368 389 348 347Z');
    g.fillStyle=skin;g.fill(cover);
    soft(g,410,base-4,58,16,'#14051dfa');
    soft(g,410,base+2,48,10,'#220625ef');
    soft(g,410,base+8,34,7,'#ac3c5840');
    for(const [x,y,side] of [[l,yl,-1],[r,yr,1]]){
      soft(g,x-side*3,351,17,13,'#562031d0');
      soft(g,x,y+1,15,12,'#2d0b22cc');
      soft(g,x+side*6,y-10,24,20,'#e5897328');
      soft(g,x-side*5,y+10,10,5,'#c676762d');
    }
    // Both surfaces use exactly the same contact curve throughout the motion.
    const seam=new Path2D();
    seam.moveTo(l,yl);
    seam.bezierCurveTo(l+11,358-7*s,379,350+1.5*s,394,352+.15*s);
    seam.bezierCurveTo(401,352.3,405,mid,410,mid);
    seam.bezierCurveTo(416,mid,420,352.2,427,352);
    seam.bezierCurveTo(443,350+1.3*s,r-11,357.5-7*s,r,yr);
    const lower=new Path2D(seam);
    lower.bezierCurveTo(r-16,367-6*s,450,base,410,base);
    lower.bezierCurveTo(372,base,l+17,368-5*s,l,yl);
    lower.closePath();
    const lowerColor=g.createLinearGradient(0,351-s,0,base);
    for(const [t,c] of [[0,'#421024'],[.12,'#912d3c'],[.28,'#b75254'],[.43,'#c26661'],
      [.64,'#a34344'],[.86,'#7b253e'],[.95,'#ab3158'],[1,'#6f1d44']])lowerColor.addColorStop(t,c);
    g.fillStyle=lowerColor;g.fill(lower);
    g.save();g.clip(lower);
    const contour=shades(g.createLinearGradient(l,0,r,0),['#260721','#59162ee0','#80132b0c','#9b423208','#8214290c','#56132ad8','#260721']);
    g.fillStyle=contour;g.fill(lower);
    const shine=362.5-.65*s;
    for(const [x,w] of [[400,18],[421,16]]){
      soft(g,x,shine+1,w+4,7,'#ffd2ba98');
      soft(g,x,shine,w-3,2.7,'#fff7ee90');
    }
    for(let i=-7;i<=7;i++){
      if(!i)continue;
      const x=410+i*2.89, strength=1-Math.abs(Math.abs(i)-3)/6;
      const v=shine-.3+.77*Math.sin(i*5);
      g.fillStyle='rgba(255,246,232,'+(.68*strength)+')';
      g.beginPath();
      g.ellipse(x,v,1.1+.43*Math.cos(i*3),1.75+.76*Math.cos(i*5),-i*.044,0,2*Math.PI);g.fill();
    }
    g.restore();
    const edge=new Path2D();
    edge.moveTo(l,yl);edge.bezierCurveTo(l+17,368-5*s,372,base,410,base);
    edge.bezierCurveTo(450,base,r-16,367-6*s,r,yr);
    stroke(g,edge,shades(g.createLinearGradient(l,0,r,0),['#23012200','#23011cdb','#320b29a8','#23011cdb','#23012200']),1.45);
    const upper=new Path2D(seam);
    upper.bezierCurveTo(r-14,342-s,438,325,425,326.6+.5*s);
    upper.bezierCurveTo(419,326.8+.5*s,414,bow-1,410,bow);
    upper.bezierCurveTo(406,bow-1,400,327+.5*s,394,326.8+.5*s);
    upper.bezierCurveTo(381,326,363,343-s,l,yl);
    upper.closePath();
    g.fillStyle=shades(g.createLinearGradient(0,326,0,355),['#90514a','#793a3d','#682732','#56152c','#731a37']);g.fill(upper);
    g.save();g.clip(upper);
    g.fillStyle=shades(g.createLinearGradient(l,0,r,0),['#18071d','#3208239a','#34062212','#56102f00','#35062214','#320823a0','#18071d']);g.fill(upper);
    soft(g,410,349,9,10,'#3b071ba6');
    soft(g,396,350,12,4,'#a8445b61');soft(g,424,350,12,4,'#a8445b61');
    g.restore();
    const arch=new Path2D();
    arch.moveTo(l,yl);arch.bezierCurveTo(363,343-s,381,326,394,326.8+.5*s);
    arch.bezierCurveTo(400,327+.5*s,406,bow-1,410,bow);
    arch.bezierCurveTo(414,bow-1,419,326.8+.5*s,425,326.6+.5*s);
    arch.bezierCurveTo(438,325,r-14,342-s,r,yr);
    stroke(g,arch,shades(g.createLinearGradient(366,0,453,0),['#eee6da00','#dfaa8777','#ffeadd','#dca5878c','#eee6da00']),1.7);
    soft(g,410,bow,13,3.5,'#ffead39d');
    stroke(g,seam,'#23051aa1',3.45);
    stroke(g,seam,'#170319',2.02);
    for(const [x,y] of [[l,yl],[r,yr]])soft(g,x,y,4.2,3.9,'#170418dc');
  }

  // A broad area light with a smooth, nearly level centre. Cache the falloff
  // and feather the face silhouette so that light fades into the hairline.
  const wash=document.createElement('canvas');
  wash.width=300;wash.height=256;
  const beam=wash.getContext('2d');
  beam.scale(150,128);
  const softLight=beam.createRadialGradient(1,1,0,1,1,1);
  for(let i=0;i<=32;i++){
    const u=i/32;
    const a=.225*Math.pow(1-u*u,3.6);
    softLight.addColorStop(u,'rgba(255,'+Math.round(167-84*u*u)+','+Math.round(149+44*u*u)+','+a+')');
  }
  beam.fillStyle=softLight;beam.fillRect(0,0,2,2);
  const lightLayer=document.createElement('canvas');
  lightLayer.width=344;lightLayer.height=410;
  const lit=lightLayer.getContext('2d');
  lit.translate(-240,-34);
  function illuminate(ctx,boundary,x,y,amount){
    lit.clearRect(240,34,344,410);
    lit.save();
    lit.clip(boundary);
    lit.drawImage(wash,x-150,y-128);
    lit.globalCompositeOperation='destination-out';lit.lineJoin='round';
    for(const w of [46,34,24,16,9,4]){
      lit.strokeStyle=w>24?'#0002':'#0006';lit.lineWidth=w;lit.stroke(boundary);
    }
    lit.restore();
    ctx.save();
    ctx.globalCompositeOperation='screen';
    ctx.globalAlpha=amount*.9;
    ctx.drawImage(lightLayer,240,34);ctx.restore();
  }
  window.adaFace=function(ctx,state,boundary){
    const {blink,smile,light,lx,ly}=state;
    if(blink>.002)lids.paint(ctx,Math.min(1,blink*5),g=>{eye(g,blink,false);eye(g,blink,true)});
    if(smile>.002)lips.paint(ctx,Math.min(1,smile*2.8),g=>mouth(g,smile));
    if(light)illuminate(ctx,boundary,lx,ly,light);
  };
})();
