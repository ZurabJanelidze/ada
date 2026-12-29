// A visible unmarked step is also a valid preview destination. A
// bracketed address still requires a mark when the checker verifies it.
function localStepEntry(scope,k,stamp){
 return citationOptions(scope,k,'stamp:'+stamp).find(c=>!c.prefix&&c.stamp===stamp&&
   c.index!==scope[k].claim&&stepDisplay(scope,scope[c.index]))
}
// Resolve against the sentence that owns each citation. Two paragraphs
// can both contain "Assumption 1", and an inherited title may shadow a local one.
// A label may still have its visible spelling during editing or in an
// imported manuscript. Match it to an earlier sentence in this proof only.
function visibleStepSites(scope,k,raw){
 const sites=[];
 if(!visibleStepSyntax.test(raw))return sites;
 let available;
 for(const m of raw.matchAll(visibleStepTokens)){
   if(!m[2]||!beforeStepNumber.test(raw.slice(0,m.index)))continue;
   const line=stepByLabel(scope,scope[k],m[2]);
   if(!line)continue;
   available??=citationOptions(scope,k).filter(c=>!c.prefix&&c.index!==scope[k].claim);
   const target=available.find(c=>c.stamp===line.stamp);
   if(target)sites.push({target,from:m.index,to:m.index+m[0].length})
 }
 return sites
}
function previewSites(scope,k){
 const r=scope[k],sites=[];
 if(!r||r.comment&&!r.announcement?.hint)return sites;
 const raw=r.raw??r.line.text,offset=r.offset||0;
 function add(entry,from,to){
   if(r.announcement&&from<r.announcement.from+(r.next||0))return;
   const target=entry?.prefix?entry:entry&&scope[entry.index];
   if(!target)return;
   const part=/^#\d+/.exec(raw.slice(to))?.[0]||'';
   sites.push({target,part,from,to:to+part.length})
 }
 for(const hit of referenceSites(scope,k)){
   const shift=leoCitationOffset(r,hit,offset);
   add(hit.target,hit.from-shift,hit.to-shift)
 }
 for(const hit of visibleStepSites(scope,k,raw))
   if(!sites.some(s=>s.from<hit.to&&hit.from<s.to))add(hit.target,hit.from,hit.to);
 if(r.tags?.length){
   for(const tag of r.tags){
     const target=localStepEntry(scope,k,tag.num);
     if(target)add(target,tag.from,tag.to)
   }
 }
 if(raw.includes('@'))for(const m of raw.matchAll(/(?<![\p{L}\p{N}_@\\])@(?:[A-Za-z_]\w*\.)?\d+(?:\.\d+)*(?![\p{L}\p{N}_]|\.[\p{L}\p{N}_])/gu)){
   add(citationOptions(scope,k,m[0]).find(e=>e.ref===m[0]),m.index,m.index+m[0].length)
 }
 return sites.sort((a,b)=>a.from-b.from)
}
function referenceAt(doc,pos){
 const line=doc.lineAt(pos),rows=structure(doc).rows,row=rows[line.number-1];
 if(!row)return;
 const step=stepAt(row,pos);
 const scope=step?stepContext(rows,row.paragraph):rows,k=step?.index??line.number-1;
 const at=pos-(step?.from??line.from);
 return previewSites(scope,k).find(r=>r.from<=at&&at<r.to)
}
// Fitch suppresses the step's own label. Keep the citations in sentence
// order, including when a renumbered part has its own display span.
function fitchReference(event,node,scope,step){
 if(!plainReferenceClick(event))return;
 const selector='.citation,.stepNumber,.ref';
 let hit=event.target.closest(selector);
 if(!hit)return;
 if(/^#\d+$/.test(hit.textContent))hit=hit.previousElementSibling;
 const spans=[...node.querySelectorAll(selector)].filter(el=>!/^#\d+$/.test(el.textContent));
 const sites=previewSites(scope,step.index),ref=sites[spans.indexOf(hit)];
 if(!ref||sites.length!==spans.length)return;
 event.preventDefault();
 showReferencePreview(event,ref)
}
// Newly painted or wrapped step references may have no link rectangle.
// Resolve clicks on their actual ink via the editable paragraph map.
function notebookReference(event,doc,edit){
 if(!edit?.map||edit.field||!plainReferenceClick(event))return;
 const key=edit.key,line=doc.line(key+1),rows=structure(doc).rows,row=rows[key];
 const reading=nbPartLine(doc,key),prefix=edit.node.textContent.lastIndexOf(reading.text);
 if(prefix<0)return;
 const hit=edit.map.hit(event.clientX,event.clientY),at=hit-prefix;
 // Empty space at the end of a line snaps to the nearest caret too.
 const point=edit.map.point(hit),page=point.row.page.element.getBoundingClientRect();
 if(Math.abs(event.clientX-page.left-point.x*page.width/595.28)>12*page.width/595.28)return;
 const scope=row.paragraph?stepContext(rows,row.paragraph):rows;
 for(const step of row.steps||[null]){
   const base=step?step.from-line.from:0;
   if(step&&(at<reading.offset(base)||at>reading.offset(base+step.raw.length)))continue;
   for(const ref of previewSites(scope,step?.index??key)){
     if(at>=reading.offset(base+ref.from)&&at<=reading.offset(base+ref.to)){
       showReferencePreview(event,ref);return
     }
   }
 }
}
function sourceReference(event){
 const line=event.target.closest('#editor .cm-line');
 if(!line||event.target.closest('button,input,a,textarea,.visualFormula,.visualWords'))return;
 const widget=event.target.closest('.manuscriptNumber')||
   (!event.clientX&&!event.clientY&&event.target.closest('.ref,.stepNumber,.citation'));
 const letter=!widget&&pointedLetter(event,line);
 const pos=widget?editor.posAtDOM(widget):letter?editor.posAtDOM(letter.node,letter.at):
   editor.posAtCoords({x:event.clientX,y:event.clientY},false);
 return pos!=null?referenceAt(editor.state.doc,pos):null
}
function referenceReading({target,part=''}){
 const doc=editor.state.doc,rows=structure(doc).rows;
 const prefix=target.prefix||'',nums=currentNums(prefix);
 const row=prefix?importedSource.get(prefix)?.[target.index]:target;
 const label=(!prefix&&stepDisplay(rows,target))||nums.citation(target,target.qualified||resultLabel(target));
 const name=target.name?' ('+target.name+')':'';
 const suffix=active.displays.showPartNumbers===false?'':displayedPart(row,part,doc,prefix,target.index);
 let text=target.text||'';
 if(row?.line){
   if(row.physical!=null||!prefix&&stepDisplay(rows,row)){
     // Keep local step labels, visible part numbers and subproof scope.
     const i=row.physical??row.line.number-1,reading=nbPartLine(doc,i);
     const from=row.physical==null?0:row.from-doc.line(i+1).from;
     const end=row.physical==null?row.line.text.length:from+row.raw.length;
     text=reading.text.slice(reading.offset(from),reading.offset(end));
     if(row.mark){
       const a=reading.offset(from+row.mark.from)-reading.offset(from);
       const b=reading.offset(from+row.mark.to)-reading.offset(from);
       const before=text.slice(0,a).trimEnd(),after=text.slice(b).trimStart();
       text=before+(before&&after&&!after.startsWith('.')?' ':'')+after
     }
   }else{
     text=citationBody(row).s||row.line.text;
     if(!row.waiting&&!text.endsWith('.'))text+='.'
   }
 }
 const i=prefix?target.index:row?.physical??row?.line?.number-1;
 return {label:label+suffix+name,origin:target.origin||'',text:nums.text(text.trim()),
   rows:prefix?importedSource.get(prefix):rows,i,prefix,step:row?.physical!=null?row:null}
}
function referenceWords(holder,{rows,i,prefix,step}){
 const row=rows[i];
 holder.classList.add('writtenStep');
 const source=document.querySelector('#editor .fitchSentence')||document.querySelector('#editor .cm-line');
 if(source){
   const style=getComputedStyle(source);
   for(const key of ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing'])holder.style[key]=style[key]
 }
 if(step){
   const scope=stepContext(rows,row.paragraph);
   holder.replaceChildren(fitchText(scope,step).cloneNode(true));
   return
 }
 const body=citationBody(row),from=body.s?body.start:0,marks=[];
 readingMarks(rows,i,(start,n,cls,partTarget)=>{
   if(start+n>from)marks.push({from:Math.max(0,start-from),to:start+n-from,cls,partTarget})
 });
 holder.replaceChildren(displayWords(row.line.text.slice(from),marks,i,prefix))
}
async function referencePaper(holder,{rows,i,prefix,step}){
 // Use the book's equation cache, line breaker and glyph placement. Reprint
 // only the cited sentence, even when it shares a paragraph with other steps.
 const scale=notebook.scale;
 const model=pdfModel(()=>{},{line:i,previewRows:rows,previewStep:step,prefix});
 if(!model.blocks[0]?.runs.length)return;
 model.nbLine={y:40};
 const [page]=await notebookPaper(model);
 if(!holder.isConnected||!page?.regions.length)return;
 const root=page.root,sheet=el('div','referencePaper');
 sheet.append(root);holder.append(sheet);
 const bounds=root.getBBox();
 if(!bounds.width||!bounds.height){sheet.remove();return}
 const width=bounds.width+6,height=bounds.height+6;
 root.setAttribute('viewBox',[bounds.x-3,bounds.y-3,width,height].join(' '));
 root.setAttribute('width',width);root.setAttribute('height',height);
 root.style.transform='scale('+scale+')';
 root.style.transformOrigin='top left';
 sheet.style.width=width*scale+'px';sheet.style.height=height*scale+'px';
 holder.replaceChildren(sheet);
 holder.parentNode.classList.add('referencePrinted')
}
let openReference;
function closeReferencePreview(){
 openReference?.remove();
 openReference=null
}
function showReferencePreview(event,reference){
 closeReferencePreview();
 const reading=referenceReading(reference),{label,origin,text}=reading;
 if(!text)return;
 const box=openReference=el('aside'),heading=el('div','referenceHeading');
 box.id='referencePreview';box.setAttribute('role','region');box.setAttribute('aria-label',label);
 const close=button(null,'x',closeReferencePreview,'ic');
 close.title='Close preview';close.setAttribute('aria-label',close.title);
 close.onmousedown=e=>e.preventDefault();
 heading.append(el('strong','',label),close);box.append(heading);
 if(origin)box.append(el('div','referenceOrigin',origin));
 const holder=el('div','referenceStatement',text);
 holder.setAttribute('aria-label',text);
 box.append(holder);document.body.append(box);
 const margin=10,gap=15,anchor=!event.detail&&!event.clientX&&!event.clientY&&event.target.getBoundingClientRect();
 const x=anchor?anchor.left:event.clientX,y=anchor?anchor.bottom:event.clientY;
 function place(){
   const below=innerHeight-y-gap-margin,above=y-gap-margin;
   const up=below<Math.min(box.scrollHeight,135)&&above>below;
   box.style.maxHeight=Math.max(48,Math.min(448,up?above:below))+'px';
   box.style.left=Math.max(margin,Math.min(x-18,innerWidth-box.offsetWidth-margin))+'px';
   box.style.top=Math.max(margin,up?y-gap-box.offsetHeight:y+gap)+'px'
 }
 place();
 if(!reading.rows?.[reading.i]?.line)return;
 if(languageMode==='notebook'&&notebook){
   referencePaper(holder,reading).then(place).catch(error=>console.warn('Preview typesetting',error))
 }else{
   referenceWords(holder,reading);place()
 }
}
// A press can reveal the editable spelling of a rendered number. Resolve
// it beforehand and only open after a click, never at the start of a drag.
let referencePress;
function plainReferenceClick(e){return !e.button&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey&&e.detail<2}
document.addEventListener('pointerdown',e=>{
 referencePress=null;
 if(openReference&&!openReference.contains(e.target))closeReferencePreview();
 if(!plainReferenceClick(e)||!e.target.closest('#editor .cm-line'))return;
 const ref=sourceReference(e);
 if(ref)referencePress={ref,x:e.clientX,y:e.clientY,doc:editor.state.doc}
},true);
document.addEventListener('click',e=>{
 const pressed=referencePress;referencePress=null;
 if(openReference){
   if(openReference.contains(e.target))return;
   closeReferencePreview()
 }
 if(!plainReferenceClick(e))return;
 if(pressed&&(Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)>5||editor.state.doc!==pressed.doc))return;
 const ref=pressed?.ref||sourceReference(e);
 if(ref)showReferencePreview(e,ref)
},true);
document.addEventListener('keydown',e=>{
 if(!openReference)return;
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation()}
 if(e.key==='Escape'||!openReference.contains(e.target))closeReferencePreview()
},true);
document.addEventListener('scroll',e=>{
 if(openReference&&!openReference.contains(e.target))closeReferencePreview()
},true);
document.addEventListener('input',closeReferencePreview,true);
window.addEventListener('resize',closeReferencePreview);
