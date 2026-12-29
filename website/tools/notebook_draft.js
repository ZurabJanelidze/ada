// The document and undo history are authoritative on every input. Only
// the paper is provisional. Use already printed formula runs wherever
// the text still agrees, and let the idle composition read the new prose.
function nbDraftBlock(edit){
 const r=edit.region,b=r?.block;
 if(!r?.hit||!b||b.kind!=='proof'||edit.field||edit.composing||edit.leo||edit.node.dataset.kind!=='proof'||
    edit.context.explicitComment||b.proofEndSource!=null||b.nbWords?.length)return;
 const value=edit.node.textContent,bounds=nbProofBounds(edit);
 const opener=!!bounds?.from,closing=bounds&&bounds.to<value.length;
 const body=value.slice(bounds?.from||0,bounds?.to).trimEnd();
 // The normal compositor owns explicit typesetting, lists, labels and
 // subproof transitions. They have nonliteral cursor stops.
 if(!/^[\x20-\x7e]*$/.test(body)||/^-|[\[\]{}\\$]|(?:Assumption|Conclusion|Goal)\s+\d/.test(body))return;
 const middle=b.runs.filter(v=>!v.leoStart&&!v.leoEnd&&!v.break);
 if(middle.some(v=>v.leoShift||v.dest!=null||v.link))return;
 const runs=opener?[{leoStart:true}]:[];
 let at=0;
 for(const part of middle){
   const token=part.tex??part.text;
   if(!token||!body.startsWith(token,at))break;
   if(part.tex){
     if(part.block)return;
     runs.push({...part})
   }else runs.push({text:token});
   at+=token.length
 }
 const tail=body.slice(at);
 // Do not flash raw mathematics when editing an existing formula.
 if(middle.slice(runs.length-Number(opener)).some(run=>run.tex))return;
 if(tail){
   const last=runs.at(-1);
   if(last?.text)last.text+=tail;
   else runs.push({text:tail})
 }
 if(!body)runs.push({break:true});
 if(closing)runs.push({text:' QED',leoEnd:true});
 return {kind:'proof',runs,nbFrom:edit.key,nbTo:edit.key,firstIndent:b.firstIndent,indent:b.indent}
}

// Reserve one new baseline immediately at an end-of-paragraph Enter.
// Keep subsequent hit targets attached to their actual manuscript lines.
// A split inside a sentence, across pages, or inside a special block
// goes to the ordinary layout path.
function nbSplitBaseline(book,edit,after){
 const {key,region:r}=edit,page=r?.page;
 if(!leoArgumentInput()||!r?.hit||r.block?.kind!=='proof'||r.block.proofEndSource!=null||
    !/^\s*(?:QED\.)?\s*$/i.test(after)||!page||book.places.get(key)?.length!==1||
    book.doc.lines!==(book.draftLines??book.mapped?.lines)+1||
    r.y+r.h>735||r.displacement||page.regions.some(p=>p.displacement))return false;
 const previous=edit.dirty&&nbDraftBlock(edit);
 const last=r.lines.at(-1),dy=Math.max(14.74,last.h)+3,y=r.y+r.h+3;
 const x=71+(r.block.indent||1.5)*11,w=524.28-x;
 const element=document.createElementNS('http://www.w3.org/2000/svg','g');
 r.element.after(element);
 const square=r.element.querySelector('.nbProofSquare');
 if(square&&after.trim()){
   element.append(square);
   square.setAttribute('y',String(+square.getAttribute('y')+y-last.y));
   delete last.proofEnd;
   r.block={...r.block,runs:r.block.runs.filter(v=>!v.leoEnd)}
 }
 const next={page,key:key+1,x,y,w,h:dy-3,element,size:11,
   block:{kind:'proof',runs:[],firstIndent:true,indent:r.block.indent,nbFrom:key+1,nbTo:key+1},
   lines:[{x:x+16.5,y,w:w-16.5,h:dy-3,baseline:y+11,ink:[]}]};
 for(const p of page.regions){
   if(p.y<=r.y)continue;
   p.y+=dy;
   for(const line of p.lines||[]){line.y+=dy;line.baseline+=dy}
   p.element?.setAttribute('transform','translate(0 '+((p.draftOffset||0)+dy)+')');
   p.draftOffset=(p.draftOffset||0)+dy;
   for(const n of [p.hit,p.left,p.right])if(n)n.style.top=(parseFloat(n.style.top)+dy)+'px'
 }
 for(const a of page.element.querySelectorAll('.nbAdd,.nbLink')){
   const top=parseFloat(a.style.top);
   if(top>r.y)a.style.top=(top+dy)+'px'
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
     if(!printed||Math.abs(printed.h-r.h)>1){book.refresh();return}
     r.element.replaceWith(printed.element);
     Object.assign(r,printed)
   }).catch(()=>{if(book===notebook&&book.places.get(key)?.[0]===r)book.refresh()})
 }
 return true
}
