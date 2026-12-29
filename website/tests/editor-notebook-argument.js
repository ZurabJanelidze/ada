// Run with tools/preview_test.py. Write a complete argument without a
// theorem, then ask for its first check from the argument heading.
const q=s=>document.querySelector(s);
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),field=()=>q('.nbType');
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const paired=()=>['.nbProofStart','.nbProofSquare'].every(s=>document.querySelectorAll('.nbPaper '+s).length===1);
const verdict=()=>q('.nbRight[data-line="2"] .nbVerdict');
const upload=q('#upload'),files=new DataTransfer(),mode=q('#languageMode');
const note='# A standalone argument.';
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+note],
 'Standalone argument.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>q('.nbHit[data-line="1"]')&&source()===note,30000);
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost typing focus at '+c+' in '+source())
}
function press(key){
 const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});
 field().dispatchEvent(event);
 assert(event.defaultPrevented,'Notebook did not handle '+key)
}
const jobs=[],checks=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 if(packet?.type==='leo-clauses'||packet?.id==='structure'||packet?.id==='languages'||
    typeof packet?.id==='number'&&Array.isArray(packet.lines))
   jobs.push(packet.type||packet.id);
 if(typeof packet?.id==='number'&&Array.isArray(packet.lines))
   checks.push({seconds:packet.seconds,search:packet.searchLines,retry:packet.retry});
 return post.call(this,packet,...rest)
};
try{
 q('#nbWrite').click();await until(()=>focused(2));
 type('Argument (Identity).');press('Enter');
 await until(()=>focused(3));
 assert(field().textContent.endsWith('QED.'),'Missing protected ending after Argument and Enter in '+source());
 await until(paired);
 const empty=source();
 press('Delete');
 assert(source()===empty&&field().textContent.endsWith('QED.'),'Delete removed the closing command');
 type('Assume x, P(x).');press('Enter');
 await until(()=>focused(4));
 assert(field().textContent.trim()==='QED.','Enter lost the closing command');
 type('Conclude P(x). QED.');
 await until(()=>+field()?.dataset.line>4&&field().textContent===''&&field().dataset.kind!=='proof');
 const written=source(),lines=written.split('\n');
 assert(lines[0]===note&&/^Argument(?: 1)? \(Identity\)\.$/.test(lines[1]),'Incorrect heading in '+written);
 const body=lines.slice(2).join('\n').replace(/^Proof\. /,'').trimEnd();
 assert(/^Assume x, P\(x\)\. *\nConclude P\(x\)\.(?: |\n)QED\.$/.test(body),'Altered argument body in '+written);
 field().blur();
 await until(()=>!field()&&verdict());
 await wait(1200);
 assert(source()===written,'Leaving the argument changed its words');
 assert(idle()&&jobs.length===0,'Interpreted the argument before Confirm '+jobs.join(', '));
 assert(verdict().textContent.trim()==='Confirm','Expected Confirm on the argument heading');
 verdict().click();
 await until(()=>idle()&&verdict()?.dataset.state==='confirmed',30000);
 assert(paired(),'Confirmation changed the boundary squares');
 assert(checks.length>0,'Confirm skipped the worker');
 assert(checks.every(p=>p.seconds===0&&!p.retry&&!p.search?.length),'Confirm requested a search '+JSON.stringify(checks));
 assert(source()===written,'Confirm rewrote the manuscript');
 return {standalone:true,protectedEnd:true,manualCheck:true,confirmed:true,sourcePreserved:true}
}finally{
 Worker.prototype.postMessage=post
}
