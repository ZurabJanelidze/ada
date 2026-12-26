// Run via tools/preview_test.py against a clean editor. Search observations
// should survive both immediate display and later independent verification.
const find=s=>document.querySelector(s), button=id=>document.getElementById(id);
const assert=(condition,reason)=>{if(!condition)throw Error(reason)};
const idle=()=>button('stopCompute').disabled;
const record=()=>{
 const state=JSON.parse(localStorage.getItem('ada-proof-editor-v1'));
 return state.docs.find(d=>d.id===state.current).proofs
};
function engine(name){
 const picker=button('searchEngine');
 picker.value=name;
 picker.dispatchEvent(new Event('change',{bubbles:true}))
}
await until(()=>find('.cm-content')&&idle());
for(const id of ['autoRecheck','checkAfterSearch'])
 if(button(id).getAttribute('aria-checked')==='true')button(id).click();
const text=['Theory 1 (Deferred strategies).','Formulators 1.1. P(), Q(), R(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if Q(x) then R(x).','Theorem 1.5. Q(a).','Theorem 1.6. R(a).'].join('\n');
const files=new DataTransfer(),input=button('upload');
files.items.add(new File([text],'Deferred.ada',{type:'text/plain'}));
input.files=files.files;await input.onchange({target:input});
const action=()=>find('.proofBadge[data-line="6"]');
await until(()=>idle()&&action()?.textContent==='Find proof');
engine('anna');action().click();await until(idle,30000);
const first=record();
assert(first.codes[5]==='u'&&first.generated[5]==='1','Single search unexpectedly checked or uncredited');
assert(first.strategies?.[0]?.engine==='anna'&&first.strategies[0].strategy,'Single search lost its strategy');
assert(first.strategies[0].searchMillis>=0,'Deferred search duration missing');
engine('leo');button('computeAllProofs').click();await until(idle,30000);
const batch=record(),log=batch.strategies;
assert(batch.codes.endsWith('ud')&&batch.generated.endsWith('11'),'The proof using the unchecked theorem should be pending '+batch.codes);
assert(log?.length===2&&JSON.stringify(log[0])===JSON.stringify(first.strategies[0]),'Batch lost the first method');
assert(log[1].unit===6&&!log[1].engine&&log[1].version==='v22'&&log[1].strategy,'Missing batch method');
assert(log[1].searchMillis>=0,'Deferred batch search duration missing');
find('.proofBadge.dependent').click();await until(idle,30000);
assert(record().codes.endsWith('ud'),'Clicking Pending bypassed an unchecked prerequisite');
action().click();await until(idle,30000);
assert(record().codes.endsWith('cc')&&JSON.stringify(record().strategies)===JSON.stringify(log),
 'Checking written proofs changed their previous search record');
return {before:batch.codes,after:record().codes,methods:log.map(r=>[r.engine||'leo',r.strategy])};
