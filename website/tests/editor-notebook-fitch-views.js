// Run with tools/preview_test.py. This proof has one implicit declaration,
// a two-step search inside a subargument and an outer one-step citation.
const q=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id).getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const mode=q('#languageMode'),upload=q('#upload'),files=new DataTransfer();
const settings={writer:'leo',enabled:true,entries:[]};
const lines=[
 'Theory 1 (Fitch views).',
 'Formulators 1.1. a, P(), Q(), R().',
 'Axiom 1.2. For any x, if P(x) then R(x).',
 'Axiom 1.3. For any x, if R(x) then Q(x).',
 'Theorem 1.4. For any x, X() if X(x) then X(x).',
 'Proof. Assume we are given X(x).',
 '\\subproof Suppose P(a). Then Q(a). \\qed',
 'Then X(x). QED.'
];
const original=lines.join('\n');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+original],'Fitch views.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const limit=q('#limit');limit.value='4';
for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
q('#run').click();await until(idle,30000);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbProofStart')&&q('.nbDepthOpen')&&q('.nbVerdict[data-state="confirmed"]'),30000);
let doc=view.state.doc;
assert(doc.toString()===original,'The derivation replaced its written request');

const dialog='.leoFitchDialog[open]',page=()=>q(dialog+' .fitchPage');
const shown=node=>node?.getClientRects().length>0;
const control=selector=>page().querySelector('.fitchControls '+selector);
const active=b=>b.getAttribute('aria-checked')==='true'||b.getAttribute('aria-pressed')==='true';
const rows=origin=>[...page().querySelectorAll('.fitchStep')].filter(r=>shown(r)&&(!origin||r.dataset.origin===origin));
const text=(selector,origin)=>rows(origin).flatMap(row=>[...row.querySelectorAll(selector)].filter(shown))
 .map(n=>n.textContent.trim()).join(' ');
