import test from 'node:test';
import assert from 'node:assert/strict';
import {countDeductions,countFormulators,replayParent,validateReplay} from '../worker/replay.mjs';

const start = "theory = ada.argument(name='Logic', theme='theory', auto_declare=True)";
const finish = 'theories = (theory,)';
const body = (...lines) => ['# Theory: Logic', start, ...lines, finish].join('\n');
const reject = (...args) => assert.throws(() => validateReplay(...args), /Invalid Python replay/);

test('accepts the Python emitted for proofs, definitions, witnesses and abstractions', () => {
  const text = body(
    '', '# Theorem-Definition 1.1. Trans(a)',
    "theory.learn_definition(theory.assume('[P[]]'), origin='axiom')",
    "claim_3 = '[Trans[]]'",
    "proof_4 = ada.argument(theory, theme='fitch', auto_declare=True)",
    "proof_4.introduce('Q', (), 'p')",
    "proof_4.introduce('Trans[]', ('a',), ':[[a] is a set]')",
    "proof_4_1_0 = ada.argument(proof_4, theme='fitch', auto_declare=False)",
    "proof_4_1_0.assume(\"[a'][Trans[a']]\")",
    "proof_4_1_0.restate('[y]')",
    "proof_4_1_0.conclude('[P]', ada.abstract(('t',), 'F₀[t]'), ada.abstract(('t', 'z'), \"G[z'][t]\"))",
    "proof_4_1_0._apply('[P]', 'x', ada.abstract((), 'x'), full_only=True, outputs=('y', 'z'))",
    "proof_4_1_0.end('x')", 'proof_4.conclude(proof_4_1_0)', 'proof_4.end()',
    'result_3 = theory.conclude(proof_4)', 'if result_3 != claim_3:',
    '    raise ValueError("The proof does not establish " + claim_3)',
    "theory.learn_definition(result_3, origin='theorem')",
    'if ada._missing_components(ada.components(claim_3), (), theory._fixed_tokens,',
    '                           known=theory._evidence()):',
    '    raise ValueError("The proof does not establish " + claim_3)',
    "ada.note('[R]', 'Conjecture')", "ada.note('p', 'Goal')",
    'theory._auto_declare = False', 'try:', "    theory.assume('[x]')",
    'finally:', '    theory._auto_declare = True'
  );
  assert.equal(validateReplay(text, 0, true), text);
  assert.equal(validateReplay(text, 0, true, '58'), text);
  assert.equal(validateReplay(text, 0, true, '59'), text);
  assert.equal(validateReplay(text, 0, true, '60'), text);
  assert.equal(validateReplay(text, 0, true, '61'), text);
  assert.equal(validateReplay(text, 0, true, '62'), text);
  assert.equal(validateReplay(text, 0, true, '63'), text);
  assert.equal(countDeductions(text),2);
});

for(const version of ['61','62','63','64','65'])test('v'+version+' accepts an owned argument comment as data, with no deductions or new formulators',()=>{
  const proof="proof_3_1 = ada.argument(theory, theme='fitch', auto_declare=True)";
  const sample=body(proof,"proof_3_1.comment('[P[a]][Q[a]]')",
    'proof_3_1.comment("[P\'[a]]")',"proof_3_1.end()","theory.conclude(proof_3_1)");
  assert.equal(validateReplay(sample,0,true,version),sample);
  assert.deepEqual(countFormulators(sample),{formulators:0,theoremFormulators:0});
  assert.equal(countDeductions(sample),0);
  const root=body("theory.comment('[P[a]]')");
  assert.equal(validateReplay(root,0,true,version),root);
  for(const kernel of ['53','54','55','57','58','59','60'])reject(sample,0,true,kernel);
  for(const line of [
    "proof_99.comment('[P[a]]')",
    "proof_3_1.comment('[a]', '[b]')",
    "proof_3_1.comment(ada.N)",
    "proof_3_1.comment(ada.abstract((), '[a]'))",
    "proof_3_1.comment(unknown())",
    "proof_3_1.comment('[a]'); unexpected()",
    "proof_3_1.comment('[a]' + '[b]')"
  ])reject(body(proof,line),0,true,version);
});

