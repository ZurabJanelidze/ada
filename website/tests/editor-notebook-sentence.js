// Run with tools/preview_test.py. The notebook edits a projected paragraph,
// while the expression viewer reads offsets in the underlying manuscript.
const q=s=>document.querySelector(s),assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#languageMode')&&q('#viewMenu')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const manuscript=[
 'Theory 1 (Sentences).',
 'Formulators 1.1. a, P(), Q().',
 'Axiom 1.2. Q(a).',
 '# Compare {{P(a)}} with {{Q(a)}}.',
 'Theorem 1.3. If P(a) then P(a).',
 '[1.3.1] Assume P(a). [1.3.2] Conclude as in Axiom 1.2. Conclude as in [1.3.1]. QED.'
].join('\n');
const files=new DataTransfer(),upload=q('#upload');
files.items.add(new File([manuscript],'Sentences.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
q('#run').click();await until(idle,30000);
const mode=q('#languageMode'),box=()=>q('.nbType');
assert(q('#nbSentenceAda').hidden,'Notebook transcript should be hidden in Source');
mode.value='notebook';mode.dispatchEvent(new Event('change',{bubbles:true}));

// Unlike .click(), mouse activation moves focus unless the press is cancelled.
// Leave time for the notebook's deferred blur handler while View is open.
function mouse(selector){
 const node=q(selector);
 assert(node?.getClientRects().length&&!node.disabled,'Unavailable control '+selector);
 const init={bubbles:true,cancelable:true,detail:1,button:0,pointerType:'mouse',isPrimary:true};
 const press={...init,buttons:1};
 if(node.dispatchEvent(new PointerEvent('pointerdown',press))&&
    node.dispatchEvent(new MouseEvent('mousedown',press)))node.focus({preventScroll:true});
 node.dispatchEvent(new PointerEvent('pointerup',init));
 node.dispatchEvent(new MouseEvent('mouseup',init));
 node.dispatchEvent(new MouseEvent('click',init))
}
async function open(line){
 const selector='.nbHit[data-line="'+line+'"]';
 await until(()=>q(selector),20000);q(selector).click();
 await until(()=>box()?.dataset.line===String(line))
}
async function inspect(needle,expected,source){
 const before=view.state.doc.toString();
 const text=box().textContent,line=box().dataset.line,start=text.indexOf(needle);
 assert(start>=0,'Missing '+needle+' in '+text);
 const pos=start+Math.floor(needle.length/2);
 getSelection().collapse(box().firstChild,pos);
 await wait(60);
 mouse('#viewMenu');await wait(150);
 mouse('#viewMenuPanel #nbSentenceAda');
 await until(()=>q('#dialog').open);
 const details=()=>needle+' on line '+line+' — '+q('#dialog').innerText;
 assert(q('#dialogTitle').textContent.toLowerCase().includes('expression')&&q('#dialog .expressionView'),details());
 assert(q('#dialog .expressionSource')?.textContent.includes(source),details());
 await until(()=>!q('#dialog .expressionView').textContent.includes('Translating'),30000);
 assert(q('#dialog .expressionView .adSample pre')?.textContent===expected,details());
 mouse('#close');await wait(150);
 assert(!q('#dialog').open&&mode.value==='notebook'&&box()?.dataset.line===line&&
   document.activeElement===box(),'Lost notebook focus after '+needle);
 const sel=getSelection();
 assert(box().textContent===text&&sel.isCollapsed&&sel.focusNode===box().firstChild&&sel.focusOffset===pos,
   'Lost caret after '+needle+' at '+pos+' in '+text);
 assert(view.state.doc.toString()===before,'Inspection changed the manuscript after '+needle)
}
await open(6);
assert(box().textContent.includes('(Assumption 1)')&&box().textContent.includes('(Conclusion 1)'),
 'Expected projected proof labels in '+box().textContent);
// Without reversing the Proof prefix and both labels, this caret lands in
// the following sentence, whose result is P(a) instead of Q(a).
await inspect('Axiom 1.2','[Q[a]]','Axiom 1.2');
await inspect('in Assumption 1','[P[a]]','Conclude as in Assumption 1');
await open(5);await inspect('then','[[P[a]]:[P[a]]]','If P(a) then P(a)');
await open(4);await inspect('Q(a)','[Q[a]]','Q(a)');
assert(view.state.doc.toString()===manuscript,'Inspection changed a checked document');
// With automatic checking off, a new edit must preview the current text.
await open(5);
const at=box().textContent.lastIndexOf('P(a)');
getSelection().setBaseAndExtent(box().firstChild,at,box().firstChild,at+1);
assert(document.execCommand('insertText',false,'Q'),'Could not edit the theorem');
await wait(160);
await inspect('then','[[P[a]]:[Q[a]]]','If P(a) then Q(a)');
return {freshPreview:true,proofSentences:2,claim:true,comment:true,caretRestored:true,readOnly:true}
