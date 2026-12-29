// One sampler for the toolbar and floating monitor. Both use this tab's
// existing counters, without polling the server or waking idle workers.
function labPerformanceControl(){
 const paths={
   pulse:'M2 12h5l3-8 4 16 3-8h5',close:'M6 6l12 12M18 6 6 18',min:'M5 16h14',
   restore:'M5 5h14v14H5zM5 9h14',up:'M12 20V4m-7 7 7-7 7 7',down:'M12 4v16m-7-7 7 7 7-7',
   reset:'M3 4v6h6 M3.5 10a9 9 0 1 1 .6 6',info:'M12 11v6m0-10v.5M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0'
 };
 function glyph(key){
   return '<svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>'
 }
 const trigger=button('Performance monitor',null,toggle);
 trigger.insertAdjacentHTML('afterbegin',glyph('pulse'));
 trigger.type='button';trigger.id='performanceMonitor';
 const meter=el('button');
 meter.id='monitorChip';meter.type='button';meter.onclick=toggle;
 meter.setAttribute('aria-label','Performance monitor');
 meter.innerHTML='<span class="lmReadout">CPU <b>…</b></span>'+
   '<svg class="lmTrace" aria-hidden="true" viewBox="0 0 56 11" preserveAspectRatio="none">'+
     '<path fill="currentColor" opacity=".12"/><path stroke="currentColor" stroke-width="1.35" stroke-linejoin="round" fill="none"/>'+
     '<circle cx="54" r="1.6" fill="currentColor"/></svg>'+
   '<span class="lmRates">'+glyph('up')+'<b></b>'+glyph('down')+'<b></b></span>';
 const [percent,sent,received]=meter.querySelectorAll('b');
 const [fill,line,dot]=meter.querySelector('.lmTrace').children;
 for(const b of [trigger,meter]){
   b.setAttribute('aria-controls','labMonitor');b.setAttribute('aria-expanded','false');
   b.onmousedown=e=>e.preventDefault()
 }
 $('#saveTheory').before(meter);
 let panel,ui,timer,previous,drag,opener,range=60,history=[],resetAt=0,base={};
 function makePanel(){
   panel=el('section');panel.id='labMonitor';panel.hidden=true;
   panel.setAttribute('aria-label','Lab performance in this tab');
   const action=(key,name)=>'<button type="button" data-id="'+key+'" aria-label="'+name+'" title="'+name+'">'+glyph(key)+'</button>';
   const plot=(key,name)=>'<div class="lmPlot"><svg data-id="'+key+'" role="img" aria-label="'+name+'" viewBox="0 0 340 64" preserveAspectRatio="none">'+
     '<defs><linearGradient id="lmShade'+key+'" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".30"/><stop offset="1" stop-color="currentColor" stop-opacity=".02"/></linearGradient></defs>'+
     '<path d="M0 2H340M0 32H340M0 62H340" stroke="#ffffff26" stroke-dasharray="3 4" fill="none"/>'+
     '</svg><span data-id="'+key+'Scale"></span><div class="lmProbe" hidden><b></b></div></div>';
   panel.innerHTML='<div class="lmTop" data-id="drag">'+
     '<span class="lmSignal">'+glyph('pulse')+'</span><strong>Performance</strong>'+
     '<span class="lmLive">Live</span><div data-id="mini"></div>'+
     action('min','Minimise')+action('close','Close performance monitor')+'</div>'+
     '<div class="lmBody"><div class="lmRow lmHeading"><b>CPU estimate</b>'+action('info','About these measurements')+
     '<div class="lmTabs"><button type="button" data-id="short" aria-pressed="true">1 min</button><button type="button" data-id="long" aria-pressed="false">5 min</button></div></div>'+
     '<div data-id="details" hidden></div>'+
     '<div class="lmRow lmMetric"><output data-id="cpu"></output><div><b data-id="workers"></b><br>100% = one core</div></div>'+
     plot('load','Estimated CPU use over time')+
     '<div class="lmRow lmSub"><span data-id="cores"></span><span data-id="main"></span></div>'+
     '<div class="lmRow lmHeading lmServer"><b>Lab server</b><span data-id="session"></span></div>'+
     '<div class="lmVolumes">'+['sent','received'].map((key,i)=>'<div class="lmChannel '+key+'">'+
       '<b>'+glyph(i?'down':'up')+(i?'Received':'Sent')+'</b><output data-id="'+key+'"></output>'+
       '<div data-id="'+key+'Rate"></div></div>').join('')+'</div>'+
     plot('traffic','Sent and received data per second')+
     '<div class="lmRow lmSub"><span data-id="since"></span><span>Now</span></div>'+
     '<div class="lmRow lmFoot"><span data-id="status"></span>'+action('reset','Reset monitor totals and graphs')+'</div></div>';
   document.body.append(panel);
   ui=Object.fromEntries([...panel.querySelectorAll('[data-id]')].map(node=>[node.dataset.id,node]));
   for(const [chart,key] of [[ui.load,'cpu'],[ui.traffic,'sent'],[ui.traffic,'received']]){
     const color='var(--lm-'+key+')';
     chart.insertAdjacentHTML('beforeend','<g style="color:'+color+'"><path fill="url(#lmShade'+chart.dataset.id+')" opacity="'+(key==='cpu'?1:0.55)+'"/>'+
       '<path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>'+
       '<circle cx="337" r="2.7" fill="currentColor"/></g>')
   }
   // Inspect the actual sample under the pointer, including earlier
   // peaks recorded while the floating panel was closed.
   for(const graph of [ui.load,ui.traffic]){
     const probe=graph.parentNode.querySelector('.lmProbe');
     graph.onpointermove=e=>{
       const box=graph.getBoundingClientRect();
       graph.inspect=Math.min(1,Math.max(0,(e.clientX-box.left)/box.width));
       inspect(graph)
     };
     graph.onpointerleave=()=>{delete graph.inspect;probe.hidden=true}
   }
   ui.close.onclick=toggle;
   ui.info.setAttribute('aria-expanded','false');
   ui.info.onclick=()=>{
     ui.details.hidden=!ui.details.hidden;
     ui.info.setAttribute('aria-expanded',String(!ui.details.hidden));fit()
   };
   ui.min.onclick=()=>{
     const compact=panel.classList.toggle('lmCompact');
     ui.min.innerHTML=glyph(compact?'restore':'min');
     ui.min.setAttribute('aria-label',ui.min.title=compact?'Expand':'Minimise');
     if(!compact)draw();
     if(!panel.hidden)fit()
   };
   ui.short.onclick=ui.long.onclick=e=>{
     range=e.currentTarget===ui.long?300:60;
     ui.short.setAttribute('aria-pressed',String(range===60));
     ui.long.setAttribute('aria-pressed',String(range===300));draw()
   };
   ui.reset.onclick=()=>{
     resetAt=performance.now();base=window.adaLabTraffic.snapshot();
     begin()
   };
   ui.drag.onpointerdown=e=>{
     if(e.button!==0||e.target.closest('button'))return;
     const r=panel.getBoundingClientRect();
     drag={x:e.clientX-r.left,y:e.clientY-r.top,id:e.pointerId};
     ui.drag.setPointerCapture(e.pointerId);e.preventDefault()
   };
   ui.drag.onpointermove=e=>{if(drag?.id===e.pointerId)position(e.clientX-drag.x,e.clientY-drag.y)};
   ui.drag.onlostpointercapture=()=>{drag=null};
   panel.onkeydown=e=>{
     if(e.key==='Escape'){e.preventDefault();e.stopPropagation();toggle()}
   };
   window.addEventListener('resize',()=>{if(!panel.hidden)fit()})
 }
 function position(x,y){
   panel.style.left=Math.max(6,Math.min(innerWidth-panel.offsetWidth-6,x))+'px';
   panel.style.top=Math.max(6,Math.min(innerHeight-panel.offsetHeight-6,y))+'px'
 }
 function fit(){
   const r=panel.getBoundingClientRect();
   position(r.left,r.top)
 }
 function toggle(e){
   if(!panel)makePanel();
   if(e?.currentTarget===meter&&panel.classList.contains('lmCompact')){
     ui.min.click();
     if(!panel.hidden)return
   }
   const opening=panel.hidden;
   panel.hidden=!opening;
   for(const b of [trigger,meter])b.setAttribute('aria-expanded',String(opening));
   if(opening){
     opener=e?.currentTarget===meter?meter:$('#viewMenu');
     begin();fit();
     if(!e?.detail)ui.min.focus({preventScroll:true})
   }else if(panel.contains(document.activeElement))opener.focus({preventScroll:true})
 }
 function size(n){
   const units=['B','kB','MB','GB','TB'];
   let i=0;
   while(n>=1000&&i<units.length-1){i++;n/=1000}
   return n.toFixed(i&&n<100?1:0)+' '+units[i]
 }
 function clock(ms){
   const t=Math.floor(ms/1000);
   return Math.floor(t/60)+'m '+String(t%60).padStart(2,'0')+'s'
 }
 function take(){
   return {at:performance.now(),...window.adaLabWork.snapshot(),...window.adaLabTraffic.snapshot()}
 }
 function begin(){
   clearInterval(timer);previous=take();
   history=window.adaLabHistory.series(previous.at,resetAt);
   if(ui)ui.details.textContent='One busy worker counts as one core. '+
     (previous.mainSupported?'Long tasks are editor tasks lasting at least 50 ms. Their time is included in the estimate. ':'This browser reports worker activity only. ')+
     'Worker time can include waits. Exact process CPU is available in the system monitor. '+
     'Totals count Lab API request and response bodies in this tab, excluding page assets and headers. Downloads use compressed sizes when supplied.';
   draw();
   if(!document.hidden)timer=setInterval(sample,1000)
 }
 function sample(){
   const now=take(),ms=now.at-previous.at;
   if(ms<=0)return;
   const main=Math.max(0,Math.min(1,(now.mainMs-previous.mainMs)/ms));
   const cpu=Math.round(100*(Math.max(0,now.busyMs-previous.busyMs)/ms+main));
   history.push({at:now.at,cpu,main:Math.round(main*100),
     sent:Math.max(0,now.sent-previous.sent)*1000/ms,received:Math.max(0,now.received-previous.received)*1000/ms});
   previous=now;
   while(history.length>301||history[0].at<now.at-300000)history.shift();
   draw()
 }
 function drawMeter(cpu,up,down){
   // Keep the button's geometry fixed and leave its DOM alone at idle.
   const details='CPU estimate '+cpu+' · Sent '+up+' · Received '+down;
   const label='Performance monitor · '+details;
   if(meter.title!==label){
     meter.title=label;
     meter.setAttribute('aria-description',details);
     percent.textContent=cpu;sent.textContent=up;received.textContent=down
   }
   const points=history.slice(-19),peak=Math.max(100,...points.map(p=>p.cpu));
   const y=p=>(9-7*Math.min(1,(p?.cpu||0)/peak)).toFixed(1);
   const path=points.length>1?'M'+points.map((p,i)=>(54*i/(points.length-1)).toFixed(1)+' '+y(p)).join('L'):
     'M0 '+y(points[0])+'H54';
   if(line.getAttribute('d')===path)return;
   line.setAttribute('d',path);
   fill.setAttribute('d',path+'V11H0Z');
   dot.setAttribute('cy',y(points.at(-1)))
 }
 function inspect(graph){
   const probe=graph.parentNode.querySelector('.lmProbe');
   probe.hidden=true;
   if(graph.inspect==null||!history.length)return;
   const time=previous.at-(1-graph.inspect*340/337)*range*1000;
   if(time<history[0].at-1000)return;
   const point=history.reduce((a,b)=>Math.abs(a.at-time)<Math.abs(b.at-time)?a:b);
   const seconds=(previous.at-point.at)/1000;
   const x=(1-seconds/range)*337/340;
   probe.style.left=100*x+'%';
   probe.classList.toggle('lmFlip',x>.5);
   const value=graph===ui.load?point.cpu+'%':'↑ '+size(point.sent)+'/s   ↓ '+size(point.received)+'/s';
   probe.firstChild.textContent=Math.round(seconds)+'s ago   '+value;
   probe.hidden=false
 }
 function chart(node,keys,points,limit){
   inspect(node);
   keys.forEach((key,i)=>{
     const g=node.querySelectorAll('g')[i];
     const y=v=>(62-59*Math.min(1,v/limit)).toFixed(1);
     const data=points.map(p=>[Math.max(0,337-(previous.at-p.at)*.337/range).toFixed(1),y(p[key])]);
     if(!data.length){g.style.display='none';return}
     g.style.display='';
     const path='M'+data.map(p=>p.join(' ')).join('L');
     g.children[0].setAttribute('d',path+'L337 62H'+data[0][0]+'Z');
     g.children[1].setAttribute('d',path);
     g.children[2].setAttribute('cy',data.at(-1)[1])
   })
 }
 function draw(){
   const now=previous,last=history.at(-1),amount=key=>Math.max(0,now[key]-(base[key]||0));
   const cpu=last?last.cpu+'%':'…',up=size(last?.sent||0)+'/s',down=size(last?.received||0)+'/s';
   drawMeter(cpu,up,down);
   if(!panel||panel.hidden)return;
   ui.mini.textContent='CPU ~'+cpu+'   ↑ '+up+'   ↓ '+down;
   if(panel.classList.contains('lmCompact'))return;
   ui.cpu.textContent=cpu;
   ui.workers.textContent=now.active+' active worker'+(now.active===1?'':'s');
   ui.cores.textContent=now.cores+' logical core'+(now.cores===1?'':'s');
   ui.main.textContent=now.mainSupported?'Long tasks  ·  '+(last?last.main+'%':'…'):'Workers only';
   ui.session.textContent=now.offline?'Local file':clock(now.at-resetAt)+' total';
   ui.sent.textContent=size(amount('sent'));ui.received.textContent=size(amount('received'));
   ui.sentRate.textContent=up;ui.receivedRate.textContent=down;
   ui.since.textContent=(range/60)+' min ago';
   const n=amount('requests'),bad=amount('failed');
   ui.status.textContent=now.offline?'Offline  ·  No Lab connection':n+' request'+(n===1?'':'s')+
     '  ·  '+now.pending+' pending'+(bad?'  ·  '+bad+' failed':'')+(now.unmeasured?'  ·  Partial sizes':'');
   const points=history.filter(p=>p.at>=now.at-range*1000);
   const capacity=Math.ceil(Math.max(100,...points.map(p=>p.cpu))/100)*100;
   const peak=Math.max(1,...points.map(p=>Math.max(p.sent,p.received)));
   const maxLoad=Math.max(0,...points.map(p=>p.cpu));
   ui.loadScale.textContent='Peak '+maxLoad+'%';
   ui.trafficScale.textContent=peak>1?'Peak '+size(peak)+'/s':'';
   chart(ui.load,['cpu'],points,capacity);chart(ui.traffic,['sent','received'],points,peak)
 }
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden)clearInterval(timer);else begin()
 });
 begin();
 return trigger
}
