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
const wordingKey=runInNewContext(readFileSync(new URL('../tools/writer_profiles.js',import.meta.url),'utf8')+'\nleoWordingKey');
function file(source,options={}){
  const displays={enabled:true,templateSyntax:'latex',entries:[],logicConvention:1,...options};
  return '// @displays v1 '+JSON.stringify(displays)+'\nTheory 1 (Logic).\n'+source
}
// In these examples the last theorem has a classic command proof. Its
// exact text selects that grammar independently of any confirmation hint.
function classicFile(source,options){
  if(options.writer!=='leo')return file(source,options);
  const raw=source.slice(source.lastIndexOf('\nTheorem ')+1);
  assert.ok(raw.startsWith('Theorem ')&&raw.endsWith('QED.'));
  return file(source,{...options,commandProofs:[wordingKey({raw})]})
}
const strip=s=>s.replace(/\\(?:,|left|right)|[{}\s]/g,'')
  .replaceAll('\\Rightarrow','⇒').replaceAll('\\Leftrightarrow','⇔')
  .replaceAll('\\forall','∀').replaceAll('\\exists','∃')
  .replaceAll('\\lor','∨').replaceAll('\\land','∧').replaceAll('\\neg','¬');
function content(model,kind='paragraph'){
  return Array.from(model.blocks).filter(b=>b.kind===kind).map(b=>strip(b.runs.map(p=>p.tex??p.text??'').join('')))
}
const examples=[
  ['If (Truth implies true) then Truth','If \\mathrm{Truth} ⇒ \\top then Truth'],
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
  ['If (P(a) implies Q(a)) then (Q(a) is false implies P(a) is false)','If P(a) ⇒ Q(a) then ¬Q(a) ⇒ ¬P(a)'],
  ['If (it is not true that ((R(f(a),b)))) then P(t)','If ¬R(f(a),b) then P(t)'],
  ['If (¬(P(a)) and ¬(¬(Q(t)))) then P(a)','If ¬P(a) ∧ ¬¬Q(t) then P(a)'],
  ['If (it is false that for any x, y, R(x,y)) then P(t)','If ¬∀x,y(R(x,y)) then P(t)'],
  ['If (X(x) is false or Y(y) is false) then (X(x) and Y(y)) is false',
   'If ¬X(x) ∨ ¬Y(y) then (X(x) ∧ Y(y)) is false'],
  ['If ((P(a) or Q(a)) is false) then P(a)','If ¬(P(a) ∨ Q(a)) then P(a)'],
  ['If (it is false that if P(a) then Q(a)) then Q(t)','If ¬(P(a) ⇒ Q(a)) then Q(t)'],
  ['If (¬(P(x) ⇔ Q(x))) then R(x)','If ¬(P(x) ⇔ Q(x)) then R(x)'],
  ['If (for any x, y, if R(x,y), P(x) then Q(y)) then P(a)','If ∀x,y(R(x,y) ∧ P(x) ⇒ Q(y)) then P(a)'],
  ['P(a) ⇔ (there exists x such that Q(x) or P(x))','P(a) iff ∃x(Q(x) ∨ P(x))'],
  ['P(a) ∨ Q(a)','P(a) or Q(a)'],
  ['H(x, (if P(a) then Q(b)))','H(x, (P(a) ⇒ Q(b)))'],
  ['If P(a) then for some x we have P(x) and (for any y, Q(y))','If P(a) then for some x we have P(x) and ∀y(Q(y))'],
  ['For any x, if (for any t, P(t) iff Q(t)), Q(x) then P(x)','For any x, if ∀t(P(t) ⇔ Q(t)), Q(x) then P(x)'],
  ['If ∀(x)(P(x) ⇒ Q(x)) then ∃(y)(P(y) ∧ Q(y))','If ∀x(P(x) ⇒ Q(x)) then ∃y(P(y) ∧ Q(y))'],
  ['If (there does not exist y such that P(y)) then Q(x)','If ¬∃y(P(y)) then Q(x)'],
  ['∀(x)(∃(z)(R(x,z) ∧ Q(x)))','For any x, ∃z(R(x,z) ∧ Q(x))']
];
const higher=[
  ['If (for any P(), if P(a) then P(b)) then (for any y, if A(y) then B(y))',
   'If (for any P(), if P(a) then P(b)) then ∀y(A(y) ⇒ B(y))'],
  ['A(a) iff (for any x, X(), we have X(x) is false or X(x))',
   'A(a) iff (for any x, X(), we have X(x) is false or X(x))'],
  ['A(a) iff (for any x, y and P(), if P(x) then P(y))',
   'A(a) iff (for any x, y and P(), if P(x) then P(y))'],
  ['A(a) iff (there exists R(,) such that R(a,b) and R(b,a))',
   'A(a) iff (there exists R(,) such that R(a,b) and R(b,a))'],
  ['A(a) iff (there does not exist F() such that F(a) or F(b))',
   'A(a) iff (there does not exist F() such that F(a) or F(b))'],
  ['If (for any x, if (for any P(), if P(x) then (for any y, if P(y) then P(x))) then A(x)) then B(a)',
   'If ∀x((for any P(), if P(x) then ∀y(P(y) ⇒ P(x))) ⇒ A(x)) then B(a)'],
  ['For any p, q, we have ((p = q) iff (for any P(), we have (P(p) ⇔ P(q))))',
   'For any p, q, we have (p = q) ⇔ (for any P(), we have (P(p) iff P(q)))'],
  ['If (for any P(), P(a) ⇒ P(b)) then A(b)','If (for any P(), if P(a) then P(b)) then A(b)'],
  ['If (for any P(), we have (P(a) implies P(b))) then A(a)',
   'If (for any P(), (if P(a) then P(b))) then A(a)'],
  ['If (for any P(), we have (for any x, if P(x) then P(a))) then A(a)',
   'If (for any P(), we have ∀x(P(x) ⇒ P(a))) then A(a)'],
  ['If (there is some P() such that P(a) implies P(b)) then A(a)',
   'If (there is some P() such that if P(a) then P(b)) then A(a)'],
  ['If (for any x, if A(x) then (there is some P() such that P(x) and P(a))) then B(a)',
   'If ∀x(A(x) ⇒ (there is some P() such that P(x) and P(a))) then B(a)'],
  ['If (for any () ⋅ (), if a ⋅ b then b ⋅ a) then A(a)','If (for any () ⋅ (), if a ⋅ b then b ⋅ a) then A(a)'],
  ['If (for any P[], if P(a) then P(b)) then A(a)','If (for any P[], if P(a) then P(b)) then A(a)'],
];
const firstOnly=[
  ['If (for any P(), if P(a) then P(b)) then (for any y, if A(y) then B(y))',
   'If ∀P()(P(a) ⇒ P(b)) then ∀y(A(y) ⇒ B(y))'],
  ['A(a) iff (there exists R(,) such that R(a,b) and R(b,a))',
   'A(a) iff ∃R(,)(R(a,b) ∧ R(b,a))']
];

for(const logicConvention of [1,2,3])
for(const renderAll of [false,true])test('Convention '+logicConvention+' with LaTeX for expressions '+renderAll,async()=>{
  const cases=examples.concat(logicConvention>=2?higher:firstOnly);
  const raw=file(cases.map(([body],i)=>'Theorem 1.'+(i+1)+'. '+body+'.').join('\n'),{renderAll,logicConvention});
  const book=await display(raw);
  const statements=content(book);
  assert.equal(statements.length,cases.length);
  for(const [i,[input,expected]] of cases.entries())
    assert.equal(statements[i],strip('Theorem 1.'+(i+1)+'. '+expected+'.'),input);
  const original=await verify(raw);
  assert.equal(JSON.stringify(book.verification),JSON.stringify(original.verification));
  assert.equal(JSON.stringify(book.rows),JSON.stringify(original.rows))
});