const reading=origin=>text('.fitchSentence',origin);
function untouched(){
 assert(view.state.doc===doc&&mode.value==='notebook'&&q('.nbVerdict[data-state="confirmed"]'),
   'Fitch controls changed the manuscript, main editor mode or verdict')
}
async function inspect(selector){
 const mark=q('.nbPaper '+selector);
 mark.scrollIntoView({block:'center',inline:'nearest'});await wait(50);
 const r=mark.getBoundingClientRect(),clientX=r.left+r.width/2,clientY=r.top+r.height/2;
 document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
   {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 await until(()=>page()&&control('.fitchReasonToggle'));
 untouched()
}
async function choose(kind,value){
 const selector='[data-'+kind+'="'+value+'"]';
 const option=control(selector);
 assert(shown(option),'Missing '+kind+' option '+value);
 if(!active(option))option.click();
 await until(()=>active(control(selector)));
 const selected=[...page().querySelectorAll('.fitchControls [data-'+kind+']')].filter(active);
 assert(selected.length===1,'Expected one selected '+kind);
 untouched()
}
function reasons(on){
 const toggle=control('.fitchReasonToggle');
 if(active(toggle)!==on)toggle.click();
 assert(control('.fitchReasonToggle').getAttribute('aria-pressed')===String(on),'Reason toggle out of sync');
 assert(!!text('.fitchReasonText').trim()===on,'Unexpected reason visibility '+text('.fitchReasonText'));
 untouched()
}
async function languages(nested){
 await choose('language','ada');
 await until(()=>text('.fitchCode','user').includes('P[a]'));
 const ada=text('.fitchCode');
 assert(!reading()&&ada.includes('Q[a]')&&ada.includes('X[')!==nested,'Wrong [ADA] scope '+ada);
 const intermediate=ada.indexOf('[R[a]]');
 assert(intermediate>=0&&intermediate<ada.indexOf('QED'),'[ADA] closed the scope before the derivation '+ada);
 await choose('language','python');
 await until(()=>/\.assume\(/.test(text('.fitchCode','user')));
 const python=text('.fitchCode');
 assert(!reading()&&python.includes('P[a]')&&python.includes('Q[')&&python.includes('X[')!==nested,
   'Wrong Python scope '+python);
 // Commands supplied for the last step of a subproof must precede its
 // closing command. Derive the variable name from the actual replay.
 const child=python.match(/(\w+)\.assume\(['"]\[P\[a\]\]['"]\)/)?.[1];
 const first=python.indexOf(child+'.conclude('),last=python.indexOf(child+'.restate(');
 assert(child&&first>=0&&first<last&&last<python.indexOf(child+'.end('),
   'Python closed the scope before completing its search '+python);
 await choose('filter','visible');
 await until(()=>!rows('search').length);
 assert(!rows('ada').length&&text('.fitchCode').includes('Then Q(a).')&&
   !text('.fitchCode').includes(child+'.conclude('),'Visible Python lost the request or included its search');
 await choose('filter','searched');
 await until(()=>text('.fitchCode')===python);
 await choose('language','notebook');
 assert(!text('.fitchCode')&&reading('user').includes('Then Q(a).'),'Notebook wording was not restored')
}
async function close(){
 q(dialog+' .leoFitchClose').click();await until(()=>!q(dialog));untouched()
}

await inspect('.nbProofStart');
assert(active(control('[data-filter="searched"]'))&&active(control('[data-language="notebook"]')),
 'Fitch did not start with all steps in Notebook wording');
const written=reading('user');
assert(written.includes('Assume we are given X(x).')&&written.includes('Then X(x).')&&written.includes('Then Q(a).'),
 'Lost the handwritten steps '+written);
const inferred=reading('ada'),derivation=reading('search');
assert(rows('ada').length===1&&/\bx\b/.test(inferred)&&inferred.includes('X()'),'Missing inferred declaration '+inferred);
assert(rows('search').length>=3&&derivation.includes('R(a)')&&derivation.includes('Q(a)')&&derivation.includes('X(x)'),
 'Incomplete derivation '+derivation);
reasons(true);
assert(text('.fitchReasonText','user')&&text('.fitchReasonText','search'),'Missing reasons for the request or search');
reasons(false);
await choose('filter','hidden');
assert(reading()===inferred&&!rows('search').length&&!rows('user').length,'Hidden view mixed in displayed steps');
await choose('filter','visible');
assert(reading()===written&&!rows('search').length&&!rows('ada').length,'Visible view mixed in supplied steps');
await choose('filter','searched');
assert(reading('user')===written&&reading('ada')===inferred&&reading('search')===derivation,'Restoring all steps changed the proof');
await languages(false);
await close();

// The dialog must keep the selected scope through every language change.
// The outer declaration and final citation do not belong to this scope.
await inspect('.nbDepthOpen');
await choose('filter','searched');
const local=reading('user');
const localSearch=reading('search');
assert(local.includes('Suppose P(a).')&&local.includes('Then Q(a).')&&!reading().includes('X(')&&
 !rows('ada').length&&rows('search').length===2,'Wrong nested reading '+reading());
reasons(true);reasons(false);
await languages(true);
await choose('filter','hidden');
assert(!rows().length,'Outer implicit declaration appeared inside the subproof');
await choose('filter','visible');
assert(reading()===local,'Wrong handwritten subproof '+reading());
await close();

// Reload a saved certificate with automatic checks still off. The whole
// proof has a verdict immediately. Individual lines may arrive later.
const click=HTMLAnchorElement.prototype.click;
let file;
HTMLAnchorElement.prototype.click=function(){
 if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
 else click.call(this)
};
try{
 q('#file').click();
 [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
 await until(()=>file)
}finally{HTMLAnchorElement.prototype.click=click}
const saved=await file,again=new DataTransfer();
assert(saved.includes('// @proofs v1 ')&&saved.endsWith(original),'Expected saved proof operations and original manuscript');
again.items.add(new File([saved],'Saved Fitch views.ada',{type:'text/plain'}));
upload.files=again.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbProofStart')&&q('.nbDepthOpen')&&q('.nbVerdict[data-state="confirmed"]'),30000);
doc=view.state.doc;
assert(doc.toString()===original,'Reloading the proof changed the manuscript');
for(const nested of [false,true]){
 await inspect(nested?'.nbDepthOpen':'.nbProofStart');
 await until(()=>rows('search').length>=(nested?2:3)&&(nested||rows('ada').length),30000);
 assert(reading('user')===(nested?local:written)&&reading('ada')===(nested?'':inferred)&&
   reading('search')===(nested?localSearch:derivation),'Wrong restored steps '+reading());
 assert(rows().every(row=>row.querySelector('.fitchLineStatus')?.dataset.state==='confirmed'),
   'Lost the saved verdict on a restored line');
 reasons(true);reasons(false);
 await languages(nested);
 await close()
}
return {filters:true,reasons:true,notebook:true,ada:true,python:true,subproof:true,preserved:true,saved:true}
