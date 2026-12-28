import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../public/assets/argument-parser.js';
import '../public/assets/argument-model.js';

function map(source,other=[]) {
  const graph=globalThis.ADAArgumentModel.build([{id:'m',title:'Main',source,role:'root'},...other]);
  const {nodes,edges}=graph;
  const ids=new Map(nodes.map(n=>[n.id,n]));
  assert.equal(ids.size,nodes.length);
  assert.equal(nodes.filter(n=>!n.parent).length,1);
  assert.equal(new Set(edges.map(e=>[e.from,e.to,e.kind].join('/'))).size,edges.length);
  for (const edge of edges) {
    assert.notEqual(edge.from,edge.to);
    assert.ok(ids.has(edge.from)&&ids.has(edge.to));
  }
  for (const node of nodes) {
    let current=node;
    for (let i=0;current.parent;i++) {
      assert.ok(i<nodes.length);
      current=ids.get(current.parent);
    }
    assert.equal(current,nodes[0]);
  }
  function row(stamp,part,docId='m') {
    const hit=nodes.filter(n=>n.docId===docId&&n.stamp===stamp&&n.part===part);
    assert.equal(hit.length,1,'Expected one '+docId+' '+stamp+'#'+part);
    return hit[0];
  }
  const targets=(node,kind='citation')=>edges.filter(e=>e.from===node.id&&e.kind===kind).map(e=>ids.get(e.to));
  const pins=node=>targets(node,'formulator').map(n=>n.token).sort();
  const parent=n=>ids.get(n.parent);
  return {...graph,row,targets,pins,parent};
}

test('the v60 simultaneous rewriting example in the manual retains all three selections',()=>{
  const manual=readFileSync(new URL('../src/manual_core.html',import.meta.url),'utf8');
  const source=manual.match(/Theory 1 \(Simultaneous deductions\)\.[\s\S]*?QED\./)[0];
  const {row,targets,pins,warnings}=map(source);
  assert.deepEqual(warnings,[]);
  assert.equal(row('1.1').kind,'axiom');
  assert.equal(row('1.1',5).kind,'axiomFormulator');
  assert.equal(row('1.6').cluster,true);
  assert.equal(row('1.6.1',3).kind,'conclusion');
  assert.deepEqual(pins(row('1.6',1)),['Q[]','a']);
  assert.deepEqual(targets(row('1.6.1')),[row('1.2'),row('1.3'),row('1.4')]);
  assert.deepEqual(targets(row('1.2')),[]);
});

test('mixfix applications, overloaded arities, hidden binders and definition components',()=>{
  const {row,parent,pins,targets,warnings}=map(`Theory 2 (Sets).
# Section (Sets and their elements):
## Subsection (Membership):
Formulators 2.1 (sets and membership). () is a set, M(,), M(), a, b, ()∈().
Axiom 2.2 (membership). For any x, A, if M(x,A) then x is a set and A is a set.
Axiom-Definition 2.3 (pairing). Let Pair(,) be such that for any a, b, if a is a set, b is a set then (Pair(a,b)) is a set and (for any t, M(t,Pair(a,b)) iff (t = a or t = b)).
Theorem-Definition 2.4 (singleton by repetition). One(a) = Pair(a,a).
Introduce One(a) = Pair(a,a). QED.
Theorem 2.5. M(a), M(a,b), a∈b.
Conclude by membership with a, b: a is a set and b is a set. QED.
# End Subsection.
Formulators 2.6. c.`);
  assert.deepEqual(warnings,[]);
  assert.equal(parent(row('2.1')).kind,'subsection');
  assert.equal(parent(parent(row('2.1'))).kind,'section');
  assert.equal(parent(row('2.6')).kind,'section');
  assert.equal(row('2.6').kind,'axiom');
  assert.deepEqual(pins(row('2.2')),['M[][]','[] is a set']);
  assert.equal(row('2.3',1).kind,'axiomFormulator');
  assert.equal(row('2.3',2).kind,'assumption');
  assert.equal(row('2.4',1).kind,'theoremFormulator');
  assert.deepEqual(pins(row('2.4',2)),['One[]','Pair[][]']);
  assert.deepEqual(pins(row('2.5',1)),['M[]','a']);
  assert.deepEqual(pins(row('2.5',2)),['M[][]','a','b']);
  assert.deepEqual(pins(row('2.5',3)),['[]∈[]','a','b']);
  assert.deepEqual(targets(row('2.5.1')),[row('2.2')]);
});

