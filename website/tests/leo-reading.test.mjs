import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=read('src/editor/ADA_Editor_v133.html');
const patterns=source.slice(source.indexOf('function displayApplications('),source.indexOf('// A rename starts'));
const ctx={editor:{state:{doc:{}}},lastResult:null,languageCache:null,nbPins:()=>ctx.pins};
const {etText,etParse,etInsert,etProofRange,etManuscript,leoDraftGaps,leoTraceGaps}=runInNewContext(
 patterns+['leo_reasons','leo_proof_layout','leo_reading','expression_model','expression_target']
 .map(n=>read('tools/'+n+'.js')).join('\n')+
 '\n;({etText,etParse,etInsert,etProofRange,etManuscript,leoDraftGaps,leoTraceGaps})',ctx);
const shape=node=>node.children.length?[node.label,...node.children.map(shape)]:node.label;
const visible=(body,pins=[])=>Array.from(leoDraftGaps(body,new Set(pins)),p=>body.slice(p.from,p.to));
function tree(raw,trace,pins=[]){
 ctx.pins=new Set(pins);
 const from=73,step={raw,argumentInput:true,from,physical:0},rows=[{paragraph:{}}];
 ctx.lastResult=trace?{meta:rows,rows:[{steps:[{step,result:{ignoredProse:trace}}]}]}:null;
 const range=etProofRange(rows,step,{from,to:from+raw.length});
 const lo=range.from-from,hi=range.to-from,text=raw.slice(lo,hi);
 const parsed=etParse(range.mask??text,pins,'ada',true);
 const root=etManuscript(parsed,text);
 assert.equal(etText(root),text);
 return {root,edit:(path,next)=>raw.slice(0,lo)+etText(etInsert(root,path,etParse(next)))+raw.slice(hi)}
}

test('only matching pins and mathematical syntax are protected in a pending reading',()=>{
 assert.deepEqual(visible('x is red'),['is red']);
 assert.deepEqual(visible('x is red',['[] is red']),[]);
 assert.deepEqual(visible('x is red',['x is red']),[]);
 assert.deepEqual(visible('x is redder',['[] is red']),['is redder']);
 assert.deepEqual(visible('x is blue and y is red',['[] is red']),['is blue']);
 assert.deepEqual(visible('x is a group',['[] is group']),[]);
 assert.deepEqual(visible('x is group',['[] is a group']),[]);
 assert.deepEqual(visible('clearly a is red'),['clearly','is red']);
 assert.deepEqual(visible('Goal 1'),[]);
 assert.deepEqual(visible('P(x) is false or Q(y) is true'),[]);
 assert.deepEqual(visible('plainly [x is red] and F(p, q) indeed'),['plainly','indeed']);
 assert.deepEqual(visible('clearly $x \\in A$'),['clearly']);
});

test('the leaf edit cannot overwrite introductory or trailing prose',()=>{
 for(const trace of [null,[['initially i is red','i',[[10,11]]]]]){
   const {root,edit}=tree('initially i is red',trace);
   assert.equal(shape(root),'i');
   assert.equal(edit([],'P(x)'),'initially P(x) is red')
 }
 const {root,edit}=tree('x is red',null,['[] is red']);
 assert.deepEqual(shape(root),['is red','x']);
 assert.equal(edit([0],'y'),'y is red')
});

test('a truth assertion leaves just the predicate editable and preserves the wording',()=>{
 const {root,edit}=tree('F(x) is true');
 assert.deepEqual(shape(root),['F()','x']);
 assert.equal(edit([0],'y'),'F(y) is true');
 assert.equal(edit([],'G(z)'),'G(z) is true');
 const both=tree('F(x) is true and G(y) is false');
 assert.deepEqual(shape(both.root),['and',['F()','x'],['¬',['G()','y']]]);
 assert.equal(both.edit([0,0],'t'),'F(t) is true and G(y) is false');
 assert.deepEqual(shape(tree('x is true',null,['[] is true']).root),['is true','x']);
 assert.deepEqual(shape(tree('F(x) is true',null,['P[] is true']).root),['F()','x'])
});

test('separated expressions retain their original prose through branch edits',()=>{
 const phrase='𝑥 besides 𝑦';
 for(const trace of [null,[[phrase,'𝑥, 𝑦',[[0,2],[11,13]]]]]){
   const {root,edit}=tree(phrase,trace);
   assert.deepEqual(shape(root),[',','𝑥','𝑦']);
   assert.equal(edit([1],'Q(q)'),'𝑥 besides Q(q)')
 }
 const words='x is red and y is blue';
 for(const trace of [null,[[words,'x and y',[[0,1],[9,14]]]]]){
   const {root,edit}=tree(words,trace);
   assert.deepEqual(shape(root),['and','x','y']);
   assert.equal(edit([0],'p'),'p is red and y is blue')
 }
 const {root,edit}=tree('x is red; y is blue');
 assert.deepEqual(shape(root),[',','x','y']);
 assert.equal(edit([1],'z'),'x is red; z is blue');
 assert.deepEqual(shape(tree('P(x), clearly, Q(y)').root),[',',['P()','x'],['Q()','y']]);
});

test('checked readings use the exact occurrence and leave repeated terms in place',()=>{
 const raw='x is red, x is red',trace=Array(2).fill(['x is red','x']);
 assert.deepEqual(Array.from(leoTraceGaps(raw,trace),g=>g.from),[1,11]);
 const {root,edit}=tree(raw,trace);
 assert.deepEqual(shape(root),[',','x','x']);
 assert.equal(edit([1],'z'),'x is red, z is red')
});
