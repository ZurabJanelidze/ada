// Opening the paper needs sentence spans, labels, list/depth glyphs and
// the two proof boundaries. Keep that index separate from interpreting
// the clauses. Imported, exported and explicitly checked plans stay exact.
const leoPaperDocs=new WeakSet();
function leoPaper(doc){
 if(leoArgumentInput())leoPaperDocs.add(doc);
 return doc
}
// The paper can be painted before Leo has interpreted a single clause.
// Keep prose between symbolic terms from being swallowed by an infix
// template. This is typography only, with no inferred rules or reasons.
function leoPaperMarks(text,marks,env){
 if(!/\b(?:substitut|replac)\w*\b/i.test(text))return marks;
 const words=leoReadingWords(text),pins=env?.pins||env?.tokens;
 if(pins)leoProtectPins(text,words,pins);
 const result=marks.slice();
 for(const {text:word,from,to,keep} of words){
   if(!keep&&/^(?:substitut(?:e|ing|ion)|replac(?:e|ing|ement)|use|using|by|with|for|of|in|into|to|the|place|first|second|third|fourth|fifth|last|occurrence|obtain|get|give|yield|derive|then|now|we|can|since|from|applying)$/i.test(word))
     result.push({from,to,cls:'proofWord leoInstruction'})
 }
 return result
}
function leoPaperGroup(rows,g){
 if(!g?.unread)return;
 // Explicit actions (Fitch, tree, check) can overtake an idle job.
 const parts=g.commandProof?g.parts.map((_,j)=>proofSentences(rows[g.start+j].line.text,g.start+j+1<rows.length)):
   g.parts.map(row=>row.map(item=>({...item})));
 if(!g.commandProof){
   leoArgumentEntries(parts);
   leoExpandCompounds(parts)
 }
 // Explicit requests must see every clause before returning.
 const reading=leoReadingRows(rows,g,parts);
 while(!reading.next().done){}
}
function* leoReadingRows(rows,g,parts){
 if(!g.unread||rows[g.start]?.paragraph!==g||rows[g.end]?.paragraph!==g)return;
 // Build in isolation. No half-built list of steps is visible to a caret,
 // a pending confirmation or an undo snapshot if parsing is interrupted.
 const first=rows[g.start],frame={...first.cursor.top};
 frame.count--;
 if(!g.attached)frame.step--;
 const fresh={start:g.start,end:g.end,claim:g.claim,closed:g.closed,automatic:g.automatic,
   ops:first.ops,leo:!g.commandProof,manualDepth:g.manualDepth,steps:[],levels:[],seq:0,headings:0,
   attached:g.attached,naming:g.naming,interrupted:g.interrupted,parts};
 const next=rows.slice(0,g.start);
 for(let i=g.start;i<=g.end;i++){
   const r=rows[i],c=r.cursor;
   addParagraphRow(fresh,r.line,frame,r.root,c.section,c.maxDigits,c.closed,r.depth-1,next);
   if(i<g.end)yield
 }
 // The screen and the proof controls keep references to these exact
 // groups and rows. Only install derived properties, never change the doc.
 stepNumberCache.delete(g);
 Object.assign(g,fresh,{unread:false});
 for(let i=g.start;i<=g.end;i++){
   const row=rows[i];
   Object.assign(row,next[i],{paragraph:g,cursor:row.cursor})
 }
}

