// A library selects published theories. Only the publication service decides
// which editions are current. Imports and proof references retain their own IDs.
(() => {
  'use strict';
  const {api,accountForm}=window.ADACloud;
  const link=id=>'libraries.html?id='+encodeURIComponent(id);
  const mapLink=id=>link(id)+'&amp;view=map';
  const mine='libraries.html?mine=1';
  const count=n=>n+(n===1?' theory':' theories');
  const visibility=library=>library.isPublic?'Public':icon('lock',14)+' Private';
  const matches=(text,query)=>norm(query).split(' ').every(word=>text.includes(word));
  const bookText=t=>norm([t.title,'@'+t.author,t.v,t.desc].join(' '));

  async function snapshot(){
    const [{user,libraries},{publications,aliases}]=await Promise.all([api('libraries'),api('publications?map=1')]);
    const books=catalogue(publications).sort((a,b)=>a.title.localeCompare(b.title));
    const byId=new Map(books.map(t=>[t.slug,t]));
    const latest=id=>Object.hasOwn(aliases,id)?aliases[id]:id;
    // An edition can change between the two reads. Never drop an unresolved
    // member just because a checkbox could not be rendered for it.
    for(const library of libraries)library.publicationIds=library.publicationIds.map(latest);
    return {user,libraries,books,byId,latest,aliases:new Map(Object.entries(aliases))};
  }

  function modal(title,html,wide=false){
    const dialog=document.createElement('dialog');
    dialog.className='cloud-dialog libraryDialog'+(wide?' libraryWide':'');
    dialog.setAttribute('aria-label',title);
    dialog.innerHTML=html;
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    for(const button of dialog.querySelectorAll('[data-dismiss]'))button.onclick=()=>dialog.close();
    document.body.append(dialog);
    dialog.showModal();
    return dialog;
  }
  function signIn(then){
    const dialog=modal('Sign in','<button class="cloud-close" aria-label="Close" data-dismiss>×</button><div></div>');
    accountForm(dialog.querySelector('div'),()=>{
      dialog.close();
      then();
    });
    dialog.querySelector('input').focus();
  }

  function announce(){
    try{
      const channel=new BroadcastChannel('ada-libraries');
      channel.postMessage('changed');
      channel.close();
    }catch{}
  }

  // A rejected or out-of-date save leaves the user's choices in the dialog.
  async function write(dialog,state,library,fields,onSuccess){
    if(dialog.inert)return;
    const error=dialog.querySelector('[role=alert]');
    error.textContent='';
    dialog.inert=true;
    dialog.setAttribute('aria-busy','true');
    dialog.oncancel=e=>e.preventDefault();
    try{
      const path=library?'libraries/'+encodeURIComponent(library.id):'libraries';
      const {id}=await api(path,!fields?'DELETE':library?'PUT':'POST',{
        expectedUserId:state.user.id,revision:library?.revision,...fields
      });
      announce();
      if(!dialog.open)return;
      dialog.close();
      onSuccess(id);
    }catch(e){
      dialog.inert=false;
      dialog.removeAttribute('aria-busy');
      dialog.oncancel=null;
      error.textContent=e.message;
      if([401,404,409,422].includes(e.status)){
        const retry=document.createElement('button');
        retry.type='button';
        retry.textContent='Reload';
        retry.onclick=()=>location.reload();
        error.append(' ',retry);
      }
    }
  }

  function edit(state,library=null,preselect=null){
    const selected=new Set(library?.publicationIds||[]);
    if(preselect)selected.add(preselect);
    const title=library?'Edit library':'New library';
    const dialog=modal(title,`
      <form id="libraryForm">
        <h2>${title}</h2>
        <div class="libraryFields">
          <div class="libraryDetails">
            <label>Library name<input id="libraryName" required autofocus maxlength="120" placeholder="e.g. Foundations of analysis"></label>
            <label>Description <small>Optional</small><textarea id="libraryDescription" rows="3" maxlength="1000" placeholder="What connects these theories?"></textarea></label>
            <label class="libraryCheck"><input id="libraryPublic" type="checkbox">
              <span>Make this library public<small>Anyone can see the library and your username. Leave unchecked to keep it private.</small></span>
            </label>
          </div>
          <div class="librarySelection">
            <div class="librarySelectionTitle"><label for="libraryFilter">Published theories</label><span id="selectedCount" role="status"></span></div>
            <input id="libraryFilter" type="search" placeholder="Search by title or author" autocomplete="off">
            <div id="libraryChoices" role="group" aria-label="Published theories"></div>
            <p class="libraryNote">Each theory follows its latest edition. You can include work by any author.</p>
          </div>
        </div>
        <div class="libraryFooter"><p role="alert"></p>
          <button type="button" class="libraryText" data-dismiss>Cancel</button>
          <button class="btn dark" id="saveLibrary">${library?'Save changes':'Create library'}</button>
        </div>
      </form>`,true);
    const find=s=>dialog.querySelector(s);
    find('#libraryName').value=library?.name||'';
    find('#libraryDescription').value=library?.description||'';
    find('#libraryPublic').checked=!!library?.isPublic;
    const filter=find('#libraryFilter'), choices=find('#libraryChoices');
    const records=state.books.map(t=>({t,text:bookText(t)}));
    records.sort((a,b)=>Number(selected.has(b.t.slug))-Number(selected.has(a.t.slug)));
    choices.innerHTML=records.map(({t})=>`
      <label class="libraryCheck"><input type="checkbox" value="${esc(t.slug)}" ${selected.has(t.slug)?'checked':''}>
      <span>${brandedText(t.title)}<small>${t.author?'@'+esc(t.author)+' · ':''}${esc(t.v)}</small></span></label>`).join('')+
      '<p class="libraryNote" hidden></p>';
    const labels=choices.querySelectorAll('label');
    filter.oninput=()=>{
      let visible=0;
      records.forEach(({text},i)=>{
        labels[i].hidden=!matches(text,filter.value);
        if(!labels[i].hidden)visible++;
      });
      const empty=choices.querySelector('p');
      empty.hidden=!!visible;
      empty.textContent=records.length?'No matching theories.':'No theories have been published yet.';
      choices.scrollTop=0;
    };
    filter.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
    filter.oninput();
    function updateCount(){find('#selectedCount').textContent=selected.size+' selected'}
    choices.onchange=({target})=>{
      if(target.checked)selected.add(target.value);
      else selected.delete(target.value);
      updateCount();
    };
    updateCount();
    if([...selected].some(id=>!state.byId.has(id))){
      find('[role=alert]').textContent='The catalogue changed. Reload before editing this library.';
      find('#saveLibrary').disabled=true;
    }
    find('form').onsubmit=e=>{
      e.preventDefault();
      const name=find('#libraryName').value.trim();
      if(!name){
        find('[role=alert]').textContent='Enter a library name.';
        find('#libraryName').focus();
        return;
      }
      const fields={name,description:find('#libraryDescription').value.trim(),
        isPublic:find('#libraryPublic').checked,publicationIds:[...selected]};
      write(dialog,state,library,fields,id=>{
        if(page==='publication')added(id,name);
        else if(library)location.reload();
        else location.assign(link(id));
      });
    };
  }

  function remove(state,library){
    const dialog=modal('Delete library?',`
      <h2>Delete library?</h2><p>“${esc(library.name)}” will be removed. All published theories, their proofs and inheritance links will remain available.</p>
      <div class="libraryFooter"><p role="alert"></p>
        <button class="libraryText" data-dismiss autofocus>Cancel</button>
        <button class="btn dark" id="confirmLibraryDelete">Delete library</button>
      </div>`);
    dialog.querySelector('#confirmLibraryDelete').onclick=()=>write(dialog,state,library,null,()=>location.replace(mine));
  }

  function added(id,name){
    modal('Library saved',`<h2>Library saved</h2>
      <p><a class="libraryText" href="${link(id)}">${esc(name)} ${icon('arrow',16)}</a></p>
      <div class="libraryFooter"><button class="btn dark" data-dismiss autofocus>Back to theory</button></div>`);
  }

  // Also available on an older edition and on another author's reading page.
  async function add(id){
    const dialog=modal('Add to library','<button class="cloud-close" data-dismiss aria-label="Close">×</button>'+
      '<h2>Add to library</h2><p role="status">Loading your libraries…</p><div class="libraryPicker"></div><p role="alert"></p>');
    const status=dialog.querySelector('[role=status]'), picker=dialog.querySelector('.libraryPicker');
    try{
      const state=await snapshot();
      if(!dialog.open)return;
      if(!state.user){dialog.close();signIn(()=>add(id));return}
      const current=state.latest(id), theory=state.byId.get(current);
      if(!theory)throw Error('This theory is no longer available. Refresh the page to check its editions.');
      const own=state.libraries.filter(l=>l.mine);
      if(!own.length){dialog.close();edit(state,null,current);return}
      status.textContent='Libraries follow the latest edition of '+theory.title+' ('+theory.v+').';
      picker.innerHTML=own.map(library=>{
        const included=library.publicationIds.includes(current);
        return `<div><a href="${link(library.id)}">${esc(library.name)}<small>${visibility(library)} · ${count(library.publicationIds.length)}</small></a>
          ${included?'<span>'+icon('check',16)+' Added</span>':'<button class="btn" aria-label="Add to '+esc(library.name)+'">Add</button>'}</div>`;
      }).join('')+'<button class="libraryText" id="newLibrary">'+icon('plus',17)+' New library</button>';
      own.forEach((library,i)=>{
        const button=picker.children[i].querySelector('button');
        if(!button)return;
        const {name,description,isPublic,publicationIds}=library;
        button.onclick=()=>write(dialog,state,library,
          {name,description,isPublic,publicationIds:[...publicationIds,current]},key=>added(key,name));
      });
      picker.querySelector('#newLibrary').onclick=()=>{dialog.close();edit(state,null,current)};
    }catch(e){status.textContent=e.message}
  }
  // A different tab can end or change the session while a private library
  // is open. Clear the prior account's view before requesting fresh data.
  try{
    const session=new BroadcastChannel('ada-library-session');
    // The sign-in form broadcasts to this tab as well. Its own success
    // callback is already resuming the pending Create or Add action.
    let localSignIn=false;
    window.addEventListener('ada:signed-in',()=>{localSignIn=true});
    session.onmessage=event=>{
      if(event.data==='signed-in'&&localSignIn){localSignIn=false;return}
      for(const dialog of $$('dialog.libraryDialog[open]'))dialog.close();
      if(page==='libraries'){
        query='';
        closeMap();
        content.replaceChildren();
        document.title='Libraries · Mathematical Theory Lab [ADA]';
        load();
      }
    };
  }catch{}
  window.ADALibraries=Object.freeze({add});
  if(page!=='libraries')return;

  const params=new URLSearchParams(location.search);
  const id=params.get('id'), personal=params.get('mine')==='1';
  const crumb='<div class="crumb"><a href="index.html">Lab</a>'+icon('right',14)+
    (id?'<a href="libraries.html">Libraries</a>':'Libraries')+'</div>';
  let map, detailKey, showingMap=params.get('view')==='map';
  const mapState={
    focus:params.get('focus')||'',
    mode:params.get('mode')==='3d'?'spaceView':params.get('mode')==='list'?'tableView':'diagramView',
    include:params.get('prerequisites')==='1'
  };
  function closeMap(){
    map?.dispose();
    map=null;
  }
  function render(html){
    closeMap();
    content.innerHTML='<div class="wrap inner libraryPage">'+crumb+html+'</div>';
  }
  // Only the view and the selected publication are part of the link. The
  // service checks visibility and resolves membership on every visit.
  function libraryAddress(){
    const address=new URL(link(id),location.href);
    if(showingMap){
      address.searchParams.set('view','map');
      if(mapState.focus)address.searchParams.set('focus',mapState.focus);
      if(mapState.include)address.searchParams.set('prerequisites','1');
      if(mapState.mode!=='diagramView')address.searchParams.set('mode',mapState.mode==='spaceView'?'3d':'list');
    }
    return address;
  }
  function rememberView(){
    const href=new URL(location.href);
    href.search=libraryAddress().search;
    if(href.search!==location.search)try{history.replaceState(null,'',href)}catch{}
    const copy=$('#copyLibrary');
    if(copy?.dataset.copied){
      delete copy.dataset.copied;
      copy.innerHTML=icon('link',16)+' Copy link';
    }
  }
  function search(placeholder,show){
    const input=$('#librarySearch'), clear=$('.libraryPage .clear'),key=$('.libraryPage kbd');
    input.placeholder=placeholder;
    input.setAttribute('aria-label',placeholder);
    input.value=query;
    input.oninput=()=>{
      query=input.value;
      clear.hidden=!query;
      key.hidden=!!query;
      show(norm(query));
    };
    clear.onclick=()=>{input.value='';input.oninput();input.focus()};
    input.oninput();
  }
  const searchControl=()=>searchbox('Search','librarySearch');
  function directory(state){
    const libraries=state.libraries.filter(l=>personal?l.mine:l.isPublic);
    render(`
      <div class="libraryHeading">
        <h1>Libraries</h1>
        <button class="btn dark" id="newLibrary" aria-haspopup="dialog">${icon('plus')} New library</button>
      </div>
      <p class="lead">Collect published theories by topic, regardless of who wrote them. A theory can appear in several libraries and inherit from theories in any library.</p>
      <div class="libraryTools">
        <div class="libraryTabs"><a href="libraries.html" ${personal?'':'aria-current="page"'}>Public libraries</a>
          <a href="${mine}" ${personal?'aria-current="page"':''}>My libraries</a></div>
        ${libraries.length?searchControl():''}
      </div>
      <div id="libraryList"></div><p class="libraryEmpty" role="status" hidden></p>`);
    $('#newLibrary').onclick=()=>state.user?edit(state):signIn(()=>load(true));
    if(personal&&!state.user){
      $('#libraryList').innerHTML='<div class="libraryEmpty">Sign in to see your libraries. <button class="libraryText">Sign in</button></div>';
      $('#libraryList button').onclick=()=>signIn(()=>load());
      return;
    }
    if(!libraries.length){
      $('#libraryList').innerHTML=`<div class="libraryEmpty">${icon('libraries',32)}
        <h2>${personal?'Create your first library':'No public libraries yet'}</h2>
        <p>${personal?'Choose New library to collect published theories in one place.':'Choose New library and make it public to share a collection here.'}</p>
        <a class="libraryText" href="index.html#collection">Browse theories ${icon('arrow',16)}</a></div>`;
      return;
    }
    const entries=libraries.map(library=>{
      const members=library.publicationIds.map(key=>state.byId.get(key)).filter(Boolean);
      const text=norm([library.name,library.description,'@'+library.owner,...members.map(t=>t.title+' @'+t.author)].join(' '));
      const titles=members.slice(0,3).map(t=>esc(t.title));
      if(members.length>3)titles.push('+'+(members.length-3)+' more');
      const html=`<article class="libraryEntry">
        <a class="libraryCard" href="${link(library.id)}">
          <div class="libraryMeta">${icon('libraries',20)} <b>${count(library.publicationIds.length)}</b>
            ${personal?'<span>'+visibility(library)+'</span>':''}</div>
          <h2>${esc(library.name)}</h2><div class="libraryOwner">Curated by @${esc(library.owner)}</div>
          ${library.description?'<p>'+esc(library.description)+'</p>':''}
          <div class="libraryPreview">${titles.join(' · ')||'No theories yet'}</div>
        </a>
        <a class="libraryText libraryMapLink" href="${mapLink(library.id)}"
          aria-label="Map of ${esc(library.name)} by @${esc(library.owner)}">${icon('map',17)} Map</a>
      </article>`;
      return {text,html};
    });
    $('#libraryList').className='libraryGrid';
    search('Search by library, curator or theory',q=>{
      const shown=entries.filter(entry=>matches(entry.text,q));
      $('#libraryList').innerHTML=shown.map(entry=>entry.html).join('');
      $('.libraryEmpty').hidden=!!shown.length;
      $('.libraryEmpty').textContent='No matching libraries. Try another title or username.';
    });
  }

  function detail(state){
    const library=state.libraries.find(l=>l.id===id);
    if(!library){
      render('<h1>Library unavailable</h1><p class="lead">This library is private or has been deleted.</p>'+
        (!state.user?'<button class="btn dark" id="libraryLogin">Sign in</button>':'')+
        '<a class="libraryText" href="libraries.html">Browse libraries '+icon('arrow',16)+'</a>');
      if($('#libraryLogin'))$('#libraryLogin').onclick=()=>signIn(()=>load());
      return;
    }
    document.title=library.name+' · Libraries · Mathematical Theory Lab [ADA]';
    // Recheck access on every return to this tab, but keep the 3D camera
    // and expanded sections when the authorised data has not changed.
    const key=JSON.stringify([state.user?.id,library,state.books,[...state.aliases]]);
    if(map&&key===detailKey)return;
    detailKey=key;
    const books=library.publicationIds.map(key=>state.byId.get(key)).filter(Boolean);
    if(books.length!==library.publicationIds.length)throw Error('The catalogue changed while this library was loading. Please try again.');
    render(`
      <div class="libraryMeta">${icon('libraries',19)} Curated by @${esc(library.owner)} <span>${visibility(library)}</span></div>
      <div class="libraryHeading">
        <h1 id="libraryTitle">${esc(library.name)}</h1>
        <div class="libraryActions">
          ${library.isPublic?'<button class="btn" id="copyLibrary">'+icon('link',16)+' Copy link</button>':''}
          ${library.mine?'<button class="btn dark" id="editLibrary" aria-haspopup="dialog">'+icon('write',16)+' Edit library</button>':''}
        </div>
      </div>
      ${library.description?'<p class="lead libraryDescription">'+esc(library.description)+'</p>':''}
      <div class="libraryTools">
        <div class="libraryViews">
          <h2>${count(books.length)}</h2>
          <div class="libraryTabs" role="group" aria-label="Library view">
            <button type="button" id="libraryCards" aria-controls="cards">${icon('grid',16)} Cards</button>
            <button type="button" id="libraryMap" aria-controls="libraryMapPanel">${icon('map',17)} Map</button>
          </div>
        </div>
        ${books.length>1?searchControl():''}
        <label class="libraryPrerequisites" hidden><input type="checkbox" id="includePrerequisites">
          <span>Include outside prerequisites <span id="outsideCount"></span></span></label>
      </div>
      <div id="cards"></div>
      <section id="libraryMapPanel" class="mapPage" aria-label="Library theory map" hidden></section>
      <p class="libraryEmpty" role="status" hidden></p>
      <div class="libraryBottom">
        <a href="index.html#collection" class="libraryText">Browse all theories ${icon('arrow',16)}</a>
        ${library.mine?'<a href="'+mine+'" class="libraryText">My libraries</a><button id="deleteLibrary" aria-haspopup="dialog">Delete library</button>':''}
      </div>`);
    if(library.mine){
      $('#editLibrary').onclick=()=>edit(state,library);
      $('#deleteLibrary').onclick=()=>remove(state,library);
    }
    if(library.isPublic)$('#copyLibrary').onclick=async e=>{
      const button=e.currentTarget, address=libraryAddress().href;
      try{
        await navigator.clipboard.writeText(address);
        if(address===libraryAddress().href){button.dataset.copied='1';button.textContent='Link copied'}
      }catch{window.prompt('Copy this library link',address)}
    };
    function display(q){
      const visible=books.filter(t=>matches(bookText(t),q));
      const single=visible.length===1, cards=$('#cards');
      cards.className=single?'single':'grid';
      cards.innerHTML=visible.map(t=>badgedPublication(t,theoryCard(t,single))).join('');
      window.adaEditionStats?.cards(cards,visible);
      const empty=$('.libraryEmpty');
      empty.hidden=!!visible.length;
      empty.textContent=books.length?'No matching theories.':'This library has no theories yet.'+
        (library.mine?' Choose Edit library to add published theories.':'');
    }
    const panel=$('#libraryMapPanel'), include=$('#includePrerequisites');
    const cardsButton=$('#libraryCards'), mapButton=$('#libraryMap');
    function drawMap(){
      const outside=map.render(state.books,state.aliases,mapState.include);
      if(!outside)mapState.include=false;
      include.checked=mapState.include;
      include.closest('label').hidden=!outside;
      $('#outsideCount').textContent='('+outside+')';
      rememberView();
    }
    include.onchange=()=>{mapState.include=include.checked;drawMap()};
    function switchView(show){
      showingMap=show;
      cardsButton.setAttribute('aria-pressed',!show);
      mapButton.setAttribute('aria-pressed',show);
      $('#cards').hidden=show;
      panel.hidden=!show;
      const searchBox=$('.libraryTools .searchbox');
      if(searchBox)searchBox.hidden=show;
      if(show&&books.length){
        $('.libraryEmpty').hidden=true;
        map??=createTheoryMap(panel,{
          members:library.publicationIds,mode:mapState.mode,focus:mapState.focus,
          onChange(selection){Object.assign(mapState,selection);rememberView()}
        });
        drawMap();
      }else{
        closeMap();
        include.closest('label').hidden=true;
        if(books.length>1)search('Search this library',display);
        else display('');
        rememberView();
      }
    }
    cardsButton.onclick=()=>{if(showingMap)switchView(false)};
    mapButton.onclick=()=>{if(!showingMap)switchView(true)};
    switchView(showingMap);
  }

  let query='',sequence=0;
  async function load(create=false){
    const token=++sequence;
    if(!content.firstElementChild)render('<p role="status">Loading libraries…</p>');
    try{
      const state=await snapshot();
      if(token!==sequence||$('dialog.libraryDialog[open]'))return;
      document.title='Libraries · Mathematical Theory Lab [ADA]';
      if(id)detail(state);
      else directory(state);
      if(create&&state.user)edit(state);
    }catch(e){
      if(token!==sequence)return;
      document.title='Libraries · Mathematical Theory Lab [ADA]';
      render('<h1>Libraries</h1><p role="alert" class="lead">'+esc(e.message)+'</p><button class="btn" id="retryLibraries">Try again</button>');
      $('#retryLibraries').onclick=()=>load();
    }
  }
  document.addEventListener('keydown',e=>{
    const input=$('#librarySearch');
    if(!input||input.closest('[hidden]')||$('dialog[open]'))return;
    if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      e.preventDefault();input.focus();input.select();
    }
  });
  const refresh=()=>{if(!$('dialog.libraryDialog[open]'))load()};
  watchPublications(refresh);
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  try{
    const changes=new BroadcastChannel('ada-libraries');
    changes.onmessage=refresh;
  }catch{}
  load();
})();
