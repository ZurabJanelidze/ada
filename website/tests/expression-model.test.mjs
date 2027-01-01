import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const source=read('src/editor/ADA_Editor_v133.html');
const reader=source.slice(source.indexOf('function displayApplications('),source.indexOf('// A rename starts'));
const {etText,etParse,etForm,etInsert,etSlot}=runInNewContext(
 reader+read('tools/argument_regulations.js')+read('tools/expression_model.js')+'\n;({etText,etParse,etForm,etInsert,etSlot})');
const tokens=['P[]','Q[]','R[][]','X[]','Y[]','f[]','[] = []','[] is a set',
 '[] ∈ []','[] ∈ [] in []','{[]∈[]|[]}','⟨[][]⟩'];
const shape=t=>t.children.length?[t.label,...t.children.map(shape)]:t.label;
function intact(tree,text=etText(tree)){
 function check(t){
   assert.equal(t.children.length+1,t.gaps.length);
   assert.equal(etText(t),text.slice(t.from,t.to));
   let pos=t.from+t.gaps[0].length;
   for(const [i,child] of t.children.entries()){
     assert.equal(child.from,pos);
     check(child);
     pos=child.to+t.gaps[i+1].length
   }
   assert.equal(pos,t.to)
 }
 assert.equal(etText(tree),text);
 check(tree);
 return tree
}
const parse=(text,mode)=>intact(etParse(text,tokens,mode),text);
test('a nested English inference has its actual scoped subexpressions',()=>{
 const text='For any x, X(), if we are given (X(x) is false or Y(y) is false), then (X(x) and Y(y)) is false';
 const t=parse(text),x=['X()','x'],y=['Y()','y'];
 assert.deepEqual(shape(t),['∀',[',','x','X()'],['⇒',['∨',['¬',x],['¬',y]],['¬',['∧',x,y]]]]);
 const next=etInsert(t,[1,0,0,0,0],etParse('f(a)'));
 intact(next,text.replace('X(x) is false','X(f(a)) is false'));
 intact(t,text)
});
test('symbolic grouping, nested English binders and comma declarations',()=>{
 const p=['P()','p'],q=['Q()','q'],r=['R()','r'];
 const s='((P(p) ∧ Q(q)) ⇒ R(r)) ⇔ (P(p) ⇒ (Q(q) ⇒ R(r)))';
 assert.deepEqual(shape(parse(s)),['⇔',['⇒',['∧',p,q],r],['⇒',p,['⇒',q,r]]]);
 assert.deepEqual(shape(parse('∀(p)(P(p) ⇒ ¬Q(q))')),['∀','p',['⇒',p,['¬',q]]]);
 assert.deepEqual(shape(parse('P(p) iff there exists q such that Q(q) and R(r)')),['⇔',p,['∃','q',['∧',q,r]]]);
 assert.deepEqual(shape(parse('x, y and z be such that x = z, y = z')),
   ['Let',[',','x','y','z'],[',',['=','x','z'],['=','y','z']]]);
 assert.deepEqual(shape(parse('P(p) and: Q(q) or R(r)')),['∧',p,['∨',q,r]]);
 assert.deepEqual(shape(parse('R(,)')),'R(,)')
});
test('formulator applications use the editor’s ordered argument ranges',()=>{
 const t=parse('x ∈ {u∈A|P(u)}');
 assert.deepEqual(shape(t),['∈','x',['{∈|}','u','A',['P()','u']]]);
 intact(etInsert(t,[1,2,0],etParse('z')),'x ∈ {u∈A|P(z)}');
 assert.deepEqual(shape(parse('x ∈ A in U')),['∈ in','x','A','U']);
 assert.deepEqual(shape(parse('A is a set')),['is a set','A']);
 assert.deepEqual(shape(parse('⟨x,f(y)⟩')),['⟨⟩','x',['f()','y']]);
 assert.deepEqual(shape(parse('R(x)(y)')),['R(,)','x','y']);
 intact(etInsert(parse(' R( x,\t  𝑦 ) '),[1],etParse('f(𝑧)')),' R( x,\t  f(𝑧) ) ')
});
test('building a custom tree distinguishes slots from existing declaration names',()=>{
 assert.equal(etText(etForm('∀[][]')),'∀(□)(□)');
 assert.equal(etText(etForm('R(,)')),'R(□,□)');
 assert.equal(etText(etForm('⟨[][]⟩')),'⟨□,□⟩');
 assert.equal(etText(etForm('[] is a set')),'□ is a set');
 assert.equal(etText(etForm('[] = []')),'□ = □');
 assert.equal(etText(etForm('[]∈[]')),'□∈□');
 const template=parse('If □ then □');
 assert.equal(template.children[0].kind,'slot');
 assert.equal(parse('P()').kind,'atom');
 let root=etInsert(etSlot(),[],etForm('[] ⇒ []'));
 root=etInsert(root,[0],etForm('[] ∨ []'));
 root=etInsert(root,[0,0],etForm('P[]'));
 root=etInsert(root,[0,0,0],etForm('a'));
 root=etInsert(root,[0,1],etForm('b'));
 root=etInsert(root,[1],etForm('c'));
 intact(root,'(P(a) ∨ b) ⇒ c');
 assert.deepEqual(shape(parse(etText(root))),shape(root));
 assert.throws(()=>etInsert(root,[55],etSlot()),/existing position/)
});
test('raw ADA keeps native order and its square bracket delimiters',()=>{
 const raw=parse('[[x][P[]]:[P[x]]]');
 assert.deepEqual(shape(raw),[':',[',','x','P[]'],['P()','x']]);
 intact(etInsert(raw,[0],etForm('y')),'[[y]:[P[x]]]');
 const next=etInsert(raw,[1,0],etParse('F(y)'));
 intact(next,'[[x][P[]]:[P[F[y]]]]');
 intact(etInsert(raw,[],etForm('Q[]')),'[Q[□]]');
 const template=etInsert(parse('F[x]','raw'),[0],etForm('G[]'));
 intact(etInsert(template,[0,0],etForm('R[][]')),'F[G[R[□][□]]]');
 assert.equal(parse('A and B','raw').label,'A and B');
 assert.equal(parse('F(unfinished').children.length,0)
});
test('local edits retain literal TeX control sequences and groups',()=>{
 const t=parse('\\frac{x}{F(y)} \\in A','latex');
 assert.deepEqual(shape(t),['∈',['\\frac','x',['F()','y']],'A']);
 intact(etInsert(t,[0,1,0],etForm('b')),'\\frac{x}{F(b)} \\in A')
});