// A display plan is only a list of claims and their manuscript ranges.
// It cannot be passed to a checker. Its proof bodies use manuscript text
// so an untouched proof stays comparable before and after it is inspected.
const leoPaperLayouts=new WeakMap();
function leoDisplayLayout(rows){
 if(!leoArgumentInput()||!rows.some(r=>r.paragraph))return localLayout(rows,checkingPlan({meta:rows}));
 let layout=leoPaperLayouts.get(rows);
 if(!layout){
   const plan=proofPlan(rows,true,undefined,true);
   layout=localLayout(rows,plan);
   layout.paper=true;
   leoPaperLayouts.set(rows,layout)
 }
 return layout
}
function leoDisplayBase(base,layout){
 if(!layout.paper||base.layout.paper)return base;
 const paper=leoDisplayLayout(base.layout.meta);
 if(paper.units.length!==base.layout.units.length||
    paper.units.some((u,i)=>u.claim!==base.layout.units[i].claim))return base;
 return {...base,layout:paper}
}
// These fingerprints only filter existing workspace receipts during a
// passive save. The verifier never consumes them as confirmations.
function leoReceiptKeys(view,record){
 const {paper,plan,units}=view.layout;
 if(!paper)view.receiptKeys=units.map(u=>view.states[u.index]==='confirmed'?
   proofFingerprint(u.at.map(k=>[String(plan.numbers[k]),plan.lines[k]])):null);
 if(view.receiptKeys?.some(Boolean)&&headerJSON({...record,paperReceipts:view.receiptKeys}).length<=2000000)
   record.paperReceipts=view.receiptKeys
}
// Bind an existing display verdict to the exact manuscript that produced it.
function leoDisplaySource(layout){
 const source=[active.displays.groupedConjunction===true,layout.meta.map(r=>r.line.text)];
 const commands=layout.meta.flatMap((r,i)=>r.proofGroup?.commandProof?[i]:[]);
 if(commands.length)source.push(commands);
 return proofFingerprint(source)
}
// A checked plan contains commands. A newly opened notebook contains only
// manuscript rows. Index both by the same unparsed text, separately for
// the statement and its proof. Never use this index for kernel replay.
function leoPaperKeys(layout){
 const paper=layout.paper?layout:leoDisplayLayout(layout.meta);
 if(!paper.paper||paper.units.length!==layout.units.length||
    paper.units.some((u,i)=>u.claim!==layout.units[i].claim))return;
 const {plan,meta}=paper,grouped=active.displays.groupedConjunction===true;
 return paper.units.map(u=>{
   const r=meta[u.claim],line=plan.lines[u.head];
   const head=theoryHeading(r,line)?'Theory':line;
   const claim=proofFingerprint([grouped,u.kind,r.stamp,r.name,head]);
   const body=proofFingerprint([r.proofGroup?.closed,!!r.proofGroup?.commandProof,u.body.map(k=>plan.lines[k])]);
   return [claim,body]
 })
}
function leoIndexPaper(view,record){
 const paperKeys=leoPaperKeys(view.layout);
 if(!paperKeys)return;
 const paperSeal=proofFingerprint([record.seal,paperKeys]);
 if(headerJSON({...record,paperKeys,paperSeal,replayLines:view.replayLines}).length<=2000000)
   Object.assign(record,{paperKeys,paperSeal})
}
function leoPaperComparison(layout,record){
 const {paperKeys,seal,paperSeal,keys}=record;
 if(!layout.paper||!Array.isArray(paperKeys)||paperKeys.length!==keys.length||
    paperSeal!==proofFingerprint([seal,paperKeys]))return;
 const current=leoPaperKeys(layout);
 if(!current)return;
 const edited=new Set(),same=new Set();
 current.forEach(([claim,body],i)=>{
   const old=paperKeys[i];
   if(!Array.isArray(old)||old[0]!==claim)return;
   if(old[1]===body)same.add(i);
   else if(keys.length===current.length&&theoremWords.has(layout.units[i].kind))edited.add(i)
 });
 return {same,edited}
}
function leoSavedDisplay(layout,record){
 if(!layout.paper)return false;
 if(!record.paperSource&&layout.meta.some(r=>r.proofGroup?.commandProof))return false;
 if(record.paperSource){
   if(record.paperSource===proofFingerprint([record.seal,leoDisplaySource(layout)]))return true;
   // Some text editors append a final newline to older one-key files.
   if(!record.paperKeys&&!layout.meta.at(-1)?.line.text&&!layout.meta.at(-1)?.paragraph)
     return record.paperSource===proofFingerprint([record.seal,leoDisplaySource({meta:layout.meta.slice(0,-1)})]);
   return false
 }
 const saved=active.displays.writerProofs;
 if(!Array.isArray(saved?.confirmed)||saved.source!==depthDisplaySource(layout.meta))return false;
 const confirmed=new Set(saved.confirmed);
 return record.codes.length===layout.units.length&&layout.units.every(u=>
   (record.codes[u.index]==='c')===confirmed.has(layout.meta[u.claim].stamp))
}

