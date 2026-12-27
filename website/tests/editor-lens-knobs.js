// Run with tools/preview_test.py at desktop and phone widths. Pause the
// workers before loading Python so all eight channels can be inspected.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const lens=get('proofLens'),stage=get('proofStage');
const total=get('lensSearches'),same=get('lensSameProof');
const open=()=>!stage.hidden&&!stage.inert&&!idle();
const box=node=>node.getBoundingClientRect();
const center=node=>{
 const r=box(node);
 return {clientX:r.left+r.width/2,clientY:r.top+r.height/2}
};
function set(node,n){
 assert(!node.disabled,'Unexpected disabled control '+node.id);
 node.value=String(n);
 for(const type of ['input','change'])node.dispatchEvent(new Event(type,{bubbles:true}))
}
function allocation(n,k){
 assert(open(),'Changing a dial closed the visualizer');
 for(const [input,toolbar,output,value,max] of [
   [total,'parallelSearches','lensSearchValue',n,8],
   [same,'sameProofSearches','lensSameProofValue',k,n]]){
   assert(input.valueAsNumber===value&&get(toolbar).valueAsNumber===value&&
     get(output).value===String(value),'Value mismatch on '+input.id+' (expected '+value+')');
   assert(+input.min===1&&+input.max===max&&+get(toolbar).max===max&&
     input.disabled===(max===1)&&get(toolbar).disabled===input.disabled,'Invalid limits on '+input.id)
 }
}
function pointer(node,type,point){
 node.dispatchEvent(new PointerEvent(type,{...point,bubbles:true,cancelable:true,
   pointerId:1,pointerType:'mouse',isPrimary:true,button:type==='pointermove'?-1:0,
   buttons:type==='pointerup'?0:1}))
}
function turn(input,drag){
 const point=center(input.closest('.lensDialFace'));
 if(!drag)point.clientY-=box(input.closest('.lensDialFace')).height*.4;
 pointer(input,'pointerdown',point);
 if(drag){
   point.clientY-=50;
   pointer(input,'pointermove',point)
 }
 pointer(input,'pointerup',point)
}
function controls(input){
 const knob=input.closest('.lensKnob'),face=input.closest('.lensDialFace');
 assert(knob&&lens.contains(knob)&&face&&knob.contains(face)&&input.type==='range',
   'Missing in-circle dial for '+input.id);
 const less=knob.querySelector('.lensLess'),more=knob.querySelector('.lensMore');
 assert(less&&more,'Missing step buttons on '+input.id);
 const origin=center(lens),radius=box(lens).width/2;
 for(const node of [face,less,more]){
   const {clientX:x,clientY:y}=center(node),r=box(node);
   assert(r.width>0&&r.height>0&&Math.hypot(x-origin.clientX,y-origin.clientY)<radius,
     'Control outside circle on '+input.id);
   assert(node.contains(document.elementFromPoint(x,y)),'Obstructed '+node.className+' on '+input.id)
 }
 return {less,more}
}
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const text=['Theory 1 (Dials).','Formulators 1.1. P(), a.',
 'Axiom 1.2. For any x, P(x).','Theorem 1.3. P(a).'].join('\n');
const files=new DataTransfer(),upload=get('upload');
files.items.add(new File([text],'Dials.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});
await until(()=>idle()&&document.querySelector('#editor .proofBadge[data-state="missing"]'));
set(get('limit'),40);set(get('parallelSearches'),3);set(get('sameProofSearches'),2);
const post=Worker.prototype.postMessage,workers=new Set();
Worker.prototype.postMessage=function(packet,...args){
 if(packet.lookAhead){workers.add(this);return}
 return post.call(this,packet,...args)
};
try{
 get('computeAllProofs').click();get('adaChatToggle').click();
 await until(()=>open()&&workers.size===2);
 // Complete just the opening zoom before hit-testing. An offscreen
 // browser may suspend its animation clock while the workers are gated.
 for(const node of [stage,lens])for(const a of node.getAnimations())a.finish();
 allocation(3,2);
 const all=controls(total),part=controls(same);
 all.more.click();allocation(4,2);
 part.more.click();allocation(4,3);
 part.less.click();allocation(4,2);
 all.less.click();allocation(3,2);
 set(total,1);allocation(1,1);
 part.more.click();allocation(1,1);
 set(get('parallelSearches'),2);allocation(2,1);
 turn(total,true);
 const dragged=total.valueAsNumber;
 assert(dragged>2,'Dragging up did not increase the total');
 allocation(dragged,1);
 set(total,8);turn(same,false);
 const arc=same.valueAsNumber;
 assert(arc===4||arc===5,'Top of the dial did not select the midpoint');
 allocation(8,arc);
 set(same,8);allocation(8,8);
 await until(()=>lens.querySelectorAll('.lensTrack').length===8);
 await wait(350);
 controls(total);controls(same);
 const status=box(lens.querySelector('.lensKicker'));
 assert(status.left>box(all.more).right&&status.right<box(part.less).left,
   'Search count overlaps the dial buttons');
 const counts=box(get('lensTotals'));
 assert(counts.height>0&&counts.top>=box(lens.querySelector('[data-lane="8"].lensTrack')).bottom&&
   counts.bottom<=box(lens.querySelector('.lensTarget')).top,
   'Proof totals obscured by search streams or proof controls');
 for(let i=1;i<=8;i++){
   for(const id of ['lensEngine'+i,'lensSkip'+i]){
     const node=get(id),{clientX,clientY}=center(node);
     assert(node.contains(document.elementFromPoint(clientX,clientY)),'Dials obscure '+id)
   }
 }
 lens.click();allocation(8,8);
 get('stopCompute').click();await until(idle);
 return {viewport:[innerWidth,innerHeight],dragged,arc,channels:8}
}finally{Worker.prototype.postMessage=post}
