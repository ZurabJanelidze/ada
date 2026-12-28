// Click plain, nested, and legacy citations without relying on a # selector.
const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=['Theory 1 (Steps).','Formulators 1.1. P(), Q(), a.',
 'Theorem 1.2. If P(a) then (if Q(a) then P(a)).',
 '[1.2.1] Assume P(a). [1.2.2] Assume Q(a). [1.2.3] Conclude as in [1.2.1]. Conclude as in [1.2.3]. '+
 'We have shown that if Q(a) then P(a). We have shown that if P(a) then (if Q(a) then P(a)). QED.',
 'Theorem 1.3. If Q(a) then Q(a).','Assume Q(a). Conclude as in Assumption 1.3.1. QED.',
 'Theorem 1.4. If P(a) then P(a).','[1.4.1] Assume P(a). Conclude by Step 1: P(a). QED.'].join('\n');
const input=q('#upload'),data=new DataTransfer();
data.items.add(new File([source],'LocalSteps.ada',{type:'text/plain'}));
input.files=data.files;await input.onchange({target:input});await until(idle);
// Let CodeMirror finish measuring the longer role labels before testing
// pixel coordinates. A citation may move across a wrap when fonts load.
await document.fonts.ready;
await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
const mode=q('#languageMode');
async function check(x,y,label,want){
 const target=document.elementFromPoint(x,y);
 const opts={bubbles:true,cancelable:true,button:0,detail:1,pointerType:'mouse',clientX:x,clientY:y};
 const down=target.dispatchEvent(new PointerEvent('pointerdown',{...opts,buttons:1}));
 if(down)target.dispatchEvent(new MouseEvent('mousedown',{...opts,buttons:1}));
 target.dispatchEvent(new PointerEvent('pointerup',opts));
 if(down)target.dispatchEvent(new MouseEvent('mouseup',opts));
 target.dispatchEvent(new PointerEvent('click',opts));
 await wait(170);
 const popup=q('#referencePreview');
 assert(popup,mode.value+' did not preview '+label+' over '+target.className);
 assert(popup.getAttribute('aria-label')===label,'Incorrect step '+popup.textContent);
 assert(popup.querySelector('.referenceStatement').textContent.replace(/\s/g,'')===want,
   'Incorrect sentence for '+label+': '+popup.textContent);
 if(mode.value==='notebook')assert(popup.querySelector('.referencePaper svg'),'Missing printed step');
 assert(view.state.doc.toString()===source,'Preview edited the manuscript');
 document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 await until(()=>!q('#referencePreview'),1000)
}
const cases=[['[1.2.3]','Conclusion 1','ConcludeasinAssumption1.','4.3'],
 ['Assumption 1.3.1','Assumption 1','AssumeQ(a).','6.1'],['Step 1','Assumption 1','AssumeP(a).','8.1']];
for(const [key,label,want] of cases){
 const start=source.lastIndexOf(key);
 const line=view.domAtPos(start).node;
 const root=(line.nodeType===Node.TEXT_NODE?line.parentNode:line).closest('.cm-line');
 const mark=[...root.querySelectorAll('.manuscriptNumber')].find(e=>e.textContent===label);
 assert(mark,'Missing displayed role for '+key+' in '+root.textContent);
 const ink=mark?.getClientRects()[0];
 const a=ink||view.coordsAtPos(start),b=ink||view.coordsAtPos(start+key.length,-1);
 await check((a.left+b.right)/2,(a.top+a.bottom)/2,label,want)
}
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="8"]'),30000);
q('.nbHit[data-line="6"]').scrollIntoView({block:'center'});await wait(200);
for(const [key,label,want,number] of cases){
 const a=q('.nbLink[data-reference="'+number+'"]');
 assert(a,'Missing printed link '+number);
 const b=a.getBoundingClientRect();
 for(const k of [.15,.88])await check(b.left+k*b.width,b.top+b.height/2,label,want)
}
return {nested:true,unmarked:true,literal:true,word:true,number:true};