test('v62 admits explicit application of an owned child closure and counts it once',()=>{
  const proof="proof_2 = ada.argument(theory, theme='fitch', auto_declare=True)";
  const apply='theory.conclude(proof_2, apply=True)';
  const text=body(proof,"proof_2.introduce('P[]', ('x',), ':[x]')",'proof_2.end()',
    'result_2 = '+apply,"theory.learn_definition(result_2, origin='theorem')");
  assert.equal(validateReplay(text,0,true,'62'),text);
  assert.equal(countDeductions(text),1);
  assert.deepEqual(countFormulators(text),{formulators:0,theoremFormulators:1});
  const nested=body(proof,'p1 = ada.argument(proof_2, theme=\'fitch\')',
    'p1.end()','proof_2.conclude(p1, apply=True)','proof_2.end()',apply);
  assert.equal(validateReplay(nested,0,true,'62'),nested);
  assert.equal(countDeductions(nested),2);
  for(const source of [text,nested])reject(source,0,true,'61');
  for(const bad of [
    'theory.conclude(proof_99, apply=True)', 'proof_3.conclude(proof_2, apply=True)',
    "theory.conclude('P', apply=True)", 'theory.conclude(proof_2, apply=False)',
    'theory.conclude(proof_2, apply=call())', 'theory.conclude(proof_2, apply=True, x=True)',
    'unknown = '+apply, apply+'; unknown()'
  ])reject(body(proof,bad),0,true,'62');
});

test('v64 closes an earlier argument across visible branches and counts only applications',()=>{
  const earlier=['proof_2 = ada.argument(theory)',"proof_2.assume('')",
    "proof_2.conclude('')",'proof_2.end()','theory.conclude(proof_2)'];
  const group='proof_3 = ada.argument(theory)', nested='p1 = ada.argument(proof_3)';
  const text=body(...earlier,group,'proof_3.rewrite(ada.close(proof_2))',nested,
    'p1.rewrite(ada.close(proof_2))','p1.rewrite(ada.use(proof_2))',
    'p1.end()','proof_3.conclude(p1)','proof_3.end()','theory.conclude(proof_3)');
  assert.equal(validateReplay(text,0,true,'64'),text);
  assert.equal(countDeductions(text,'64'),1);
  reject(text,0,true,'63');
  const mixed=body(...earlier,
    "theory.rewrite(ada.cite('P'), ada.use(proof_2, 'x', 'y', full_only=True, outputs=('z',)))");
  assert.equal(validateReplay(mixed,0,true,'64'),mixed);
  assert.equal(countDeductions(mixed,'64'),1);
  assert.deepEqual(countFormulators(mixed,'64'),{formulators:1,theoremFormulators:0});
  reject(mixed,0,true,'63');
});

test('v64 accepts only closed, visible argument references in generated rewrites',()=>{
  const first='proof_2 = ada.argument(theory)', end='proof_2.end()';
  const second='proof_3 = ada.argument(theory)', inner='p1 = ada.argument(proof_2)';
  const close='proof_3.rewrite(ada.close(proof_2))';
  for (const lines of [
    [second,close], [first,second,close], [first,second,end,close],
    [first,second,end,'p1 = ada.argument(proof_3)','p1.rewrite(ada.close(proof_2))'],
    [first,inner,'p1.end()',end,second,'proof_3.rewrite(ada.close(p1))'],
    [first,inner,'p1.end()',end,second,'proof_3.rewrite(ada.use(p1))'],
    [first,end,second,'proof_3.rewrite(ada.close(proof_3))'],
    [first,end,second,'proof_3.rewrite(ada.use(proof_99))'],
    [first,end,second,"proof_3.rewrite(ada.close(proof_2, 'private'))"],
    [first,end,second,'proof_3.rewrite(ada.close(proof_2.end()))'],
    [first,end,second,'proof_3.rewrite(ada.use(proof_2, other()))'],
    [first,end,second,'proof_3.rewrite(ada.close(theory))'],
    [first,end,second,'proof_3.rewrite(ada.use(proof_2)); other()']
  ]) reject(body(...lines),0,true,'64');
});

