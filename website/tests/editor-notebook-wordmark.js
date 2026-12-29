// Run with tools/preview_test.py. The inline image participates in pointer
// hit testing and caret movement for every writer, including no writer.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=[
 'Theory 1 (Logo).',
 '# Use [ADA] here.',
 '# Read [ADA].',
 '# [ADA] follows.',
 '# End [ADA]',
 '# One [ADA][ADA] pair.',
 '# New ',
 '# [ADA]',
 '# Literal {{`[ADA]`}}.',
 '# Mathematics $[ADA]$.',
 '# [ADA]x[ADA]',
 '# [ADA]g%,b+7[ADA]',
 '# Front tail.',
 '# Last.',
 '# Quick.',
 '# Pair []] test.'
];
const input=q('#upload'),mode=q('#languageMode'),box=()=>q('.nbType'),sel=getSelection();
const logos=()=>all('.nbPaper svg g image[aria-label="[ADA]"]');
function change(value){mode.value=value;mode.dispatchEvent(new Event('change',{bubbles:true}))}
const stored=n=>view.state.doc.line(n).text;
function key(key,shiftKey=false){
 const e=new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true});
 box().dispatchEvent(e);assert(e.defaultPrevented,'Native '+key+' would split the image')
}
const caret=at=>sel.collapse(box().firstChild,at);
async function open(n){
 const hit='.nbHit[data-line="'+n+'"]';
 await until(()=>q(hit),20000);
 q(hit).scrollIntoView({block:'center'});q(hit).click();
 await until(()=>box()?.dataset.line===String(n));
 return q(hit)
}
function expect(n,text){assert(stored(n)===text,'Line '+n+' expected '+JSON.stringify(text)+' saw '+JSON.stringify(stored(n)))}
for(const writer of ['', 'leo']){
 if(mode.value!=='source')change('source');
 const files=new DataTransfer();
 const data=writer?'// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[]})+'\n':'';
 files.items.add(new File([data+lines.join('\n')],'Logo'+writer+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 change('notebook');await until(()=>logos().length===11,30000);
 const hit=await open(2);
 async function click(fraction){
   const r=logos()[0].getBoundingClientRect();
   const init={pointerType:'mouse',isPrimary:true,button:0,clientX:r.left+r.width*fraction,
     clientY:r.top+r.height/2,bubbles:true,cancelable:true,detail:1};
   for(const type of ['pointerdown','pointerup','click'])
     hit.dispatchEvent(new PointerEvent(type,{...init,buttons:type==='pointerdown'?1:0}));
   await wait(28);
   return sel.focusOffset
 }
 assert(await click(.2)===4,'Bad left edge '+sel.focusOffset);
 assert(await click(.8)===9,'Bad right edge '+sel.focusOffset);
 key('ArrowLeft');assert(sel.focusOffset===4,'ArrowLeft entered the logo');
 key('ArrowRight',true);assert(sel.toString()==='[ADA]','Shift selection missed part of logo');
 caret(7);await wait(40);
 assert([4,9].includes(sel.focusOffset),'Native selection inside logo');
 caret(4);key('ArrowRight');assert(sel.focusOffset===9,'ArrowRight entered the logo');
 key('Backspace');expect(2,'# Use here.');
 await open(3);caret(10);key('Backspace');expect(3,'# Read.');
 await open(4);caret(0);key('Delete');expect(4,'# follows.');
 await open(5);caret(9);
 const event=new InputEvent('beforeinput',{bubbles:true,cancelable:true,inputType:'deleteContentBackward'});
 box().dispatchEvent(event);
 assert(event.defaultPrevented,'Missing soft keyboard handling');expect(5,'# End');
 await open(6);caret(9);document.execCommand('insertText',false,'x');
 expect(6,'# One [ADA]x[ADA] pair.');
 await wait(300);caret(15);key('Backspace');expect(6,'# One [ADA]x pair.');
 caret(9);key('Backspace');expect(6,'# One x pair.');
 await open(7);caret(4);
 document.execCommand('insertText',false,'[ADA]');
 expect(7,'# New [ADA]');key('Backspace');expect(7,'# New');
 await open(8);caret(5);key('Backspace');expect(8,'#');
 // Adjacency and intervening punctuation never introduce a space.
 for(const n of [11,12]){
   await open(n);
   const inner=lines[n-1].slice(7,-5);
   assert(box().textContent==='[ADA]'+inner+'[ADA]','Inserted spaces around a logo');
   caret(box().textContent.length);key('Backspace');expect(n,'# [ADA]'+inner);
   caret(5);key('Backspace');expect(n,'# '+inner)
 }
 // Complete the logo one keystroke at a time. The next letter belongs
 // after the image, even if it arrives before the next page layout.
 for(const [n,pos] of [[13,6],[14,5],[15,5]]){
   await open(n);await wait(170);caret(pos);
   const before=box().textContent,head=before.slice(0,pos),tail=before.slice(pos);
   for(const c of '[ADA]'){
     document.execCommand('insertText',false,c);
     if(n!==15)await wait(40)
   }
   const after=head+'[ADA]'+tail;
   expect(n,'# '+after);
   assert(sel.focusOffset===pos+5,'Caret after typing on '+n+' was '+sel.focusOffset);
   if(n!==15){
     await wait(240);
     const line=q('.nbHit[data-line="'+n+'"]').getBoundingClientRect();
     const r=logos().map(m=>m.getBoundingClientRect()).find(r=>r.top+r.height/2>=line.top&&r.top+r.height/2<line.bottom);
     assert(r,'No rendered logo for '+n);
     const cursor=q('.nbCaret').getBoundingClientRect();
     assert(Math.abs(cursor.left-r.right)<2&&cursor.top<r.bottom&&cursor.bottom>r.top,
       'Caret on '+n+' at '+[cursor.left,cursor.top]+' instead of '+[r.right,r.top]);
     assert(sel.focusOffset===pos+5,'Caret moved after typesetting '+n)
   }
   document.execCommand('insertText',false,'z');
   expect(n,'# '+head+'[ADA]z'+tail)
 }
 // A keyboard may have inserted the closing bracket automatically.
 // Do not wait for selectionchange or layout to move past it.
 await open(16);caret(6);
 for(const c of 'ADA')document.execCommand('insertText',false,c);
 expect(16,'# Pair [ADA]] test.');
 assert(sel.focusOffset===10,'Caret stayed inside pre-paired brackets at '+sel.focusOffset);
 document.execCommand('insertText',false,'z');expect(16,'# Pair [ADA]z] test.');
 // Brackets in raw code and TeX are ordinary editable characters.
 for(const n of [9,10]){
   await open(n);
   const inside=box().textContent.indexOf('[ADA]')+2;
   caret(inside);await wait(30);
   assert(sel.focusOffset===inside,'Literal text became a logo on line '+n)
 }
}
return {writers:2,hits:true,arrows:true,atomicDelete:true,mobile:true,spacing:true,typing:true}
