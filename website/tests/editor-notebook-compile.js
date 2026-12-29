// Run with tools/preview_test.py on ADA Local. Start from an empty Notebook.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),lines=()=>source().split('\n');
const field=()=>q('.nbType'),focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbPaper'));
all('button').find(n=>n.textContent==='New').click();
await until(()=>focused(1)&&source()==='');
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost typing focus at '+c+' in '+source())
}
const compileButton=()=>all('.nbCompileArgument').find(b=>b.getClientRects().length&&!b.disabled);
async function compile(language){
 const side=()=>q('.nbRight[data-line="'+lines().length+'"]');
 await until(side);await wait(320);
 assert(!q('.nbCompileArgument'),'Compile mounted before margin hover');
 const hover=()=>side().dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}));
 hover();await until(compileButton);
 const prior=jobs.length;
 side().dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
 assert(!q('.nbCompileArgument'),'Compile remained after leaving the margin');
 hover();await until(compileButton);
 assert(jobs.length===prior,'Hover called Leo');
 compileButton().click();
 const choice=()=>all('#pop button').find(b=>language.test(b.textContent));
 await until(choice);
 choice().click()
}
async function conclude(n,name){
 if(!focused(n)){q('#nbWrite').click();await until(()=>focused(n))}
 const text='Conclude ('+name+').';
 type(text);
 await until(()=>lines()[n-1]?.endsWith(text))
}
const jobs=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 if(packet?.type==='leo-clauses'||packet?.id==='structure'||packet?.id==='languages'||
    typeof packet?.id==='number'&&Array.isArray(packet.lines))jobs.push(packet.type||packet.id);
 return post.call(this,packet,...rest)
};
try{
 type('Argument (Identity).');
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 await until(()=>focused(2)&&q('.nbProofSquare'));
 type('Suppose that x, P(x). Thus P(x). QED.');
 await until(()=>focused(3));
 const argument=lines().slice(0,2).join('\n');
 assert(argument.endsWith('\nProof. Suppose that x, P(x). Thus P(x). QED.'),'Unexpected argument '+argument);
 await conclude(3,'Identity');
 await wait(500);
 assert(idle()&&!jobs.length,'Writing requested a check or translation '+jobs);
 const request=source();
 await compile(/Raw \[ADA\]/);
 const raw='[[P[]][x][P[x]]:[P[x]]]';
 await until(idle,30000);await wait(600);
 assert(/^\s*Theorem\b/.test(lines()[2])&&lines()[2].includes(raw),'Wrong raw result '+source()+' '+q('#checkStatus').textContent);
 await until(()=>all('.nbPaper>svg').some(p=>p.textContent.replace(/\s/g,'').includes(raw)));
 const first=lines()[2];
 q('#undo').click();
 assert(source()===request,'One undo must restore the entire command '+source());
 q('#redo').click();
 assert(lines()[2]===first,'Redo lost the result');
 assert(lines().slice(0,2).join('\n')===argument,'Raw compilation edited the argument');
 await conclude(4,'Identity');
 await compile(/\bLeo\b/i);
 await until(idle,30000);await wait(600);
 const text=lines()[3];
 assert((text.match(/P\(x\)/g)||[]).length>=2&&/(?:\bif\b.*\bthen\b|\bimplies\b|⇒|→)/i.test(text)&&!text.includes(raw),
   'Expected the full implication in Leo’s language, got '+text);
 assert(lines().slice(0,3).join('\n')===argument+'\n'+first,'Second compile changed earlier lines');
 await conclude(5,'Missing');
 const before=source();
 await compile(/Raw \[ADA\]/);
 await wait(500);await until(idle,30000);
 assert(source()===before&&lines().filter(s=>/^\s*Theorem\b/.test(s)).length===2,'Unknown name wrote a theorem '+source());
 // A valid final deduction cannot excuse an earlier error. Check the
 // second argument first, leaving the first one entirely unread.
 async function fresh(){
   all('button').find(n=>n.textContent==='New').click();
   await until(()=>focused(1)&&source()==='')
 }
 async function heading(text,n){
   type(text);
   field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
   await until(()=>focused(n))
 }
 await fresh();
 const from=jobs.length;
 await heading('Argument (First).',2);
 type('Suppose that x, P(x). Thus P(x). QED.');
 await until(()=>focused(3));
 await heading('Argument (Second).',4);
 type('Suppose that y, R(y). Thus Q(y). Thus R(y). QED.');
 await until(()=>focused(5));
 await conclude(5,'Second');
 const written=source(),verdict=n=>q('.nbRight[data-line="'+n+'"] .nbVerdict');
 await until(()=>verdict(1)&&verdict(3));
 assert(jobs.length===from,'Writing started the reader');
 verdict(3).click();
 await until(()=>idle()&&verdict(3)?.dataset.state==='invalid',30000);
 assert(verdict(1).dataset.state==='unchecked'&&jobs.slice(from).filter(j=>j==='leo-clauses').length===1,
   'Confirm reached into an unrelated argument');
 await compile(/Raw \[ADA\]/);
 await until(idle,30000);await wait(500);
 assert(source()===written,'An invalid argument wrote a theorem '+source());
 verdict(1).click();
 await until(()=>idle()&&verdict(1)?.dataset.state==='confirmed',30000);
 assert(verdict(3)?.dataset.state==='invalid','Checking the first argument lost the second verdict');
 // A theorem in a theory must have a working proof link.
 await fresh();
 await heading('Theory (Logic).',2);
 await heading('Argument (Identity).',3);
 type('Suppose that x, P(x). Thus P(x). QED.');
 await until(()=>focused(4));
 await conclude(4,'Argument 1.1');
 await compile(/Leo/i);
 await until(idle,30000);await wait(650);
 assert(lines()[4]==='Proof of Theorem 1.2 by Argument 1.1.','Missing proof link '+source());
 q('#run').click();
 await until(idle,30000);await wait(560);
 assert(!q('.nbWarning')&&verdict(2)?.dataset.state==='confirmed'&&verdict(4)?.dataset.state==='confirmed',
   'Failed to verify generated theorem '+q('#checkStatus').textContent);
 assert(all('.nbProofStart').length===1&&all('.nbProofSquare').length===1,'Wrong number of proof marks');
 return {onDemand:true,raw:true,readable:true,argumentPreserved:true,undo:true,unknownRejected:true,
   invalidDeductionRejected:true,independent:true,linkedTheorem:true}
}finally{
 Worker.prototype.postMessage=post
}
