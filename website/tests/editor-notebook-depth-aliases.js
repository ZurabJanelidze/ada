// Run with tools/preview_test.py on the editor. Compare a typed, mixed
// spelling with the same nested argument written using only short commands.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const lines=[
 'Theory 1 (Depth aliases).',
 'Formulators 1.1. a, P(), Q().',
 '# Literal \\subproof and \\qed in a comment.',
 'Theorem 1.2. If P(a) then P(a).',
 'Proof. Assume P(a).',
 '\\+ Suppose Q(a). \\+ Suppose P(a). Conclude P(a).',
 '\\- Conclude Q(a). \\-',
 'Conclude P(a). QED.'
];
const upload=q('#upload'),files=new DataTransfer(),settings={enabled:true,writer:'leo',entries:[]};
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n')],'Depth.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const stored=n=>view.state.doc.line(n).text;
function show(name){
 const mode=q('#languageMode');mode.value=name;mode.dispatchEvent(new Event('change'))
}
async function formal(){
 show('ada');
 await until(()=>q('.explicitRow[data-kind="prooflink"]'),30000);
 const rows=all('.explicitRow');
 const depths=kind=>rows.filter(r=>r.dataset.kind===kind).map(r=>r.dataset.depth).join();
 assert(depths('proof')==='0,1,2'&&depths('qed')==='2,1,0','Wrong formal proof boundaries');
 return JSON.stringify(rows.map(r=>[r.dataset.kind,r.dataset.depth,r.textContent]))
}
const reference=await formal();
const box=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const marks=()=>all('.nbPaper .nbDepthOpen,.nbPaper .nbDepthClose').map(m=>m.classList.contains('nbDepthOpen')?'▪':'▫').join('');
const sel=getSelection(),select=(a,b=a)=>sel.setBaseAndExtent(box().firstChild,a,box().firstChild,b);
async function edit(n){
 await until(()=>hit(n)||q('.nbNotice'),30000);
 assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
 hit(n).click();await until(()=>box()?.dataset.line===String(n)&&document.activeElement===box()&&q('.nbCaret'));
 assert(box().textContent===lines[n-1],'Lost editable spelling on line '+n)
}
function type(s){
 for(const c of s)assert(document.execCommand('insertText',false,c),'Typing lost focus at '+c)
}
function press(key,shiftKey=false){
 const event=new KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true});
 box().dispatchEvent(event);
 assert(event.defaultPrevented,key+' left the caret inside a rendered command on line '+box().dataset.line)
}
show('notebook');
for(const [n,alias] of [[6,'\\subproof'],[7,'\\qed']]){
 await edit(n);
 select(0,box().textContent.length);
 lines[n-1]=alias+lines[n-1].slice(2);
 type(alias);
 assert(stored(n)===alias&&box().dataset.kind==='proof','Standalone command treated as prose or math '+stored(n));
 type(lines[n-1].slice(alias.length));
 assert(stored(n)===lines[n-1],'Typing changed the command or surrounding text '+stored(n))
}
show('source');
await until(()=>all('.cm-content .argumentShift').map(n=>n.textContent).join('')==='▪▪▫▫');
assert(view.state.doc.toString()===lines.join('\n'),'View change rewrote the commands or comment');
show('notebook');
await until(()=>marks()==='▪▪▫▫'&&hit(8));
assert(q('.nbRight[data-line="6"]')&&!q('.nbRight .argumentDepths,.nbRight .argumentDepth'),
 'Nested subproofs added numbers to the Notebook margin');
assert(all('.nbPaper .nbProofStart').length===1&&all('.nbPaper .nbProofSquare').length===1,
 'Confused depth changes with the whole proof');
for(const [n,alias,key] of [[6,'\\subproof','Backspace'],[7,'\\qed','Delete']]){
 await edit(n);
 select(0);press('ArrowRight');
 assert(sel.isCollapsed&&sel.focusOffset===alias.length,'Right arrow split '+alias);
 press('ArrowLeft');
 assert(sel.isCollapsed&&sel.focusOffset===0,'Left arrow split '+alias);
 press('ArrowRight',true);
 assert(sel.toString()===alias,'Selection did not span exactly '+alias);
 select(key==='Backspace'?alias.length:0);press(key);
 assert(stored(n)===lines[n-1].slice(alias.length),key+' removed the wrong text '+stored(n));
 type(alias);
 assert(view.state.doc.toString()===lines.join('\n'),'Could not restore '+alias)
}
assert(await formal()===reference,'Mixed spellings changed the formal proof');
// CodeMirror has its own expansion of backslash commands on Space.
// A synthetic keydown has no browser default, so insert a plain space
// ourselves when the editor correctly leaves this key unhandled.
show('source');
const {from,to}=view.state.doc.line(7),command='\\qed',at=from+command.length;
view.focus();
view.dispatch({changes:{from,to,insert:command},selection:{anchor:at},userEvent:'input.type'});
const space=new KeyboardEvent('keydown',{key:' ',code:'Space',keyCode:32,bubbles:true,cancelable:true});
if(cm.dispatchEvent(space))view.dispatch({changes:{from:at,insert:' '},selection:{anchor:at+1},userEvent:'input.type'});
assert(stored(7)===command+' ','Space expanded the depth command in Source '+stored(7));
// The two markers are part of the existing ink. Appending an ordinary
// sentence here should cost no more source updates than on a plain line.
show('notebook');
await edit(6);
select(box().textContent.length);
const initial=view.state.doc,extra=' Then P(a).';
type(extra);
assert(view.state.doc===initial&&box().textContent===lines[5]+extra,'Nested proof typing stalled or lost text');
await new Promise(requestAnimationFrame);
assert(all('.nbDepthOpen').length===2&&q('.nbProofSquare'),'Draft changed proof markers');
box().blur();
assert(stored(6)===lines[5]+extra,'Nested proof draft lost input on blur');
return {typing:true,arrows:true,selection:true,deletion:true,depths:true,equivalent:true,sourceSpace:true}
