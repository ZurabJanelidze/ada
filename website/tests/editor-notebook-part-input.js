// Run with tools/preview_test.py. The printed label and the hidden typing
// field should agree throughout typing, including between the digits of #10.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const settings={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:true,
 implicitPremises:[{theory:'1',enabled:true}]};
const theorem='Theorem 1.4. For any x, y, F() if x = y, F(x) then F(y).';
const assumption='[1.4.1] Let x, y, F() be such that x = y, F(x).';
const canonical=assumption+' Conclude by [1.4.1]#4 with F(): F(y). QED.';
const manuscript=['Theory 1 (Substitution).','Formulators 1.1. a.','Formulators 1.2. b.','Formulators 1.3. c.',
 theorem,canonical,'# A literal [1.4.1]#4 in prose.'].join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+manuscript],'Substitution.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const buffer=()=>q('.nbType'),ink=()=>[...document.querySelectorAll('.nbPaper>svg')].map(n=>n.textContent).join('').replace(/\s/g,'');
const click=async n=>{
 const selector='.nbHit[data-line="'+n+'"]';
 await until(()=>q(selector),20000);q(selector).click();
 await until(()=>buffer()&&document.activeElement===buffer())
};
const write=s=>assert(document.execCommand('insertText',false,s),'Notebook lost text focus');
const proof=()=>view.state.doc.line(6).text;
const shown=text=>text.replace(/^\[1\.4\.1\]/,'(Assumption 1)').replaceAll('[1.4.1]','Assumption 1');
function match(visible,stored){
 visible=shown(visible);
 assert(buffer().textContent==='Proof. '+visible,'Expected '+visible+', saw '+buffer().textContent);
 assert(proof()===stored,'Expected '+stored+', stored '+proof());
}
const select=(a,b)=>getSelection().setBaseAndExtent(buffer().firstChild,a,buffer().firstChild,b);
function paste(text){
 const clipboardData=new DataTransfer();
 clipboardData.setData('text/plain',text);
 buffer().dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}))
}
await click(6);
match(canonical.replace('#4','#1'),canonical);
// Pasting the .ada manuscript should have exactly the same outcome as
// pasting the printed line, even when only the citation is replaced.
select(7,buffer().textContent.length);paste(canonical);
match(canonical.replace('#4','#1'),canonical);
select(7,buffer().textContent.length);paste(shown(canonical.replace('#4','#1')));
match(canonical.replace('#4','#1'),canonical);
const citation=buffer().textContent.indexOf('Assumption 1#1');
select(citation,citation+'Assumption 1#1'.length);paste('[1.4.1]#5');
match(canonical.replace('#4','#2'),canonical.replace('#4','#5'));
select(citation,citation+'Assumption 1#2'.length);paste('Assumption 1#1');
match(canonical.replace('#4','#1'),canonical);
const value=buffer().textContent;
select(value.indexOf('#1')+1,value.indexOf('#1')+2);
write('2');
match(canonical.replace('#4','#2'),canonical.replace('#4','#5'));
select(0,buffer().textContent.length);
const start=assumption+' Conclude as in [1.4.1]#2. Conclude by [1.4.1]#';
write('Proof. '+shown(start));
write('1');
match(start+'1',start.replace('#2','#5')+'4');
await until(()=>ink().includes('ConcludebyAssumption1#1Aliteral'));
write('0');
match(start+'10',start.replace('#2','#5')+'13');
await until(()=>ink().includes('ConcludebyAssumption1#10Aliteral'));
assert(document.execCommand('delete'),'Could not delete the second digit');
match(start+'1',start.replace('#2','#5')+'4');
write(': F(y)');write('.');
// F(x) already determines F(). Direct verification keeps the short text.
await wait(700);
match(start+'1: F(y).',start.replace('#2','#5')+'4: F(y).');
// An explicit request after the citation should insert it at the visible
// #1, even though the stored citation uses #4.
const prefix=start.slice(0,start.lastIndexOf('Conclude by '));
select(7+shown(prefix).length,buffer().textContent.length);
write('Conclude F(y) by Assumption 1#1');write(':');
const visible=prefix+'Conclude F(y) by [1.4.1]#1 with F().',stored=visible.replace('#2','#5').replace('#1','#4');
try{await until(()=>proof()===stored,15000)}
catch{throw Error('No inferred inputs, got '+proof()+' and '+buffer().textContent)}
match(visible,stored);
write(' QED.');
match(visible+' QED.',stored+' QED.');
await until(()=>ink().includes('ConcludeF(y)byAssumption1#1withF().'));
await click(7);
assert(buffer().textContent==='A literal [1.4.1]#4 in prose.','A comment was renumbered');
await click(6);match(visible+' QED.',stored+' QED.');
// Splitting and rejoining a paragraph must not add the hidden count again.
const at=buffer().textContent.indexOf('Conclude');
select(at,at);
const key=key=>buffer().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
key('Enter');
assert(view.state.doc.line(7).text===stored.slice(assumption.length+1)+' QED.','Enter changed the part numbers');
assert(buffer().textContent===shown(visible.slice(assumption.length+1))+' QED.','The next line exposed internal selectors');
key('Backspace');
match(visible+' QED.',stored+' QED.');
q('#run').click();await until(idle,30000);
await until(()=>q('.nbVerdict[data-state="confirmed"]'),15000);
assert(proof()===stored+' QED.','Checking changed the source');
return {typing:true,paste:true,secondPart:true,multipleDigits:true,autoWith:true,reopened:true,splitAndJoin:true,confirmed:true};
