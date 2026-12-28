import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

function reader(asset){
  const js=readFileSync(new URL('../public/assets/'+asset+'.js',import.meta.url),'utf8');
  const html=JSON.parse(js.match(/^  const template=(.*);$/m)[1]);
  const ctx={addEventListener(){},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
  ctx.window=ctx;
  for(const [,attrs,body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
    if(!attrs.includes('text/plain'))runInNewContext(body,ctx);
  return raw=>ctx.readPublication({raw,ancestors:[]},ctx.ADAEditorModules)
}
const display=reader('reader-display'),verify=reader('reader-model');
function file(source,options={}){
  const displays={enabled:true,templateSyntax:'latex',entries:[],logicConvention:1,...options};
  return '// @displays v1 '+JSON.stringify(displays)+'\nTheory 1 (Logic).\n'+source
}
const strip=s=>s.replace(/\\(?:,|left|right)|[{}\s]/g,'')
  .replaceAll('\\Rightarrow','⇒').replaceAll('\\Leftrightarrow','⇔')
  .replaceAll('\\forall','∀').replaceAll('\\exists','∃')
  .replaceAll('\\lor','∨').replaceAll('\\land','∧').replaceAll('\\neg','¬');
function content(model,kind='paragraph'){
  return Array.from(model.blocks).filter(b=>b.kind===kind).map(b=>strip(b.runs.map(p=>p.tex??p.text??'').join('')))
}
const examples=[
  ['∀(x)(P(x) ⇒ Q(x))','For any x, if P(x) then Q(x)'],
  ['∃(x)(P(x) ∧ Q(x))','There is some x such that P(x) and Q(x)'],
  ['For any x, we have P(x) ⇒ Q(x)','For any x, if P(x) then Q(x)'],
  // Only the groups enclosing the complete symbolic span disappear.
  ['For any x, if P(x) then (for any y, if Q(y) then P(y))','For any x, if P(x) then ∀y(Q(y) ⇒ P(y))'],
  ['For any x, P(x) iff for any y, if Q(y) then P(y)','For any x, P(x) iff ∀y(Q(y) ⇒ P(y))'],
  ['If (((for any y, if P(y) then Q(y)))) then Q(a)','If ∀y(P(y) ⇒ Q(y)) then Q(a)'],
  ['If P(a) then if Q(a) then P(a)','If P(a) then Q(a) ⇒ P(a)'],
  ['If P(a) then Q(a) implies P(a)','If P(a) then Q(a) ⇒ P(a)'],
  ['If (if if Q(t) then P(t) then P(a)) then P(a)','If (Q(t) ⇒ P(t)) ⇒ P(a) then P(a)'],
  ['If ((P(x) or Q(x)) and (R(x) or S(x))) then P(a)','If (P(x) ∨ Q(x)) ∧ (R(x) ∨ S(x)) then P(a)'],
  ['It is false that P(x) and Q(x)','It is false that P(x) ∧ Q(x)'],
  ['It is false that (P(x) or Q(x))','It is false that P(x) ∨ Q(x)'],
  ['If (it is false that P(a) and Q(a)) then Q(t)','If ¬(P(a) ∧ Q(a)) then Q(t)'],
  ['If (P(a) implies Q(a)) then (Q(a) is false implies P(a) is false)','If P(a) ⇒ Q(a) then ¬(Q(a)) ⇒ ¬(P(a))'],
  ['If (for any x, y, if R(x,y), P(x) then Q(y)) then P(a)','If ∀x,y(R(x,y) ∧ P(x) ⇒ Q(y)) then P(a)'],
  ['P(a) ⇔ (there exists x such that Q(x) or P(x))','P(a) iff ∃x(Q(x) ∨ P(x))'],
  ['P(a) ∨ Q(a)','P(a) or Q(a)'],
  ['H(x, (if P(a) then Q(b)))','H(x, (P(a) ⇒ Q(b)))'],
  ['If P(a) then for some x we have P(x) and (for any y, Q(y))','If P(a) then for some x we have P(x) and ∀y Q(y)'],
  ['For any x, if (for any t, P(t) iff Q(t)), Q(x) then P(x)','For any x, if ∀t(P(t) ⇔ Q(t)), Q(x) then P(x)'],
  ['If ∀(x)(P(x) ⇒ Q(x)) then ∃(y)(P(y) ∧ Q(y))','If ∀x(P(x) ⇒ Q(x)) then ∃y(P(y) ∧ Q(y))'],
  ['If (there does not exist y such that P(y)) then Q(x)','If ¬∃y P(y) then Q(x)'],
  ['∀(x)(∃(z)(R(x,z) ∧ Q(x)))','For any x, ∃z(R(x,z) ∧ Q(x))']
];

for(const renderAll of [false,true])test('outer wording and scoped operands, LaTeX for expressions '+renderAll,async()=>{
  const raw=file(examples.map(([body],i)=>'Theorem 1.'+(i+1)+'. '+body+'.').join('\n'),{renderAll});
  const book=await display(raw);
  const statements=content(book);
  assert.equal(statements.length,examples.length);
  for(const [i,[input,expected]] of examples.entries())
    assert.equal(statements[i],strip('Theorem 1.'+(i+1)+'. '+expected+'.'),input);
  const original=await verify(raw);
  assert.equal(JSON.stringify(book.verification),JSON.stringify(original.verification));
  assert.equal(JSON.stringify(book.rows),JSON.stringify(original.rows))
});

test('proof commands and local references keep their source addresses',async()=>{
  const source=['Theorem 1.1 (if and only if). If (for any y, P(y)) then P(a).',
    '[1.1.1] Assume we are given (for any y, P(y)). Conclude by [1.1.1] with a: P(a). We have shown that if (for any x, P(x)) then P(a). QED.',
    '# For any y, if P(y) then Q(y).'].join('\n');
  const book=await display(file(source));
  const proof=content(book,'proof')[0];
  assert.ok(content(book)[0].includes('(ifandonlyif)'));
  assert.match(proof,/given∀yP\(y\)\./);
  assert.match(proof,/Wehaveshownthatif∀xP\(x\)thenP\(a\)/);
  assert.match(proof,/ConcludebyStep1witha:P\(a\)/);
  assert.equal(content(book,'comment').at(-1),'Foranyy,ifP(y)thenQ(y).');
  assert.deepEqual(content(await display(file(source,{logicConvention:9}))),content(await verify(file(source))))
});

test('an explicitly declared lattice operator and formulator templates stay intact',async()=>{
  const raw=file(['Formulators 1.1. A, B, () ∧ (), F(), R(), S().',
    'Theorem 1.2. A ∧ B.',
    'Theorem 1.3. F((R(A) implies S(B))) iff (for any y, if R(y) then S(y)).',
    'Theorem 1.4. F(for any y, if R(y) then S(y)).'
  ].join('\n'),{renderAll:true,entries:[
    {theory:'1',token:'[] ∧ []',tex:'$#1 \\cap #2$'},
    {theory:'1',token:'F[]',tex:'$\\Phi(#1)$'},
    {theory:'1',token:'R[]',tex:'$\\rho(#1)$'}
  ]});
  const [,lattice,applied,quantified]=content(await display(raw));
  assert.equal(lattice,'Theorem1.2.A\\capB.');
  assert.equal(applied,'Theorem1.3.\\Phi((\\rho(A)⇒S(B)))iff∀y(\\rho(y)⇒S(y)).');
  assert.equal(quantified,'Theorem1.4.\\Phi(∀y(\\rho(y)⇒S(y))).')
});
