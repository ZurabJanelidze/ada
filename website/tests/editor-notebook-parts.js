// Run with tools/preview_test.py against the built editor.
// Notebook paints PDF ink and edits the original proof in a separate buffer.
const q=s=>document.querySelector(s);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
await until(()=>q('#languageMode')&&q('#stopCompute').disabled,30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const settings={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:true,
 implicitPremises:[{theory:'1',enabled:true}]};
const theorem=n=>'Theorem '+n+'. For any x, y, F() if x = y, F(x) then F(y).';
const proof=n=>'['+n+'.1] Let x, y, F() be such that x = y, F(x). Conclude by ['+n+'.1]#4 with F(): F(y). QED.';
const body=['Theory 1 (Abbreviated).','Formulators 1.1. a.','Formulators 1.2. b.','Formulators 1.3. c.',
 theorem('1.4'),proof('1.4'),'Theory 2 (Expanded).',theorem('2.1'),proof('2.1')].join('\n');
const upload=q('#upload'),data=new DataTransfer();
data.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+body],'Parts.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(()=>q('#stopCompute').disabled);
// The source view and Notebook both use the printed part while editing.
const compact=()=>q('.cm-content').innerText.replace(/\s+/g,'');
await until(()=>compact().includes('ConcludebyAssumption1#1'));
assert(compact().includes('ConcludebyAssumption1#4'),'Wrong expanded citation in Source');
view.focus();
view.dispatch({selection:{anchor:view.state.doc.line(6).from+18}});
await until(()=>compact().includes('ConcludebyAssumption1#1'));
view.dispatch({selection:{anchor:0}});
await until(()=>compact().includes('ConcludebyAssumption1#1'));
q('.fitchButton').click();
await until(()=>q('.fitchSentence'));
assert(q('.fitchProof').innerText.includes('Assumption 1#1'),'Fitch missed the abbreviated reference');
q('.fitchButton').click();
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="6"]')||q('.nbNotice'),30000);
function check(){
 assert(!q('.nbNotice'),q('.nbNotice')?.innerText);
 const ink=[...document.querySelectorAll('.nbPaper>svg')].map(n=>n.textContent).join('').replace(/\s/g,'');
 const refs=[...ink.matchAll(/ConcludebyAssumption1#(\d+)/g)].map(m=>m[1]);
 assert(ink.includes('(Assumption1)Assumewearegiven')&&refs[0]==='1',
   'Expected the first visible premise in the abbreviated proof. '+ink);
 assert(refs.length===2&&refs[1]==='4','The expanded proof should retain its original numbering. '+ink);
 assert(view.state.doc.toString()===body,'Notebook changed the stored manuscript.');
}
check();
q('.nbHit[data-line="6"]').click();
const buffer=q('.nbType');
assert(buffer.textContent==='Proof. (Assumption 1) Let x, y, F() be such that x = y, F(x). Conclude by Assumption 1#1 with F(): F(y). QED.',
 'Notebook exposed the internal selector. '+buffer.textContent);
const firstPage=q('.nbPaper');
buffer.dispatchEvent(new Event('input',{bubbles:true}));
buffer.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
await until(()=>!firstPage.isConnected||q('.nbNotice'));
check();
q('#run').click();
await until(()=>q('#stopCompute').disabled,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===2);
check();
return {abbreviated:true,expanded:true,sourcePreserved:true,proofsConfirmed:2}
