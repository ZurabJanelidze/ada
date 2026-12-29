// Type each letter into a live, paired proof. The protected terminator
// must never enter the displayed sentence or move the label's caret.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const upload=q('#upload'),files=new DataTransfer(),mode=q('#languageMode');
const raw='Theory 1 (Labels).\nFormulators 1.1. a, P().\nTheorem 1.2. If P(a) then P(a).\nProof. QED.';
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+raw],'Round labels.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const box=()=>q('.nbType'),at=()=>getSelection().focusOffset;
const paired=()=>all('.nbProofStart').length===1&&all('.nbProofSquare').length===1;
const printed=()=>all('.nbPaper>svg>g').map(g=>g.textContent.replace(/\s/g,'')).join('');
await until(()=>paired()&&q('.nbHit[data-line="4"]'));
const toggle=q('#leoNotebookInk');
if(toggle.getAttribute('aria-checked')==='false')toggle.click();
q('.nbHit[data-line="4"]').click();
await until(()=>document.activeElement===box()&&at()===7);
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost typing focus for '+c)
}
async function expect(text,n){
 const words=box().textContent;
 assert(words===text+' QED.'&&at()===text.length,'Expected '+text+' at '+text.length+', got '+words+' at '+at()+' / '+view.state.doc.toString());
 await wait(220);
 assert(paired()&&!printed().includes('QED')&&printed().includes(text.replace(/^Proof\. /,'').replace(/\s/g,'')),
    'Exposed QED or incorrect label on '+n+' after typing '+text+': '+printed())
}
async function enter(n){
 box().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await until(()=>box()?.dataset.line===String(n)&&at()===0)
}
type('(');await expect('Proof. (',4);
type('Assumption)');await expect('Proof. (Assumption 1)',4);
type(' Suppose P(');await expect('Proof. (Assumption 1) Suppose P(',4);
type('a).');await expect('Proof. (Assumption 1) Suppose P(a).',4);
await enter(5);
type('P(a) (Goal)');await expect('P(a) (Goal 1)',5);
type('.');await expect('P(a) (Goal 1).',5);
// The fast draft is painted before background reading finishes. Wait
// for the newly typeset line, then check the roles independently.
const goal=()=>all('.nbPaper>svg>g').find(g=>g.textContent.replace(/\s/g,'').includes('P(a)(Goal1)'));
await until(()=>goal()?.querySelector('[data-leo]'),3000);
const parts=kind=>[...goal().querySelectorAll('[data-leo="'+kind+'"]')].map(n=>n.textContent).join('').replace(/\s/g,'');
assert(parts('expression').startsWith('P(a)')&&parts('instruction').includes('(Goal1)'),
  'The first word of a labelled goal must remain an expression');
await enter(6);
type('Conclude as in Assumption 1. (Conclusion)');
await expect('Conclude as in Assumption 1. (Conclusion 1)',6);
await enter(7);
type('Prove Goal 1.');await expect('Prove Goal 1.',7);
const stored=view.state.doc.toString();
assert(stored.split('QED.').length===2&&stored.endsWith('QED.'),'Duplicated proof ending '+stored);
q('#checkEdit').click();
await until(()=>idle()&&q('.nbVerdict[data-state="confirmed"]'),25000);
assert(view.state.doc.toString()===stored,'Verification changed the labels');
if(toggle.getAttribute('aria-checked')==='true')toggle.click();
return {opening:true,formula:true,leading:true,trailing:true,afterStop:true,reference:true,goal:true,confirmed:true}