test('a grouped conjunction is a single node at each level, distinct from an and list',()=>{
 const tree=s=>intact(etParse(s,tokens,'ada',true),s);
 const p=['P()','p'],q=['Q()','q'],r=['R()','r'];
 const three=tree('P(p) ∧ Q(q) ∧ R(r)');
 assert.deepEqual(shape(three),['∧',p,q,r]);
 assert.deepEqual(shape(tree('(P(p) ∧ Q(q)) ∧ R(r)')),['∧',['∧',p,q],r]);
 assert.deepEqual(shape(tree('P(p) ∧ (Q(q) ∧ R(r))')),['∧',p,['∧',q,r]]);
 assert.deepEqual(shape(tree('P(p) and Q(q) ∧ R(r)')),['and',p,['∧',q,r]]);
 intact(etInsert(three,[1],tree('F(t) ∧ G(t)')),'P(p) ∧ (F(t) ∧ G(t)) ∧ R(r)')
});

test('bullet boundaries enclose implications, binders and local comma lists without losing source ranges',()=>{
 const br='\u200a',bullet=br+'\u2003- ';
 for(const [item,want] of [
   ['(P(p) and Q(q)) ⇒ R(p,q)',['⇒',['∧',['P()','p'],['Q()','q']],['R(,)','p','q']]],
   ['for any x, P(x), Q(x)',['∀','x',[',',['P()','x'],['Q()','x']]]],
   ['P(p), Q(q)',[',',['P()','p'],['Q()','q']]]
 ])for(const comma of ['',',']){
   const s='If'+bullet+item+comma+bullet+'P(p)'+comma+br+'then'+bullet+'Q(q)';
   const t=parse(s);
   assert.deepEqual(shape(t),['⇒',[',',want,['P()','p']],['Q()','q']]);
   intact(etInsert(t,[0,1,0],etParse('z')),s.replace(bullet+'P(p)'+comma+br+'then',bullet+'P(z)'+comma+br+'then'))
 }
 for(const s of ['F(a'+br+'- b)','x'+br+'-y','[a'+br+'- b]','-5'])
   assert.equal(etText(parse(s)),s)
});
