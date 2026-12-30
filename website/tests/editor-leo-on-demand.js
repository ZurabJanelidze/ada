// Run with tools/preview_test.py on the built editor. This file deliberately
// has no saved verdicts, transcripts or previously read proof data.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=[
 'Theory 1 (Reading only on demand).',
 'Formulators 1.1. a, P(), Q(), R().',
 '# An introduction.',
 'Theorem 1.2. Assuming P(a), we get P(a).',
 'Proof. Assuming P(a), we get P(a). QED.',
 'Theorem 1.3. We obtain Q(a) by assuming Q(a).',
 'Proof. Suppose Q(a).',
 'We get Q(a).',
 'Then Q(a). QED.',
 'Theorem 1.4. If R(a) then R(a).',
 'Proof. Assuming R(a), we get R(a). QED.'
];
// Observe the existing document map without asking the editor to produce a
// reading. In particular, opening Fitch to check would change the result.
const maps=new WeakMap(),put=WeakMap.prototype.set,post=Worker.prototype.postMessage;
const readings=[],jobs=[],errors=[],translations=[];
let replies=0;
WeakMap.prototype.set=function(key,value){
 if(value?.initialOps&&Array.isArray(value.rows)&&value.rows.length===key?.lines)
   put.call(maps,key,value);
 return put.call(this,key,value)
};
Worker.prototype.postMessage=function(packet,...rest){
 if(packet?.type==='leo-clauses'){
   if(!Array.isArray(packet.parts))errors.push('Expected clause parts to be an array');
   readings.push(JSON.stringify(packet.parts??[]));
   this.addEventListener('message',()=>replies++,{once:true});
   this.addEventListener('error',e=>errors.push(e.message),{once:true})
 }
 else if(packet?.id==='languages')translations.push(packet.lines);
 else if(packet?.id==='structure'||packet?.lines?.some?.(line=>/\b[PQR]\(a\)/.test(line)))
   jobs.push(packet.id||packet.type||'checker');
 return post.call(this,packet,...rest)
};
const groups=()=>maps.get(view.state.doc)?.rows.filter(row=>row.proofGroup).map(row=>row.proofGroup);
function verify(stage,allowed=[],alreadyRead=false){
 const proofs=groups();
 assert(proofs?.length===3,'Lost proof boundaries on '+stage);
 if(!alreadyRead)proofs.forEach((proof,i)=>assert(allowed.includes(i)||proof.unread,'Read proof '+(i+1)+' on '+stage));
 assert(view.state.doc.toString()===source.join('\n'),'Manuscript changed on '+stage);
 assert(!translations.length,'Unexpected translation on '+stage);
 assert(!jobs.length,'Automatic check on '+stage+' ('+jobs.join(', ')+')');
 assert(!errors.length,'Reader worker failed on '+stage+' ('+errors.join(', ')+')');
 verifyReadings(stage,allowed)
}
function verifyReadings(stage,allowed=[]){
 if(!allowed.length)assert(!readings.length,'Reader started on '+stage);
 for(const text of readings)for(const [i,name] of ['P','Q','R'].entries())
   assert(allowed.includes(i)||!text.includes(name+'(a)'),'Unrelated worker input on '+stage+' '+text)
}
const field=()=>q('.nbType');
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
async function focus(n){
 const row=q('.nbHit[data-line="'+n+'"]');
 row.scrollIntoView({block:'center'});row.click();
 await until(()=>focused(n))
}
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost focus entering '+text)
}
const markers=()=>all('.nbProofStart').length===3&&all('.nbProofSquare').length===3;
const states=()=>all('.nbVerdict').map(node=>node.dataset.state).join();
async function open(text,name){
 const files=new DataTransfer(),upload=q('#upload'),mode=q('#languageMode');
 files.items.add(new File([text],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(markers,30000)
}
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 try{
   HTMLAnchorElement.prototype.click=function(){
     if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
     else click.call(this)
   };
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
try{
 const original=source.slice(),raw='// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source.join('\n');
 await open(raw,'On demand');
 await wait(1800);verify('opening');
 await focus(3);getSelection().collapse(field().firstChild,0);
 type('Here. ');source[2]='# Here. An introduction.';
 await until(()=>view.state.doc.line(3).text===source[2]);
 await focus(8);getSelection().collapse(field().firstChild,3);
 await wait(1200);verify('comment edit and caret movement');

 // No worker request may interrupt a word burst, even on a short document
 // where the local edit can be committed to CodeMirror immediately.
 type('also ');source[7]='We also get Q(a).';
 assert(!readings.length&&field().textContent===source[7],
   'Typing waited for a reading or lost the new word');
 await until(()=>view.state.doc.line(8).text===source[7]);
 // Let the history batch, autosave and any deferred layout finish.
 await wait(1200);verify('idle after typing');

 // Splitting a paragraph moves the next theorem. Its proof stays asleep.
 getSelection().collapse(field().firstChild,0);
 type('Then Q(a).');
 field().dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
 source.splice(7,0,'Then Q(a).');
 await until(()=>focused(9)&&markers());
 assert(field().textContent===source[8],'Enter damaged the next line');
 await wait(1200);verify('Enter');
 field().blur();await until(()=>!field()&&markers());
 await wait(1200);verify('blur');
 const draft=await download();
 assert(draft.endsWith(source.join('\n')),'Saving lost the manual edit');
 await wait(750);verify('saving an unread proof');

 // Explicitly inspecting a different proof must parse the compound sentence
 // and leave the final theorem alone.
 async function inspectFirst(){
   const mark=q('.nbProofStart');
   mark.scrollIntoView({block:'center'});await wait(80);
   const rect=mark.getBoundingClientRect(),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
   document.elementFromPoint(clientX,clientY).dispatchEvent(new MouseEvent('dblclick',
     {clientX,clientY,detail:2,button:0,bubbles:true,cancelable:true}));
 }
 await inspectFirst();
 const panel='.leoFitchDialog[open] ',sentences=panel+'.fitchStep[data-origin=user] .fitchSentence';
 await until(()=>q(sentences));
 const clauses=all(sentences).map(n=>n.textContent.replace(/\s/g,'')).filter(s=>s.includes('P(a)'));
 assert(clauses.length===2&&clauses[0].includes('Assuming')&&clauses[1].includes('weget'),
   'Fitch did not read both clauses of the requested proof '+clauses);
 q(panel+'.leoFitchClose').click();await until(()=>!q(panel)&&markers());
 verify('Fitch',[0]);

 // A manual check does require all proofs. The next edit must leave the
 // independent confirmations intact, including across a save and reopen.
 source.splice(0,source.length,...original);
 await open(raw,'For checking');
 q('#run').click();await until(idle,30000);
 const confirmed='confirmed,confirmed,confirmed',edited='confirmed,review,confirmed';
 await until(()=>states()===confirmed);
 assert(!errors.length,'Reader failed during verification '+errors);
 jobs.length=readings.length=0;
 const saved=await download();
 verify('saving confirmed proofs',[],true);
 await focus(8);getSelection().collapse(field().firstChild,3);
 type('also ');source[7]='We also get Q(a).';
 await until(()=>view.state.doc.line(8).text===source[7]);
 await wait(1200);
 assert(states()===confirmed,'Typing inside the proof changed a confirmation');
 verify('typing after Run',[],true);
 assert(groups()[1].unread,'Typing reinterpreted the checked proof');
 await focus(10);
 await until(()=>states()===edited);
 verify('editing after Run',[],true);
 const changed=await download();
 await wait(750);verify('saving the edit',[],true);
 await open(changed,'Edited');await until(()=>states()===edited);
 verify('reopening the edit');
 source[7]=original[7];
 await open(saved,'Confirmed');await until(()=>states()===confirmed);
 await wait(1200);verify('reopening confirmed proofs');
 // Fitch may restore the derivation of a previously confirmed proof.
 // Only the requested proof and the declarations belong in that request.
 await inspectFirst();
 await until(()=>q(sentences)&&translations.length,18000);
 assert(groups()[1].unread&&groups()[2].unread&&translations.length===1,
   'Restoring a saved Fitch view read the neighboring proofs');
 assert(!translations[0].some(s=>/^(Assume|Conclude|Prove).*?[QR]\(a\)/.test(s)),
   'Translated a deduction outside the selected proof');
 await until(()=>q(panel+'.fitchLineStatus[data-state="confirmed"]'),20000);
 verifyReadings('restoring a saved Fitch view',[0]);
 assert(!errors.length,'Reader failed during saved Fitch inspection '+errors);
 q(panel+'.leoFitchClose').click();
 return {open:true,savedFitch:true,comment:true,navigate:true,workerReplies:replies,
   idle:true,enter:true,blur:true,save:true,fitch:true,confirmations:true}
}finally{
 WeakMap.prototype.set=put;Worker.prototype.postMessage=post
}