test('proof parts keep their own scope and a named subargument can be cited after discharge',()=>{
  const {row,parent,targets,warnings}=map(`Theory 1.
Formulators 1.1. P(), a.
Theorem 1.2. If P(a) then P(a).
# Part: A local argument
We prove Identity. Assume P(a).
# Subpart: Repeating the premise
Conclude P(a).
Next, Conclude as in Identity. QED.
Axiom 1.3. P(a).`);
  assert.deepEqual(warnings,[]);
  const identity=row('1.2.1'),inner=row('1.2.3'),last=row('1.2.4');
  assert.equal(identity.kind,'subargument');
  assert.equal(parent(identity).label,'A local argument');
  assert.equal(parent(inner).kind,'subsection');
  assert.equal(parent(parent(inner)),identity);
  assert.equal(parent(last),parent(identity));
  assert.deepEqual(targets(last),[identity]);
  assert.equal(parent(row('1.3')).kind,'root');
});

test('step numbers, selected components, local parameters and separate child contexts',()=>{
  const {row,parent,targets,warnings}=map(`Theory 1.
Formulators 1.1. P(), Q().
Theorem 1.2. For any x, if P(x), Q(x) then Q(x).
[1.2.1] Let x be such that P(x), Q(x). Conclude by [1.2.1]#3: Q(x). Conclude by Step 1#2: P(x).
Now let x be such that P(x). Conclude P(x). QED.`);
  assert.deepEqual(warnings,[]);
  assert.equal(parent(row('1.2.1')).kind,'subargument');
  assert.deepEqual(targets(row('1.2.2')),[row('1.2.1',3)]);
  assert.deepEqual(targets(row('1.2.3')),[row('1.2.1',2)]);
  assert.ok(targets(row('1.2.2'),'formulator').includes(row('1.2.1',1)));
  assert.ok(targets(row('1.2.5'),'formulator').includes(row('1.2.4',1)));
  assert.notEqual(parent(row('1.2.1')),parent(row('1.2.4')));
});

test('import aliases resolve names and direction selectors across editions in any order',()=>{
  const {row,parent,targets,warnings}=map(`Theory 1.
Formulators 1.1. P(), Q(), a.
Axiom-Definition 1.2 (comparison). For any x, P(x) iff Q(x).`,[
    {id:'child',title:'Child',imports:['m','other'],aliases:['Base','Other'],role:'inheritor',source:`Theory 2.
Theorem 2.1. P(a).
Conclude by Base.comparison#2 with a: P(a). Conclude by the forward direction of Other.comparison with a: R(a). QED.`},
    {id:'other',title:'Additional rules',role:'import',source:`Theory 1.
Formulators 1.1. R(), S().
Axiom-Definition 1.2 (comparison). For any x, R(x) iff S(x).`}
  ]);
  assert.deepEqual(warnings,[]);
  const first=row('2.1.1',undefined,'child'),second=row('2.1.2',undefined,'child');
  assert.equal(parent(parent(first)).kind,'inheritor');
  assert.deepEqual(targets(first),[row('1.2',2)]);
  assert.deepEqual(targets(second),[row('1.2',1,'other')]);
  assert.ok(targets(second,'formulator').includes(row('1.1',1,'other')));
  assert.ok(targets(first,'formulator').includes(row('1.1',3)));
});

test('a raw inference remains one assertion and an explicit proof inherits its enclosing scope',()=>{
  const {row,parent,targets,pins,warnings}=map(`Theory 1.
# Section (Proofs):
Formulators 1.1. P(), Q(), a.
Axiom 1.2. [x][P[x]]:[Q[x]].
Axiom 1.3. [P[a]][Q[a]].
Theorem 1.4. P(a).
Proof.
Assume P(a).
Proof.
Assume Q(a).
Conclude by Assumption 1.5.2.1: Q(a).
QED.
Conclude by Assumption 1.5.1: P(a).
QED.`);
  assert.deepEqual(warnings,[]);
  assert.ok(!row('1.2').cluster);
  assert.deepEqual(pins(row('1.2')),['P[]','Q[]']);
  assert.equal(row('1.3',1).text,'P[a]');
  assert.equal(parent(row('1.5')),row('1.4'));
  assert.equal(parent(row('1.5.2.2')),row('1.5.2'));
  assert.deepEqual(targets(row('1.5.2.2')),[row('1.5.2.1')]);
  assert.deepEqual(targets(row('1.5.3')),[row('1.5.1')]);
});

