// Open public/editor/index.html?new=1&example=00000000-0000-4000-b000-000000000001
// and emulate an earlier tab holding the selected manual example.
const key='00000000-0000-4000-b000-000000000001';
const link=new BroadcastChannel('ada-manual-'+key);
let received=false;
link.onmessage=e=>{if(e.data==='received')received=true};
const title='Arrow practice',source='Theory 1 (Arrow practice).\nFormulators 1.1. a, b, R(,).';
const send=setInterval(()=>link.postMessage({source,title}),40);
try{await until(()=>received,6500)}finally{clearInterval(send);link.close()}
await until(()=>document.querySelector('.cm-content')?.innerText.includes('Arrow practice'));
const storeKey='ada-proof-editor-v1-workspace:'+history.state.workspaceKey;
await until(()=>sessionStorage.getItem(storeKey));
const store=JSON.parse(sessionStorage.getItem(storeKey));
const draft=store.docs.find(d=>d.id===store.current);
if(!draft||draft.title!==title||draft.workspaceId||draft.adaPublication)throw Error('Expected a fresh draft');
return {received,local:draft.title}
