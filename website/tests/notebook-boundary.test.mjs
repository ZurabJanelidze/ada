import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read=name=>readFileSync(new URL('../tools/'+name+'.js',import.meta.url),'utf8');

test('typing and undo grouping work with only a clock and a text sink',()=>{
 const timers=new Map();
 let id=0;
 const clock={
   setTimeout(fn){timers.set(++id,fn);return id},
   clearTimeout(key){timers.delete(key)}
 };
 const {NotebookInput,nbVisibleReading,nbTextChange}=runInNewContext(
   read('notebook_input')+'\n;({NotebookInput,nbVisibleReading,nbTextChange})',clock);
 const batch=[],input=new NotebookInput(value=>batch.push(value));
 const edit={pendingWord:{join:false}};
 input.push(edit,'A',1);
 edit.pendingWord={join:true};
 input.push(edit,'A(',2);
 edit.pendingWord={join:false};
 input.push(edit,'A( b',4);
 assert.equal(timers.size,1);
 assert.equal(batch.length,0);
 for(const fn of timers.values())fn();
 assert.equal(batch[0].visible,'A( b');
 assert.equal(batch[0].words[0].visible,'A(');
 assert.equal(input.pending,null);
 const shown=nbVisibleReading('For any F(), F(x).',[{from:0,to:13,words:''}]);
 assert.equal(shown.text,'F(x).');
 const changed=nbTextChange(shown,'F((x).',3);
 assert.equal(changed.source,'For any F(), F((x).');
 assert.equal(changed.text,'F((x).');
 assert.equal(nbTextChange(changed,'F().',2).text,'F().')
});

test('a soft break at a printed list separator preserves only authored words',()=>{
 const {nbVisibleReading,nbTextChange}=runInNewContext(
   read('notebook_input')+'\n;({nbVisibleReading,nbTextChange})');
 const shown=nbVisibleReading('A, B, C',[{from:6,to:6,words:'and '}]);
 assert.equal(shown.text,'A, B, and C');
 const split=nbTextChange(shown,'A, B, and\u200aC',10);
 assert.equal(split.source,'A, B, \u200aC');
 assert.equal(nbTextChange(split,'A, B, and\u200a- C',12).source,'A, B, \u200a- C');
 const authored=nbVisibleReading('A, B, and C',[{from:1,to:1,words:'!'}]);
 assert.equal(nbTextChange(authored,'A!, B, and\u200aC',11).source,'A, B, and\u200aC')
});

test('text classification works without loading the interpretation or proof engines',()=>{
 const syntax=runInNewContext(read('manuscript_syntax')+'\n;({leoStarter,leoGoalLead})');
 assert.equal(syntax.leoStarter('Assume P('),'assume');
 assert.equal(syntax.leoGoalLead('Our goal is to prove Q('),'Our goal is to prove ');
 for(const file of ['notebook_input','notebook_typing','manuscript_syntax','manuscript_authorship']){
   assert.doesNotMatch(read(file),/\b(?:Worker|leoClauseAt|leoBareBefore|leoArgumentEntries|leoExpandCompounds|leoRequest|readRequestedProofs|checkingPlan|dispatchCheck|leoPaperGroup)\b/)
 }
});

function headingScanner(){
 const html=readFileSync(new URL('../src/editor/ADA_Editor_v133.html',import.meta.url),'utf8');
 return html.slice(html.indexOf('const commentMath='),html.indexOf('function commentSpans('))+
   html.slice(html.indexOf('function* headingPieces('),html.indexOf('function headingLabel('))
}

test('the Notebook shows expressions and raw ADA without any writer or proof engine',()=>{
 const scanner=headingScanner();
 const {nbTextLine,nbInlineAtoms}=runInNewContext(
   scanner+read('notebook_raw')+read('notebook_text')+'\n;({nbTextLine,nbInlineAtoms})');
 const identity=x=>x;
 const show=text=>nbTextLine(text,identity,identity,()=>assert.fail('unexpected TeX'));
 for(const expr of ['X(x) ∨ Y(y))⇒ Z(z)','(X(x) ∨ Y(y))⇒ Z(z)','((X(x) ∨ Y(y)))','(X(x) ∨ Y(y)⇒ Z(z)']){
   const expected='\\nbformula{'+expr+'}';
   assert.equal(show('{{'+expr+'}}'),expected);
   assert.equal(show('Given {{'+expr+'}}.'),'Given '+expected+'.');
   // Only the three calls change font. Every bracket outside them stays put.
   assert.equal(show(expr),expr.replace(/[XYZ]\([xyz]\)/g,'\\nbformula{$&}'));
   assert.equal(nbInlineAtoms(expr)[0].mode,'expressions')
 }
 assert.equal(show('P(), Q(), {{x}}.'),'\\nbformula{P()}, \\nbformula{Q()}, \\nbformula{x}.');
 assert.equal(show('if P(x) then Q(x)'),'if \\nbformula{P(x)} then \\nbformula{Q(x)}');
 assert.equal(show('if P(f(x)) then Q('),'if \\nbformula{P(f(x))} then \\nbformula{Q(}');
 assert.equal(show('Given {{[x]:[y]}}.'),'Given \\nbraw{[x]:[y]}.')
});

