// Run with tools/preview_test.py on the built editor. Look at the visible
// paper on the next frame, independent of when a draft reaches CodeMirror.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const check=(ok,why)=>{if(!ok)throw Error(why)};
const frame=()=>new Promise(requestAnimationFrame);
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field()&&q('.nbCaret');
function show(value){mode.value=value;mode.dispatchEvent(new Event('change'))}
const lines=['Theory 1 (Typing in a long chapter).','Formulators 1.1. a, P(), Q(), R(), S().',
 'Axiom 1.2. If P(a) then Q(a).','Axiom 1.3. If Q(a) then R(a).','Axiom 1.4. If R(a) then S(a).'];
const example=22,count=45;
for(let i=0;i<count;i++)lines.push(
 i===example?'# Here we illustrate the argument.':'# Another application of the same argument.',
 'Theorem 1.'+(i+5)+'. If P(a) then S(a).',
 'Proof. Assuming that P(a), we get Q(a) by Axiom 1.2.',
 i===example?'We get R(a).':'Then R(a) by Axiom 1.3.',
 'Then S(a) by Axiom 1.4. QED.');
const proof=lines.indexOf('We get R(a).')+1,prose=lines.indexOf('# Here we illustrate the argument.')+1;
const files=new DataTransfer(),upload=q('#upload');
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+lines.join('\n')],
 'Long chapter.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle,30000);
show('notebook');await until(()=>hit(lines.length)&&hit(proof)&&hit(prose),30000);
check(hit(6).closest('.nbPaper')!==hit(proof).closest('.nbPaper'),'Expected a chapter spanning several pages');

