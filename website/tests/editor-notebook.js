// Run with tools/preview_test.py against the hosted and standalone editors.
const q=s=>document.querySelector(s),id=n=>document.getElementById(n);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>id('languageMode')&&id('stopCompute').disabled,30000);
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
const node=q('.cm-content'),view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const upload=async text=>{
 const input=id('upload'),dt=new DataTransfer();
 dt.items.add(new File([text],'Reversing arrows.ada',{type:'text/plain'}));
 input.files=dt.files;await input.onchange({target:input});await until(()=>id('stopCompute').disabled)
};
const cover={title:'Reversing arrows',author:'A. Example',address:'Mathematics Division',abstract:'A short introduction to binary relations and their symmetries.',msc:'03B10',acknowledgements:'We thank the seminar participants.'};
const body=['Theory 1 (Arrows).','# Section (Reversal):','\tWhat happens if we turn every arrow around?', 'Formulators 1.1. a, b, R(,).','Axiom 1.2 (reverse). For any x, y, if R(x,y) then R(y,x).','Axiom 1.3. R(a,b).','Theorem 1.4. R(b,a).','Conclude by reverse with a, b: R(b,a). QED.'].join('\n');
const change=lang=>{id('languageMode').value=lang;id('languageMode').dispatchEvent(new Event('change'))};
await upload('// @cover v1 '+JSON.stringify(cover)+'\n'+body);
change('notebook');
await until(()=>q('.nbPaper')||q('.nbNotice'),30000);
assert(q('.nbPaper'),q('.nbNotice')?.innerText);
await wait(420);
const type=()=>q('.nbType');
const hit=line=>q('.nbHit[data-line="'+line+'"]');
const action=(key,extra={})=>type().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...extra}));
const input=(s)=>{const n=type();n.textContent=s;getSelection().collapse(n,n.childNodes.length);n.dispatchEvent(new Event('input',{bubbles:true}))};
const pause=async()=>{await wait(660);assert(!q('.nbNotice'),'Layout error '+q('.nbNotice')?.textContent)};
const ink=()=>Array.from(document.querySelectorAll('.nbPaper>svg')).map(n=>n.textContent).join(' ');
const paste=s=>{
 const transfer=new DataTransfer();transfer.setData('text/plain',s);
 type().dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:transfer}))
};
const typeValue=s=>document.execCommand('insertText',false,s);
q('.nbCoverTools button[data-field=author]').click();input('Edited Author');action('Escape');await pause();
assert(ink().includes('EditedAuthor')&&source()===body,'Cover edit failed or changed the manuscript');
hit(8).click();assert(type().innerText.startsWith('Proof. Conclude'),'Missing proof opener');
action('Escape');
const confirm=q('.nbVerdict');assert(confirm.innerText==='Confirm'&&confirm.closest('.nbRight'),'Expected margin Confirm');
confirm.click();await until(()=>q('.nbVerdict[data-state="confirmed"]'),35000);
assert(id('languageMode').value==='notebook','Left Notebook when checking');
id('nbWrite').click();typeValue('Theorem 1.5. R(a,b).');action('Enter');
typeValue('Let this be prose.');action('Enter');typeValue('Assume nothing else.');action('Enter');
typeValue('Conclude R(a,b). QED.');
action('Escape');await pause();
assert(source().endsWith('# Let this be prose.\n# Assume nothing else.\n# Conclude R(a,b). QED.'),'Premature proof: '+source());
assert([...document.querySelectorAll('.nbVerdict')].some(n=>n.innerText==='Find proof'),'Missing margin Find proof');
id('nbWrite').click();typeValue('Proof.');action('Enter');typeValue('Conclude R(a,b). QED.');
action('Escape');await pause();
assert(source().endsWith('\nConclude R(a,b). QED.'),'Not a proper paragraph proof: '+source());
assert((ink().match(/Proof\./g)||[]).length===2,'Wrong Proof heading count: '+ink());
const second=[...document.querySelectorAll('.nbVerdict')].find(n=>n.innerText==='Confirm');
assert(second,'Missing second confirmation');
second.click();
await until(()=>id('stopCompute').disabled&&!q('.nbPhase'),32000);await wait(550);
assert(document.querySelectorAll('.nbVerdict[data-state=confirmed]').length===2,'Could not confirm hand proof: '+id('checkStatus').textContent+' '+source());
id('nbWrite').click();paste('Lemma 1.6. R(b,a).\nProof.\nConclude by reverse with a, b: R(b,a).\nQED.\nThis is just text.\nTheorem 1.7. R(a,b).\nProof. Conclude R(b,b). QED.\nAxiom 1.8. R(a,');
action('Escape');await pause();
assert(source().includes('Lemma 1.6. R(b,a).\nConclude by reverse with a, b: R(b,a).\nQED.\n# This is just text.\nTheorem 1.7. R(a,b).\nConclude R(b,b). QED.'),'Paste recognition failure '+source());
id('run').click();await until(()=>id('stopCompute').disabled,35000);await wait(850);
const alerts=Array.from(document.querySelectorAll('.nbWarning'),n=>n.title);
assert(alerts.length>=2,'Expected line-level warnings '+alerts);
assert(alerts.some(t=>t.includes('Sentence 1'))&&alerts.some(t=>t.includes('Unfinished sentence')),'Missing details '+alerts);
assert(!q('.nbWarning:not(.nbSide .nbWarning)'),'Warning not in margin');
const checkMargins=()=>{
 for(const b of document.querySelectorAll('.nbWarning')){
   const side=b.closest('.nbLeft'),row=hit(Number(side.dataset.line));
   const rect=side.closest('.nbPageHost').querySelector('svg').getBoundingClientRect();
   const a=b.getBoundingClientRect(),r=row.getBoundingClientRect();
   assert(a.left>=rect.left&&a.right<=r.left&&a.top<=r.bottom+3&&a.bottom>=r.top,'Misplaced warning on '+side.dataset.line+' '+JSON.stringify([a,r,rect]));
 }
};
checkMargins();
id('nbZoom').value='1.25';id('nbZoom').dispatchEvent(new Event('change'));await pause();
checkMargins();
hit(20).scrollIntoView({block:'center'});await wait(200);
q('.nbLeft[data-line="20"] .nbWarning').click();
assert(type()?.dataset.line==='20','Unfinished-line warning opened the wrong paragraph');
action('Escape');
return {alerts,actions:[...document.querySelectorAll('.nbVerdict')].map(b=>b.innerText)}