test('the shared specialisation command can disable declarations in a temporary subproof',()=>{
  for(const parent of ['proof_274_1_0','p473']){
    const start=parent+' = ada.argument(theory)';
    const child='p474 = ada.argument('+parent+', auto_declare=False)';
    const sample=body(start,child,"p474.assume('[R[x]]')","p474.conclude('[R[x]]:[S[x]]')",
      'p474.end()',parent+'.conclude(p474)');
    for(const version of ['53','54','55','57','58','59','60','61','62','63','64','65'])
      assert.equal(validateReplay(sample,0,true,version),sample);
    assert.equal(countDeductions(sample,'65'),1);
    for(const bad of [child.replace(parent,'proof_999'),child.replace('p474','theory'),
      child.replace('p474','proof_0_1'),child.replace('False','True'),child.replace('False','other()'),
      child.replace('False','False, x=1'),child+'; other()'])
      reject(body(start,bad),0,true,'65');
  }
});

test('v65 can extract only a completed, earlier result at the common parent',()=>{
  const section='proof_1 = ada.argument(theory)';
  const subsection='proof_1_1 = ada.argument(proof_1)';
  const nested='p1 = ada.argument(proof_1_1)';
  const source=[section,subsection,nested,"p1.conclude('')",'p1.end()'];
  const ends=['proof_1_1.end()','proof_1.end()'];
  const sibling='proof_2 = ada.argument(theory)';
  const request='proof_2.rewrite(ada.close(p1))';
  const text=body(...source,...ends,'theory.conclude(p1)',sibling,request,
    'p2 = ada.argument(proof_2)',"p2.rewrite(ada.use(p1, 'a'))");
  assert.equal(validateReplay(text,0,true,'65'),text);
  assert.equal(countDeductions(text,'65'),1);
  reject(text,0,true,'64');
  const open=body(...source,sibling,request);
  assert.equal(validateReplay(open,0,true,'65'),open);
  for (const lines of [
    [...source.slice(0,-1),sibling,request],
    [...source.slice(0,-1),ends[0],'p1.end()',ends[1],sibling,request],
    [...source.slice(0,-1),sibling,'p1.end()',...ends,request],
    [...source,...ends,sibling,'proof_2.end()',request],
    [...source,...ends,sibling,"proof_2.rewrite(ada.close(p1, 'private'))"],
    [...source,...ends,sibling,'proof_2.rewrite(ada.use(p1, other()))']
  ]) reject(body(...lines),0,true,'65');
});

test('v65 requires exact sibling selections and a main theory on their shared parent',()=>{
  const sample=[
    '# Theory Target',
    'proof_0_1 = ada.argument(imported_2)', "proof_0_1.restate('[P[a]]')", 'proof_0_1.end()',
    'proof_0_2 = ada.argument(imported_2)', "proof_0_2.restate('[Q[a]]')", 'proof_0_2.end()',
    "theory = ada.argument(imported_1, name='Target', theme='theory', auto_declare=True)",
    'theory.rewrite(ada.close(proof_0_1))','theory.rewrite(ada.close(proof_0_2))', finish
  ].join('\n');
  assert.equal(validateReplay(sample,2,true,'65'),sample);
  const asImport=sample.slice(0,-finish.length).replace(/^theory\b/gm,'imported_3');
  assert.equal(validateReplay(asImport,2,false,'65'),asImport);
  assert.equal(replayParent(asImport),1);
  const next=sample.replaceAll('imported_2','imported_3');
  assert.equal(validateReplay(next,3,true,'65',replayParent(asImport)),next);
  reject(next.replace('imported_1','imported_2'),3,true,'65',replayParent(asImport));
  reject(sample,2,true,'64');
  reject(sample,1,true,'65');
  reject(sample,2,false,'65');
  for(const [old,value] of [
    ['imported_2','imported_1'], ['imported_1','imported_2'], ['restate','assume'],
    ["'[P[a]]'",'other()'], ['proof_0_1.end()', "proof_0_1.end('private')"],
    ['proof_0_1.end()', "proof_0_1.end()\nimported_2.assume('unsafe')"],
    ['proof_0_2.end()', 'proof_0_1.end()'], ['ada.close(proof_0_1)', 'ada.close(proof_0_3)']
  ]) reject(sample.replace(old,value),2,true,'65');
});