const compact=s=>s.replace(/\s/g,'');
const reading=n=>lines[n-1].replace(/^# /,'');
function visible(n,text){
 const line=hit(n);
 if(!line)return false;
 const area=line.getBoundingClientRect();
 return [...line.closest('.nbPaper').querySelectorAll('svg>g')].some(g=>{
   if(!compact(g.textContent).includes(compact(text)))return false;
   const ink=g.getBoundingClientRect();
   return ink.width>0&&ink.bottom>area.top&&ink.top<area.bottom
 })
}
function saved(stage){
 const doc=view.state.doc;
 if(doc.toString()===lines.join('\n'))return;
 const at=lines.findIndex((s,i)=>i>=doc.lines||doc.line(i+1).text!==s);
 throw Error(stage+' changed the manuscript at line '+(at+1)+' ('+doc.lines+' lines), expected '+
   lines[at]+' but found '+(at>=0&&at<doc.lines?doc.line(at+1).text:'a different line count'))
}
async function edit(n,word){
 await until(()=>hit(n)&&visible(n,reading(n).replace(/\sQED\.$/,'')));
 hit(n).scrollIntoView({block:'center'});hit(n).click();
 await until(()=>focused(n));
 const node=field(),at=node.textContent.indexOf(word);
 check(at>=0&&node.textContent===reading(n),'Unexpected reading on line '+n+' '+node.textContent);
 getSelection().collapse(node.firstChild,at);
 await frame();
 return at
}
function type(text){
 for(const c of text)check(document.execCommand('insertText',false,c),'Lost focus while inserting '+text)
}
const samples=[];
async function wordByFrame(n,before,word){
 const at=await edit(n,before),start=reading(n);
 for(let i=0;i<word.length;i++){
   const t=performance.now();
   type(word[i]);
   await frame();
   samples.push(+(performance.now()-t).toFixed(1));
   const text=start.slice(0,at)+word.slice(0,i+1)+start.slice(at);
   check(visible(n,text),'The paper missed a typing frame on line '+n+' before '+JSON.stringify(text));
   const sel=getSelection();
   check(focused(n)&&sel.isCollapsed&&sel.focusOffset===at+i+1&&field().textContent===text,
     'The insertion point or editable reading moved on line '+n)
 }
}
// Do not wait for a final paint before navigating away from a pending edit.
await wordByFrame(proof,'get','also');
type(' ');hit(prose).click();
lines[proof-1]='We also get R(a).';
await until(()=>focused(prose));saved('Moving to another paragraph');
await wordByFrame(prose,'illustrate','again');
type(' ');field().blur();
lines[prose-1]='# Here we again illustrate the argument.';
await until(()=>!field());saved('Blur');

function history(redo){
 const key=new KeyboardEvent('keydown',{key:'z',ctrlKey:true,shiftKey:redo,bubbles:true,cancelable:true});
 field().dispatchEvent(key);
 check(key.defaultPrevented,'The notebook did not handle history')
}
await edit(prose,'illustrate');
const beforeBurst=view.state.doc;
type('briefly explain and ');
check(view.state.doc===beforeBurst,'A word boundary forced a synchronous proof update');
check(field().textContent.includes('briefly explain and illustrate'),'A multi-word burst lost input');
history(false);
check(field().textContent.includes('briefly explain illustrate'),'Undo grouped two words');
history(false);
check(field().textContent.includes('briefly illustrate'),'Second undo lost the first word');
history(false);
await until(()=>focused(prose)&&field().textContent===reading(prose));
saved('Undoing the last word');
history(true);
lines[prose-1]='# Here we again briefly illustrate the argument.';
await until(()=>focused(prose)&&field().textContent===reading(prose));
saved('Redoing the last word');

await edit(proof,'also');
type('can ');show('source');
lines[proof-1]='We can also get R(a).';
await until(()=>!field());saved('Switching to source');
show('notebook');
await until(()=>visible(proof,reading(proof))&&visible(prose,reading(prose)),30000);
saved('Reopening the notebook');

// Enter in the same turn as a burst of words. Keep the final period
// and the space in front of the automatic closing square.
const closing=proof;
await edit(closing,'We can');
const statement='We first suppose we have any x and then conclude x=x.';
const pending=view.state.doc;
type(statement);
check(pending===view.state.doc,'Proof input dispatched a document update in mid-burst');
field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
await until(()=>focused(closing+1));
lines.splice(closing-1,0,statement);
saved('Immediate Enter');
check(field().textContent.startsWith('We can'),'Enter damaged the rest of the proof');
// Enter in the middle of a line must reserve a fresh editing surface.
// Otherwise each letter flushes the manuscript, replacing the very
// layout the next letter needs and starving the paper of updates.
async function typeAfterSplit(n,word){
 const draft=view.state.doc,rest=field().textContent;
 for(let i=0;i<word.length;i++){
   const t=performance.now();
   type(word[i]);
   await frame();
   samples.push(+(performance.now()-t).toFixed(1));
   const text=word.slice(0,i+1)+rest;
   check(focused(n)&&visible(n,text)&&field().textContent===text,'Missing draft after Enter on line '+n+' at '+text);
   check(view.state.doc===draft,'Restarted manuscript processing after Enter at '+text)
 }
}
await typeAfterSplit(closing+1,'Now ');
lines[closing]='Now '+lines[closing];
await until(()=>view.state.doc.line(closing+1).text===lines[closing],3000);
saved('Committing while focused');
await until(()=>visible(closing,statement));
check(field().textContent.startsWith('Now We can'),'An older rendering replaced the active input');
// A blank line and the first few letters of a keyword can temporarily
// classify as prose. They should still have a live proof baseline.
await until(()=>visible(closing+1,reading(closing+1)));
getSelection().collapse(field().firstChild,field().textContent.length);
field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
await until(()=>focused(closing+2));
check(!field().textContent,'Expected a blank proof line');
await typeAfterSplit(closing+2,'Then R(a).');
lines.splice(closing+1,0,'Then R(a).');
field().blur();await until(()=>!field());
saved('Typing on a fresh proof line');
return {proofParagraphs:count*3,burst:true,frameMs:samples,navigate:true,blur:true,undo:true,redo:true,reopened:true,split:true}
