// Run on either editor with tools/preview_test.py. Keep the compact
// search instruction so the underlying proof can be inspected in Fitch.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
assert(q('#proofKernel').value==='64','Expected the v64 kernel');
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const show=name=>{mode.value=name;mode.dispatchEvent(new Event('change'))};
const source=[
 'Theory 1 (Goals).','Formulators 1.1. a, P(), Q(), R().',
 'Axiom 1.2. If P(a) then Q(a).',
 'Theorem 1.3. If P(a) then Q(a).',
 'Proof. Suppose that obviously P(a) indeed.',
 '(Goal 1) Our goal is to prove that Q(a).',
 'Prove Goal 1. QED.',
 'Theorem 1.4. If P(a) then P(a).',
 'Proof. Assume P(a). We want to prove P(a) (Goal 1). Prove Goal 1. QED.',
 'Theorem 1.5. If P(a) then P(a).',
 'Proof. Assume P(a). We would like to show Q(a); R(a). Conclude P(a). QED.',
 'Theorem 1.6. If R(a) then Q(a).',
 'Proof. Assume R(a). We wish to show Q(a) (Goal 1). Prove Goal 1. QED.',
 'Theorem 1.7. If R(a) then P(a).',
 'Proof. Assume R(a). (Goal 1) Let us try to prove P(a). Conclude as in Goal 1. QED.'
].join('\n');
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source],'Goals.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
show('notebook');await until(()=>q('.nbProofStart'));
const limit=q('#limit');limit.value='4';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);await wait(400);
const verdicts=all('.nbVerdict').map(n=>n.dataset.state);
assert(verdicts.join()==='confirmed,confirmed,confirmed,invalid,invalid',
 'A goal supplied evidence or spoiled a valid proof '+verdicts+' '+all('.nbWarning').map(n=>n.title));
assert(view.state.doc.toString()===source,'Rewrote a goal');
const mark=q('.nbProofStart');mark.scrollIntoView({block:'center'});await wait(80);
const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',{clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
const dialog='.leoFitchDialog[open] ';
await until(()=>q(dialog+'.fitchStep[data-origin=search]'),17000);
const user=all(dialog+'.fitchStep[data-origin=user]');
const colorAt=(line,part)=>{
 const walker=document.createTreeWalker(line.querySelector('.fitchSentence'),NodeFilter.SHOW_TEXT);
 for(let node;node=walker.nextNode();)if(node.textContent.includes(part))return getComputedStyle(node.parentElement).color;
 throw Error('No '+part+' in '+line.textContent)
};
const assumption=user.find(n=>n.innerText.includes('obviously')),goal=user.find(n=>n.innerText.includes('Our goal'));
assert(goal&&goal.querySelector('.fitchLineStatus').dataset.state==='note','Goal was not a note');
assert(goal.querySelector('.fitchNumber').textContent==='Goal 1','Goal label lost');
const leg=cls=>getComputedStyle(q(dialog+'.fitchLegend .'+cls)).color;
const expr=leg('leoExpression'),instruction=leg('leoInstruction'),ignored=leg('leoIgnored');
assert(new Set([expr,instruction,ignored]).size===3,'Legend missing a colour');
for(const [line,word,expected] of [[assumption,'Suppose',instruction],[assumption,'obviously',ignored],
 [assumption,'indeed',ignored],[assumption,'P',expr],[goal,'goal',instruction],[goal,'Q',expr]])
 assert(colorAt(line,word)===expected,word+' has '+colorAt(line,word)+' instead of '+expected);
const code=()=>all(dialog+'.fitchCode').map(n=>n.textContent).join('\n');
q(dialog+'button[data-language=ada]').click();
await until(()=>code().includes('#[Q[a]]'),25000);
q(dialog+'button[data-language=python]').click();
await until(()=>code().includes(".comment('[Q[a]]')"));
q(dialog+'.leoFitchClose').click();
show('ada');await until(()=>all('.explicitRow[data-kind=goal]').length===5);
assert(all('.explicitRow[data-kind=goal]')[2].textContent.includes('#[Q[a]][R[a]]'),'Goal list was not a statement');
show('python');await until(()=>q('#languageView').innerText.includes('.comment('));
const replay=q('#languageView').innerText;
assert(replay.includes(".comment('[Q[a]][R[a]]')")&&replay.includes('ada.argument(proof_5)'),'Missing goal or searched argument');
assert(view.state.doc.toString()===source,'Inspecting the proof changed it');
return {verdicts,expr,instruction,ignored,native:true,python:true,proof:true}
