// Use tools/preview_test.py with the web or standalone editor.
// Exercise the Notebook's visible keyboard and menus, then run the checker.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute').disabled;
await until(()=>q('.cm-content')&&idle(),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const paper=()=>all('.nbPaper>svg').map(n=>n.textContent).join('').replace(/\s/g,'');
const claim=['Theory 1 (Subproofs).','Formulators 1.1. a, P().','Theorem 1.2. If P(a) then P(a).'].join('\n');
function show(name){mode.value=name;mode.dispatchEvent(new Event('change'))}
async function initialise(name){
 show('source');
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([claim],name+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 check(raw()===claim,name+' changed on import: '+raw());
 show('notebook');await until(()=>q('.nbHit[data-line="3"]'),30000);
 q('#nbWrite').click();await until(()=>field()&&field()===document.activeElement);
 if(q('#nbSuggest').getAttribute('aria-checked')!=='true')q('#nbSuggest').click()
}
const key=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
function type(text){
 for(const c of text){
   if(c==='\n')key('Enter');
   else check(document.execCommand('insertText',false,c),'Lost keyboard while typing '+text)
 }
}
function paste(text){
 const data=new DataTransfer();data.setData('text/plain',text);
 field().dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}))
}
async function choice(label){
 const items=()=>all('#nbSuggestions:not([hidden]) #nbOptions [role=option]');
 const find=()=>items().find(e=>e.firstChild.textContent.trim()===label);
 try{await until(find,4000)}
 catch{throw Error('Missing '+label+' among '+items().map(e=>e.firstChild.textContent)+'\n'+raw())}
 return find()
}
async function confirm(){
 key('Escape');
 const saved=raw();
 q('#run').click();await until(idle,30000);
 await until(()=>q('.nbVerdict[data-state="confirmed"],.nbVerdict[data-state="invalid"]'),20000);
 check(q('.nbVerdict[data-state="confirmed"]'),all('.nbWarning').map(n=>n.title).join('\n')+'\n'+raw());
 check(saved===raw(),'Confirm rewrote the manuscript: '+raw())
}

function point(at){getSelection().collapse(field().firstChild,at)}
function end(){point(field().textContent.length)}
// Type custom labels through the real command menu and cite them from
// within the same subproof. Labels remain flat even during a subproof.
await initialise('Label menus');
type('Proof. We prove Identity.\nSte');
(await choice('Step: (n).')).click();
type('7');end();type('Assume P(a).\nSte');
(await choice('Step: name.')).click();
type('First copy');end();type('Conclude as in Step (');
(await choice('Step (7)')).click();
type('.\nStep: (8). Conclude as in Step First');
(await choice('Step First copy')).click();
type('.\nNext, Step: Parent result.\nConclude as in Identity.\nConclude as in Step Parent');
(await choice('Step Parent result')).click();
type('. QED.');
const labelled=['We prove Identity.','Step: (7). Assume P(a).',
 'Step: First copy. Conclude as in Step (7).','Step: (8). Conclude as in Step First copy.',
 'Next, Step: Parent result. Conclude as in Identity.','Conclude as in Step Parent result. QED.'];
check(raw()===[claim,...labelled].join('\n'),raw());
await confirm();
for(const words of ['Step:(7).','Step:(8).','Step:Firstcopy.','StepFirstcopy','StepParentresult'])
 check(paper().includes(words),'Lost '+words+' in '+paper());

// Updating a custom sequence must also update the active editable buffer,
// or its next keystroke would revert the backing manuscript.
const start='Step: (7). Assume P(a). ',old='Step: (8). Conclude P(a). ';
const shifted=start+old+'Step: (9). Conclude P(a). Conclude as in Step (9). QED.';
for(const insert of [paste,type]){
 await initialise('Insertion '+insert.name);
 type('Proof. '+start+old+'Conclude as in Step (8). QED.');
 point(('Proof. '+start).length);
 insert(old);
 check(raw()===claim+'\n'+shifted&&field().textContent==='Proof. '+shifted,'Insert: '+raw()+'\n'+field().textContent);
 point(field().textContent.indexOf('Step: (9).')+'Step: (9).'.length);
 key('Enter');
 check(/Conclude P\(a\)\. *\nStep: \(9\)\. Conclude P\(a\)\. Conclude as in Step \(9\)\. QED\.$/.test(raw()),'Split: '+raw());
 await confirm()
}

await initialise('Paste labels');
paste('Proof.\nStep: (5).\nAssume P(a).\nStep: First case.\nConclude as in Step (5).\nConclude as in Step First case. QED.');
check(raw().endsWith('\nStep: (5). Assume P(a).\nStep: First case. Conclude as in Step (5).\nConclude as in Step First case. QED.'),raw());
await confirm();

// A custom number still counts towards the next automatic conclusion.
await initialise('Mixed labels');
type('Proof. Step.Assume P(a). Step: (9). Conclude as in Step 1. Step.Conclude as in Step (9). QED.');
check(field().textContent==='Proof. (Assumption 1) Assume P(a). Step: (9). Conclude as in Assumption 1. (Conclusion 2) Conclude as in Step (9). QED.',field().textContent);
check(raw().endsWith('[1.2.1] Assume P(a). Step: (9). Conclude as in [1.2.1]. [1.2.3] Conclude as in Step (9). QED.'),raw());
await confirm();
return {customNumbers:true,customNames:true,next:true,menu:true,insert:true,split:true,paste:true,mixed:true}
