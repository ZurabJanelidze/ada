/* The workspace and the portrait share one notification source. A list item
   never acknowledges a message. Only an open conversation can do so. */
(() => {
  'use strict';
  const route = () => /^#messages(?:\/([a-zA-Z0-9_-]{1,64}))?$/.exec(location.hash);
  const changed = () => window.dispatchEvent(new Event('ada:messages-changed'));
  const day = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short'});
  const stamp = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const time = (iso,format) => '<time datetime="'+esc(iso)+'" title="'+esc(stamp.format(new Date(iso)))+'">'+esc(format.format(new Date(iso)))+'</time>';
  const countLabel = n => n+' unread message'+(n===1?'':'s');
  const badge = n => n>0?'<span class="mail-count" aria-label="'+countLabel(n)+'">'+n+'</span>':'';

  function mount(user,api,expired) {
    const container=document.getElementById('message-board');
    const home=document.getElementById('workspace-shelf');
    const link=document.getElementById('workspace-messages');
    const title=document.title;
    const controller=new AbortController();
    const {signal}=controller;
    const live=()=>!signal.aborted && container.isConnected;
    const find=selector=>container.querySelector(selector);
    const threads=new Map(), drafts=new Map();
    let current='',cursor=null,owner=false,latest='',listSeq=0,detailSeq=0;
    let displayed=null, reading=null;
    container.innerHTML=
      '<div class="mail-title"><h1 tabindex="-1">Messages</h1>'+
        '<a href="#workspace-shelf" class="quiet-link">'+icon('back',16)+'Workspace</a></div>'+
      '<div class="mail-split">'+
        '<div class="mail-inbox" role="region" aria-label="Conversations">'+
          '<div class="mail-tools"><strong>Inbox <span class="mail-total"></span></strong>'+
            '<button type="button" class="mail-refresh">Refresh</button></div>'+
          '<div class="mail-scroller"><ul class="mail-list"></ul>'+
            '<p class="mail-status" role="status"></p>'+
            '<button type="button" class="mail-more" hidden>Show earlier messages</button></div></div>'+
        '<div class="mail-detail" role="region" aria-label="Private conversation">'+
          '<a class="mail-back quiet-link" href="#messages">'+icon('back',16)+'All messages</a>'+
          '<p class="mail-placeholder" role="status"></p>'+
          '<div class="mail-thread" hidden>'+
            '<h2 tabindex="-1"></h2>'+
            '<div class="mail-log" role="log" aria-live="polite" aria-label="Message history" tabindex="0"></div>'+
            '<form class="mail-form">'+
              '<label for="mail-reply">Reply</label><small id="mail-privacy"></small>'+
              '<textarea id="mail-reply" rows="3" required maxlength="2000" aria-describedby="mail-privacy" autocomplete="off"></textarea>'+
              '<div class="mail-send"><small class="mail-length"></small>'+
              '<button type="submit" class="btn dark">Send reply '+icon('arrow',16)+'</button></div>'+
            '</form></div>'+
          '<p class="mail-notice" role="status"></p></div></div>';
    const list=find('.mail-list'), status=find('.mail-status'), more=find('.mail-more');
    const pane=find('.mail-thread'), log=find('.mail-log'), heading=find('h2');
    const form=find('form'), reply=find('textarea'), send=find('button[type=submit]');
    const notice=find('.mail-notice'), placeholder=find('.mail-placeholder');
    const active=id=>live() && !container.hidden && current===id;

    // A sign-out or a different account in a second tab invalidates the view.
    function sameAccount(data) {
      if (!live()) return false;
      if (data.user?.id!==user.id) {
        expired();
        return false;
      }
      owner=data.owner;
      return true;
    }
    function failed(error,where) {
      if (error.status===401) return expired();
      where.textContent=error.message||'Could not load messages. Try again.';
    }
    function total(n) {
      const bubble=link.querySelector('.mail-count');
      bubble.hidden=!n;
      bubble.textContent=String(n);
      bubble.setAttribute('aria-label',countLabel(n));
      find('.mail-total').innerHTML=badge(n);
    }
    function drawList() {
      const focus=list.contains(document.activeElement)?document.activeElement.dataset.thread:null;
      list.innerHTML=[...threads.values()].map(t=>
        '<li><a data-thread="'+esc(t.id)+'" href="#messages/'+encodeURIComponent(t.id)+'" '+
          (current===t.id?'aria-current="page" ':'')+(t.unread?'class="unread"':'')+'>'+
          '<span class="mail-meta"><strong>'+esc(owner?'@'+t.username:'Ada')+'</strong>'+
            time(t.updatedAt,day)+badge(t.unread)+'</span>'+
          '<span class="mail-subject">'+esc(t.subject)+'</span>'+
          '<span class="mail-preview">'+esc(t.preview)+'</span></a></li>'
      ).join('');
      if (focus) [...list.querySelectorAll('a')].find(a=>a.dataset.thread===focus)?.focus({preventScroll:true});
      more.hidden=!cursor;
      status.textContent=threads.size?'':owner?'Questions sent through Ada will appear here.':
        'Questions you send through Ada and the replies will appear here.';
    }
    async function loadList(older=false) {
      const seq=++listSeq;
      if (!threads.size) status.textContent='Opening your inbox…';
      more.disabled=true;
      try {
        const data=await api('messages'+(older?'?before='+encodeURIComponent(cursor):''));
        if(seq!==listSeq||!sameAccount(data)) return;
        // Keep pages already loaded and move conversations with new activity to the top.
        if(!older) {
          const previous=[...threads];
          threads.clear();
          for(const row of data.threads) threads.set(row.id,row);
          if (data.next) {
            for(const [id,row] of previous) if(!threads.has(id)) threads.set(id,row);
          }
        } else {
          for(const row of data.threads) threads.set(row.id,row);
        }
        if (older || !cursor || threads.size<=data.threads.length) cursor=data.next;
        total(data.unread);
        drawList();
      } catch(error) {
        if(seq===listSeq && live()) failed(error,status);
      } finally {
        if(seq===listSeq && live()) more.disabled=false;
      }
    }

    const atEnd=()=>log.scrollHeight-log.scrollTop-log.clientHeight<24;
    async function acknowledge() {
      const t=displayed;
      if(!t?.unread || document.hidden || !active(t.id) || !atEnd() || reading===t.lastId) return;
      const box=log.getBoundingClientRect();
      if (!box.height || box.bottom<0 || box.top>=innerHeight) return;
      reading=t.lastId;
      try {
        await api('messages/'+encodeURIComponent(t.id)+'/read','POST',{lastId:t.lastId,expectedUserId:user.id});
        if(!live()) return;
        const row=threads.get(t.id);
        if(displayed?.lastId===t.lastId) displayed.unread=0;
        if(row?.lastId===t.lastId) {
          row.unread=0;
          drawList();
        }
        changed();
      } catch(error) {
        if(active(t.id)) failed(error,notice);
      } finally {
        if(reading===t.lastId) reading=null;
      }
    }

    function composer() {
      const draft=drafts.get(current);
      const sending=!!draft?.sending;
      reply.readOnly=sending;
      find('.mail-length').textContent=reply.value.length+' / 2,000';
      send.disabled=sending || !reply.value.trim() || reply.value.length>2000;
      send.firstChild.nodeValue=sending?'Sending… ':'Send reply ';
    }
    function showThread(data,afterReply) {
      const {thread,messages}=data;
      const opening=!displayed, newMessage=displayed?.lastId!==thread.lastId;
      const scroll=opening || afterReply || atEnd();
      displayed=thread;
      placeholder.hidden=true;
      pane.hidden=false;
      heading.textContent=owner?'@'+thread.username:'Ada';
      find('#mail-privacy').textContent=owner?'Your reply will appear in @'+thread.username+'’s chat with Ada.':
        'You can continue this conversation with Ada here.';
      if (opening) {
        reply.value=drafts.get(current)?.body||'';
        if(!document.hidden) heading.focus({preventScroll:true});
      }
      if(newMessage) {
        log.innerHTML=messages.map(m=>{
          const mine=m.fromOwner===owner;
          const who=mine?'You':owner?'@'+thread.username:'Ada';
          return '<div class="mail-post '+(mine?'mine':'received')+'"><div class="mail-post-meta"><strong>'+
            esc(who)+'</strong>'+time(m.createdAt,stamp)+'</div><p dir="auto">'+esc(m.body)+'</p></div>';
        }).join('');
        if(scroll) log.scrollTop=log.scrollHeight;
      }
      if (!scroll && newMessage) {
        const jump=document.createElement('button');
        jump.type='button';
        jump.className='quiet-link';
        jump.textContent='New message ↓';
        jump.onclick=()=>{ log.scrollTop=log.scrollHeight; log.focus(); notice.replaceChildren(); };
        notice.replaceChildren(jump);
      }
      composer();
      acknowledge();
    }
    async function loadThread(afterReply=false) {
      const id=current, seq=++detailSeq;
      try {
        const data=await api('messages/'+encodeURIComponent(id));
        if(seq!==detailSeq || !active(id) || !sameAccount(data)) return;
        showThread(data,afterReply);
      } catch(error) {
        if (seq!==detailSeq || !active(id)) return;
        if (!displayed) {
          placeholder.hidden=false;
          placeholder.textContent='';
          failed(error,placeholder);
          const retry=document.createElement('button');
          retry.type='button';
          retry.className='quiet-link';
          retry.textContent='Try again';
          retry.onclick=()=>loadThread();
          placeholder.append(' ',retry);
        } else failed(error,notice);
      }
    }
    function refresh() {
      if(!live() || container.hidden) return;
      loadList();
      if(current) loadThread();
    }
    function navigate() {
      const match=route();
      const opening=container.hidden;
      home.hidden=!!match;
      container.hidden=!match;
      link.hidden=!!match;
      current=match?.[1]||'';
      displayed=null;
      ++detailSeq;
      pane.hidden=true;
      log.replaceChildren();
      reply.value='';
      notice.textContent='';
      placeholder.hidden=false;
      placeholder.textContent=current?'Opening conversation…':'Select a conversation to read and reply.';
      container.classList.toggle('has-thread',!!current);
      document.title=match?'Messages · Mathematical Theory Lab [ADA]':title;
      if(!match) return;
      if(!current) find('h1').focus({preventScroll:true});
      if(opening || !threads.size) loadList();
      else drawList();
      if(current) loadThread();
    }
    reply.oninput=()=>{
      const old=drafts.get(current);
      if(reply.value) drafts.set(current,{body:reply.value});
      else drafts.delete(current);
      if(!old?.sending) notice.textContent='';
      composer();
    };
    reply.onkeydown=e=>{
      if((e.metaKey||e.ctrlKey) && e.key==='Enter' && !e.isComposing){
        e.preventDefault();
        if(!send.disabled) form.requestSubmit();
      }
    };
    form.onsubmit=async e=>{
      e.preventDefault();
      const id=current, draft=drafts.get(id);
      if(!id || !draft || send.disabled || draft.sending || !draft.body.trim()) return;
      draft.nonce??=crypto.randomUUID();
      draft.sending=true;
      notice.textContent='';
      composer();
      try {
        await api('messages/'+encodeURIComponent(id),'POST',{
          body:draft.body.trim(),nonce:draft.nonce,expectedUserId:user.id
        });
        if(!live()) return;
        if(drafts.get(id)===draft) drafts.delete(id);
        if(active(id)){
          reply.value='';
          notice.textContent='Reply sent.';
          composer();
          reply.focus({preventScroll:true});
          loadThread(true);
        }
        if(!container.hidden) loadList();
        changed();
      } catch(error) {
        draft.sending=false;
        if(active(id)) {
          composer();
          failed(error,notice);
        }
      }
    };
    find('.mail-refresh').onclick=refresh;
    more.onclick=()=>loadList(true);
    log.onscroll=acknowledge;
    window.addEventListener('scroll',acknowledge,{signal,passive:true});
    window.addEventListener('hashchange',navigate,{signal});
    window.addEventListener('ada:messages',({detail})=>{
      if(!detail || !sameAccount(detail)) return;
      total(detail.unread);
      const key=JSON.stringify([detail.unread,detail.latestId]);
      if(latest!==key && (latest || detail.unread)) refresh();
      latest=key;
    },{signal});
    navigate();
    queueMicrotask(()=>{ if(live()) changed(); });
    return {
      userId:user.id, refresh,
      get open(){ return !container.hidden; },
      get hasDrafts(){ return drafts.size>0; },
      destroy() {
        controller.abort();
        drafts.clear();
        threads.clear();
        container.replaceChildren();
        document.title=title;
      }
    };
  }
  window.ADAInbox={isRoute:()=>!!route(),mount};
})();
