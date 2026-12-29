// Two Principles proofs, including a classified observation and a reverse substitution.
const q=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const text=['Theory 1 (Equality).',
 'Theorem (reflexivity of equality) 1.1. For any x, we have x=x.',
 'Proof. Let x be arbitrary. Let v() be such that v(x). Conclude v(x). We have shown x = x. We have shown that for any x, we have x = x. QED.',
 'Theorem 1.2. For any x, y, if x=y then y=x.',
 'Proof. Suppose x=y. We clearly have  y=y. From  y=y, by substitution we get y=x. QED.'].join('\n');
let hash=5381;
for(const c of text+'\n')hash=Math.imul(hash,33)^c.charCodeAt(0);
const settings={writer:'leo',enabled:true,entries:[],depthClasses:{metric:'depthUnits',limits:['8','12','16'],
 classes:'01',source:'5.'+(hash>>>0).toString(36),stamps:['1.1','1.2']}};
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+text],'Equality.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const limit=q('#limit');limit.value='3';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);await wait(300);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
const all=s=>Array.from(document.querySelectorAll(s));
await until(()=>all('.nbProofStart').length===2);await wait(150);
const verdicts=all('.nbVerdict').map(n=>n.dataset.state);
assert(verdicts.join()==='confirmed,confirmed','Expected both proofs confirmed '+verdicts+' '+all('.nbWarning,.nbVerdict').map(n=>n.title)+' '+q('#output')?.innerText.slice(-500));
assert(view.state.doc.toString()===text,'The proof was overwritten');
const mark=all('.nbProofStart')[1];mark.scrollIntoView({block:'center'});await wait(100);
const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
 {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
const panel='.leoFitchDialog[open] ';
await until(()=>q(panel+'.fitchPage'));await wait(160);
q(panel+'.fitchReasonToggle').click();
const why=all(panel+'.fitchStep[data-origin=user] .fitchReasonText').map(n=>n.textContent);
assert(why.some(s=>s.includes('Observation')&&s.includes('reflexivity of equality')),'No observation cited '+why);
assert(why.some(s=>s.includes('x = y')&&s.includes('reverse')&&s.includes('y=y')),'Missing reverse direction '+why);
q(panel+'button[data-language=python]').click();
const replay=()=>all(panel+'.fitchStep[data-origin=search] .fitchCode').map(n=>n.textContent).join('\n');
await until(()=>replay().length,25000);
const python=replay();
assert(!python.includes('ada.argument(')&&/\.conclude\(.+['"]y['"]/.test(python),'Expected previous result applied to y. '+python);
return {verdicts,why,python,unchanged:true}
