// Run in the editor with preview_test.py. Delay delivery of real worker messages
// so even an instant proof stays on screen long enough to inspect the clock.
const byId=id=>document.getElementById(id);
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>byId('stopCompute').disabled;
const timer=byId('timing'),dialogTime=byId('outputTime');
const pair=byId('proofTimes'),find=byId('findTime'),check=byId('checkTime');
const visible=el=>el.getBoundingClientRect().width>0&&el.getBoundingClientRect().height>0;
await until(()=>document.querySelector('.cm-content')&&idle());
if(byId('autoRecheck').getAttribute('aria-checked')==='true')byId('autoRecheck').click();
const picker=byId('searchEngine'),limit=byId('limit'),bar=byId('computeBar');
assert(picker.options[0].text==='Leo v22'&&picker.options[1].text==='Anna v4','Missing engine versions');
const upload=byId('upload'),files=new DataTransfer();
files.items.add(new File([[
  'Theory 1 (Timing).','Formulators 1.1. P(), Q(), a.',
  'Axiom 1.2. P(a).','Axiom 1.3. For any x, if P(x) then Q(x).',
  'Lemma 1.4. For any x, if P(x) then P(x).','Let x be such that P(x). Conclude P(x). QED.',
  'Theorem 1.5. Q(a).','Theorem 1.6. P(a).'
].join('\n')],'Timing.ada',{type:'text/plain'}));
upload.files=files.files;
await upload.onchange({target:upload});
const badge=n=>document.querySelector('.proofBadge[data-line="'+n+'"]');
await until(()=>idle()&&badge(7));
const position=()=>JSON.stringify(['computeBar','proofTime','limit','duration','stopCompute','depGraph','autoRecheck']
  .map(id=>byId(id).getBoundingClientRect().toJSON()));
let before;
const post=Worker.prototype.postMessage;
let paused=null,mode='',record=[];
Worker.prototype.postMessage=function(packet,...args){
  if(!mode||typeof packet.id!=='number'||!packet.proofGroups)return post.call(this,packet,...args);
  if(mode==='check'){
    mode='';
    paused=()=>post.call(this,packet,...args);
    return
  }
  if(mode==='search'&&packet.lines.some(s=>/^Prove\b/.test(s))){
    mode='';
    const receive=this.onmessage,hold=[];
    this.onmessage=event=>{
      if(paused){hold.push(event);return}
      receive.call(this,event);
      if(event.data.kind==='search'&&event.data.seconds>0){
        assert(packet.searchEngine===picker.value,'Wrong search engine');
        paused=()=>{
          this.onmessage=receive;
          for(const e of hold)receive.call(this,e)
        }
      }
    }
  }
  return post.call(this,packet,...args)
};
function setLimit(n){
  limit.value=String(n);
  for(const type of ['input','change'])limit.dispatchEvent(new Event(type,{bubbles:true}))
}
let hasSearched=false;
function checkIdle(){
  assert(position()===before,'Toolbar moved after the check');
  assert(!dialogTime.textContent&&!byId('timeLeft').textContent,'Clock remained active');
  const text=timer.textContent;
  if(hasSearched){
    assert(/^Last \d+(?:\.\d+)?\s+m?s$/.test(text)&&visible(timer),'Lost search time '+text);
    assert(visible(byId('proofTime').querySelector('label')),'Lost time label');
    assert(timer.scrollWidth<=timer.clientWidth+1,'Final time overlaps slider')
  }else assert(!text,'A check replaced the final search time')
}
async function inspect(phase){
  await until(()=>paused,30000);
  if(phase==='Searching')hasSearched=true;
  await wait(380);
  const text=timer.textContent,r=timer.getBoundingClientRect();
  assert(position()===before,'Toolbar moved during '+phase+' at '+innerWidth);
  assert(visible(timer)&&r.left>=0&&r.right<=innerWidth,'Timer invisible at '+innerWidth);
  assert(r.right<=limit.getBoundingClientRect().left+1&&timer.scrollWidth<=timer.clientWidth+1,'Timer overlaps slider');
  assert(bar.scrollWidth<=bar.clientWidth+1,'Toolbar overflow');
  assert(visible(byId('duration'))&&byId('duration').textContent===(limit.value==='0'?'Off':'15 s'),'Lost slider value');
  assert(text.startsWith(phase)&&parseFloat(text.split(' ')[1])>0,'Timer did not advance '+text);
  assert(dialogTime.textContent===text,'Output time out of sync');
  if(phase==='Searching')assert(byId('timeLeft').textContent.includes('s left'),'Lost search countdown');
  record.push(text);
}
async function resume(){
  const next=paused;paused=null;next();
  await until(idle,30000);
  checkIdle();
}
try{
  setLimit(0);before=position();
  mode='check';badge(5).click();
  await inspect('Checking');
  byId('openOutput').click();await wait(150);
  assert(visible(dialogTime)&&dialogTime.textContent===timer.textContent,'Output timer hidden');
  byId('closeOutput').click();
  await resume();
  assert(!visible(pair),'Checking written text invented a search');
  setLimit(15);before=position();
  mode='search';badge(7).click();
  await inspect('Searching');
  assert(visible(pair)&&check.textContent==='—','Charged setup to written replay');
  // Release the completed search, then pause the subsequent written check.
  // While it is pending, only the second duration should increase.
  mode='check';
  const send=paused;paused=null;send();
  await inspect('Checking');
  const found=find.textContent,checking=check.textContent;
  await wait(240);
  assert(visible(pair)&&found===find.textContent&&checking!==check.textContent,'Phase clocks not independent');
  assert(pair.scrollWidth<=pair.clientWidth+1,'Phase times overlap slider');
  await resume();
  assert(visible(pair)&&found===find.textContent&&parseFloat(check.textContent)>=.5,'Lost phase totals');
  assert(badge(7).dataset.state==='confirmed','Leo proof failed');
  picker.value='anna';picker.dispatchEvent(new Event('change',{bubbles:true}));
  before=position();mode='search';byId('computeAllProofs').click();
  assert(timer.textContent.startsWith('Searching'),'Batch started with the wrong activity');
  const logo=byId('adaChatToggle');
  if(logo)assert(logo.dataset.search==='active','Batch did not activate Ada before the first search event');
  await inspect('Searching');
  assert(check.textContent==='—','Carried the previous check into a new batch');
  byId('stopCompute').click();await until(idle);
  await wait(250);checkIdle();
  if(logo)assert(!logo.dataset.search,'Stop did not release Ada');
  return {width:innerWidth,record,stopped:true}
}finally{Worker.prototype.postMessage=post}
