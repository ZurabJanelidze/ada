// Run via tools/preview_test.py. Read the actual argument with proof search
// off. A correct reading of "conclude" need not be a justified deduction.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const identities=[
 ['Assume x and then x=x.','then'],
 ['We can assume we are given x and then derive x=x.','derive'],
 ['We first suppose we have any x and then conclude x=x.','conclude'],
 ['We may first assume that we are given x and then deduce that x=x.','deduce'],
 ['First, suppose we have any x, and then we can conclude that x=x.','conclude']
];
// "and", "then" and "we have" also occur inside single assumptions.
const guards=[
 ['Assume P(a) and Q(a). Conclude P(a).','If P(a) and Q(a) then P(a).','[P[a]][Q[a]]'],
 ['Suppose that if P(a), then Q(a). Conclude if P(a), then Q(a).',
   'If (P(a) implies Q(a)) then (P(a) implies Q(a)).','[[P[a]]:[Q[a]]]'],
 ['Suppose for any x, we have P(x). Then P(a).','If (for any x, we have P(x)) then P(a).','[[x]:[P[x]]]']
];
const cases=[...identities.map(([text,verb])=>({text,verb,claim:'For any x, x = x.'})),
 ...guards.map(([text,claim,assumption])=>({text,claim,assumption}))];
const source=['Theory 1 (Sequencing proof clauses).','Formulators 1.1. a, P(), Q().',
 ...cases.flatMap(({text,claim},i)=>['Theorem 1.'+(i+2)+'. '+claim,'Proof. '+text+' QED.'])].join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source],
 'Sequencing proof clauses.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle,30000);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>all('.nbProofStart').length===cases.length,30000);
const panel='.leoFitchDialog[open] ';
const reading=n=>n.querySelector('.fitchSentence')?.textContent.replace(/\s/g,'')||'';
const code=n=>n.querySelector('.fitchCode')?.textContent||'';
for(const [i,{text,verb,assumption}] of cases.entries()){
 const mark=all('.nbProofStart')[i];mark.scrollIntoView({block:'center'});await wait(80);
 const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>q(panel+'.fitchStep[data-origin=user]'));
 const rows=all(panel+'.fitchStep[data-origin=user]').filter(n=>/x|[PQ]\(/.test(reading(n)));
 const words=rows.map(reading);
 assert(rows.length===2,'Expected two Fitch lines for '+text+' in '+words.join(' / '));
 if(verb){
   assert(words[0].includes('x')&&!words[0].includes('=')&&words[1].includes(verb)&&words[1].includes('x=x'),
     'Expected the input followed by the equality for '+text+' in '+words.join(' / '))
 }
 q(panel+'button[data-language=ada]').click();
 await until(()=>rows.every(code),25000);
 const [given,result]=rows.map(code),why=text+'\n'+given+'\n'+result;
 if(verb){
   const input=given.match(/\bAssume\s+\[(x'*)\](?=\s|$)/);
   assert(input,'Expected exactly one input in '+why);
   // Native equality is an inference with a fresh unary formulator.
   // Its name can vary. Both sides must use the very same bound x.
   const equation=result.match(/\[\[([^\[\]]+)\[\]\]\[\1\[(x'*)\]\]:\[\1\[\2\]\]\]/);
   assert(equation&&equation[2]===input[1],'Expected reflexivity of the assumed input in '+why);
   const action=verb==='conclude'?/\bConclude\s+\[\[/:/\b(?:Compute|Prove)\s+\[\[/;
   assert(action.test(result),'Unexpected inference command in '+why)
 }else{
   assert(given.replace(/'/g,'').split(/\s+/).some((value,j,t)=>value===assumption&&t[j-1]==='Assume'),
     'A premise was split or changed in '+why)
 }
 q(panel+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog[open]'));
 assert(view.state.doc.toString()===source,'Reading the clauses rewrote the manuscript')
}
return {identityForms:identities.length,guards:guards.length,formal:true}
