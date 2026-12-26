// Run with tools/preview_test.py on public/editor/index.html in a fresh profile.
// Publication can be interrupted before an archive exists. The preview still
// counts public names, including both explicit and implicit declarations.
for(const name of ['reader-model','python-export']){
  const script=document.createElement('script');
  script.src='../assets/'+name+'.js';
  await new Promise((resolve,reject)=>{
    script.onload=resolve;
    script.onerror=reject;
    document.head.append(script)
  });
}
const title='Theory 1 (Counting).';
const mixed=[
  'Formulators 1.1. a, P().',
  'Axiom 1.2. P(a).',
  'Axiom 1.3. R(t).',
  'Axiom 1.4. For any x, if R(x) then S(x).',
  'Axiom-Definition 1.5. Let h() be such that for any u, P(h(u)).',
  'Theorem-Definition 1.6. Twice(x) = P(x).',
  'Introduce Twice(x) = P(x). QED.',
  'Theorem 1.7. For any Q(), x, if Q(x) then Q(x).',
  'Let Q(), x be such that Q(x). Conclude Q(x). QED.'
];
const results=[];
async function verify(lines,expected){
  const model=await adaReadingModel([title,...lines].join('\n'),[]);
  const report=await adaCheckPythonEdition(model,{});
  const values=[report.formulators,report.theoremFormulators,model.counts.axioms,
    model.counts.theorems,report.confirmed,report.complete];
  if(values.some((value,i)=>value!==expected[i]))
    throw Error('Unexpected publication totals '+JSON.stringify(values)+' for '+lines.join(' '));
  results.push(values);
}
await verify(mixed,[6,1,4,2,2,true]);
await verify(mixed.slice(0,-1),[6,1,4,2,1,false]);
await verify(['Formulators 1.1. z.'],[1,0,0,0,0,true]);
await verify([
  'Theorem 1.1. For any p, P(), we have P(p) ⇒ P(p).',
  'Let p, P() be arbitrary. Assume P(p). Conclude P(p). We have shown that if P(p) then P(p). We have shown that for any p, P(), we have (P(p) implies P(p)). QED.'
],[0,0,0,1,1,true]);
return results;