test('v63 preserves an explicit empty assumption without counting it as a deduction',()=>{
  const open="proof_3 = ada.argument(theory, theme='fitch', auto_declare=True)";
  const result="proof_3.restate('[P[a]]')";
  const apply='theory.conclude(proof_3, apply=True)';
  const empty=body(open,"proof_3.assume('')",result,'proof_3.end()',apply);
  const direct=body(open,result,'proof_3.end()','theory.conclude(proof_3)');
  for(const source of [empty,direct])assert.equal(validateReplay(source,0,true,'63'),source);
  assert.equal(countDeductions(empty),countDeductions(direct)+1);
  for(const bad of ["proof_4.assume('')","proof_3.assume('' + '')",
      "proof_3.assume(other())","proof_3.assume(''); other()"])
    reject(body(open,bad),0,true,'63');
});

test('v63 empty conclusions add neither a deduction nor a formulator',()=>{
  const text=body("theory.assume('[:][[]:][!:]')",
    "proof_3 = ada.argument(theory, theme='fitch', auto_declare=True)",
    "proof_3.assume('')", "proof_3.conclude('')", 'proof_3.end()', 'theory.conclude(proof_3)');
  assert.equal(validateReplay(text,0,true,'63'),text);
  assert.equal(countDeductions(text,'63'),0);
  assert.equal(countDeductions(body("theory.conclude(':')"),'63'),1);
  assert.deepEqual(countFormulators(text,'63'),{formulators:0,theoremFormulators:0});
  assert.equal(countFormulators(body("theory.assume('[:]')"),'62').formulators,1);
});

test('v63 raw transcripts with adjacent empty blocks do not declare names',()=>{
  const text=body("theory.assume('[::][!!][!!:][@[]:][#[]!][:[]!!:]')");
  assert.equal(countFormulators(validateReplay(text,0,true,'63'),'63').formulators,0);
  assert.equal(countFormulators(body("theory.assume('[!x][:x][@][#]')"),'63').formulators,4);
  assert.equal(countFormulators(body("theory.assume('[::][!!]')"),'62').formulators,2);
});

test('v57 and later permit the omitted input constant only among application inputs', () => {
  const replay=body("theory.conclude('rule', 'x', ada.N, 'y', ada.N, 'z')",
    "theory._apply('rule', ada.N, 'y', full_only=True, outputs=('w',))");
  for (const kernel of ['57','58','59','60','61','62','63','64','65']) assert.equal(validateReplay(replay,0,true,kernel),replay);
  assert.equal(countDeductions(replay),2);
  for (const kernel of ['53','54','55']) reject(replay,0,true,kernel);
  for (const bad of [
    'theory.assume(ada.N)', 'theory.conclude(ada.N)', "theory.conclude(ada.N, 'x')",
    "theory.conclude('rule', ada.N())", "theory.conclude('rule', ada.N.extra)",
    "theory.conclude('rule', adaXN)", "theory.conclude('rule', ada.other)",
    "theory._apply('rule', full_only=True, outputs=(ada.N,))"
  ]) for (const kernel of ['57','58','59','60','61','62','63','64','65']) reject(body(bad),0,true,kernel);
});