// Use the same catalogue and parser in the worker and in the synchronous
// path for explicitly requested inspections. No theory, imports, editor
// state or other proof is copied to the worker.
function leoClauseWorker(){
 const constants={roleMarker,commandPattern,nextLead,siblingLead,leoRecapLead,leoGoalWord};
 const source=Object.entries(constants).map(([name,value])=>'const '+name+'='+value+';').join('\n')+'\n'+
   [leoStarter,leoGoalLead,leoArgumentEntries,leoReasonMask].join('\n')+'\n'+
   /* LEO_CLAUSE_LIBRARY */ + '\n'+
   'onmessage=({data:{parts}})=>{leoArgumentEntries(parts);leoExpandCompounds(parts);postMessage(parts)}';
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
let leoJob;
function leoCancelReading(){
 const job=leoJob;
 if(!job)return;
 leoJob=null;
 clearTimeout(job.timer);
 if(job.idle!=null)window.cancelIdleCallback?.(job.idle);
 job.worker?.terminate();
 if(job.book&&job.book===notebook){
   job.book.clauseReading=false;
   job.book.reading(job.book.paperReading)
 }
}
function leoQueueReading(update,rows){
 leoCancelReading();
 if(applying||!leoArgumentInput()||!update.docChanged)return;
 const doc=update.state.doc,line=proofEdits.get(doc),g=rows[line]?.paragraph;
 if(!g?.unread||g.commandProof)return;
 const job=leoJob={owner:active,book:notebook};
 const current=()=>leoJob===job&&active===job.owner&&editor?.state.doc===doc&&leoArgumentInput()&&
   docMaps.get(doc)?.rows===rows&&g.unread;
 function idle(callback){
   if(window.requestIdleCallback)job.idle=requestIdleCallback(callback,{timeout:450});
   else job.timer=setTimeout(callback,16)
 }
 function finish(parts){
   if(leoJob!==job)return;
   job.worker?.terminate();
   const reading=parts&&leoReadingRows(rows,g,parts);
   function resume(deadline){
     if(leoJob!==job)return;
     if(!current()){leoCancelReading();return}
     // Resolving local names needs the current editor scope. Return to
     // input between short slices even for a book-length argument.
     let paused=false;
     try{
       if(reading){
         const until=performance.now()+4;
         while(!reading.next().done){
           if(performance.now()>=until||deadline&&deadline.timeRemaining()<=1){
             paused=true;idle(resume);return
           }
         }
       }else leoPaperGroup(rows,g);
       notebook?.updateMargins()
     }finally{
       if(!paused)leoCancelReading()
     }
   }
   idle(resume)
 }
 function run(){
   if(!current()){if(leoJob===job)leoCancelReading();return}
   if(job.book&&job.book===notebook){
     job.book.clauseReading=true;
     job.book.reading(job.book.paperReading)
   }
   // A file URL or a restrictive browser can disallow blob workers.
   // In that case still restrict the idle fallback to this proof.
   const fallback=()=>finish();
   try{
     const w=job.worker=leoClauseWorker();
     w.onmessage=e=>finish(e.data);
     w.onerror=e=>{e.preventDefault();fallback()};
     w.onmessageerror=fallback;
     w.postMessage({type:'leo-clauses',parts:g.parts})
   }catch{fallback()}
 }
 job.timer=setTimeout(()=>idle(run),160)
}