test('Notebook quantifiers share a prefix chain and retain grouping for compound scopes',()=>{
 const {nbTextLine,nbTextSpans,nbInlineAtoms}=runInNewContext(
   headingScanner()+read('notebook_raw')+read('notebook_text')+'\n;({nbTextLine,nbTextSpans,nbInlineAtoms})');
 const show=text=>nbTextLine(text,x=>x,x=>x,()=>assert.fail('unexpected TeX'));
 for(const [source,printed] of [
   ['∀(c)(R(c) ⇒ (c = w))','∀c\u2009(R(c) ⇒ (c = w))'],
   ['∃(x₁)(∀(y′)(P(x₁,y′)))','∃x₁\u2009∀y′\u2009(P(x₁,y′))'],
   ['∀(x)(∃(y)(y feeds x))','∀x\u2009∃y\u2009(y feeds x)'],
   ['∀(x)(∃(y)(P(x,y)) ⇒ Q(x))','∀x\u2009(∃y\u2009(P(x,y)) ⇒ Q(x))']
 ]){
   const expected='Given \\nbformula{'+printed+'}.';
   assert.equal(show('Given {{'+source+'}}.'),expected);
   assert.equal(show('Given '+source+'.'),expected);
   assert.equal(nbTextSpans('{{'+source+'}}')[0].nbFormula,source);
   const atom=nbInlineAtoms('Given '+source+'.')[0];
   assert.equal(atom.from,6);
   assert.equal(atom.to,6+source.length)
 }
 for(const text of ['∀','∃(x)','∃(x)()','∀(x)(P(x)','∀()(P(x))','∃(x,y)(P(x,y))','P((x))'])
   assert.equal(show('{{'+text+'}}'),'\\nbformula{'+text+'}');
 assert.equal(show('{{[∀(x)(P(x))]}}'),'\\nbraw{[∀(x)(P(x))]}')
});

test('drag copy before layout omits expression delimiters without stripping visible braces',()=>{
 const source=read('editor_notebook');
 const slice=source.slice(source.indexOf('function nbPrintedSlice('),source.indexOf('function nbCopySelection('));
 const copy=runInNewContext(headingScanner()+read('argument_regulations')+read('notebook_typing')+
   read('notebook_input')+read('notebook_caret')+read('notebook_modes')+slice+
   '\n;(part,a,b)=>nbPlainLayout(nbPrintedSlice(part,a,b))');
 const text='Using {{[:]}} we get\u200a\u2003\u2003{{P ∧ Q}}.\u200aApply {{[[] meows at []]}}. A {set}.';
 const part={node:{textContent:text},context:{explicitComment:true}};
 for(const map of [undefined,{source:'earlier text',rows:[]},{source:text,rows:[]}]){
   part.map=map;
   assert.equal(copy(part,0,text.length),'Using [:] we get\nP ∧ Q.\nApply [[] meows at []]. A {set}.');
   assert.equal(copy(part,text.indexOf('{{')+1,text.indexOf('}}')+1),'[:]')
 }
 part.node.textContent='An unfinished {{expression';
 assert.equal(copy(part,0,part.node.textContent.length),part.node.textContent)
});

test('Leo can keep explicit grouping when rewriting an assumption',()=>{
 const write=runInNewContext(read('leo_rewrite')+'\n;leoWriteStep');
 const expr='(X(x) ∨ Y(y))⇒ Z(z)';
 assert.equal(write({cmd:'assume',raw:'Assume '+expr+'.'},'leo'),'Suppose that '+expr+'.')
});

test('a delayed clause response has no editor access and is ignored if the request is obsolete',async()=>{
 const js=read('leo_requests');
 assert.doesNotMatch(js,/\b(?:editor|notebook|document|window|active)\s*(?:\.|\?\.)/);
 const worker={postMessage(message){this.sent=message},terminate(){this.stopped=true}};
 const readProofs=runInNewContext(js+'\n;leoClauseWorker=()=>worker;readRequestedProofs',{worker,performance});
 const group={unread:true,parts:[[{text:'Assume P(x).'}]]};
 let current=true;
 const pending=readProofs([], [group],()=>current);
 assert.equal(worker.sent.type,'leo-clauses');
 assert.deepEqual(Object.keys(worker.sent).sort(),['parts','type']);
 current=false;
 worker.onmessage({data:[]});
 assert.equal(await pending,false);
 assert.equal(group.unread,true);
 assert.equal(worker.stopped,true)
});

test('Shift+Enter copies only an active list prefix, outside literal expressions',()=>{
 const next=runInNewContext(read('argument_regulations')+read('notebook_typing')+'\n;nbContinuedBullet',{active:null});
 const br='\u200a',indent='\u2003';
 function marker(text,kind='statement'){
   return next({node:{textContent:text,dataset:{kind}},context:{squareProof:true}},text.length)
 }
 for(const prefix of ['- ',indent+'- ',indent.repeat(2)+'-- ']){
   assert.equal(marker('If'+br+prefix+'P(a)'),prefix);
   assert.equal(marker('If'+br+prefix),prefix);
   assert.equal(marker('If'+br+prefix+'P(a)'+br+'then'),'')
 }
 assert.equal(marker('- P(a)','proof'),'- ');
 assert.equal(marker('Proof. -- P(a)','proof'),'-- ');
 for(const value of ['text - x','x'+br+'-y','P(a'+br+'- b)','If'+br+'- P(a','[x'+br+'- y]','$x'+br+'- y$'])
   assert.equal(marker(value),'',value)
});