for(const renderAll of [false,true])test('Convention 3 fits only the expression immediately after an outer colon, renderAll='+renderAll,async()=>{
  const cases=[
    ['# Note: $P(x)$, where x is fixed.',['P(x)']],
    ['# Note: {{P(x)}} and {{Q(y)}}.',['P(x)']],
    ['# No formula: this is a note.',[]],
    ['# Parenthesis (inside: $P(x)$) in prose.',[]],
    ['# Display: $$P(x)$$ then $Q(y)$.',[]],
    ['# Later: the expression $P(x)$ follows prose.',[]],
    ['# Now: $P(x)$ and $Q(y)$.',['P(x)']],
    ['# First: $P(x)$. Next: $Q(y)$.',['P(x)','Q(y)']],
    ['Axiom 1.1. Hence: P(x,y) and Q(y).',['P(x,y)']],
    ['Axiom 1.2. Hence: [x]:[x].',['[x]:[x]']],
    ['Theorem 1.3. If P(x) then P(x).',[]],
    ['[1.3.1] Assume P(x).',[]],
    ['# Proof note: $P(x)$ while $Q(x)$ is unknown.',['P(x)']],
    ['Conclude by [1.3.1]: P(x). QED.',['P(x). QED']]
  ];
  const source=cases.map(([line])=>line).join('\n');
  const baseline=await display(file(source,{logicConvention:2,renderAll}));
  const book=await display(file(source,{logicConvention:3,renderAll}));
  const text=run=>run.tex??run.text??'';
  const visible=model=>Array.from(model.blocks,b=>b.runs.map(text).join(''));
  assert.deepEqual(visible(book),visible(baseline));
  assert.deepEqual(book.verification,baseline.verification);
  assert.deepEqual(book.rows,baseline.rows);
  assert.ok(!baseline.blocks.some(b=>b.runs.some(r=>r.colon)));
  const blocks=book.blocks.filter(b=>b.kind!=='chapter');
  assert.equal(blocks.length,cases.length);
  for(const [i,[sourceLine,expected]] of cases.entries()){
    const {runs}=blocks[i],groups=[];
    for(const [j,run] of runs.entries()){
      if(!run.colon)continue;
      if(run.colon!==runs[j-1]?.colon)groups.push('');
      groups[groups.length-1]+=text(run)
    }
    // Adjacent punctuation may travel with an expression.
    assert.deepEqual(groups.map(s=>s.trim().replace(/[.,]$/,'')),expected,sourceLine);
    if(sourceLine.includes('$$'))assert.ok(runs.some(r=>r.block&&r.tex==='P(x)'),sourceLine)
  }
});

test('native negation uses the same grouping with no convention and custom predicates',async()=>{
  const raw=file(['Formulators 1.1. R(,), f(), x, y.',
    'Theorem 1.2. ¬(R(f(x),y)).',
    'Theorem 1.3. ¬(x = y).',
    'Theorem 1.4. ¬(R(x,y) ∨ R(y,x)).'
  ].join('\n'),{logicConvention:undefined,renderAll:true,entries:[
    {theory:'1',token:'R[][]',tex:'$\\rho(#1,#2)$'}
  ]});
  const book=await display(raw),original=await verify(raw);
  const [,applied,equality,compound]=content(book);
  assert.equal(applied,'Theorem1.2.¬\\rho(f(x),y).');
  assert.equal(equality,'Theorem1.3.¬(x=y).');
  assert.equal(compound,'Theorem1.4.¬(\\rho(x,y)∨\\rho(y,x)).');
  assert.equal(JSON.stringify(book.verification),JSON.stringify(original.verification));
  assert.equal(JSON.stringify(book.rows),JSON.stringify(original.rows))
});

test('symbolic negation groups the whole operand, including English predicates',async()=>{
  const cases=[
    ['¬(Kate feeds Dan)','¬(Kate feeds Dan)'],
    ['¬(Dan is a cat)','¬(Dan is a cat)'],
    ['¬(A)','¬A'],
    ['¬(P(p))','¬P(p)'],
    ['¬(¬(P(p)))','¬¬P(p)'],
    ['¬(A ∧ B)','¬(A ∧ B)'],
    ['¬(¬(A ∧ B))','¬¬(A ∧ B)'],
    ['¬(¬(Kate feeds Dan))','¬¬(Kate feeds Dan)'],
    ['¬(∀(x)(P(x) ∧ Q(x)))','¬∀x(P(x) ∧ Q(x))'],
    ['¬(∃(x)(P(x) ∧ Q(x)))','¬∃x(P(x) ∧ Q(x))'],
    ['¬(¬(P(p)) ∧ B)','¬(¬P(p) ∧ B)'],
    ['¬(∀(x)(P(x) ∧ Q(x)) ∧ B)','¬(∀x(P(x) ∧ Q(x)) ∧ B)'],
    ['¬(∃(x)(P(x) ∧ Q(x)) ∧ B)','¬(∃x(P(x) ∧ Q(x)) ∧ B)']
  ];
  const source=cases.map(([input],i)=>'Theorem 1.'+(i+1)+'. If ('+input+') then R(p).').join('\n');
  for(const options of [{logicConvention:undefined},{logicConvention:2},{writer:'leo'}]){
    const raw=file(source,{renderAll:true,groupedConjunction:true,...options});
    const book=await display(raw),statements=content(book);
    assert.equal(statements.length,cases.length);
    for(const [i,[input,expected]] of cases.entries()){
      const sentence='If'+strip(expected)+(options.writer?',':'')+'thenR(p).';
      assert.ok(statements[i].replaceAll('\\textrm','').endsWith(sentence),
        (options.writer||options.logicConvention||'native')+' '+input+' rendered as '+statements[i])
    }
    assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification))
  }
});

test('a negated quantifier on the left keeps the symbolic connective and its scope',async()=>{
  const left='¬(∃(x)(¬(R(x))))',right='∀(x)(R(x))';
  const cases=[
    ['If A then ('+left+' ⇔ '+right+')','If A then (¬∃x¬R(x)) ⇔ ∀x(R(x))'],
    ['If A then ('+left+' ⇒ '+right+')','If A then (¬∃x¬R(x)) ⇒ ∀x(R(x))'],
    ['If A then (¬(∀(x)(R(x))) ⇒ ∃(x)(¬(R(x))))','If A then (¬∀x(R(x))) ⇒ ∃x¬R(x)'],
    ['If A then (Q(a) ⇒ '+left+')','If A then Q(a) ⇒ ¬∃x¬R(x)'],
    ['If (∀(x)(∃(y)(P(x,y)))) then (∃(x)(R(x)))','If ∀x∃y(P(x,y)) then ∃x(R(x))'],
    // A leading negation or quantifier does not span the whole conjunction.
    ['If (∀(x)(¬(R(x)) ∧ Q(x))) then (∃(x)(∀(y)(P(x,y)) ∧ R(x)))',
      'If ∀x(¬R(x) ∧ Q(x)) then ∃x(∀y(P(x,y)) ∧ R(x))']
  ];
  const source=cases.map(([input],i)=>'Theorem 1.'+(i+1)+'. '+input+'.').join('\n');
  for(const options of [{logicConvention:undefined},{logicConvention:2},{writer:'leo'}]){
    const raw=file(source,{renderAll:true,...options}),statements=content(await display(raw));
    for(const [i,[input,expected]] of cases.entries()){
      const sentence=options.writer?expected.replace(' then',', then'):expected;
      assert.ok(statements[i].endsWith(strip(sentence+'.')),input+' rendered as '+statements[i])
    }
  }
});

