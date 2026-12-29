// Keep all thresholds in exact hundredths (C, D) or ten-thousandths (S).
// Sliders step over distinct scores so that tied results remain together.
const classCriteria={
 proofUnits:['Proof complexity','C',2],
 depthUnits:['Depth','D',2],
 substantialityUnits:['Substantiality','S',4]
};
function defaultDepthCuts(scores){
 if(!scores.length)return [10n,50n,100n];
 const cuts=[];
 for(let i=1;i<=3;i++){
   const boundary=scores[Math.ceil(i*scores.length/4)]??(scores.at(-1)+1n);
   cuts.push(boundary>(cuts.at(-1)??0n)?boundary:(cuts.at(-1)??0n)+1n)
 }
 return cuts
}
function parseDepthCut(text,places){
 const match=/^(\d*)(?:[.,](\d+))?$/.exec(text.trim());
 if(!match||!match[1]&&!match[2]||match[1].length+places>8192||match[2]?.length>places)return;
 return BigInt((match[1]||'0')+(match[2]||'').padEnd(places,'0'))
}
// A band grows towards higher scores first. If it reaches the end, spill
// towards lower scores. Reposition only the boundaries that must move.
function resizeClassBand(cuts,scores,band,size){
 const limits=cuts.slice(),n=scores.length;
 const before=band===0?0:scores.findIndex(s=>s>=cuts[band-1]);
 const start=Math.min(band===3||before<0?n:before,n-size),end=start+size;
 if(size===0&&band>0&&band<3){
   // Two distinct cuts must fit in the same gap to leave a middle band
   // empty. An adjacent pair of integer scores has no such gap.
   let nearest=n;
   for(let i=0;i<n;i++)if(scores[i]>BigInt(band)&&(!i||scores[i]>scores[i-1]+1n)&&
     Math.abs(i-start)<Math.abs(nearest-start))nearest=i;
   limits[band]=(scores[nearest]??scores.at(-1)+2n);
   limits[band-1]=limits[band]-1n
 }else{
   if(band>0&&start!==before)limits[band-1]=scores[start]??scores.at(-1)+1n;
   if(band<3)limits[band]=scores[end]??scores.at(-1)+1n
 }
 // Preserve unaffected neighbours where the decimal precision allows.
 for(let i=band-2;i>=0;i--)if(limits[i]>=limits[i+1])limits[i]=limits[i+1]-1n;
 for(let i=0;i<3;i++)if(limits[i]<=(limits[i-1]??0n))limits[i]=(limits[i-1]??0n)+1n;
 return limits
}
async function openDepthClassification(){
 commitInput();
 showDialog('Classify theorems');
 const panel=el('div','depthPanel'),status=el('p','muted','Measuring local proofs…');
 status.setAttribute('role','status');
 panel.append(status);body.append(panel);
 let request;
 const current=()=>dialog.open&&panel.isConnected;
 try{
   request=requestCurrentScores();
   dialog.addEventListener('close',request.release,{once:true});
   const reading=await request.promise;
   if(!current())return;
   if(!currentReading(reading))throw Error('The manuscript changed.');
   if(scoresVisible&&viewScores?.result!==reading.result)showMeasuredScores(reading);
   depthClassControls(panel,reading)
 }catch(error){
   if(current())status.textContent='The proofs could not be measured. Reopen this view after checking the draft.'
 }finally{request?.release()}
}
function depthClassControls(panel,reading,chart){
 const prior=active.displays.depthClasses,choices=new Map();
 if(prior)choices.set(prior.metric||'depthUnits',prior.limits.map(BigInt));
 let metric,places,symbol,cuts,known,scores,stops;
 const chooser=el('label','depthCriterion','Classify by '),select=el('select');
 select.id=chart?'am-class-metric':'depthMetric';
 for(const [key,[title]] of Object.entries(classCriteria))select.add(new Option(title,key));
 select.onchange=()=>{
   if(chart){chart.metric=select.value;chart.rank(select.value)}
   criterion(select.value)
 };
 chooser.append(select);
 const intro=el('p','depthIntro','Each slider sets a minimum score. Equal scores always share a label.');
 const summary=el('div','depthSummary');
 summary.setAttribute('aria-live','polite');
 const bands=depthNames.map((name,i)=>{
   const item=el('div'),count=el('strong'),interval=el('span','depthInterval');
   const label=el(chart?'label':'span','depthName',name);
   item.append(label,count);summary.append(item);
   if(!chart){item.append(interval);return {count,interval}}
   item.dataset.band=name;
   const slider=el('input');
   slider.type='range';slider.min=0;slider.step=1;
   slider.id=label.htmlFor='am-class-slider-'+i;
   let original;
   slider.onpointerdown=()=>{original=cuts};
   slider.onpointerup=slider.onpointercancel=slider.onchange=()=>{original=null};
   slider.oninput=()=>{cuts=resizeClassBand(original||cuts,scores,i,+slider.value);update()};
   item.append(slider,interval);
   return {count,interval,slider}
 });
 const controls=el('div','depthControls');
 const fields=depthNames.slice(1).map((name,i)=>{
   const field=el('input');
   field.type='text';field.id=chart?'am-class-cut-'+i:'depthCut'+i;
   field.inputMode='decimal';field.autocomplete='off';
   field.oninput=()=>update(true);
   field.onchange=()=>{if(!apply.disabled)update()};
   if(chart){
     const label=el('label','','From ');
     label.append(field);bands[i+1].interval.append(label);
     return {field}
   }
   const row=el('div','depthControl'),label=el('label','',name+' from'),slider=el('input');
   slider.type='range';slider.min=0;slider.step=1;
   slider.id=label.htmlFor='depthSlider'+i;
   slider.oninput=()=>{
     const stop=stops[+slider.value];
     cuts[i]=stop>BigInt(i)?stop:BigInt(i+1);
     for(let k=i-1;k>=0;k--)if(cuts[k]>=cuts[k+1])cuts[k]=cuts[k+1]-1n;
     for(let k=i+1;k<3;k++)if(cuts[k]<=cuts[k-1])cuts[k]=cuts[k-1]+1n;
     update()
   };
   row.append(label,slider,field);controls.append(row);
   return {field,slider}
 });
 const error=el('div','depthError');
 error.setAttribute('role','alert');
 const reset=button('Suggest cutoffs',null,()=>{cuts=defaultDepthCuts(scores);update()});
 reset.id=chart?'am-class-suggest':'suggestDepthCuts';
 reset.title='Divide distinct scores into four groups';
 const note=el('p','muted depthNote');
 const details=el('details','depthExamples'),head=el('summary'),examples=el('div','depthSample');
 details.append(head,examples);
 details.ontoggle=()=>{if(details.open)preview()};
 const clear=button('Original labels',null,()=>saveChoice(null));
 clear.id=chart?'am-class-clear':'clearDepthClassification';
 clear.title='Restore the labels written in this theory';clear.hidden=!prior;
 const apply=button('Confirm labels',null,()=>saveChoice(cuts),'primary');
 apply.id=chart?'am-class-confirm':'applyDepthClassification';
 const actions=el('div','depthActions');
 const close=chart?()=>ADAArgumentChart.close():closeDialog;
 function decimal(value){
   const digits=String(value).padStart(places+1,'0');
   return digits.slice(0,-places)+'.'+digits.slice(-places)
 }
 function criterion(key){
   if(cuts)choices.set(metric,cuts);
   metric=select.value=key;
   const criterion=classCriteria[key];
   symbol=criterion[1];places=criterion[2];
   known=reading.claims.filter(r=>r[key]!=null);
   scores=[...new Set(known.map(r=>r[key]))].sort((a,b)=>a<b?-1:a>b?1:0);
   cuts=choices.get(key)||defaultDepthCuts(scores);
   stops=scores.length?[...scores,scores.at(-1)+1n]:Array.from({length:200},(_,i)=>BigInt(i+1));
   for(const [i,{field,slider}] of fields.entries()){
     field.setAttribute('aria-label','Minimum '+criterion[0].toLowerCase()+' for '+depthNames[i+1]);
     if(slider)slider.max=stops.length-1
   }
   const missing=reading.claims.length-known.length;
   note.textContent=(chart?'Equal scores stay together. ':'Definitions keep their labels. ')+
     (active.displays.writer==='leo'?
       'Leo shows the proofs of observations and every step that uses them.':
       'Notebook, Source, the wiki, PDF and LaTeX omit observation proofs and steps using observations. [ADA] shows every step.')+
     (missing?' '+missing+' unmeasured '+(missing===1?'result keeps its label.':'results keep their labels.'):'');
   head.textContent=known.length+' measured '+(known.length===1?'result':'results');
   update()
 }
 function preview(){
   if(chart){
     chart.bands=new Map(known.map(r=>[r.i,depthNames[depthBand(r[metric],cuts)]]));
     chart.paint();
     return
   }
   if(!details.open)return;
   const numbers=displayNumbering(reading.rows);
   const nodes=known.map(claim=>{
     const r=reading.rows[claim.i],row=el('div'),label=depthNames[depthBand(claim[metric],cuts)];
     row.append(el('strong','',label+' '+numbers.stamp(r)),
       el('span','',r.name||citationBody(r).s),el('span','',decimal(claim[metric])));
     return row
   });
   examples.replaceChildren(...nodes)
 }
 function update(typing=false){
   if(typing){
     const values=fields.map(({field})=>parseDepthCut(field.value,places));
     const ok=values.every((n,i)=>n!=null&&n>(values[i-1]??0n));
     error.textContent=ok?'':'Enter three increasing positive cutoffs with up to '+places+' decimal places.';
     apply.disabled=!ok;
     if(!ok)return;
     cuts=values
   }
   error.textContent='';apply.disabled=false;
   const text=cuts.map(decimal),counts=[0,0,0,0],sizes=[0,0,0,0];
   for(const r of known)counts[depthBand(r[metric],cuts)]++;
   for(const value of scores)sizes[depthBand(value,cuts)]++;
   for(const [i,{count,interval,slider}] of bands.entries()){
     count.textContent=counts[i].toLocaleString('en');
     const range=i===0?symbol+' < '+text[0]:i===3?symbol+' ≥ '+text[2]:text[i-1]+' ≤ '+symbol+' < '+text[i];
     interval.title=range;
     if(chart){
       if(!i)interval.textContent='Below '+text[0];
       slider.max=scores.length;slider.value=sizes[i];slider.disabled=!scores.length;
       slider.title=counts[i]+(counts[i]===1?' result':' results')+' · '+range;
       slider.setAttribute('aria-valuetext',slider.title);
     }else interval.textContent=range
   }
   fields.forEach(({field,slider},i)=>{
     if(!typing)field.value=text[i];
     field.title='Minimum '+classCriteria[metric][0].toLowerCase()+' '+text[i];
     if(!slider)return;
     const at=stops.findIndex(d=>d>=cuts[i]);
     slider.value=at<0?stops.length-1:at;
     slider.setAttribute('aria-valuetext',text[i])
   });
   preview()
 }
 function saveChoice(values){
   if(!currentReading(reading)){close();blink('The manuscript changed. Reopen Classify theorems.');return}
   const assigned=values&&assignedDepthClasses(reading,values,metric);
   const settings={...active.displays,depthClasses:assigned?.settings,
     observationUses:measuredObservations(reading,assigned)};
   // Storage can be full even after valid settings took effect in memory.
   // Keep the draft warning, but still render the confirmed classification.
   if(!saveDisplays(settings)&&!displayData(settings))return;
   viewScores={...reading,labels:assigned?.labels??null};
   close();
   repaintTheoryScores(true)
 }
 if(chart){
   chart.onrank=criterion;
   actions.append(chooser,note,reset,clear,apply);
   panel.replaceChildren(actions,summary,error)
 }else{
   actions.append(clear,el('span','grow'),button('Cancel',null,closeDialog),apply);
   const foot=el('div','depthInfo');
   foot.append(details,reset);
   panel.replaceChildren(chooser,intro,summary,controls,error,foot,note,actions)
 }
 criterion(chart?.metric||prior?.metric||'depthUnits')
}
