// This is a local viewing preference. It never changes a theory, its
// proof certificates, the editable text node or the print compositor.
function nbLeoInkControl(){
 const key='ada-notebook-leo-ink';
 let enabled=false;
 try{enabled=localStorage.getItem(key)==='true'}catch{}
 const toggle=button('Leo’s reading colours',null,()=>{
   enabled=!enabled;
   toggle.setAttribute('aria-checked',String(enabled));
   try{localStorage.setItem(key,String(enabled))}catch{}
   const edit=notebook?.edit;
   if(edit&&document.activeElement!==edit.node){
     edit.node.focus({preventScroll:true});
     if(edit.savedSelection)nbSelect(edit.node,...edit.savedSelection)
   }
   if(enabled&&Number.isInteger(edit?.key)){
     const rows=structure(editor.state.doc).rows;
     leoPaperGroup(rows,rows[edit.key]?.paragraph)
   }
   notebook?.updateMargins()
 });
 toggle.id='leoNotebookInk';toggle.type='button';toggle.hidden=true;
 toggle.setAttribute('role','switch');
 toggle.setAttribute('aria-label','Leo’s reading colours');
 toggle.title='Pink marks expressions, green marks instructions and orange marks ignored words.';
 toggle.setAttribute('aria-checked',String(enabled));
 toggle.onmousedown=e=>e.preventDefault();
 const legend=el('small');
 for(const label of ['Expression','Instruction','Ignored']){
   const word=el('span','',label);word.dataset.leo=label.toLowerCase();legend.append(word)
 }
 toggle.firstChild.append(legend);
 toggle.append(el('span','switch'));
 return toggle
}

// Work in manuscript coordinates. Fitch hides leading step labels in its
// margin. Here we keep them, including their original character positions.
function nbLeoRoles(scope,row){
 const roles=new Uint8Array(row.line.length);
 for(const step of row.steps){
   if(!step.argumentInput||step.argumentMarker||step.sectionMarker||step.cmd==='qed'||
      step.comment&&!step.announcement)continue;
   const base=step.from-row.line.from;
   roles.fill(1,base,base+step.raw.length);
   const c=step.compound;
   if(c?.detached){
     roles.fill(1,base+c.reasonFrom,base+c.reasonTo);
     for(const [from,to] of leoReasonInk(c))roles.fill(2,base+from,base+to)
   }
   const lead=step.mark&&!step.raw.slice(0,step.mark.from).trim()?step.mark.to:0;
   const skip=lead+step.raw.slice(lead).match(/^\s*/)[0].length;
   const marks=leoProofSourceMarks(scope,step);
   for(const m of leoFitchMarks({text:step.raw.slice(skip),marks:[],ink:{step},leoOffset:p=>p-skip}))
     marks.push({...m,from:m.from+skip,to:m.to+skip});
   for(const {from,to,cls} of marks){
     if(cls==='leoIgnored')roles.fill(3,base+from,base+to);
     // An inference word (e.g. "or") belongs to the assertion. Only
     // mark it green if the clause reader also marks an instruction.
     else if(/\b(?:kw|proofWord|ref|citation|stepNumber|lineName|label|leoInstruction)\b/.test(cls))
       roles.fill(2,base+from,base+to)
   }
 }
 return roles
}

// Keep each SVG text run in its original position, including individual
// x coordinates for typeset mathematics. Only split a run at colour changes.
function nbLeoRun(node,changes){
 const names=['','expression','instruction','ignored'];
 const text=node.textContent;
 node.removeAttribute('data-leo');
 if(changes.length===1){
   if(node.childElementCount)node.textContent=text;
   if(changes[0].role)node.dataset.leo=names[changes[0].role];
   return
 }
 node.replaceChildren(...changes.map(({at,role},i)=>{
   const span=document.createElementNS(node.namespaceURI,'tspan');
   if(role)span.dataset.leo=names[role];
   span.textContent=text.slice(i?at:0,changes[i+1]?.at);
   return span
 }))
}

function nbLeoParagraph(regions,row,scope){
 const roles=nbLeoRoles(scope,row),raw=row.line.text;
 const ink=nbPrintedRows(regions,true).flatMap(r=>r.glyphs);
 nbAlignInk(ink,raw,raw,regions[0].block.nbWords);
 let node,changes;
 for(const g of ink){
   if(!g.node)continue;
   if(node!==g.node){
     if(node)nbLeoRun(node,changes);
     node=g.node;changes=[]
   }
   const role=roles[g.from]||0;
   if(role!==changes.at(-1)?.role)changes.push({at:g.at,role})
 }
 if(node)nbLeoRun(node,changes)
}

function nbPaintLeoReading(book,rows,pages){
 const on=leoArgumentInput()&&$('#leoNotebookInk')?.getAttribute('aria-checked')==='true';
 book.book.classList.toggle('nbLeoInk',on);
 if(!on){book.leoInk=null;return}
 // The current paragraph can be reprinted without laying out the book.
 // Visit only nearby pages, and paint each new printed block once until
 // a new reading becomes available. Never request a check to get colours.
 let cache=book.leoInk;
 if(!cache||cache.report!==lastResult||cache.reading!==languageCache)
   cache=book.leoInk={report:lastResult,reading:languageCache,printed:new WeakSet()};
 const scopes=new Map();
 for(const page of pages)for(const r of page.regions){
   const row=rows[r.key],group=row?.paragraph;
   if(!group?.leo||group.unread||!r.block||cache.printed.has(r.block))continue;
   if(!scopes.has(group))scopes.set(group,stepContext(rows,group));
   nbLeoParagraph(book.places.get(r.key),row,scopes.get(group));
   cache.printed.add(r.block)
 }
}