for(const renderAll of [false,true])test('Leo groups the same quantified formulas in a theorem and written proof, renderAll='+renderAll,async()=>{
  const left='¬(∃(x)(¬(R(x))))',right='∀(x)(R(x))',equivalence=left+' ⇔ '+right;
  const source=[
    'Theorem 1.1. For any R(), if ('+equivalence+') then ('+equivalence+').',
    'Let R() be arbitrary. [1.1.2] Assume '+equivalence+'. \\+ Assume '+left+'. '+
    'Conclude by the forward direction of [1.1.2]: '+right+'. '+
    '\\- [1.1.5] We have shown '+left+' ⇒ '+right+'. Conclude as in [1.1.2]: '+equivalence+'. QED.'
  ].join('\n');
  const raw=file(source,{writer:'leo',renderAll}),book=await display(raw);
  const statement=content(book)[0],proof=content(book,'proof').join('');
  const iff='(¬∃x¬R(x))⇔∀x(R(x))';
  assert.ok(statement.includes('If'+iff+',then'+iff+'.'),statement);
  assert.ok(proof.includes('Assume'+iff+'.'),proof);
  assert.ok(proof.includes('Wehaveshown(¬∃x¬R(x))⇒∀x(R(x)).'),proof);
  assert.ok(proof.includes('ConcludeasinAssumption1:'+iff+'.'),proof);
  assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification))
});

test('the local list of declarations survives implicit premise display',async()=>{
  const source='Theorem 1.1. If (for any P(), x, if P(a) and P(b) then P(x)) then A(a).';
  const options={logicConvention:2,implicitPremises:[{theory:'1',enabled:true,exceptTokens:[]}]};
  assert.equal(content(await display(file(source,options)))[0],strip(source))
});

