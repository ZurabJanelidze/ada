// An attached proof has a private step sequence and vocabulary. Reparse the
// whole argument, including its local headings, using the normal parser. Only
// reuse its surroundings if the physical and logical boundaries still agree.
function nbLocalStructure(tr){
 if(!nbInput(tr)||tr.isUserEvent('input.notebook.paste'))return;
 const doc=tr.newDoc,prior=tr.startState.doc;
 if(doc.lines!==prior.lines)return;
 const i=changedFrom(tr);
 let last=i;
 tr.changes.iterChangedRanges((a,b,c,d)=>{
   last=Math.max(last,prior.lineAt(b).number-1,doc.lineAt(d).number-1)
 });
 return nbReparse(prior,doc,i,last)
}

// A Step or # selector may need to be resolved against the line that is
// still being typed. Apply the same boundary checks to that temporary text.
function nbDraftStructure(prior,doc,i){
 leoPaper(doc);
 return docMaps.get(doc)||(prior.lines===doc.lines&&nbReparse(prior,doc,i,i))||
   structure(doc,false,structure(prior),i)
}
function nbReparse(prior,doc,i,last){
 const base=structure(prior),old=base.rows,row=old[i],g=row?.paragraph;
 if(!row)return;
 let rows;
 if(g?.attached&&last<=g.end){
   const claim=old[g.claim],{top,root,section,closed}=claim.cursor;
   if(claim.proofGroup!==g||claim.depth||top.up||g.start!==g.claim+1)return;
   let first=g.start;
   while(first<=g.end&&(!doc.line(first+1).text.trim()||isComment(doc.line(first+1).text)&&!clusterMarker(doc.line(first+1).text,true)))first++;
   if(first>g.end)return;
   const start=doc.line(first+1).text.trim();
   if(explicitProof.test(start)&&!(g.leo&&leoProofHeading(start)))return;
   const next=paragraphAt(doc,g.start,g.claim,top.ops);
   if(!next||next.end!==g.end||next.closed!==g.closed||next.automatic!==g.automatic)return;
   if(g.naming)next.naming=true;
   rows=old.slice(0,g.start);
   rows[g.claim]={...claim,proofGroup:next};
   const frame={...top};
   let digits=claim.cursor.maxDigits;
   for(let j=g.start;j<=next.end;j++)
     digits=addParagraphRow(next,doc.line(j+1),frame,root,section,digits,closed,0,rows);
 }else{
   const line=doc.line(i+1);
   if(g||i!==last||row.depth||row.cmd||row.cluster||row.reservation||row.mark||row.tags||
      !isComment(row.line.text)||!isComment(line.text)||reserveStart.test(row.line.text)||
      reserveStart.test(line.text)||clusterMarker(row.line.text)||clusterMarker(line.text))return;
   rows=old.slice(0,i);
   rows.push({...row,line,clean:sourceLine(line.text,row.ops).text})
 }
 nbShiftAfterEdit(rows,old,doc,doc.length-prior.length);
 const result={...base,rows};
 docMaps.set(doc,result);
 return result
}

// Keep old snapshots intact for undo, diagnostics and proof comparisons.
// Source spans are absolute, but the proof tree, labels and scope are local.
function nbShiftAfterEdit(rows,old,doc,delta){
 let group;
 for(let i=rows.length;i<old.length;i++){
   const r=old[i];
   if(!delta){rows.push(r);continue}
   const row={...r,line:doc.line(i+1)};
   if(r.argumentMarkers)row.argumentMarkers=r.argumentMarkers.map(marker=>
     ({...marker,from:marker.from+delta,to:marker.to+delta}));
   if(r.proofGroup||r.argumentBody||r.paragraph){
     const source=r.proofGroup||r.argumentBody||r.paragraph;
     if(!group||source.start!==group.start){
       group={...source,steps:[]};
       if(source.labels)group.labels=new Map()
     }
     if(r.argumentBody)row.argumentBody=group;
     else if(r.proofGroup)row.proofGroup=group;
     else{
       row.paragraph=group;
       row.steps=[];
       for(const step of r.steps){
         const line={...step.line,from:step.line.from+delta,to:step.line.to+delta};
         const moved={...step,line,from:step.from+delta,to:step.to+delta};
         row.steps.push(moved);group.steps.push(moved)
       }
       if(i===group.end&&source.labels)for(const [label,step] of source.labels)
         group.labels.set(label,group.steps[step.index-group.start-1])
     }
   }
   rows.push(row)
 }
}
