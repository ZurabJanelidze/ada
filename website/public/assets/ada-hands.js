/* Each hand curls its thumb and lifts four fingertips in succession. */
(() => {
  'use strict';
  // Nail centre, finger radius, direction at rest, reach, sideways spread.
  const left = [
    [274,629,19.8,.73,23,-.23],[350,632,21,.71,27,-.12],
    [378,665,17.6,.52,22,-.04],[395,713,14.3,.5,17,.035]
  ];
  const right = [
    [557,632,20,.8,24,-.21],[481,633,21,.73,25,-.14],
    [455,679,18.2,.77,22,-.05],[439,699,15.5,.59,16,.025]
  ];
  const layer=document.createElement('canvas');
  layer.width=470;layer.height=530;
  const g=layer.getContext('2d');
  g.scale(2,2);
  const palette=(grad,...stops)=>{
    for(let i=0;i<stops.length;i++)grad.addColorStop(i/(stops.length-1),stops[i]);
    return grad;
  };
  function line(p,c,w){
    g.strokeStyle=c;g.lineWidth=w;g.stroke(p);
  }
  function finger([x,y,r,angle,reach,spread],lift,side){
    // A finger flexes towards the viewer. Project the two phalanges as the
    // joints open, then orient the nail along the last segment.
    const bend=1.23-.85*lift;
    const extension=reach*(Math.cos(bend)-Math.cos(1.23))/.594;
    const pitch=angle+spread*lift;
    const len=extension/r;
    const xTip=len*Math.sin(spread*lift), yTip=-len*Math.cos(spread*lift);
    const dx=Math.cos(pitch-angle),dy=Math.sin(pitch-angle);
    g.save();
    g.translate(x,y);g.scale(side*r,r);g.rotate(angle);
    const shape=new Path2D();
    shape.moveTo(-1.04,3.55);
    shape.bezierCurveTo(-1.12,2.65,-1.06,.95,xTip-dx,yTip-dy);
    shape.bezierCurveTo(xTip-dx+dy*1.25,yTip-dy-dx*1.25,
      xTip+dx+dy*1.25,yTip+dy-dx*1.25,xTip+dx,yTip+dy);
    shape.bezierCurveTo(1.06,.83,1.07,2.6,1.07,3.55);
    shape.closePath();
    g.fillStyle=palette(g.createLinearGradient(-1.18,0,1.18,0),
      '#551c37','#2f0e26','#270c24','#310e25','#55182b','#bd6155');
    g.fill(shape);
    line(shape,'#260721',.084);
    g.save();g.clip(shape);
    const shine=g.createRadialGradient(xTip+.18,yTip-1,.1,xTip+.15,yTip-.68,2.17);
    g.fillStyle=palette(shine,'#ffc0a6','#e58177d9','#9a42494d','#36102900');
    g.fill(shape);
    const shadow=g.createLinearGradient(0,0,0,3.5);
    g.fillStyle=palette(shadow,'#15031a00','#19082062','#10031edb');
    g.fill(shape);
    for(let i=0;i<2;i++){
      const crease=new Path2D(),h=.98+.23*i+len*.12;
      crease.moveTo(-.83,h);
      crease.quadraticCurveTo(0,h+.29,.86,h-.1);
      line(crease,'#15061d44',.056);
    }
    g.restore();
    const rim=g.createLinearGradient(0,yTip-1,0,2.55);
    line(shape,palette(rim,'#ffe5c8','#ffac82b0','#fa798400','#e4686f00'),.047);
    g.save();g.translate(xTip,yTip);g.rotate(pitch-angle);
    g.scale(1.01,.96+.16*lift);
    const nail=new Path2D('M-.64 -.57 Q-.56 -.83 .08 -.81 Q.66 -.81 .69 -.47 C.74 .36 .58 .82 .04 .84 Q-.79 .83 -.64 -.57Z');
    g.fillStyle=palette(g.createLinearGradient(-.2,-.84,.22,.83),
      '#d18a84','#9c5c63','#723a52','#542841','#41203e');
    g.fill(nail);line(nail,'#370e27af',.048);
    const glint=new Path2D('M-.54 -.63 Q-.06 -.9 .6 -.61 Q.23 -.45 -.54 -.63Z');
    g.fillStyle='#ffe7ddf0';g.fill(glint);
    const cuticle=new Path2D('M-.59 .37 Q-.24 1.23 .48 .62');
    line(cuticle,'#b4616f40',.038);
    g.restore();
    // Blend each moving segment into its fixed knuckle.
    g.clip(shape);g.globalCompositeOperation='destination-out';
    g.fillStyle=palette(g.createLinearGradient(0,1.75,0,3.45),'#0000','#0009','#000');
    g.fillRect(-1.25,1.7,2.5,2);
    g.restore();
  }
  // Local coordinates refer to the hand on the viewer's left. The thumb
  // rolls towards the diamond on the beat preceding the index finger.
  function thumb(side,amount,time){
    const mirror=side<0;
    const pulse=.5+.5*Math.sin(time*4.45+1.03);
    const flex=amount*(.14+.86*pulse);
    const turn=.318*flex, shorten=1-.078*flex;
    const cx=241, cy=mirror?552:555;
    const dx=3*flex, dy=.7*flex;
    const a=Math.cos(turn), b=Math.sin(turn);
    function joint(x,y){
      return [cx+dx+a*(x-cx)-b*(y-555)*shorten,
              cy+dy+b*(x-cx)+a*(y-555)*shorten];
    }
    g.save();
    if(mirror){g.translate(831,0);g.scale(-1,1)}

    // Restore the narrow sliver of shoulder and its pink rim that become
    // visible as the thumb folds, leaving the adjacent text unobstructed.
    g.save();
    const gap=new Path2D('M213 504 Q217 487 225 489 L241 492 L255 520 L254 573 L222 577 Q212 570 216 551 L217 539Z');
    g.clip(gap);
    g.fillStyle=palette(g.createLinearGradient(209,491,219,510),'#290a43','#330b49','#420f55','#601564');
    g.fillRect(210,485,50,100);
    const y=mirror?517.8:518.5;
    const shoulder=new Path2D();
    shoulder.moveTo(202,y);shoulder.quadraticCurveTo(230,507.5,258,mirror?491:488);
    g.fillStyle=palette(g.createLinearGradient(220,527,231,505),'#120622','#170525','#2e0931');
    const skin=new Path2D(shoulder);
    skin.lineTo(258,590);skin.lineTo(202,590);g.fill(skin);
    line(shoulder,'#ff58ac38',6);line(shoulder,'#fa7fc1',3.15);
    g.restore();

    // The palm side of the knuckle stays anchored as the pad pivots.
    const base=new Path2D();
    base.moveTo(mirror?229:226,587);
    base.bezierCurveTo(mirror?218:214,565,213,562,...joint(219,543));
    base.lineTo(...joint(263,543));
    base.bezierCurveTo(...joint(264,554),mirror?277:269,565,mirror?274:270,578);
    base.lineTo(270,590);base.lineTo(226,590);
    g.fillStyle=palette(g.createLinearGradient(219,577,266,562),
      '#42112e','#471023','#9a4338','#cc7359','#e99580','#ffb79d');
    g.fill(base);
    line(base,palette(g.createLinearGradient(220,558,257,563),'#24051e','#5a183537','#ffe5ca'),1.1);
    const crease=new Path2D();crease.moveTo(...joint(226,574));
    crease.bezierCurveTo(...joint(239,581),...joint(259,569),...joint(264,554));
    line(crease,'#70152268',3.5);

    g.save();
    g.translate(cx+dx,cy+dy);g.rotate(turn);g.scale(mirror?1.019:1,shorten*(mirror ? .958 : 1));g.translate(-cx,-555);
    const pad=new Path2D('M219 545 C221 534 212 512 218 501 Q223 491 232 496 C251 504 266 534 264 555 C259 566 245 578 228 576 Q210 573 219 545Z');
    g.fillStyle=palette(g.createLinearGradient(215,541,256,524),
      '#42102a','#702627','#af5047','#d88370','#e4937f','#ffb286');
    g.fill(pad);
    g.save();g.clip(pad);
    g.fillStyle=palette(g.createRadialGradient(233,510,0,233,518,49),
      '#edb399b9','#efab9755','#e79a8d00');
    g.fill(pad);
    g.fillStyle=palette(g.createLinearGradient(215,524,229,521),'#1b021aad','#3407175a','#5f292600');
    g.fill(pad);
    g.fillStyle=palette(g.createLinearGradient(249,519,234,572),
      '#f79f7b00','#ff875812','#7c1d2c66');
    g.fill(pad);
    g.restore();
    const edge=new Path2D('M219 545 C221 534 212 512 218 501 Q223 491 232 496 C251 504 266 534 264 555');
    line(edge,palette(g.createLinearGradient(218,531,255,511),'#2d0623','#571830','#ffc495','#ffdec4'),1.35);
    const nail=new Path2D('M218 516 C214 499 221 491 233 496 Q219 496 218 516Z');
    g.fillStyle=palette(g.createLinearGradient(223,494,229,511),'#faf0fa','#ffdfc7','#b9746b');
    g.fill(nail);line(nail,'#461333a6',.95);
    line(new Path2D('M230 496 C249 501 265 535 264 552'),palette(g.createLinearGradient(241,498,251,555),'#fff8d600','#fff8dfb0','#fff1d5ce','#ffdabc'),1.1);
    const fold=new Path2D('M222 573 C236 583 257 568 264 555');
    line(fold,palette(g.createLinearGradient(222,569,265,562),'#51142900','#6a1d26ab','#5a0c1d','#882c38b5'),1.7);
    g.restore();

    // Feather the joint into the unchanging palm.
    g.globalCompositeOperation='destination-out';
    g.fillStyle=palette(g.createLinearGradient(0,569,0,584),'#0000','#0003','#000');
    g.fillRect(204,568,75,30);
    g.restore();
  }
  function hand(ctx,points,side,amount,time){
    if(amount<.002)return;
    const start=side>0?200:395;
    g.save();g.translate(-start,-470);g.clearRect(start,470,235,265);
    thumb(side,amount,time);
    for(let i=points.length-1;i>=0;i--){
      const phase=time*4.45-1.06*i;
      const lift=amount*(.5+.5*Math.sin(phase));
      finger(points[i],lift,side);
    }
    g.restore();
    ctx.save();ctx.globalAlpha=amount;
    ctx.drawImage(layer,start,470,235,265);
    ctx.restore();
  }
  window.adaHands=function(ctx,state,time){
    hand(ctx,left,1,state.left,time);
    hand(ctx,right,-1,state.right,time);
  };
})();
