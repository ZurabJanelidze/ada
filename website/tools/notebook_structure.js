// Each proof body has a private step sequence and vocabulary. Reparse the
// whole body, including its local headings, using the normal parser. Only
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
// Only the heading distinguishes a proof of a claim from an independent
// argument. Keep that association for the checker across edits.
function nbBodyField(row){
 return row?.proofGroup?'proofGroup':row?.argumentBody?'argumentBody':null
}
function nbReparse(prior,doc,i,last){
 const base=structure(prior),old=base.rows,row=old[i],g=row?.paragraph;
 if(!row)return;
 let rows;
 if(g&&last<=g.end){
   const at=g.start-1,header=old[at],field=nbBodyField(header);
   if(!field||header[field]!==g||header.depth||g.commandProof)return;
   const {top,root,section,closed}=header.cursor;
   let first=g.start;
   while(first<=g.end&&(!doc.line(first+1).text.trim()||isComment(doc.line(first+1).text)&&!clusterMarker(doc.line(first+1).text,true)))first++;
   if(first>g.end)return;
   const start=doc.line(first+1).text.trim();
   if(explicitProof.test(start)&&!paragraphOpener(doc,first,g.leo,g.attached))return;
   const next=paragraphAt(doc,g.start,g.claim,top.ops,g.leo);
   if(!next||next.end!==g.end||next.closed!==g.closed||next.automatic!==g.automatic)return;
   if(g.naming)next.naming=true;
   if(g.argumentHead!=null)next.argumentHead=g.argumentHead;
   rows=old.slice(0,g.start);
   rows[at]={...header,[field]:next};
   const frame={...top};
   let digits=header.cursor.maxDigits;
   for(let j=g.start;j<=next.end;j++)
     digits=addParagraphRow(next,doc.line(j+1),frame,root,section,digits,closed,0,rows);
   // A completed body returns to the same enclosing scope. Its final
   // cursor belongs to the parent, even for a local argument in a theory.
   if(next.closed||next.interrupted){
     rows[next.end].cursor=old[g.end].cursor;
     rows[next.end].afterTheory=old[g.end].afterTheory
   }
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
   const field=nbBodyField(r);
   if(field||r.paragraph){
     const source=field?r[field]:r.paragraph;
     if(!group||source.start!==group.start){
       group={...source,steps:[]};
       if(source.labels)group.labels=new Map()
     }
     if(field)row[field]=group;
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