test('witness components are pink declarations visible only inside their own proof',()=>{
  const {row,targets,pins,warnings}=map(`Theory 1.
Formulators 1.1. R(,).
Axiom 1.2 (successor). For any x, there exists y such that R(x,y).
Theorem 1.3. For any x, there exists y, z such that R(x,y) and R(y,z).
Let x be arbitrary.
Conclude by successor with x, calling the witness p: p and R(x,p).
Conclude by successor with p, calling the witness q: q and R(p,q).
Conclude R(x,p) and R(p,q). QED.
Theorem 1.4. For any p, there exists y such that R(p,y).`);
  assert.deepEqual(warnings,[]);
  assert.equal(row('1.3.2',1).kind,'theoremFormulator');
  assert.equal(row('1.3.2',2).kind,'conclusion');
  assert.ok(targets(row('1.3.3'),'formulator').includes(row('1.3.2',1)));
  assert.deepEqual(pins(row('1.4')),['R[][]']);
});

test('a stored dotted label survives a shortened proof without crossing scopes',()=>{
  const {row,targets,warnings}=map(`Theory 1.
Formulators 1.1. P(), a.
Theorem 1.2. If P(a) then P(a).
[1.2.4] Assume P(a). Conclude by [1.2.4]: P(a).
Next, Conclude by [1.2.4]: P(a). QED.`);
  assert.deepEqual(targets(row('1.2.2')),[row('1.2.1')]);
  assert.deepEqual(targets(row('1.2.3')),[]);
  assert.equal(warnings.length,1);
});

test('actual applications count, while prose, hints and declarations in a sibling chapter do not',()=>{
  const {row,targets,pins,warnings}=map(`Theory 1.
Formulators 1.1. P(), a.
Axiom 1.2 (rule). P(a).
# Conclude by rule: P(a).
Theorem 1.3. P(a).
Then P(a) by rule. QED.
Theory 2.
Formulators 2.1. P(), b.
Theorem 2.2. P(b).
Conclude P(b). QED.`);
  assert.deepEqual(warnings,[]);
  assert.deepEqual(targets(row('1.3.1')),[]);
  assert.deepEqual(pins(row('1.3.1')),['P[]','a']);
  assert.ok(targets(row('2.2'),'formulator').includes(row('2.1',1)));
  assert.ok(!targets(row('2.2'),'formulator').includes(row('1.1',1)));
});

test('compact section headings and proof-local introductions preserve the declaration boundary',()=>{
  const {row,parent,targets}=map(`Theory 1.
# Section: Operators
## Subsection: Repetition
Formulators 1.1. D(,).
Theorem-Definition 1.2. F(x) = D(x,x).
Introduce F(x) = D(x,x). QED.
Theorem 1.3. For any x, F(x) = D(x,x).`);
  assert.equal(parent(row('1.2')).label,'Repetition');
  assert.equal(parent(parent(row('1.2'))).label,'Operators');
  assert.deepEqual(targets(row('1.2.1',1),'formulator'),[]);
  assert.ok(targets(row('1.2.1',2),'formulator').includes(row('1.2.1',1)));
  assert.ok(targets(row('1.3'),'formulator').includes(row('1.2',1)));
});

test('a raw proof address names the completed argument in its original scope',()=>{
  const {row,targets,parent,warnings}=map(`Theory 1.
Theorem 1.1. P.
Conclude P. QED.
Theorem 1.2. P.
Conclude @3. Conclude @5. QED.
Theory 2.
Theorem 2.1. P.
Conclude @3. QED.`);
  const proof=parent(row('1.1.1'));
  assert.equal(proof.kind,'subargument');
  assert.equal(parent(proof),row('1.1'));
  assert.deepEqual(targets(row('1.2.1')),[proof]);
  assert.deepEqual(targets(row('1.2.2')),[]); // Still in progress.
  assert.deepEqual(targets(row('2.1.1')),[]); // Unrelated theory.
  assert.deepEqual(warnings,['Main · 2 unresolved citations']);
});
