// Offscreen browser test with the editor worker. Hold inherited verification
// longer than a short budget, then measure the limits sent to each search.
const get=id=>document.getElementById(id), idle=()=>get('stopCompute').disabled;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const parent={title:'Earlier',alias:'Earlier',inherited:true,filename:'Earlier.ada',parents:[],source:[
  'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a, b, c, d.',
  'Axiom 1.2. For any x, P(x).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Theorem 1.4. For any x, if P(x) then Q(x).',
  'Let x be such that P(x). Conclude by Axiom 1.3 with x: Q(x). QED.'
].join('\n')};
const lines=['// @imports '+JSON.stringify([parent]),'Theory 2 (Child).',
  ...['a','b','c','d'].map((x,i)=>'Theorem 2.'+(i+1)+'. Q('+x+').')];
const transfer=new DataTransfer(),input=get('upload');
transfer.items.add(new File([lines.join('\n')],'Child.ada',{type:'text/plain'}));
input.files=transfer.files;
const limit=n=>{
  get('limit').value=String(n);
  for(const type of ['input','change'])get('limit').dispatchEvent(new Event(type,{bubbles:true}))
};
const post=Worker.prototype.postMessage,grants=[];
let release,analyses=0;
Worker.prototype.postMessage=function(packet,...args){
  if(packet.id==='inherit-prepare'){
    analyses++;
    if(analyses===1){
      release=()=>post.call(this,packet,...args);
      return
    }
  }
  if(packet.batchPartial&&packet.searchLines?.length)grants.push(packet.seconds);
  return post.call(this,packet,...args)
};
try{
  await input.onchange({target:input});
  await until(idle,30000);
  assert(!analyses,'Opening a manuscript started proof verification');
  limit(2);get('computeAllProofs').click();
  await until(()=>release,30000);
  await wait(2200);
  assert(!idle()&&!grants.length&&!get('timeLeft').textContent,
    'Inherited preparation consumed the search budget '+get('checkStatus').textContent);
  release();await until(idle,10000);
  assert(grants.length===4&&grants[0]>1.7&&grants[0]<=2,'Short run failed '+grants);
  get('deleteProofs').click();
  await until(()=>get('keepNoProofs')&&!get('keepNoProofs').disabled,30000);
  get('keepNoProofs').click();get('confirmDeleteProofs').click();
  await until(idle);
  limit(40);get('computeAllProofs').click();await until(idle,15000);
  const retry=grants.slice(4);
  assert(retry.length===4&&retry.every((n,i)=>n>35&&n<=40&&(!i||n<=retry[i-1])),
    'The lead search must use the full remaining budget '+retry);
  const el=document.querySelector('.cm-content');
  const doc=(el.cmView?.view||el.cmView?.rootView?.view||el.cmTile.root.view).state.doc.toString();
  assert((doc.match(/QED\./g)||[]).length===4,'Incomplete batch '+doc);
  assert(analyses===1,'Deletion triggered repeated inheritance checks');
  return {analyses,grants}
}finally{Worker.prototype.postMessage=post}
