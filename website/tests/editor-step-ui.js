// Run with tools/preview_test.py. Each proof has its own Step 1. Discharging
// an assumption returns to the parent count and keeps the source link.
const q=s=>document.querySelector(s),qa=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const input=q('#upload'),dt=new DataTransfer();
const settings={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:true,
 implicitPremises:[{theory:'1',enabled:true}]};
const initial=['Theory 1 (Substitution).','Formulators 1.1. P(), Q(), a.','Formulators 1.2. b.','Formulators 1.3. c.',
 'Theorem 1.4. For any x, y, F() if x = y, F(x) then F(y).',
 '[1.4.1] Let x, y, F() be such that x = y, F(x). Conclude as in [1.4.1]#5. Conclude by [1.4.1]#4 with F(): F(y). QED.',
 'Theorem 1.5. If P(a) then (if Q(a) then P(a)).',
 '[1.5.1] Assume P(a). [1.5.2] Assume Q(a). [1.5.3] Conclude as in [1.5.1]. Conclude as in [1.5.3]. '+
 'We have shown that if Q(a) then P(a). We have shown that if P(a) then (if Q(a) then P(a)). QED.',
 '# Prose [1.5.3].'].join('\n');
dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+initial],'Steps.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
q('#run').click();await until(idle,30000);
const expected=['1','1.1','1.2','1','1.1','1.1.1','1.1.2','1.2','2'].map(n=>'Step '+n).join('|');
function checkLabels(selector){
 const labels=qa(selector).map(e=>e.textContent).filter(s=>s.startsWith('Step ')).join('|');
 assert(labels===expected,selector+' numbering was '+labels);
}
await until(()=>qa('#steps .paragraphOutput .refnum').length===11);
checkLabels('#steps .refnum');
assert(!q('#steps .diagnostic'),'Expected both proofs to verify');
for(const b of qa('.fitchButton'))if(b.getAttribute('aria-expanded')==='false')b.click();
await until(()=>qa('.fitchSentence').length===11);
checkLabels('.fitchNumber');
for(const s of qa('.fitchStep'))s.open=true;
await until(()=>qa('.fitchExplanation').length===11);
const prose=qa('.fitchSentence').map(e=>e.textContent).join(' ');
assert(prose.includes('Conclude as in Step 1#2. Conclude by Step 1#1 with F()')&&
 prose.includes('Conclude as in Step 1.1.1.'),'Wrong visible citations. '+prose);
assert(qa('.fitchExplanation').some(e=>e.textContent.includes('from Step 1.1 through Step 1.1.2')),
 'The subproof summary lost its local range');
const mode=q('#languageMode');
mode.value='ada';mode.dispatchEvent(new Event('change'));
await until(()=>q('.explicitRef'),40000);
checkLabels('.explicitRef');
assert(q('#languageView').textContent.includes('Prose [1.5.3].'),'Quoted text was rewritten');
qa('.explicitRef').find(e=>e.textContent==='Step 1.1.1').click();
await until(()=>mode.value==='source');
assert(view.state.selection.main.head===initial.indexOf('[1.5.3]'),'Nested step targeted the wrong source sentence');
assert(view.state.doc.toString()===initial,'Changing views modified the checker input');
return {proofs:2,output:true,fitch:true,explicit:true,navigation:true};