test('proof commands and local references keep their source addresses',async()=>{
  const source=['Theorem 1.1 (if and only if). If (for any y, P(y)) then P(a).',
    '[1.1.1] Assume we are given (for any y, P(y)). Conclude by [1.1.1] with a: P(a). We have shown that if (for any x, P(x)) then P(a). QED.',
    '# For any y, if P(y) then Q(y).'].join('\n');
  const book=await display(file(source));
  const proof=content(book,'proof')[0];
  assert.ok(content(book)[0].includes('(ifandonlyif)'));
  assert.match(proof,/given∀y\(P\(y\)\)\./);
  assert.match(proof,/Wehaveshownthatif∀x\(P\(x\)\)thenP\(a\)/);
  assert.match(proof,/ConcludebyAssumption1witha:P\(a\)/);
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

for(const renderAll of [false,true])test('Leo preserves scopes and joins outer premises, renderAll='+renderAll,async()=>{
  const cases=[
    ['If (X(x) is false or Y(y) is false) then (X(x) and Y(y)) is false',
      'If ¬X(x) ∨ ¬Y(y), then ¬(X(x) ∧ Y(y))'],
    ['If (P(a) is false) is false then ((X(x) iff Y(y)) is false) is false',
      'If ¬¬P(a), then ¬¬(X(x) ⇔ Y(y))'],
    ['P(x) iff Q(x) is false','P(x) iff ¬Q(x)'],
    ['(P(x) iff Q(x)) is false','¬(P(x) ⇔ Q(x))'],
    ['¬(¬(P(x) ∨ Q(x))) ⇒ ¬(R(x))','If ¬¬(P(x) ∨ Q(x)), then ¬R(x)'],
    ['If ¬(∀(x)(P(x) ⇒ Q(x))) then Q(a)','If ¬∀x(P(x) ⇒ Q(x)), then Q(a)'],
    ['For any x, y, if F(x,y), R(x), S(y) then T(x,y)',
      'If F(x,y), R(x), and S(y), then T(x,y)'],
    ['If P(x), then Q(x)','If P(x), then Q(x)'],
    ['If (for any P(), if P(a) then P(b)) then A(b)', 'If ∀P()(P(a) ⇒ P(b)), then A(b)'],
    ['If (there is some R(,) such that R(x,y) and R(y,x)) then B(x)', 'If ∃R(,)(R(x,y) ∧ R(y,x)), then B(x)'],
    ['If (for any x, P(), if P(x) then P(a)) then A(a)', 'If ∀x,P()(P(x) ⇒ P(a)), then A(a)'],
    ['If P(x) is false, Q(x) then R(x)','If ¬P(x) and Q(x), then R(x)']
  ];
  const raw=file(cases.map(([body],i)=>'Theorem 1.'+(i+1)+'. '+body+'.').join('\n'),{writer:'leo',renderAll});
  const book=await display(raw),statements=content(book),original=await verify(raw);
  for(const [i,[input,expected]] of cases.entries())
    assert.equal(statements[i],strip('Theorem '+(i+1)+'. '+expected+'.'),input);
  assert.equal(JSON.stringify(book.verification),JSON.stringify(original.verification));
  // Leo suppresses the theory prefix, while addresses and statements
  // used for verification stay identical to the full reading.
  const projected=original.rows.map((row,i)=>({...row,visible:i?String(i):''}));
  assert.equal(JSON.stringify(book.rows),JSON.stringify(projected))
});

test('Leo abbreviates only the exact optional unique witness pattern',async()=>{
  const source=[
    'If ∃(x)(R(x)), ∀(x)(∀(y)((R(x) ∧ R(y)) ⇒ (x = y))) then ∃(x)(R(x) ∧ ∀(y)(R(y) ⇒ (y = x)))',
    'If (there is some x such that R(x) and (for any y, we have (R(y) implies y = x))) then A(a)',
    'If ∃(x)(R(x) ∧ ∀(y)(Q(y) ⇒ (y = x))) then A(a)',
    'If ∃(x)(R(x) ∧ ∀(y)(R(y) ⇒ (x = y))) then A(a)',
    'If ∃(x)(R(x,y) ∧ ∀(y)(R(y,y) ⇒ (y = x))) then A(a)',
    'If ∃(x)(R(x) ∧ ∀(y)(R(y) ⇒ (y = x)) ∧ S(x)) then A(a)'
  ].map((body,i)=>'Theorem 1.'+(i+1)+'. '+body+'.').join('\n');
  const written=async options=>content(await display(file(source,{writer:'leo',...options})));
  const [pair,english,...others]=await written({uniqueExistence:true});
  assert.equal(pair,strip('Theorem 1. If ∃x(R(x)) and ∀x∀y((R(x)∧R(y))⇒(x=y)), then ∃!x(R(x)).'));
  assert.equal(english,strip('Theorem 2. If ∃!x(R(x)), then A(a).'));
  assert.ok(others.every(s=>!s.includes('∃!')));
  assert.ok((await written({uniqueExistence:false})).every(s=>!s.includes('∃!')))
});

test('Iris writes a symbolic outer formula and keeps non-nullary declarations verbal',async()=>{
  const book=await display(file([
    'Theorem 1.1. For any x, if P(x) then Q(x).',
    'Theorem 1.2. For any P(), if P(x) then Q(x).'
  ].join('\n'),{writer:'iris'}));
  assert.deepEqual(content(book),[
    strip('Theorem 1.1. ∀x(P(x) ⇒ Q(x)).'),
    strip('Theorem 1.2. For any P(), if P(x) then Q(x).')
  ])
});

test('matching bound names cannot capture free, protected, shadowed or ambiguous names',()=>{
  const js=readFileSync(new URL('../tools/logic_convention.js',import.meta.url),'utf8');
  const align=runInNewContext(js+'\nwriterBoundSpelling');
  const shown='for any t, if t = a then X(t)',closing='if X(a) then (for any z, z = a implies X(z))';
  assert.equal(align(shown,closing),'if X(a) then (for any t, t = a implies X(t))');
  assert.equal(align(shown,closing,new Set(['t'])),closing);
  assert.equal(align('∀(q)(P(q))','Q(z) iff ∀(z)(P(z))'),'Q(z) iff ∀(q)(P(q))');
  assert.equal(align('∀(q)(P(q))','Q(q) iff ∀(z)(P(z))'),'Q(q) iff ∀(z)(P(z))');
  assert.equal(align('∀(q)(P(q)) and ∀(t)(P(t))','∀(z)(P(z))'),'∀(z)(P(z))');
  assert.equal(align('∀(q)(R(q,q₁))','∀(z)(R(z,z₁))'),'∀(z)(R(z,z₁))');
  assert.equal(align('∀(q)(∃(z)(R(q,z)))','∀(x)(∃(z)(R(x,z)))'),'∀(x)(∃(z)(R(x,z)))')
});

const writerText=model=>model.blocks.flatMap(b=>Array.from(b.runs||[],r=>r.text??r.tex??(r.break?'\n':''))).join('');
test('Leo lists each source once when hiding simultaneous specialisations, keeping first links and results',async()=>{
  const source=[
    'Axiom 1.1 (first member). For any x, we have P(x).',
    'Axiom 1.2 (second member). For any x, we have Q(x).',
    'Axiom 1.3 (pair inclusion). For any x, we have R(x).',
    'Theorem 1.4. For any j, k, we have R(j) and R(k).',
    'Let j, k be arbitrary. Conclude by second member with j and by first member with j and by second member with k and by first member with k: Q(j), P(j), Q(k), P(k). '+
      'Conclude by pair inclusion with j and by pair inclusion with k: R(j), R(k). QED.'
  ].join('\n');
  const read=showSpecialisations=>display(file(source,{writer:'leo',showSpecialisations,showPartNumbers:false}));
  const full=await read(true),compact=await read(false);
  const links=doc=>Array.from(doc.blocks).flatMap(b=>b.runs||[]).filter(r=>r.link&&!r.text.startsWith('Axiom'))
    .map(r=>[r.link,r.text]);
  const all=links(full);
  assert.equal(all.length,6);
  assert.deepEqual(links(compact),[all[0],all[1],all[4]]);
  assert.match(writerText(compact),/By second member and first member, we obtain Q\(j\), P\(j\), Q\(k\), P\(k\)\./);
  assert.match(writerText(compact),/By pair inclusion, we obtain R\(j\), R\(k\)\./);
  assert.match(writerText(full),/By pair inclusion with j and pair inclusion with k/);
  assert.equal(JSON.stringify(full.verification),JSON.stringify(compact.verification));

  // Manual proofs keep "Conclude by" and the colon. Removing inputs must
  // neither consume the conjunction nor leave the same source repeated.
  const manual=source.replace('Let j, k be arbitrary.','Let j, k be arbitrary. \\+ Assume nothing.')
    .replace('R(j), R(k). QED.','R(j), R(k). \\- We have shown that R(j) and R(k). QED.');
  const literal=showSpecialisations=>display(file(manual,
    {writer:'leo',applyCitationSettings:true,showSpecialisations,showPartNumbers:false}));
  const long=await literal(true),short=await literal(false);
  assert.match(writerText(short),/Conclude by second member and first member: Q\(j\), P\(j\), Q\(k\), P\(k\)\./);
  assert.match(writerText(short),/Conclude by pair inclusion: R\(j\), R\(k\)\./);
  assert.match(writerText(long),/Conclude by pair inclusion with j and by pair inclusion with k:/);
  assert.deepEqual(links(short),links(compact));
  assert.equal(JSON.stringify(short.verification),JSON.stringify(long.verification));
});
test('Leo preserves distinct visible part numbers in a simultaneous citation',async()=>{
  const source=['Axiom 1.1 (pair rule). For any x, we have P(x) and Q(x).',
    'Theorem 1.2. For any j, k, we have P(j) and Q(k).',
    'Let j, k be arbitrary. Conclude by pair rule#1 with j and by pair rule#2 with k: P(j), Q(k). QED.'].join('\n');
  const read=async showPartNumbers=>writerText(await display(file(source,
    {writer:'leo',showSpecialisations:false,showPartNumbers})));
  assert.match(await read(true),/By pair rule#1 and pair rule#2, we obtain/);
  assert.match(await read(false),/By pair rule, we obtain/);
});
test('Leo hides the repeated we have in a manual closing step and preserves the same words in prose',async()=>{
  const source=['Theorem 1.1. If P(a) then P(a).',
    'Assume P(a). \\+ Assume nothing. Conclude P(a). \\- We have shown that we have P(a). Conclude P(a). QED.',
    '# We have shown that we have P(a).'].join('\n');
  const raw=file(source,{writer:'leo'}),book=await display(raw);
  assert.match(writerText(book),/We have shown that P\(a\)\. Conclude P\(a\)\./);
  assert.equal(writerText(book).match(/We have shown that we have P\(a\)\./g)?.length,1);
  assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification));
});
test('Leo reads both citation switches independently and preserves the proof',async()=>{
  const source=['Theorem 1.1. For any x, y, F() if x = y, F(x) then F(y).',
    '[1.1.1] Let x, y, F() be such that x = y, F(x). Conclude by [1.1.1]#4 with F(): F(y). QED.'].join('\n');
  const original=await verify(file(source,{writer:'leo'}));
  for(const showSpecialisations of [false,true])for(const showPartNumbers of [false,true]){
    const raw=file(source,{writer:'leo',showSpecialisations,showPartNumbers,
      manualReading:{showSpecialisations:!showSpecialisations,showPartNumbers:!showPartNumbers}});
    const book=await display(raw);
    const expected='ByAssumption1'+(showPartNumbers?'#1':'')+(showSpecialisations?'withF()':'')+',weobtainF(y).';
    const visible=strip(writerText(book));
    assert.ok(visible.includes(expected),visible);
    assert.equal(JSON.stringify(book.verification),JSON.stringify(original.verification));
  }
});
test('Manually indented Leo steps follow the applied citation switches without changing references or proofs',async()=>{
  const source=['Theorem 1.1. For any x, y, F() if x = y, F(x) then F(y).',
    '\\+ [1.1.1] Let x, y, F() be such that x = y, F(x). Conclude by [1.1.1]#4 with F(): F(y). \\- QED.'].join('\n');
  const legacy={writer:'leo',showSpecialisations:false,showPartNumbers:false};
  const original=await display(file(source,legacy));
  const links=doc=>doc.blocks.flatMap(b=>b.runs||[]).filter(r=>r.link&&r.text.startsWith('Assumption')).map(r=>r.link);
  assert.match(strip(writerText(original)),/ConcludebyAssumption1#4withF\(\):F\(y\)\./);
  assert.equal(links(original).length,1);
  for(const showSpecialisations of [false,true])for(const showPartNumbers of [false,true]){
    const book=await display(file(source,{writer:'leo',applyCitationSettings:true,showSpecialisations,showPartNumbers}));
    const expected='ConcludebyAssumption1'+(showPartNumbers?'#4':'')+(showSpecialisations?'withF()':'')+':F(y).';
    const visible=strip(writerText(book));
    assert.ok(visible.includes(expected),visible);
    assert.deepEqual(links(book),links(original));
    assert.equal(JSON.stringify(book.verification),JSON.stringify(original.verification));
  }
});
function proofHint(source,confirmed){
  let sum=5381;
  const lines=('Theory 1 (Logic).\n'+source).split('\n');
  for(const line of lines)for(const c of (line+'\n').split(''))sum=Math.imul(sum,33)^c.charCodeAt(0);
  return {source:lines.length.toString(36)+'.'+(sum>>>0).toString(36),confirmed}
}
test('character choice changes classic proof phrases independently of manuscript and checker',async()=>{
  const source=['# Assume the theorem. Conclude by citation.',
    'Theorem 1.1. For any x, if P(x) then P(x).','Assume P(x). Conclude P(x). QED.'].join('\n');
  const original=await verify(file(source));
  for(const [writer,phrase] of [['leo','Suppose that '],['jake','Suppose '],['tess','Supposons que ']]){
    const saved=classicFile(source,{writer});
    const book=await display(saved),prose=writerText(book);
    assert.ok(prose.includes(phrase),prose);
    assert.match(prose,/Assume the theorem\. Conclude by citation\./);
    for(const model of [book,await verify(saved)])
      assert.equal(JSON.stringify(model.verification),JSON.stringify(original.verification));
  }
});
test('Leo removes only a confirmed, unmarked, exact closing recap in a classic proof',async()=>{
  const source=['Theorem 1.1. For any x, if P(x) then P(x).',
    'Let x be such that P(x). Conclude P(x). We have shown that for any x, if P(x) then P(x). QED.'].join('\n');
  const options={writer:'leo',writerProofs:proofHint(source,['1.1'])};
  const prose=writerText(await display(classicFile(source,options)));
  assert.doesNotMatch(prose,/This shows that|We have shown/);
  assert.match(prose,/Thus .*QED/);
  for(const altered of [source.replace('Conclude P','Conclude  P'),source.replace('We have','[1.1.3] We have')])
    assert.match(writerText(await display(classicFile(altered,options))),/This shows that/);
  const different=source.replace('then P(x). QED','then Q(x). QED');
  assert.match(writerText(await display(classicFile(different,{...options,writerProofs:proofHint(different,['1.1'])}))),/This shows that/)
});
test('Leo keeps an authored conclusion at its written depth, even with a stale classic proof key',async()=>{
  const claim='for any x, if P(x) then P(x)';
  const source='Theorem 1.1. For any x, if P(x) then P(x).\n'+
    'Let x be such that P(x). Conclude P(x). We have shown that '+claim+'. QED.';
  const options={writer:'leo',writerProofs:proofHint(source,['1.1'])};
  const classic=await verify(classicFile(source,options));
  assert.ok(classic.verification.lines.includes('QED !shown '+claim));
  const reference=await verify(file(source,{writer:'leo'}));
  assert.ok(reference.verification.lines.includes('Conclude '+claim));
  const stale=wordingKey({raw:source.replace('Conclude P','Conclude  P')});
  for(const raw of [file(source,options),file(source,{...options,commandProofs:[stale]})]){
    const book=await display(raw);
    assert.ok(writerText(book).includes('We have shown that '+claim+'.'));
    for(const model of [book,await verify(raw)])
      assert.equal(JSON.stringify(model.verification),JSON.stringify(reference.verification));
  }
});
test('Leo preserves citation identity and only abbreviates a matching witness',async()=>{
  const source=['Theorem 1.1. For any X(), if (there exists x such that X(x)) then (there exists x such that X(x)).',
    '[1.1.1] Assume there exists x such that X(x). Conclude by [1.1.1], calling the witness w: w and X(w). QED.'].join('\n');
  const prose=writerText(await display(file(source,{writer:'leo'})));
  assert.match(prose,/By Assumption 1, we may choose w such that/);
  const other=source.replace('w and X(w)','u and X(u)');
  assert.doesNotMatch(writerText(await display(file(other,{writer:'leo'}))),/we may choose/);
});
test('Leo keeps a quantified equivalence in an assumption distinct from a definition',async()=>{
  const source='Theorem 1.1. Truth.\nAssume for any x, P(x) iff Q(x). Conclude Truth. QED.';
  const prose=writerText(await display(file(source,{writer:'leo',implicitPremises:[{theory:'1',enabled:true,exceptTokens:[]}]})));
  assert.doesNotMatch(prose,/We define/);
  assert.match(prose,/Suppose that for any/);
});

test('Leo names directions only when each cited implication can be matched in order',async()=>{
  const ab='Theorem 1.1 with p, q, P(), Q() keeping 5',ba='Theorem 1.2 with p, q, P(), Q() keeping 5';
  async function read(a,b){
    const source=['Theorem 1.1. For any x, y, X(), Y(), if X(x) then Y(y).',
      'Theorem 1.2. For any x, y, X(), Y(), if Y(y) then X(x).',
      'Theorem 1.3. For any p, q, P(), Q(), we have P(p) iff Q(q).',
      'Let p, q, P(), Q() be arbitrary. Conclude by '+a+' and by '+b+': P(p) iff Q(q). QED.'].join('\n');
    return writerText(await display(file(source,{writer:'leo',showSpecialisations:false,showPartNumbers:false,
      writerProofs:proofHint(source,['1.3'])})))
  }
  assert.match(await read(ab,ba),/forward implication follows from Theorem 1 and the reverse implication from Theorem 2/);
  const reverse=await read(ba,ab);
  assert.doesNotMatch(reverse,/forward implication follows/);
  assert.match(reverse,/Theorem 2 and Theorem 1/);
  assert.doesNotMatch(reverse,/keeping 5/);
});

test('a generated equivalence introduction fits both formulas, iff and the stop',async()=>{
  const source='Theorem 1.1. For any x, y, z, X(), Y(), Z(), ((X(x) or Y(y)) or Z(z)) iff (X(x) or (Y(y) or Z(z))).';
  for(const writer of ['leo','lisa']){
    const model=await display(file(source,{writer,renderAll:true,implicitPremises:[{theory:'1',enabled:true}]}));
    const runs=model.blocks.flatMap(b=>b.runs).filter(r=>r.colon);
    assert.equal(new Set(runs.map(r=>r.colon)).size,1);
    assert.equal(strip(runs.map(r=>r.tex??r.text).join('')),'(X(x)∨Y(y))∨Z(z)iffX(x)∨(Y(y)∨Z(z)).')
  }
});

test('Leo keeps variables in math mode when stating the law and introducing arbitrary inputs',async()=>{
  for(const names of ['x, X()', 'p, q, P(), Q()']){
    const source=['Theorem 1.1. For any '+names+', if Law of Excluded Middle then Truth.',
      'Let '+names+' be such that Law of Excluded Middle. Conclude Truth. QED.'].join('\n');
    const model=await display(file(source,{writer:'leo',renderAll:true,implicitPremises:[{theory:'1',enabled:true}],
      writerProofs:proofHint(source,['1.1'])}));
    const paragraphs=model.blocks.filter(b=>b.runs.some(p=>p.text?.includes('Law of Excluded Middle')));
    assert.equal(paragraphs.length,2);
    for(const b of paragraphs){
      for(const name of names.split(', '))assert.ok(b.runs.some(p=>p.tex===name),JSON.stringify(b.runs));
      assert.ok(!b.runs.some(p=>p.text?.includes(names)))
    }
  }
});

test('independent premises preserve assumption numbers and visible word boundaries',async()=>{
  const names='p, q, P(), Q()',law='Law of Excluded Middle';
  for(const [inputs,premise,expected] of [
    [names,law,'be arbitrary and assume the '+law],
    ['x, X()','false','be arbitrary and assume false'],
    ['p, P()','R(pp)','be arbitrary and assume R(pp)'],
    ['F()','F(y)','be such that F(y)'],
    ['x, y, P()','R(x)','be such that R(x)'],
    [names,law+', P(p)', 'be such that '+law+', P(p)']
  ]){
    const raw=phrase=>file('Theorem 1.1. Truth.\n[1.1.1] Let '+inputs+' '+phrase+
      '. \\+ Assume A. Conclude A. \\- Conclude Truth. QED.',{writer:'leo',renderAll:true});
    const old=raw('be such that '+premise),current=raw(expected);
    const lines=async source=>Array.from((await verify(source)).verification.lines);
    assert.deepEqual(await lines(current),await lines(old));
    for(const source of [old,current]){
      const book=await display(source);
      const text=book.blocks.filter(b=>b.kind==='proof').flatMap(b=>b.runs)
        .map(r=>r.tex??r.text??'').join('');
      assert.doesNotMatch(text,/\\textrm\{assume/);
      assert.ok(text.replace(/\\textrm\{([^{}]*)\}/g,'$1').includes('Let '+inputs+' '+expected+'.'),text)
    }
  }
});

test('Leo keeps cases in one paragraph and only elides recaps of matching visible deductions',async()=>{
  const source=['# We have shown that if P(a) then R(a).',
    'Theorem 1.1. If P(a) or Q(a) then R(a).',
    'Assume P(a). Conclude R(a). We have shown that if P(a) then R(a). '+
    'Assume Q(a). Conclude R(a). We have shown that if Q(a) then R(a). Conclude R(a). QED.'].join('\n');
  const read=async text=>writerText(await display(classicFile(text,{writer:'leo',writerProofs:proofHint(text,['1.1'])})));
  const prose=await read(source);
  assert.match(prose,/We have shown that if P\(a\) then R\(a\)\./);
  assert.match(prose,/Thus R\(a\)\. For the next case, suppose that Q\(a\)\./);
  assert.doesNotMatch(prose,/This shows that/);
  assert.match(await read(source.replace('Conclude R(a)','Conclude S(a)')),/This shows that if P\(a\)/);
  assert.match(await read(source.replace('R(a). We have shown','R(a). [1.1.3] We have shown')),/This shows that if P\(a\)/)
});

test('Leo retains the first conclusion of a nested proof and drops its exact restatement',async()=>{
  const source=['Theorem 1.1. If P(a) then (Q(a) is false).',
    'Assume P(a). Assume Q(a). Conclude contradiction. We have shown Q(a) is false. '+
    'We have shown that if P(a) then Q(a) is false. QED.'].join('\n');
  const prose=writerText(await display(classicFile(source,{writer:'leo',writerProofs:proofHint(source,['1.1'])})));
  assert.doesNotMatch(prose,/This shows that|Hence if P/);
  assert.match(prose,/contradiction\. Hence .+\. QED/)
});

test('Leo numbers results within sections and carries those numbers into citations',async()=>{
  const source=[
    '# Section (One):','## Subsection (First):','Theorem 1.1. Truth.',
    '## Subsection (Second):','Theorem 1.2. Truth.',
    '# Section (Two):','## Subsection (Next):','Theorem 1.3. Truth.',
    'Conclude by Theorem 1.2: Truth. QED.'
  ].join('\n');
  const raw=file(source,{writer:'leo',showTheoryNumbers:true,numberSections:false,numberSubsections:true,nestItemNumbers:false});
  const model=await display(raw);
  const rows=Array.from(model.rows).filter(row=>row.cmd==='theorem');
  assert.deepEqual(rows.map(row=>row.visible),['1.1','1.2','2.1']);
  assert.deepEqual(rows.map(row=>row.stamp),['1.1','1.2','1.3']);
  assert.match(writerText(model),/By Theorem 1\.2, we obtain Truth/);
  assert.equal(JSON.stringify(model.verification),JSON.stringify((await verify(raw)).verification))
});

test('Leo marks universal scope even for premise-free results and symbolic implications',async()=>{
  const source=[
    'Theorem 1.1. For any p, q, r, P(), Q(), R(), we have ((P(p) ∧ Q(q)) ⇒ R(r)) ⇔ (P(p) ⇒ (Q(q) ⇒ R(r))).',
    'Theorem 1.2. For any p, q, r, s, P(), Q(), R(), S(), we have ((P(p) ∨ Q(q)) ∧ ((P(p) ⇒ R(r)) ∧ (Q(q) ⇒ S(s)))) ⇒ (R(r) ∨ S(s)).',
    'Theorem 1.3. For any x, X(), we have X(x).',
    'Theorem 1.4. For any x, y, X(), we have X(x).',
    'Theorem 1.5. For any x, X(), we have ∀(x)(X(x)).',
    'Theorem 1.6. For any x, if P(x) then Q(x).',
    '# For any x, X(), we have X(x).'
  ].join('\n');
  const raw=file(source,{writer:'leo',renderAll:true});
  const model=await display(raw),statements=content(model);
  for(const s of statements.slice(0,3))assert.match(s,/Thefollowingalwaysholds:/);
  assert.match(statements[0],/holds:\(P\(p\)∧Q\(q\)\)⇒R\(r\)iffP\(p\)⇒\(Q\(q\)⇒R\(r\)\)\./);
  assert.match(statements[1],/holds:if.*thenR\(r\)∨S\(s\)\./);
  for(const s of statements.slice(3,5))assert.match(s,/Forany/);
  assert.match(statements[5],/IfP\(x\),thenQ\(x\)/);
  assert.ok(content(model,'comment').some(s=>s.includes('Foranyx,X(),wehaveX(x).')));
  assert.equal(JSON.stringify(model.verification),JSON.stringify((await verify(raw)).verification))
});

test('the two symbolic operands of iff share one layout group without a colon',async()=>{
  const source=['Theorem 1.1. (P(p) and Q(q)) iff (R(r) or S(s)).',
    'Theorem 1.2. A(a) iff B(b).','# A(a) iff B(b).'].join('\n');
  const model=await display(file(source,{writer:'leo',renderAll:true}));
  for(const b of model.blocks.filter(b=>b.kind==='paragraph')){
    const runs=b.runs.filter(r=>r.colon);
    assert.equal(new Set(runs.map(r=>r.colon)).size,1);
    assert.equal(runs.filter(r=>r.tex).length,2);
    assert.ok(runs.some(r=>r.text?.trim()==='iff'));
    assert.equal(runs.at(-1).text,'.')
  }
  assert.ok(model.blocks.filter(b=>b.kind==='comment').every(b=>!b.runs.some(r=>r.colon)))
});

test('Leo inherits implicit inputs from the statement at both ends of a proof',async()=>{
  const names='a, b, F(), G()';
  const claim='Theorem 1.1. For any '+names+', we have (F(a) ⇔ G(b)) ⇒ (G(b) ⇔ F(a)).';
  const opening='Let '+names+' be arbitrary.';
  const argument='[1.1.2] Assume (F(a) implies G(b)) and (G(b) implies F(a)). Conclude G(b) iff F(a).';
  const recap='We have shown that for any '+names+', we have (((F(a) implies G(b)) and (G(b) implies F(a))) implies (G(b) iff F(a))). QED.';
  const read=async(source,writer='leo')=>{
    const raw=classicFile(source,{writer}),book=await display(raw);
    assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification));
    return content(book,'proof')
  };
  for(const separator of [' ','\n']){
    const source=claim+'\n'+[opening,argument,recap].join(separator);
    const proof=(await read(source)).join('');
    assert.match(proof,/^\(Assumption1\)Supposethat/);
    const book=await display(classicFile(source,{writer:'leo'}));
    assert.equal(Array.from(book.blocks).flatMap(b=>b.runs||[]).filter(r=>r.leoStart).length,1);
    assert.match(proof,/Hencethefollowingalwaysholds:/);
    assert.doesNotMatch(proof,/bearbitrary|forany|F\(\)|G\(\)/i);
    assert.match((await read(source,'anna')).join(''),/bearbitrary/);
    // A changed statement disables the closing shortcut. The next
    // assumption still supplies the opening list independently.
    const other=(await read(source.replace('F(a) ⇔ G(b)','∀(a)(F(a)) ⇔ G(b)'))).join('');
    assert.doesNotMatch(other,/bearbitrary/);
    assert.match(other,/foranya,b,F/);
    for(const altered of [source.replace(opening,'[1.1.1] '+opening),
        source.replace('Let a,','Let u,'),source.replaceAll('a, b,','a, b, u,'),
        source.replaceAll('a, b,','a, a, b,')]){
      assert.match((await read(altered)).join(''),/bearbitrary/,altered)
    }
  }
});

test('Leo closes nested arguments without repeating the visible derivation',async()=>{
  const source=[
    'Theorem 1.1 (transport). For any a, b, X(), if a = b then (X(a) iff X(b)).',
    'Theorem 1.2. For any p, q, we have ((p = q) iff (for any P(), we have (P(p) ⇔ P(q)))).',
    'Let p, q be arbitrary. Assume p = q. Let P() be arbitrary. '+
    'Conclude by transport with p, q, P(): P(p) iff P(q). '+
    'We have shown that for any P(), we have (P(p) iff P(q)). '+
    'We have shown that if p = q then (for any Q(), we have (Q(p) iff Q(q))). '+
    '[1.2.7] Assume for any P(), we have (P(p) iff P(q)). '+
    'Let F() be such that F(p). Conclude by [1.2.7] with F(): F(q). '+
    'We have shown p = q. We have shown that if (for any T(), we have (T(p) iff T(q))) then p = q. '+
    'Conclude p = q iff for any P(), we have (P(p) iff P(q)). '+
    'We have shown that for any p, q, we have (p = q iff for any P(), we have (P(p) iff P(q))). QED.'
  ].join('\n');
  const read=async(text,writer='leo',confirmed=true)=>{
    const raw=classicFile(text,{writer,renderAll:true,writerProofs:proofHint(text,confirmed?['1.2']:[])});
    const book=await display(raw);
    assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification));
    return content(book,'proof').join('')
  };
  const prose=await read(source);
  assert.match(prose,/LetP\(\)bearbitrary\.Bytransport,weobtainP\(p\)iffP\(q\)\.\(Assumption1\)Conversely,supposethat/);
  assert.match(prose,/ByAssumption1,weobtainF\(q\)\.Thisshowsthatp=q\.Thusp=qiff/);
  assert.doesNotMatch(prose,/Henceif|Hencethefollowing|ThisshowsthatP/);
  assert.match(await read(source,'anna'),/Wehaveshown/);
  assert.match(await read(source,'leo',false),/ThisshowsthatP/);
  for(const altered of [
    source.replace('Let P() be','Let W() be'),
    source.replace(': P(p) iff P(q)',': P(q) iff P(p)'),
    source.replace('We have shown that for any P()', '[1.2.5] We have shown that for any P()'),
    source.replace('. We have shown that for any P()', '.\nWe have shown that for any P()')
  ])assert.match(await read(altered),/ThisshowsthatP/,altered);
  // A different free variable, antecedent or arity really changes the result.
  for(const altered of [
    source.replace('Q(p) iff Q(q)','Q(p) iff Q(r)'),
    source.replace('if p = q then','if p = r then'),
    source.replace('for any Q()','for any Q(,)'),
    source.replace('Conclude p = q iff','Conclude by @4.6: p = q iff')
  ])assert.match(await read(altered),/Henceif/,altered)
});


