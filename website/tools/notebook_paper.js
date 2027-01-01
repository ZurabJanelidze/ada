// Notebook is a second output device for pdfBook. Let the print engine break
// the lines, place the formulas, paginate, and resolve the table of contents.
// A source paragraph spanning a page break gets one SVG group on each sheet.
const notebookMeasurements=new WeakMap();
let notebookBrand;
function notebookArtwork(make){
 // The wordmark never depends on the draft. Avoid encoding large images
 // after every edit. Allow a transient image load failure to be retried.
 return notebookBrand??=make().catch(()=>{notebookBrand=null;return null})
}
function nbRawAdvance(size){return size*.6}
// Measure literal Unicode text in the same font the editable page uses.
// No formula parser, operator catalogue or generated math image is needed.
const nbFormulaFont='KaTeX_Math, KaTeX_Main, serif';
// Keep variables in math italic and words, delimiters and digits upright.
// Measuring and painting use the same ranges and advances, including
// when a call is still missing its closing parenthesis.
function nbFormulaWidth(text,size,draw){
 const ctx=nbFormulaWidth.ctx??=document.createElement('canvas').getContext('2d');
 ctx.fontKerning='none';
 let width=0;
 for(const [part] of text.matchAll(/[\p{L}\p{M}]+|[^\p{L}\p{M}]+/gu)){
   const variable=/^\p{L}\p{M}*$/u.test(part);
   ctx.font=variable?'italic '+size+'px '+nbFormulaFont:size+'px KaTeX_Main, serif';
   draw?.(part,width,variable);
   width+=ctx.measureText(part).width
 }
 return width
}
async function notebookPaper(model,tick=async()=>{}){
 const sheets=new Map();
 const svg=(name,parent,attrs={})=>{
   const node=document.createElementNS('http://www.w3.org/2000/svg',name);
   for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
   parent.append(node);return node
 };
 // Formula sizes, vector glyphs and diagram backgrounds depend only on
 // the fully expanded TeX and display style. Reuse them while typing.
 let cache=notebookMeasurements.get(active);
 if(!cache)notebookMeasurements.set(active,cache=new Map());
 let drawing,activeLine;
 function begin(pg,w,h){
   const element=document.createElement('div');
   element.className='nbPaper';
   element.style.cssText='position:relative;background:white;color:black;width:'+w+'px;height:'+h+'px';
   const root=svg('svg',element,{width:w,height:h,viewBox:'0 0 '+w+' '+h,fill:'black',
     'font-family':'KaTeX_Main, serif','text-rendering':'geometricPrecision'});
   root.style.cssText='position:absolute;inset:0;display:block;font-kerning:none;font-variant-ligatures:none;white-space:pre';
   sheets.set(pg,{element,root,regions:[],links:[],kind:pg.kind})
 }
 function layer(pg){return drawing||sheets.get(pg).root}
 function scope(block,field){
   paper.block=block;paper.field=field;
   drawing=activeLine=null
 }
 function line(pg,x,y,w,h,size,baseline,inset=0,manual){
   const {field,block}=paper;
   if(!field&&!block)return;
   const {root,regions}=sheets.get(pg);
   let part=regions.at(-1);
   if(!part||part.block!==block||part.field!==field){
     const element=svg('g',root);
     part={x,y,w,h,element,lines:[],size,block,field};
     regions.push(part)
   }
   part.h=y+h-part.y;
   // Keep the full paragraph clickable while placing an empty caret at the text start.
   activeLine={x:x+inset,y,w:w-inset,h,baseline,ink:[]};
   if(manual)activeLine.manual=manual;
   part.lines.push(activeLine);
   drawing=part.element
 }
 // Interword spaces have an advance but no SVG glyph. Retain their
 // locations for copying, independently of source substitutions.
 function gap(){
   if(activeLine)(activeLine.gaps??=new Set()).add(activeLine.ink.length)
 }
 function text(pg,s,x,y,size,font,ink){
   if(font==='NbFormula'){
     nbFormulaWidth(s,size,(part,dx,variable)=>
       text(pg,part,x+dx,y,size,variable?'NbVariable':'NbUpright',ink));
     return
   }
   const node=svg('text',layer(pg),{x,y,'font-size':size});
   // The compositor keeps “ QED” with the preceding word. SVG otherwise
   // collapses the leading space when the two words use separate nodes.
   if(s.startsWith(' '))node.style.whiteSpace='pre';
   if(font==='NbVariable'||font==='NbUpright'){
     if(font==='NbVariable'){
       node.setAttribute('font-family',nbFormulaFont);
       node.setAttribute('font-style','italic')
     }
     node.setAttribute('data-notebook-mode','expressions')
   }
   if(font==='NbRaw'){
     node.setAttribute('font-family','"Courier New", Courier, monospace');
     node.setAttribute('x',Array.from(s,(_,i)=>x+i*nbRawAdvance(size)).join(' '))
   }
   if(font.includes('Bold'))node.setAttribute('font-weight','bold');
   if(font.includes('Italic'))node.setAttribute('font-style','italic');
   // Printed prose and mathematics use black. Preserve the imprint colours.
   if(!drawing&&ink.endsWith(' rg')){
     const rgb=ink.split(' ').slice(0,3).map(v=>Math.round(255*Number(v)));
     node.setAttribute('fill','rgb('+rgb.join(',')+')')
   }
   node.textContent=s;
   if(activeLine&&drawing){
     if(font!=='NbRaw')node.nbText={font,x};
     activeLine.ink.push(node)
   }
 }
 function rule(pg,x,y,x2,y2,width,stroke='black',dots=false){
   const path=svg('line',layer(pg),{x1:x,y1:y,x2,y2,stroke,'stroke-width':width});
   if(dots){
     path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-dasharray','0 4.3')
   }
 }
 function art(pg,item,x,y,w,h,portrait=false,key,base){
   const image=svg('image',layer(pg),{x,y,width:w,height:h,href:item.href,preserveAspectRatio:'none'});
   if(portrait)image.style.clipPath='circle(40%)';
   if(key==='[ADA]'&&activeLine&&drawing){
     image.setAttribute('aria-label',key);
     activeLine.ink.push({wordmark:key,x,right:x+w,base,size:(base-y)/.94})
   }
 }
 function formula(pg,item,p,x,baseline){
   // Position the same glyphs used by the PDF. A nested SVG supplies the
   // clip window for a displayed expression split across multiple lines.
   const height=p.a+p.d,top=baseline-p.a;
   const scale=height/(item.above+item.below);
   let host=layer(pg),left=x;
   if(p.full){
     host=svg('svg',host,{x,y:top,width:p.w,height,overflow:'hidden'});
     left=-p.shift;baseline=p.a
   }
   if(item.ink)svg('image',host,{x:left-item.inset*scale,y:baseline-p.a,width:item.inkWidth*scale,height,
     preserveAspectRatio:'none',href:item.ink,style:'mix-blend-mode:multiply'});
   const glyphs=item.glyphs;
   for(let i=0;i<glyphs.length;){
     const start=i,first=glyphs[i],positions=[];
     let value='';
     while(i<glyphs.length){
       const g=glyphs[i];
       if(g.face!==first.face||g.size!==first.size||g.y!==first.y)break;
       positions.push(left+g.x*scale);
       value+=String.fromCodePoint(g.code);
       i++
     }
     const [family,style]=first.face.name.split('-');
     const node=svg('text',host,{x:positions.join(' '),y:baseline-first.y*scale,
       'font-family':family,'font-size':first.size*scale});
     if(style?.includes('Italic'))node.setAttribute('font-style','italic');
     if(style?.includes('Bold'))node.setAttribute('font-weight','bold');
     node.textContent=value;
     if(activeLine&&drawing){
       // Keep a view into the measured formula, without copying its
       // glyph list or the SVG's individual x positions a second time.
       if(value.length===i-start)node.nbMath={glyphs,start,end:i,left,scale};
       activeLine.ink.push(node)
     }
   }
 }
 function graph(pg,plate,x,y){
   const host=svg('g',layer(pg),{transform:'translate('+x+' '+y+')',stroke:'black',
     'stroke-width':plate.weight,'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'});
   const at=p=>p.x+' '+p.y;
   const cubic=p=>'C'+at(p.u)+' '+at(p.v)+' '+at(p.b);
   for(const e of plate.edges){
     const d='M'+at(e.a)+(e.turns||[]).map(cubic).join('')+cubic(e)+
       'M'+at(e.left)+'C'+at(e.l1)+' '+at(e.l2)+' '+at(e.b)+
       'C'+at(e.r2)+' '+at(e.r1)+' '+at(e.right);
     svg('path',host,{d})
   }
   for(const n of plate.nodes)svg('rect',host,{x:n.x-n.a,y:n.y-n.b,width:n.a*2,height:n.b*2,rx:n.font*.38,fill:'white'})
 }
 function label(pg,x,y,zoom){
   drawing=pg?svg('g',sheets.get(pg).root,{transform:'translate('+x+' '+y+') scale('+zoom+')'}):null
 }
 async function measure(requests,progress){
   const keys=requests.map(r=>(r.block?'d':'i')+r.tex);
   const measured=keys.map(k=>cache.get(k));
   const todo=requests.filter((r,i)=>!measured[i]);
   if(!todo.length)return measured;
   const fresh=await pdfFormulaImages(todo,progress,true);
   let next=0;
   for(let i=0;i<keys.length;i++){
     if(measured[i])continue;
     const item=measured[i]=fresh[next++];
     if(item.ink?.length>100000||item.glyphs.length>500)continue;
     cache.set(keys[i],item);
     if(cache.size>2000)cache.delete(cache.keys().next().value)
   }
   return measured
 }
 function finish(pages,targets,toc){
   // Keep only what the cover's contents list prints. A title edit may
   // hide or reveal the theory heading. Do not retain proof page objects.
   if(toc&&!model.nbFront){
     model.nbUsesTitle=pages.some(p=>p.kind!=='cover'&&p.kind!=='contents'&&!p.chapter);
     model.nbOutline=toc.filter(({b})=>b.kind!=='subsection').map(({b,ref})=>{
       const target=targets.get(ref);
       return {kind:b.kind,label:b.label,runs:b.runs,plate:b.plate?{nodes:[]}:null,
         destination:target&&{pg:{folio:target.pg.folio},y:target.y}}
     })
   }
   const index=new Map(pages.map((p,i)=>[p,i]));
   if(model.nbFront)for(const {destination} of model.blocks){
     if(destination)index.set(destination.pg,pages.length+destination.pg.folio-1)
   }
   return pages.map(pg=>{
     const sheet=sheets.get(pg);
     for(const {x,y,w,h,id,subsection} of pg.links){
       const reference=model.nbReferences?.get(id);
       const target=targets.get(reference?.target.n??id);
       if(target||reference)sheet.links.push({x,y,w,h,reference,page:target&&index.get(target.pg),top:target?.y,
         subsection:subsection&&target?subsection+' · page '+target.pg.folio:undefined})
     }
     return sheet
   })
 }
 function proofMark(pg,kind,x,y,w,stroke,base,size,margin){
   const opening=kind==='start',entry=kind==='open';
   // “Proof.” and the filled square share one protected caret stop. Draw
   // the label in the paragraph without inserting six editable glyphs.
   if(opening)svg('text',layer(pg),{class:'nbProofLabel',x:margin,y:base,
     'font-size':size,'font-style':'italic'}).textContent='Proof.';
   svg('rect',layer(pg),{class:opening?'nbProofStart':entry?'nbDepthOpen':'nbDepthClose',
     x,y,width:w,height:w,'stroke-width':stroke,stroke:stroke?'black':'none',fill:stroke?'none':'black',
     'aria-label':opening?'Start of proof':entry?'Enter subargument':'Leave subargument'});
   if(!activeLine||!drawing)return;
   if(opening){
     // Include the margin mark in the hit area without shifting the text
     // or shortening any of the continuation lines.
     const region=sheets.get(pg).regions.at(-1);
     region.w+=region.x-margin;region.x=margin
   }
   activeLine.ink.push({proofMark:kind,s:opening?'■':entry?'▪':'▫',
     x:x-stroke/2,right:x+w+stroke/2,base,size})
 }
 function square(pg,x,y,w,stroke){
   const end=paper.block?.proofEndSource,sheet=sheets.get(pg);
   const separate=Number.isInteger(end)&&activeLine&&drawing;
   const host=separate?svg('g',sheet.root):layer(pg);
   svg('rect',host,{class:'nbProofSquare',x,y,width:w,height:w,'stroke-width':stroke,
     stroke:'black',fill:'none','aria-label':'End of proof'});
   if(!activeLine||!drawing)return;
   if(!separate){activeLine.proofEnd={x,y,w};return}
   // A closing command on a separate source line borrows the preceding
   // baseline. Only the square belongs to that command's caret map.
   const box={x:x-2,y:activeLine.y,w:w+4,h:activeLine.h};
   const line={...box,baseline:activeLine.baseline,ink:[],proofEnd:{x,y,w}};
   sheet.regions.push({...box,element:host,lines:[line],size:sheet.regions.at(-1).size,
     block:{kind:'proofEnd',nbFrom:end,nbTo:end}})
 }
 const paper={begin,scope,line,gap,text,rule,square,proofMark,art,formula,graph,label,measure,finish};
 return pdfBook(model,tick,paper)
}
