// Run against public/editor/index.html?new=1. Use a saved theory with
// several compact proofs and a blank argument heading before them.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(condition,why)=>{if(!condition)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),hit=i=>q('.nbHit[data-line="'+i+'"]');
const action=i=>q('.nbRight[data-line="'+i+'"] .nbVerdict');
const text=()=>view.state.doc.toString(),mode=q('#languageMode');
function change(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
const press=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const type=s=>{for(const c of s)assert(document.execCommand('insertText',false,c),'Lost focus on '+c)};
const proof='Proof. Assume P(a). Conclude P(a). QED.';
const chapters=[3,4,5].flatMap(n=>['Theorem 1.'+n+'. If P(a) then P(a).',proof]);
async function open(writer,body,stale=false){
 change('source');
 const title='Scopes '+(writer||'legacy')+body.length;
 const lines=['Theory 1 ('+title+').','Formulators 1.1. a, P().','Argument 1.2 (Identity).',...body,...chapters];
 const settings=writer?'// @displays v1 '+JSON.stringify({writer,enabled:true,entries:[]})+'\n':'';
 // The previous editor could save subsequent headings under the draft.
 const damaged=['1.2.1','1.2.2','1.2.2.1','1.2.2.2','1.2.2.2.1','1.2.2.2.2'];
 const saved=stale?lines.map((line,i)=>i<3?line:line.replace(/^(Theorem|Proof)(?: 1\.\d+)?\./,
   '$1 '+damaged[i-3]+'.')).join('\n'):lines.join('\n');
 const input=q('#upload'),dt=new DataTransfer();
 dt.items.add(new File([settings+saved],title+'.ada',{type:'text/plain'}));
 input.files=dt.files;await input.onchange({target:input});await until(idle);
 change('notebook');await until(()=>hit(lines.length));
 assert(text()===lines.join('\n'),'Unexpected manuscript on opening '+text());
 await check()
}
async function check(){
 const lines=text().split('\n'),first=lines.length-chapters.length+1;
 assert(lines.slice(first-1).join('\n')===chapters.join('\n'),'Damaged later theorems '+text());
 await until(()=>hit(lines.length)&&action(first));
 const x=i=>Math.round(hit(i).getBoundingClientRect().left);
 for(const i of [first,first+2,first+4]){
   assert(x(i)===x(2),'Theorem indented at '+i);
   assert(x(i+1)===x(first+1),'Proof indentation grew at '+(i+1))
 }
 const numbers=all('.nbLeft .nbNumber');
 assert(numbers.length>=chapters.length,'Missing margin numbers');
 assert(!all('.nbPaper svg text').some(t=>/\b(Conclusion|Assumption)\b/.test(t.textContent)),
   'Unmarked sentences acquired numbered headings');
 for(const number of numbers)
   assert(number.textContent===number.closest('.nbLeft').dataset.line,'Hierarchical margin '+number.textContent);
 assert(action(3)?.dataset.state!=='confirmed','An unfinished argument was certified')
}
await open('',[],true);
await open('leo',['Proof. Assume P(a).']);
await open('leo',[]);
hit(3).click();await until(()=>field()?.dataset.line==='3');
getSelection().selectAllChildren(field());getSelection().collapseToEnd();
press('Enter');await until(()=>field()?.dataset.line==='4'&&field().textContent==='Proof. QED.');
type('Assume P(a). Conclude P(a). QED.');
await until(()=>field()?.dataset.line==='5');
field().blur();await wait(550);await check();
assert(text().split('\n')[3]===proof,'Argument body changed '+text());
const first=view.state.doc.lines-chapters.length+1;
action(first).click();
await until(()=>idle()&&action(first)?.dataset.state==='confirmed',25000);
await check();
return {saved:true,interrupted:true,enter:true,physicalNumbers:true,stableIndents:true,confirmed:true}
