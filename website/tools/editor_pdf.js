// Share the browser's serif face with the website without redistributing
// a system font. Embed the wordmark once for all pages, with searchable
// text underneath. The editor's mathematical typesetting is unchanged.
const navy='.039 .027 .2 rg',berry='.682 .078 .302 rg',slate='.318 .31 .388 rg';
let pageInk='0 g';
const libraryHome='ada-library-cover';
const publisherPrefix='Mathematical',publisherTitle='Theory Lab [ADA]';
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
  const size=170;
  for(const key of ['[ADA]',publisherPrefix,publisherTitle]){
    const c=document.createElement('canvas'),brush=c.getContext('2d');
    const font=(key===publisherPrefix?'italic ':'')+size+'px Georgia, "Times New Roman", serif';
    brush.font=font;
    const letters=Array.from(key),widths=letters.map(s=>brush.measureText(s).width-.022*size);
    c.width=Math.ceil(widths.reduce((a,b)=>a+b,0)+.08*size);
    c.height=Math.ceil(size*1.32);
    brush.font=font;brush.fillStyle='#fff';brush.fillRect(0,0,c.width,c.height);
    let x=.025*size;
    letters.forEach((s,i)=>{
      brush.fillStyle=s==='['||s===']'?'#d51a5c':'#0a0733';
      brush.fillText(s,x,.94*size);x+=widths[i]
    });
    await add(key,c,size)
  }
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
function showArt(key,x,top,w,h){
  const object=artwork[key];
  pg.images.add(object.id);
  pg.ops.push('q '+num(w)+' 0 0 '+num(h)+' '+num(x)+' '+num(H-top-h)+' cm /I'+object.id+' Do Q')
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
function markWidth(key,size){
  return artwork?artwork[key].w*size:width(key===publisherPrefix?'RItalic':'R',size,key)
}
function libraryName(x,base,size,key,fit){
  const font=key===publisherPrefix?'RItalic':'R';
  const w=fit||markWidth(key,size);
  if(artwork){
    showArt(key,x,base-.94*size,w,size*artwork[key].h);
    // The visible artwork is accompanied by a selectable text equivalent.
    pg.ops.push('q BT 3 Tr ET');
    textAt(key,x,base,w/width(font,1,key),font,true);
    pg.ops.push('Q')
  }else{
    const em=w/width(font,1,key);
    for(const s of key.split(/(\[|\])/)){
      if(!s)continue;
      textAt(s,x,base,em,font,true,s==='['||s===']'?'.835 .102 .361 rg':navy);x+=width(font,em,s)
    }
  }
  return w
}
function hairline(at){
  pg.ops.push('.725 .714 .78 RG .45 w '+num(L)+' '+num(H-at)+' m '+num(R)+' '+num(H-at)+' l S')
}
function running(p){
  pg=p;
  const first=pg===front[0];
  const label=first?(theoryLabel||'Manuscript').toUpperCase():
    pg.kind==='contents'?'Contents':safeTitle(pg.chapter||title||'Manuscript');
  const headSize=10.5;
  const titleX=R-markWidth(publisherTitle,headSize);
  const prefixX=titleX-.21*headSize-markWidth(publisherPrefix,headSize);
  const left=prefixX-(first||!artwork?0:23);
  libraryName(prefixX,58,headSize,publisherPrefix);
  libraryName(titleX,58,headSize,publisherTitle);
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
libraryName(nameLeft,B+36,11.5,publisherPrefix);
libraryName(nameLeft,B+54,18,publisherTitle);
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