test('Leo omits arbitrary inputs after excluded middle only when the next premise supplies them',async()=>{
  const names='p, q, P(), Q()',law='Law of Excluded Middle';
  const claim='Theorem 1.1. For any '+names+', if '+law+' then (P(p) ⇔ Q(q)).';
  const opening='[1.1.1] Let '+names+' be such that '+law+'.';
  const source=claim+'\n'+opening+' [1.1.2] Assume P(p) iff Q(q). Conclude by [1.1.2]#1: P(p) ⇒ Q(q). QED.';
  async function read(text,writer='leo',confirmed=true){
    const raw=file(text,{writer,renderAll:true,writerProofs:proofHint(text,confirmed?['1.1']:[])});
    const book=await display(raw);
    assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification));
    return content(book,'proof').join('')
  }
  const short='(Assumption1)AssumetheLawofExcludedMiddle.(Assumption2)Supposethat';
  const prose=await read(source);
  assert.ok(prose.includes(short+'P(p)iffQ(q).'),prose);
  assert.match(prose,/ByAssumption2/);
  assert.ok((await read(source.replace('P(p) iff Q(q)','P(p) ⇒ Q(q)'))).includes(short));
  for(const premise of ['P(p)','P(p) iff Q(p)','P(p,q) iff Q(q)','P(p) iff Q(qq)',
      'for any q, we have (P(p) iff Q(q))','∀(p,q)(P(p) iff Q(q))','∀(P())(P(p) iff Q(q))']){
    const full=await read(source.replace('P(p) iff Q(q)',premise));
    assert.ok(full.includes('Letp,q,P(),Q()bearbitraryandassumetheLawofExcludedMiddle.'),premise+' '+full)
  }
  for(const text of [source.replace(' [1.1.2] Assume','\n[1.1.2] Assume'),
      source.replace('For any p, q,','For any p, r,'),
      source.replace('then (P(p) ⇔ Q(q))','then P(p)')])
    assert.ok((await read(text)).includes(short),text);
  assert.match(await read(source.replace('Assume P(p)','Let P() be such that P(p)')),/Letp,q,P\(\),Q\(\)bearbitraryandassume/);
  assert.match(await read(source,'anna'),/Letp,q,P\(\),Q\(\)/);
  assert.ok((await read(source,'leo',false)).includes(short))
});

