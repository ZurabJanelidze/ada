// Run with tools/preview_test.py on the built editor. Type individual
// characters so neither the clipboard nor a completion can trigger a command.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),box=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const source=()=>view.state.doc.toString(),stored=n=>view.state.doc.line(n).text;
const current=()=>Number(box()?.dataset.line);
const depthBox=()=>q('.nbRight .argumentDepths,.nbRight .argumentDepth');
const start='.nbPaper .nbProofStart',end='.nbPaper .nbProofSquare';
const paired=()=>all(start).length===1&&all(end).length===1;
const focused=n=>current()===n&&document.activeElement===box()&&q('.nbCaret');
const pos=()=>getSelection().focusOffset;
const place=(a,b=a)=>getSelection().setBaseAndExtent(box().firstChild,a,box().firstChild,b);
function change(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost typing focus at '+c+' in '+source())
}
function press(key){
 const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
 box().dispatchEvent(event);
 return event.defaultPrevented
}
async function open(writer,name){
 if(mode.value!=='source')change('source');
 // Give each case its own draft so a preceding proof does not trigger
 // the longer-draft recovery dialog when opening the shorter fixture.
 const header=['Theory 1 ('+name+').','Formulators 1.1. a, P(), Q().',
   '# An explanation.','Theorem 1.2. If P(a) then P(a).'].join('\n');
 const upload=q('#upload'),files=new DataTransfer(),settings={enabled:true,writer,entries:[]};
 files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+header],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 change('notebook');await until(()=>hit(4)||q('.nbNotice'),30000);
 assert(!q('.nbNotice'),q('.nbNotice')?.textContent)
}
async function append(){
 q('#nbWrite').click();await until(()=>focused(5)&&hit(5));
 assert(!stored(5)&&!box().textContent,'Expected a blank paragraph outside the proof')
}
async function begin(command){
 await append();
 type(command.slice(0,-1));
 assert(box().textContent===command.slice(0,-1)&&!q(start)&&!q(end),'An unfinished command opened a proof');
 type(command.at(-1));
 assert(stored(5)==='Proof. QED.','Expected immediate expansion of '+command+', got '+stored(5));
 await until(()=>paired()&&focused(5));
 assert(!depthBox(),'A newly opened proof displayed a margin depth');
 assert(box().dataset.kind==='proof'&&box().textContent===stored(5)&&pos()===7,
   'Caret did not start between the proof markers '+box().textContent+' at '+pos())
}
async function close(command,n,tail=''){
 type(command.slice(0,-1));
 assert(current()===n-1&&box().textContent.slice(0,pos()).endsWith(command.slice(0,-1)),
   'Partial command closed the proof '+box().textContent);
 type(command.at(-1));
 await until(()=>focused(n)&&hit(n));
 assert(paired()&&!depthBox()&&box().dataset.kind!=='proof','Proof depth leaked onto line '+n);
 assert(box().textContent===tail&&pos()===0,'Unexpected text or caret after exit '+box().textContent+' at '+pos());
 assert(stored(n)===(tail?'# '+tail:''),'Wrong new source paragraph '+stored(n))
}

await open('leo','Single paragraph');
hit(3).click();await until(()=>focused(3));
place(0,box().textContent.length);type('\\proof');
assert(stored(3)==='# \\proof'&&!q(start),'A quoted command in a comment opened a proof');
await begin('\\proof');
const blank=source();
assert(press('Delete')&&source()===blank&&current()===5&&pos()===7,'Delete changed an empty proof');
assert(press('Backspace'),'Backspace escaped the Notebook');
await until(()=>focused(4)&&!hit(5)&&!q(start)&&!q(end));
assert(source()===blank.slice(0,blank.lastIndexOf('\n')),'Backspace kept part of the proof or changed the claim');
assert(getSelection().isCollapsed&&pos()===box().textContent.length,'Backspace did not return to the end of the claim');
box().dispatchEvent(new KeyboardEvent('keydown',{key:'z',ctrlKey:true,bubbles:true,cancelable:true}));
await until(()=>focused(5)&&paired());
assert(source()===blank&&pos()===7,'Undo did not restore the whole empty proof in one action');
for(const key of ['ArrowLeft','ArrowRight']){
 if(!press(key))getSelection().modify('move',key==='ArrowLeft'?'backward':'forward','character');
 await wait(45);
 assert(source()===blank&&(current()!==5||pos()===7),key+' entered a proof marker at '+pos());
 if(current()!==5){hit(5).click();await until(()=>focused(5))}
}
// A pointer directly on either box must still leave a usable insertion
// point between the two marks, even when there are no other glyphs.
for(const selector of [start,end]){
 const mark=q(selector);mark.scrollIntoView({block:'center'});await wait(40);
 const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 const target=document.elementFromPoint(clientX,clientY);
 for(const type of ['pointerdown','pointerup','click'])target.dispatchEvent(new PointerEvent(type,
   {clientX,clientY,button:0,buttons:type==='pointerdown'?1:0,pointerType:'mouse',isPrimary:true,detail:1,bubbles:true,cancelable:true}));
 await until(()=>focused(5));
 const caret=q('.nbCaret').getBoundingClientRect();
 assert(pos()===7&&caret.left>=q(start).getBoundingClientRect().right-1&&caret.left<q(end).getBoundingClientRect().left,
   'Click placed the caret on '+selector+' at '+pos())
}
type('A');
assert(/^Proof\. A\s+QED\.$/.test(stored(5)),'Typing into an empty proof lost the closing marker '+stored(5));
type('ssume P(a). Conclude P(a). ');
await close('\\qed',6);
assert(stored(5)==='Proof. Assume P(a). Conclude P(a). QED.','Wrong completed proof '+stored(5));
type('Assume P(a).');
assert(stored(6)==='# Assume P(a).','The next sentence was saved inside the proof');

