// Run against public/editor/index.html?new=1 with default settings.
// Also exercise a saved manuscript with no writer and an insertion
// before an existing theorem, so the scope must close on the new line.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),source=()=>view.state.doc.toString();
const hit=n=>q('.nbHit[data-line="'+n+'"]');
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const mode=q('#languageMode');
function change(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost input at '+c+' in '+source())
}
async function exercise(name){
 const fresh=name==='fresh',middle=name==='middle',n=fresh?2:middle?3:4;
 if(fresh){
   await until(()=>hit(1));
   assert(source().startsWith('Theory 1 (Untitled theory).'),'Run this test with ?new=1')
 }else{
   change('source');
   const upload=q('#upload'),files=new DataTransfer();
   const src='Theory 1 ('+name+').\nFormulators 1.1. a, P().\nTheorem 1.2. If P(a) then P(a).';
   files.items.add(new File([src],name+'.ada',{type:'text/plain'}));
   upload.files=files.files;await upload.onchange({target:upload});await until(idle);
   change('notebook');await until(()=>hit(3))
 }
 if(middle)q('.nbLeft[data-line="2"] .nbInsert').click();
 else q('#nbWrite').click();
 await until(()=>focused(n));
 const action=()=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
 const paired=()=>['.nbProofStart','.nbProofSquare'].every(s=>{
   const marks=all('.nbPaper '+s);
   return marks.length===1&&marks[0].getBoundingClientRect().width>0
 });
 type('Argument.');
 // Wait past the delayed page layout. An uncommitted heading must not
 // create a proof scope or renumber the next theorem.
 await wait(650);
 assert(field().textContent==='Argument.'&&view.state.doc.line(n).text.trim()==='Argument.',
        'Heading was formatted while typing in '+name+' '+source());
 assert(!action()&&!q('.nbPaper .nbProofStart,.nbPaper .nbProofSquare'),'Premature argument controls in '+name);
 if(middle)assert(source().endsWith('Theorem 1.2. If P(a) then P(a).'),'Premature renumbering');
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await until(()=>focused(n+1)&&paired()&&action()?.textContent==='Confirm');
 type('Suppose that x, R(x). Thus R(x). QED.');
 await until(()=>focused(n+2));
 const written=source();
 await wait(950);
 assert(idle()&&paired()&&action()?.textContent==='Confirm','Unexpected automatic check in '+name);
 action().click();
 await until(()=>idle()&&action()?.dataset.state==='confirmed',30000);
 assert(source()===written&&paired(),'Confirmation changed the manuscript in '+name);
 if(middle)assert(written.endsWith('Theorem 1.3. If P(a) then P(a).'),'Argument swallowed next theorem')
}
for(const name of ['fresh','legacy','middle'])await exercise(name);
return {website:true,legacy:true,middle:true,visibleMarks:true,manualConfirm:true}
