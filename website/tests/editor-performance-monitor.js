// Run with preview_test.py. First use the real, offline page. A clocked
// traffic fixture then exercises the same display path without contacting
// the Lab, submitting a theory, or manufacturing proof engine messages.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const original=view.state.doc;
const work=window.adaLabWork,traffic=window.adaLabTraffic;
assert(traffic.snapshot().offline&&!traffic.snapshot().requests,'Local file tried to contact the Lab');
assert(work.snapshot().busyMs>=0&&work.snapshot().active>=0,'Missing workload counters');
const panel=()=>q('#labMonitor'),item=k=>q('#labMonitor [data-id="'+k+'"]');
const meter=q('#monitorChip'),readout=q('#monitorChip .lmReadout b');
assert(meter?.nextElementSibling===q('#saveTheory')&&meter.getClientRects().length,'Toolbar monitor is missing or misplaced');
const header=q('#editorHeader');
assert(header.scrollWidth<=header.clientWidth+1&&meter.getBoundingClientRect().right<=innerWidth,'Monitor overflows the toolbar');
await until(()=>readout.textContent.endsWith('%'),4000);
assert(!panel()&&meter.getAttribute('aria-expanded')==='false','Toolbar instantiated the floating panel eagerly');
meter.click();
assert(!panel().hidden&&item('cpu').textContent===readout.textContent&&
 meter.getAttribute('aria-expanded')==='true','Toolbar did not open the performance monitor');
item('min').click();meter.click();
assert(!panel().hidden&&!panel().classList.contains('lmCompact'),'Toolbar did not expand the minimised panel');
item('min').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
assert(panel().hidden&&document.activeElement===meter,'Keyboard close did not restore toolbar focus');
function open(){
 q('#viewMenu').click();
 assert(q('#performanceMonitor')?.getClientRects().length,'Missing Performance monitor under View');
 q('#performanceMonitor').click()
}
open();
assert(!panel().hidden&&q('#viewMenuPanel').hidden,'Monitor should float independently');
assert(item('status').textContent.includes('Offline'),'Offline mode not identified');
await until(()=>item('cpu').textContent.endsWith('%'));
assert(item('received').textContent==='0 B','Unexpected downloads');
item('info').click();assert(!item('details').hidden,'Missing measurement explanation');item('info').click();
item('long').click();assert(item('since').textContent==='5 min ago','Range did not change');
item('min').click();assert(panel().classList.contains('lmCompact')&&item('mini').textContent.includes('CPU'),'Missing compact readout');
item('min').click();
item('close').click();assert(panel().hidden,'Close left panel visible');
let bytes=0,clock=0;
window.adaLabTraffic={snapshot:()=>({offline:false,sent:bytes,received:bytes*4,requests:7,pending:1,failed:0,unmeasured:0})};
window.adaLabWork={snapshot:()=>({busyMs:clock,mainMs:0,cores:8,active:2,mainSupported:true})};
try{
 open();item('short').click();
 bytes=2500;clock=1580;
 await until(()=>item('sent').textContent==='2.5 kB',4000);
 assert(item('received').textContent==='10.0 kB'&&item('status').textContent.includes('7 requests'),'Incorrect traffic summary');
 assert(parseFloat(item('cpu').textContent)>100&&item('workers').textContent==='2 active workers','Incorrect concurrent worker estimate');
 const rates=[...meter.querySelectorAll('.lmRates b')];
 assert(readout.textContent===item('cpu').textContent&&rates[0].textContent===item('sentRate').textContent&&
   rates[1].textContent===item('receivedRate').textContent,'Panel and toolbar report different samples');
 assert(meter.querySelector('.lmTrace path').getAttribute('d')?.endsWith('Z'),'Missing CPU sparkline');
 bytes=4500;clock=2070;
 await until(()=>item('sent').textContent==='4.5 kB',4000);
 for(const plot of ['traffic','load']){
   const ds=[...item(plot).querySelectorAll('g path')].map(p=>p.getAttribute('d'));
   assert(ds.length&&ds.every(d=>d.includes('L')&&!/NaN|undefined/.test(d)),'Missing '+plot+' series')
 }
 const rect=item('load').getBoundingClientRect();
 item('load').dispatchEvent(new PointerEvent('pointermove',{clientX:rect.right-3}));
 const probe=item('load').parentNode.querySelector('.lmProbe');
 assert(!probe.hidden&&probe.textContent.includes('%'),'Historical value not available on hover');
 item('reset').click();
 assert(item('sent').textContent==='0 B'&&item('received').textContent==='0 B','Reset did not clear displayed totals');
 item('close').click();
 bytes+=340;clock+=120;
 await until(()=>parseFloat(rates[0].textContent)>0&&parseFloat(readout.textContent)>0,4000);
 assert(panel().hidden&&meter.getAttribute('aria-expanded')==='false','Closing the monitor also stopped its toolbar display');
 assert(view.state.doc===original,'Opening a monitor changed the document')
}finally{if(!panel().hidden)item('close').click();window.adaLabWork=work;window.adaLabTraffic=traffic}
open();await wait(1500);
const r=panel().getBoundingClientRect();
assert(r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&panel().scrollWidth<=panel().clientWidth+1,'Monitor exceeded the viewport');
return {live:true,toolbar:true,offline:true,graph:true,peak:true,reset:true,compact:true,workers:work.snapshot().active,bounds:[r.width,r.height]}
