// User wording and the formal interpretation must survive independent edits,
// a changed source offset, a view change and an actual .ada round trip.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),field=()=>q('.nbType'),hit=n=>q('.nbHit[data-line="'+n+'"]');
const ink=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
const source=()=>view.state.doc.toString();
const change=value=>{mode.value=value;mode.dispatchEvent(new Event('change'))};
async function open(raw){
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([raw],'Spelling.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 change('notebook');await until(()=>hit(2))
}
const select=async n=>{hit(n).click();await until(()=>field()?.dataset.line===String(n))};
const type=s=>{for(const c of s)assert(document.execCommand('insertText',false,c),'Focus lost at '+c)};
async function enter(n){
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await until(()=>hit(n)&&field()?.dataset.line===String(n))
}
const header='Theory 1 (Wording).\n# Introduction.';
const settings={writer:'leo',enabled:true,entries:[],renderAll:true};
const statement='Theorem 1.1. For any x, y, F() if x = y, F(x) then F(y).';
const proof='Proof. Let x, y, F() be such that x = y, F(x). Conclude F(y). QED.';
await open('// @displays v1 '+JSON.stringify(settings)+'\n'+header);
q('#nbWrite').click();await until(()=>field()?.dataset.line==='3');
type(statement);await wait(160);
assert(field().textContent===statement,'Recognizing the statement changed its wording '+field().textContent);
await enter(4);
type(proof.slice(0,-5));await wait(160);
assert(field().textContent===proof,'Recognizing the proof changed its wording '+field().textContent);
await select(2);
const check=()=>{
 const text=ink();
 assert(text.includes('Foranyx,y,F()if')&&text.includes('Letx,y,F()besuchthat')&&text.includes('ConcludeF(y).'),'Changed user wording '+text)
};
check();
change('source');await until(()=>mode.value==='source');
const extra='\nTheorem 1.2. For any a, b, H() if a = b, H(a) then H(b).\n[1.2.1] Let a, b, H() be such that a = b, H(a). Conclude by [1.2.1]#4 with H(): H(b). QED.';
view.dispatch({changes:{from:view.state.doc.length,insert:extra},userEvent:'input.paste'});
view.dispatch({changes:{from:view.state.doc.line(2).to,insert:' More.'},selection:{anchor:1},userEvent:'input.type'});
view.dispatch({selection:{anchor:0}});
await wait(120);
const shown=cm.innerText.replace(/[\s\u200b]/g,'');
assert(shown.includes('Forany')&&shown.includes('besuchthat')&&shown.includes('ConcludebyAssumption1#4with'),'Source changed a sentence '+shown);
change('notebook');await until(()=>hit(6));check();
const details=()=>assert(/Concludeby(?:Assumption|Assump\.|A\.)1#4withH\(\):H\(b\)\./.test(ink()),'Hidden citation details '+ink());
details();
const click=HTMLAnchorElement.prototype.click;
async function download(){
let file;
HTMLAnchorElement.prototype.click=function(){
 if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
 else click.call(this)
};
try{
 q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
 await until(()=>file)
}finally{HTMLAnchorElement.prototype.click=click}
return file
}
const prior=source(),saved=await download();
assert(saved.endsWith(prior),'File changed the source');
await open(saved);await until(()=>hit(6));check();details();
assert(source()===prior,'Reopening changed the source');
await select(4);assert(field().textContent===proof,'Reopening lost the editable wording '+field().textContent);
// Clipboard prose uses the same interpretation as typed prose. Do not
// expand its binders behind the author's back when leaving the step.
const pasted='Assume we are given x = y, F(x). Conclude F(y). QED.';
const clipboardData=new DataTransfer();
clipboardData.setData('text/plain',pasted);
getSelection().setBaseAndExtent(field().firstChild,7,field().firstChild,field().textContent.length);
field().dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
await wait(140);await select(2);
assert(view.state.doc.line(4).text==='Proof. '+pasted,'Pasting injected words '+view.state.doc.line(4).text);
await select(4);
assert(field().textContent==='Proof. '+pasted,'Pasting changed editable words '+field().textContent);

// Start with a generated manuscript. A user may choose equivalent notation
// within a statement or proof without exposing its underlying commands.
const original=['Theory 1 (Notation).','# Start.',
 'Theorem 1.1. P(x) or Q(x).',
 'Theorem 1.2. For any x, we have P(x) implies Q(x).',
 'Theorem 1.3. If P(a) then (Q(a) ⇒ R(a)).',
 'Theorem 1.4. ∀(z)(∃(t)(P(z) ⇒ Q(t))).',
 'Assume P(z) or Q(z). Conclude R(z) or S(z). QED.'].join('\n');
const docWith=profile=>'// @displays v1 '+JSON.stringify(profile)+'\n'+original;
await open(docWith(settings));await until(()=>hit(7));
async function disjunction(n){
 await select(n);
 const node=field(),at=node.textContent.indexOf(' or ')+1;
 assert(at>0,'No disjunction in '+node.textContent);
 getSelection().setBaseAndExtent(node.firstChild,at,node.firstChild,at+2);
 type('∨');
 // Navigate without waiting for the deferred typing batch.
 await select(2)
}
await disjunction(3);await disjunction(7);
const preserved=()=>ink().includes('P(x)∨Q(x)')&&ink().includes('SupposethatP(z)∨Q(z).ThusR(z)orS(z).');
await until(preserved);
change('source');await until(()=>mode.value==='source');
function replace(n,word,insert,userEvent){
 const line=view.state.doc.line(n),at=line.text.indexOf(word);
 assert(at>=0,'Missing '+word+' in '+line.text);
 view.dispatch({changes:{from:line.from+at,to:line.from+at+word.length,insert},userEvent})
}
replace(4,'For any x, we have P(x) implies Q(x)','∀(x)(P(x) implies Q(x))','input.paste');
replace(5,'⇒','implies','input.replace');
replace(7,' or ',' ∨ ','input');
view.dispatch({selection:{anchor:0}});
const mixed=()=>ink().includes('P(x)∨Q(x)')&&ink().includes('∀x(P(x)impliesQ(x))')&&
 ink().includes('IfP(a)then(Q(a)impliesR(a))')&&ink().includes('Foreveryz,thereexiststsuchthatifP(z),thenQ(t)')&&
 ink().includes('SupposethatP(z)∨Q(z).ThusR(z)∨S(z).');
change('notebook');await until(mixed);
const edited=source(),again=await download();
await open(again);await until(mixed);
assert(source()===edited,'Notation changed on reopening');
let latex;
try{
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.tex'))latex=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 q('#exportLatex').click();await until(()=>latex,30000)
}finally{HTMLAnchorElement.prototype.click=click}
const printed=(await latex).split('\n').filter(s=>/^\\ada(?:proof)?step\{/.test(s)).join('\n');
assert(printed.includes('\\forall')&&printed.includes('implies')&&printed.match(/\\lor\b/g)?.length===3,'LaTeX lost user notation '+printed);
const printedLines=printed.split('\n');
assert([0,1,2,4].every(i=>printedLines[i].includes('\\(')&&!printedLines[i].includes('\\adaexpr{')),
 'A typed formula can still be promoted to display '+printed);
assert(printedLines[3].includes('\\adaexpr{'),'Lost automatic layout on a writer-composed statement');
// History contains one entry per word, even when the full burst was
// delivered to the editor in one update. Retain earlier symbols on undo.
await open(docWith(settings));await until(()=>hit(7));await select(7);
const start=field().textContent.indexOf('S(z).')+4;
assert(start>3,'Missing generated conclusion');
getSelection().collapse(field().firstChild,start);
type(' ∨ T(z) and U(z)');
await select(2);
const burst=()=>ink().includes('S(z)∨T(z)');
await until(()=>burst()&&ink().includes('T(z)andU(z)'));
for(const id of ['undo','undo','redo','redo']){
 q('#'+id).click();
 await wait(120);
 assert(burst(),'Lost disjunction on '+id+' in '+ink())
}
assert(ink().includes('T(z)andU(z)'),'Lost the end of the typing burst');
// Numbered conventions in older files must also respect human input.
for(const logicConvention of [1,2,3]){
 await open(docWith({enabled:true,entries:[],renderAll:true,logicConvention}));
 await until(()=>hit(7));await disjunction(3);
 await until(()=>ink().includes('P(x)∨Q(x)'));
 assert(source()===original.replace('P(x) or Q(x)','P(x) ∨ Q(x)'),'Legacy setting changed a different formula')
}
return {notebook:true,source:true,paste:true,save:true,inputs:true,specialisations:true,parts:true,mixed:true,legacy:true,latex:true,history:true}
