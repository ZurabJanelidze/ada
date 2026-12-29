// Run with tools/preview_test.py against the interactive editor. Use the
// compositor's printed glyphs and actual pointer targets, including overlays.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=[
 'Theory 1 (Edit).',
 '# Preceding paragraph.',
 'Theorem 1.1. For any p, q, P(), Q(), we have ((P(p) and Q(q)) implies P(p)).',
 'Let p, q, P(), Q() be arbitrary. Assume P(p) and Q(q). Conclude P(p). We have shown that if P(p) and Q(q) then P(p). QED.',
 '# Following paragraph.',
 '# Final paragraph.',
 'Theorem 1.2. Law of Excluded Middle iff Truth.',
 'Theorem 1.3. For any p, q, P(), Q(), if Law of Excluded Middle then (P(p) ⇔ Q(q)) ⇔ ((P(p) ∧ Q(q)) ∨ (¬P(p) ∧ ¬Q(q))).',
 'Assume P(p). Conclude P(p). QED.'
].join('\n');
const displays={enabled:true,templateSyntax:'latex',entries:[],writer:'leo',renderAll:true};
const input=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],'Sentence.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});await until(idle);
q('#languageMode').value='notebook';q('#languageMode').dispatchEvent(new Event('change',{bubbles:true}));
await until(()=>q('.nbHit[data-line="6"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);

async function glyphs(line){
 const hit=q('.nbHit[data-line="'+line+'"]');
 hit.scrollIntoView({block:'center',inline:'nearest'});await wait(40);
 const box=hit.getBoundingClientRect(),out=[];
 for(const node of hit.closest('.nbPaper').querySelectorAll('svg > g text')){
   const matrix=node.getScreenCTM();
   for(let i=0;i<node.getNumberOfChars();i++){
     const p=node.getStartPositionOfChar(i).matrixTransform(matrix);
     const y=p.y-5;
     if(y>=box.top&&y<box.bottom&&p.x>=box.left-1&&p.x<box.right)
       out.push({line,x:p.x,y,s:node.textContent[i]})
   }
 }
 return (word,index=0)=>{
   const ink=out.map(p=>p.s).join(''),at=ink.indexOf(word);
   assert(at>=0,'Missing '+word+' on line '+line+' in '+ink);
   return out[at+index]
 }
}
const ink=()=>[...document.querySelectorAll('.nbPaper>svg>g')].map(g=>g.textContent.replace(/\s/g,'')).join('|');
const read=()=>view.state.doc.toString();
async function state(expect,why){
 for(let i=0;i<80;i++){
   if(expect(ink()))return;
   await wait(25)
 }
 throw Error(why+': '+ink())
}
async function point(line,start,index,end,offset){
 const glyph=await glyphs(line);
 const a=glyph(start,index),b=end?glyph(end,offset):a;
 const target=p=>document.elementFromPoint(p.x+.65,p.y);
 const emit=(type,p,buttons)=>target(p).dispatchEvent(new PointerEvent(type,{clientX:p.x+.65,clientY:p.y,
   button:0,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true,buttons}));
 emit('pointerdown',a,1);
 if(end)emit('pointermove',b,1);
 emit('pointerup',b,0);emit('click',b,0);
 await wait(80);
 const node=q('.nbType');
 assert(node?.dataset.line===String(line)&&document.activeElement===node,'Cannot edit '+line);
 if(end)assert(q('.nbSelection')&&getSelection().toString(),'Missing selection');
 return getSelection().toString()
}

const styled=s=>s.includes('Thefollowingalwaysholds:')&&s.includes('Supposethat')&&s.includes('Thus');
assert(styled(ink())&&!ink().includes('bearbitrary'),'Expected Leo with implicit inputs');
const original=ink();
let reverted;
const monitor=new MutationObserver(()=>{
 const text=ink();
 if(/Foranyp,q,P\(\),Q\(\)|bearbitrary|AssumeP\(p\)|ConcludeP\(|LawofExcludedMiddleiffTruth/.test(text))reverted=text
});
monitor.observe(q('.nbPaper').parentElement.parentElement,{subtree:true,childList:true,characterData:true});
await point(3,'always',2);
assert(ink()===original,'Click revealed the input list');
assert(document.execCommand('insertText',false,'z'),'Cannot type into a generated introduction');
await state(s=>s.includes('Thefollowingalzwaysholds:')&&!s.includes('Thefollowingalwaysholds:'),'Generated introduction duplicated');
assert(read().includes('For any p, q, P(), Q(), '),'Editing discarded the hidden inputs');
assert(document.execCommand('delete',false),'Could not undo a letter');
await state(s=>s===original,'Typing and deleting did not restore the original layout');
assert(read()===source,'Typing and deleting failed to restore the authored declaration');
assert(original.includes('AssumingtheLawofExcludedMiddle,thefollowingalwaysholds:'),'Missing conditional universal reading');
await point(8,'always',3);
assert(document.execCommand('insertText',false,'z'),'Cannot edit a conditional universal introduction');
await state(s=>s.includes('AssumingtheLawofExcludedMiddle,thefollowingalwzaysholds:'),'Conditional universal did not stay in place');
assert(read().includes('For any p, q, P(), Q(), if Law of Excluded Middle then '),'Editing changed the hidden premise');
assert(document.execCommand('delete',false),'Could not erase the letter');
await state(s=>s===original,'Conditional universal did not recover');
assert(read()===source,'Conditional universal lost the original inputs');
// With no preceding declaration, even a partially typed proof verb
// must not turn the entire paragraph into prose or duplicate “Proof.”.
await point(9,'Suppose',3);
assert(document.execCommand('insertText',false,'z'),'Cannot type at the proof opening');
await state(s=>q('.nbProofStart')&&s.includes('SupzposethatP(p).ThusP(p).'),'Lost the proof opening');
// The ink updates on the next frame, the source when typing pauses.
await until(()=>read()!==source);
assert(view.state.doc.line(9).text==='Supzpose that P(p). Conclude P(p). QED.','Saved the generated Proof heading');
assert(document.execCommand('delete',false),'Cannot undo opening-word insertion');
await state(s=>s===original,'Opening word did not recover');
assert(read()===source,'Typing and erasing changed the first proof verb');
await point(4,'Suppose',3);
assert(q('.nbType').textContent.startsWith('Proof. Suppose that '),'An omitted declaration left a second caret space');
assert(ink()===original,'Click changed the wording of a step');
assert(read()===source,'Clicking rewrote the manuscript');
// Drag within a generated word, between two formulas, then across
// sentences on the same physical line. Check the visible reading.
assert(await point(4,'Suppose',1,'Suppose',2)==='u','Cannot select one letter of a generated word');
const phrase=await point(4,'P(p)',2,'Q(q)',3);
assert(phrase==='p) and Q(q','Wrong partial selection '+phrase);
const across=await point(4,'Q(q)',2,'ThusP(p)',7);
assert(across==='q). Thus P(p','Wrong cross-sentence selection '+across);
assert(read()===source,'Selecting text changed the manuscript');
assert(ink()===original,'Selection changed the wording');
await point(4,'ThusP(p)',6);
assert(document.execCommand('insertText',false,'z'),'Typing blocked');
const changed=source.replace('Conclude P(p)','Conclude P(zp)');
assert(q('.nbType').textContent.includes('Thus P(zp)'), 'Native input lost the inserted letter');
await until(()=>read()!==source);
assert(read()===changed,'Text inserted in the wrong step '+view.state.doc.line(4).text);
await state(s=>s.includes('ThusP(zp)')&&styled(s),'Writer interrupted typing');
await point(4,'Suppose',3);
assert(q('.nbType').textContent.startsWith('Proof. Suppose that '),'An omitted declaration left a second caret space');
await point(5,'Following',2);
assert(read()===changed,'Changing sentences altered the stored text');
assert(await point(7,'Excluded',1,'Excluded',7)==='xclude','Extra words moved selection inside the Law');
assert(ink().includes('TheLawofExcludedMiddleholdsiffTruth.'),'Missing Leo wording');
await point(5,'Following',0);
assert(read()===changed,'Showing the law altered the manuscript');
await point(4,'Suppose',3);
assert(q('.nbType').textContent.startsWith('Proof. Suppose that '),'An omitted declaration left a second caret space');
assert(document.execCommand('insertText',false,'z'),'Typing in generated phrase blocked');
await state(s=>s.includes('SupzposethatP(p)')&&s.includes('ThusP(zp)'),'Could not type in a generated word');
await until(()=>read()!==changed);
assert(read()===changed.replace('Assume P(p)','Supzpose that P(p)'),'Generated phrase edit changed adjacent source '+read());
monitor.disconnect();
assert(!reverted,'A raw sentence was briefly exposed '+reverted);
return {leo:true,selection:true,acrossSentences:true,insertion:true,generated:true}