test('v60 validates the complete selection list and counts a mixed rewrite once',()=>{
  const text=body(
    "theory.assume('[P[]][a]')",
    "theory.rewrite(ada.cite('ada.use(whatever)'), ada.cite('P[a]'))",
    "theory.rewrite(ada.cite('P[a]'), ada.use('rule', ada.N, 'a', take=(2, 1), keep=(1,)), ada.use('rule', ada.abstract(('x',), 'P[x]'), full_only=True, outputs=('w', 'z')), order=(2, 1, 3))",
    "proof_1 = ada.argument(theory)",
    "proof_1.rewrite(ada.use(':[P[a]]'), ada.use(':[Q[a]]', take=(1,), full_only=True, outputs=('private',)))",
    "proof_1.end()", "theory.conclude(proof_1)"
  );
  for(const kernel of ['60','61','62','63','64','65'])assert.equal(validateReplay(text,0,true,kernel),text);
  assert.equal(countDeductions(text),2);
  assert.deepEqual(countFormulators(text),{formulators:4,theoremFormulators:0});
  for (const kernel of ['53','54','55','57','58','59']) reject(text,0,true,kernel);
});

test('v60 deduce reads one replacement statement per use and counts the combined application once',()=>{
  const text=body(
    "theory.assume('[a][b][R[][]][P[]]')",
    "theory.assume('[[x][F[]]:[F[x]]][[x]:[w][R[x][w]]][:[P[a]]]')",
    "theory.deduce(ada.use('[x]:[w][R[x][w]]', '[x]%[a]', full_only=True, outputs=('c',)), ada.use(':[P[a]]'))",
    "theory.deduce(ada.cite('P[a]'), ada.cite('R[a][c]'))",
    "proof_1 = ada.argument(theory)",
    "proof_1.deduce(ada.use('[x][F[]]:[F[x]]', '[[t][F[t]]%[P[t]]][[x]%[b]]', take=(1,)), ada.cite('P[a]'), order=(2, 1))",
    "proof_1.deduce(ada.use('[x]:[w][R[x][w]]', keep=(1,)))",
    "proof_1.end()", "theory.conclude(proof_1)"
  );
  for(const kernel of ['60','61','62','63','64','65'])assert.equal(validateReplay(text,0,true,kernel),text);
  assert.equal(countDeductions(text),3);
  assert.deepEqual(countFormulators(text),{formulators:5,theoremFormulators:0});
  for (const kernel of ['53','54','55','57','58','59']) reject(text,0,true,kernel);
});

test('deduce accepts quoted replacement data only inside validated v60 selections',()=>{
  const literal = body(
    "theory.deduce(ada.cite('quoted ada.use(whatever)'))",
    "theory.deduce(ada.use('r', \"[a]%[P[b'], outputs=('fake',)]\"))"
  );
  assert.equal(validateReplay(literal,0,true,'60'),literal);
  assert.equal(countDeductions(literal),1);
  assert.deepEqual(countFormulators(literal),{formulators:0,theoremFormulators:0});
  for(const args of [
    '', "'rule', '[x]%[a]'", "ada.use('r', '[x]%[a]', '[y]%[b]')",
    "ada.use('r', ada.N)", "ada.use('r', ada.abstract(('x',), 'P[x]'))",
    "ada.use('r', '[x]%[a]' + '[y]%[b]')", "ada.use('r', f'{x}')",
    "ada.use('r', unexpected())", "ada.use('r', '[x]%[a]'), ada.other('r')",
    "ada.use('r', '[x]%[a]'), order=(0,)", "ada.use('r', outputs=(unknown,))"
  ]) reject(body('theory.deduce('+args+')'),0,true,'60');
  reject(body("proof_99.deduce(ada.use('r'))"),0,true,'60');
  reject(body("theory.deduce(ada.use('r', '[x]%[a]')); unexpected()"),0,true,'60');
});

test('v60 accepts only emitted constructors, literals and positive selection numbers',()=>{
  for(const args of [
    '', "'P[a]'", 'ada.cite(ada.N)', "ada.use(ada.N)", "ada.use('r', 'x' + 'y')",
    "ada.use('r', take=())", "ada.use('r', take=(1, 0))", "ada.use('r', keep=(-1,))", "ada.use('r', keep=(x,))",
    "ada.use('r', full_only=False)", "ada.use('r', take=(1,), take=(2,))",
    "ada.use('r', outputs=(ada.N,))", "ada.use('r'), order=(1)", "ada.use('r'), ",
    "ada.cite('s'), ada.use('r', extra=True)", "ada.cite('s'), ada.other('t')"
  ]) reject(body('theory.rewrite('+args+')'),0,true,'60');
  reject(body("proof_99.rewrite(ada.cite('P[a]'))"),0,true,'60');
});

