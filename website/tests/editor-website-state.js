// Run against public/editor/index.html?new=1 with the default settings.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash')&&q('.nbHit[data-line="1"]'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),source=()=>view.state.doc.toString(),line=n=>view.state.doc.line(n).text;
const action=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const type=text=>{for(const c of text)assert(document.execCommand('insertText',false,c),'Lost input at '+c+' in '+source())};
const options=()=>all('#pop:not([hidden]) button');
async function argument(name,n,body){
 type('Argument'+(name?' ('+name+')':'')+'.');
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await until(()=>focused(n+1));
 type(body+' QED.');
 await until(()=>focused(n+2));
 await until(()=>action(n)?.textContent==='Confirm',3000)
}
q('#nbWrite').click();await until(()=>focused(2));
await argument('',2,'Suppose that x, P(x). Conclude P(x).');
await argument('Same',4,'Suppose that x, Q(x). Conclude Q(x).');
await argument('Same',6,'Suppose that x, R(x). Conclude R(x).');
type('Theorem.');
await until(()=>action(8)?.textContent==='State');
const request=source();
action(8).click();
const labels=options().map(b=>b.textContent);
assert(labels.join('|')==='Argument 1|Argument 2 (Same)|Argument 3 (Same)','Unexpected menu '+labels+' '+source());
options()[0].click();
options().find(b=>b.textContent==='Raw [ADA]').click();
await until(idle,30000);await wait(800);
assert(line(8).includes('[[P[]][x][P[x]]:[P[x]]]')&&line(9)==='Proof of Theorem 1.4 by Argument 1.1.','Wrong raw statement '+source());
q('#run').click();
await until(idle,30000);await wait(500);
assert(!q('.nbWarning')&&action(8)?.dataset.state==='confirmed','Failed recheck '+q('#checkStatus')?.textContent+' '+source());
q('#undo').click();
assert(source()===request,'Undo changed more than the statement and proof link '+source());
await until(()=>action(8)?.textContent==='State');
action(8).click();options()[2].click();
options().find(b=>b.textContent.includes('Leo')).click();
await until(idle,30000);await wait(800);
assert(line(8).includes('R(x)')&&line(9)==='Proof of Theorem 1.4 by Argument 1.3.','Wrong namesake argument '+source());
return {unnamed:true,defaultSettings:true,duplicates:true,conclude:true,rawProofLink:true,undo:true}
