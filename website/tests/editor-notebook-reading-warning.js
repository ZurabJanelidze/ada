// Unfinished text, misspelled commands and complete steps remain ordinary
// edits until the user requests an inspection. Run with tools/preview_test.py.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const stored=n=>view.state.doc.line(n).text;
const warning=n=>q('.nbLeft[data-line="'+n+'"] .nbWarning');
const field=()=>q('.nbType'),active=n=>field()?.dataset.line===String(n);
const upload=q('#upload'),mode=q('#languageMode');
async function open(writer){
 const files=new DataTransfer();
 const meta='// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[]})+'\n';
 const source='Theory 1 (Reading).\nFormulators 1.1. a, P().\nTheorem 1.2. If P(a) then P(a).';
 files.items.add(new File([meta+source],'Reading'+writer+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>q('.nbHit[data-line="3"]'));
 q('#nbWrite').click();await until(()=>active(4))
}
function replace(text){
 getSelection().selectAllChildren(field());
 assert(document.execCommand('insertText',false,text),'Lost text focus')
}
async function quiet(n,text){
 replace(text);await wait(110);
 assert(!warning(n),'Unexpected warning for '+text+' '+warning(n)?.title)
}
async function enter(n){
 field().dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key:'Enter'}));
 await until(()=>active(n)&&q('.nbHit[data-line="'+n+'"]'))
}
await open('leo');
await quiet(4,'Proof.');
assert(stored(4)==='Proof. QED.'&&getSelection().focusOffset===7,'Missing pair or misplaced cursor');
function firstStep(text){
 const node=field().firstChild;
 getSelection().setBaseAndExtent(node,7,node,field().textContent.replace(/\s*QED\.$/,'').length);
 assert(document.execCommand('insertText',false,text),'Could not edit paired proof')
}
document.execCommand('insertText',false,'Whence P(');
await wait(110);assert(!warning(4),'Premature warning in paired proof');
document.execCommand('insertText',false,'a).');
await wait(550);assert(!warning(4),'Unsolicited proof reading after punctuation');
assert(stored(4)==='Proof. Whence P(a). QED.','An unread draft was rewritten');
firstStep('assume P(a).');
await wait(550);assert(!warning(4),'Unrequested interpretation of a lower-case word');
firstStep('Assume');await wait(110);assert(!warning(4),'Unfinished assumption flagged');
firstStep('Assume P(a).');await wait(110);assert(!warning(4),'Corrected first sentence flagged');
await enter(5);
await quiet(5,'An explanatory sentence.');
await quiet(5,'Whence P(a)');
replace('Whence P(a).');
await enter(6); // Move on before the margin has repainted.
await wait(550);assert(!warning(5),'Unrequested comment diagnosis');
assert(stored(5)==='# Whence P(a).','Lost the typed words');
q('.nbHit[data-line="5"]').click();await until(()=>active(5));
assert(stored(5)==='# Whence P(a).','Selecting the line changed the manuscript');
// A correction can be visible before its deferred source update.
replace('Then P(a).');
assert(field().textContent==='Then P(a).','Correction was lost in the draft');
await until(()=>stored(5).endsWith('Then P(a).')&&!warning(5));
await enter(6);
await quiet(6,'# Whence P(a).');
assert(stored(6)==='# Whence P(a).','Explicit comment changed');
await enter(7);await quiet(7,'Conclude P(a). QED.');
await until(()=>active(8));await quiet(8,'Whence P(a).');
await open('');await quiet(4,'Proof. Whence P(a).');
return {draft:true,quiet:true,correction:true,explicitComments:true,writerScope:true}
