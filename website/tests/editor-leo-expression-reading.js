// Run with tools/preview_test.py on the hosted and standalone editors.
// Test the original notebook text, its ink before/after checking and the
// native statement separately. A pending proof has no checker output yet.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const raw=()=>view.state.doc.toString(),field=()=>q('.nbType'),mode=q('#languageMode');
const dialog='.leoFitchDialog[open] ',nodes=()=>all('#expressionTreeDialog[open] .etNode');
const label=n=>n.querySelector('.etLabel')?.textContent.trim();

async function fitch(test,checked){
 const mark=q('.nbProofStart');mark.scrollIntoView({block:'center'});await wait(80);
 const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 const line=()=>q(dialog+'.fitchStep[data-origin=user] .fitchSentence');
 await until(()=>line()?.textContent.includes('Suppose'));
 const legend=cls=>getComputedStyle(q(dialog+'.fitchLegend .leo'+cls)).color;
 const expr=legend('Expression'),ignored=legend('Ignored'),verb=legend('Instruction');
 assert(new Set([expr,ignored,verb]).size===3,'Fitch legend is missing a colour');
 // A formula or a phrase may span several DOM nodes. Check every letter.
 const text=line().textContent,ink=[],walker=document.createTreeWalker(line(),NodeFilter.SHOW_TEXT);
 for(let node;node=walker.nextNode();)ink.push(...Array(node.length).fill(getComputedStyle(node.parentElement).color));
 for(const word of ['Suppose',...test.words.split(' ')]){
   const pos=text.indexOf(word),want=word==='Suppose'||word==='and'||test.instructions?.includes(word)?verb:test.skip.includes(word)?ignored:expr;
   assert(pos>=0&&ink.slice(pos,pos+word.length).every(c=>c===want),
     test.name+(checked?' confirmed':' pending')+' wrong colour for '+word+' in '+line().innerHTML)
 }
 if(checked){
   q(dialog+'button[data-language=ada]').click();
   const statement=()=>all(dialog+'.fitchCode').map(n=>n.textContent).join('\n').match(/\bAssume[ \t]+([^\n]+)/)?.[1]?.trim();
   await until(statement,25000);
   assert(statement()===test.ada,test.name+' interpreted as '+statement()+' instead of '+test.ada)
 }
 q(dialog+'.leoFitchClose').click();await until(()=>!q('.leoFitchDialog'))
}

async function tree(test,apply){
 q('.nbHit[data-line="5"]').click();await until(()=>field()?.dataset.line==='5');
 const text=field().textContent,start=text.indexOf(test.words);
 assert(start>=0,'Missing the original sentence in '+text);
 const at=start+test.words.indexOf(test.leaf);
 getSelection().collapse(field().firstChild,at);await wait(140);
 q('#viewMenu').click();await wait(120);q('#viewMenuPanel #expressionTree').click();
 await until(()=>nodes().length);
 const labels=nodes().map(label);
 assert(labels.includes(test.leaf)&&!labels.some(s=>test.skip.some(word=>s.includes(word))),
   test.name+' unexpected tree '+labels);
 if(test.ada==='[x][y]')assert(labels.includes('x')&&labels.includes('y')&&labels.length===3,'Lost a component '+labels);
 if(test.ada==='[F[x]]')assert(labels.length===2&&q('#etPreview').textContent.trim()==='F(x)','Expected just F(x) in the tree, got '+labels);
 if(test.pinned)assert(labels.length===2&&labels.includes(test.words.slice(2)),'Lost the pinned slot '+labels);
 if(!apply)q('#etCancel').click();
 else{
   nodes().find(n=>label(n)===test.leaf).click();
   const input=q('#etValue');input.focus();input.value='a';
   input.dispatchEvent(new Event('input',{bubbles:true}));
   input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
   await wait(80);assert(!q('#etApply').disabled,'Unable to apply '+test.name);q('#etApply').click()
 }
 await until(()=>!q('#expressionTreeDialog[open]'));await wait(140)
}

const cases=[
 {name:'Truth',words:'F(x) is true',skip:[],instructions:['is','true'],leaf:'x',declare:', x, F()',premise:'If F(x) then',ada:'[F[x]]'},
 {name:'PinnedTruth',words:'x is true',skip:[],leaf:'x',pinned:'is true',premise:'If x is true then',ada:'[[x] is true]'},
 {name:'Plain',words:'x is red',skip:['is','red'],leaf:'x',premise:'For any x, we have',ada:'[x]'},
 {name:'Pinned',words:'x is red',skip:[],leaf:'x',pinned:'is red',premise:'If x is red then',ada:'[[x] is red]'},
 {name:'Article',words:'x is a group',skip:[],leaf:'x',pinned:'is group',premise:'If x is a group then',ada:'[[x] is group]'},
 {name:'Typeset',math:true,words:'x is red',skip:['is','red'],leaf:'x',premise:'For any x, we have',ada:'[x]'},
 {name:'Joined',math:true,words:'x is red and y is blue',skip:['is','red','blue'],leaf:'y',premise:'For any x, y, we have',ada:'[x][y]'},
 {name:'Mixed',words:'x besides y',skip:['besides'],leaf:'y',premise:'For any x, y, we have',ada:'[x][y]'}
];
for(const test of cases){
 const source=['Theory 1 ('+test.name+').','Formulators 1.1. a, P()'+(test.pinned?', x, () '+test.pinned:test.declare||'')+'.',
   'Axiom 1.2. P(a).','Theorem 1.3. '+test.premise+' P(a).',
   'Proof. Suppose '+test.words+'. Conclude as in Axiom 1.2. QED.'].join('\n');
 const files=new DataTransfer(),input=q('#upload');
 const displays={writer:'leo',enabled:true,entries:[],renderAll:!!test.math,logicConvention:test.math?3:0};
 files.items.add(new File(['// @displays v1 '+JSON.stringify(displays)+'\n'+source],test.name+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));await until(()=>q('.nbProofStart'));
 await fitch(test,false);await tree(test,false);
 q('#run').click();await until(idle,30000);
 await until(()=>q('.nbVerdict')?.dataset.state==='confirmed');
 await fitch(test,true);
 assert(raw()===source,'Inspection changed '+test.name);
 await tree(test,true);
 const edited=source.replace('Suppose '+test.words,'Suppose '+test.words.replace(test.leaf,'a'));
 assert(raw()===edited,'Editing the tree changed surrounding prose in '+raw())
}
return cases.map(t=>t.ada)
