// Run via tools/preview_test.py. Gate two real workers at startup and step
// through one worker's messages without altering the expressions or timings.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const lane=n=>document.querySelector('#proofLens .lensTrack[data-lane="'+n+'"]');
const formula=n=>lane(n)?.querySelector('.lensFormula');
function activity(n){
 const node=lane(n)?.querySelector('.lensActivity');
 if(!node?.getClientRects().length||getComputedStyle(node).visibility==='hidden')return '';
 return node.textContent.trim()
}
function set(id,n){
 const control=get(id);
 control.value=String(n);
 for(const type of ['input','change'])control.dispatchEvent(new Event(type,{bubbles:true}))
}
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
if(get('checkAfterSearch').getAttribute('aria-checked')!=='true')get('checkAfterSearch').click();
// The final token distinguishes the full goal from a clipped prefix. The
// same rule has two independent premises, one for each member of the team.
const symbol='M'+'w'.repeat(560)+'end',expected='['+symbol+'[a]]';
const text=['Theory 1 (Activity).','Formulators 1.1. P(), Q(), R(), '+symbol+'(), a.',
 'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
 'Axiom 1.4. For any x, if P(x) then R(x).',
 'Axiom 1.5. For any x, if Q(x), R(x) then '+symbol+'(x).',
 'Theorem 1.6. '+symbol+'(a).'].join('\n');
const upload=get('upload'),files=new DataTransfer();
files.items.add(new File([text],'Activity.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});
// This test scrolls a source gutter and activates its proof badge.
const mode=get('languageMode');mode.value='source';mode.dispatchEvent(new Event('change'));
const state=()=>document.querySelector('#editor .proofBadge')?.dataset.state;
// Long wrapped names can leave the final theorem outside CodeMirror's viewport.
await until(idle);
const pane=document.querySelector('#editor .cm-scroller');
pane.scrollTop=pane.scrollHeight;
await until(()=>idle()&&state()==='missing');
set('searchEngine','anna');set('limit',40);
set('parallelSearches',2);set('sameProofSearches',2);

const post=Worker.prototype.postMessage,start=[],messages=[];
let deliver,releasePeer,hold=true;
Worker.prototype.postMessage=function(packet,...args){
 const send=()=>post.call(this,packet,...args);
 if(hold&&packet.lookAhead){start.push(send);return}
 if(hold&&packet.cooperate){
   if(packet.cooperate.index===1){releasePeer=send;return}
   const receive=this.onmessage;
   this.onmessage=event=>messages.push(event);
   deliver=event=>receive.call(this,event);
   deliver.resume=()=>{this.onmessage=receive}
 }
 return send()
};
try{
 get('computeAllProofs').click();get('adaChatToggle').click();
 await until(()=>start.length===2&&lane(2)&&!get('proofStage').hidden);
 const preparing=[activity(1),activity(2)];
 assert(preparing.every(s=>/starting|preparing/i.test(s))&&!formula(1)&&!formula(2),
   'Empty tracks must describe what each worker is preparing');
 start.forEach(send=>send());
 await until(()=>releasePeer&&messages.some(e=>e.data.kind==='result'),30000);
 const first=messages.findIndex(e=>e.data.kind==='search-sample');
 assert(first>=0&&messages[first].data.expression===expected,'Worker truncated the first expression');
 messages.splice(0,first).forEach(deliver);
 const searching=activity(1);
 assert(/searching/i.test(searching)&&!formula(1)&&activity(2),
   'Missing status while searching before the first sample');
 deliver(messages.shift());
 await until(()=>formula(1)?.textContent===expected);
 assert(!activity(1)&&activity(2)&&!formula(2),'Activity and expressions crossed tracks');
 if(!matchMedia('(prefers-reduced-motion:reduce)').matches){
   const node=formula(1),left=node.getBoundingClientRect().left;
   await until(()=>node.isConnected&&node.getBoundingClientRect().left<left-2,2500);
   assert(node.textContent.endsWith('end[a]]'),'Moving expression lost its suffix')
 }
 deliver.resume();
 messages.splice(0).forEach(deliver);
 await until(()=>/waiting/i.test(activity(1))&&!formula(1),3000);
 const waiting=activity(1);
 assert(!lane(1).querySelector('.lensElapsed').textContent,'Timer still running while waiting for teammates');
 assert(activity(2)&&state()!=='confirmed','A finished round closed the other search');
 assert([...get('lensTotals').querySelectorAll('b')].every(n=>n.dataset.count==='0'),
   'An unfinished team search credited a proof or its provisional steps');
 hold=false;releasePeer();
 await until(idle,30000);
 assert(state()==='confirmed','The combined proof did not pass checking');
 await until(()=>get('proofStage').hidden&&!lane(1));
 return {preparing,searching,characters:expected.length,waiting}
}catch(error){
 console.error(JSON.stringify({state:state(),tracks:[1,2].map(n=>[activity(n),formula(n)?.textContent.length]),
   messages:messages.map(e=>[e.data.kind,e.data.expression?.length]),toast:get('toast').textContent}));
 throw error
}finally{Worker.prototype.postMessage=post}
