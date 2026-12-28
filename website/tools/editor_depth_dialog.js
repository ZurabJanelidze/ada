// Use exact hundredths for cutoffs. Slider stops represent distinct depths
// so a few very deep dependency chains cannot compress the useful range.
function depthStops(claims){
 return [...new Set(claims.flatMap(c=>c.depth==null?[]:[c.depth]))].sort((a,b)=>a<b?-1:a>b?1:0)
}
function defaultDepthCuts(depths){
 if(!depths.length)return [10n,50n,100n];
 const cuts=[];
 for(let i=1;i<=3;i++){
   const boundary=depths[Math.ceil(i*depths.length/4)]??(depths.at(-1)+1n);
   cuts.push(boundary>(cuts.at(-1)??0n)?boundary:(cuts.at(-1)??0n)+1n)
 }
 return cuts
}
function parseDepthCut(text){
 const match=/^(\d{0,8190})(?:[.,](\d{1,2}))?$/.exec(text.trim());
 if(!match||!match[1]&&!match[2])return;
 return BigInt((match[1]||'0')+(match[2]||'').padEnd(2,'0'))
}
async function openDepthClassification(){
 commitInput();
 showDialog('Classify theorems');
 const panel=el('div','depthPanel'),status=el('p','muted','Measuring local proof depths…');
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
   depthClassControls(panel,reading)
 }catch(error){
   if(current())status.textContent='The proof depths could not be measured. Reopen this view after checking the draft.'
 }finally{request?.release()}
}
function depthClassControls(panel,reading){
 const prior=active.displays.depthClasses,depths=depthStops(reading.claims);
 const defaults=defaultDepthCuts(depths);
 let cuts=prior?.limits.map(BigInt)||defaults.slice();
 const known=reading.claims.filter(r=>r.depth!=null),missing=reading.claims.length-known.length;
 const stops=depths.length?[...depths,depths.at(-1)+1n]:[];
 if(!stops.length)for(let i=1n;i<=200n;i++)stops.push(i);
 const intro=el('p','depthIntro','Each slider sets the minimum depth for its label. Equal depths always share a label.');
 const summary=el('div','depthSummary');
 summary.setAttribute('aria-live','polite');
 const bands=depthNames.map(label=>{
   const item=el('div'),count=el('strong'),interval=el('span','depthInterval');
   item.append(el('span','depthName',label),count,interval);summary.append(item);
   return {count,interval}
 });
 const controls=el('div','depthControls');
 const fields=depthNames.slice(1).map((name,i)=>{
   const row=el('div','depthControl'),label=el('label','',name+' from'),slider=el('input'),field=el('input');
   slider.type='range';slider.min=0;slider.max=stops.length-1;slider.step=1;
   slider.id=label.htmlFor='depthSlider'+i;
   field.type='text';field.id='depthCut'+i;field.inputMode='decimal';field.autocomplete='off';
   field.setAttribute('aria-label','Minimum depth for '+name);
   field.title='Enter the exact minimum depth in hundredths';
   slider.oninput=()=>{
     const stop=stops[+slider.value];
     cuts[i]=stop>BigInt(i)?stop:BigInt(i+1);
     for(let k=i-1;k>=0;k--)if(cuts[k]>=cuts[k+1])cuts[k]=cuts[k+1]-1n;
     for(let k=i+1;k<3;k++)if(cuts[k]<=cuts[k-1])cuts[k]=cuts[k-1]+1n;
     update()
   };
   field.oninput=()=>update(true);
   field.onchange=()=>{if(!apply.disabled)update()};
   row.append(label,slider,field);controls.append(row);
   return {field,slider}
 });
 const error=el('div','depthError');
 error.setAttribute('role','alert');
 const reset=button('Suggest cutoffs',null,()=>{cuts=defaults.slice();update()});
 reset.id='suggestDepthCuts';
 reset.title='Divide the distinct measured depths into four groups';
 const note=el('p','muted depthNote',
   'Proved definitions appear as Definition and keep their proofs. '+
   (missing?missing+(missing===1?' result has':' results have')+' no measured depth and '+(missing===1?'keeps its label.':'keep their labels.')+' ':'')+
   'Labels change in the manuscript and its references. The original commands stay editable.');
 const details=el('details','depthExamples'),head=el('summary','',known.length+' measured '+(known.length===1?'result':'results'));
 const examples=el('div','depthSample');
 details.append(head,examples);
 details.ontoggle=()=>{if(details.open)preview()};
 const clear=button('Original labels',null,()=>saveChoice(null));clear.id='clearDepthClassification';
 clear.title='Return to the labels written in this theory';clear.hidden=!prior;
 const cancel=button('Cancel',null,closeDialog);
 const apply=button('Apply labels',null,()=>saveChoice(cuts),'primary');apply.id='applyDepthClassification';
 const actions=el('div','depthActions');
 actions.append(clear,el('span','grow'),cancel,apply);
 function preview(){
   if(!details.open)return;
   const numbers=displayNumbering(reading.rows);
   const nodes=known.map(({i,depth})=>{
     const r=reading.rows[i],row=el('div'),label=depthNames[depthBand(depth,cuts)];
     row.append(el('strong','',label+' '+numbers.stamp(r)),
       el('span','',r.name||citationBody(r).s),el('span','',depthDecimal(depth)));
     return row
   });
   examples.replaceChildren(...nodes)
 }
 function update(typing=false){
   if(typing){
     const values=fields.map(({field})=>parseDepthCut(field.value));
     const ok=values.every((n,i)=>n!=null&&n>(values[i-1]??0n));
     error.textContent=ok?'':'Enter three increasing positive depths with up to two decimal places.';
     apply.disabled=!ok;
     if(!ok)return;
     cuts=values
   }
   error.textContent='';apply.disabled=false;
   const text=cuts.map(depthDecimal),counts=[0,0,0,0];
   for(const {depth} of known)counts[depthBand(depth,cuts)]++;
   for(const [i,{count,interval}] of bands.entries()){
     count.textContent=counts[i].toLocaleString('en');
     interval.textContent=i===0?'D < '+text[0]:i===3?'D ≥ '+text[2]:text[i-1]+' ≤ D < '+text[i];
     interval.title=interval.textContent
   }
   fields.forEach(({field,slider},i)=>{
     if(!typing)field.value=text[i];
     const at=stops.findIndex(d=>d>=cuts[i]);
     slider.value=at<0?stops.length-1:at;
     slider.setAttribute('aria-valuetext',text[i]);
     slider.style.setProperty('--fill',100*slider.value/slider.max+'%')
   });
   preview()
 }
 function saveChoice(values){
   if(!currentReading(reading)){closeDialog();blink('The manuscript changed. Reopen Classify theorems.');return}
   const assigned=values&&assignedDepthClasses(reading,values);
   if(!saveDisplays({...active.displays,depthClasses:assigned?.settings}))return;
   viewScores={...reading,labels:assigned?.labels??null};
   closeDialog();
   repaintTheoryScores(true)
 }
 const foot=el('div','depthInfo');
 foot.append(details,reset);
 panel.replaceChildren(intro,summary,controls,error,foot,note,actions);
 update()
}
