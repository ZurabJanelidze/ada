/* Independent planes of ADA text, in the portrait's original coordinates. */
(() => {
  'use strict';
  const backdrop = new Path2D(
    'M47 176 L92 204 Q106 261 166 303 L194 321 L218 338 L242 350 '+
    'L265 370 L283 391 L305 392 C305 442 291 463 238 492 '+
    'Q219 481 210 507 Q159 527 89 541 L43 551 Z '+
    'M788 175 L728 198 Q710 250 679 272 L663 307 L641 314 L626 338 '+
    'L605 345 L587 362 L554 381 L516 392 C517 440 528 463 591 493 '+
    'Q610 480 619 506 Q677 527 739 541 L790 550 Z'
  );
  const expressions = [
    '[F[]][F[x]]','[F[y]]:[F[x]]','[X[x]]:[R[u]]','[X[x]][Y[y]]',
    '[X[x]]:[Y[y]]','[t][X[t]]:[Y[t]]','[t][Y[t]]:[Z[t]]',
    '[t][X[t]]:[Z[t]]','[:[x][X[x]]]','[[x]:[R[x]]]','[M[U][x][A]]','[Sub[U][A][B]]'
  ];
  const planes = [
    {size:14, color:'#d3b6ff', alpha:.26, blur:1,    speed:7,  shift:4,  gap:19,
      rows:[218,246,274,301,328,355,383,409,438,465,492,519,546], above:[54,81,109,136,163,191]},
    {size:21, color:'#eda6f5', alpha:.48, blur:.45,  speed:16, shift:12, gap:29,
      rows:[226,298,377,458,532], above:[73,147]},
    {size:29, color:'#ffb4dd', alpha:.79, blur:0,    speed:31, shift:24, gap:39,
      rows:[260,336,416,498], above:[106,184]}
  ];
  // Cache both appearances of each string. The same bounds position the text,
  // its illumination and its hit area as the words move across the portrait.
  const measure = document.createElement('canvas').getContext('2d');
  const pad = 22;
  function prepare(text,plane){
    const font = plane.size+'px Georgia, serif';
    measure.font=font;
    const metrics=measure.measureText(text);
    const width=Math.ceil(metrics.width);
    const halfHeight=Math.ceil((metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent)/2);
    function layer(lit){
      const canvas=document.createElement('canvas');
      canvas.width=width+2*pad;
      canvas.height=2*(pad+halfHeight);
      const ink=canvas.getContext('2d');
      ink.font=font;
      ink.fillStyle=lit?'#fffaff':plane.color;
      ink.shadowColor=lit?'#ff41bd':'#f656c4';
      ink.shadowBlur=lit?12:4;
      if(!lit && plane.blur) ink.filter='blur('+plane.blur+'px)';
      const baseline=pad+metrics.actualBoundingBoxAscent;
      ink.fillText(text,pad,baseline);
      if(lit){
        ink.shadowBlur=5;
        ink.lineWidth=.65;
        ink.strokeStyle='#ffeafc';
        ink.strokeText(text,pad,baseline);
      }
      return canvas;
    }
    return {width,halfHeight,normal:layer(false),lit:layer(true)};
  }
  for(const plane of planes)plane.sprites=expressions.map(s=>prepare(s,plane));
  // Only the team portraits expose sky above the ears. Each silhouette gets
  // its own parallax and hover state, with the same cached glyphs as ADA.
  const scenes=new WeakMap();
  function scene(mask){
    const tracks=[];
    for(const plane of planes){
      const {sprites}=plane;
      const rows=mask===backdrop?plane.rows:plane.rows.concat(plane.above);
      rows.forEach((y,i)=>{
        const tokens=[];
        let span=0;
        // A complete cycle includes the whole viewport and enough space on
        // either side to wrap even the longest expression entirely off screen.
        for(let k=0;span<1200 || k<sprites.length;k++){
          const sprite=sprites[(i*5+k*7+plane.size)%sprites.length];
          tokens.push({sprite,offset:span,light:0});
          span+=sprite.width+plane.gap;
        }
        tracks.push({tokens,span,y,plane,phase:97*i+31*plane.size,
          speed:plane.speed*(.9+.07*(i%4)),alpha:plane.alpha*(1-.09*(i%3))});
      });
    }
    const result={tracks,panX:0,panY:0};
    scenes.set(mask,result);
    return result;
  }

  const visible=[];
  window.adaStreams=function(ctx,time,pointer,dt,mask=backdrop){
    const view=scenes.get(mask)||scene(mask);
    const step=Math.min(.1, Math.max(0,dt ?? 1/30));
    const ease=1-Math.exp(-step*8);
    view.panX+=((pointer?(412.5-pointer.x)/356:0)-view.panX)*ease;
    view.panY+=((pointer?(377.5-pointer.y)/356:0)-view.panY)*ease;
    // The hit test uses the same silhouette, in untransformed artwork space.
    const overCode=pointer && measure.isPointInPath(mask,pointer.x,pointer.y);
    let nearest=null, distance=17;
    visible.length=0;
    ctx.save();
    ctx.clip(mask);
    for(const row of view.tracks){
      const {plane,span}=row;
      const offset=(time*row.speed+row.phase-view.panX*plane.shift)%span;
      const y=row.y+view.panY*plane.shift*.5;
      ctx.globalAlpha=row.alpha;
      for(const token of row.tokens){
        const s=token.sprite;
        let x=token.offset-offset;
        if(x+s.width+pad<0)x+=span;
        if(x>770+pad || x+s.width<55-pad || (mask===backdrop && x>310+pad && x+s.width<510-pad)){
          token.light=0;
          continue;
        }
        token.left=x-pad;
        token.top=y-s.halfHeight-pad;
        visible.push(token);
        ctx.drawImage(s.normal,token.left,token.top);
        if(!overCode)continue;
        const dx=Math.max(0,x-pointer.x,pointer.x-x-s.width);
        const dy=Math.abs(pointer.y-y);
        // Favor in-bounds lettering over blank gaps between rows.
        const score=Math.hypot(dx, Math.max(0,dy-s.halfHeight)) + .38*dy;
        if(score<=distance){ nearest=token; distance=score; }
      }
    }
    // Draw the highlighted token last, even when it belongs to a distant
    // layer. The fading afterglow stays attached to the moving expression.
    const attack=1-Math.exp(-step*29), release=1-Math.exp(-step*9);
    for(const token of visible){
      token.light+=token===nearest?(1-token.light)*attack:-token.light*release;
      if(token.light<.01)continue;
      ctx.globalAlpha=token.light;
      ctx.drawImage(token.sprite.lit,token.left,token.top);
    }
    ctx.restore();
  };
})();