// The two spellings can be mixed. At depth two either ending closes only
// the inner argument. At depth one it must move any trailing prose outside.
for(const [opening,inner,outer] of [['Proof.','\\qed','QED.'],['\\proof','QED.','\\qed']]){
 await open('leo',opening==='Proof.'?'Plain opener':'Command opener');await begin(opening);
 type('Assume P(a). ');
 assert(press('Enter'),'Enter did not split the proof');
 await until(()=>focused(6)&&hit(6));
 assert(box().textContent.trim()==='QED.'&&pos()===0,'Enter lost the protected end of the proof');
 const nested='\\subproof Suppose Q(a). Conclude Q(a). ';
 type(nested+inner);
 assert(current()===6&&stored(6).startsWith(nested),'Inner '+inner+' ended the outer proof '+source());
 type(' Conclude P(a). After the proof.');
 await until(()=>q('.nbDepthOpen')&&q('.nbDepthClose')&&paired());
 const at=box().textContent.indexOf(' After the proof.');
 assert(at>0,'Lost the following sentence');
 place(at);type(' ');
 await close(outer,7,'After the proof.');
 const last=stored(6).slice(nested.length);
 assert(stored(5).trimEnd()==='Proof. Assume P(a).'&&stored(6).startsWith(nested)&&
   /^(?:\\qed|\\-) Conclude P\(a\)\. QED\.$/.test(last),
   'Closing the outer proof lost a step or duplicated QED '+source());
 type('Note. ');
 assert(stored(7)==='# Note. After the proof.','Caret did not precede the moved text '+stored(7));
 const saved=source();
 change('source');change('notebook');
 await until(()=>hit(7)&&paired()&&q('.nbDepthOpen')&&q('.nbDepthClose'));
 assert(saved===source()&&!depthBox(),'View change disturbed the proof or following paragraph')
}

await open('leo','Typing the final line');await begin('\\proof');
type('Assume P(a). ');
press('Enter');await until(()=>focused(6)&&hit(6));
type('C');await wait(100);
assert(paired()&&stored(6)==='C QED.'&&!depthBox()&&pos()===1,
  'An unfinished word hid the closing square or moved the caret '+source());
type('onclude P(a). ');await close('QED.',7);

// A verbal conclusion keeps the current depth. It takes both the
// explicit inner exit and the outer exit to leave the proof.
await open('leo','Verbal conclusion');await begin('\\proof');
type('\\subproof Suppose P(a). Conclude P(a). ');
press('Enter');await until(()=>focused(6)&&hit(6));
type('This shows that P(a). ');await wait(140);
assert(focused(6)&&box().dataset.kind==='proof'&&paired()&&!depthBox(),
  'The recap left the proof or displayed a margin depth '+source());
type('\\qed ');
await until(()=>focused(6)&&q('.nbDepthClose'));
assert(box().dataset.kind==='proof'&&paired()&&!depthBox(),'The first exit closed the outer proof');
await close('\\qed',7);
assert(!depthBox()&&stored(6)==='This shows that P(a). \\qed QED.','Wrong ending '+source());
const beforeCheck=source();
q('#checkEdit').click();
await until(()=>idle()&&q('.nbVerdict[data-state="confirmed"]'),20000);
assert(source()===beforeCheck,'Checking the conclusion changed the typed sentence');

// Insert a label in front of an already complete sentence. The opening
// parenthesis temporarily makes the final full stop appear nested.
await open('leo','Protected end while typing');await begin('Proof.');
type('Suppose P(a). Then P(a).');
await until(()=>paired()&&hit(5));
const proofText=()=>all('.nbPaper>svg>g').map(g=>g.textContent.replace(/\s/g,'')).join(' ');
place(7);
for(const input of ['(','Assump']){
 type(input);
 await until(()=>proofText().includes(input==='('? '(Suppose':'(AssumpSuppose'));
 assert(paired()&&!proofText().includes('QED')&&stored(5).endsWith(' QED.'),
   'A pending label exposed QED: '+proofText())
}
type('tion) ');
await until(()=>proofText().includes('(Assumption1)Suppose'));
assert(paired()&&!proofText().includes('QED'),'Completing a label lost the closing square');

await open('','Default writer');await append();
type('\\proof');
assert(box().textContent==='\\proof'&&!q(start)&&!q(end),'A different writer expanded the Leo command');
place(0,box().textContent.length);type('Proof.');
assert(!stored(5).includes('QED.')&&!q(start)&&!q(end),'A different writer inserted a closing box');
return {immediate:true,protected:true,pointer:true,nested:true,exit:true,suffix:true,comment:true,writer:true,plain:true}
