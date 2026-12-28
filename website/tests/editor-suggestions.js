// Run with tools/preview_test.py against a built editor. This inspects only
// what Notebook writes into the normal manuscript, not any private state.
const q=s=>document.querySelector(s),id=k=>document.getElementById(k);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>id('languageMode')&&id('stopCompute').disabled,30000);
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),last=()=>view.state.doc.line(view.state.doc.lines).text;
const initial=['Theory 1 (Arrows).','Formulators 1.1. a, b, R(,), () precedes (), () is a set, LongName.',
 'Axiom 1.2. R(a,b).','Theory 2 (Lists).','Inherit Theory 1.','Formulators 2.1. S(), LocalName.',
 'Theorem 2.2. R(a,b).'].join('\n');
const upload=id('upload'),data=new DataTransfer();
data.items.add(new File([initial],'Arrows.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(()=>id('stopCompute').disabled);
function choose(idName,value){
 const n=id(idName);n.value=value;n.dispatchEvent(new Event('change',{bubbles:true}))
}
choose('languageMode','notebook');
await until(()=>q('.nbPaper'),30000);
const mode=m=>choose('nbMode',m),box=()=>q('.nbType');
function type(s){
 const n=box();
 n.textContent=s;getSelection().collapse(n,n.childNodes.length);
 n.dispatchEvent(new Event('input',{bubbles:true}))
}
function paste(s){
 const clipboardData=new DataTransfer();
 clipboardData.setData('text/plain',s);
 box().dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}))
}
id('nbWrite').click();
const key=key=>box().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const list=()=>id('nbSuggestions').hidden?[]:[...id('nbOptions').children].map(n=>n.firstChild.textContent);
const chosen=()=>q('#nbOptions [aria-selected=true] span')?.textContent;
const first=re=>assert(re.test(list()[0]),JSON.stringify([box().textContent,list(),box().dataset.category]));
const next=s=>assert(box().textContent===s,'Expected '+s+' got '+box().textContent);
await until(()=>q('.nbCaret'));
if(id('nbSuggest').getAttribute('aria-checked')==='false')id('nbSuggest').click();
type('Theo'); first(/^Theorem/);
const item=chosen();key('ArrowDown');assert(chosen()!==item,'Down');key('ArrowUp');assert(chosen()===item,'Up');
key('Escape');assert(!list().length&&box(),'Escape dismissed the paragraph');
type('Theo');key('Tab');next('Theorem ');
type('Theorem 2.3. R');first(/^R\(,\)/);key('Tab');next('Theorem 2.3. R(,)');
assert(getSelection().focusOffset===box().textContent.indexOf('(')+1,'Slot of R');
type('Proof. Le');first(/^Let … be arbitrary/);key('Tab');next('Proof. Let x be arbitrary.');
assert(getSelection().toString()==='x','Select Let parameter');
type('Proof. Q');first(/^QED/);
mode('raw');type('R');first(/^R\[\]\[\]/);key('Tab');next('R[][]');
mode('expressions');type('Long');first(/^LongName/);key('Tab');next('LongName');
type('Tru');first(/^Truth$/);key('Tab');next('Truth ');
type('tru');first(/^true$/);key('Tab');next('true ');
type('Loc');first(/^LocalName/);q('#nbOptions [aria-selected=true]').click();next('LocalName');
type('a pre');first(/precedes/);key('Tab');next('a precedes ');
mode('sections');type('Le');assert(!list().some(s=>s.startsWith('Let … be arbitrary')),'Deduction in Sections');
mode('deductions');type('Conc');first(/^Conclude/);
mode('auto');type('Proo');first(/^Proof\./);key('Tab');next('Proof. ');
type('Exten');assert(!list().some(s=>s.startsWith('Extension')),'Legacy command');
id('nbSuggest').click();type('Theo');assert(!list().length&&localStorage.getItem('ada-notebook-suggestions')==='false','Off');
id('nbSuggest').click();first(/^Theorem/);
mode('latex');type('\\xym');first(/^\\xymatrix/);key('Tab');next('\\xymatrix{A \\ar[r]^{f} & B}');
assert(getSelection().toString()==='A \\ar[r]^{f} & B','Diagram body');
mode('auto');type('');await wait(240);
const xy='\\xymatrix@C=3em{\n A \\ar[r]^f \\ar[d]_g & B \\ar[d]^h \\\\\n C \\ar[r]_k & D\n}';
paste(xy);next(xy);
const decoded=()=>last().startsWith('// @latex ')?JSON.parse(last().slice(10)):null;
assert(decoded()===xy&&view.state.doc.lines===8,'Pasted block '+source());
key('Escape');await wait(800);
const svg=()=>Array.from(document.querySelectorAll('.nbPaper>svg')).map(s=>s.textContent).join(' ');
assert(!/xymatrix|@latex|ar\[r\]/.test(svg())&&svg().includes('D'),'Diagram on page '+svg().slice(-320));
id('nbWrite').click();
type('\\begin{align}');key('Enter');next('\\begin{align}\n');
assert(decoded()===box().textContent,'Open block Enter '+last());
type('\\begin{align}\n f(x)&=y \\\\\n g(y)&=x\n\\end{align}');
key('Enter');next('');assert(view.state.doc.lines===10,'Closed block Enter '+source());
mode('latex');type('\\newcommand{\\catname}[1]{\\mathbf{#1}}');key('Enter');
type('$\\catn');first(/^\\catname/);key('Tab');next('$\\catname{}');
type('$\\catname{C}$');key('Enter');mode('auto');
type('Theo');await wait(540);first(/^Theorem/);
const rect=id('nbSuggestions').getBoundingClientRect();
assert(rect.width>100&&rect.left>=0&&rect.right<=innerWidth&&rect.bottom<=innerHeight&&rect.top>=0,'Dropdown '+JSON.stringify(rect));
return {pins:true,sections:true,proof:true,keyboard:true,mouse:true,xy:true,align:true,position:[rect.x,rect.y]};
