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
 try{
   const reader=new Worker(url);
   globalThis.adaLabWork?.track(reader,'chart');
   return reader
 }finally{URL.revokeObjectURL(url)}
}
const measuredManuscripts=new WeakMap();
// The chart and revision each own an isolated reader. Imported statements
// are available to resolve proof steps, but their proofs are never measured.
function complexitySession(selected,progress){
 let reader,closed=false,abort;
 function close(){
   closed=true;
   reader?.terminate();reader=null;
   abort?.()
 }
 function read(book){
   return new Promise((resolve,reject)=>{
     if(closed)throw Error('Measurement stopped.');
     const init=!reader;
     reader??=complexityReader();
     abort=()=>reject(Error('Measurement stopped.'));
     reader.onerror=reader.onmessageerror=()=>{
       closed=true;reader?.terminate();reader=null;
       reject(Error('The expression reader stopped.'))
     };
     reader.onmessage=({data})=>{
       if(Number.isInteger(data.done)){progress?.(book,data.done);return}
       abort=null;
       if(data.result)resolve(data.result);
       else reject(Error(data.error||'Could not measure this proof.'))
     };
     const request={plan:book};
     if(init)Object.assign(request,{packed,sources:{'ada.py':selected['ada.py'],'ada_editor_engine.py':selected['ada_editor_engine.py'],
       'argument_measure.py':$('#complexity-source').textContent}});
     reader.postMessage(request)
   })
 }
 async function scores(book,addresses){
   const data=await read(book);
   // Cache only declarations. Intermediate proof lines can be very large.
   const keys=addresses||Object.keys(data.citations);
   data.values=Object.fromEntries(keys.map(n=>[n,data.values[n]]));
   return {...ADAArgumentComplexity.scores(data),stepUses:data.stepUses}
 }
 return {get closed(){return closed},close,read,scores}
}
function openTheoryComplexity(){
 commitInput();
 const doc=editor.state.doc,owner=active,context=importSet,selected=sources;
 const current=()=>owner===active&&editor.state.doc===doc&&context===importSet&&sources===selected;
 const meta=structure(doc).rows,nums=displayNumbering(meta),plan=checkingPlan({meta});
 const layout=localLayout(meta,plan);
 const eligible=new Set(layout.units.filter(unit=>comparisonEdit(layout,unit,true)).map(unit=>unit.claim));
 const items=theoryItems(meta);
 const root={id:'editor:draft',docId:'editor:draft',kind:'root',label:active.title.trim()||'Current theory'};
 const nodes=new Map([[root.id,root]]);
 for(const i of items){
   const r=meta[i];
   const kind=resultKind(r);
   const label=nums.citation(r,resultLabel(r))+(r.name?' · '+r.name:'');
   nodes.set(i,{id:i,docId:root.id,kind:['definition','notation','axiom','assume'].includes(kind)?'axiom':'theorem',
     stamp:nums.stamp(r),label,text:r.line.text,statementText:(r.clean||'').replace(/^[\w-]+\s*:?\s*/,''),
     declaration:true,address:r.n,improvable:eligible.has(i)})
 }
 const graph={nodes,root:root.id,order:[...nodes.values()],measuring:new Set([root.id])};
 let request,closed=false;
 function dispose(){closed=true;request?.release()}
 function locate(i,improve=false){
   if(!current()){blink('The manuscript changed. Reopen Complexity.');return}
   if(improve){compareProofs(false,true,i);return}
   if(languageMode==='notebook')notebookGo(i);
   else{chooseView('source');revealAxiom(editor,i)}
 }
 const prior=active.displays.depthClasses;
 const classification={metric:prior?(prior.metric||'depthUnits'):'proofUnits',
   panel:el('section','ac-classification','Measuring scores for classification…')};
 classification.panel.setAttribute('aria-label','Classify results');
 ADAArgumentChart.open({graph,docId:root.id,pending:true,glyph:complexityIcon,jump:locate,
   editorActions:{classification,dispose,improve:i=>locate(i,true),revise:()=>{
     if(!current()){blink('The manuscript changed. Reopen Complexity.');return}
     openProofRevision()
   }}});
 async function measure(){
   request=scoreRequestFor(doc,meta,plan,items,done=>{
     if(!closed)$('#am-chart-total').textContent='Measuring · '+Math.round(done*100/plan.lines.length)+'%';
   });
   const reading=await request.promise;
   if(closed)return;
   if(!current()){ADAArgumentChart.close();blink('The manuscript changed. Reopen Complexity.');return}
   if((scoresVisible||active.displays.depthClasses)&&viewScores?.result!==reading.result)showMeasuredScores(reading);
   if(active.displays.depthClasses){
     const numbering=displayNumbering(meta);
     for(const i of items){
       const r=meta[i];
       nodes.get(i).label=numbering.citation(r,resultLabel(r))+(r.name?' · '+r.name:'')
     }
   }
   ADAArgumentComplexity.apply(graph,root.id,reading.result);
   depthClassControls(classification.panel,reading,classification);
   graph.measuring.clear();
   ADAArgumentChart.refresh({graph,pending:false})
 }
 measure().catch(()=>{
   if(closed)return;
   graph.error='Measurement unavailable';
   classification.panel.hidden=true;
   graph.measuring.clear();
   ADAArgumentChart.refresh({graph,pending:false})
 }).finally(dispose)
}
