// Run with node --test tests/notebook-completions.test.mjs
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createRequire} from 'node:module';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=read('src/editor/ADA_Editor_v133.html');
const math=source.slice(source.indexOf('const MathInput ='),source.indexOf('const math=MathInput;'))
 .replace('return {symbols, expand};','return {symbols, expand, styles, accents};');
const code=['commands_manuscript','commands_proof','commands_math','editor_reference','notebook_completions']
 .map(name=>read('tools/'+name+'.js')).join('\n');
const {catalogue,entries}=runInNewContext(math+'\nconst math=MathInput,symEntries=Object.entries(math.symbols),groups={};\n'+
 code+'\n;({catalogue:nbCompletionCatalogue,entries:symEntries})');
const all=catalogue(),find=label=>all.find(r=>r.label===label);
test('the reference supplies safe, current, single-line completions',()=>{
 assert.equal(catalogue(),all);
 assert.deepEqual(new Set([...all].map(e=>e.category)),new Set(['sections','deductions','expressions']));
 for(const {label,insert,match,description,topic,from,to} of all){
   assert.ok(match&&insert.startsWith(match)&&description&&topic,label);
   assert.doesNotMatch(insert,/[\n\r\t«»…]|[.]{3}/,label);
   if(from!==undefined)assert.ok(0<=from&&from<=to&&to<=insert.length,label)
 }
 for(const label of ['Extension','Notation','Definition','Compute …','P(…)','R(…, …)','Bare assertion'])
   assert.equal(find(label),undefined,label)
});
test('insert only commands or editable templates, never sample assertions',()=>{
 assert.equal(find('Theorem').insert,'Theorem ');
 assert.equal(find('Truth').insert,'Truth ');
 assert.equal(find('true').insert,'true ');
 assert.equal(find('… holds').insert,'holds ');
 assert.equal(find('Reserve: …').insert,'Reserve: ');
 assert.equal(find('Proof.').insert,'Proof. ');
 assert.equal(find('QED.').insert,'QED.');
 for(const [label,expected] of [['Let … be arbitrary','Let z be arbitrary.'],['For any …','For any z, '],['Let … be such that …','Let z be such that '],['Conclude by … : …','Conclude by z: '],['\\frac{…}{…}','\\frac{z}{}']]){
   const {insert,from,to}=find(label);
   assert.equal(insert.slice(0,from)+'z'+insert.slice(to),expected)
 }
});
test('exact symbol spelling and paired environments',()=>{
 const katex=createRequire(import.meta.url)('../public/assets/katex.js');
 const symbols=new Set([...all].filter(e=>e.topic==='Symbol shortcuts').map(e=>e.insert));
 for(const [name] of entries)assert.ok(symbols.has('\\'+name),name);
 for(const env of ['tikzcd','tikzpicture','matrix','Bmatrix','bmatrix','aligned','gathered','cases','equation*','split']){
   const item=all.find(e=>e.match==='\\begin{'+env+'}');
   assert.ok(item.insert.endsWith('\\end{'+env+'}')&&item.to>item.from,env)
 }
 for(const e of all)if(e.topic==='Math environments'&&e.match.startsWith('\\begin{'))
   assert.doesNotThrow(()=>katex.renderToString(e.insert,{displayMode:true,throwOnError:true}),e.label)
});
