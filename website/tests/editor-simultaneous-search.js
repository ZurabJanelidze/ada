// Run offline with tools/preview_test.py using a clean browser profile.
const id=name=>document.getElementById(name), idle=()=>id('stopCompute').disabled;
const badge=()=>document.querySelector('#editor .proofBadge');
const assert=(ok,why)=>{if(!ok)throw Error(why)};
function set(name,value){
 const field=id(name);
 assert(!field.disabled,'Disabled '+name);
 field.value=value;
 for(const type of ['input','change'])field.dispatchEvent(new Event(type,{bubbles:true}))
}
await until(()=>document.querySelector('.cm-content')&&idle());
assert(id('proofKernel').value==='61','Expected v61');
if(id('autoRecheck').getAttribute('aria-checked')==='true')id('autoRecheck').click();
if(id('checkAfterSearch').getAttribute('aria-checked')!=='true')id('checkAfterSearch').click();

async function search(engine,layered=false){
 const title=layered?'Layers':'Search '+engine;
 const source=`Theory 1 (${title}).
Formulators 1.1. a, b, P(), Q(), R(), S().
Axiom 1.2. For any x, if P(x) then Q(x).
Axiom 1.3. For any x, if P(x) then R(x).
Axiom 1.4. P(a).
Axiom 1.5. P(b).
`+(layered?`Axiom 1.6. For any x, if Q(x) then S(x).
Theorem 1.7. Q(a), R(b), S(a), P(b).`:'Theorem 1.6. Q(a), R(b), P(a).');
 const transfer=new DataTransfer(),input=id('upload');
 transfer.items.add(new File([source],title+'.ada',{type:'text/plain'}));
 input.files=transfer.files;
 await input.onchange({target:input});
 await until(()=>idle()&&badge()?.dataset.state==='missing');
 set('limit',10);
 set('searchEngine',engine);
 badge().click();
 await until(()=>!idle()||badge()?.dataset.state!=='missing');
 await until(idle,30000);
 const docs=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 const draft=docs.docs.find(doc=>doc.id===docs.current);
 const strategy=draft.proofs?.strategies?.at(-1);
 const state=badge()?.dataset.state;
 assert(state==='confirmed',title+' '+id('checkStatus').textContent);
 const joint=engine==='tess',count=layered||!joint?2:1;
 assert((strategy?.engine||'leo')===engine&&strategy?.deductions===count,title+' '+JSON.stringify(strategy));
 assert(draft.source.startsWith(source)&&(!joint||draft.source.split('Conclude ').length===count+1)&&
   draft.source.includes(' and by ')===joint&&draft.source.trimEnd().endsWith('QED.'),draft.source);
 set('languageMode','python');
 await until(()=>document.querySelector('#languageView .pythonProofCode'),30000);
 const python=document.querySelector('#languageView .pythonProofCode').textContent;
 if(joint)assert(python.split('.rewrite(').length===count+1&&python.split('ada.use(').length===count+2&&
   python.includes('ada.cite('),title+' '+python);
 else assert(!python.includes('.rewrite('),title+' '+python);
 set('languageMode','source');
 return {engine,state,deductions:strategy.deductions,proof:draft.source.slice(source.length).trim()}
}

const results=[];
for(const engine of ['leo','anna','cole','lisa','jake','iris','tess'])results.push(await search(engine));
results.push(await search('tess',true));
return results
