// Offscreen browser test for public/workspace.html at desktop and phone widths.
// Fixture calls are in-memory. No request reaches the message service.
const find=s=>document.querySelector(s);
const assert=(test,why)=>{if(!test) throw Error(why)};
const visible=element=>!!element?.getClientRects().length;
const user={id:'prof-id',username:'prof'};
const now=new Date().toISOString();
const customer='reader';
let mine=true;
let fail=false,accountsChanged=0,notifications=0;
let records=[
  {id:'question-1',body:'How do I start a proof? <img src=x onerror=alert(1)>',createdAt:now,fromOwner:false}
];
const calls=[];
const thread=id=>({
  id,subject:'Help with my proof',username:customer,preview:'<b>unsafe preview</b>',
  updatedAt:now,unread:id==='one'?1:0,lastId:records.at(-1).id
});
const mockAPI=async(path,method='GET',data)=>{
  calls.push({path,method,data});
  if(path==='messages')return {user,owner:mine,threads:[thread('one')],next:'cursor/1',unread:1};
  if(path==='messages?before=cursor%2F1')return {user,owner:mine,threads:[thread('two')],next:null,unread:1};
  if(path==='messages/one/read' || path==='messages/two/read')return {ok:true};
  const id=path.split('/')[1];
  assert(['one','two'].includes(id),'Unexpected request '+path);
  if(method==='GET')return {user,owner:mine,thread:thread(id),messages:records.slice()};
  assert(data.expectedUserId===user.id,'Missing account binding');
  if(fail)throw Error('Please try again');
  records.push({id:'answer',body:data.body,createdAt:now,fromOwner:mine});
  return {threadId:id,id:'answer'};
};
const summary=(unread,latestId)=>window.dispatchEvent(new CustomEvent('ada:messages',{
  detail:{user,owner:mine,latestId,unread}
}));
const navigate=hash=>{
  history.replaceState(null,'',hash);
  window.dispatchEvent(new Event('hashchange'));
};
const type=text=>{
  const input=find('#mail-reply');
  input.focus();
  input.value=text;
  input.dispatchEvent(new Event('input',{bubbles:true}));
};
const checkWidth=()=>{
  assert(document.documentElement.scrollWidth<=innerWidth,'Workspace overflows screen');
  for(const el of document.querySelectorAll('.mail-thread,.mail-send button,.mail-list a')) {
    if(visible(el))assert(el.getBoundingClientRect().right<=innerWidth,'Inbox overflows screen');
  }
};
// The real workspace restores the signed-out view on first visibility.
await until(()=>!document.hidden && find('#sign-in'));
window.addEventListener('ada:messages-changed',e=>{e.stopImmediatePropagation();notifications++},{capture:true});
find('#content').innerHTML='<div class="wrap inner desktop-shelf"><div class="account-top"><span>@prof</span>'+
  '<a href="#messages" id="workspace-messages" class="quiet-link">Messages <span hidden class="mail-count"></span></a>'+
  '<button id="logout">Sign out</button></div><div id="workspace-shelf"></div><div id="message-board" hidden></div></div>';
navigate('#workspace-shelf');
const inbox=window.ADAInbox.mount(user,mockAPI,()=>accountsChanged++);
summary(1,'question-1');
assert(find('#workspace-messages .mail-count').textContent==='1','Unread count missing');
navigate('#messages');
await until(()=>find('.mail-list a'));
assert(!calls.some(c=>c.path.endsWith('/read')),'A list preview marked messages as read');
assert(!find('.mail-preview b'),'Untrusted preview became HTML');
checkWidth();
find('.mail-more').click();
await until(()=>find('[data-thread=two]'));
navigate('#messages/one');
await until(()=>find('.mail-post') && !find('.mail-thread').hidden);
assert(visible(find('.mail-thread')) && visible(find('#mail-reply')),'Conversation is hidden');
if(innerWidth<=740) {
  assert(!visible(find('.mail-inbox')),'Phone conversation overlaps inbox');
  assert(visible(find('.mail-back')),'No route back to the inbox on phones');
}
assert(!find('.mail-log img') && find('.mail-log').textContent.includes('<img'),'Untrusted body became HTML');
assert(find('#mail-privacy').textContent.includes('@reader'),'Owner sees the recipient');
assert(find('#mail-reply').maxLength===2000,'Reply limit missing');
if(!document.hidden)assert(calls.some(c=>c.path.endsWith('/read') && c.data.lastId==='question-1'),'Missing precise read receipt');
type('  ');
assert(find('.mail-send button').disabled,'Blank message allowed');
type('Begin a proof with the target statement.');
assert(inbox.hasDrafts,'Draft not held');
navigate('#workspace-shelf');
assert(!visible(find('.mail-thread')) && inbox.hasDrafts,'Leaving the inbox lost the draft');
navigate('#messages/two');
await until(()=>!find('.mail-thread').hidden);
assert(!find('#mail-reply').value,'Draft leaked into another question');
navigate('#messages/one');
await until(()=>find('#mail-reply').value.startsWith('Begin'));
records.push({id:'update',body:'Would you give me an example?',createdAt:now,fromOwner:false});
summary(2,'update');
await until(()=>document.querySelectorAll('.mail-post').length===2);
assert(find('#mail-reply').value.startsWith('Begin'),'An incoming message replaced an unsent reply');
fail=true;
find('.mail-send button').click();
await until(()=>find('.mail-notice').textContent.includes('try again'));
assert(find('#mail-reply').value.startsWith('Begin'),'Draft lost on error');
fail=false;
find('#mail-reply').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',ctrlKey:true,bubbles:true,cancelable:true}));
await until(()=>document.querySelectorAll('.mail-post').length===3);
const sends=calls.filter(c=>c.path==='messages/one'&&c.method==='POST');
assert(sends.length===2 && sends[0].data.nonce && sends[0].data.nonce===sends[1].data.nonce,'Retry key changed');
assert(!inbox.hasDrafts && !find('#mail-reply').value,'Sent draft was not cleared');
assert(notifications>=2,'Missing notification refresh');
checkWidth();
window.dispatchEvent(new CustomEvent('ada:messages',{detail:{user:null,unread:0}}));
assert(accountsChanged===1,'Session expiry did not close the private view');
inbox.destroy();
assert(!find('.mail-log'),'Private view was retained');
mine=false;
window.ADAInbox.mount(user,mockAPI,()=>accountsChanged++);
await until(()=>find('.mail-post'));
assert(find('.mail-thread h2').textContent==='Ada','Reader did not see Ada as sender');
assert(!/janelidze/i.test(find('#mail-privacy').textContent),'Unexpected recipient in reply prompt');
assert(find('.mail-log .received p').textContent.startsWith('Begin'),'Reader did not see the reply');
checkWidth();
return {width:innerWidth,ownerReply:sends.length===2,notifications};
