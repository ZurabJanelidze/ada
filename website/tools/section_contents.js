 // Use the actual subsection runs, including their displayed numbers and
 // typeset expressions. These entries have no source rows or proof marks.
 const outlineFolios=[];
 const outlineSize=10.6,outlineGap=2;
 function sectionOutline(items){
   // Align titles and wrapped continuation lines independently of the
   // width of the printed address. Unnumbered headings keep their text.
   const numbered=items.every(({block,number})=>number&&!block.runs.manual&&
     block.runs[0]?.text?.startsWith(number+' '));
   const indent=numbered?items.reduce((w,item)=>Math.max(w,width('RBold',outlineSize,item.number)),0)+7:0;
   return items.map(({block:b,number})=>{
     const runs=indent?[{...b.runs[0],text:b.runs[0].text.slice(number.length+1)},...b.runs.slice(1)]:b.runs;
     const rows=linesFor(runs,{size:outlineSize,leading:1.24},C-32-indent);
     return {rows,id:headings.get(b),title:b.bookmark||caption(b),space:height(rows)+outlineGap,
       number:indent?number:'',x:L+indent}
   })
 }
 function outlineReserve(entries,heading,following){
   const full=entries.reduce((sum,e)=>sum+e.space,13);
   // Keep a short list with the section and its opening paragraph. For
   // multi-page lists leave room for at least the first two entries.
   if(heading+full+following<=B-T)return full+following;
   if(heading+full<=B-T)return full;
   return 8+entries[0].space+(entries[1]?.space||0)
 }
 function putOutline(entries){
   if(paper)paper.scope(null);
   y+=3;
   for(const [i,e] of entries.entries()){
     if(!e.rows.length)continue;
     need(e.space+(i===entries.length-2?entries[i+1].space:0));
     let top=y;
     const link=()=>pg.links.push({id:e.id,x:L,y:top,w:C,h:y-top,subsection:e.title});
     if(e.number)textAt(e.number,L,y+e.rows[0].base,outlineSize,'RBold',false,navy);
     put(e.rows,e.x,R-e.x-32,()=>{
       if(y>top)link();
       next();top=y
     },e.id);
     link();
     const last=e.rows.at(-1);
     // Reserve the PDF stream position too, so text selection reads the
     // page number next to its title even though it is resolved later.
     outlineFolios.push({page:pg,slot:pg.ops.length,last,base:y-last.ht+last.base,id:e.id,x:e.x});
     if(!paper)pg.ops.push('');
     y+=outlineGap
   }
   y+=5
 }
 function finishOutlines(){
   for(const {page,slot,last,base,id,x} of outlineFolios){
     pg=page;
     const start=pg.ops.length;
     listingEnd(last,x,base,id,'');
     if(!paper)pg.ops[slot]=pg.ops.splice(start).join('\n')
   }
 }
