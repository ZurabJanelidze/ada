// Run with tools/preview_test.py. Deliver a real confirmation in the gap
// between a Notebook keystroke and the end of its word burst.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(value,message)=>{if(!value)throw Error(message)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=[
 'Theory 1 (Concurrent writing).',
 'Formulators 1.1. a, Q(), NewQ().',
 'Theorem 1.2. If Q(a) then Q(a).',
 'Proof. Suppose Q(a).',
 'We get Q(a).',
 'Then Q(a). QED.'
];
const original=lines.join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+original],
 'Concurrent writing.ada',{type:'text/plain'}));
upload.files=files.files;
await upload.onchange({target:upload});
await until(idle,30000);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const hit=()=>q('.nbHit[data-line="5"]'),field=()=>q('.nbType');
const focused=()=>field()?.dataset.line==='5'&&document.activeElement===field();
const badge=()=>q('.nbVerdict')?.dataset.state;
await until(()=>hit()&&badge()&&view.state.doc.toString()===original);
assert(badge()!=='confirmed','Expected a fresh unconfirmed theorem');

// Intercept the reply, not the request. The real worker must have finished
// verifying the original document before we edit its only proof.
const post=Worker.prototype.postMessage;
let release,stop,obsolete=false;
Worker.prototype.postMessage=function(packet,...args){
 if(!stop&&typeof packet?.id==='number'&&packet.lines?.some(s=>s.startsWith('Proof !checking'))){
   const worker=this,receive=worker.onmessage;
   function hold(event){
     const {data}=event;
     if(data.id!==packet.id||data.kind!=='result')return receive.call(worker,event);
     stop();
     release=()=>receive.call(worker,event)
   }
   stop=()=>{if(worker.onmessage===hold)worker.onmessage=receive};
   worker.onmessage=hold
 }
 return post.call(this,packet,...args)
};
const observe=new MutationObserver(()=>{if(badge()==='confirmed')obsolete=true});
try{
 q('#run').click();
 await until(()=>release,30000);
 assert(!idle(),'The check ended before its reply was delivered');
 hit().click();await until(focused);
 const at=field().textContent.indexOf('Q(a)');
 assert(at>=0,'Missing original deduction');
 getSelection().collapse(field().firstChild,at);
 for(const letter of 'New')assert(document.execCommand('insertText',false,letter),'Lost input during Run');
 lines[4]='We get NewQ(a).';
 assert(focused()&&field().textContent===lines[4],'The busy checker interrupted the word');
 assert(!idle(),'Typing stopped the manual check');
 observe.observe(q('#languageView'),{subtree:true,childList:true,attributes:true,attributeFilter:['data-state']});
 release();
 await until(()=>idle()&&view.state.doc.toString()===lines.join('\n'),30000);
 assert(focused()&&field().textContent===lines[4],'The old reply displaced the active edit');
 field().blur();
 await until(()=>!field()&&[...document.querySelectorAll('.nbPaper>svg')].some(page=>
   page.textContent.replace(/\s/g,'').includes('WegetNewQ(a).')));
 await until(()=>badge()&&!q('.nbPhase'));
 assert(view.state.doc.toString()===lines.join('\n'),'The checker changed the saved source');
 assert(!obsolete&&badge()!=='confirmed','The old confirmation was attached to the edited proof');
 return {concurrentTyping:true,sourcePreserved:true,staleConfirmationRejected:true}
}finally{
 observe.disconnect();
 stop?.();
 Worker.prototype.postMessage=post
}