test('count only public declarations and ignore private proof names and local binders', () => {
  // Taken from the publication checker: P(u) pins u, and for any v,
  // P(v) implies R(v) pins R(), with v scoped inside the rule.
  const text=body(
    "theory.assume('[P[]][f[][]][[] is neat]')",
    "theory.assume('[u][P[u]]')",
    "theory.assume('[R[]][[v][P[v]]:[R[v]]]')",
    "theory.learn_definition(theory.assume('[A[]][[x]:[A[x]]]'), origin='axiom')",
    "claim_6 = '[D[]][[x]:[[H[]][H[D[x]]]:[H[P[x]]]]]'",
    "proof_7 = ada.argument(theory, theme='fitch', auto_declare=True)",
    "proof_7.introduce('D[]', ('x',), 'P[x]')", "proof_7.end()",
    "result_6 = theory.conclude(proof_7)",
    "theory.learn_definition(result_6, origin='theorem')",
    "proof_8 = ada.argument(theory)", "proof_8.assume('[x][F[]]')",
    "proof_8.introduce('Private[]', ('y',), 'F[y]')", "proof_8.end()",
    "theory.conclude(proof_8)", "theory.assume('[D[]][u][P[]]')",
    "ada.note('[Conjectured]', 'Conjecture')", "# theory.assume('[Comment]')"
  );
  assert.deepEqual(countFormulators(validateReplay(text)),{formulators:6,theoremFormulators:1});
});

test('formulator identity includes arity and excludes inherited, local and repeated names', () => {
  const text=body("theory.assume('[F][F[]][F[][]][F[]]')",
    "theory.introduce('Twice[]', ('x',), 'F[F[x]]')",
    "theory._apply('rule', full_only=True, outputs=('a', 'b'))",
    "theory_2 = ada.argument(theory, theme='theory', auto_declare=True)",
    "theory_2.assume('[F][R[]][R[a]]')"
  ).replace('theories = (theory,)','theories = (theory, theory_2,)');
  assert.deepEqual(countFormulators(validateReplay(text)),{formulators:6,theoremFormulators:1});
});

test('a child does not count inherited axiom or theorem names it repeats', () => {
  const parent = [
    "imported_1 = ada.argument(theme='theory', auto_declare=True)",
    "imported_1.assume('[F[]][x]')",
    "p1 = ada.argument(imported_1, theme='fitch')",
    "p1.introduce('G[]', ('y',), 'F[y]')", "p1.end()",
    "p1_result = imported_1.conclude(p1)",
    "imported_1.learn_definition(p1_result, origin='theorem')"
  ].join('\n');
  const child = body(
    "theory.assume('[F[]][G[]][x][A[]]')",
    "theory.assume('[R[]][R[x]]')"
  ).replace('ada.argument(', 'ada.argument(imported_1, ');
  assert.deepEqual(countFormulators([validateReplay(parent,0,false), validateReplay(child,1,true)]),
    {formulators:2,theoremFormulators:0});
});

test('deductions count rule applications throughout a theory, including nested proofs', () => {
  const text=body(
    "# proof_4.conclude('not a step')",
    "theory.assume(\"proof_2.conclude('example')\")",
    "proof_1 = ada.argument(theory)",
    "proof_1.restate('P')", 'proof_1.end()', 'theory.conclude(proof_1)',
    "proof_2 = ada.argument(theory)", 'p1 = ada.argument(proof_2)',
    "p1._apply('Q', full_only=True, outputs=('a',))", 'p1.end()', 'proof_2.conclude(p1)',
    'proof_2.conclude("R")', 'proof_2.end()', 'theory.conclude(proof_2)',
    "theory.conclude('S')"
  );
  assert.equal(countDeductions(validateReplay(text)),3);
  assert.equal(countDeductions(body()),0);
});

