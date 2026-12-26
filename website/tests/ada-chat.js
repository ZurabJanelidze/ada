// Offscreen browser test with a local-only message service. The question
// index, user interface and account change handling run as shipped.
const find=s=>document.querySelector(s);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const panel=find('#adaChat'),toggle=find('#adaChatToggle'),badge=find('.adaChatBadge');
const client={id:'reader',username:'reader'};
let user=null,retry=true;
const threads=new Map(),posts=[],reads=[];
function incoming(id,body){
  if(!threads.has(id))threads.set(id,[{id,body:'Earlier request',fromOwner:false}]);
  threads.get(id).push({id:crypto.randomUUID(),body,fromOwner:true,unread:true});
}
const notify=()=>window.dispatchEvent(new Event('ada:messages-changed'));
const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
window.fetch=async(path,opts)=>{
  assert(path.startsWith('/api/messages'),'Unexpected request '+path);
  if(path.includes('?summary')){
    const waiting=[...threads].flatMap(([t,rows])=>rows.filter(m=>m.unread).map(m=>[t,m.id]));
    const [latestThreadId,latestId]=waiting.at(-1)||[];
    return json({user,owner:false,latestThreadId,latestId,unread:waiting.length});
  }
  assert(user,'Only a signed in account may open a thread');
  const data=opts.body && JSON.parse(opts.body);
  if(data)assert(data.expectedUserId===user.id,'Stale account');
  if(path==='/api/messages'){
    posts.push(data);
    if(retry){retry=false;throw Error('Lost connection')}
    threads.set('new',[{id:'new',body:data.body,fromOwner:false}]);
    return json({threadId:'new',id:'new'});
  }
  const [,,kind,id,action]=path.split('/');
  const messages=threads.get(id);
  assert(kind==='messages' && messages,'No such conversation');
  if(action==='read'){
    reads.push(id);
    for(const m of messages){m.unread=false;if(m.id===data.lastId)break}
    return json({ok:true});
  }
  return json({user,owner:false,messages,thread:{id,unread:messages.filter(m=>m.unread).length,lastId:messages.at(-1).id}});
};
const input=find('#adaChat .adaCompose textarea');
const type=async text=>{
  input.value=text;input.dispatchEvent(new Event('input'));
  const count=panel.querySelectorAll('.bot').length;
  panel.querySelector('form').requestSubmit();
  await until(()=>panel.querySelectorAll('.bot').length>count||find('#adaChat .adaStatus').textContent.includes('could not load'),30000);
  assert(!find('#adaChat .adaStatus').textContent.includes('could not load'),'Question library failed to load');
};
assert(toggle&&panel.hidden&&badge.hidden,'Starts closed and clear');
toggle.click();await wait(250);
assert(!panel.hidden && document.activeElement===input,'Open and focused');
const skin=getComputedStyle(panel);
assert(skin.backdropFilter==='none'&&(!skin.webkitBackdropFilter||skin.webkitBackdropFilter==='none'),
  'Opening chat must keep the page behind it sharp');
if(!matchMedia('(prefers-reduced-transparency: reduce)').matches)
  assert(skin.backgroundImage.includes('rgba(')||skin.backgroundColor.startsWith('rgba('),'Chat should be translucent');
const box=panel.getBoundingClientRect();
assert(box.right<=innerWidth&&box.left>=0&&box.bottom<=innerHeight,'Panel must fit');
await type('How are you?');
assert(find('#adaChat .adaCaption').textContent==='Okay so you want to know:','High confidence');
assert(find('#adaChat .adaMatch').textContent==='How are you?','Matched key');
assert(panel.querySelectorAll('.adaChip').length>=2,'Reply choices');
const branch=[...find('.adaOptions').children].find((n,i)=>AdaSources.casual().next().value.replies[i]?.[2]?.length);
(branch||find('.adaChip')).click();
assert(panel.querySelectorAll('.bot').length===2,'Selected a branch');
await type('How do I write a proof?');
assert(find('#adaChat .bot:last-child code'),'Technical text and code');
await type('Can I talk to a human?');
assert(find('.adaSendPrivate').tagName==='A' && posts.length===0,'Guest sign in required');
user=client;notify();
await until(()=>find('button.adaSendPrivate'));
assert(posts.length===0,'Typing and signing in do not send a message');
assert(find('button.adaSendPrivate').textContent==='Send question','Follow-up button');
const draft=find('.adaPreview textarea');
draft.value='How do I search for just the next proof line?';
draft.dispatchEvent(new Event('input'));
find('button.adaSendPrivate').click();
await until(()=>find('.adaStatus').textContent.includes('confirm delivery'));
assert(!panel.textContent.includes('Question sent'),'No confirmation after error');
find('button.adaSendPrivate').click();
await until(()=>find('.adaThread'));
assert(posts.length===2&&posts[0].nonce===posts[1].nonce,'Stable retry');
assert(posts[0].body===draft.value && Object.keys(posts[0]).length===3,'Only selected question shared');
assert(panel.textContent.includes('I’ll give this some thought and get back to you here.'),'Acknowledged delivery');
toggle.click();
incoming('new','Your first answer. <b>Only text</b>');
incoming('second','Your second answer.');
notify();await until(()=>badge.textContent==='2');await wait(90);
assert(toggle.classList.contains('adaWaiting')&&!reads.length&&!find('.adaTurn.reply'),'Activity while closed');
if(location.hash==='#notification')return {unread:badge.textContent};
toggle.click();
await until(()=>reads.length===1&&badge.textContent==='1');
await wait(180);
assert(find('.adaTurn.reply .adaCaption').textContent==='Ada','Reply is labelled Ada');
assert(!/janelidze|privately/i.test(panel.textContent),'Unexpected recipient in chat');
assert(reads[0]==='second'&&reads.length===1,'Exactly one conversation opened');
assert(find('.adaTurn.reply').textContent.includes('Your second answer.'),'Reply appears in chat');
find('.adaJump').click();
await until(()=>reads.length===2&&badge.hidden);
assert(!toggle.classList.contains('adaWaiting')&&!find('.adaTurn.reply b')&&panel.textContent.includes('<b>Only text</b>'),'Literal reply and cleared activity');
incoming('new','A further reply while the chat is open.');
notify();
await until(()=>reads.length===3 && badge.hidden);
assert(panel.querySelectorAll('.adaTurn.reply').length===3,'One copy of each reply');
assert(find('.adaTurn.reply:last-child a').href.endsWith('workspace.html#messages/new'),'Link to the same conversation');
if(location.hash==='#reply')return {reads,posts:posts.length};
user={id:'other',username:'other'};notify();
await until(()=>!find('#adaChat .adaTurn'));
assert(!panel.textContent.includes('Your second answer.'),'Account switch clears private content');
await type('Create a theorem.');
assert(!panel.hidden&&find('.adaOptions a')?.href.endsWith('/editor/index.html'),
  'Outside the editor, the command links to the editor');
let requested=0;
document.addEventListener('ada-create-theorem',event=>{
  requested++;
  event.preventDefault();
},{once:true});
await type('Create a theorem.');
assert(requested===1&&panel.hidden&&posts.length===2&&!find('.adaSendPrivate'),
  'Editor accepts the command locally and chat closes');
toggle.click();
await type('How do you feel today?');
input.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Escape'}));
assert(panel.hidden && document.activeElement===toggle,'Escape restores focus');
toggle.click();
return {width:innerWidth,posts:posts.length,reads,switched:true};
