// Share the browser's serif face with the website without redistributing
// a system font. Embed the wordmark once for all pages, with searchable
// text underneath. The editor's mathematical typesetting is unchanged.
const navy='.039 .027 .2 rg',berry='.682 .078 .302 rg',slate='.318 .31 .388 rg';
let pageInk='0 g';
const libraryHome='ada-library-cover';
const publisherPrefix='Mathematical',publisherTitle='Theory Lab';
const publisher=publisherPrefix+' '+publisherTitle+' [ADA]';
const theoryLabel=blocks.find(b=>b.kind==='chapter'&&/^Theory(?: \d+)?$/.test(b.label))?.label;
async function publicationArtwork(){
  const art={};
  const add=async (name,node,em)=>{
    const image=await doc.embedPng(node.toDataURL('image/png'));
    if(name==='portrait'){
      // Ask native PDF viewers to resample the detail in small headers.
      await image.embed();
      ctx.lookup(image.ref).dict.set(PDFName.of('Interpolate'),ctx.obj(true))
    }
    art[name]={id:imgs.push({ref:image.ref})-1,w:node.width/em,h:node.height/em}
  };
  const size=170,face='px Georgia, "Times New Roman", serif';
  const logo=document.createElement('canvas'),pen=logo.getContext('2d');
  // Match the landing page's type and tracking. Measure the visible edges
  // so the two lines fit the brackets even with a substitute serif face.
  function line(text,font,tracking){
    pen.font=font;pen.letterSpacing=tracking+'px';
    const m=pen.measureText(text);
    return {text,font,tracking,left:m.actualBoundingBoxLeft,up:m.actualBoundingBoxAscent,
      w:m.actualBoundingBoxLeft+m.actualBoundingBoxRight,
      h:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent}
  }
  const upper=line(publisherPrefix,'italic '+size+face,-.023*size);
  const lower=line(publisherTitle,size+face,-.035*size);
  const initials=line('[ADA]',2*size+face,-.022*2*size);
  const fit=lower.w/upper.w,pad=2,gap=.43*size;
  const height=Math.max(initials.h,upper.h*fit+lower.h+.15*size);
  logo.width=Math.ceil(lower.w+gap+initials.w+2*pad);
  logo.height=Math.ceil(height+2*pad);
  pen.fillStyle='#fff';pen.fillRect(0,0,logo.width,logo.height);
  function paint(row,x,y,sx=1,sy=sx){
    pen.save();pen.translate(x,y);pen.scale(sx,sy);
    pen.font=row.font;pen.letterSpacing=row.tracking+'px';
    for(const part of row===initials?['[','ADA',']']:[row.text]){
      pen.fillStyle=part==='['||part===']'?'#d51a5c':'#0a0733';
      pen.fillText(part,row.left,row.up);pen.translate(pen.measureText(part).width,0)
    }
    pen.restore()
  }
  paint(upper,pad,pad,fit);
  paint(lower,pad,pad+height-lower.h);
  paint(initials,pad+lower.w+gap,pad,1,height/initials.h);
  await add(publisher,logo,logo.height);
  // Inline [ADA] keeps its original advance and baseline in running text.
  const inline=document.createElement('canvas'),ink=inline.getContext('2d');
  ink.font=size+face;
  const letters=Array.from('[ADA]'),widths=letters.map(s=>ink.measureText(s).width-.022*size);
  inline.width=Math.ceil(widths.reduce((a,b)=>a+b,0)+.08*size);
  inline.height=Math.ceil(size*1.32);
  ink.font=size+face;ink.fillStyle='#fff';ink.fillRect(0,0,inline.width,inline.height);
  let x=.025*size;
  letters.forEach((s,i)=>{
    ink.fillStyle=s==='['||s===']'?'#d51a5c':'#0a0733';
    ink.fillText(s,x,.94*size);x+=widths[i]
  });
  await add('[ADA]',inline,size);
  const portrait=new Image();
  portrait.src=$('#library-portrait').textContent;
  await portrait.decode();
  const c=document.createElement('canvas'),brush=c.getContext('2d');
  // Match the website's 712 px portrait, centred at (412.5, 377.5).
  // Keep bleed around the image so zooming out never snaps the visible
  // circumference to the rectangular image boundary.
  const diameter=400,scale=diameter/712;
  c.width=c.height=diameter*1.25;
  brush.fillStyle='#fff';brush.fillRect(0,0,c.width,c.height);
  brush.drawImage(portrait,c.width/2-412.5*scale,c.height/2-377.5*scale,
    portrait.naturalWidth*scale,portrait.naturalHeight*scale);
  await add('portrait',c,diameter);
  return art
}
// Fall back to a coloured text imprint if a browser disallows canvas export.
const artwork=await publicationArtwork().catch(()=>null);
function showArt(key,x,top,w,h,base){
  const object=artwork[key];
  pg.images.add(object.id);
  pg.ops.push('q '+num(w)+' 0 0 '+num(h)+' '+num(x)+' '+num(H-top-h)+' cm /I'+object.id+' Do Q')
  // Keep the complete name searchable as a single phrase.
  pg.ops.push('q BT 3 Tr ET');
  textAt(key,x,base,w/width('R',1,key),'R',true);
  pg.ops.push('Q')
}
function portraitAt(x,top,size){
  if(!artwork)return;
  const image=artwork.portrait,offset=(1-image.w)/2;
  pg.images.add(image.id);
  // Clip to a unit-diameter circle in the PDF. Each quarter uses the
  // standard cubic control distance 2/3 * tan(pi/8) from the end point.
  pg.ops.push('q '+num(size)+' 0 0 '+num(size)+' '+num(x)+' '+num(H-top-size)+' cm',
    '1 .5 m 1 .7761424 .7761424 1 .5 1 c .2238576 1 0 .7761424 0 .5 c',
    '0 .2238576 .2238576 0 .5 0 c .7761424 0 1 .2238576 1 .5 c h W n',
    image.w+' 0 0 '+image.h+' '+offset+' '+offset+' cm /I'+image.id+' Do Q')
}
function initialsAt(x,base,size,w){
  if(artwork)return showArt('[ADA]',x,base-.94*size,w,size*artwork['[ADA]'].h,base);
  const em=w/width('R',1,'[ADA]');
  for(const s of ['[','ADA',']']){
    textAt(s,x,base,em,'R',true,s==='ADA'?navy:'.835 .102 .361 rg');x+=width('R',em,s)
  }
}
function publisherAt(x,top,h,alignRight=false){
  const lowerSize=.56*h,column=width('R',lowerSize,publisherTitle);
  const initialsWidth=width('R',h,'[ADA]');
  const w=artwork?artwork[publisher].w*h:column+.15*h+initialsWidth;
  if(alignRight)x-=w;
  if(artwork)showArt(publisher,x,top,w,h,top+.65*h);
  else{
    // The embedded Roman face has a .75em ascent and .25em descent for [].
    const upperSize=column/width('RItalic',1,publisherPrefix);
    textAt(publisherPrefix,x,top+.694*upperSize,upperSize,'RItalic',true,navy);
    textAt(publisherTitle,x,top+h-.194*lowerSize,lowerSize,'R',true,navy);
    initialsAt(x+w-initialsWidth,top+.75*h,h,initialsWidth)
  }
  return x
}
function hairline(at){
  pg.ops.push('.725 .714 .78 RG .45 w '+num(L)+' '+num(H-at)+' m '+num(R)+' '+num(H-at)+' l S')
}
function running(p){
  pg=p;
  const first=pg===front[0];
  const label=first?(theoryLabel||'Manuscript').toUpperCase():
    pg.kind==='contents'?'Contents':safeTitle(pg.chapter||title||'Manuscript');
  const nameX=publisherAt(R,45,18,true);
  const left=nameX-(first||!artwork?0:23);
  if(!first)portraitAt(left,45,18);
  jump(libraryHome,left,43,R-left,21);
  pageInk=first?berry:slate;
  const heading=truncate(label,'R',9,left-L-15);
  textAt(heading,L,58,9);
  if(pg.section&&pg.kind==='normal'){
    const x=L+width('R',9,heading)+15,w=left-x-15;
    if(w>35){
      const rows=linesFor(pg.section,{size:9},w);
      if(rows.length===1&&rows[0].ht<22){
        textAt('·',x-9,58,10,'R',false,berry);
        y=58-rows[0].base;drawLine(rows[0],x,w)
      }
    }
  }
  hairline(70);
  if(!front.includes(pg)){
    const folio=String(pg.folio);
    textAt(folio,(W-width('R',10,folio))/2,H-42,10,'R',false,navy)
  }
  pageInk='0 g'
}
// Cover and contents
chapter='';section=null;
page(front,'cover');
mark(libraryHome,0);
const coverBottom=B;
B-=71;
hairline(B+4);
portraitAt(L,B+17,42);
const nameLeft=L+(artwork?52:0);
textAt('Prepared with',nameLeft,B+22,9,'RItalic',false,slate);
publisherAt(nameLeft,B+28,30);
pageInk=navy;
right('Manuscript',R,B+33,10,'R');
pageInk=slate;
right(model.generated,R,B+49,10,'R');
function extra(){B=coverBottom;page(front,'cover',91)}
function frontRows(runs,style){return linesFor(runs,style,C)}
function typesetFront(runs,style){
  put(frontRows(runs,style),L,C,extra)
}
y=97;
pageInk=navy;
let frontSize=46;
while(frontSize>24&&frontRows(coverTitle,{size:frontSize,leading:1.15}).length>2)frontSize-=2;
typesetFront(coverTitle,{size:frontSize,leading:1.15});
if(author){y+=9;typesetFront(authors,{size:16,leading:1.25})}
if(address.length){
  pageInk=slate;y+=15;typesetFront(address,{size:9.4,leading:1.42})
}
if(abstract.length){
  if(y+71>B)extra();
  y+=32;pageInk=navy;textAt('Abstract',L,y,17);y+=9;
  pageInk='.11 .098 .153 rg';typesetFront(abstract,{size:10.7,leading:1.39,justify:true})
}
if(msc.length){
  if(y+38>B)extra();
  y+=12;typesetFront([{text:'Mathematics Subject Classification.  ',heading:true},...msc],{size:10})
}
const overview=toc.filter(({b})=>b.kind!=='subsection'&&!(b.label===theoryLabel&&caption(b)===title));
if(overview.length){
  const entries=overview.map(({b,ref})=>{
    const st={size:10.9,italic:b.kind==='chapter'&&!b.label&&!b.plate,leading:1.28};
    const ww=C-32;
    const rows=linesFor(b.runs,st,ww);
    return {rows,ref,ww,st}
  });
  function contentsTitle(){
    pageInk=navy;textAt('Contents',L,y,17);pageInk=slate;
    right('Page',R,y,9.6,'RItalic');y+=12;pageInk='.11 .098 .153 rg'
  }
  function contentsPage(){
    B=coverBottom;page(front,'contents',106);contentsTitle()
  }
  if(y+58+height(entries[0].rows)>B)contentsPage();
  else{y+=36;contentsTitle()}
  for(const e of entries){
    if(y+height(e.rows)>B)contentsPage();
    listing(e.rows,L,e.ww,e.ref,'',e.st,contentsPage)
  }
}
if(acknowledgements.length){
  const rows=frontRows(acknowledgements,{size:10,leading:1.4,justify:true});
  if(rows.length){
    if(y+34+keepTogether(rows,0)>B)extra();
    y+=26;pageInk=navy;textAt('Acknowledgements',L,y,17);y+=8;
    pageInk='.11 .098 .153 rg';put(rows,L,C,extra)
  }
}
for(const p of front)running(p);
