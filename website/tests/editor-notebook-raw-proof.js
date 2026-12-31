// Run with tools/preview_test.py on public/editor/index.html?new=1.
// Exercise the same Notebook keystrokes inside a proof and an argument.
const q=s=>document.querySelector(s),field=()=>q('.nbType');
const assert=(ok,why)=>{if(!ok)throw Error(why)};
await until(()=>q('.cm-content')&&q('#stopCompute')?.disabled&&!q('#editorSplash')&&q('.nbHit[data-line="1"]'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const stored=n=>view.state.doc.line(n).text;
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const options=()=>q('#nbSuggestions').hidden?[]:[...q('#nbOptions').children].map(n=>n.firstChild.textContent);
const press=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost focus typing '+text)
}
async function enter(n){
 assert(!press('Enter'),'Unhandled Enter');
 await until(()=>focused(n))
}
async function body(first){
 await until(()=>focused(first)&&field().dataset.kind==='proof'&&getSelection().focusOffset===7);
 type('(Assumption) Assume P(a).');
 assert(field().textContent==='Proof. (Assumption 1) Assume P(a). QED.','Lost explicit label '+field().textContent);
 await enter(first+1);
 type('Conclude by [');
 await wait(100);
 assert(!options().length,'Unexpected suggestions after by [ '+JSON.stringify(options()));
 if(press('Backspace'))assert(document.execCommand('delete'),'Backspace failed');
 type('Assumption ');
 assert(options().includes('Assumption 1'),'Missing explicit reference '+JSON.stringify(options()));
 type('1: P(a).');
 assert(field().textContent==='Conclude by Assumption 1: P(a). QED.','Lost citation '+field().textContent);
 await enter(first+2);
 const raw='Assume []. Conclude [P[]:[Q[x]]]. Conclude [].';
 type(raw);
 assert(field().textContent===raw+' QED.'&&getSelection().focusOffset===raw.length,
   'Rewrote a raw expression or moved its caret '+field().textContent);
 type(' QED.');
 await until(()=>focused(first+3));
 assert(stored(first+2)===raw+' QED.','Changed raw ADA on leaving the proof '+stored(first+2));
 const address=stored(first).match(/\[\d+(?:\.\d+)+\]/)?.[0];
 assert(address&&stored(first+1).includes('by '+address+':'),'Citation lost its target '+view.state.doc.toString())
}
if(q('#nbSuggest').getAttribute('aria-checked')==='false')q('#nbSuggest').click();
q('#nbWrite').click();await until(()=>focused(2));
type('Theorem. If P(a) then P(a).');await enter(3);type('Proof.');
await body(3);
type('Argument (Raw).');await enter(7);
await body(7);
return {proof:true,argument:true,raw:true,explicitReference:true}
