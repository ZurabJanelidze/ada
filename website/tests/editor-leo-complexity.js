// Run with tools/preview_test.py against the hosted or standalone editor.
// Read-only measurement of Leo's prose must not trigger proof confirmation.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const scans=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 if(packet?.id==='structure'&&packet.lines[0]?.includes('Principles'))scans.push('structure');
 if(packet?.plan?.stepUses&&packet.plan.lines[0]?.includes('Principles'))scans.push('scores');
 return post.call(this,packet,...rest)
};
const source=[
 'Theory 1 (Principles).',
 'Theorem 1.1 (reflexivity of equality). For any x, x=x.',
 'Proof. Let x be arbitrary. Suppose F(x). Conclude F(x). So x=x. QED.',
 'Theorem 1.2 (symmetry of equality). For any x, y, if x=y then y=x.',
 'Proof. Suppose x=y. By reflexivity of equality, x=x. Since x=y, we get y=x. QED.'
].join('\n');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+source],
 'Principles.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const button=line=>q('.nbRight[data-line="'+line+'"] .nbVerdict');
const state=line=>button(line)?.dataset.state;
await until(()=>button(2)&&button(4));
await wait(1100);
assert(!scans.length,'Opening Leo started a full manuscript scan '+scans);
if(q('#showTheoryScores').getAttribute('aria-checked')!=='true')q('#showTheoryScores').click();
const raw=()=>view.state.doc.toString();
const margin=line=>q('.nbRight[data-line="'+line+'"] .nbTheoryScore')?.textContent;
const claims=[2,4];
async function chart(){
 q('#theoryMenu').click();q('#theoryComplexity').click();
 const total=()=>q('#am-chart-total')?.textContent;
 await until(()=>q('#am-chart')?.open&&total()&&!total().includes('Measuring'),30000);
 const rows=all('#am-chart tbody tr');
 const scores=['reflexivity','symmetry'].map(name=>{
   const tr=rows.find(row=>row.cells[1]?.textContent.includes(name));
   assert(tr,'Missing '+name+' in the complexity chart');
   const [c,d,s]=[2,3,4].map(i=>Number(tr.cells[i].title||tr.cells[i].textContent));
   assert(c>0&&d>=c&&Math.round(s*10000)===Math.round(c*100)*Math.round(d*100),
     name+' should have proof complexity, depth and their product. Got '+tr.textContent+' · '+total());
   return {c,d}
 });
 assert(!total().includes('incomplete')&&scores[0].d===scores[0].c&&scores[1].d>scores[1].c,
   'The symmetry proof should inherit depth from reflexivity. '+JSON.stringify(scores));
 const classified=all('#am-chart .depthSummary strong').reduce((n,el)=>n+Number(el.textContent),0);
 assert(classified===2,'The classification preview lost a measured proof');
 q('#am-chart-close').click();await until(()=>!q('#am-chart')?.open);
 const expected=scores.map(({c,d})=>'C'+c.toFixed(2)+' D'+d.toFixed(2));
 try{await until(()=>claims.every((line,i)=>margin(line)===expected[i]),15000)}
 catch{throw Error('Notebook margins '+claims.map(margin).join(', ')+' disagree with chart '+expected)}
 return scores
}
async function confirm(line){
 button(line).click();
 await until(()=>idle()&&['confirmed','invalid'].includes(state(line)),30000);
 assert(state(line)==='confirmed',button(line).title)
}
const initial=await chart();
assert(scans.includes('scores'),'The explicit chart never measured the draft');
assert(raw()===source&&claims.every(line=>state(line)==='unchecked'),
 'Measuring changed the manuscript or confirmed a proof');
for(const line of claims)await confirm(line);
assert(JSON.stringify(await chart())===JSON.stringify(initial),'Manual confirmation altered the scores');

// An extra valid deduction changes only the second proof. Saved display
// choices must not replay the draft while waiting for a manual refresh.
scans.length=0;
q('.nbHit[data-line="5"]').click();
await until(()=>q('.nbType')&&document.activeElement===q('.nbType'));
const field=q('.nbType'),at=field.textContent.indexOf('Since');
assert(at>0,'Missing last sentence in the proof');
getSelection().collapse(field.firstChild,at);
assert(document.execCommand('insertText',false,'Conclude x=x. '),'Cannot edit the proof');
const edited=source.replace('Since','Conclude x=x. Since');
await until(()=>raw()===edited);
await wait(1200);
assert(!scans.length,'Editing a proof started a full manuscript scan '+scans);
assert(margin(4)==='C– D–'&&q('.nbRight[data-line="4"] .nbTheoryScore').title.includes('Theory → Complexity'),
 'Scores should invite a refresh instead of measuring in the background. Got '+margin(4));
assert(state(2)==='confirmed'&&state(4)==='confirmed','A pause inside this proof changed a confirmation');
const next=await chart();
assert(next[0].c===initial[0].c&&next[1].c>initial[1].c,'The wrong proof changed complexity');
// Leaving the proof and reading its scores finish independently.
await until(()=>state(2)==='confirmed'&&state(4)==='review');
await confirm(4);
assert(JSON.stringify(await chart())===JSON.stringify(next)&&raw()===edited,'Stale scores or changed text after reconfirming');
Worker.prototype.postMessage=post;
return {initial,edited:next}