test('permits the serializer’s quoted data, with no interpretation of its contents', () => {
  const text = body(
    "# Don’t interpret user words such as import or exec()",
    "theory.assume('a\\'b\"\\\\c\\n\\t\\r\\x03\\u2009\\U0001d400')",
    "theory.assume(\"𝒞∈𝒟: '\\\"\\\"\\\"'\")",
    "theory.assume('a\\'); print(\"x\") #')",
    "theory.assume('); __import__(\"os\"); #')"
  );
  assert.equal(validateReplay(text), text);
});

test('checks each module against its exact position, role and parent', () => {
  const first = "imported_1 = ada.argument(name='Base', theme='theory', auto_declare=True)";
  const second = [
    "imported_2 = ada.argument(imported_1, name='Sets', theme='theory', auto_declare=True)",
    "p1 = ada.argument(imported_2, theme='fitch')",
    "p1._apply('[]', full_only=True, outputs=('x',))", 'p1.end()',
    'p1_result = imported_2.conclude(p1)', "imported_2.learn_definition(p1_result, origin='theorem')"
  ].join('\n');
  const third = body().replace('name=', 'imported_2, name=');
  assert.equal(validateReplay(first, 0, false), first);
  assert.equal(validateReplay(second, 1, false), second);
  assert.equal(validateReplay(third, 2, true), third);
  reject(first.replace('name=', 'boolean_theory, name='), 0, false);
  reject(body().replace('name=', 'boolean_theory, name='));
  reject(first, 0, true);
  reject(second, 0, false);
  reject(third, 1, true);
  reject(second + "\nimported_1.assume('extra')", 1, false);
  reject(second.replace('p1 = ada.argument(imported_2', 'p1 = ada.argument(imported_1'));
  reject(second + '\ntheory = imported_2');
});

test('accepts multiple roots but requires their matching footer', () => {
  const text = [start, "theory_2 = ada.argument(theory, theme='theory', auto_declare=True)",
    'theories = (theory, theory_2,)', 'theory = theories[-1]'].join('\n');
  assert.equal(validateReplay(text), text);
  reject(text.replace('theory, theory_2,', 'theory,'));
  reject(text + "\ntheory.assume('p')");
  reject(text.replace('[-1]', '[0]'));
  reject(start);
  reject('');
  reject(null);
});

test('refuses code and unexpected Python syntax even inside an otherwise valid module', () => {
  for (const bad of [
    'import os', 'from helper import theory', 'exec("code")',
    'ada = theory', "theory.assume('x'); print('y')",
    "theory.__class__()", 'theory._auto_declare = True',
    'theory.compute()', 'theory.prove()', "theory.conclude(p1)",
    "theory.conclude(ada.abstract(('x',), arbitrary()))",
    "theory.conclude('rule', ('x',).__class__)",
    "theory.learn_definition(theory.assume('x'), origin=evil())",
    "theory._apply('rule', full_only=True, outputs=(fn(),))",
    "theory.assume(f'{fn()}')", "theory.assume('''text''')", "theory.assume('a' 'b')",
    "theory.assume('a\\''); print(\"x\") #')", "theory.assume('a\\\\'); print('x')",
    "theory.assume('\\N{SPACE}')", "theory.assume('\\Uffffffff')",
    "theory.assume('a\\\nb')", "theory.assume('ok')\\\nprint(1)",
    '# comment\rprint(1)', '# comment\u2028print(1)', '# comment\0', '# comment\ud800',
    'if result_1 != claim_1:\n    print("bad")',
    'if ada._missing_components(ada.components(claim_1), (), theory._fixed_tokens,',
    "theory._auto_declare = False\ntry:\n    theory.assume('x')\nfinally:\n    fn()"
  ]) reject(body(bad));
});

test('rejects a long, malformed string and repeated argument sequence', () => {
  reject(body("theory.conclude('" + "\\'".repeat(30000) + ')'));
  reject(body('theory.conclude(' + "'x', ".repeat(30000) + 'unexpected())'));
});
