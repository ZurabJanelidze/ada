import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

function reader(){
  const js=readFileSync(new URL('../public/assets/reader-display.js',import.meta.url),'utf8');
  const html=JSON.parse(js.match(/^  const template=(.*);$/m)[1]);
  const ctx={addEventListener(){},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
  ctx.window=ctx;
  for(const [,attrs,body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
    if(!attrs.includes('text/plain'))runInNewContext(body,ctx);
  return raw=>ctx.readPublication({raw,ancestors:[]},ctx.ADAEditorModules)
}
const display=reader();
async function read(source,writer,options={}){
  const settings={writer,enabled:true,entries:[],templateSyntax:'latex',groupedConjunction:true,...options};
  const book=await display('// @displays v1 '+JSON.stringify(settings)+'\nTheory 1 (Logic).\n'+source);
  return Array.from(book.blocks).filter(b=>b.kind==='paragraph'||b.kind==='proof')
}
const strip=s=>s.replace(/\\(?:,|left|right|textrm)|[{}\s]/g,'')
  .replaceAll('\\Leftrightarrow','⇔').replaceAll('\\land','∧');
const text=b=>strip(b.runs.map(r=>r.tex??r.text??'').join(''));
const left='(P(p) ∧ Q(q)) ∧ R(r)',right='P(p) ∧ (Q(q) ∧ R(r))';
const source=[
  'Theorem 1.1. ('+left+') ⇔ ('+right+').',
  'Assume '+left+'. Conclude '+right+'. QED.',
  'Theorem 1.2. P(p) ∧ Q(q) ∧ R(r).',
  'Theorem 1.3. If P(p) ∧ Q(q) and R(r) then P(p) and Q(q) ∧ R(r).',
  'Theorem 1.4. If (P(p) and Q(q)) ∧ R(r) then P(p) ∧ (Q(q) and R(r)).',
  'Theorem 1.5. If (P(p) and Q(q)) and R(r) then P(p) and (Q(q) and R(r)).'
].join('\n');

for(const writer of ['leo','anna','cole','lisa','iris','jake','tess'])
test(writer+' keeps each grouped assertion together and distinguishes component lists',async()=>{
  for(const renderAll of [false,true]){
    const [statement,proof,flat,mixed,nested,lists]=await read(source,writer,{renderAll});
    const iff=writer==='iris'?'⇔':'iff';
    const side=s=>'('+strip(s)+')';
    assert.ok(text(statement).includes(side(left)+iff+side(right)),text(statement));
    for(const expr of [left,right]){
      assert.ok(proof.runs.some(r=>r.tex&&strip(r.tex).includes(strip(expr))),text(proof))
    }
    if(writer==='leo')assert.ok(text(proof).includes('Supposethat'+strip(left)+'.Thus'+strip(right)+'.'),text(proof));
    assert.ok(flat.runs.some(r=>r.tex&&strip(r.tex).includes('P(p)∧Q(q)∧R(r)')),text(flat));
    assert.ok(text(mixed).includes('P(p)∧Q(q)andR(r)')&&text(mixed).includes('P(p)andQ(q)∧R(r)'),text(mixed));
    assert.ok(text(nested).includes('(P(p)andQ(q))∧R(r)')&&text(nested).includes('P(p)∧(Q(q)andR(r))'),text(nested));
    assert.ok(text(lists).includes('(P(p)andQ(q))andR(r)')&&text(lists).includes('P(p)and(Q(q)andR(r))'),text(lists))
  }
});

test('Leo groups conjunctions on either side of equivalence in explicit proofs',async()=>{
  for(const [formula,expected] of [
    ['((Dan is a cat) ∧ (Dan is a cat)) ⇔ (Dan is a cat)','(Danisacat∧Danisacat)⇔Danisacat'],
    ['P(p) ⇔ (P(p) ∧ P(p))','P(p)⇔(P(p)∧P(p))']
  ]){
    const [,proof]=await read('Theorem 1.1. '+formula+'.\nProof. Conclude '+formula+'. QED.','leo',{renderAll:true});
    assert.ok(text(proof).includes(expected),text(proof));
  }
});

test('unmarked manuscripts keep the previous reading of both spellings',async()=>{
  const [,proof,flat,,,lists]=await read(source,'leo',{groupedConjunction:undefined});
  assert.ok(text(proof).includes('SupposethatP(p)∧Q(q)andR(r).ThusP(p)andQ(q)∧R(r).'),text(proof));
  assert.ok(text(flat).includes('P(p)andQ(q)andR(r)'),text(flat));
  assert.ok(text(lists).includes('P(p)∧Q(q)andR(r)'),text(lists))
});

test('Leo does not fold a grouped conjunction into a component-based abbreviation',async()=>{
  const example=[
    'Theorem 1.1. If ∃(x)(R(x) ∧ ∀(y)(R(y) ⇒ (y = x))) then A(a).',
    'Theorem 1.2. (P(p) ⇔ Q(q)) ⇒ (P(p) ⇔ Q(q)).',
    'Assume (P(p) implies Q(q)) ∧ (Q(q) implies P(p)). Conclude P(p) iff Q(q). QED.'
  ].join('\n');
  const [witness,,proof]=await read(example,'leo',{uniqueExistence:true});
  assert.ok(text(witness).includes('R(x)∧')&&!text(witness).includes('\\exists!'),text(witness));
  assert.ok(text(proof).includes('(P(p)\\RightarrowQ(q))∧(Q(q)\\RightarrowP(p))'),text(proof));
});
