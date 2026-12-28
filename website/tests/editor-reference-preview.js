// Run with tests/online_notebook_preview.py against the built editor.
const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const doc=[
 'Theory 1 (References).',
 'Formulators 1.1. P(), Q(), R(), a.',
 'Axiom 1.2. For any x, if P(x) then Q(x).',
 'Theorem 1.3 (first rule). If P(a) then Q(a).',
 '[1.3.1] Assume P(a). Conclude by Axiom 1.2 with a: Q(a). QED.',
 'Theorem 1.4. If R(a), P(a) then Q(a).',
 '[1.4.1] Assume R(a), P(a). Conclude as in [1.4.1]#1. Conclude by Theorem 1.3: Q(a). QED.'
].join('\n');
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File([doc],'References.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
q('#run').click();await until(idle,30000);
await until(()=>qa('#editor .proofBadge[data-state="confirmed"]').length===2,15000);
const popup=()=>q('#referencePreview');
function checkNotebookMath(formula){
 const paragraph=qa('.nbPaper>svg>g').find(g=>g.textContent.includes(formula==='P(a)'?'IfP(a)thenQ(a)':'AssumeR(a)'));
 assert(paragraph,'Missing printed paragraph for '+formula);
 function runs(container){
   const text=[...container.querySelectorAll('text')];
   const start=text.findIndex(t=>t.textContent===formula[0]);
   // A closing parenthesis may share its run with a trailing comma.
   const math=text.slice(start,start+formula.length);
   assert(start>=0&&math.length===formula.length&&math.every((t,i)=>t.textContent.startsWith(formula[i])),
     'Missing typeset '+formula);
   return math
 }
 const original=runs(paragraph),copy=runs(popup().querySelector('.referenceStatement'));
 const origin=original[0].getBoundingClientRect(),anchor=copy[0].getBoundingClientRect();
 original.forEach((glyph,i)=>{
   const expected=getComputedStyle(glyph),actual=getComputedStyle(copy[i]);
   for(const property of ['fontFamily','fontStyle','fontWeight','fontSize']){
     assert(actual[property]===expected[property],formula+' glyph '+i+' differs in '+property)
   }
   const a=glyph.getBoundingClientRect(),b=copy[i].getBoundingClientRect();
   assert(b.height>0&&Math.abs(a.height-b.height)<0.5&&
     Math.abs((a.left-origin.left)-(b.left-anchor.left))<0.5&&
     Math.abs((a.top-origin.top)-(b.top-anchor.top))<0.5,
     formula+' glyph '+i+' differs in size, spacing or baseline')
 })
}
async function preview(x,y,words){
 const target=document.elementFromPoint(x,y);
 assert(target,'Citation is outside the viewport');
 const opts={bubbles:true,cancelable:true,button:0,detail:1,pointerType:'mouse',clientX:x,clientY:y};
 const down=target.dispatchEvent(new PointerEvent('pointerdown',{...opts,buttons:1}));
 if(down)target.dispatchEvent(new MouseEvent('mousedown',{...opts,buttons:1}));
 target.dispatchEvent(new PointerEvent('pointerup',opts));
 if(down)target.dispatchEvent(new MouseEvent('mouseup',opts));
 target.dispatchEvent(new PointerEvent('click',opts));
 await wait(160);
 assert(popup(),'No preview for '+words.join(', ')+' in '+q('#languageMode').value);
 const content=popup().textContent.replace(/\s+/g,'');
 assert(words.every(s=>content.includes(s)),'Wrong reference preview '+content);
 if(q('#languageMode').value==='notebook')checkNotebookMath(words[1]);
 const box=popup().getBoundingClientRect();
 assert(box.width>0&&box.height>0&&box.top>=y&&box.top-y<48,'Preview is not below the click');
 assert(box.left>=0&&box.right<=innerWidth+1&&box.bottom<=innerHeight+1,'Clipped preview');
 assert(view.state.doc.toString()===doc,'Preview changed the manuscript');
 document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
 await until(()=>!popup(),1500);
}
const rule=['Theorem1.3','P(a)','Q(a)'],step=['Assumption1#1','R(a)'];
for(const [citation,expected] of [['1.3:',rule],['#1',step]]){
 const pos=view.coordsAtPos(doc.lastIndexOf(citation)+1);
 await preview(pos.left,(pos.top+pos.bottom)/2,expected)
}
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const proof=()=>q('.nbHit[data-line="7"]');
await until(()=>proof(),30000);
proof().scrollIntoView({block:'center'});await wait(200);
// Locate printed glyphs directly. Numbers can wrap independently of their labels.
for(const [glyph,expected] of [['1.3',rule],['#',step]]){
 const line=proof().getBoundingClientRect();
 const ink=qa('.nbPaper>svg text').find(t=>{
   const box=t.getBoundingClientRect();
   return t.textContent===glyph&&box.top<line.bottom&&box.bottom>line.top&&box.left>=line.left-2
 });
 assert(ink,'Missing printed reference '+glyph);
 const box=ink.getBoundingClientRect();
 await preview((box.left+box.right)/2,(box.top+box.bottom)/2,expected);
 assert(mode.value==='notebook'&&q('.nbType')?.dataset.line==='7'&&q('.nbCaret'),'Preview did not retain an editable caret on the citation')
}
return {source:true,notebook:true,theorem:true,stepPart:true,notebookMath:true,escape:true};
