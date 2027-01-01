/* Shared account forms and explicit, revision-aware saves for the Lab editor. */
(() => {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const creditBadge=record=>window.ADAStructure?.editionBadge?.(record);
  async function api(path, method = 'GET', data, signal) {
    if (location.protocol === 'file:') throw Error('Open the hosted Lab to use your workspace. You can still save an .ada file on this device.');
    const options = {method, credentials:'same-origin', cache:'no-store', headers:{Accept:'application/json'}};
    if (signal) options.signal=signal;
    if (data) {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(data);
    }
    let response;
    try { response = await fetch('/api/' + path, options); }
    catch { throw Object.assign(Error('Could not reach the Lab. Check your connection and try again.'), {status:0}); }
    let result;
    try { result = await response.json(); }
    catch {
      // A lost successful response requires an exact revision or receipt check.
      if (response.ok) throw Object.assign(Error('The Lab returned an incomplete response.'), {status:0});
    }
    if (!response.ok) {
      // The edge can terminate a Worker before it returns the Lab's JSON.
      // Never display proxy HTML or echo request data in the error dialog.
      const code = [response.headers?.get('cf-error-type'),result?.code,result?.error_code,
        result?.error?.code,result?.errors?.[0]?.code].find(value=>/^11(?:01|02)$/.test(value));
      const message = Number(code)===1102 ? 'The Lab server reached its resource limit (Cloudflare error 1102).' :
        Number(code)===1101 ? 'The Lab server stopped unexpectedly (Cloudflare error 1101).' :
        typeof result?.error==='string' ? result.error :
        response.status===503 ? 'The Lab service is temporarily unavailable.' : 'The request could not be completed.';
      const detail = response.status>=500 || response.status===408 ? ' (HTTP '+response.status+')' : '';
      throw Object.assign(Error(message+detail), {status:response.status});
    }
    if (result?.user && method === 'POST' && ['login','register','google'].includes(path)) {
      // Tell open editors and training pages to re-read their own session.
      window.dispatchEvent?.(new Event('ada:signed-in'));
      try {
        const channel = new BroadcastChannel('ada-library-session');
        channel.postMessage('signed-in');
        channel.close();
      } catch {}
    }
    return result;
  }

  // Only request Google's client after the host has opted in. A failed
  // provider load leaves the ordinary username/password form usable.
  let googleScript;
  function loadGoogle() {
    if (window.google?.accounts?.id) return Promise.resolve(window.google.accounts.id);
    if (googleScript) return googleScript;
    googleScript = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://accounts.google.com/gsi/client';
      script.referrerPolicy = 'strict-origin-when-cross-origin';
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        googleScript = undefined;
        reject(Error('Google sign-in is unavailable.'));
      };
      const timer = setTimeout(fail, 12000);
      script.onerror = fail;
      script.onload = () => {
        clearTimeout(timer);
        if (!window.google?.accounts?.id) return fail();
        resolve(window.google.accounts.id);
      };
      document.head.append(script);
    });
    return googleScript;
  }

  async function offerGoogle(region, receive) {
    if (location.protocol === 'file:') return;
    try {
      const {clientId, nonce} = await api('google/config');
      if (!region.isConnected || !clientId) return;
      if (!nonce) throw Error('Missing sign-in challenge.');
      region.innerHTML = '<div class="cloud-google-button" aria-label="Continue with Google"></div>'+
        '<p class="cloud-google-note">New to the Lab? Choose a public username after signing in.</p>'+
        '<div class="cloud-divider">or</div>';
      region.hidden = false;
      const mount = region.querySelector('.cloud-google-button');
      const googleId = await loadGoogle();
      if (!mount.isConnected) return;
      googleId.initialize({
        client_id:clientId, nonce, auto_select:false, button_auto_select:false, ux_mode:'popup',
        callback: response => {
          if (mount.isConnected && !region.inert) receive(response?.credential);
        }
      });
      // A medium button does not personalize its label with account details.
      googleId.renderButton(mount,{
        type:'standard', text:'continue_with', theme:'outline', shape:'rectangular',
        size:'medium', width:Math.min(400, Math.floor(mount.clientWidth)), logo_alignment:'left'
      });
    } catch {
      if (!region.isConnected) return;
      region.hidden = false;
      region.innerHTML = '<p class="cloud-google-note" role="status">Google sign-in is unavailable. '+
        '<button type="button" class="cloud-retry">Try again</button> or use a password.</p>';
      region.querySelector('button').onclick = () => {
        region.hidden = true;
        region.replaceChildren();
        offerGoogle(region, receive);
      };
    }
  }

  function accountLinks() {
    const base = document.querySelector('#workspaceSave') ? '../' : '';
    return '<p class="cloud-google-note"><a href="'+base+'privacy.html" target="_blank" rel="noopener">Privacy</a> · '+
      '<a href="'+base+'terms.html" target="_blank" rel="noopener">Terms of Service</a></p>';
  }
  const usernameInput = '<input name="username" required autocapitalize="none" spellcheck="false" '+
    'minlength="3" maxlength="32" pattern="[A-Za-z][A-Za-z0-9_\\-]{2,31}"';
  const usernameHelp = 'Start with a letter and use 3–32 letters, numbers, underscores or hyphens.';
  // Keep the signed credential only in the pending registration handler.
  // Never derive a public author name from a Google profile.
  function chooseUsername(target, onSuccess, credential) {
    target.innerHTML = '<form class="cloud-form" aria-label="Choose a public username">'+
      '<h2>Choose a username</h2>'+
      '<p class="cloud-help">Your public username appears on editions you publish.</p>'+
      '<label>Public username'+usernameInput+' autocomplete="off"></label>'+
      '<p class="cloud-help">'+usernameHelp+'</p><p role="alert" class="cloud-error"></p>'+
      '<button class="cloud-submit" type="submit">Create account</button>'+
      '<button type="button" class="cloud-text">Back to sign in</button>'+accountLinks()+'</form>';
    const form = target.querySelector('form');
    const name = form.elements.username;
    const submit = form.querySelector('.cloud-submit'), back = form.querySelector('.cloud-text');
    const forget = () => { credential = null; };
    form.closest('dialog')?.addEventListener('close', forget, {once:true});
    back.onclick = () => { forget(); accountForm(target, onSuccess); };
    name.focus();
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled || !credential) return;
      submit.disabled = back.disabled = true;
      const warning = form.querySelector('.cloud-error');
      warning.textContent = '';
      try {
        const {user} = await api('google','POST',{credential, username:name.value.trim()});
        forget();
        if (form.isConnected) await onSuccess(user);
      } catch (error) {
        if (!form.isConnected) return;
        if (error.status === 401) {
          forget();
          accountForm(target, onSuccess);
          target.querySelector('.cloud-error').textContent = 'Your sign-in expired. Continue with Google again.';
          return;
        }
        warning.textContent = error.status === 409 ? 'That username is taken. Choose another.' : error.message;
        name.focus(); name.select();
      } finally { submit.disabled = back.disabled = false; }
    };
  }

  function accountForm(target, onSuccess, registering = false, previous = '') {
    target.innerHTML = '<form class="cloud-form"><h2></h2>'+
      '<div class="cloud-google" hidden></div>'+
      '<label>Username'+usernameInput+' autofocus autocomplete="username" value="'+escape(previous)+'"></label>'+
      '<p hidden class="cloud-help">Your public author name. '+usernameHelp+'</p>'+
      '<label>Password<input type="password" name="password" required minlength="12" maxlength="256"></label>'+
      '<p hidden class="cloud-help">Use at least 12 characters. Save your password somewhere safe. Account recovery is unavailable.</p>'+
      '<p role="alert" class="cloud-error"></p><button class="cloud-submit" type="submit"></button>'+
      '<button type="button" class="cloud-text"></button>'+accountLinks()+'</form>';
    const form = target.querySelector('form');
    const button = form.querySelector('.cloud-submit'), swap = form.querySelector('.cloud-text');
    const region = form.querySelector('.cloud-google'), error = form.querySelector('.cloud-error');
    function setMode() {
      const label = registering ? 'Create account' : 'Sign in';
      form.querySelector('h2').textContent = button.textContent = label;
      form.setAttribute('aria-label', label);
      form.elements.password.autocomplete = registering ? 'new-password' : 'current-password';
      form.querySelectorAll('.cloud-help').forEach(help => help.hidden = !registering);
      swap.textContent = registering ? 'Already registered? Sign in' : 'Create an account';
      error.textContent = '';
    }
    setMode();
    swap.onclick = () => {
      registering = !registering;
      form.elements.password.value = '';
      setMode();
      form.elements.username.focus();
    };
    async function authenticate(credential) {
      if (button.disabled || !form.isConnected) return;
      region.inert = button.disabled = swap.disabled = true;
      error.textContent = '';
      try {
        const result = credential ? await api('google','POST',{credential}) :
          await api(registering?'register':'login', 'POST', {
            username: form.elements.username.value.trim(), password: form.elements.password.value
          });
        if (!form.isConnected) return;
        form.elements.password.value = '';
        if (credential && result.needsUsername) return chooseUsername(target, onSuccess, credential);
        if (!result.user) throw Error('Could not sign in. Please try again.');
        await onSuccess(result.user);
      } catch (err) {
        if (credential && err.status === 401) {
          region.hidden = true;
          region.replaceChildren();
          error.textContent = 'Your sign-in expired. Continue with Google again.';
          offerGoogle(region, acceptGoogle);
        } else error.textContent = err.message;
      } finally { region.inert = button.disabled = swap.disabled = false; }
    }
    function acceptGoogle(credential) {
      if (!credential || typeof credential !== 'string') {
        error.textContent = 'Google could not complete sign-in. Please try again.';
        return;
      }
      return authenticate(credential);
    }
    offerGoogle(region, acceptGoogle);
    form.onsubmit = e => { e.preventDefault(); authenticate(); };
  }

  function promptPanel(label, setup) {
    return new Promise((resolve, reject) => {
      const dialog = document.createElement('dialog');
      dialog.className = 'cloud-dialog';
      dialog.setAttribute('aria-label', label);
      dialog.innerHTML = '<button type="button" class="cloud-close" aria-label="Close">×</button><div></div>';
      document.body.append(dialog);
      let result;
      const done = value => { result = value; dialog.close(); };
      dialog.querySelector('.cloud-close').onclick = () => done();
      dialog.onclose = () => { dialog.remove(); resolve(result); };
      try {
        setup(dialog.querySelector('div'), done);
        dialog.showModal();
      } catch (error) { dialog.remove(); reject(error); }
    });
  }
  const markupTitle = (text) => '<h2>'+escape(text)+'</h2>';
  function showMessage(title, message, extra = '') {
    return promptPanel(title, (host, done) => {
      host.className = 'cloud-form';
      host.innerHTML = markupTitle(title)+'<p>'+escape(message)+'</p>'+extra+
        '<button type="button" class="cloud-submit">Close</button>';
      host.querySelector('button').onclick = () => done();
    });
  }
  async function reviewPublication(editor, user, kernel) {
    const title = editor.getTitle().trim() || editor.getDraftTitle();
    const summary = editor.getAbstract().trim();
    const id = editor.getDraftId();
    const raw = await editor.getSource(title);
    checkSourceSize(raw,user);
    const {linked, suggestedId, choices} = await api('publication-options', 'POST', {
      draftId:id || null, sourcePublicationId:editor.getPublicationId?.() || null, title
    });
    return promptPanel('Review publication', (host, done) => {
      host.className = 'cloud-form';
      host.innerHTML = '<h2 aria-live="polite"><span class="cloud-action"></span> <span class="cloud-next-version"></span></h2>'+
        '<section class="cloud-cover"><div class="cloud-cover-header"><span>From the cover</span>'+
        '<button type="button" class="cloud-text cloud-edit-cover">Edit cover</button></div>'+
        '<h3 class="cloud-cover-title"></h3><p class="cloud-cover-abstract"></p></section>'+
        (!linked && choices.length ? '<label>Version history<select name="continueFrom"></select></label>' : '')+
        '<p class="cloud-help" aria-live="polite"><span class="cloud-history-note"></span>'+
        '<a class="cloud-previous" target="_blank" rel="noopener" hidden></a></p>'+
        '<p class="cloud-change" aria-live="polite"></p>'+
        '<p>Published under <b>@'+escape(user.username)+'</b>. '+
        'Anyone can read, download and inherit the complete file, including comments and cover details.</p>'+
        '<p class="cloud-help">Your browser will save this draft and use <strong class="cloud-kernel">ada.py v'+kernel+
        '</strong> to reuse matching confirmations, check any remaining proofs and prepare the Python download.</p>'+
        '<button class="cloud-submit" type="button"></button>'+
        '<button class="cloud-text cloud-new-edition" type="button" hidden></button>'+
        '<button class="cloud-text cloud-cancel" type="button">Cancel</button>';
      host.querySelector('.cloud-cover-title').textContent = title;
      host.querySelector('.cloud-cover-abstract').textContent = summary || 'No abstract on the cover.';
      host.querySelector('.cloud-edit-cover').onclick = () => done({editCover:true});
      const select = host.querySelector('[name=continueFrom]');
      const submit = host.querySelector('.cloud-submit');
      const separateEdition = host.querySelector('.cloud-new-edition');
      const previous = host.querySelector('.cloud-previous');
      const note = host.querySelector('.cloud-history-note');
      const next = host.querySelector('.cloud-next-version');
      const action = host.querySelector('.cloud-action');
      const change = host.querySelector('.cloud-change');
      if (select) {
        const key = value => value.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
        const titleKey = key(title);
        const ambiguous = !suggestedId && choices.some(p => key(p.title) === titleKey);
        if (ambiguous) {
          const prompt = new Option('Choose a version history', '?');
          prompt.disabled = true;
          select.add(prompt);
        }
        // Distinguish separate histories with the same title and edition.
        const label = p => p.title+' '+p.version;
        const counts = new Map();
        for (const p of choices) counts.set(label(p), (counts.get(label(p)) || 0)+1);
        for (const p of choices) {
          const suffix = counts.get(label(p)) > 1 ? ' · '+p.id.slice(0,8) : '';
          select.add(new Option('Continue '+label(p)+suffix, p.id));
        }
        select.add(new Option('Start a separate theory (v1)', ''));
        select.value = suggestedId || (ambiguous ? '?' : '');
        select.onchange = updateVersion;
      }
      // Check the selected edition against the exact file that will be saved.
      // A late reply from a previous selection must not retarget the action.
      let comparison = 0;
      async function updateVersion() {
        const token = ++comparison;
        const active = () => token === comparison && host.isConnected && host.closest('dialog').open;
        const current = linked || choices.find(p => p.id === select?.value);
        const undecided = !!select && (select.value === '?' || select.selectedIndex < 0);
        submit.disabled = true;
        submit.onclick = null;
        separateEdition.hidden = true;
        separateEdition.onclick = null;
        action.textContent = 'Review publication';
        next.textContent = change.textContent = '';
        submit.textContent = 'Publish';
        previous.parentElement.querySelector('.structureBadge')?.remove();
        previous.hidden = !current;
        let update;
        const nextEdition = current && (current.nextVersion || 'v'+(Number(current.version.slice(1))+1));
        if (current) {
          note.textContent = 'Current edition ';
          previous.href = '../publication.html?id='+encodeURIComponent(current.id);
          previous.textContent = current.title+' '+current.version+' ↗';
          const badge=creditBadge(current);
          if(badge)previous.after(badge);
          submit.textContent = 'Comparing statements…';
          try {
            const path = 'publications/'+encodeURIComponent(current.id)+'/update-options';
            // This POST only compares the snapshot. Never replay a publication here.
            let result;
            try {
              result = await api(path, 'POST', {raw});
            } catch (error) {
              if (!active()) return;
              if (!uncertain(error)) throw error;
              change.textContent = 'The comparison did not finish. Retrying once…';
              await new Promise(resolve => setTimeout(resolve, 750));
              if (!active()) return;
              result = await api(path, 'POST', {raw});
            }
            if (!active()) return;
            if (typeof result.allowed !== 'boolean' || result.allowed &&
                (!/^[0-9a-f]{64}$/.test(result.sourceHash) || !Number.isSafeInteger(result.coverRevision)))
              throw Error('The Lab could not compare these editions. Please try again.');
            if (result.allowed) {
              update = {expectedSourceHash:result.sourceHash, coverRevision:result.coverRevision};
              change.textContent = 'Existing statements and numbering are unchanged. You can add primitives, axioms and results or revise proofs, comments and displays. The link stays the same, and other theories continue to inherit this edition.';
            } else {
              change.textContent = (result.reason || 'Existing statements or numbering changed.')+
                ' The current version will remain available at its original link.';
            }
          } catch (error) {
            if (!active()) return;
            change.textContent = error.message;
            // The review is required to replace an edition. A new edition
            // has its own full validation and history checks on the server.
            // Keep ownership, validation and revision errors blocking.
            if (uncertain(error)) {
              change.textContent = 'Could not compare statements with '+current.version+'. '+
                error.message+' Nothing was published. Retry the comparison to check whether you can update '+current.version+'.';
              separateEdition.textContent = 'Publish '+nextEdition+' as a new edition';
              separateEdition.hidden = false;
              separateEdition.onclick = () => {
                if (active())
                  done({title, raw, continueFrom:current.id});
              };
            }
            submit.textContent = 'Try comparison again';
            submit.onclick = updateVersion;
            submit.disabled = false;
            return;
          }
        } else {
          previous.removeAttribute('href');
          previous.textContent = '';
          note.textContent = undecided ? 'Several theories have this title. Choose which one to update or start a separate theory.' :
            'This starts a new version history.';
          if (undecided) return;
        }
        next.textContent = update ? current.version : nextEdition || 'v1';
        const verb = update ? 'Update' : 'Publish';
        action.textContent = verb+' theory';
        submit.textContent = verb+' '+next.textContent;
        submit.disabled = false;
        submit.onclick = () => done({title, raw, update, continueFrom:current?.id || null});
      }
      updateVersion();
      if(id)api('drafts/'+encodeURIComponent(id)+'/cover').then(({publication:p})=>{
        if(!p||!host.isConnected)return;
        const link=document.createElement('a');
        link.className='cloud-text';
        link.href='../publication.html?id='+encodeURIComponent(p.id)+'&editCover=1';
        link.target='_blank';link.rel='noopener';
        link.textContent='Edit the published '+p.version+' cover without changing version ↗';
        const section=host.querySelector('.cloud-cover');
        section.append(link);
        const badge=creditBadge(p);
        if(badge)section.append(badge);
        if(p.cover?.acknowledgements&&!editor.hasAcknowledgements()){
          const help=document.createElement('p');
          help.className='cloud-help';
          help.textContent='This draft has no acknowledgements. Use Edit cover to copy them from '+p.version+' before publishing.';
          section.append(help)
        }
      }).catch(()=>{});
      host.querySelector('.cloud-cancel').onclick = () => done();
    });
  }

  // A filename can suggest a project, but only its owner-scoped ID and
  // the revision shown in the dialog can authorize the next write.
  function projectKey(name) {
    return name.normalize('NFC').trim().replace(/\.(ada|txt)$/i,'').trim().replace(/\s+/g,' ').toLowerCase();
  }
  async function confirmSave(editor, user) {
    const label = 'Save to workspace';
    const initialTitle = editor.getTitle()?.trim() || editor.getDraftTitle() || 'Untitled theory';
    const current = editor.getDraftId();
    const filename = editor.getWorkspaceFilename?.() || '';
    const {drafts} = await api('drafts');
    const projects = new Map(drafts.map(d=>[d.id,d]));
    const names = new Map();
    for (const draft of drafts) {
      const key = projectKey(draft.title);
      if (!names.has(key)) names.set(key,[]);
      names.get(key).push(draft);
    }
    return promptPanel(label, (host, done) => {
      host.innerHTML = '<form class="cloud-form">'+markupTitle(label)+
        '<label>Project in @'+escape(user.username)+'’s workspace<select name="project">'+
        '<option value="">New project</option></select></label>'+
        '<label>Title<input name="title" autofocus required maxlength="140" value="'+escape(initialTitle)+'"></label>'+
        '<p class="cloud-help" aria-live="polite"><span></span> '+
        '<a class="cloud-previous" target="_blank" rel="noopener" hidden>Open current draft ↗</a></p>'+
        '<button class="cloud-submit" type="submit">'+label+'</button>'+
        '<button class="cloud-text" type="button">Cancel</button></form>';
      const form = host.querySelector('form');
      const select = form.elements.namedItem('project'), title = form.elements.namedItem('title');
      const note = form.querySelector('.cloud-help span'), link = form.querySelector('.cloud-previous');
      const submit = form.querySelector('.cloud-submit');
      const prompt = new Option('Choose a project','?');
      prompt.disabled = prompt.hidden = true;
      select.add(prompt);
      for (const d of drafts) {
        const duplicate = names.get(projectKey(d.title)).length>1;
        const suffix = duplicate ? ' · '+new Date(d.updatedAt).toLocaleString()+' · '+d.id.slice(0,8) : '';
        select.add(new Option(d.title+' · Revision '+d.revision+suffix,d.id));
      }
      select.parentElement.hidden = !drafts.length;
      let suggestedTitle = title.value;
      function preview() {
        const draft = projects.get(select.value);
        const stale = draft && draft.id===current && draft.revision!==editor.getRevision();
        link.hidden = !draft;
        if (draft) link.href = '../editor/?draft='+encodeURIComponent(draft.id);
        submit.disabled = select.value==='?' || !!stale;
        submit.textContent = draft ? 'Save revision '+(draft.revision+1) : label;
        note.textContent = stale ? 'This project has changed in another tab. Open the current draft or choose another project.' :
          select.value==='?' ? 'Several projects match. Choose the one to continue or select New project.' :
          draft ? 'This replaces the current private draft of “'+draft.title+'”. Published editions stay unchanged.' :
          'Start a private project at revision 1. Generated proofs will save automatically.';
      }
      function suggest() {
        suggestedTitle = title.value;
        const matches = new Set(names.get(projectKey(title.value)) || []);
        if (title.value===initialTitle && filename) {
          for (const d of names.get(projectKey(filename)) || []) matches.add(d);
        }
        select.value = matches.size>1 ? '?' : matches.size ? [...matches][0].id : '';
        preview();
      }
      function choose() {
        // Keep a typed title for New project. An explicit selection keeps
        // the target project's name even if the opened file is named differently.
        title.parentElement.hidden = title.disabled = projects.has(select.value);
        preview();
      }
      title.oninput = suggest;
      select.onchange = choose;
      if (projects.has(current)) {
        select.value = current;
        choose();
      } else {
        suggest();
        // A filename match may have a different embedded cover title.
        // Show only the chosen project name in that case.
        const match = projects.get(select.value);
        if (match && projectKey(match.title)!==projectKey(initialTitle)) choose();
      }
      form.querySelector('[type=button]').onclick = () => done();
      form.onsubmit = event => {
        event.preventDefault();
        // Autofill can change the title without an input event. Show a
        // newly matched destination before accepting a replacement.
        if (!title.disabled && title.value!==suggestedTitle) {
          const before = select.value;
          suggest();
          if (select.value!==before) return;
        }
        if (submit.disabled) return;
        const draft = projects.get(select.value);
        if (draft) return done({title:draft.title, id:draft.id, revision:draft.revision});
        if (!title.value.trim()) return title.focus();
        done({title:title.value.trim()});
      };
    });
  }

  // Private saves never load the publication renderer or the isolated checker.
  const checkerScripts = new Map();
  class CheckerLoadError extends Error {}
  function publicationChecker(editor) {
    // The selected editor option determines both the executable and the
    // checker fingerprint. No manuscript field can select or supply a script.
    const kernel=editor.getPublicationKernel?.();
    if (!['53','54','55','57','58','59','60','61','62','63','64','65'].includes(kernel))
      throw Error('Reload the editor and choose a proof kernel before publishing.');
    const version=window.adaCheckerVersions?.[kernel]??(kernel==='53'?window.adaCheckerVersion:null);
    const asset=kernel==='53'?'python-export':'python-export-v'+kernel;
    const entry=kernel==='53'?'adaCheckPythonEdition':'adaCheckPythonEditionV'+kernel;
    const integrity=window.adaCheckerIntegrity;
    if (typeof version!=='string'||!/^[0-9a-f]{64}$/.test(version)||
        /^https?:/.test(document.baseURI)&&(!integrity?.[asset]||!integrity['reader-model']))
      throw Error('The publication checker for ada.py v'+kernel+' is unavailable. Reload the editor and try again.');
    return {kernel,version,asset,entry};
  }
  // The editor, contexts and script integrity values belong to one release.
  // A new release may replace the scripts while this tab is still open.
  function checkRelease(checker,versions) {
    if (versions && versions[checker.kernel]!==checker.version)
      throw new CheckerLoadError('The Lab updated the ada.py v'+checker.kernel+
        ' publication checker while this tab was open. Open the saved draft in a new tab and try publishing again.');
  }
  function requestCheckerScript(name,version,integrity,signal,retry,label) {
    signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      const finish = (loaded,error) => {
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
        script.onload=script.onerror=null;
        if (!loaded) script.remove();
        if (error) reject(error);
        else resolve(loaded);
      };
      const cancel=()=>finish(false,signal.reason);
      const timer=setTimeout(()=>finish(false,new CheckerLoadError('The '+label+
        ' took more than 90 seconds to load. Check your connection and try publishing again.')),90000);
      signal.addEventListener('abort',cancel,{once:true});
      if (integrity && /^https?:/.test(document.baseURI)) script.integrity=integrity;
      script.src='../assets/'+name+'.js?v='+version+(retry?'&retry='+Date.now():'');
      script.onload=()=>finish(true);
      script.onerror=()=>finish(false);
      document.head.append(script);
    });
  }
  function loadCheckerScript(name,checker,signal,report) {
    const integrity=window.adaCheckerIntegrity?.[name];
    const key=name+':'+(integrity||checker.version);
    if (checkerScripts.has(key)) return checkerScripts.get(key);
    const label=name==='reader-model'?'manuscript reader':'ada.py v'+checker.kernel+' publication checker';
    const task=(async()=>{
      // Retry only the failed download, with the same pinned integrity.
      if (await requestCheckerScript(name,checker.version,integrity,signal,false,label)) return;
      signal.throwIfAborted();
      report('Retrying the '+label+' download…');
      if (!await requestCheckerScript(name,checker.version,integrity,signal,true,label))
        throw new CheckerLoadError('The '+label+' failed to load twice. Check your connection, then open the saved draft in a new tab and try publishing again.');
    })().catch(error=>{checkerScripts.delete(key);throw error});
    checkerScripts.set(key,task);
    return task;
  }
  async function sourceHash(raw) {
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));
    return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
  }
  const count = (n,word) => n+' '+word+(n===1?'':'s');
  const totals = stats => [window.adaEditionStats.formulators(stats)+' formulators',
    count(stats.axioms,'axiom'),count(stats.theorems,'theorem'),
    count(stats.confirmed,'confirmed proof')].join(' · ');

  // Always read the saved revision. Only the editor can match its formal
  // plan to locally authenticated, strict proof results.
  async function verifyEdition(raw, parents, checker, signal, report, progress, editor) {
    const prepareSteps=editor.preparePublicationSteps;
    const {kernel,version,asset,entry}=checker;
    await loadCheckerScript('reader-model',checker,signal,report);
    signal.throwIfAborted();
    if (typeof window.adaReadingModel !== 'function')
      throw new CheckerLoadError('The publication checker for ada.py v'+kernel+' could not start. Open the saved draft in a new tab and try publishing again.');
    report('Reading the saved manuscript and its inherited theories…');
    const [model,hash] = await Promise.all([window.adaReadingModel(raw,parents,{signal,kernel}), sourceHash(raw)]);
    signal.throwIfAborted();
    const {verification:plan,rows,counts} = model;
    const integer = n => Number.isSafeInteger(n)&&n>=0;
    if (!integer(counts?.theorems)||!integer(counts.axioms)||!Array.isArray(rows)||
        !Array.isArray(plan?.claims)||counts.theorems!==plan.claims.length||
        !Array.isArray(plan.lines)||!Array.isArray(plan.numbers)||plan.lines.length!==plan.numbers.length||
        !Array.isArray(plan.imports)||plan.imports.some(item=>item.python))
      throw Error('The saved manuscript could not be prepared for checking.');
    const claims = new Set();
    for (const c of plan.claims) {
      if (!integer(c.at)||c.at>=plan.lines.length||plan.numbers[c.at]!==c.num||
          typeof c.stamp!=='string'||c.stamp.length>48||!/^\d+(?:\.\d+)+$/.test(c.stamp)||claims.has(c.stamp)||
          !integer(c.index)||rows[c.index]?.stamp!==c.stamp||rows[c.index].num!==c.num)
        throw Error('The checker could not identify every theorem in this edition.');
      claims.add(c.stamp);
    }
    // Resolve once, before either child worker. A prefix cannot authorise
    // an unchecked remainder, even for an edition with no local proofs.
    const inherited=plan.imports.length;
    if(inherited)report('Matching published statements and preparing the Python download…');
    const contexts=inherited?await editor.getPublicationContexts?.(plan,signal,kernel):[];
    signal.throwIfAborted();
    if(inherited&&(!Array.isArray(contexts)||contexts.length!==1||
        contexts[0]?.length!==inherited||contexts[0].kernel!==kernel))
      throw Error('Could not match every inherited edition to its published statements. Review the inherited theories and try again.');
    let replayLines;
    if (['57','58','59','60','61','62','63','64','65'].includes(kernel) && prepareSteps) {
      replayLines=await prepareSteps(plan,signal,report,contexts);
      signal.throwIfAborted();
      if (replayLines) {
        plan.replayLines=replayLines;
        if (plan.exportItem) plan.exportItem.replayLines=replayLines;
        report('Matching filled steps with saved confirmations for ada.py v'+kernel+'…');
        progress.update(counts.theorems,0,0);
      }
    }
    const onProgress=({checked,confirmed})=>{
      progress.update(counts.theorems,checked,confirmed);
      if(!checked)report(counts.theorems?'Checking proofs without a matching confirmation…':
        'Checking the declarations in this theory…');
      else if(checked===counts.theorems)report('Finalizing proof results…');
    };
    let result;
    report('Matching saved confirmations to this manuscript…');
    try {
      result=await editor.checkConfirmedPublication?.(model,{signal,contexts,kernel,onProgress,report});
    } catch(error) {
      signal.throwIfAborted();
      if(inherited)throw error;
      // The independent checker is only a fallback for standalone work.
      console.warn('ADA could not reuse this confirmation set.',error);
    }
    if(inherited&&result?.reusedImports!==inherited)
      throw Error('Could not restore the full set of published statements. Review the inherited editions before publishing.');
    if(!result){
      await loadCheckerScript(asset,checker,signal,report);
      signal.throwIfAborted();
      const check=window[entry];
      if(typeof check!=='function')throw new CheckerLoadError('The publication checker could not start.');
      onProgress({checked:0,confirmed:0});
      // Generating a new import context here would run the entire local
      // manuscript again after returning its verdict.
      result=await check(model,{signal,onProgress,contexts});
    }
    signal.throwIfAborted();
    // The original v53 checker predates kernel fields on both records.
    if ((result?.kernel??'53')!==kernel||result?.python&&(result.python.kernel??'53')!==kernel)
      throw Error('The proof report and Python download must both use ada.py v'+kernel+'. Check the draft again.');
    if (!integer(result?.confirmed)||result.confirmed>counts.theorems||typeof result.complete!=='boolean'||
        !Array.isArray(result.stamps)||result.stamps.length!==result.confirmed)
      throw Error('The checker returned an incomplete proof report.');
    // A valid result is an ordered subset of this manuscript's declarations.
    let next=0;
    const missing=[];
    for (const {stamp,index} of plan.claims) {
      const verdict=result.verdicts?.[stamp];
      if (stamp===result.stamps[next]&&verdict==='confirmed') next++;
      else if (['missing','invalid','dependent'].includes(verdict)) missing.push(rows[index].visible||stamp);
      else throw Error('The checker returned inconsistent proof results.');
    }
    if (next!==result.confirmed)
      throw Error('The checker returned unexpected theorem numbers.');
    progress.update(counts.theorems,counts.theorems,result.confirmed);
    if(result.complete&&!result.python)
      throw Error(result.pythonError||'The checked proof steps could not be exported to Python.');
    // The report and replay go to the server. The new context stays private
    // to the checker on this device until the Lab independently rebuilds it.
    const prepared=result.contextReady&&{items:[...plan.imports,plan.exportItem],boolean:plan.boolean,ready:result.contextReady};
    const python=result.python&&{...result.python,kernel};
    return {prepared,python,replayLines,reusedProofs:result.reusedProofs,version,kernel,sourceHash:hash,axioms:counts.axioms,theorems:counts.theorems,
      formulators:result.formulators,theoremFormulators:result.theoremFormulators,
      confirmed:result.confirmed,stamps:result.stamps.slice(),complete:result.complete&&!plan.unfinished,
      verdicts:result.verdicts,prerequisites:result.prerequisites,missing};
  }

  async function checkPublication(raw,editor,checker,saveResults) {
    const control=new AbortController();
    const {signal}=control;
    try {
      const result=await promptPanel('Preparing publication',(host,done)=>{
        const dialog=host.closest('dialog');
        const cancel=()=>{control.abort();done()};
        host.className='cloud-form';
        host.innerHTML=markupTitle('Preparing publication')+
          '<p role="status">Loading the publication checker…</p>'+
          '<p class="cloud-help">Checking with <strong class="cloud-kernel">ada.py v'+checker.kernel+
          '</strong>. Cancel to keep this revision private.</p>'+
          '<button type="button" class="cloud-text cloud-cancel" autofocus>Cancel</button>';
        const button=host.querySelector('.cloud-cancel');
        const progress=editor.createProofProgress();
        host.querySelector('h2').after(progress.node);
        button.onclick=dialog.querySelector('.cloud-close').onclick=cancel;
        dialog.oncancel=event=>{event.preventDefault();cancel()};
        window.addEventListener('pagehide',cancel,{once:true,signal});
        const status=host.querySelector('p[role=status]');
        const report=message=>{status.textContent=message};
        verifyEdition(raw,editor.getParents(),checker,signal,report,progress,editor).then(async result=>{
          if (signal.aborted||!dialog.open) return;
          report('Saving proof results to your private draft…');
          const {prepared,python,...results}=result;
          const hash=await saveResults(results,signal);
          if (signal.aborted||!dialog.open) return;
          const {verdicts,prerequisites,missing,replayLines,reusedProofs,...stats}=results;
          stats.sourceHash=hash;
          if (stats.complete===true&&stats.confirmed===stats.theorems) return done({stats,prepared,python});
          host.querySelector('h2').textContent='Unconfirmed proofs';
          dialog.setAttribute('aria-label','Unconfirmed proofs');
          progress.node.hidden=true;
          report(totals(stats));
          status.title=window.adaEditionStats.formulatorTitle;
          const detail=missing.length?' Check '+missing.slice(0,6).join(', ')+(missing.length>6?' and '+(missing.length-6)+' more':'')+'.':' Check for unfinished or invalid lines.';
          host.querySelector('.cloud-help').textContent='Your draft is saved privately. Every proof must pass before publication.'+detail;
          button.textContent='Return to editor';
          button.onclick=dialog.querySelector('.cloud-close').onclick=()=>done({stats:null});
          button.focus();
        }).catch(error=>{if(!signal.aborted&&dialog.open)done({error})});
      });
      if (signal.aborted||!result) return;
      if (result.error) throw result.error;
      return result;
    } finally {
      control.abort();
    }
  }

  function publicationCredit(publication,stats) {
    if (publication.adaGenerated===true) {
      const badge=creditBadge(publication);
      return '<p class="publicationCredit">'+(badge?.outerHTML||'')+'[ADA] generated every proof in this edition.</p>';
    }
    if(publication.saturationVersion===60){
      const badge=creditBadge(publication);
      return badge?'<p class="publicationCredit">'+badge.outerHTML+' This edition was checked.</p>':'';
    }
    if (publication.adaGenerated===false && stats.theorems>0)
      return '<p class="cloud-help">The saved record does not attribute every proof to [ADA].</p>';
    return '';
  }

  let busy = false;
  // A private save can also restore credit for an identical public proof.
  // Refresh other Lab tabs without exposing the draft, its ID or any edits.
  function notifyPublications() {
    try {
      const channel=new BroadcastChannel('ada-library-publications');
      channel.postMessage('published');
      channel.close();
    } catch {}
  }
  // Only preflight the limit reported by this sign-in. A null limit means
  // no workspace cap. Autosaves have no fresh session and rely on the server.
  const workspaceLimit = ({maxSourceBytes=1_800_000}) => maxSourceBytes;
  function checkSourceSize(raw,user) {
    if (!raw?.trim()) throw Error('Write a theory before saving.');
    if (!user) return;
    const maxSourceBytes=workspaceLimit(user);
    if (maxSourceBytes!==null && new TextEncoder().encode(raw).length > maxSourceBytes)
      throw Error('The source exceeds your '+(maxSourceBytes/1_000_000)+' MB workspace limit. Use Save theory to keep an .ada file.');
  }
  const uncertain = error => error.status === 0 || error.status === 408 || error.status >= 500;

  // A proof autosave must not wait for an independent structure scan.
  // Keep at most the latest saved snapshot. An intervening edit cannot
  // upload a report for a different source or earlier draft revision.
  let waitingForStructure, structureGeneration=0;
  function structureFor(raw) {
    try { return window.adaStructureForFile?.(raw); } catch { return undefined; }
  }
  async function finishStructure() {
    const saved=waitingForStructure;
    if (!saved) return;
    const report=structureFor(saved.raw);
    if (!report) return;
    waitingForStructure=null;
    const generation=structureGeneration;
    try {
      const {id,raw,revision}=saved;
      const data={revision,sourceHash:await sourceHash(raw),report};
      const upload=()=>api('drafts/'+encodeURIComponent(id)+'/structure','PUT',data);
      // This idempotent upload can only annotate the exact saved revision.
      // Never retry a conflict or follow a newer draft to its publication.
      const result=await upload().catch(async error=>{
        if (!uncertain(error)) return;
        await new Promise(resolve=>setTimeout(resolve,1000));
        if (generation===structureGeneration) return upload();
      });
      if (result?.published) notifyPublications();
    } catch { /* The editor can supply this optional report on a later save. */ }
  }
  window.addEventListener?.('ada-structure-ready',finishStructure);
  function rememberStructure(result) {
    const draft=result.draft;
    structureGeneration++;
    waitingForStructure=draft?.structureLines?null:draft;
    if (waitingForStructure) void finishStructure();
    return result;
  }

  // A lost response and an edit elsewhere can both leave this tab one
  // revision behind. Compare the entire saved file, including proof records.
  // Never apply a different manuscript to a revision we have not reviewed.
  async function saveRevision(id, revision, title, raw, sourcePublicationId, {autosave=false,forPublication=false,certificates}={}) {
    // A certificate upload is a separate, revision-bound operation. A lost
    // acknowledgement must never cause the successful source write to retry.
    async function saved(result) {
      rememberStructure(result);
      if(certificates) {
        try { result.certificateCount=await certificates(result.draft); }
        catch { result.certificateCount=false; }
      }
      return result;
    }
    if (certificates?.loaded) await certificates.loaded;
    // A publication checks its own proof credits. Send structure separately
    // via rememberStructure so it cannot prevent the private save either.
    const metadata=forPublication ? {forPublication:true} : {structureReport:structureFor(raw)};
    if (!id) {
      const result=await api('drafts','POST',{title,raw,sourcePublicationId,...metadata});
      const draft=result.draft;
      if (!draft?.id || draft.revision!==1 || draft.title!==title || draft.raw!==raw)
        throw Error('The new draft differs from the manuscript. Review your workspace before continuing.');
      return saved(result);
    }
    const path='drafts/'+encodeURIComponent(id);
    async function write(base, retry) {
      try {
        const result=await api(autosave?path+'?autosave=1':path,'PUT',{title,raw,revision:base,...metadata},
          autosave?AbortSignal.timeout(30000):undefined);
        if (result.draft?.id!==id || result.draft.revision!==base+1 ||
            result.draft.title!==title || result.draft.raw!==raw)
          throw Error('The saved revision differs from the manuscript. Review your workspace before continuing.');
        return result;
      } catch (error) {
        if (error.status!==409 && !uncertain(error)) throw error;
        const latest=await api(path+'?snapshot=1','GET',undefined,
          autosave?AbortSignal.timeout(15000):undefined).catch(()=>null);
        const draft=latest?.draft;
        if (draft?.id!==id || !Number.isSafeInteger(draft.revision) || draft.revision<=base ||
            draft.title!==title || draft.raw!==raw) throw error;
        // A background save needs only the exact private copy. It will
        // never use this revision to publish an edition.
        if (autosave) return {draft};
        // A committed save with a lost reply does not need to be repeated.
        if (uncertain(error) && !latest.published && draft.revision===base+1)
          return {draft,checkerVersions:latest.checkerVersions};
        // The intervening revision may already have been published. Allocate
        // a fresh one with the same conditional write, at most once.
        if (retry) return write(draft.revision,false);
        throw error;
      }
    }
    return saved(await write(revision,true));
  }

  // No account dialogs, new copies, publication credits or public broadcasts
  // during a background write. Only update the draft the user already owns.
  async function autosaveProof(id,revision,title,raw,certificates) {
    if (!id || !Number.isSafeInteger(revision) || revision<1) throw Error('Open a private draft first.');
    checkSourceSize(raw);
    const {draft,certificateCount}=await saveRevision(id,revision,title,raw,null,{autosave:true,certificates});
    if(certificateCount===false)draft.certificateCount=false;
    return draft;
  }
  function warnWhileSaving(event) {
    event.preventDefault();
    event.returnValue='';
  }
  async function save(editor, publish = false, chooseProject = false) {
    if (busy) return;
    busy = true;
    let savedDraftId, publishing = false, updating = false, savingForPublication = false;
    if (!publish) window.addEventListener('beforeunload',warnWhileSaving);
    const buttons = Array.from(document.querySelectorAll('#workspaceSave,#workspacePublish'));
    buttons.forEach(b => b.disabled = true);
    try {
      const checker=publish?publicationChecker(editor):null;
      let {user} = await api('session');
      if (!user) user = await promptPanel('Your workspace', (host, done) => accountForm(host, done));
      if (!user) return;
      let id = editor.getDraftId(), revision = editor.getRevision();
      const pick = !publish && (!id || chooseProject);
      let details = !publish && !pick ? {title:(editor.getCurrentTitle?.() ?? editor.getTitle().trim()) || editor.getDraftTitle()} :
        publish ? await reviewPublication(editor,user,checker.kernel) : await confirmSave(editor,user);
      if (!details) return;
      if (details.editCover) return editor.editCover();
      if (pick) {
        id = details.id || null;
        revision = details.revision || null;
      }
      // A search may finish while signing in, naming a new draft or
      // resolving a conflict. Only publication uses the reviewed snapshot.
      const raw = details.raw;
      updating = !!details.update;
      savingForPublication = publish;
      const write = async () => {
        const text = publish ? raw : await editor.getSource(details.title,true);
        if (!publish) checkSourceSize(text,user);
        return saveRevision(id,revision,details.title,text,
          publish ? details.continueFrom : editor.getPublicationId?.() || null,
          {forPublication:publish,certificates:editor.captureCertificates?.(text)});
      };
      let result;
      try { result = await write(); }
      catch (error) {
        if (error.status !== 409 || !id) throw error;
        const copy = await promptPanel('Draft versions differ', (host, done) => {
          host.className = 'cloud-form';
          host.innerHTML = markupTitle('Draft versions differ')+
            '<p>The workspace revision has changed since this copy was opened. Your edits are still here. The workspace copy will stay intact.</p>'+
            '<a class="cloud-text" href="../editor/?draft='+encodeURIComponent(id)+'" target="_blank" rel="noopener">Open workspace copy ↗</a>'+
            (publish ? '<p>Continue from a separate private draft to check the manuscript you reviewed and '+
              (updating?'update the selected edition.':'publish the selected version.')+'</p>' : '')+
            '<button class="cloud-submit">'+(publish?'Save a separate copy and continue':'Save a separate copy')+'</button>'+
            '<button class="cloud-text cloud-cancel">Cancel</button>';
          host.querySelector('.cloud-submit').onclick = () => done(true);
          host.querySelector('.cloud-cancel').onclick = () => done(false);
        });
        if (!copy) return;
        id = null;
        if (!publish) details.title = details.title.slice(0,88)+' (copy)';
        result = await write();
      }
      if (result.credited) notifyPublications();
      let draft = result.draft;
      if (publish&&(!draft?.id||(id&&draft.id!==id)||!Number.isSafeInteger(draft.revision)||
          (id?draft.revision<=revision:draft.revision!==1)||draft.title!==details.title||draft.raw!==raw))
        throw Error('The saved revision differs from the manuscript. Reopen it before publishing.');
      savedDraftId = draft.id;
      savingForPublication = false;
      function acceptDraft() {
        if (editor.setSavedDraft) editor.setSavedDraft(draft);
        else {
          // Allow a cached editor to finish its save during a site update.
          editor.setDraftId(draft.id);
          editor.setRevision(draft.revision);
          editor.setDraftTitle(draft.title);
        }
      }
      acceptDraft();
      if (!publish) {
        // Capture proofs committed during the request. Only one follow-up
        // write is allowed, conditional on the exact revision we just saved.
        if (editor.hasNewerChanges?.()) {
          id=draft.id;
          revision=draft.revision;
          details.title=editor.getCurrentTitle?.() || draft.title;
          try { result=await write(); }
          catch (error) {
            throw Error('Revision '+revision+' was saved. Newer changes are still in this tab. '+error.message);
          }
          draft=result.draft;
          acceptDraft();
          if (result.credited) notifyPublications();
        }
        if (editor.hasNewerChanges?.()) {
          // A dialog would hold the manual lock and prevent a long-running
          // search from saving its subsequent proofs until the author returns.
          if (editor.latestProofQueued?.()) {
            editor.notify('Revision '+draft.revision+' saved. New proofs are queued for automatic saving.');
            return;
          }
          await showMessage('Newer changes need saving','Revision '+draft.revision+
            ' was saved. The document changed again during the upload. Use Save to workspace again to keep those changes.');
          return;
        }
        if (result.credited?.sameManuscript && result.credited.adaGenerated)
          editor.published?.(result.credited,draft.id,draft.revision);
        editor.notify('Saved “'+draft.title+'” to your workspace · Revision '+draft.revision+
          (result.certificateCount===false?' · Proof certificates could not sync. Save again to retry.':
            result.certificateCount?' · '+result.certificateCount+' proof certificate'+(result.certificateCount===1?'':'s'):'')+
          (result.credited?' · Published proof credit updated':'')+
          (editor.searchRunning?.()?' · New proofs will save automatically.':''));
        return;
      }
      // Keep the initial save even after cancellation or a checker failure.
      // Only the proof-status header may change after the independent check.
      // Persist it conditionally so a concurrent edit cannot be overwritten.
      function sameRevision() {
        if (editor.getPublicationKernel()!==checker.kernel||editor.getDraftId()!==draft.id||editor.getRevision()!==draft.revision)
          throw Error('The draft changed during checking. Review the latest revision before publishing.');
      }
      checkRelease(checker,result.checkerVersions);
      const checked=await checkPublication(raw,editor,checker,async (stats,signal)=>{
        sameRevision();
        if (typeof editor.recordProofs!=='function')
          throw Error('Reload the editor to save proof results and publish this revision.');
        const updated=await editor.recordProofs(raw,stats,workspaceLimit(user));
        signal.throwIfAborted();
        sameRevision();
        if (updated===raw) {
          if (stats.reusedProofs!==stats.confirmed || result.certificateCount===false) {
            try { await editor.captureCertificates?.(raw)?.(draft); }
            catch { /* Optional private storage does not affect the checked result. */ }
          }
          return stats.sourceHash;
        }
        const manuscript=value=>value.replace(/^\/\/ @proofs v1 [^\r\n]*\r?\n/m,'');
        if (typeof updated!=='string'||manuscript(updated)!==manuscript(raw))
          throw Error('The draft changed during checking. Review the latest revision before publishing.');
        checkSourceSize(updated,user);
        const {draft:next,credited,checkerVersions}=await saveRevision(draft.id,draft.revision,draft.title,updated,null,
          {forPublication:true,certificates:editor.captureCertificates?.(updated)});
        if (credited) notifyPublications();
        sameRevision();
        if (next?.id!==draft.id||next.revision<=draft.revision||next.raw!==updated)
          throw Error('The saved proof results differ from this draft. Reopen it before publishing.');
        draft=next;
        editor.setRevision(next.revision);
        checkRelease(checker,checkerVersions);
        return sourceHash(updated);
      });
      const {stats:proofStats,prepared,python}=checked||{};
      if (!proofStats) {
        editor.notify((updating?'Update':'Publication')+(proofStats===null?' blocked.':' cancelled.')+' Your changes are still private.');
        return;
      }
      sameRevision();
      publishing=true;
      const path = updating ? 'publications/'+encodeURIComponent(details.continueFrom) : 'publications';
      let publication;
      try {
        ({publication}=await api(path,updating?'PUT':'POST',{
          draftId:draft.id,revision:draft.revision,proofStats,python,continueFrom:details.continueFrom,
          ...details.update
        }));
      } catch (error) {
        if (!uncertain(error)) throw error;
        // Never repeat a public write. Look up the exact revision checked
        // in this tab, even if a later private draft has since been saved.
        const receipt=await api('drafts/'+encodeURIComponent(draft.id)+'?receipt='+draft.revision).catch(()=>null);
        publication=receipt?.publication;
        if (!publication || publication.proofStats?.sourceHash!==proofStats.sourceHash ||
            publication.proofStats.version!==checker.version||
            (publication.kernel??publication.proofStats.kernel??'53')!==checker.kernel||
            (updating && publication.id!==details.continueFrom)) throw error;
      }
      // The edition is committed. An unavailable tab or a closed editor
      // must never turn a successful publication into a request to retry.
      notifyPublications();
      try { editor.published?.(publication,draft.id,draft.revision); }
      catch (error) { console.warn('Could not update the editor badge.',error); }
      if(prepared&&publication.ancestors?.length===prepared.items.length-1){
        const ids=[...publication.ancestors,publication.id];
        const items=prepared.items.map((item,i)=>({...item,publicationId:ids[i]}));
        void prepared.ready.then(context=>window.adaContexts?.remember(items,prepared.boolean,context,{kernel:checker.kernel}));
      }
      await showMessage(updating?'Updated':'Published', publication.title+' '+publication.version+
        (updating?' was updated at the same link. ':' is now available in the Lab. ')+
        'Checked with ada.py v'+checker.kernel+'. '+totals(publication.proofStats||proofStats)+'.',
        publicationCredit(publication,proofStats)+
        '<a class="cloud-text" target="_blank" rel="noopener" href="../publication.html?id='+encodeURIComponent(publication.id)+'">View published edition ↗</a>');
    } catch (error) {
      const reopen=savedDraftId && error instanceof CheckerLoadError;
      await showMessage(publishing?(updating?'Draft saved · Update unconfirmed':'Draft saved · Publication unconfirmed'):savedDraftId&&publish?'Draft saved · Still private':
        savingForPublication?'Workspace save unconfirmed':'Workspace',
        error.message+(savingForPublication?' Nothing was published. Keep this tab open and save a local .ada copy.':''),
        location.protocol === 'file:' ? '' : reopen ?
          '<a class="cloud-text" href="../editor/?draft='+encodeURIComponent(savedDraftId)+'&amp;refresh='+Date.now()+
          '" target="_blank" rel="noopener">Open saved draft in a new tab ↗</a>' :
          '<a class="cloud-text" href="../workspace.html" target="_blank" rel="noopener">Open workspace ↗</a>');
    } finally {
      if (!publish) window.removeEventListener('beforeunload',warnWhileSaving);
      busy = false;
      buttons.forEach(b => b.disabled = false);
    }
  }
  window.ADACloud = Object.freeze({api, accountForm, save, saveAs:editor=>save(editor,false,true),
    autosaveProof, rememberStructure, publish:editor=>save(editor,true)});
})();
