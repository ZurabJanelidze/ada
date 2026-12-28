// Run with tools/preview_test.py. Neither reopening a saved proof nor
// typing it in Notebook goes through the clipboard's input recovery.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),buffer=()=>q('.nbType');
const settings={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:true,
 implicitPremises:[{theory:'1',enabled:true}]};
function directions(n,formula,part){
 return '[1.'+n+'.1] Assume we are given '+formula+'. Conclude as in [1.'+n+'.1]#'+part+
   '. [1.'+n+'.3] Now assume we are given '+formula+'. Conclude as in [1.'+n+'.3]#'+part+'. QED.'
}
function displayed(formula){
 return 'Proof. (Assumption 1) Assume we are given '+formula+'. Conclude as in Assumption 1#1.'+
   ' (Assumption 2) Now assume we are given '+formula+'. Conclude as in Assumption 2#1. QED.'
}
// G(x,y) first mentions G, x, y. Even the order of the two variables
// differs from the theorem, so sorting names by arity would fail.
const initial=['Theory 1 (Input order).',
 'Theorem 1.1. For any y, x, G(,), G(x,y) iff G(x,y).',directions(1,'G(x,y)',4),
 'Theorem 1.2. For any x, F(), F(x) iff F(x).'].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+initial],'Order.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="3"]'),20000);
q('.nbHit[data-line="3"]').click();
await until(()=>buffer()&&document.activeElement===buffer());
assert(buffer().textContent===displayed('G(x,y)'),'Reopening exposed internal references');
assert(source()===initial,'Opening an implicit proof changed the manuscript');
q('#nbWrite').click();
await until(()=>buffer()&&document.activeElement===buffer()&&!buffer().textContent);
const write=s=>assert(document.execCommand('insertText',false,s),'Notebook lost focus');
const typed=displayed('F(x)');
write(typed.slice(0,-5));write(' QED.');
assert(buffer().textContent===typed,'Typing exposed the omitted inputs or internal references');
const expected=initial+'\n'+directions(2,'F(x)',3);
assert(source()===expected,'Unexpected stored proof. '+source());
q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]').length===2,20000);
assert(document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===2,
 [...document.querySelectorAll('.nbWarning')].map(n=>n.title).join('\n')||'Expected both proofs to be confirmed');
assert(source()===expected,'Checking changed the manuscript');
return {reopened:true,typing:true,visibleParts:true,sourcePreserved:true,confirmed:2};
