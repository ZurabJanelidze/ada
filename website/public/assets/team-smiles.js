/* Resting lips are part of each portrait, including the static and paused
   versions. Each open pose uses a 328 x 200 detail tile. */
(() => {
  'use strict';
  // Tile number, upper lip travel, jaw travel and contact lines at full
  // smile. The teeth stay in place as the two lips uncover them.
  const poses={
    leo: [0,  9,11,'M57 66 Q156 108 265 59', 'M57 66 Q156 143 265 59'],
    anna:[1, 14,12,'M65 90 Q175 128 272 80', 'M65 90 Q173 178 272 80'],
    cole:[2,  4,13,'M70 76 Q175 93 280 45',  'M70 76 Q174 130 280 45'],
    lisa:[3, 10,11,'M62 77 Q170 113 259 70', 'M62 77 Q174 155 259 70'],
    jake:[4,  9, 7,'M72 76 Q166 99 249 72',  'M72 76 Q166 130 249 72'],
    milo:[5, 13,18,'M62 64 Q173 74 276 51',  'M62 64 Q169 138 276 51'],
    ada: [6, 16, 7,'M44 78 Q167 104 291 76', 'M44 78 Q168 155 291 76'],
    tess:[8,  7, 9,'M86 113 Q164 128 246 111', 'M86 113 Q165 161 246 111'],
    iris:[7,  4, 5,'M66 78 Q161 109 258 73', 'M66 78 Q162 128 258 73']
  };
  const atlas=new Image();
  atlas.src=new URL('portraits/team-smiles.webp',document.currentScript.src);
  const details={};
  for(const name of ['iris','tess']){
    const tile=details[name]=new Image();
    tile.src=new URL('portraits/'+name+'-smile.webp',document.currentScript.src);
  }
  const tile=document.createElement('canvas');
  tile.width=328;tile.height=200;
  const g=tile.getContext('2d');
  const lips=document.createElement('canvas');
  lips.width=328;lips.height=200;
  const surface=lips.getContext('2d');
  // The corners of the smile are fixed. Blend the moving centre of each
  // lip into that resting corner without splitting its outer contour.
  const corners=surface.createLinearGradient(48,0,280,0);
  corners.addColorStop(0,'#0000');
  corners.addColorStop(.09,'#0000');
  corners.addColorStop(.23,'#000');
  corners.addColorStop(.77,'#000');
  corners.addColorStop(.91,'#0000');
  corners.addColorStop(1,'#0000');
  // Feather only the outside of the mouth. Keep the opening and both
  // corners fully opaque, even on wide smiles and dark beards.
  const edge=g.createRadialGradient(0,0,0,0,0,1);
  edge.addColorStop(0,'#000');
  edge.addColorStop(.7,'#000');
  edge.addColorStop(1,'#0000');
  for(const pose of Object.values(poses)){
    pose[3]=new Path2D(pose[3]+' L328 0 H0Z');
    pose[4]=new Path2D(pose[4]+' L328 200 H0Z');
  }
  function draw({host,g:ctx,smile}){
    const name=host.dataset.teamPortrait;
    const source=details[name]||atlas;
    if(!source.naturalWidth||!g||!smile)return;
    const [id,upper,lower,top,bottom]=poses[name];
    const index=source===atlas?id:0;
    const sx=index%4*328,sy=Math.floor(index/4)*200;
    function paint(target){
      target.drawImage(source,sx,sy,328,200,0,0,328,200);
    }
    function lip(path,offset){
      surface.save();
      surface.translate(0,offset);
      surface.clip(path);
      paint(surface);
      surface.restore();
    }
    g.clearRect(0,0,328,200);
    paint(g);
    if(smile<1){
      surface.clearRect(0,0,328,200);
      lip(top,upper*(1-smile));
      lip(bottom,-lower*(1-smile));
      surface.save();
      surface.globalCompositeOperation='destination-in';
      surface.fillStyle=corners;
      surface.fillRect(0,0,328,200);
      surface.restore();
      g.drawImage(lips,0,0);
    }
    g.save();
    g.globalCompositeOperation='destination-in';
    g.translate(164,99);g.scale(164,94);
    g.fillStyle=edge;
    g.fillRect(-1,-1,2,2);
    g.restore();
    ctx.save();
    ctx.globalAlpha=smile*(1.35-.35*smile);
    if(name==='ada')ctx.drawImage(tile,327.5,299.5,164,100);
    else ctx.drawImage(tile,475,456);
    ctx.restore();
  }
  function hit({host},x,y){
    const id=poses[host.dataset.teamPortrait]?.[0];
    const centre=[550,578,536,557,550,537,null,555,583][id];
    return ((x-638)/145)**2+((y-centre)/68)**2<=1;
  }
  window.teamSmiles={draw,hit};
})();
