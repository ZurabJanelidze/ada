// Run with tools/preview_test.py against the hosted or standalone editor.
// The page itself can get focus between two key presses. Resuming input
// should never be interpreted as a request for a new final paragraph.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),60000);
for(const id of ['autoRecheck','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType'),pane=q('#languageView');
const lines=['Theory 1 (Position).','# First line.','# A cat.','# Last line.'];
const upload=q('#upload'),files=new DataTransfer();
const settings='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n';
files.items.add(new File([settings+lines.join('\n')],'Position.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>idle()&&source()===lines.join('\n')&&q('.nbHit[data-line="3"]'));
function press(key){
 const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
 document.activeElement.dispatchEvent(event)
}
function place(offset){
 q('.nbHit[data-line="3"]').click();
 assert(document.activeElement===field()&&field()?.dataset.line==='3','Expected line three');
 getSelection().collapse(field().firstChild,offset)
}
function verify(stage){
 assert(source()===lines.join('\n'),stage+' changed the wrong text: '+source());
 assert(document.activeElement===field()&&field()?.dataset.line==='3',stage+' lost the insertion point')
}
place(3);
await wait(70);
pane.focus({preventScroll:true});
assert(document.activeElement===pane,'The notebook did not receive focus');
press('h');
lines[2]='# A chat.';
await wait(400);
verify('Pane focus');
press('Escape');
press('e');
lines[2]='# A cheat.';
await wait(400);
verify('Escape');
place(5);
pane.focus({preventScroll:true});
press('Enter');
await wait(400);
assert(source().endsWith('Last line.')&&view.state.doc.lines===5&&field()?.dataset.line==='4',
       'Enter jumped to the end: '+source());
q('#nbWrite').click();
await until(()=>field()?.dataset.line==='6');
assert(source().endsWith('Last line.\n'),'Explicit append no longer works');
// After leaving an insertion point at the bottom, the reader can scroll
// to another page during any of the three delayed page layout passes.
const chapter=['Theory 1 (Scrolling).',...Array.from({length:84},(_,i)=>'# Paragraph '+i+'.')];
files.items.clear();
files.items.add(new File([settings+chapter.join('\n')],'Scrolling.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});
const last=()=>q('.nbHit[data-line="85"]');
await until(()=>idle()&&last()&&source()===chapter.join('\n'));
last().scrollIntoView({block:'center'});last().click();
await until(()=>field()?.dataset.line==='85'&&document.activeElement===field());
await wait(120);
assert(pane.scrollTop>1000,'Expected a multi-page notebook');
assert(document.execCommand('insertText',false,' x'),'Input on last line failed');
pane.scrollTop=320;
for(const ms of [100,370,1350]){
 await wait(ms);
 assert(Math.abs(pane.scrollTop-320)<3,'A delayed layout scrolled back to the last paragraph');
 assert(field()?.dataset.line==='85','Scrolling displaced the active paragraph')
}
pane.style.maxWidth='450px';
await wait(350);
assert(pane.scrollTop<pane.scrollHeight-pane.clientHeight-100,'Resize jumped to the end');
assert(document.execCommand('insertText',false,'y'),'Could not resume typing');
await until(()=>source().endsWith(' xy')&&pane.scrollTop>pane.scrollHeight-pane.clientHeight-300);
return {focus:true,escape:true,enter:true,explicitAppend:true,scroll:true,resize:true,resumedTyping:true}
