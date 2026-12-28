// Run with tools/preview_test.py against the built editor.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const claim='Theory 1 (Labels).\nFormulators 1.1. a, P().\nTheorem 1.2. If P(a) then P(a).';
const source=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const upload=q('#upload'),data=new DataTransfer();
data.items.add(new File([claim],'Labels.ada',{type:'text/plain'}));
upload.files=data.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbPaper'),30000);q('#nbWrite').click();
await until(()=>field()&&field()===document.activeElement);
const key=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost focus typing '+text)
}
const entered=()=>field()?.textContent||'';

const normalized=s=>s.trim().replace(/\s+/g,' ');
const run=()=>source().slice(claim.length);
function label(role,n,partial='',suffix=''){
 const text=entered(),want='('+role+' '+n+') '+partial;
 assert(text.toLowerCase().endsWith(want.toLowerCase()),'Expected '+want+' during '+suffix+' in '+text+'\n'+run());
 assert(getSelection().focusOffset===text.length,'Caret left the command position after '+want)
}
// Each shortcut follows a sentence that already has its own full stop.
// While the next command is incomplete, its role and number must stay put.
// The first assumption and first conclusion have no labels. Neither
// contributes to the visible numbers, but both keep a proof address.
type('Proof. Assume P(a). Conclude P(a). ');
function marked(role,n,body,enter=false){
 type(role+'.');label(role,n);
 if(enter){key('Enter');label(role,n)}
 let partial='';
 for(const c of body){
   type(c);partial+=c;
   label(role,n,partial,body)
 }
}
marked('Conclusion',1,'conclude P(a).');
marked('Conclusion',2,'we have shown that if P(a) then P(a).');
type(' ');marked('Assumption',1,'assume P(a).',true);
type(' ');marked('Conclusion',3,'conclude as in Assumption 1.',true);
key('Enter');marked('Conclusion',4,'we have shown that if P(a) then P(a).',true);
type(' Conclude as in Conclusion 4. QED.');
const expected='Assume P(a). Conclude P(a). [1.2.3] Conclude P(a). [1.2.4] We have shown that if P(a) then P(a). '+
 '[1.2.5] Assume P(a). [1.2.6] Conclude as in [1.2.5]. [1.2.7] We have shown that if P(a) then P(a). Conclude as in [1.2.7]. QED.';
assert(normalized(run())===expected,'Labels must belong to the next command: '+run());
assert(run().split('\n').slice(-3).every((line,i)=>line.startsWith('[1.2.'+(i+5)+'] ')),
       'Enter should keep each label at the start of its own line: '+run());
assert(!/\[\d+\.\d+\.\d+\]\s*\n/.test(run()),'Enter left a label behind: '+run());
key('Escape');
const saved=source();q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state="confirmed"]'),15000);
assert(source()===saved,'Checking changed the proof: '+run());
return {notebook:true,partial:true,enter:true,labels:true,selective:true,citations:true,confirmed:true};
