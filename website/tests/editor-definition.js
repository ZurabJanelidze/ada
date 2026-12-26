// Run with preview_test.py. Keep real import progress on screen long enough
// to inspect the logo and the work done for a single theorem-definition.
const get=id=>document.getElementById(id),idle=()=>get('stopCompute').disabled;
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const badge=n=>document.querySelector('#editor .proofBadge[data-line="'+n+'"]');
const logo=get('adaChatToggle'),lens=get('proofLens');
await until(()=>document.querySelector('.cm-content')&&idle());
if(get('autoRecheck').getAttribute('aria-checked')!=='true')get('autoRecheck').click();
const post=Worker.prototype.postMessage,packets=[];
let paused=null;
Worker.prototype.postMessage=function(packet,...args){
  if(typeof packet.id==='number'&&packet.proofGroups){
    packets.push(packet);
    const receive=this.onmessage,hold=[];
    this.onmessage=event=>{
      if(paused){hold.push(event);return}
      receive.call(this,event);
      const d=event.data;
      if(d.kind==='proof-progress'&&d.inherited&&d.checked===1){
        paused=()=>{
          this.onmessage=receive;
          for(const e of hold)receive.call(this,e)
        }
      }
    }
  }
  return post.call(this,packet,...args)
};
async function open(reference){
  const parent={title:'Earlier',alias:'Earlier',inherited:true,filename:'Earlier.ada',parents:[],source:[
    'Theory 1 (Earlier).','Formulators 1.1. P(), Q(), a.',
    'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
    'Theorem 1.4. For any x, if P(x) then Q(x).',
    'Let x be such that P(x). Conclude by Axiom 1.3 with x: Q(x). QED.',
    'Theorem 1.5. Q(a).','Conclude @'+reference+'(a). QED.'
  ].join('\n')};
  const lines=['// @imports '+JSON.stringify([parent]),
    '// @displays v1 {"enabled":false,"entries":[],"definitionParagraphs":true}',
    'Theory 2 (Child).','Theorem-Definition 2.1 (test). Test(x) = Q(x).',
    'Introduce Test(x) = Q(x). QED.','Theorem 2.2. Q(a).'];
  const dt=new DataTransfer(),input=get('upload');
  dt.items.add(new File([lines.join('\n')],'Child'+reference+'.ada',{type:'text/plain'}));
  input.files=dt.files;
  await input.onchange({target:input});
  await until(()=>idle()&&badge(2));
  packets.length=0;
  get('deleteAllProofs').click();get('confirmDeleteAllProofs').click();
  await wait(350);
  assert(idle()&&!packets.length&&badge(2).textContent==='Find proof','Deletion triggered a manuscript check')
}
async function attempt(){
  packets.length=0;
  badge(2).click();
  assert(logo.dataset.search==='active','Find proof did not activate the logo');
  logo.click();
  await until(()=>paused||idle(),20000);
  assert(paused,'No progress received for inherited proofs');
  await wait(180);
  assert(get('timing').textContent.startsWith('Preparing')&&get('engine').textContent.includes('Earlier'),
    'Incorrect preparation status '+get('timing').textContent+' '+get('engine').textContent);
  assert(lens.querySelector('.lensFocus').textContent.includes('Earlier · 1 of 2 checked'),lens.innerText);
  const limit=get('limit');limit.value=limit.value==='15'?'20':'15';
  for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}));
  const resume=paused;paused=null;resume();
  await until(idle,20000);await wait(100);
  assert(!logo.dataset.search,'Logo remained on after completion');
  assert(packets.length===1&&!packets[0].searchLines.length&&packets[0].proofGroups.length===1,
    'A definition should need only one direct proof')
}
try{
  await open('6');
  await attempt();
  assert(badge(2).dataset.state==='confirmed'&&badge(4).textContent==='Find proof','Incorrect result '+get('toast').textContent);
  await open('99');
  for(let i=0;i<2;i++){
    await attempt();
    const error=get('toast').textContent;
    assert(error.includes('Earlier — Line 8.1.')&&error.includes('@99'),error);
    assert(badge(2).textContent==='Find proof'&&badge(3).textContent==='Find proof','Inserted a failed proof')
  }
  return {definition:'confirmed',badCitation:'identified on both attempts'}
}finally{Worker.prototype.postMessage=post}
