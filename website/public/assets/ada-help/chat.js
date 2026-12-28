// The assistant only sees text entered in this panel. It has no access to
// the proof notebook. Posting a private question is a separate user action.
(() => {
  'use strict';
  // The standalone editor supplies the same library on its inline script.
  // It has no server, even if someone serves the file over HTTP.
  const offlineLibrary=document.currentScript.adaHelpLibrary;
  const offline=typeof offlineLibrary==='function';
  const here=offline?null:new URL('.',document.currentScript.src);
  const brand=document.querySelector('header .brand');
  if(!brand || document.getElementById('adaChatToggle'))return;
  const el=(tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    return node;
  };
  const workspace=offline?null:new URL('../../workspace.html',here).href;
  const button=(name,cls,action)=>{
    const b=el('button',cls,name);
    b.type='button';b.onclick=action;
    return b;
  };
  const portrait=brand.querySelector('.brandArt');
  const toggle=button('', 'adaChatToggle',()=>{
    if(toggle.dataset.search){
      toggle.dispatchEvent(new Event('ada:search-toggle',{bubbles:true}));
    }else if(panel.hidden)open();
    else close(true);
  });
  toggle.id='adaChatToggle';
  toggle.setAttribute('aria-controls','adaChat');
  toggle.setAttribute('aria-expanded','false');
  toggle.setAttribute('aria-haspopup','dialog');
  if(portrait){
    const group=el('div','brand adaChatBrand');
    brand.replaceWith(group);
    brand.className='adaChatHome';
    toggle.append(portrait);
    group.append(toggle,brand);
  }else{
    // The hosted editor normally draws its portrait in a pseudo-element.
    brand.classList.add('adaChatBrand');
    toggle.append(el('span','adaChatFace'));
    brand.prepend(toggle);
  }
  toggle.insertAdjacentHTML('beforeend','<span class="adaChatDots" aria-hidden="true"><i></i><i></i><i></i></span>');
  const badge=el('span','adaChatBadge');
  badge.setAttribute('aria-hidden','true');badge.hidden=true;
  toggle.append(badge);
  const panel=el('section');
  panel.id='adaChat';panel.hidden=true;
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-labelledby','adaChatTitle');
  const svg=d=>'<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
  const arrow=svg('M5 12h14m-6-6 6 6-6 6');
  const mail=svg('M3 5h18v14H3z M3 6l9 7 9-7');
  panel.innerHTML=`
    <div class="adaHeading">
      <span class="adaGem" aria-hidden="true">✦</span>
      <span id="adaChatTitle">Ask Ada</span>
      <a class="adaInbox" target="_blank" rel="noopener">${mail}<span>Messages</span></a>
      <button type="button" class="adaReset" title="Clear local chat" aria-label="Clear local chat">${svg('M4 4v6h6 M4 10a8 8 0 1 1 1 7')}</button>
      <button type="button" class="adaClose" title="Close chat" aria-label="Close chat">${svg('M6 6l12 12M6 18 18 6')}</button>
    </div>
    <button type="button" class="adaJump" hidden></button>
    <div class="adaScroll" tabindex="0" aria-label="Conversation">
      <div class="adaWelcome">
        <div class="adaFace" aria-hidden="true"></div>
        <div class="adaInvite">What’s on your mind?</div>
        <div class="adaHint">Ask about the Lab, work through a proof or just say hello.</div>
        <div class="adaStarters"></div>
      </div>
      <div class="adaLog" role="log" aria-live="polite" aria-relevant="additions"></div>
      <div class="adaStatus" role="status" hidden></div>
      <div class="adaOptions"></div>
    </div>
    <form class="adaCompose">
      <div class="adaInputWrap">
        <textarea rows="1" maxlength="2000" aria-label="Message Ada" placeholder="Ask Ada anything…" autocomplete="off"></textarea>
        <button type="submit" title="Send message" aria-label="Send message" disabled>${svg('M12 19V5m-7 7 7-7 7 7')}</button>
      </div>
      <div class="adaPrivacy">Chat stays here unless you choose to send a question.</div>
    </form>`;
  // Keep the panel outside the site's navigation and the editor's clipping area.
  document.body.append(panel);
  const find=s=>panel.querySelector(s);
  const log=find('.adaLog'), scroll=find('.adaScroll'), input=find('textarea'), send=find('[type=submit]');
  const welcome=find('.adaWelcome'), options=find('.adaOptions'), status=find('.adaStatus');
  const inbox=find('.adaInbox'), jump=find('.adaJump');
  if(offline){
    inbox.remove();jump.remove();
    find('.adaPrivacy').textContent='Chat stays on this device. Messaging requires the online Lab.';
  }else inbox.href=workspace+'#messages';
  let session=null, pending=null, generation=0, busy=false, requestNumber=0;
  let poll, fetching, fetchingThread, revision=0, unavailable=false;
  const seen=new Set();
  function place(){
    if(panel.hidden)return;
    const r=toggle.getBoundingClientRect(), v=window.visualViewport;
    const width=v?.width||innerWidth,height=v?.height||innerHeight;
    const x=v?.offsetLeft||0, y=v?.offsetTop||0;
    const w=Math.min(424,width-20);
    const left=x+Math.max(10,Math.min(r.left-x-9,width-w-10));
    const top=y+Math.max(8,Math.min(r.bottom-y+14,height-295));
    Object.assign(panel.style,{left:left+'px',top:top+'px',width:w+'px',height:Math.min(555,height-(top-y)-10)+'px'});
    panel.style.setProperty('--pointer',Math.max(21,Math.min(w-20,r.left+r.width/2-left))+'px');
  }
  function open(){
    panel.hidden=false;
    toggle.setAttribute('aria-expanded','true');
    place(); input.focus({preventScroll:true});
    if(!log.children.length)scroll.scrollTop=0;
    if(!offline)refresh(true);
  }
  function close(restore){
    panel.hidden=true;toggle.setAttribute('aria-expanded','false');
    if(restore)toggle.focus({preventScroll:true});
  }
  // The editor owns the search screen. Chat only receives the button state.
  let chatTitle='Chat with Ada';
  function describeToggle(){
    const state=toggle.dataset.search;
    const title=state?(state==='open'?'Hide proof activity':'View proof activity'):chatTitle;
    toggle.title=title;toggle.setAttribute('aria-label',title);
  }
  toggle.addEventListener('ada:search-display',({detail})=>{
    if(detail){
      if(!panel.hidden)close(false);
      toggle.dataset.search=detail;
    }else delete toggle.dataset.search;
    toggle.setAttribute('aria-controls',detail?'proofLens':'adaChat');
    toggle.setAttribute('aria-expanded',String(detail==='open'));
    describeToggle();
  });
  function bottom(first){
    scroll.scrollTop=scroll.scrollHeight;
    if(first?.isConnected)scroll.scrollTop+=Math.min(0,first.getBoundingClientRect().top-scroll.getBoundingClientRect().top-10);
  }
  function setStatus(text=''){status.textContent=text;status.hidden=!text}
  function resize(){
    input.style.height='auto'; input.style.height=Math.min(106,input.scrollHeight)+'px';
    send.disabled=!input.value.trim()||busy;
  }
  function reset(){
    generation++; busy=false; pending=null;
    input.value='';seen.clear();log.replaceChildren();options.replaceChildren();
    setStatus();welcome.hidden=false;resize();
  }
  find('.adaClose').onclick=()=>close(true);
  find('.adaReset').onclick=()=>{reset();input.focus()};
  window.addEventListener('resize',place);
  window.visualViewport?.addEventListener('resize',place);
  window.visualViewport?.addEventListener('scroll',place);
  document.addEventListener('pointerdown',e=>{
    if(!panel.hidden && !toggle.contains(e.target) && !panel.contains(e.target))close(false);
  });
  document.addEventListener('focusin',e=>{
    if(!panel.hidden && !toggle.contains(e.target) && !panel.contains(e.target))close(false);
  });
  panel.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();close(true)}
    if(e.target===input && e.key==='Enter' && !e.shiftKey && !e.isComposing){
      e.preventDefault();if(!send.disabled)find('form').requestSubmit();
    }
  });
  input.oninput=resize;

  // Load the question bank only when it is needed. Local previews and
  // browsers without Worker support use the same engine in short slices.
  function load(file) {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src=new URL(file,here);script.onload=resolve;script.onerror=reject;
      document.head.append(script);
    });
  }
  async function loadLibrary(){
    if(offline)return offlineLibrary();
    await Promise.all(['search','casual','platform','technical','explain'].map(x=>load(x+'.js?v='+(x==='platform'?14:11))));
  }
  let engine,worker;
  async function inline(text) {
    if(!engine)engine=loadLibrary()
      .then(()=>AdaHelpSearch.build(AdaSources,()=>new Promise(r=>setTimeout(r,5))))
      .catch(e=>{engine=null;throw e});
    return (await engine).nearest(text);
  }
  async function match(text){
    if(offline||location.protocol==='file:'||!window.Worker||engine)return inline(text);
    let active;
    try {
      active=worker ||= new Worker(new URL('worker.js?v=12',here));
      const id=++requestNumber;
      return await new Promise((resolve,reject)=>{
        function cleanup(){
          clearTimeout(timer);
          active.removeEventListener('message',receive);
          active.removeEventListener('error',failed);
        }
        function failed(e){
          cleanup();e?.preventDefault();reject(Error('Worker unavailable'));
        }
        function receive({data}){
          if(data.id!==id)return;
          cleanup();
          data.error?reject(Error('Question library unavailable')):resolve(data.result);
        }
        const timer=setTimeout(failed,30000);
        active.addEventListener('message',receive);
        active.addEventListener('error',failed);
        active.postMessage({id,text});
      });
    } catch {
      if(worker===active){active?.terminate();worker=null}
      return inline(text);
    }
  }
  function add(who,body,caption) {
    welcome.hidden=true;
    const row=el('div','adaTurn '+who);
    if(caption)row.append(el('div','adaCaption',caption));
    const text=el('div','adaText');
    // Author messages and visitor text always render literally.
    if(who==='bot') {
      String(body).split('`').forEach((part,i)=>{
        text.append(i%2?el('code',part.includes('\n')?'adaBlock':'',part):document.createTextNode(part));
      });
    }else text.textContent=body;
    row.append(text);log.append(row);
    while(log.childElementCount>60)log.firstElementChild.remove();
    return row;
  }
  function answer(item) {
    const row=add('bot',item.a);
    row.prepend(el('div','adaMatch',item.key));
    row.prepend(el('div','adaCaption',AdaVoice.say(item.score)));
    return row;
  }
  function offer(replies){
    for(const [label,text,next] of replies||[]) {
      options.append(button(label,'adaChip',()=>{
        add('mine',label);
        options.replaceChildren();
        const row=answer({a:text,key:label,score:1});
        offer(next);bottom(row);input.focus({preventScroll:true});
      }));
    }
  }
  function showHelp(text,replies){
    pending={text,replies,nonce:crypto.randomUUID?.(),userId:session?.user?.id};
    delivery();
  }
  function delivery() {
    if(!pending)return;
    options.replaceChildren();
    const preview=el('label','adaPreview');
    const draft=el('textarea');
    draft.rows=2;draft.maxLength=2000;draft.value=pending.text;
    preview.append(el('strong','','Your question'),draft);
    options.append(preview);
    draft.oninput=()=>{
      pending.text=draft.value;
      pending.nonce=crypto.randomUUID?.();
      const send=options.querySelector('button.adaSendPrivate');
      if(send)send.disabled=!pending.text.trim();
    };
    if(unavailable){
      setStatus('Messages are unavailable. Your question is still here.');
      options.append(button('Try again','adaChip',()=>refresh(true)));
    }else if(!session?.user) {
      const a=el('a','adaChip adaSendPrivate','Sign in to send your question');
      a.href=workspace+'#messages';a.target='_blank';a.rel='noopener';
      options.append(a,button('I’ve signed in','adaChip',()=>refresh(true)));
    } else {
      const submit=button('Send question','adaChip adaSendPrivate',submitQuestion);
      submit.disabled=!pending.text.trim();
      options.append(submit);
    }
    options.append(button('Keep it here','adaChip',()=>{
      const choices=pending.replies;
      pending=null;options.replaceChildren();setStatus();offer(choices);bottom();input.focus();
    }));
  }
  async function ask(text) {
    if(!text||busy)return;
    const pass=++generation;
    let row;
    pending=null;options.replaceChildren();
    add('mine',text);
    input.value='';busy=true;resize();setStatus('Ada is thinking…');bottom();
    try{
      if(/^Create\s+a\s+theorem\.$/i.test(text)){
        // Only the editor can start a search. No manuscript or proof data enters chat.
        setStatus();
        const request=new Event('ada-create-theorem',{bubbles:true,cancelable:true});
        if(!document.dispatchEvent(request)){
          row=add('bot','I’ve passed your request to the proof editor.');
          close(false);
        }else{
          row=add('bot','Open your theory in the proof editor and type `Create a theorem.` on a new line. I’ll look for a short theorem I can prove from the results above it.');
          if(!offline){
            const link=el('a','adaChip','Open editor');
            link.href=new URL('../../editor/index.html',here).href;
            link.target='_blank';link.rel='noopener';
            options.append(link);
          }
        }
        return;
      }
      const result=await match(text);
      if(pass!==generation)return;
      setStatus();
      if(offline && result.handoff){
        row=add('bot','I can only use the built-in guide here. Try rephrasing your question or ask about a proof step.');
        return;
      }
      row=answer(result);
      if(result.handoff)showHelp(text,result.replies);
      else {
        offer(result.replies);
        if(!offline)row.append(button('Ask for a follow-up','adaFollow',()=>{
          if(busy)return;
          setStatus('Review your question before sending. The rest of this chat stays here.');
          showHelp(text,result.replies);bottom();
        }));
      }
    } catch {
      if(pass!==generation)return;
      setStatus(offline?'The built-in guide could not load. Please try again.':'The question library could not load. Try again or request a reply.');
      options.append(button('Retry','adaChip',()=>ask(text)));
      if(!offline)options.append(button('Request a reply','adaChip',()=>{showHelp(text);bottom()}));
    } finally {
      if(pass===generation){busy=false;resize();bottom(row)}
    }
  }
  for(const q of ['What’s new in v60?','How do I start a theory?','How do I write a proof?','What is a formulator?','How are you?']) {
    const b=button(q,'adaStarter',()=>ask(q));b.insertAdjacentHTML('beforeend',arrow);find('.adaStarters').append(b);
  }
  find('form').onsubmit=e=>{e.preventDefault();ask(input.value.trim())};
  if(offline){describeToggle();return}

  // Private conversations use the same signed-in session as Workspace.
  // No question leaves the tab until the visitor chooses Send question.
  async function api(path,data){
    const response=await fetch('/api/messages'+path,{
      cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(15000),
      ...(data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}:{})
    });
    const result=await response.json();
    if(!response.ok)throw Object.assign(Error(result.error||'Messages are unavailable.'),{status:response.status});
    return result;
  }
  async function submitQuestion(){
    if(!pending?.text.trim()||!session?.user||busy)return;
    const item=pending, pass=generation;
    item.userId ||= session.user.id;
    if(!item.nonce || item.userId!==session.user.id) {
      setStatus('Please reopen this question from a signed-in, secure tab.');return;
    }
    busy=true;resize();options.replaceChildren();setStatus('Sending question…');
    try {
      const sent=await api('',{body:item.text,nonce:item.nonce,expectedUserId:item.userId});
      if(pass!==generation)return;
      pending=null;seen.add(sent.id);
      add('mine',item.text.trim(),'Question sent');
      setStatus();
      answer({score:1,key:'Will Ada get back to me?',a:'I’ll give this some thought and get back to you here. My portrait will light up when I reply.'});
      threadLink(sent.threadId,'View in Messages');changed();
    } catch {
      if(pass!==generation)return;
      setStatus('I couldn’t confirm delivery. Check your connection or sign in again, then retry.');
      delivery();refresh();
    } finally {
      if(pass===generation){busy=false;resize();bottom()}
    }
  }
  function threadLink(id,label){
    const a=el('a','adaThread',label);
    a.href=workspace+'#messages/'+encodeURIComponent(id);a.rel='noopener';a.target='_blank';
    log.lastElementChild.append(a);
  }
  function notice(data) {
    const n=data?.unread||0;
    const title=n?'Ada · '+n+' unread '+(n===1?'message':'messages'):'Chat with Ada';
    chatTitle=title;describeToggle();
    badge.hidden=!n;badge.textContent=n>99?'99+':n||'';
    toggle.classList.toggle('adaWaiting',!!n);
    inbox.setAttribute('aria-label',n?'Messages, '+n+' unread':'Messages');
    inbox.querySelector('span').textContent=n?'Messages ('+n+')':'Messages';
    jump.hidden=!n;
    jump.textContent=data?.owner?'Open your inbox →':'Read a new reply →';
    jump.onclick=()=>data.owner?inbox.click():receive(data);
  }
  async function receive(data){
    if(panel.hidden||document.hidden||!data?.latestThreadId||data.owner||fetchingThread)return;
    const account=data.user.id,threadId=data.latestThreadId,pass=generation;
    const route='/'+encodeURIComponent(threadId);
    fetchingThread=true;
    try{
      const result=await api(route);
      if(session?.user?.id!==account||result.user.id!==account||panel.hidden||document.hidden||pass!==generation)return;
      // Only display the new part of the conversation with its question for
      // context. Further batches and other conversations keep their badge.
      const messages=result.messages;
      const unread=messages.filter(m=>m.unread && m.fromOwner).slice(0,5);
      if(!unread.length){refresh();return}
      const prior=messages.slice(0,messages.indexOf(unread[0])).findLast(m=>!m.fromOwner);
      if(prior && !seen.has(prior.id)){
        seen.add(prior.id);
        add('mine',prior.body,'Your question');
      }
      let first;
      for(const message of unread) {
        if(seen.has(message.id))continue;
        seen.add(message.id);
        const row=add('reply',message.body,'Ada');
        first ||= row;
      }
      if(first)threadLink(threadId,'Reply in Messages');
      bottom(first);
      await api(route+'/read',{lastId:unread.at(-1).id,expectedUserId:account});
      changed();
    }catch{
      if(session?.user?.id!==account)return;
      jump.textContent='View your reply in Messages →';jump.onclick=()=>inbox.click();
    }finally{fetchingThread=false}
  }
  function publishSummary(data,opening=false){
    if(session?.user && session.user.id!==data.user?.id)reset();
    const old=session, recovered=unavailable;
    unavailable=false;
    session=data;
    notice(data);
    if(pending && !busy && (recovered||old?.user?.id!==data.user?.id)){
      if(recovered)setStatus();
      delivery();
    }
    window.dispatchEvent(new CustomEvent('ada:messages',{detail:data}));
    // Reading one conversation must leave older unanswered threads waiting.
    const incoming=old?.latestId!==data.latestId && data.unread>=(old?.unread||0);
    if(data.unread && !busy && !data.owner && !panel.hidden &&
      (opening||incoming) && !pending) receive(data);
  }
  function signedOut(){
    revision++;
    publishSummary({user:null,unread:0});
  }
  window.addEventListener('ada:signed-out',signedOut);
  let channel,accountChannel;
  try{
    accountChannel=new BroadcastChannel('ada-library-session');
    accountChannel.onmessage=event=>{
      if(event.data==='signed-out')signedOut();
    };
    channel=new BroadcastChannel('ada-library-messages');
    channel.onmessage=()=>refresh();
  }catch{}
  function changed(){window.dispatchEvent(new Event('ada:messages-changed'))}
  function pollLater() {
    clearTimeout(poll);
    if(document.hidden || location.protocol==='file:')return;
    poll=setTimeout(()=>refresh(),session?.user ? (panel.hidden?30000:10000) : 90000);
  }
  async function refresh(opening=false,forced=false){
    if(location.protocol==='file:'&&!forced&&!session?.user)return;
    if(fetching) {if(opening)fetching.opening=true;return}
    const r=++revision, job=fetching={opening};
    try{
      const data=await api('?summary=1');
      if(revision===r)publishSummary(data,job.opening);
    }catch(error){
      // A failed summary must not imply a sign-out or mark a reply read.
      if(revision===r && (!session || error.status===503)){
        unavailable=true;
        if(pending&&!busy)delivery();
      }
    }finally{
      fetching=null;pollLater();
      if(revision!==r && !document.hidden)refresh(job.opening,forced);
    }
  }
  window.addEventListener('ada:messages-changed',()=>{
    channel?.postMessage('ada-inbox');
    if(fetching)revision++;
    refresh(false,true);
  });
  window.addEventListener('focus',()=>refresh());
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clearTimeout(poll);
    else refresh();
  });
  // A page restored from the back-forward cache may now have a different user.
  window.addEventListener('pagehide',()=>{
    clearTimeout(poll);close(false);reset();revision++;session=null;notice(null);
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  notice(null);refresh();
})();
