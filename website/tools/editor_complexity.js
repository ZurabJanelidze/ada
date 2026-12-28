// Read the current CodeMirror snapshot. A chart never installs a proof or
// contributes a verdict to the editor, even when all statements are measured.
function theoryComplexityControl(){
 const control=button('Complexity…',null,openTheoryComplexity);
 control.id='theoryComplexity';
 control.title='Rank the statements and proofs of this theory by complexity, depth or substantiality';
 control.insertAdjacentHTML('afterbegin',complexityIcon('chart',18));
 return control
}
function complexityIcon(name,size){
 const path={chart:'M3 3v18h18M8 16V6m5 10V9m5 7v-4',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
   arrow:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',x:'M5 5l14 14M19 5 5 19',
   search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6'}[name];
 return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>'
}
function complexityImports(){
 // The editor has already resolved aliases and branch selections. Keep
 // each public command at its original address and omit inherited proofs.
 return importPayload.map(({alias,title,python,names,lines,numbers})=>{
   const rows=importedSource.get(alias+'.'),positions=new Map(numbers.map((n,i)=>[String(n),i]));
   const data={id:alias,alias,title,python,names,lines:[],numbers:[],theorems:[]};
   for(const r of rows){
     if(!r.cmd||r.hidden||r.depth||r.paragraph||['proof','prooflink','prove','compute'].includes(r.cmd))continue;
     const pos=positions.get(String(r.n));
     if(pos===undefined)continue;
     data.lines.push(lines[pos].replace(/^Introduce !claim /i,'Introduce '));
     data.numbers.push(r.n);
     if(['theorem','lemma','corollary','proposition','conclusion','conclude','introduce'].includes(r.cmd))
       data.theorems.push(String(r.n))
   }
   return data
 })
}
function complexityReader(){
 const worker=$('#worker').textContent;
 const start=worker.indexOf('function createADAEngine(emit)'),end=worker.indexOf('  py.runPython(`',start);
 if(start<0||end<0)throw Error('Missing ADA runtime.');
 const blob=new Blob([$('#complexity-score').textContent,'\n',worker.slice(start,end),
   $('#complexity-runtime').textContent],{type:'text/javascript'});
 const url=URL.createObjectURL(blob);
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
const measuredManuscripts=new WeakMap(),measuredImports=new WeakMap();
function openTheoryComplexity(){
 commitInput();
 const doc=editor.state.doc,owner=active,context=importSet,selected=sources;
 const current=()=>owner===active&&editor.state.doc===doc&&context===importSet&&sources===selected;
 const meta=structure(doc).rows,nums=displayNumbering(meta),plan=checkingPlan({meta});
 const layout=localLayout(meta,plan);
 const eligible=new Set(layout.units.filter(unit=>comparisonEdit(layout,unit,true)).map(unit=>unit.claim));
 const replayLines=structureScanOptions(plan).structureReplay;
 const evidence=JSON.stringify(replayLines||{});
 const root={id:'editor:draft',docId:'editor:draft',kind:'root',label:active.title.trim()||'Current theory'};
 const nodes=new Map([[root.id,root]]);
 for(const [i,r] of meta.entries()){
   if(r.hidden||r.paragraph||r.depth||!citationLabels[r.cmd]||['proof','prove','compute'].includes(r.cmd))continue;
   const kind=resultKind(r);
   const label=nums.citation(r,resultLabel(r))+(r.name?' · '+r.name:'');
   nodes.set(i,{id:i,docId:root.id,kind:['definition','notation','axiom','assume'].includes(kind)?'axiom':'theorem',
     stamp:nums.stamp(r),label,text:r.line.text,statementText:(r.clean||'').replace(/^[\w-]+\s*:?\s*/,''),
     declaration:true,address:r.n,improvable:eligible.has(i)})
 }
 const graph={nodes,root:root.id,order:[...nodes.values()],measuring:new Set([root.id])};
 let reader,closed=false;
 function dispose(){closed=true;reader?.terminate();reader=null}
 function read(book){
   return new Promise((resolve,reject)=>{
     const init=!reader;
     reader??=complexityReader();
     reader.onerror=reader.onmessageerror=()=>{reader?.terminate();reader=null;reject(Error('Expression reader stopped.'))};
     reader.onmessage=({data})=>{
       if(Number.isInteger(data.done)){
         if(book.id===root.id)$('#am-chart-total').textContent='Measuring · '+Math.round(data.done*100/book.lines.length)+'%';
       }else if(data.result)resolve(data.result);
       else reject(Error(data.error))
     };
     const request={plan:book};
     if(init)Object.assign(request,{packed,sources:{'ada.py':selected['ada.py'],'ada_editor_engine.py':selected['ada_editor_engine.py'],
       'argument_measure.py':$('#complexity-source').textContent}});
     reader.postMessage(request)
   })
 }
 function locate(i,improve=false){
   if(!current()){blink('The manuscript changed. Reopen Complexity.');return}
   if(improve){compareProofs(false,true,i);return}
   if(languageMode==='notebook')notebookGo(i);
   else{chooseView('source');revealAxiom(editor,i)}
 }
 ADAArgumentChart.open({graph,docId:root.id,pending:true,glyph:complexityIcon,jump:locate,
   editorActions:{dispose,improve:i=>locate(i,true)}});
 async function measure(){
   const imports=complexityImports();
   const draft={id:root.id,lines:plan.lines,numbers:plan.numbers,imports,replayLines,boolean:active.boolean};
   const depths=ADAArgumentComplexity.proofDepths(graph,[root.id,...imports.map(i=>i.id)]);
   const cached=measuredManuscripts.get(doc);
   let inherited=measuredImports.get(importPayload);
   if(inherited?.selected!==selected){
     inherited={selected,scores:new Map()};
     measuredImports.set(importPayload,inherited)
   }
   let books,book=draft;
   while(book&&!closed){
     const local=book===draft;
     let result=local?(cached?.context===context&&cached.selected===selected&&cached.evidence===evidence?cached.result:null)
       :inherited.scores.get(book.id);
     if(!result&&!book.unavailable)try{
       // Only prepare an inherited proof manuscript on a cache miss. Keep
       // the original branch-filtered rows and proof ownership addresses.
       if(!local){
         const {lines,numbers}=checkingPlan({meta:importedSource.get(book.id+'.')});
         Object.assign(book,{lines,numbers})
       }
       const data=await read(book);
       // Keep only declarations, never the thousands of intermediate steps.
       const addresses=local?graph.order.filter(n=>n.declaration).map(n=>n.address):Object.keys(data.citations);
       data.values=Object.fromEntries(addresses.map(n=>[n,data.values[n]]));
       result=ADAArgumentComplexity.scores(book,data);
       if(local)measuredManuscripts.set(doc,{context,selected,evidence,result});
       else inherited.scores.set(book.id,result)
     }catch{}
     if(closed)return;
     if(!current()){ADAArgumentChart.close();blink('The manuscript changed. Reopen Complexity.');return}
     if(local){
       if(result)ADAArgumentComplexity.apply(graph,root.id,result);
       else graph.error='Measurement unavailable';
       graph.measuring.clear()
     }
     const changed=depths.receive(book,result);
     ADAArgumentChart.refresh({graph,pending:false,depthChanged:changed.has(root.id)});
     if(!depths.needed.size)break;
     books??=editorDepthPlans(imports);
     const id=depths.needed.values().next().value;
     book=books.get(id)||{id,unavailable:true}
   }
 }
 measure().catch(()=>{
   if(closed)return;
   graph.error='Measurement unavailable';
   graph.measuring.clear();
   for(const n of graph.order)n.depthPending=false;
   ADAArgumentChart.refresh({graph,pending:false,depthChanged:true})
 }).finally(dispose)
}
