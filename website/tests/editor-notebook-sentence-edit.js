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
 'Theorem 1.2. Law of Excluded Middle iff Truth.'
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
// Clicking a generated sentence exposes its authored wording, including
// the input list. Moving out of it must restore the original presentation.
await point(3,'always',2);
await state(s=>s.includes('Foranyp,q,P(),Q()')&&!s.includes('always'),'Missing original quantifiers');
await point(4,'Suppose',3);
await state(s=>s.includes('always')&&s.includes('Assume')&&s.includes('Thus'),'Wrong active sentence');
assert(read()===source,'Clicking rewrote the manuscript');
// Drag from inside one formula to inside another, then extend across
// sentences on a single physical line. The endpoints are source offsets.
assert(await point(4,'Assume',3,'Assume',4)==='u','Cannot select one letter of the edited wording');
const phrase=await point(4,'P(p)',2,'Q(q)',3);
assert(phrase==='p) and Q(q','Wrong partial selection '+phrase);
const across=await point(4,'Q(q)',2,'ThusP(p)',7);
assert(across==='q). Conclude P(p','Wrong cross-sentence selection '+across);
assert(read()===source,'Selecting text changed the manuscript');
// Start from a fully styled proof and type inside its second P(p).
await point(5,'Following',0);
await state(styled,'Unfocused proof remained expanded');
await point(4,'ThusP(p)',6);
await state(s=>s.includes('Supposethat')&&s.includes('ConcludeP(p)')&&!s.includes('Thus'),'Wrong proof step expanded');
assert(document.execCommand('insertText',false,'z'),'Typing blocked');
const changed=source.replace('Conclude P(p)','Conclude P(zp)');
assert(read()===changed,'Text inserted in the wrong step '+view.state.doc.line(4).text);
await state(s=>s.includes('ConcludeP(zp)'),'Writer interrupted typing');
// Leave the conclusion without leaving its paragraph.
await point(4,'Suppose',3);
await state(s=>s.includes('Assume')&&s.includes('ThusP(zp)'),'Writer did not resume in the preceding step');
await point(5,'Following',2);
await state(styled,'Leo did not resume on the complete proof');
assert(read()===changed,'Changing sentences altered the stored text');
assert(await point(7,'Excluded',1,'Excluded',7)==='xclude','Extra words moved selection inside the Law');
await state(s=>s.includes('LawofExcludedMiddleiffTruth.'),'Missing authored law');
await point(5,'Following',0);
await state(s=>s.includes('TheLawofExcludedMiddleholdsiffTruth.'),'Missing Leo wording');
assert(read()===changed,'Showing the law altered the manuscript');
return {leo:true,selection:true,acrossSentences:true,insertion:true,restore:true}