test('Leo recovers arbitrary inputs from the next assumption in the same proof scope',async()=>{
  async function read(steps,writer='leo'){
    const raw=file('Theorem 1.1. If H(a) then H(a).\n'+steps+' Conclude H(a). QED.',{writer,renderAll:true});
    const book=await display(raw);
    assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification));
    return content(book,'proof').join('')
  }
  const open='[1.1.1] Let x, P() be such that H(a). ';
  const short='(Assumption1)SupposethatH(a).';
  for(const next of ['Assume P(x).','Suppose that P(x).','Assume moreover, P(x).',
    'Let z be such that F(z) and P(x).',
    'Assume for any z, if F(z) then P(x).','\n[1.1.2] Assume P(x).']){
    const prose=await read(open+next);
    assert.ok(prose.includes(short),next+' '+prose);
    assert.ok(prose.includes('P(x)'),next+' '+prose)
  }
  const partial=await read('Let x, y, R(,) be such that F(x). Assume R(x,y).');
  assert.match(partial,/SupposethatF\(x\)\.SupposethatR\(x,y\)/);
  const nested=await read('Assume H(a). Let x, P() be arbitrary.\nAssume P(x).');
  assert.doesNotMatch(await read('Let x be arbitrary. Let y be arbitrary. Assume R(x,y).'),/bearbitrary/);
  assert.match(nested,/SupposethatH\(a\)\.SupposethatP\(x\)/);
  for(const next of ['Assume P(y).','Assume P(x,y).','Assume P(xx).','Assume F(x).',
    'Let x be such that P(x).','Assume for any x, we have P(x).','Assume ∃(P())(P(x)).',
    'Assume P(), P(x).','Conclude H(a). Assume P(x).','Assume H(a). Assume P(x).',
    'Now assume P(x).']){
    const prose=await read(open+next);
    assert.ok(prose.includes('Letx,P()bearbitrary'),next+' '+prose)
  }
  assert.match(await read('Let x be arbitrary. Assume P(x). Conclude by @3.1: H(a).'),/Letxbearbitrary/);
  assert.match(await read('[1.1.1] Let x be arbitrary. Assume P(x).'),/Letxbearbitrary/);
  assert.match(await read(open+'Assume P(x).','anna'),/Letx,P\(\)/)
});

