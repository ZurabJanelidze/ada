// Run with tools/preview_test.py against the web and standalone editors.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString();
const mode=q('#languageMode');
const ink=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function open(name,text){
 show('source');
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 check(raw()===text,name+' changed on import: '+raw())
}
function type(text,at=raw().length){
 view.focus();view.dispatch({selection:{anchor:at}});
 for(const c of text)view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'})
}
async function confirm(count,valid=true){
 const saved=raw();
 show('notebook');await until(()=>q('.nbHit[data-line="4"]'),30000);
 q('#run').click();await until(idle,30000);
 const states=()=>all('.nbVerdict').map(n=>n.dataset.state);
 const error=()=>q('.nbWarning[data-severity="error"]');
 // Notebook can still be showing the previous dependent verdict while
 // the two checked paragraphs are being painted. Wait for both results.
 const final=()=>states().length===count&&states().every(s=>s==='confirmed'||s==='invalid')||(!valid&&error());
 try{await until(final,20000)}
 catch{throw Error('No final verdict for '+raw()+' '+states()+' '+all('.nbWarning').map(n=>n.title))}
 const ok=states().length===count&&states().every(s=>s==='confirmed');
 check(valid?ok:!ok&&(states().includes('invalid')||error()),'Unexpected verdict '+states()+' '+all('.nbWarning').map(n=>n.title)+'\n'+raw());
 check(raw()===saved,'Checking changed custom labels: '+raw())
}
const claim=['Theory 1 (Custom numbers).','Formulators 1.1. a, P().','Theorem 1.2. If P(a) then P(a).'].join('\n');
const first='\nWe prove Identity. Assume P(a). Conclude P(a).\nNext, Step: (7). Conclude as in Identity. ';
const rest=n=>'Step: ('+n+'). Conclude as in Step (7). Conclude as in Step ('+n+'). QED.';
const separate=[
 '# Step: (8). A comment mentioning Step (8).',
 'Theorem 1.3. If P(a) then P(a).',
 'Step: (7). We prove Claim. We prove Local. Suppose P(a). Conclude P(a).',
 'This completes the proof of Step (7). Conclude as in Claim. QED.'
].join('\n');
await open('Custom numbers',claim);
type(first+rest(8));
check(raw()===claim+first+rest(8),'Typing changed a custom label or reference: '+raw());
check(cm.innerText.replace(/\s/g,'').includes('Next,Step:(7).ConcludeasinIdentity.'),'Source lost the custom label after Next: '+cm.innerText);
const original=claim+first+rest(8)+'\n'+separate;
await open('Separate scopes',original);
await confirm(2);
for(const phrase of ['Next,Step:(7).ConcludeasinIdentity.','Step:(8).ConcludeasinStep(7).ConcludeasinStep(8).',
                     'Step:(7).WeproveClaim.','ThiscompletestheproofofStep(7).'])
 check(ink().includes(phrase),'Notebook lost '+phrase+' in '+ink());
check(!ink().includes('Step(7.')&&!ink().includes('Step(8.'),'Notebook nested a custom number: '+ink());

// Insert a new (8) between (7) and (8). The old target moves, including
// its citation. A comment and a different proof with the same numbers stay put.
show('source');
const at=original.indexOf('Step: (8).'),added='Step: (8). Conclude as in Identity. ';
const ordinary='Conclude as in Identity. ';
type(ordinary,at);
check(raw()===claim+first+ordinary+rest(9)+'\n'+separate,
      'An unlabelled deduction failed to move the following label and citation: '+raw());
view.dispatch({changes:{from:at,to:at+ordinary.length},selection:{anchor:at},userEvent:'delete.forward'});
check(raw()===original,'Removing an ordinary deduction left stale labels or citations: '+raw());
const moved=claim+first+added+rest(9)+'\n'+separate;
view.dispatch({changes:{from:at,insert:added},selection:{anchor:at+added.length},userEvent:'input.paste'});
check(raw()===moved,'The label or its reference did not move: '+raw());
q('#undo').click();check(raw()===original,'Undo did not restore both labels and references: '+raw());
q('#redo').click();check(raw()===moved,'Redo lost the updated citation: '+raw());
q('#undo').click();
type(added,at);
check(raw()===moved,'Typing the insertion renumbered a different step: '+raw());
await confirm(2);
check(ink().includes('Step:(9).ConcludeasinStep(7).ConcludeasinStep(9).'),'Notebook kept a stale citation: '+ink());

// A custom number is flat even if it is inside an ordinary subproof.
await open('Flat numbers',claim+'\nAssume P(a). Step: (7). Conclude P(a). Conclude as in Step (7). QED.');
await confirm(1);
check(ink().includes('Step:(7).ConcludeP(a).ConcludeasinStep(7).'),'Nested custom step: '+ink());
await open('No nested numbers',claim+'\nAssume P(a). Step: (1.2). Conclude P(a). QED.');
await confirm(1,false);
return {source:true,notebook:true,custom:true,flat:true,next:true,stepEnd:true,insert:true,undo:true};
