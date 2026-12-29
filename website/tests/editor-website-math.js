// Run on public/editor/index.html?new=1. Inspect the letters on paper,
// including the difference between words, variables and parentheses.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash')&&q('.nbHit[data-line="1"]'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),source=()=>view.state.doc.toString();
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
function type(s){
 for(const c of s)assert(document.execCommand('insertText',false,c),'Lost the caret at '+c)
}
async function enter(next){
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await until(()=>focused(next))
}
function printed(words){
 const g=all('.nbPaper>svg>g').find(g=>g.textContent.replace(/\s/g,'')===words.replace(/\s/g,''));
 if(!g)return false;
 const runs=[...g.querySelectorAll('text')];
 const letters=runs.filter(t=>getComputedStyle(t).fontStyle==='italic').map(t=>t.textContent).join('');
 return letters===words.replace(/[^PQx]/g,'')
}
const declaration='P(), Q(), {{x}}.',sentence='if P(x) then Q(x)';
const expected=['P(), Q(), x.',sentence,'We write '+sentence+'.','Suppose that P(), Q(), x.','Thus '+sentence+'.'];
q('#nbWrite').click();await until(()=>focused(2));
type(declaration);await until(()=>printed(expected[0]));await enter(3);
type(sentence);await until(()=>printed(sentence));await enter(4);
type(expected[2]);await until(()=>printed(expected[2]));await enter(5);
type('Argument.');await enter(6);
type('Suppose that '+declaration);await until(()=>printed(expected[3]));await enter(7);
type(expected[4]);await until(()=>printed(expected[4]));
const raw=source();
assert(raw.includes('# '+declaration+'\n\t{{'+sentence+'}}\n# '+expected[2]),'Changed the standalone lines '+raw);
assert(raw.endsWith('Proof. Suppose that '+declaration+'\n'+expected[4]+' QED.'),'Changed the argument '+raw);
assert(focused(7)&&idle()&&q('.nbVerdict')?.textContent==='Confirm','Typing checked the proof or lost the caret');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+raw],'Math.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
await until(()=>expected.every(printed)&&q('.nbProofStart')&&q('.nbProofSquare'));
assert(source()===raw,'Reopening changed the source');
return {slots:true,standalone:true,inline:true,argument:true,reopened:true}