for(const renderAll of [false,true])test('Leo reads the opening quantifiers and negations in prose, renderAll='+renderAll,async()=>{
  const cases=[
    ['∀(x)(∃(y)(∀(z)(∃(t)(P(x,y) ⇒ Q(z,t)))))',
     'For every x, there exists y such that for every z, there exists t such that if P(x,y), then Q(z,t)'],
    ['∃(y)(∀(x)(P(x) ∨ Q(y)))','There exists y such that for every x, P(x) or Q(y)'],
    ['For any x, we have (there is some y such that (for any z, we have (P(x,y) iff Q(z))))',
     'For every x, there exists y such that for every z, P(x,y) iff Q(z)'],
    ['For any x, P(), we have (there exists y such that P(y) implies P(x))',
     'For all x, P(), there exists y such that if P(y), then P(x)'],
    ['For any x, y, there does not exist a, b such that R(x,y) implies R(a,b)',
     'For all x, y, there do not exist a, b such that if R(x,y), then R(a,b)'],
    ['∀(x)(¬(∃(y)(P(x,y) ⇒ Q(y))))','For every x, there does not exist y such that if P(x,y), then Q(y)'],
    ['¬(∀(x)(∃(y)(P(x) ∨ Q(y))))','It is false that for every x, there exists y such that P(x) or Q(y)'],
    ['¬(∃(x)(∀(y)(¬(R(x,y)))))','There does not exist x such that for every y, it is false that R(x,y)'],
    ['(for any x, there exists y such that Q(x,y)) is false','It is false that for every x, there exists y such that Q(x,y)'],
    ['For any x, we have P(x) is false','For every x, it is false that P(x)'],
    ['∀(x)(∃(y)(¬(P(x) ⇒ Q(y))))','For every x, there exists y such that it is false that if P(x), then Q(y)'],
    // Stop at the first binary operation. Neither operand extends the prefix.
    ['∀(x)(∃(y)(¬(P(x)) ⇒ Q(y)))','For every x, there exists y such that if ¬P(x), then Q(y)'],
    ['∀(x)(∃(y)(P(x) iff Q(y) is false))','For every x, there exists y such that P(x) iff ¬Q(y)'],
    ['∀(x)(∃(y)(P(x) ⇒ ∀(z)(∃(a)(R(z,a)))))','For every x, there exists y such that if P(x), then ∀z∃a(R(z,a))'],
    ['∀(x)(∃(y)(P(x) ∧ Q(y)))','For every x, there exists y such that P(x) ∧ Q(y)'],
    ['∀(x)(∃(y)(R(x,y))) ⇒ Q(a)','If ∀x∃y(R(x,y)), then Q(a)'],
    ['¬(∃(x)(R(x))) ⇔ ∀(x)(¬(R(x)))','¬∃x(R(x)) iff ∀x¬R(x)'],
    ['∀(x)(P(x) ⇒ Q(x))','For any x, if P(x), then Q(x)']
  ];
  const source=cases.map(([body],i)=>'Theorem 1.'+(i+1)+'. '+body+'.').join('\n');
  const raw=file(source,{writer:'leo',renderAll,groupedConjunction:true});
  const book=await display(raw),statements=content(book);
  for(const [i,[input,expected]] of cases.entries())
    assert.equal(statements[i],strip('Theorem '+(i+1)+'. '+expected+'.'),input);
  const opening=book.blocks.find(b=>b.kind==='paragraph').runs;
  assert.equal(opening.map(p=>p.tex??p.text??'').join(''),'Theorem 1. '+cases[0][1]+'.');
  assert.deepEqual(Array.from(opening).filter(p=>p.tex).map(p=>p.tex),['x','y','z','t','P(x,y)','Q(z,t)']);
  assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification))
});

