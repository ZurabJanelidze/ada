import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const templates=JSON.parse(read('tools/revision/templates.json'));
const reader=read('public/assets/reader-model.js');
const html=JSON.parse(reader.match(/^  const template=(.*);$/m)[1]);
// The browser exposes KaTeX as both a global and a property of window.
// Without this binding the reader falls back to literal manuscript text.
const ctx={addEventListener(){},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
ctx.window=ctx;
for(const [,attrs,body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
  if(!attrs.includes('text/plain'))runInNewContext(body,ctx);

async function formulas(operators,examples){
  const entries=Object.entries(operators).map(([token,key])=>{
    assert.ok(templates[key],key);
    return {theory:'1',token,tex:'$'+templates[key]+'$',alternatives:[]};
  });
  const displays={enabled:true,renderAll:true,templateSyntax:'latex',entries};
  const raw=['// @displays v1 '+JSON.stringify(displays),'Theory 1 (Arithmetic).',
    'Formulators 1.1. '+entries.map(e=>e.token.replaceAll('[]','()')).join(', ')+'.',
    ...examples.map((line,i)=>'Theorem 1.'+(i+2)+'. For any a, b, c, if a = b then '+line+'.')
  ].join('\n');
  const {blocks}=await ctx.readPublication({raw,ancestors:[]},ctx.ADAEditorModules);
  const statements=Array.from(blocks).filter(b=>b.runs?.some(r=>r.heading&&/^Theorem /.test(r.text)));
  assert.equal(statements.length,examples.length);
  return statements.map(b=>{
    const tex=b.runs.findLast(r=>r.tex)?.tex;
    assert.ok(tex?.includes('='),'The reader must render the entire equality as mathematics.');
    // Ignore invisible TeX groups and spacing. Keep all visible parentheses.
    return tex.replace(/\\left|\\right|\\,|\s/g,'')
      .replaceAll('\\mathbin{\\dot{-}}','∸').replaceAll('\\cdot','⋅')
      .replaceAll('_{\\mathrm{c}}','ᶜ').replace(/[{}]/g,'');
  });
}

test('the released reader groups nested arithmetic by visible operations',async()=>{
  const actual=await formulas({'[]+[]':'Plus[][]','[]⋅[]':'Times[][]','[]^[]':'Pow[][]','[]∸[]':'Minus[][]'},[
    '((a)+(b))⋅(c) = ((a)⋅(c))+((b)⋅(c))',
    '(a)⋅((b)+(c)) = ((a)⋅(b))+((a)⋅(c))',
    '((a)+(b))^(c) = ((b)+(a))^(c)',
    '((a)⋅(b))^(c) = ((a)^(c))⋅((b)^(c))',
    '(a)∸((b)+(c)) = ((a)∸(b))∸(c)',
    '((a)+(b))+(c) = (a)+((b)+(c))',
  ]);
  assert.deepEqual(actual,[
    '(a+b)⋅c=a⋅c+b⋅c','a⋅(b+c)=a⋅b+a⋅c','(a+b)^c=(b+a)^c','(a⋅b)^c=a^c⋅b^c',
    'a∸(b+c)=(a∸b)∸c','(a+b)+c=a+(b+c)',
  ]);
});

test('the cardinal subscript leaves arithmetic grouping intact',async()=>{
  const actual=await formulas({'[]+ᶜ[]':'CAdd[][]','[]⋅ᶜ[]':'CMul[][]','[]^ᶜ[]':'CPow[][]'},[
    '((a)+ᶜ(b))⋅ᶜ(c) = ((a)⋅ᶜ(c))+ᶜ((b)⋅ᶜ(c))',
    '((a)+ᶜ(b))^ᶜ(c) = ((b)+ᶜ(a))^ᶜ(c)',
  ]);
  assert.deepEqual(actual,['(a+ᶜb)⋅ᶜc=a⋅ᶜc+ᶜb⋅ᶜc','(a+ᶜb)^cᶜ=(b+ᶜa)^cᶜ']);
});
