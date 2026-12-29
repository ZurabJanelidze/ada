// tools/preview_test.py, on the built editor. Type in bursts while the last
// proof line is still incomplete. Record timings as diagnostics, not limits.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),box=()=>q('.nbType'),caret=()=>q('.nbCaret');
const focused=n=>+box()?.dataset.line===n&&document.activeElement===box()&&caret()&&q('.nbHit[data-line="'+n+'"]');
const stored=n=>view.state.doc.line(n).text;
const ink=()=>all('.nbPaper>svg>g').map(g=>g.textContent.replace(/\s/g,'')).join('|');
const pos=()=>getSelection().focusOffset;
const errors=[],timings={enterDispatchMs:[],enterReadyMs:[],typing:[]};
function check(ok,msg){
 if(!ok)errors.push(msg+' (source '+view.state.doc.toString().split('\n').slice(3).join('|')+
   ', caret '+box()?.dataset.line+':'+pos()+', printed '+ink()+')')
}
function marks(stage){
 check(all('.nbPaper .nbProofStart').length===1&&all('.nbPaper .nbProofSquare').length===1&&
   !ink().includes('QED'),stage+' exposed or lost a proof marker')
}
function type(text){
 const t=performance.now();
 for(const c of text)if(!document.execCommand('insertText',false,c))throw Error('Lost typing focus at '+c);
 timings.typing.push({characters:text.length,ms:+(performance.now()-t).toFixed(1)})
}
function change(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function open(name,first){
 if(mode.value!=='source')change('source');
 const header=['// @displays v1 {"enabled":true,"writer":"leo","entries":[]}',
   'Theory 1 ('+name+').','Formulators 1.1. a, P().','Theorem 1.2. If P(a) then P(a).'].join('\n');
 const files=new DataTransfer(),upload=q('#upload');
 files.items.add(new File([header],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 change('notebook');await until(()=>q('.nbHit[data-line="3"]'));
 q('#nbWrite').click();await until(()=>focused(4));
 type('\\proof');await until(()=>q('.nbProofStart')&&q('.nbProofSquare')&&focused(4));
 type(first);
 await enter(5)
}
async function enter(n){
 const t=performance.now();
 box().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 timings.enterDispatchMs.push(+(performance.now()-t).toFixed(1));
 while(!focused(n)&&performance.now()-t<3000)await new Promise(requestAnimationFrame);
 timings.enterReadyMs.push(+(performance.now()-t).toFixed(1));
 check(focused(n)&&stored(n).trim()==='QED.'&&pos()===0&&box().dataset.kind==='proof','Enter lost the empty final line');
 marks('Enter')
}
async function exit(command,n,expected){
 type(command);
 if(+box()?.dataset.line===n+1)await until(()=>focused(n+1));
 await wait(150);
 check(focused(n+1)&&pos()===0&&box().dataset.kind!=='proof'&&stored(n)===expected+' QED.'&&stored(n+1)==='',
   command+' did not exit cleanly');
 marks('After '+command)
}

await open('Unrecognized text','Assume P(a).');
type('asdfa');
const portrait=q('#adaChatToggle');
check(portrait?.hasAttribute('data-reading'),'Missing Leo reading activity');
portrait.click();
check(q('.nbActivity')?.textContent.includes('Confirm')&&document.activeElement===box(),
 'Reading status lost typing focus or suggested an automatic proof check');
await wait(160);
check(ink().includes('asdfa')&&ink().includes('Assume'),'Partial layout lost recent input');
if(portrait)await until(()=>!portrait.hasAttribute('data-reading'),5000);
check(q('.nbActivity strong')?.textContent==='Notebook ready','Status stuck after layout');
portrait.click();
check(!q('.nbActivity')&&q('#adaChat')?.hidden,'Activity toggle opened chat');
marks('Random text');
check(stored(5)==='asdfa QED.'&&pos()===5,'Text consumed the terminal space');
type(' ');await exit('QED.',5,'asdfa');

await open('Incomplete label','Suppose P(a).');
type('asdfa');
await enter(6);
type('(asdfa ');await wait(200);
marks('Unfinished parenthesis');
await exit('\\qed',6,'(asdfa');

await open('Blank opener','');
// Creating the first proof step can change the argument structure.
// Subsequent letters and word boundaries should stay in the local draft.
type('W');
const draft=view.state.doc;
type('e get P(a) by assuming P(a). ');
check(view.state.doc===draft&&box().textContent.includes('We get P(a) by assuming P(a). '),
 'Short proof forced a synchronous source update or lost input');
await enter(6);
type('Hello');
await wait(135);
check(ink().includes('WegetP(a)byassumingP(a).')&&ink().includes('Hello'),'Fast Enter dropped a clause');
marks('Fast Enter');
await wait(580);
marks('After full layout');
type(' ');await exit('QED.',6,'Hello');

await open('Bullet spacing','Suppose that');
type('- ');await wait(200);
marks('Empty bullet');
const bullet=all('.nbPaper svg text').find(t=>/[•∙]/.test(t.textContent));
check(bullet&&pos()===2,'No editable bullet');
if(bullet){
 const b=bullet.getBoundingClientRect(),c=caret().getBoundingClientRect();
 timings.bulletGapPx=+(c.left-b.right).toFixed(1);
 check(c.bottom>b.top&&c.top<b.bottom&&c.left-b.right>=2,'Caret crowded the bullet')
}
type('P(a).');
await enter(6);
type('Then P(a). ');await exit('\\qed',6,'Then P(a).');
check(stored(5).trimEnd()==='- P(a).','Lost the bullet text');
if(errors.length)throw Error(errors.join('\n')+'\n'+JSON.stringify(timings));
return timings