test('Leo preserves opening scope after a proof verb or citation without rewriting commentary',async()=>{
  const clause='∀(x)(∃(y)(R(x,y) ⇒ S(x)))';
  const note='For any x, there exists y such that R(x,y).';
  const source=['# '+note,'Theorem 1.1. '+clause+'.',
    '[1.1.1] Assume '+clause+'. Conclude by [1.1.1]: '+clause+'. QED.'].join('\n');
  const raw=file(source,{writer:'leo',renderAll:true});
  const model=await display(raw),proof=content(model,'proof').join('');
  const spoken='for every x, there exists y such that if R(x,y), then S(x).';
  assert.ok(proof.includes(strip('Suppose that '+spoken+' By Assumption 1, it follows that '+spoken)),proof);
  assert.equal(content(model,'comment')[0],strip(note));
  assert.equal(JSON.stringify(model.verification),JSON.stringify((await verify(raw)).verification));
  const anna=await display(file(source,{writer:'anna',renderAll:true}));
  assert.match(content(anna)[0],/Foranyx,∃y/);
  assert.doesNotMatch(content(anna,'proof').join(''),/forevery/i)
});

for(const renderAll of [true,false])test('Leo removes only boundary parentheses in generated proof steps, renderAll='+renderAll,async()=>{
  // Parentheses on a binder after "and" and on a grouped conclusion
  // used to survive in the generated proof of uniqueness of an equal term.
  const term='(w = a) ∧ ∀(d)((d = a) ⇒ (d = w))';
  const source=[
    'Theorem 1.1. Z(a).',
    'Conclude a = a and (for any t, we have (t = a implies t = a)).',
    'Conclude (('+term+')).',
    'Conclude (¬(P(a) ⇒ Q(a))).',
    'Conclude if (x = y) then (P(y)).',
    'Conclude (F(x,y)).',
    'Conclude F((P(x) implies Q(x))). QED.',
    '# (P(x) iff Q(x))'
  ].join('\n');
  const raw=file(source,{writer:'leo',renderAll,groupedConjunction:true});
  const model=await display(raw),proof=content(model,'proof').join('');
  assert.ok(proof.includes(strip('Thus a=a and ∀t(t=a ⇒ t=a).')),proof);
  assert.ok(proof.includes(strip('Thus (w=a) ∧ ∀d((d=a) ⇒ (d=w)).')),proof);
  assert.ok(proof.includes(strip('Thus ¬(P(a) ⇒ Q(a)).')),proof);
  assert.ok(proof.includes(strip('Thus if x=y, then P(y).')),proof);
  assert.ok(proof.includes(strip('Thus F(x,y).')),proof);
  assert.ok(proof.includes(strip('Thus F((P(x) ⇒ Q(x))).')),proof);
  assert.equal(content(model,'comment')[0],strip('(P(x) iff Q(x))'));
  assert.equal(JSON.stringify(model.verification),JSON.stringify((await verify(raw)).verification))
});

test('a labelled or colon-introduced formula keeps its space and loses only its outer delimiters',async()=>{
  const raw=classicFile(['Theorem 1.1. P(a).',
    'Assume P(x) is false. Conclude P(x). We have shown: (if P(x) is false then P(x)).',
    'Now let (¬(P(p)) ⇒ Q(q)). Conclude P(a). QED.'
  ].join('\n'),{writer:'leo',renderAll:true,groupedConjunction:true});
  const book=await display(raw);
  const proof=book.blocks.filter(b=>b.kind==='proof').flatMap(b=>b.runs.map(r=>r.tex??r.text??'')).join('');
  assert.ok(proof.includes('We have shown: \\neg P(x)\\Rightarrow P(x).'),proof);
  assert.ok(proof.includes('Now let \\neg P(p)\\Rightarrow Q(q).'),proof)
});

test('Leo preserves authored wording after a colon and checks it like an explicit conclusion',async()=>{
  const source='Theorem 1.1. P(a).\nAssume P(x) is false. Conclude P(x). '+
    'We have shown: (if P(x) is false then P(x)). Conclude P(a). QED.';
  const options={writer:'leo',renderAll:true,groupedConjunction:true};
  const authored=file(source,options),command=file(source.replace('We have shown:','Conclude:'),options);
  const prose=await display(authored),written=await display(command);
  assert.ok(writerText(prose).includes('We have shown: (\\textrm{if }P(x)\\textrm{ is false then }P(x)).'));
  assert.ok(writerText(written).includes('Conclude: \\neg P(x)\\Rightarrow P(x).'));
  for(const [raw,book] of [[authored,prose],[command,written]])
    assert.equal(JSON.stringify(book.verification),JSON.stringify((await verify(raw)).verification));
  for(const key of ['lines','numbers'])
    assert.deepEqual(Array.from(prose.verification[key]),Array.from(written.verification[key]));
});

test('authored notation survives legacy writer settings without changing checker input',async()=>{
  // This is a saved .ada fixture. Positions include the Theory line.
  const statement='Theorem 1.1. P(x) ∨ Q(x).';
  const nested='Theorem 1.2. If P(a) then (Q(a) implies R(a)).';
  const generated='Theorem 1.3. P(x) ∨ Q(x).';
  const source=[statement,nested,generated].join('\n');
  const pos='Theory 1 (Logic).\n'.length;
  const leoAuthored={[pos]:'notation:'+wordingKey({raw:statement}),[pos+statement.length+1]:wordingKey({raw:nested})};
  for(const profile of [{writer:'leo'},{logicConvention:1},{logicConvention:2},{logicConvention:3}]){
    const options={...profile,renderAll:true},plain=file(source,options);
    const marked=file(source,{...options,leoAuthored}),model=await display(marked);
    const [first,second,third]=content(model);
    assert.ok(first.includes('P(x)∨Q(x)'),first);
    assert.ok(second.includes('implies')&&!second.includes('⇒'),second);
    assert.ok(third.includes('P(x)orQ(x)'),third);
    const expected=JSON.stringify((await verify(plain)).verification);
    for(const book of [model,await verify(marked)])assert.equal(JSON.stringify(book.verification),expected);
    // A different statement at this position must not inherit the choice.
    const replaced=await display(marked.replace('P(x) ∨ Q(x)','P(y) ∨ Q(y)'));
    assert.ok(content(replaced)[0].includes('P(y)orQ(y)'))
  }
});
