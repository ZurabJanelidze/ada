import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=read('src/editor/ADA_Editor_v133.html');
const mathInput=source.slice(source.indexOf('const MathInput ='),source.indexOf('const math=MathInput;'))
  .replace('return {symbols, expand};','return {symbols, expand, styles, accents};');
const group={all:new Map()};
const context={
  active:{displays:{enabled:true}},
  referencePins:(_,g)=>g.all,
  visualCatalogue:()=>({at:()=>group,resolve:(_,d)=>d})
};
const {nbLatex:convert,math}=runInNewContext(mathInput+'const math=MathInput;\n'+read('tools/notebook_latex.js')+
  '\n;({nbLatex,math})',context);
const typed=(s,prose=false,line=-1)=>[...s].reduce((v,c)=>convert(v+c,false,prose,line),'');
test('all existing symbol codes and shortcuts',()=>{
  for(const [code,symbol] of Object.entries(math.symbols))
    assert.equal(convert('\\'+code,true),symbol,code);
  for(const code of ['\\mathbb{Q}','\\mathcal{S}','\\bar{a}','\\mathbf{f}','\\_{17}','\\^{ik}'])
    assert.equal(typed(code),math.expand(code),code);
});
test('typing, completion and paste',()=>{
  assert.equal(convert('\\in'),'\\in');
  assert.equal(convert('\\in',true),'∈');
  assert.equal(typed('\\infty '),'∞ ');
  assert.equal(typed('Theorem 1.1. \\alpha \\neq \\beta.'),'Theorem 1.1. α ≠ β.');
  assert.equal(typed('x_1 + y^{12} + z_i.'),'x₁ + y¹² + zᵢ.');
  assert.equal(typed('P(\\alpha) \\Rightarrow Q(\\beta).'),'P(α) ⇒ Q(β).');
  assert.equal(typed('\\forall(x)(P(x) \\lor Q(x)).'),'∀(x)(P(x) ∨ Q(x)).');
  assert.equal(typed('\\left(\\alpha\\,\\cdot\\,x\\right).'),'(α ⋅ x).');
  assert.equal(typed('A \\subseteq \\mathbb{R}.'),'A ⊆ ℝ.');
  assert.equal(typed('P(\\frac{1}{\\sqrt{x}}).'),'P(((1) / (√(x)))).');
  assert.equal(typed('\\sqrt[3]{x}.'),'∛(x).');
  assert.equal(typed('\\sqrt[5]{x}.'),'\\sqrt[5]{x}.');
  assert.equal(typed('\\alpha{}x.'),'αx.');
  assert.equal(typed('Axiom $\\alpha = \\alpha$.'),'Axiom α = α.');
  assert.equal(typed('Axiom \\(\\beta = \\beta\\).'),'Axiom β = β.');
});
test('preserve text mode mathematics, comments and incomplete fragments',()=>{
  const examples=[
    'We use $\\sqrt{\\alpha}$, $$\\frac{1}{2}$$ and \\(\\sum_{k=1}^n x_k\\).',
    'Here is a diagram \\[\\begin{matrix}a & b\\\\c & d\\end{matrix}\\].',
    'The rule {{R(x)}} follows.'
  ];
  for(const s of examples)assert.equal(typed(s,true),s);
  assert.equal(typed('Consider \\frac{1}{\\sqrt{x}}.',true),'Consider $\\frac{1}{\\sqrt{x}}$.');
  for(const s of ['\\unknown{\\beta}','\\sqrt{\\alp','\\not_a_command','\\frac{\\alpha}','a_b_c','term_name',
    '\\foo','\\mathbb{','\\href{a}{\\alpha}','Conclude $rules.join(a,b).','Conclude $rules.join(a,b). Conclude $rules.meet(a,b).']){
    assert.equal(convert(s,true),s)
  }
});
test('local and inherited pinned templates, including name clashes',()=>{
  const add=(token,tex,i=1,owner=group)=>group.all.set(token,{group:owner,i,token,tex});
  add('Rle[][]','$#1\\leq #2$');
  add('Real','$\\mathbb{R}$',27,{});
  add('Sqrt[]','$\\sqrt{#1}$');add('Div[][]','$\\frac{#1}{#2}$');
  add('[] is in []','$#1\\in #2$');add('Small[]','$\\mathrm{S}(#1)$');
  for(const [s,expected] of [
    ['Axiom x \\leq y.','Axiom Rle(x,y).'],
    ['If x \\leq y holds then P(x).','If Rle(x,y) holds then P(x).'],
    ['Axiom x \\in \\mathbb{R}.','Axiom x is in Real.'],
    ['\\sqrt{\\frac{1}{y}}.','Sqrt(Div(1,y)).'],
    ['P(\\mathrm{S}(u)).','P(Small(u)).']
  ]){
    assert.equal(convert(s,true,false,3),expected);
    assert.equal(typed(s,false,3),expected)
  }
  assert.equal(convert('\\sqrt{1}',true,false,0),'√(1)');
  assert.equal(convert('Axiom x + y \\leq z.',true,false,3),'Axiom x + y ≤ z.');
  assert.equal(convert('Axiom x \\leq y + z.',true,false,3),'Axiom x ≤ y + z.');
  add('AltRoot[]','$\\sqrt{#1}$');
  assert.equal(convert('\\sqrt{1}',true,false,2),'√(1)');
  assert.equal(convert('\\mathbb{R}',true,true,2),'ℝ');
  context.active.displays.enabled=false;
  assert.equal(convert('\\mathbb{R}',true,false,2),'ℝ');
});

test('typing beyond existing names never converts the unchanged prefix',()=>{
  const stored='Axiom x_1 = x_1, \\alpha, $x_1$, y^2, \\mathbb{R}';
  assert.equal(convert(stored+', y_2.',true,false,-1,stored),stored+', y₂.');
  assert.equal(convert(stored,true,false,-1,stored),stored);
  assert.equal(convert('Axiom \\sqrt{z}',true,false,-1,'Axiom \\sqrt{z'),'Axiom √(z)');
  assert.equal(convert('Axiom \\alpha ',false,false,-1,'Axiom \\alp'),'Axiom α ');
});
