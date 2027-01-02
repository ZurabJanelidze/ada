/* Private workspace and reading pages for author-published editions. */
(() => {
  'use strict';
  const {api, accountForm} = window.ADACloud;
  const draftDate = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const route = id => 'publication.html?id='+encodeURIComponent(id);
  const trail = label => '<div class="crumb"><a href="index.html">Lab</a>'+icon('right',14)+esc(label)+'</div>';
  const openEditor = (query, text) => '<a href="editor/index.html?'+query+'" class="btn dark" target="_blank" rel="noopener">'+text+icon('out',17)+'</a>';
  let inbox;
  function closeInbox() {
    inbox?.destroy();
    inbox=null;
  }
  function unavailable(error) {
    closeInbox();
    content.innerHTML = '<div class="wrap inner">'+trail(page==='workspace'?'Workspace':'Publication')+
      '<h1>'+(error.status===404?'Edition unavailable':error.status>=500?'Lab service unavailable':'Unable to connect')+'</h1>'+
      '<p class="lead">'+esc(error.message)+'</p><div class="workspace-actions"><a class="btn dark" href="index.html">Browse the Lab</a><button class="btn" id="retry">Try again</button></div></div>';
    document.querySelector('#retry').onclick = () => location.reload();
  }
  let workspaceRequest=0;
  function signedOut() {
    ++workspaceRequest;
    closeInbox();
    const messages=window.ADAInbox.isRoute();
    content.innerHTML = '<div class="wrap inner account-grid"><section class="workspace-intro">'+
      '<img src="assets/ada-logic.svg" width="250" height="114" alt="">'+
      (messages ? '<h1>Messages</h1><p class="lead">Sign in to read private questions and replies from your chat with Ada.</p>' :
        '<h1>Your workspace</h1><p class="lead">Write and check your mathematics in the '+wordmark+' editor. Save drafts privately, then publish an edition when it’s ready for others to read and inherit.</p>')+
      '<a class="quiet-link" href="index.html">Browse the Lab '+icon('arrow',17)+'</a></section>'+
      '<div class="cloud-panel" id="sign-in"></div></div>';
    accountForm(document.querySelector('#sign-in'),user=>workspace(user).catch(unavailable));
  }
  async function signOut(event) {
    event.currentTarget.disabled = true;
    try {
      await api('logout','POST',{});
      try {
        for (const key of Object.keys(sessionStorage)) {
          if (key.startsWith('ada-proof-editor-v1-workspace:')) sessionStorage.removeItem(key);
        }
      } catch {}
      try {
        const channel = new BroadcastChannel('ada-library-session');
        channel.postMessage('signed-out');
        channel.close();
      } catch {}
      signedOut();
      window.dispatchEvent(new Event('ada:signed-out'));
    } catch (error) { unavailable(error); }
  }
  function deleteButton(item) {
    return '<button type="button" class="delete-edition" data-publication="'+esc(item.id)+
      '" aria-haspopup="dialog" aria-label="Delete '+esc(item.title+' '+item.version)+'">Delete…</button>';
  }

  // The preview uses the full public history, including superseded editions.
  // The server checks the selection and all dependencies again at deletion.
  async function reviewDeletion(id) {
    const dialog=document.createElement('dialog');
    dialog.id='delete-publication';
    dialog.className='cloud-dialog';
    dialog.setAttribute('aria-labelledby','delete-title');
    dialog.innerHTML='<h2 id="delete-title">Delete publication?</h2>'+
      '<p class="delete-book"></p><fieldset hidden><legend>Which versions?</legend>'+
      '<label><input type="radio" name="scope" value="version" checked><span></span></label>'+
      '<label><input type="radio" name="scope" value="all"><span></span></label></fieldset>'+
      '<div class="delete-preview" role="status">Checking version history and inheritance…</div>'+
      '<p class="delete-error" role="alert"></p>'+
      '<div class="delete-actions"><button class="btn" id="cancel-delete" autofocus>Cancel</button>'+
      '<button class="btn" id="confirm-delete" disabled>Delete version</button></div>';
    const find=s=>dialog.querySelector(s);
    const preview=find('.delete-preview'),error=find('.delete-error'),options=find('fieldset');
    const cancel=find('#cancel-delete'),confirm=find('#confirm-delete');
    cancel.onclick=()=>dialog.close();
    dialog.onclose=()=>dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
    try {
      const {publications}=await api('publications?history=1');
      if(!dialog.open)return;
      const item=publications.find(p=>p.id===id&&!p.builtin);
      if(!item)throw Error('This edition is no longer available. Reload the page to see the current publications.');
      const versions=publications.filter(p=>p.latestId===item.latestId&&!p.builtin)
        .sort((a,b)=>Number(b.version.slice(1))-Number(a.version.slice(1)));
      find('.delete-book').innerHTML=esc(item.title+' '+item.version)+publicationBadgesHTML(item);
      options.hidden=versions.length<2;
      find('[value="version"] + span').textContent='Only '+item.version;
      find('[value="all"] + span').textContent='All versions ('+versions.length+')';
      function review(){
        const scope=find(':checked').value;
        const selected=scope==='all'?versions:[item];
        const ids=selected.map(p=>p.id);
        const surviving=versions.find(p=>!ids.includes(p.id));
        const blockers=[];
        for(const other of publications){
          if(ids.includes(other.id))continue;
          const required=selected.filter(p=>other.ancestors?.includes(p.id)||other.parents?.includes(p.id)||other.extractions?.includes(p.id));
          if(required.length)blockers.push('<li><a href="'+route(other.id)+'" target="_blank" rel="noopener">'+
            esc(other.title+' '+other.version)+icon('out',14)+'</a>'+publicationBadgesHTML(other)+' depends on '+esc(required.map(p=>p.version).join(', '))+'</li>');
        }
        const list=scope==='all'?'<ul class="delete-versions">'+selected.map(p=>
          '<li><b>'+esc(p.version)+'</b> '+esc(p.title)+publicationBadgesHTML(p)+'</li>').join('')+'</ul>':'';
        const change=surviving&&item.id===item.latestId?
          '<p>'+esc(surviving.title+' '+surviving.version)+publicationBadgesHTML(surviving)+' will become the current edition.</p>':'';
        preview.innerHTML=list+(blockers.length?
          '<div class="delete-blocked"><strong>Other publications depend on this selection</strong><ul>'+blockers.join('')+'</ul></div>':
          change+'<p>This permanently removes the selected '+(ids.length===1?'edition':'editions')+
          ' and the associated downloads and proof reports. Your private drafts will stay in your workspace.</p>');
        confirm.disabled=!!blockers.length;
        confirm.textContent=scope==='all'?'Delete all versions':'Delete '+item.version;
        confirm.onclick=async()=>{
          if(confirm.disabled)return;
          confirm.disabled=cancel.disabled=options.disabled=true;
          dialog.oncancel=event=>event.preventDefault();
          confirm.textContent='Deleting…';
          try {
            await api('publications/'+encodeURIComponent(id),'DELETE',{scope,ids});
          } catch(e) {
            cancel.disabled=false;
            cancel.textContent='Close';
            dialog.oncancel=null;
            confirm.hidden=true;
            error.textContent=e.message;
            cancel.focus();
            return;
          }
          dialog.close();
          if(page==='publication'){
            location.replace(surviving?route(surviving.id):'workspace.html#published-editions');
            return;
          }
          try { await workspace(); } catch(e) { unavailable(e);return; }
          const section=document.querySelector('#published-editions');
          if(section){
            const note=document.createElement('p');
            note.className='delete-success';
            note.tabIndex=-1;
            note.textContent=scope==='all'?'Deleted all '+ids.length+' versions of '+versions[0].title+'.':
              'Deleted '+item.title+' '+item.version+'.';
            section.querySelector('h2').after(note);
            note.focus();
          }
        };
      }
      options.onchange=review;
      review();
    }catch(e){
      preview.textContent='';
      error.textContent=e.message;
      confirm.hidden=true;
      cancel.textContent='Close';
    }
  }

  function rows(records, published) {
    if (!records.length) return '<p class="empty-list">'+(published?'Choose <b>Review publication</b> in the editor to publish an edition under your username.':'Choose <b>New theory</b> to start writing. To open an existing .ada file, use <b>File → Open file…</b> in the editor. Choose <b>Save to workspace</b> to keep a private draft here.')+'</p>';
    return '<ul class="document-list">'+records.map(item=>{
      const href = published ? route(item.id) : 'editor/index.html?draft='+encodeURIComponent(item.id);
      const version = published ? item.version : 'Revision '+item.revision;
      const time = item.publishedAt || item.updatedAt;
      const edit = published ? '<a class="edit-cover-link" href="'+href+'&amp;editCover=1" aria-label="Edit cover for '+
        esc(item.title+' '+version)+'">Edit cover</a>'+
        (item.id===item.latestId?'<a class="split-link" href="'+href+'&amp;split=1" aria-label="Split '+esc(item.title)+'">Split theory</a>':'')+
        deleteButton(item) : '';
      const link = '<a class="doc-link" href="'+href+'" '+(published?'':'target="_blank" rel="noopener"')+'>'+
        icon(published?'book':'file',21)+'<span class="doc-title">'+brandedText(item.title)+'</span>'+
        '<span class="doc-version">'+esc(version)+'</span><time datetime="'+esc(time)+'">'+(published?editionDate:draftDate).format(new Date(time))+'</time>'+
        icon(published?'arrow':'out',17)+'</a>';
      return published ? '<li class="published-row"><div class="published-document">'+link+publicationBadgesHTML(item)+'</div>'+edit+'</li>' :
        '<li class="draft-document">'+link+structureBadgeHTML(item,'Draft')+'</li>';
    }).join('')+'</ul>';
  }
  function dashboard(user,own,published) {
    const myBooks = published?.publications.filter(item=>!item.builtin && item.author===user.username);
    // Reloads of the shelf must preserve this account's in-progress replies.
    if (!inbox || inbox.userId!==user.id) {
      closeInbox();
      content.innerHTML = '<div class="wrap inner desktop-shelf"><div class="account-top">'+
        '<span>'+icon('person',17)+' @'+esc(user.username)+'</span>'+
        '<a class="quiet-link" href="libraries.html?mine=1">'+icon('libraries',17)+'My libraries</a>'+
        '<a class="quiet-link" id="workspace-messages" href="#messages">Messages <span class="mail-count" hidden></span></a>'+
        '<button type="button" id="logout">Sign out</button></div>'+
        '<div id="workspace-shelf"></div><div id="message-board" hidden></div></div>';
      document.querySelector('#logout').onclick = signOut;
      inbox=window.ADAInbox.mount(user,api,signedOut);
    }
    document.getElementById('workspace-shelf').innerHTML=
      '<div class="shelf-title"><h1>Your workspace</h1>'+openEditor('new=1','New theory')+'</div>'+
      '<section><h2>Private drafts</h2>'+
      (own.drafts.length>1?'<p class="cloud-help">Most recently saved first. Each draft has its own revision numbers.</p>':'')+
      rows(own.drafts,false)+'</section>'+
      '<section id="published-editions"><h2>Published editions</h2>'+(myBooks?rows(myBooks,true):'<p class="empty-list">Unable to load your public editions. <a href="workspace.html">Try again</a></p>')+'</section>'+
      '<p class="cloud-help">Use <b>Edit cover</b> for the front matter. Reopen the private draft and choose <b>Update</b> for proofs, comments, display changes or additions that preserve existing statements and numbers. If an existing statement or number changes, the editor offers <b>Publish</b> for a new version.</p>'+
      '<p class="cloud-help">On a shared device, close your editor tabs when you sign out. Files saved locally stay on this device.</p>';
    for(const button of document.querySelectorAll('.delete-edition')){
      button.onclick=()=>reviewDeletion(button.dataset.publication);
    }
  }
  async function workspace(user) {
    if (location.protocol==='file:') return signedOut();
    const request=++workspaceRequest;
    try {
      user??=(await api('session')).user;
      if (request!==workspaceRequest) return;
      if (!user) return signedOut();
      if (inbox?.userId===user.id && inbox.open) inbox.refresh();
      if (inbox && inbox.userId!==user.id) {
        closeInbox();
        content.replaceChildren();
      }
      const [own, published] = await Promise.all([api('drafts'),api('publications?history=1').catch(()=>null)]);
      if (request===workspaceRequest) dashboard(user,own,published);
    } catch (error) {
      if (request===workspaceRequest) throw error;
    }
  }
  function parentLink(id, records) {
    const book = THEORIES.find(t=>t.slug===id);
    const record = records.find(p=>p.id===id);
    const title = book ? book.title+' '+book.v : record ? record.title+' '+record.version :
      'Referenced edition';
    return '<div class="inherited-edition"><a class="quiet-link" href="'+(book?url(book):route(id))+'">'+
      esc(title)+icon('arrow',15)+'</a>'+publicationBadgesHTML(record||book)+'</div>';
  }
  function editionHistory(item) {
    if (!Array.isArray(item.editions) || item.editions.length < 2) return '';
    // Follow the publication family from the server, including renamed editions.
    const versions = item.editions.map((edition,index)=>{
      const current = edition.id===item.id;
      const title = edition.title!==item.title ? '<small>'+esc(edition.title)+'</small>' : '';
      const caption = '<strong>'+esc(edition.version)+(index===0?' · Latest':'')+'</strong>'+
        '<time datetime="'+esc(edition.publishedAt)+'">'+editionDate.format(new Date(edition.publishedAt))+'</time>'+title;
      return '<li>'+(current ? '<span aria-current="page">'+caption+'</span>' :
        '<a href="'+route(edition.id)+'">'+caption+'</a>')+publicationBadgesHTML(current?item:edition)+'</li>';
    }).join('');
    return '<div role="navigation" class="edition-history" aria-labelledby="edition-history-title">'+
      '<h3 id="edition-history-title">Version history</h3><ol>'+versions+'</ol></div>';
  }
  let publicationRenderer;
  function loadRenderer() {
    if (!publicationRenderer) publicationRenderer = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src = 'assets/publication-export.js?v=59';
      script.onload = () => typeof window.adaExportEdition==='function' ? resolve(window.adaExportEdition) : reject();
      script.onerror = () => reject();
      document.head.append(script);
    }).catch(() => {
      publicationRenderer = null;
      throw Error('The export tools could not load.');
    });
    return publicationRenderer;
  }
  function sourceDownload(raw) {
    const link=document.querySelector('#download-source');
    if (link.href) URL.revokeObjectURL(link.href);
    link.href=URL.createObjectURL(new Blob([raw],{type:'application/octet-stream'}));
  }
  function editionDownloads(item,onIdle) {
    const menu = document.querySelector('#edition-downloads');
    const status = document.querySelector('#export-status');
    const download = document.querySelector('#download-source');
    const title = item.title.replace(/[^\p{Letter}\p{Number}_.-]+/gu,'_')||'Theory';
    const base = title+'_'+item.version;
    download.download = base+'.ada';
    sourceDownload(item.raw);
    const python = menu.querySelector('#download-python');
    if (python) {
      // Keep the frozen edition ID even when its cover or latest version changes.
      python.href = '/api/publications/'+encodeURIComponent(item.id)+'/python.zip';
      const stem = title.replace(/^[._-]+|[._-]+$/g,'')||'Theory';
      const {read} = new TextEncoder().encodeInto(stem,new Uint8Array(210));
      python.download = stem.slice(0,read)+'_'+item.version+'_Python.zip';
    }
    const buttons = menu.querySelectorAll('button[data-format]');
    let fileUrl;
    document.addEventListener('click', event => {
      if (!menu.contains(event.target)||event.target.closest('.getMenu a')) menu.open=false;
    });
    document.addEventListener('keydown', event => {
      if (menu.open && event.key==='Escape') {
        menu.open=false;
        menu.querySelector('summary').focus();
      }
    });
    for (const button of buttons) button.onclick = async () => {
      const format = button.dataset.format;
      const label = format==='pdf'?'PDF':'LaTeX';
      menu.open=false;
      menu.querySelector('summary').focus({preventScroll:true});
      buttons.forEach(b=>b.disabled=true);
      status.hidden=false;
      status.textContent='Preparing '+label+'…';
      try {
        // The server combines the current cover with the edition's frozen source.
        const render=await loadRenderer();
        const file=await render(item.raw,format,item);
        const filename=base+'.'+format;
        if (fileUrl) URL.revokeObjectURL(fileUrl);
        fileUrl=URL.createObjectURL(file);
        const link = document.createElement('a');
        link.download=filename;
        link.href=fileUrl;
        link.textContent=link.download;
        // Leave a direct save link for browsers that require another gesture.
        status.replaceChildren(label+' ready. ',link);
        if (format==='tex') {
          const logo = document.createElement('a');
          logo.href='assets/ada-logo.png';
          logo.download='ada-logo.png';
          logo.textContent=logo.download;
          status.append(' · For the cover portrait, save ',logo,' beside the .tex file.');
        }
        link.click();
      } catch (error) {
        console.warn('Edition export failed.',error);
        status.textContent='Could not prepare the '+label+' file. Try again or download the .ada source.';
      } finally {
        buttons.forEach(b=>b.disabled=false);
        onIdle();
      }
    };
  }
  // The public username identifies the account. The author and address are
  // independent bibliographic fields that can change without transferring ownership.
  const coverFields = [
    ['title','Title',140],
    ['author','Author',500,2],
    ['address','Author address',2000,2],
    ['abstract','Abstract',12000,4],
    ['msc','Mathematics Subject Classification (MSC)',1000,1],
    ['acknowledgements','Acknowledgements',12000,4]
  ];
  function credits(text) {
    // Only turn visible https addresses into links. Treat all other text,
    // including markup and citation labels written by authors, as plain text.
    return text.split(/(\bhttps:\/\/[^\s<>"']*[^\s<>"'.,;:!?])/gi).map((part,i)=>{
      if(i%2) {
        try {
          const url = new URL(part);
          if(url.protocol==='https:' && !url.username && !url.password)
            return '<a href="'+esc(url.href)+'" target="_blank" rel="noopener noreferrer">'+esc(part)+'</a>';
        } catch {}
      }
      return brandedText(part);
    }).join('');
  }
  function editCover(item) {
    const path='publications/'+encodeURIComponent(item.id);
    const dialog=document.createElement('dialog');
    dialog.className='cloud-dialog';
    dialog.id='publication-cover';
    dialog.setAttribute('aria-labelledby','cover-heading');
    dialog.setAttribute('aria-describedby','cover-note');
    dialog.innerHTML='<form class="cloud-form">'+
      '<div class="cover-header"><h2 id="cover-heading">Edit cover <span>'+esc(item.version)+'</span>'+publicationBadgesHTML(item)+'</h2>'+
      '<p id="cover-note">Saving updates this public edition immediately. Its version, publication date and proof results stay the same. Your private draft stays separate.</p></div>'+
      '<div class="cover-fields"></div>'+
      '<div class="cover-footer"><p class="cloud-error" role="alert"></p>'+
      '<div class="cover-buttons"><button id="cancel-cover" class="cloud-text" type="button">Cancel</button>'+
      '<button id="save-cover" class="cloud-submit" type="submit">Save cover</button></div>'+
      '<div class="cover-discard" hidden><span>Discard unsaved changes?</span>'+
      '<button type="button" class="cloud-text">Keep editing</button><button type="button" class="cloud-submit">Discard</button></div>'+
      '</div></form>';
    const form=dialog.querySelector('form'), fields=form.querySelector('.cover-fields');
    const buttons=form.querySelector('.cover-buttons'), discard=form.querySelector('.cover-discard');
    const submit=form.querySelector('#save-cover'), cancel=form.querySelector('#cancel-cover');
    const error=form.querySelector('.cloud-error'), controls={};
    let saving=false, current=item;
    for(const [key,label,limit,rows] of coverFields) {
      const box=document.createElement('label'), input=document.createElement(rows?'textarea':'input');
      box.className='cover-'+key;
      if(rows) input.rows=rows;
      if(key==='title') input.required=true;
      if(key==='acknowledgements') input.placeholder='Credit relevant literature, contributors and any AI assistance.';
      input.name=key;
      input.maxLength=limit;
      input.value=current.cover[key]||'';
      box.append(label,input);
      fields.append(box);
      controls[key]=input;
    }
    const changed=()=>Object.entries(controls).some(([key,n])=>n.value.trim()!==(current.cover[key]||'').trim());
    const guard=event=>{
      if(changed()){event.preventDefault();event.returnValue=true}
    };
    const confirmDiscard=ask=>{
      discard.hidden=!ask;
      buttons.hidden=ask;
      fields.inert=ask;
      (ask?discard.querySelector('button'):cancel).focus();
    };
    const stop=()=>{
      if(saving)return;
      if(!changed())dialog.close();
      else confirmDiscard(discard.hidden);
    };
    cancel.onclick=stop;
    dialog.oncancel=event=>{event.preventDefault();stop()};
    discard.querySelector('.cloud-text').onclick=()=>confirmDiscard(false);
    discard.querySelector('.cloud-submit').onclick=()=>dialog.close();
    dialog.onclose=()=>{
      window.removeEventListener('beforeunload',guard);
      dialog.remove();
      // If we resolved a conflict by accepting the published text or discarding
      // this edit, refresh the reader and downloads with that newer cover too.
      if(current!==item){location.reload();return}
      document.querySelector('#edit-cover')?.focus({preventScroll:true});
    };
    // Merge unrelated edits after a stale revision. Never silently replace
    // another tab's edits to the same field, nor discard this form's values.
    async function compareLatest() {
      const {publication:latest}=await api(path);
      for(const [key,input] of Object.entries(controls)) {
        const old=current.cover[key]||'', fresh=latest.cover[key]||'';
        if(input.value.trim()===old.trim())input.value=fresh;
        else if(fresh!==old && input.value.trim()!==fresh.trim()) {
          const review=document.createElement('div');
          review.className='cover-conflict';
          review.setAttribute('role','group');
          review.setAttribute('aria-label','Resolve changes to '+input.parentElement.textContent);
          review.innerHTML='<strong>Now published</strong><p></p><button type="button">Use published text</button>'+
            '<button type="button">Keep my edit</button>';
          review.querySelector('p').textContent=fresh||'(empty)';
          const [usePublished,keepEdit]=review.querySelectorAll('button');
          usePublished.onclick=keepEdit.onclick=event=>{
            if(event.currentTarget===usePublished)input.value=fresh;
            review.remove();
            submit.disabled=!!fields.querySelector('.cover-conflict');
            if(!submit.disabled)error.textContent='Review the merged cover before saving.';
            input.focus();
          };
          input.parentElement.after(review);
        }
      }
      current=latest;
      const conflict=fields.querySelector('.cover-conflict');
      error.textContent=conflict?'This cover changed elsewhere. Choose which text to keep for each highlighted field.':
        'This cover changed elsewhere. Your edits are still here. Review the merged cover before saving.';
      conflict?.scrollIntoView({block:'center'});
    }
    form.onsubmit=async event=>{
      event.preventDefault();
      if(saving||submit.disabled||!discard.hidden)return;
      if(!controls.title.value.trim()){
        error.textContent='Enter a title.';
        controls.title.focus();
        return;
      }
      if(!changed()){dialog.close();return}
      const cover=Object.fromEntries(Object.entries(controls).map(([key,n])=>[key,n.value.trim()]));
      saving=submit.disabled=cancel.disabled=fields.inert=true;
      submit.textContent='Saving…';
      error.textContent='';
      try {
        await api(path+'/cover','PUT',{coverRevision:current.coverRevision,cover});
        window.removeEventListener('beforeunload',guard);
        location.reload();
      } catch (err) {
        if(err.status===409) {
          try { await compareLatest(); }
          catch { error.textContent='This cover changed elsewhere. Keep your edits here and retry when you are connected.'; }
        } else error.textContent=err.message;
        saving=cancel.disabled=fields.inert=false;
        submit.disabled=!!fields.querySelector('.cover-conflict');
        submit.textContent='Save cover';
      }
    };
    window.addEventListener('beforeunload',guard);
    document.body.append(dialog);
    dialog.showModal();
  }
  // The publication is already in this tab. Build the preview away from
  // the UI thread, and release all its scopes when the dialog closes.
  async function splitPreview(item,path,signal){
    const info=await api(path+'?graph=local','GET',null,signal);
    if(info.nodes)return info; // A server from before local previews.
    if((info.sourceHash??null)!==(item.proofStats?.sourceHash??null)||
       JSON.stringify(info.ancestors)!==JSON.stringify(item.ancestors))
      throw Error('This publication changed. Reload the current edition to split it.');
    signal.throwIfAborted();
    let worker;
    try{
      worker=new Worker('assets/split-graph-worker.js?v=3');
      const graph=await new Promise((resolve,reject)=>{
        const abort=()=>reject(signal.reason);
        signal.addEventListener('abort',abort,{once:true});
        const finish=()=>signal.removeEventListener('abort',abort);
        worker.onmessage=({data})=>{
          finish();
          if(data.error)reject(Error(data.error));
          else resolve(data.graph);
        };
        worker.onerror=()=>{finish();resolve(null)};
        worker.postMessage({raw:item.raw,ancestors:info.ancestors});
      });
      if(graph)return {...info,...graph};
    }catch(error){
      if(worker||signal.aborted)throw error;
    }finally{worker?.terminate()}
    // Older browsers and restricted file previews can lack Web Workers.
    return api(path,'GET',null,signal);
  }
  // Keep the graph local until review. The server supplies each exact
  // manuscript to check and stores the completed checks so they can resume.
  function splitTheory(item) {
    const path='publications/'+encodeURIComponent(item.id)+'/split';
    let fingerprint,checked;
    window.openTheorySplitter({
      item,
      async load(signal){
        const graph=await splitPreview(item,path,signal);
        fingerprint=graph.fingerprint;
        return graph;
      },
      async preview(plan,progress,signal){
        checked=null;
        progress('Preparing the inheritance tree and renumbering citations…');
        const review=await api(path,'POST',{plan,fingerprint},signal);
        const base=path+'/'+review.job;
        for(;;){
          signal.throwIfAborted();
          const {edition,position,ready}=await api(base+'/next','POST',{},signal);
          if(ready)break;
          const label=(position+1)+' of '+review.total+' · '+edition.title+' '+edition.version+' · ';
          const report=await window.checkSplitEdition(edition,message=>progress(label+message),
            {signal,produceContext:position+1<review.total});
          signal.throwIfAborted();
          progress(label+'Saving the checked proof record…');
          await api(base+'/check','POST',{id:edition.id,...report},signal);
        }
        checked={base,plan:JSON.stringify(plan)};
        return review;
      },
      async commit(plan,progress){
        if(checked?.plan!==JSON.stringify(plan))throw Error('Review your current partition first.');
        progress('Publishing all checked editions together…');
        const {base}=checked;
        let result;
        try{({result}=await api(base+'/commit','POST',{}))}
        catch(e){
          if(e.status&&e.status<500)throw e;
          progress('Confirming whether the editions were published…');
          try{({result}=await api(base+'/receipt'))}catch{}
          if(!result)throw Error('Publication was not confirmed. Check the catalogue or resume this review before trying again.');
        }
        try{
          const channel=new BroadcastChannel('ada-library-publications');
          channel.postMessage('published');
          channel.close();
        }catch{}
        document.getElementById('split-theory')?.remove();
        return result;
      }
    });
  }
  async function offerEditionActions(item) {
    const url=new URL(location.href), requested=url.searchParams.get('editCover')==='1';
    const splitRequested=url.searchParams.get('split')==='1';
    if(requested||splitRequested){
      url.searchParams.delete('editCover');
      url.searchParams.delete('split');
      history.replaceState(history.state,'',url.href);
    }
    const session=await api('session').catch(()=>null);
    if(!item.cover||item.builtin||!session?.user||session.user.username!==item.author){
      if(requested||splitRequested){
        const message=document.createElement('p');
        message.className='cloud-help';
        message.textContent=splitRequested?'Only the publication author can split a theory.':'Sign in as the publisher to edit this cover.';
        document.querySelector('.byline').after(message);
      }
      return;
    }
    const edit=document.createElement('button');
    edit.id='edit-cover';
    edit.type='button';
    edit.textContent='Edit cover';
    edit.setAttribute('aria-haspopup','dialog');
    edit.onclick=()=>editCover(item);
    document.querySelector('.byline').append(edit);
    edit.insertAdjacentHTML('afterend',deleteButton(item));
    edit.nextElementSibling.onclick=()=>reviewDeletion(item.id);
    if(item.id===item.latestId){
      const split=document.createElement('button');
      split.type='button';split.id='split-theory';split.textContent='Split theory';
      split.setAttribute('aria-haspopup','dialog');
      split.onclick=()=>splitTheory(item);
      edit.after(split);
      if(splitRequested)split.click();
    }else if(splitRequested){
      const latest=document.createElement('a');
      latest.href=route(item.latestId)+'&split=1';
      latest.textContent='Split the current edition';
      edit.after(latest);
    }
    if(requested&&!splitRequested)edit.click();
  }
  // Update keeps the public URL and date. A notification is only a hint.
  // Read this edition again and ignore activity in unrelated theories.
  function watchEdition(path) {
    let item,refreshCredits,pending=false,loading=false;
    const busy=()=>document.querySelector('dialog[open],#edition-downloads button:disabled');
    const text=raw=>raw.replace(/^\/\/ @proofs v1 [^\r\n]*\r?\n/m,'');
    async function resume() {
      if (!item || !pending || loading || busy()) return;
      loading=true;
      pending=false;
      try {
        const {publication:next}=await api(path);
        if (pending || busy()) { pending=true; return; }
        if (next.id!==item.id || typeof next.raw!=='string') return;
        if (next.raw!==item.raw) {
          // Only a different public text needs a fresh reading model.
          if (text(next.raw)!==text(item.raw)) return location.reload();
          sourceDownload(next.raw);
          item.raw=next.raw;
        }
        // A scan can arrive independently of a text or proof-credit edit.
        // Reload line-level results together so expanded proofs cannot go stale.
        if(next.saturationVersion!==item.saturationVersion||
           JSON.stringify(next.structureLines)!==JSON.stringify(item.structureLines))return location.reload();
        const changed=next.adaGenerated!==item.adaGenerated||next.saturationBadge!==item.saturationBadge||
          next.structure!==item.structure;
        item.structure=next.structure;
        item.saturationBadge=next.saturationBadge;
        item.adaGenerated=next.adaGenerated;
        item.adaProofs=next.adaProofs;
        item.adaStrategies=next.adaStrategies;
        item.recoverProofOrigins=next.recoverProofOrigins;
        item.previousLog=next.previousLog;
        item.kernel=next.kernel;
        item.proofStats=next.proofStats;
        if (changed) {
          for (const node of document.querySelectorAll('.articleHeader .overline,.edition-history [aria-current="page"]')) {
            const container=node.closest('li')||node;
            for(const badge of container.querySelectorAll('.structureBadge'))badge.remove();
            container.insertAdjacentHTML('beforeend',publicationBadgesHTML(item));
          }
        }
        refreshCredits?.();
      } catch { /* Keep the readable copy on a temporary connection failure. */ }
      finally {
        loading=false;
        if (pending) resume();
      }
    }
    const request=()=>{pending=true;resume()};
    watchPublications(request);
    window.addEventListener('pageshow',e=>{if(e.persisted)request()});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)request()});
    document.addEventListener('close',resume,true);
    return {resume,ready(current,refresh){item=current;refreshCredits=refresh;resume()}};
  }
  async function publication() {
    const id = new URLSearchParams(location.search).get('id')||'';
    if (!/^[a-z0-9-]{1,64}$/i.test(id)) throw Object.assign(Error('Choose a published edition in the Lab.'),{status:404});
    const book = THEORIES.find(t=>t.slug===id);
    if (book) return location.replace(url(book));
    const path='publications/'+encodeURIComponent(id),watch=watchEdition(path);
    const [{publication:item},list] = await Promise.all([
      api(path),api('publications?history=1').catch(()=>({publications:[]}))
    ]);
    const sources = (label,ids) => ids?.length ?
      '<div class="sideTitle">'+label+'</div><div class="parent-links">'+
      ids.map(i=>parentLink(i,list.publications)).join('')+'</div>' : '';
    const source = item.raw.replace(/^\/\/\s*@(imports|displays|layout|cover|proofs|folds|graph|settings)\b[^\n]*\r?\n/gm,'').trim();
    const author = item.builtin ? item.author : '@'+item.author;
    const {address,msc,acknowledgements} = item.cover||{};
    document.title = item.title+' · Mathematical Theory Lab [ADA]';
    content.innerHTML = '<div class="wrap reading published-work">'+trail(item.title)+
      '<div class="articleGrid"><aside class="side">'+
      '<button id="toggleOutline" aria-controls="outline" type="button" aria-expanded="false">'+icon('list',18)+' Contents and editions '+icon('down',15)+'</button>'+
      '<div id="outline"><a class="sideIntro" href="#overview">'+icon('book',18)+' Overview</a>'+
      '<div id="theory-contents" role="navigation" aria-label="Contents"></div>'+editionHistory(item)+
      '<div class="sideLinks">'+sources('Inherits',item.parents)+sources('Extracts from',item.extractions)+
      '<a href="arguments.html?id='+encodeURIComponent(id)+'">'+icon('arguments',17)+'Argument mapper</a>'+
      '<a href="map.html?focus='+encodeURIComponent(id)+'">'+icon('map',17)+'Theory map</a>'+
      '<a href="index.html">'+icon('back',17)+'Back to the Lab</a></div></div></aside>'+
      '<div class="column" id="overview"><div class="articleHeader">'+
      '<div class="overline"><span id="chapter-label">Theory</span> <span>·</span> '+esc(item.version)+publicationBadgesHTML(item)+'</div>'+
      '<div class="titleLine"><h1>'+brandedText(item.title)+'</h1>'+
      '<div class="articleActions"><details class="get" id="edition-downloads"><summary class="btn">'+
      icon('download',16)+'Download'+icon('down',15)+'</summary><div class="getMenu">'+
      '<button type="button" data-format="pdf">'+icon('file',17)+'Typeset PDF<small>.pdf</small></button>'+
      '<button type="button" data-format="tex">'+icon('code',17)+'LaTeX source<small>.tex</small></button>'+
      (item.pythonReady ?
        '<a id="download-python" data-format="python">'+icon('code',17)+'Python sources<small>.zip</small></a>' :
        '<span class="zip-unavailable">'+icon('code',17)+'Python ZIP unavailable for this edition</span>')+
      '<a id="download-source">'+icon('code',17)+brandedText('[ADA] source')+'<small>.ada</small></a></div></details>'+
      openEditor('publication='+encodeURIComponent(id),'Open in editor')+'</div></div>'+
      '<div id="export-status" role="status" hidden></div>'+
      '<div class="byline author"><span id="cover-author" hidden></span>'+esc(author)+(item.publishedAt?' <i></i> '+editionDate.format(new Date(item.publishedAt)):'')+
      '<button class="square" id="copy-link" title="Copy link" aria-label="Copy link">'+icon('link',16)+'</button>'+
      '<button type="button" id="addToLibrary" aria-haspopup="dialog">'+icon('libraries',16)+'Add to library</button></div>'+
      (item.split?'<p class="split-credit">'+(item.split.part?'Split from ':
        'Inheritance and citations revised from <a href="'+route(item.split.previous)+'">the previous edition</a> after the split of ')+
        '<a href="'+route(item.split.source)+'">the original theory</a> by @'+esc(item.split.by)+'.</p>':'')+
      (address?'<div id="cover-address">'+esc(address)+'</div>':'')+
      '<p class="lead abstract"'+(item.summary?'':' hidden')+'>'+brandedText(item.summary||'')+'</p>'+
      (msc?'<p id="cover-msc"><strong>Mathematics Subject Classification.</strong> '+esc(msc)+'</p>':'')+
      (acknowledgements?'<section id="cover-acknowledgements"><h2>Acknowledgements</h2><p>'+credits(acknowledgements)+'</p></section>':'')+
      '<div class="readerStats" id="reading-status" role="status">Preparing the theory…</div></div>'+
      '<div id="reading-tools"></div><section id="article" aria-label="Theory text"></section>'+
      '<details id="original-file"><summary>View full source</summary><div class="pub-source" tabindex="0"></div></details>'+
      '</div></div></div>';
    // The untrusted source is only text. The file download retains its full metadata.
    document.querySelector('.pub-source').textContent = source;
    document.querySelector('#addToLibrary').onclick=()=>window.ADALibraries.add(item.id);
    editionDownloads(item,watch.resume);
    const actions=offerEditionActions(item);
    const outline = document.querySelector('#outline'), toggle=document.querySelector('#toggleOutline');
    toggle.onclick = () => toggle.setAttribute('aria-expanded',String(outline.classList.toggle('open')));
    outline.onclick = event => {
      if (event.target.closest('a')) { outline.classList.remove('open'); toggle.setAttribute('aria-expanded','false'); }
    };
    const copy = document.querySelector('#copy-link');
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(location.href); copy.textContent = 'Link copied'; }
      catch { window.prompt('Copy this link',location.href); }
    };
    let refreshCredits;
    try {
      const model = await window.adaPublicationView(item.raw,item.ancestors);
      refreshCredits=window.showPublication(item,model);
    } catch (error) {
      console.warn('The reader could not format this edition.', error);
      document.querySelector('#reading-status').textContent='The formatted view is unavailable. You can read the source below or open the edition in the editor.';
      document.querySelector('#original-file').open=true;
    }
    await actions;
    watch.ready(item,refreshCredits);
  }
  function refresh(){
    (page==='workspace'?workspace():publication()).catch(unavailable);
  }
  if (page==='workspace') {
    watchPublications(()=>{if (!document.querySelector('#sign-in')) refresh()});
    window.addEventListener('pageshow', e => {if (e.persisted) refresh();});
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && document.querySelector('.desktop-shelf')) refresh();
    });
    try {
      const channel = new BroadcastChannel('ada-library-session');
      channel.onmessage = refresh;
    } catch {}
  }
  refresh();
})();
