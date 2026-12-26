// Run with tools/preview_test.py against the hosted or standalone editor.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const check=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=['Theory 1 (Local updates).','Formulators 1.1. a, P().','Axiom 1.2. P(a).'];
for(let n=1;n<=100;n++)lines.push('# Observation '+n+'.','Theorem 1.'+(n+2)+'. P(a).','Step: Note. Conclude P(a). QED.');
const early=7,late=294; // Comment in the second pair and proof in the 97th.
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([lines.join('\n')],'Local updates.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode'),field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const show=value=>{mode.value=value;mode.dispatchEvent(new Event('change'))};
function caretVisible(){
 const pane=field().parentElement.getBoundingClientRect(),caret=q('.nbCaret')?.getBoundingClientRect();
 return caret&&caret.height>0&&caret.top>=pane.top&&caret.bottom<=pane.bottom;
}
async function jump(line,expected){
 await until(()=>hit(line),30000);
 hit(line).scrollIntoView({block:'center'});hit(line).click();
 await until(()=>field()?.dataset.line===String(line)&&document.activeElement===field()&&caretVisible());
 check(field().textContent.includes(expected),'Unexpected text on line '+line+': '+field().textContent);
}
async function typeBefore(token,text){
 const node=field(),at=node.textContent.indexOf(token);
 check(at>=0,'Missing '+token);
 getSelection().collapse(node.firstChild,at);
 for(const c of text)check(document.execCommand('insertText',false,c),'Typing failed');
 await wait(300);
 const sel=getSelection();
 check(node===field()&&document.activeElement===node&&node.contains(sel.anchorNode)&&sel.isCollapsed,'Edit lost focus or selection');
 const range=document.createRange();
 range.selectNodeContents(node);range.setEnd(sel.anchorNode,sel.anchorOffset);
 check(range.toString().length===at+text.length,'Edit moved the insertion point');
 check(caretVisible(),'Caret went offscreen while typing');
}
const printed=(line,text)=>hit(line)?.closest('.nbPaper').querySelector('svg').textContent.replace(/\s/g,'').includes(text);
show('notebook');
await jump(early,'Observation 2.');
const nearby=hit(early+1),distant=hit(late),page=distant.closest('.nbPageHost');
check(page!==nearby.closest('.nbPageHost'),'Expected separate pages');
await typeBefore('Observation','Local ');
lines[early-1]='# Local Observation 2.';
check(hit(early+1)===nearby&&hit(late)===distant&&distant.closest('.nbPageHost')===page,'Rebuilt untouched paragraphs or pages while typing');
await until(()=>printed(early,'LocalObservation2.'));
await jump(late,'Note.');
await typeBefore('Note','Last');
lines[late-1]='Step: LastNote. Conclude P(a). QED.';
await until(()=>printed(late,'LastNote'));
await jump(early,'Local Observation 2.');
show('source');
await until(()=>!field());
check(view.state.doc.toString()===lines.join('\n'),'Source differs from the two edits');
show('notebook');
await jump(late,'LastNote.');
await jump(early,'Local Observation 2.');
check(printed(early,'LocalObservation2.')&&printed(late,'LastNote'),'Reopened pages show stale edits');
return {proofs:100,caret:true,local:true,reopened:true};
