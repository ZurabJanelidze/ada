// Only the edited paragraph needs new ink while the author is typing.
// Splice the change into the last *painted* reading. The native input may
// already be several letters ahead. Never reconstruct source from the ink.
function nbDraftBlock(edit,split){
 const r=edit.region,b=r?.block;
 if(!r?.hit||!b||edit.field||edit.composing||!edit.map||
    !['comment','paragraph','proof'].includes(b.kind)||b.proofEndSource!=null)return;
 const value=edit.node.textContent,old=edit.map.source;
 const proof=b.kind==='proof';
 // A new proof line is classified as prose while its first word is
 // incomplete. Its baseline and proof boundaries still belong to the
 // argument. Keep that transient choice out of the stored manuscript.
 const kind=edit.node.dataset.kind;
 if(proof!==(kind==='proof')&&!(proof&&kind==='comment'&&edit.context.inside&&
    !edit.context.explicitComment&&!isComment(value)))return;
 const bounds=proof&&nbProofBounds(edit);
 const open=!!bounds?.from&&split?.from==null,close=bounds&&bounds.to<value.length&&split?.to==null;
 const before=proof?old.replace(nbOpener,'').replace(/(?<![^\s.])QED\.\s*$/i,'').replace(/[ \t]+$/,''):old;
 const original=proof?value.slice(split?.from??bounds?.from??0,split?.to??bounds?.to):value;
 const body=proof?original.replace(/[ \t]+$/,''):original;
 let from=0,to=before.length,end=body.length;
 while(from<to&&from<end&&before[from]===body[from])from++;
 while(to>from&&end>from&&before[to-1]===body[end-1]){to--;end--}
 const insert=body.slice(from,end),removed=before.slice(from,to);
 // These edits change the set of caret stops or activate a command.
 // Appending ordinary text after a rendered depth marker or a list
 // item leaves its non-text glyphs intact. Keep the full layout path
 // for edits to the markers themselves or across a split.
 const append=!split&&from===before.length&&value!==old;
 const list=/^-/.test(body)||/^-/.test(before);
 if(/[\n\r\\\[\]{}$]/.test(insert+removed)||list&&!(append&&/^-+ \S/.test(before))||
    /\b(?:Assumption|Conclusion|Goal)\.$/i.test(body))return;
 // On a blank line the only printed token may be a temporary dot.
 const middle=b.temporary||b.nbBlank?[]:b.runs.filter(v=>!v.leoStart&&!v.leoEnd&&!v.break);
 if(middle.some(v=>v.image||v.leoShift&&!append)||b.runs.some(v=>v.break)&&middle.length)return;
 const token=run=>run.tex??run.text??'';
 const flat=middle.map(token).join('');
 let left=from,right=to;
 // Appending at the end needs no character alignment, even when a
 // long paragraph has many typeset expressions and abbreviated references.
 if(from===before.length)left=right=flat.length;
 else if(flat!==before){
   // Headings, TeX delimiters, hidden arguments and generated phrases can
   // all shift printed offsets. Match across them without unfolding them.
   const glyphs=s=>s.split('').map((s,from)=>({s,from,to:from+1}));
   const ink=glyphs(flat);
   nbAlign(glyphs(before),ink);
   const edge=p=>p===before.length?flat.length:ink.findIndex(g=>g.to>p||g.from>=p);
   left=edge(from);right=edge(to);
   if(left<0||right<left||removed&&left===right)return;
 }
 const runs=open?[{leoStart:true}]:[];
 function addText(text){
   const prev=runs.at(-1);
   if(prev?.text&&Object.keys(prev).length===1)runs[runs.length-1]={text:prev.text+text};
   else runs.push({text})
 }
 let offset=0,placed=false;
 for(const run of middle){
   const s=token(run),last=offset+s.length;
   if(!s||last<=left)runs.push(run);
   else if(offset>=right){
     if(!placed&&insert)addText(insert);
     placed=true;runs.push(run)
   }else{
     const start=Math.max(0,left-offset),stop=Math.min(s.length,right-offset);
     const part=s.slice(0,start)+(placed?'':insert)+s.slice(stop);
     if(split&&run.tex!=null&&(start===0&&stop===s.length||!/[\\{}]/.test(s))){
       // Enter can move a whole formula to the other half, sometimes
       // leaving only punctuation here. Never splice structural TeX.
       if(part)addText(part)
     }else if(run.tex!=null){
       // An edit inside a literal formula can be drawn in place. Leave
       // structural TeX edits and generated symbols to the compositor.
       if(/[\\{}]/.test(s)||/\s/.test(insert)||s.slice(start,stop)!==removed)return;
       if(part)runs.push({...run,tex:part})
     }else if(part)runs.push({...run,text:part});
     placed=true
   }
   offset=last
 }
 if(!placed&&insert)addText(insert);
 if(!body)runs.splice(Number(open),runs.length,{break:true});
 if(close)runs.push({text:' QED',leoEnd:true});
 const source=edit.context.flushLeft&&split?.from==null?nbFlushLeft+original:original;
 return nbManualRuns({...b,runs,temporary:false,nbBlank:false,nbFrom:edit.key,nbTo:edit.key},source)
}
// Reserve one new baseline immediately on Enter within a proof.
// Keep subsequent hit targets attached to their actual manuscript lines.
// Prepare both halves from the same painted text before moving the
// caret. Otherwise the new edit initially points to the *following*
// paragraph and every keystroke restarts a full layout until one finishes.
function nbSplitBaseline(book,edit,before,after){
 const {key,region:r}=edit,page=r?.page;
 if(!nbSquareInput(edit.context)||!r?.hit||r.block?.kind!=='proof'||r.block.proofEndSource!=null||
    !page||book.places.get(key)?.length!==1||
    book.doc.lines!==(book.draftLines??book.mapped?.lines)+1||
    r.y+r.h>735||page.regions.some(p=>p!==r&&p.displacement))return false;
 const tail=!/^\s*(?:QED\.)?\s*$/i.test(after);
 const previous=tail?nbDraftBlock(edit,{to:before.length}):edit.dirty&&nbDraftBlock(edit);
 const following=tail&&nbDraftBlock(edit,{from:edit.node.textContent.length-after.length});
 if(tail&&(!previous||!following))return false;
 const last=r.lines.at(-1),height=Math.max(14.74,last.h),y=r.y+r.h+3;
 // A previous draft may have wrapped, or lost a tall formula. Fold its
 // temporary CSS shift into the new positions once, including when
 // pressing Enter repeatedly before pagination catches up.
 const shift=r.displacement||0,dy=height+3+shift;
 r.baseHeight=r.h;r.displacement=0;
 const x=71+(r.block.indent||1.5)*11,w=524.28-x;
 // Match print layout immediately on Enter, before the new proof is read.
 const firstIndent=!book.doc.line(key+1).text.trim(),inset=firstIndent?16.5:0;
 const element=document.createElementNS('http://www.w3.org/2000/svg','g');
 r.element.after(element);
 const square=r.element.querySelector('.nbProofSquare');
 if(square&&after.trim()){
   element.append(square);
   square.setAttribute('y',String(+square.getAttribute('y')+y-last.y));
   delete last.proofEnd;
   r.block={...r.block,runs:r.block.runs.filter(v=>!v.leoEnd)}
 }
 const next={page,key:key+1,x,y,w,h:height,element,size:11,
   block:{kind:'proof',runs:following?.runs||[],firstIndent,indent:r.block.indent,nbFrom:key+1,nbTo:key+1},
   lines:[{x:x+inset,y,w:w-inset,h:height,baseline:y+11,ink:[]}]};
 for(const p of page.regions){
   if(p.y<=r.y)continue;
   if(shift)for(const n of [p.element,p.hit,p.left,p.right])if(n)n.style.translate='';
   p.y+=dy;
   for(const line of p.lines||[]){line.y+=dy;line.baseline+=dy}
   p.element?.setAttribute('transform','translate(0 '+((p.draftOffset||0)+dy)+')');
   p.draftOffset=(p.draftOffset||0)+dy;
   for(const n of [p.hit,p.left,p.right])if(n)n.style.top=(parseFloat(n.style.top)+dy)+'px'
 }
 for(const a of page.element.querySelectorAll('.nbAdd,.nbLink')){
   const top=parseFloat(a.style.top);
   if(top>r.y){
     if(shift)a.style.translate='';
     a.style.top=(top+dy)+'px'
   }
 }
 const places=new Map();
 for(const [i,regions] of book.places){
   if(typeof i!=='number'||i<=key){places.set(i,regions);continue}
   for(const p of regions){
     p.key=i+1;
     if(p.hit){p.hit.dataset.line=i+2;p.hit.setAttribute('aria-label','Edit line '+(i+2))}
     for(const side of [p.left,p.right])if(side)side.dataset.line=i+2
   }
   places.set(i+1,regions)
 }
 page.regions.splice(page.regions.indexOf(r)+1,0,next);
 places.set(key+1,[next]);book.places=places;book.hit(next);
 book.draftLines=book.doc.lines;
 // Enter may arrive in the same frame as the last few letters. Preserve
 // those letters on the old line when the new line takes the keyboard.
 if(previous){
   previous.runs=previous.runs.filter(run=>!run.leoEnd);
   const before=book.doc.line(key+1).text;
   notebookPaper({blocks:[previous],nbLine:r,leoSpacing:true,acknowledgements:[]}).then(pages=>{
     if(book!==notebook||book.places.get(key)?.[0]!==r||book.edit?.key===key||
        key>=book.doc.lines||book.doc.line(key+1).text!==before)return;
     const printed=pages[0]?.regions[0];
     // A shorter prefix can keep the reserved space until pagination.
     if(!printed||printed.h>r.h+1){book.refresh();return}
     r.element.replaceWith(printed.element);
     Object.assign(r,printed)
   }).catch(()=>{if(book===notebook&&book.places.get(key)?.[0]===r)book.refresh()})
 }
 return true
}
