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

// One opener covers the headings and all the paragraphs of the argument.
await initialise('Names');
const first='# Part: First part\nWe prove Trial.\n# Subpart: Repetition\nAssume P(a). Conclude P(a).';
type('Proof.\n'+first+'\nThis completes the proof of ');
await choice('Trial');key('Tab');
type('.\nConclude as in ');
await choice('Trial');key('Tab');type('. QED.');
check(raw()===claim+'\n'+first+'\nThis completes the proof of Trial.\nConclude as in Trial. QED.',raw());
await confirm();
check((paper().match(/Proof\./g)||[]).length===1,paper());

await initialise('Paste');
const pasted=first+'\n\nNext, Conclude as in Trial. QED.';
paste('Proof.\n'+pasted);
check(raw()===claim+'\n'+pasted,raw());
await confirm();

// A paragraph split leaves even an unprefixed deduction computationally active.
await initialise('Split');
type('Proof. Assume P(a). P(a). QED.');
getSelection().collapse(field().firstChild,'Proof. Assume P(a). '.length);
key('Enter');
check(/Assume P\(a\)\. *\nP\(a\)\. QED\.$/.test(raw()),raw());
await confirm();

await initialise('Next');
const intro='Proof. We prove Trial.\nAssume P(a). Conclude P(a).\n';
type(intro+'Next, Step.\nConclude as in Trial. QED.');
check(/Next, \[[\d.]+\] Conclude as in Trial\. QED\.$/.test(raw()),raw());
await confirm();

// Select both the unmarked header and unmarked lines within its subproof.
for(const label of ['Step 1','Step 1.1','Step 1.2']){
 await initialise('Target'+label.replace(/\D/g,''));
 type(intro+'This compl');
 (await choice('This completes the proof of …')).click();
 await choice('Trial');
 (await choice('Step')).click();
 (await choice(label)).click();
 type('. Conclude as in Trial. QED.');
 await confirm()
}
return {typedNames:true,headings:true,paste:true,split:true,stepEnter:true,stepMenu:true}
