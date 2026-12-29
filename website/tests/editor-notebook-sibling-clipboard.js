// Run with tools/preview_test.py. Both directions introduce the same
// names afresh. The second assumption must close the first subproof.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const settings={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:true,
 implicitPremises:[{theory:'1',enabled:true},{theory:'2',enabled:true,exceptTokens:['x']}]};
const step=(n,lead,part)=>'['+n+'.1.1] '+lead+' F(x). Conclude as in ['+n+'.1.1]#'+part+
 '. ['+n+'.1.3] Now '+lead[0].toLowerCase()+lead.slice(1)+' F(x). Conclude as in ['+n+'.1.3]#'+part+'. QED.';
// The theorem declares x first even though F(x) mentions F first.
const names='x, F()';
const proof=n=>step(n,'Let '+names+' be such that',3);
const visible=n=>'Proof. '+(n===1?step(n,'Assume we are given',1):step(n,'Let x be such that we are given',2))
 .replace('['+n+'.1.1]','(Assumption 1)').replace('['+n+'.1.1]','Assumption 1')
 .replace('['+n+'.1.3]','(Assumption 2)').replace('['+n+'.1.3]','Assumption 2');
const initial=[1,2].flatMap(n=>['Theory '+n+' (Example '+n+').',
 'Theorem '+n+'.1. For any '+names+', F(x) iff F(x).',proof(n)]).join('\n');
const input=q('#upload'),dt=new DataTransfer();
dt.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+initial],'Siblings.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const buffer=()=>q('.nbType'),source=()=>view.state.doc.toString();
const select=(a=0,b=buffer().textContent.length)=>getSelection().setBaseAndExtent(buffer().firstChild,a,buffer().firstChild,b);
function transfer(type,payload=''){
 const clipboardData=new DataTransfer();
 if(payload)clipboardData.setData('text/plain',payload);
 const handled=!buffer().dispatchEvent(new ClipboardEvent(type,{clipboardData,bubbles:true,cancelable:true}));
 assert(handled,'Missing '+type+' handler');
 return clipboardData.getData('text/plain')
}
for(const n of [1,2]){
 const hit='.nbHit[data-line="'+3*n+'"]';
 await until(()=>q(hit),20000);q(hit).click();
 await until(()=>buffer()&&document.activeElement===buffer());
 const text=buffer().textContent,expected=visible(n);
 select();
 const copied=transfer('copy');
 assert(copied===expected,'Wrong proof on clipboard. '+copied);
 const start=text.indexOf('Now '),end=text.indexOf(' Conclude',start);
 select(end,start);
 assert(transfer('copy')===expected.slice(expected.indexOf('Now '),expected.lastIndexOf(' Conclude')),
   'Wrong wording in a backwards selection');
 select();
 assert(transfer('cut')===expected&&!view.state.doc.line(3*n).text,'Cut left part of the proof behind');
 transfer('paste',copied);
 assert(view.state.doc.line(3*n).text===proof(n),'Cut and paste changed the proof');
 // Clear any remembered declarations, then paste plain text after the opener.
 select(0,6);assert(transfer('copy')==='Proof.','Wrong opener');
 select(7);transfer('paste',copied);
 const raw=view.state.doc.line(3*n).text;
 assert(!raw.includes('Proof.')&&raw.includes('['+n+'.1.1]#3')&&raw.includes('['+n+'.1.3]#3'),
   'Pasting changed the opener or the internal references. '+raw);
 select();assert(transfer('copy')===expected,'A second copy changed the proof');
}
// A proof and its statement can arrive as plain text in one paste.
// A paragraph break before the second direction must preserve its scope.
async function focus(i){
 const selector='.nbHit[data-line="'+i+'"]';
 await until(()=>q(selector));q(selector).click();
 await until(()=>buffer()&&document.activeElement===buffer())
}
await focus(2);select();
const title=transfer('copy');
assert(title==='Theorem 1.1. We always have: F(x) iff F(x).','Incorrect iff heading. '+title);
await focus(3);select();transfer('cut');
await focus(2);select();transfer('cut');
transfer('paste',title+'\n'+visible(1).replace(' (Assumption 2)','\n(Assumption 2)'));
assert(view.state.doc.line(2).text==='Theorem 1.1. For any x, F(), F(x) iff F(x).','Lost shared inputs');
assert(view.state.doc.line(3).text+' '+view.state.doc.line(4).text===proof(1),'Multiline paste changed the proof');
// Input from a theory which hides x is still valid where x is shown.
// Both selectors have to be translated again in the destination.
await focus(8);select();
const foreign=visible(1);
transfer('paste',foreign);
assert(view.state.doc.line(8).text===proof(2),'Lost a reference across display settings');
select();assert(transfer('copy')===visible(2),'The new theory should display x and #2');
const pasted=source();
// Inside a proof Run checks only that proof. Leave it before checking the full fixture.
await focus(2);q('#run').click();await until(idle,30000);
await until(()=>document.querySelectorAll('.nbVerdict[data-state="confirmed"]').length===2,20000);
assert(source()===pasted,'Checking a pasted proof changed the manuscript');
return {siblings:true,backwards:true,partial:true,plain:true,combined:true,otherTheory:true,confirmed:2};
