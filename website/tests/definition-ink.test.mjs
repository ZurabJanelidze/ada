// Exercise the display reader independently from the verification reader.
// The same statements, citations and proof commands must reach the checker.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

function reader(asset){
  const file=new URL('../public/assets/'+asset+'.js',import.meta.url);
  const raw=readFileSync(file,'utf8');
  const template=JSON.parse(raw.match(/^  const template=(.*);$/m)[1]);
  const ctx={addEventListener(){},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
  ctx.window=ctx;
  for(const [,attrs,body] of template.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
    if(!attrs.includes('text/plain'))runInNewContext(body,ctx);
  return raw=>ctx.readPublication({raw,ancestors:[],kernel:'65'},ctx.ADAEditorModules)
}
const display=reader('reader-display'),check=reader('reader-model');
const ink=b=>b.runs.map(r=>r.tex??r.text??'').join('');
const header=(options={})=>'// @displays v1 '+JSON.stringify({
  enabled:true,entries:[],templateSyntax:'latex',writer:'leo',renderAll:true,...options
})+'\n';
const paragraphs=[
  'Theory 1 (Names).',
  'Formulators 1.1. M(,), P(), a.',
  'Theorem-Definition 1.2 (Diagonal). D(x) = M(x,x).',
  'Introduce D(x) = M(x,x). QED.',
  'Axiom-Definition 1.3 (Laws). Let K(), L() be such that for any x, if P(x) then P(K(L(x))).',
  'Theorem 1.4. If P(a) then P(a).',
  'Assume P(a). Conclude P(a). QED.'
];
for(const [name,settings] of [['Leo',{}],['plain',{writer:undefined,renderAll:false}]]){
  test(name+' omits the naming argument and only the initial declaration of an axiom-definition',async()=>{
    const raw=header({...settings,definitionParagraphs:true})+paragraphs.join('\n');
    const model=await display(raw),reference=await check(raw);
    assert.equal(JSON.stringify(model.verification),JSON.stringify(reference.verification));
    assert.deepEqual({...model.counts},{axioms:1,theorems:2});
    const proofs=model.blocks.filter(b=>b.kind==='proof');
    assert.equal(proofs.length,1);
    assert.doesNotMatch(ink(proofs[0]),/Introduce|M\(/);
    const law=model.blocks.find(b=>ink(b).includes('Laws'));
    assert.doesNotMatch(ink(law),/Let\b|be such that/);
    assert.match(ink(law),name==='Leo'?/\\forall x\\,\(P\(x\)\\Rightarrow P\(K\(L\(x\)\)\)/:
      /For any x, if P\(x\) then P\(K\(L\(x\)\)\)/);
    assert.match(model.verification.lines.join('\n'),/Let K\(\), L\(\) be such that/);
    assert.match(model.verification.lines.join('\n'),/Introduce D\(x\)/);
  });
}
test('compact and legacy definitions keep their statements and subsequent proofs',async()=>{
  const source=paragraphs.filter((_,i)=>i!==3).join('\n');
  const compact=await display(header()+source);
  const legacy=await display(header({definitionParagraphs:true})+paragraphs.join('\n'));
  assert.deepEqual(Array.from(compact.blocks,ink),Array.from(legacy.blocks,ink));
  assert.equal(compact.blocks.filter(b=>b.kind==='proof').length,1);
});
test('a separate proof heading and QED vanish without swallowing commentary or another theorem',async()=>{
  const rows=paragraphs.slice();
  rows[3]='# A retained note.\nProof.\nIntroduce D(x) = M(x,x).\nQED.';
  const model=await display(header({definitionParagraphs:true})+rows.join('\n'));
  assert.equal(model.blocks.filter(b=>b.kind==='proof').length,1);
  const words=model.blocks.map(ink).join('\n');
  assert.match(words,/A retained note\./);
  assert.doesNotMatch(words,/Introduce |Proof\.\s*$/m);
});
test('the power set application uses the display template and keeps its quantifier',async()=>{
  const raw=header({entries:[{theory:'1',token:'℘[]',tex:'$\\mathcal P(#1)$',alternatives:[]}]})+[
    'Theory 1 (Sets).','Formulators 1.1. () is a set.',
    'Axiom-Definition 1.2 (Power set). Let ℘() be such that for any A, if A is a set then (℘(A)) is a set.',
    'Axiom-Definition 1.3. We define B = ℘(A).'
  ].join('\n');
  const model=await display(raw);
  const text=model.blocks.map(ink).join('\n');
  assert.doesNotMatch(text,/Let ℘|be such that|℘\(\)/);
  assert.match(text,/\\forall A|For any A, if /);
  assert.match(text,/\\mathcal P\(/);
  assert.match(text,/We define/);
});
test('a restricted comprehension retains its local quantifier in definitions and proof steps',async()=>{
  const entries=[
    ['⋂[]','$\\bigcap #1$'],['⋃[]','$\\bigcup #1$'],['[]∈[]','$#1\\in #2$'],
    ['{[]∈[]|[]}','$\\{#1\\in #2\\mid #3\\}$']
  ].map(([token,tex])=>({theory:'1',token,tex,alternatives:[]}));
  const equation='⋂(F) = {x∈⋃(F)|(for any A, if (A)∈(F) then (x)∈(A))}';
  const raw=header({entries,logicConvention:3,definitionParagraphs:true})+[
    'Theory 1 (Sets).','Formulators 1.1. ()∈(), ⋃(), {[]∈[]|[]}.',
    'Theorem-Definition 1.2 (Intersection). '+equation+'.','Introduce '+equation+'. QED.',
    'Theorem 1.3. '+equation+'.','Conclude by Intersection: '+equation+'. QED.'
  ].join('\n');
  const model=await display(raw);
  const blocks=model.blocks.filter(b=>b.kind==='paragraph'||b.kind==='proof').slice(1);
  assert.deepEqual(Array.from(blocks,b=>b.kind),['paragraph','paragraph','proof']);
  for(const b of blocks){
    const tex=ink(b).replace(/\\[{},]|[{}\s]/g,'');
    assert.ok(tex.includes('\\bigcapF=x\\in\\bigcupF\\mid\\forallA(A\\inF\\Rightarrowx\\inA)'),ink(b));
  }
  assert.equal(JSON.stringify(model.verification),JSON.stringify((await check(raw)).verification));
});
