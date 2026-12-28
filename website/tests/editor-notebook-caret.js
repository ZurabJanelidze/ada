// Run with tools/preview_test.py against the interactive editor. Use the
// compositor's printed glyphs and actual pointer targets, including overlays.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=[
 'Theory 1 (Arrows).',
 'Formulators 1.1. a, R(,).',
 'Theorem (reflexive example) 1.2. For any x, if R(a,x) then R(a,x).',
 '[1.2.1] Let x be such that R(a,x). Conclude by [1.2.1]#2: R(a,x). QED.',
 '# Opening sentence. '+'This paragraph contains an ordinary sentence. '.repeat(5)+'Closing sentence.',
 '# The final expression is {{X[a]}}.'
].join('\n');
const displays={enabled:true,templateSyntax:'latex',entries:[],writer:'leo',renderAll:true,
 showPartNumbers:false,implicitPremises:[{theory:'1',enabled:true,exceptTokens:[]}]};
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],'Caret.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
q('#languageMode').value='notebook';q('#languageMode').dispatchEvent(new Event('change',{bubbles:true}));
await until(()=>q('.nbHit[data-line="6"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);

async function glyphs(line){
 const hit=()=>q('.nbHit[data-line="'+line+'"]');
 hit().scrollIntoView({block:'center',inline:'nearest'});await wait(40);
 const box=hit().getBoundingClientRect(),out=[];
 for(const node of hit().closest('.nbPaper').querySelectorAll('svg > g text')){
   const matrix=node.getScreenCTM();
   for(let i=0;i<node.getNumberOfChars();i++){
     const p=node.getStartPositionOfChar(i).matrixTransform(matrix);
     const y=p.y-5;
     if(y>=box.top&&y<box.bottom&&p.x>=box.left-1&&p.x<box.right)
       out.push({line,x:p.x,y,s:node.textContent[i]})
   }
 }
 return (word,index=0)=>{
   const visible=out.filter(p=>!/^\s$/.test(p.s)),ink=visible.map(p=>p.s).join(''),at=ink.indexOf(word);
   assert(at>=0,'Missing '+word+' on line '+line+' in '+ink);
   return visible[at+index]
 }
}
function printed(word){
 return [...document.querySelectorAll('.nbPaper>svg>g')].some(g=>g.textContent.replace(/\s/g,'').includes(word))
}
async function place({line,x,y,s},activeWord,index=0,ready=activeWord){
 const target=document.elementFromPoint(x+.7,y),label='Line '+line+', '+s+' at '+x+', '+y;
 assert(target,'Missing target for '+label);
 const init={clientX:x+.7,clientY:y,button:0,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true};
 target.dispatchEvent(new PointerEvent('pointerdown',{...init,buttons:1}));
 target.dispatchEvent(new PointerEvent('pointerup',init));
 target.dispatchEvent(new PointerEvent('click',init));
 await wait(40);
 // Leo reveals the authored sentence at the cursor. A new line break,
 // label or phrase can move the ink even though the selection is correct.
 if(activeWord){
   await until(()=>printed(ready)&&printed(activeWord));
   ({x,y}=(await glyphs(line))(activeWord,index))
 }
 const editor=q('.nbType'),caret=q('.nbCaret')?.getBoundingClientRect();
 assert(editor?.dataset.line===String(line)&&document.activeElement===editor&&caret,'Cannot edit '+label);
 assert(Math.abs(caret.x-x)<2&&Math.abs(caret.y+caret.height/2-y)<8,
   label+' moved to '+caret.x+', '+caret.y);
 return getSelection().focusOffset
}

// A result's own heading is a link in printed output, but editable here.
const heading=await glyphs(3);
await place(heading('reflexive',4),'reflexiveexample)1.2.',4);
// Leo's replacement phrases have different lengths from their source.
// Check both the first click and repositioning while already editing.
const proof=await glyphs(4);
const intro=await place(proof('Suppose',1),'Letxbesuchthat',2);
assert(intro===q('.nbType').textContent.indexOf('Let x')+2,'Wrong supposition offset');
const editing=await glyphs(4);
await place(editing('such',2));
const result=await place(editing('obtain',4),'#1:R(a,x)',3);
assert(result===q('.nbType').textContent.lastIndexOf('R(a,x)'),'Wrong citation offset');
const wrapped=await glyphs(5),first=wrapped('Opening'),last=wrapped('Closing',2);
assert(last.y>first.y+15,'Expected a wrapped paragraph');
await place(last,'Closing',2,'weobtain');
await place((await glyphs(5))('Opening'));
assert(view.state.doc.toString()===source,'Moving the caret changed the source');

// Punctuation can start at the exact visual position of the hidden }}.
// Inserting on the punctuation side must leave the raw expression intact.
const end=await glyphs(6);
await place(end('X[a].',4));
assert(document.execCommand('insertText',false,'!'),'Could not insert at the formula edge');
assert(view.state.doc.toString()===source.replace('}}.','}}!.'),'Unexpected insertion '+view.state.doc.line(6).text);
return {heading:true,leo:true,wrapped:true,expressionBoundary:true}
