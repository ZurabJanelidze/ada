// Run with tools/preview_test.py against public/editor/index.html?new=1.
// State should finish the theorem, including its proof, in a single request.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash')&&q('.nbHit[data-line="1"]'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),source=()=>view.state.doc.toString();
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const type=text=>{for(const c of text)assert(document.execCommand('insertText',false,c),'Lost input at '+c)};
const options=()=>all('#pop:not([hidden]) button');
const action=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
const errors=[];
window.addEventListener('error',e=>errors.push(e.message));
const confirmed=()=>action(4)?.dataset.state==='confirmed';
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 try{
   HTMLAnchorElement.prototype.click=function(){
     if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
     else click.call(this)
   };
   q('#file').click();options().find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
async function open(file){
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([file],'Linked theorem.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 // The editor offers to recover the longer draft when the earlier
 // five-line file follows a seven-line copy. Select the file under test.
 await until(()=>{
   const pick=all('dialog[open] button').find(b=>b.textContent.trim()==='Open file');
   if(pick){pick.click();return false}
   return idle()&&action(4)&&q('.nbHit[data-line="5"]')&&file.endsWith(source())
 });
 await wait(450)
}
// The proof must come from the specified argument even if search is disabled.
const budget=q('#limit');budget.value='0';
for(const event of ['input','change'])budget.dispatchEvent(new Event(event,{bubbles:true}));
q('#nbWrite').click();await until(()=>focused(2));
type('Argument (Identity).');
field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
await until(()=>focused(3));
type('Suppose that x, P(x). Conclude P(x). QED.');
await until(()=>focused(4));
type('Theorem.');
await until(()=>action(4)?.textContent==='State');
action(4).click();options().find(b=>b.textContent.includes('(Identity)')).click();
options().find(b=>b.textContent.includes('Leo')).click();
await until(()=>idle()&&view.state.doc.lines===5,30000);
await until(()=>idle()&&confirmed(),10000);
const written=source(),claim=view.state.doc.line(4).text;
assert(written.endsWith('\nProof of Theorem 1.2 by Argument 1.1.'),'Wrong proof link '+written);
assert(action(2)?.dataset.state==='confirmed'&&!q('.nbWarning'),'Unverified argument or theorem');
const saved=await download();
assert(saved.endsWith(written),'Saving changed the theorem or its proof');
await open(saved);
assert(confirmed()&&action(2)?.dataset.state==='confirmed'&&source()===written,'Reopening forgot the confirmed proof');

// Both renderings can be proved by exactly the same argument.
q('#nbWrite').click();await until(()=>focused(6));
type('Theorem (Second).');
await until(()=>action(6)?.textContent==='State');
action(6).click();options().find(b=>b.textContent.includes('(Identity)')).click();
options().find(b=>b.textContent.includes('Raw')).click();
await until(()=>idle()&&action(6)?.dataset.state==='confirmed',30000);
assert(confirmed()&&source().endsWith('Proof of Theorem 1.3 by Argument 1.1.'),'Reusing a proof lost its first or second link');
// Reopen with the long form on the second link, keeping the short form
// on the first. Both must confirm from the same argument without search.
const twice=source().replace('Theorem 1.3 by Argument','Theorem 1.3 is given by Argument');
await open('// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+twice);
action(2).click();
await until(()=>idle()&&confirmed()&&action(6)?.dataset.state==='confirmed',30000);
assert(source()===twice,'Checking the argument rewrote the linked statements');

// Editing the argument invalidates its result even with the original title.
await open(saved.replace('Conclude P(x).','Conclude R(x).'));
assert(!confirmed()&&action(2)?.dataset.state!=='confirmed','Edited argument kept a stale confirmation');
action(2).click();
await until(()=>idle()&&action(2)?.dataset.state==='invalid',30000);
assert(action(4)?.dataset.state==='invalid','An invalid argument was not flagged on the linked theorem');

// Without any saved verdict the link itself must count as a written proof.
await open('// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+written);
assert(action(4)?.textContent==='Confirm','A linked theorem was offered a new proof');
action(4).click();
await until(()=>idle()&&confirmed(),30000);
assert(budget.value==='0'&&source()===written,'Confirmation changed the manuscript or search budget');

// A stale certificate cannot justify a different, independently provable theorem.
const replacement='Theorem 1.2. For any a, we have a=a.';
await open(saved.replace(claim,replacement));
assert(!confirmed()&&action(4)?.textContent==='Confirm','Changed theorem retained the old verdict or lost the link');
action(4).click();
await until(()=>idle()&&action(2)?.dataset.state==='confirmed',30000);
await wait(300);
assert(!confirmed()&&source()===written.replace(claim,replacement),'Accepted a mismatched proof or wrote a new one');
assert(!errors.length,'Editor errors '+errors.join(' / '));
return {stated:true,sharedArgument:true,argumentEdit:true,saved:true,reopened:true,checkedWithoutSearch:true,mismatchRejected:true}
