/* Articulated hands for the engine portraits. Units are pixels in the original
   1254-square drawings. Mirror the right hand before locating its joints. */
(() => {
  'use strict';
  // Thumb crease and height to the tip, then four nail centres from index
  // to pinky.
  // Paints run from the shadow of the knuckle to the reflected rim light.
  const hands={
    leo:{
      left:[[307,946,124],[349,1050],[471,1079],[553,1125],[594,1171]],
      right:[[316,947,119],[360,1052],[469,1078],[551,1126],[592,1174]],
      paint:['#160c20','#412125','#87514b','#ce8d7a','#a8bfff','#effaff','#090822']
    },
    anna:{
      left:[[307,940,122],[351,1042],[471,1070],[550,1115],[593,1160]],
      right:[[316,939,121],[357,1045],[469,1072],[548,1118],[589,1163]],
      paint:['#230f1c','#572822','#a4553e','#f59b76','#bcf2c2','#fffedc','#0a0c1c']
    },
    cole:{
      left:[[305,922,120],[352,1029],[472,1058],[550,1105],[593,1151]],
      right:[[318,921,119],[359,1030],[475,1057],[552,1104],[593,1152]],
      paint:['#1e0b12','#4e2018','#974123','#de7345','#ff9231','#fff6cd','#0b0715']
    },
    lisa:{
      left:[[306,943,123],[352,1048],[467,1075],[549,1116],[593,1161]],
      right:[[315,947,112],[359,1049],[469,1075],[552,1117],[592,1161]],
      paint:['#25131a','#54251a','#9c4c31','#ef9268','#acf3f5','#fbffff','#0b0a1d']
    },
    jake:{
      left:[[306,938,124],[349,1045],[471,1076],[552,1120],[594,1168]],
      right:[[315,940,122],[357,1049],[469,1077],[549,1121],[592,1168]],
      paint:['#291320','#632e2b','#ae6650','#f49b7e','#d699ff','#fff5ff','#0e0921']
    },
    iris:{
      left:[[308,932,122],[358,1034],[472,1058],[551,1104],[594,1150]],
      right:[[318,932,121],[358,1036],[474,1061],[551,1106],[591,1152]],
      paint:['#240e13','#542114','#a64b31','#ed8467','#ffb29c','#fff1e0','#110817']
    },
    tess:{
      left:[[310,947,118],[363,1035],[469,1059],[548,1099],[592,1139]],
      right:[[320,947,118],[364,1036],[468,1059],[547,1099],[591,1139]],
      paint:['#371c1e','#8b422c','#dd8365','#ffaa89','#ffe5c9','#fffff4','#080719']
    },
    milo:{
      left:[[309,929,115],[356,1033],[473,1066],[551,1110],[594,1155]],
      right:[[318,931,116],[362,1036],[473,1064],[554,1107],[592,1155]],
      paint:['#201011','#522116','#95432b','#e27c4e','#ffb731','#ffffd8','#0d0a13']
    }
  };
  // Radius, resting direction, reach and lateral opening of each finger.
  const joints=[[36,.81,44,-.23],[38,.78,52,-.14],[34,.77,42,-.09],[27,.66,31,-.21]];
  const layer=document.createElement('canvas');
  layer.width=200;layer.height=320;
  const g=layer.getContext('2d');
  const wash=(gradient,...colors)=>{
    colors.forEach((c,i)=>gradient.addColorStop(i/(colors.length-1),c));
    return gradient;
  };
  const shade=(x,y,u,v,...colors)=>wash(g.createLinearGradient(x,y,u,v),...colors);
  function stroke(path,color,width){
    g.lineWidth=width;
    g.strokeStyle=color;
    g.stroke(path);
  }
  // The original nails, cuticles and skin detail travel on rigid caps,
  // centred in the local frame of each distal phalanx. Keep the painted
  // fallback for restricted local previews where the bitmap is inaccessible.
  const materials=new WeakMap();
  const cap=new Path2D('M-1 3 L-1 0 C-1 -1.24 1 -1.24 1 0 L1 3');
  function material(host,points,side){
    const img=host.querySelector?.('img');
    if(!img?.naturalWidth)return [];
    if(!materials.has(img)){
      const probe=document.createElement('canvas');
      probe.width=probe.height=1;
      const test=probe.getContext('2d');
      try{
        test.drawImage(img,0,0,1,1);
        test.getImageData(0,0,1,1);
        materials.set(img,{});
      }catch{materials.set(img,null)}
    }
    const cached=materials.get(img);
    if(!cached)return [];
    return cached[side]??=points.map(([x,y,height],i)=>{
      const tile=document.createElement('canvas');
      tile.width=112;tile.height=244;
      const brush=tile.getContext('2d');
      brush.translate(56,136);
      brush.save();
      if(i)brush.rotate(-joints[i-1][1]);
      else brush.scale(1,124/height);
      brush.translate(-x,-y);
      if(side==='right'){brush.translate(1254,0);brush.scale(-1,1)}
      brush.drawImage(img,0,0,1254,1254);
      brush.restore();
      // Feather the detail near the joint. The moving silhouette, joint
      // folds and reflected light are calculated for each pose.
      brush.globalCompositeOperation='destination-in';
      const r=i?joints[i-1][0]:40;
      const falloff=brush.createLinearGradient(0,i?r*1.12:-15,0,i?r*2.4:21);
      brush.fillStyle=wash(falloff,'#000','#0009','#0000');
      brush.fillRect(-56,-136,112,244);
      // Vary the material only inside the cap so the old silhouette and
      // fragments of sky cannot travel along with an unfolding finger.
      brush.globalCompositeOperation='destination-out';
      brush.strokeStyle='#000';
      if(i)brush.scale(r,r);
      for(const [width,alpha] of [[.58,.18],[.40,.30],[.26,.6],[.16,1]]){
        brush.lineWidth=i?width:width*57;
        brush.globalAlpha=alpha;
        brush.stroke(i?cap:thumbPad);
      }
      return tile;
    });
  }

  // Work on one digit at a time. Only its root fades into the painting,
  // so a moving finger never erases the neighbouring finger or the palm.
  function begin(){
    g.clearRect(0,0,200,320);
    g.save();
    g.translate(100,168);
  }
  function finish(ctx,x,y,angle,amount,fade,depth=50){
    g.restore();
    g.save();
    g.globalCompositeOperation='destination-out';
    g.fillStyle=shade(0,168+fade,0,168+fade+depth,'#0000','#000');
    g.fillRect(0,168+fade,200,152);
    g.restore();
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(angle);
    ctx.globalAlpha*=amount;
    ctx.drawImage(layer,-100,-168);
    ctx.restore();
  }

  // Keep the reflected light attached to each moving fingertip.
  function reflection(hue,x,y,r,lift){
    g.save();
    g.globalCompositeOperation='lighter';
    g.globalAlpha=.04+lift*.18;
    g.fillStyle=wash(g.createRadialGradient(x,y,0,x,y,r),hue,hue+'55',hue+'00');
    g.fillRect(x-r,y-r,r*2,r*2);
    g.restore();
  }

  const nail=new Path2D('M-.70 -.21 Q-.69 -.60 -.38 -.66 Q.06 -.76 .38 -.66 Q.72 -.60 .72 -.21 C.76 .35 .54 .73 .01 .74 C-.51 .76 -.77 .34 -.70 -.27Z');
  const crescent=new Path2D('M-.62 -.44 Q-.40 -.84 .38 -.66 Q.57 -.60 .64 -.43 Q.32 -.74 -.32 -.57Z');
  function finger(ctx,paint,hue,[x,y],[r,angle,reach,spread],lift,amount,index,texture){
    // Project the distal phalanx as the joint opens towards the symbol.
    const bend=1.23-.85*lift;
    const length=reach*(Math.cos(bend)-Math.cos(1.23))/(.594*r);
    const turn=spread*lift, sine=Math.sin(turn), cosine=Math.cos(turn);
    const u=length*sine, v=-length*cosine;
    const [dark,base,skin,light,rim,white]=paint;
    begin();
    g.scale(r,r);
    const pad=new Path2D();
    pad.moveTo(-1.07,4.8);
    pad.bezierCurveTo(-1.12,2,-1.07,.76,u-cosine,v-sine);
    pad.bezierCurveTo(u-cosine+1.24*sine,v-sine-1.24*cosine,
                      u+cosine+1.24*sine,v+sine-1.24*cosine,u+cosine,v+sine);
    pad.bezierCurveTo(1.12,.98,1.09,2,1.06,4.8);
    g.fillStyle=shade(-1.16,0,1.12,0,skin,base,base,dark,base);
    g.fill(pad);
    g.save();
    g.clip(pad);
    g.fillStyle=wash(g.createRadialGradient(u-.12,v-.95,.02,u,v-.8,2.37),
      white,rim,light,skin,skin+'55',base+'00');
    g.fill(pad);
    // The crease moves less than the nail because the base joint stays put.
    for(const offset of [0,.13]){
      const h=1.45-.34*length+offset;
      const fold=new Path2D();
      fold.moveTo(-.94,h);
      fold.quadraticCurveTo(-.1,h-.39,.83,h+.1);
      stroke(fold,dark+'55',.04);
    }
    g.translate(u,v);
    g.rotate(turn);
    if(texture){
      g.drawImage(texture,-56/r,-136/r,112/r,244/r);
    }else{
      g.scale(1,.95+lift*.16);
      g.fillStyle=shade(-.18,-.78,.22,.84,light,skin,base);
      g.fill(nail);
      stroke(nail,shade(0,-.72,0,.73,base+'ab',dark+'7f',light+'77'),.045);
      g.fillStyle=shade(-.67,0,.63,0,white+'cc',white+'77',white+'15');
      g.fill(crescent);
      g.fillStyle=wash(g.createRadialGradient(-.32,-.3,.05,-.29,-.25,.98),white+'38',rim+'00');
      g.fill(nail);
    }
    g.restore();
    stroke(pad,shade(0,v-1,0,2.1,white,rim,rim+'44',dark+'00'),texture ? .023 : .052);
    reflection(hue,u,v-.75,2.2,lift);
    if(index===0)finish(ctx,x,y,angle,amount,32,38);
    else finish(ctx,x,y,angle,amount,51);
  }

  const gap=new Path2D('M-52 -99 Q-49 -135 0 -130 L14 -26 L-43 11 C-51 -16 -35 -37 -52 -99Z');
  const thumbPad=new Path2D('M-38 1 C-43 -10 -33 -26 -34 -46 C-34 -73 -53 -105 -30 -119 C-4 -133 36 -99 40 -56 Q46 -22 37 -9 C29 5 0 14 -38 1Z');
  const thumbEdge=new Path2D('M-38 1 C-43 -10 -33 -26 -34 -46 C-34 -73 -53 -105 -30 -119 C-4 -133 36 -99 40 -56 Q46 -22 37 -9');
  const fold=new Path2D('M-36 0 C-4 17 30 5 38 -10');
  const sliver=new Path2D('M-39 -92 Q-46 -123 -17 -122 Q-36 -120 -39 -92Z');
  function thumb(ctx,paint,hue,[x,y,height],lift,amount,texture){
    const [dark,base,skin,light,rim,white,sky]=paint;
    begin();
    // Reveal the narrow strip of sky behind the tip as it pivots inwards.
    g.save();g.scale(1,height/124);
    g.fillStyle=sky;
    g.fill(gap);
    stroke(gap,sky+'66',8);
    g.restore();
    const turn=.34*lift;
    const pivot=-38*Math.cos(turn);
    const root=new Path2D();
    root.moveTo(-10,112);
    root.bezierCurveTo(-10,48,-42,15,pivot,-38*Math.sin(turn));
    root.lineTo(-pivot,38*Math.sin(turn));
    root.bezierCurveTo(52,28,64,53,85,87);
    root.closePath();
    g.fillStyle=shade(-30,24,52,-4,base,skin,light,rim);
    g.fill(root);
    g.rotate(turn);
    g.scale(1,height/124*(1+.035*lift));
    g.fillStyle=shade(-36,-26,36,-54,dark,base,skin,light,rim);
    g.fill(thumbPad);
    g.fillStyle=wash(g.createRadialGradient(-14,-119,1,-5,-108,109),
      light,light+'cb',light+'55',skin+'00');
    g.fill(thumbPad);
    if(texture){
      g.save();
      g.clip(thumbPad);
      g.drawImage(texture,-56,-136);
      g.restore();
    }
    stroke(thumbEdge,shade(-36,-20,24,-97,base,rim+'88',rim,white),texture ? 1.3 : 2.2);
    if(!texture)stroke(fold,shade(-38,0,39,0,dark+'00',dark+'b0',base+'33'),2.8);
    g.fillStyle=shade(-39,-121,-33,-94,white,rim,skin);
    g.fill(sliver);
    reflection(hue,-10,-95,76,lift);
    finish(ctx,x,y,0,amount,-30,42);
  }
  function draw(p){
    const {host,g:ctx,left,right,time,profile}=p;
    const model=hands[host.dataset.teamPortrait];
    if(!model||!g)return;
    const wave=p.handWave??={};
    for(const side of ['left','right']){
      const amount=side==='left'?left:right;
      if(amount<.002)continue;
      const points=model[side];
      const textures=material(host,points,side);
      // Begin with the thumb, independent of how long the portrait has
      // been open. Keep the phase through brief pointer reversals.
      if(!wave[side]||time-wave[side].last>.15)wave[side]={start:time};
      wave[side].last=time;
      const phase=(time-wave[side].start-.48)*4.12;
      const amplitude=Math.pow(amount,1.3);
      const lift=i=>amplitude*(.5+.5*Math.cos(Math.max(-Math.PI,phase-.95*i)));
      // Seat the cap over the resting nail before significant travel.
      // On release the nail comes home before revealing the still art.
      const opacity=height=>{
        const k=Math.min(1,amount+2.2*height);
        return k*k*(3-2*k);
      };
      ctx.save();
      if(side==='right'){ctx.translate(1254,0);ctx.scale(-1,1)}
      const roll=lift(-1);
      thumb(ctx,model.paint,profile.hue,points[0],roll,opacity(roll),textures[0]);
      for(let i=3;i>=0;i--){
        const flex=lift(i);
        finger(ctx,model.paint,profile.hue,points[i+1],joints[i],flex,opacity(flex),i,textures[i+1]);
      }
      ctx.restore();
    }
  }
  function hit(p,x,y){
    if(y<770)return '';
    const side=x<627?'left':'right',u=side==='left'?x:1254-x;
    const points=hands[p.host.dataset.teamPortrait][side];
    const [tx,ty]=points[0];
    if(Math.abs(u-tx)<65&&y>ty-145&&y<ty+114)return side;
    // Only extend the target towards the emblem once the hand is moving.
    // Otherwise the bottom of Cole's lightning bolt would trigger a wave.
    for(let i=0;i<4;i++){
      const [nx,ny]=points[i+1];
      if(Math.hypot(u-nx,y-ny)<joints[i][0]+7)return side;
      if(p.zone===side&&Math.hypot(u-nx-13,y-ny+17)<joints[i][0]+35)return side;
    }
    if(u>237&&y>ty+46&&y>ty+46+.64*(u-390))return side;
    return '';
  }
  window.teamHands={draw,hit};
})();
