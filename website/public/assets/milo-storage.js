// Only guest models may enter browser storage. Account revisions are opaque
// and must accompany every change to the account that issued them.
globalThis.adaMiloStorage = (() => {
  'use strict';
  const url = '/api/milo', channelName = 'ada-milo-changes', limit = 1500000;
  const stale = 'Milo changed in another tab or session. Reload the page before trying again.';
  const signedOut = 'You are signed out. Sign in again before changing Milo.';
  const malformed = 'The Lab returned an invalid Milo record. Please reload the page.';
  const failure = (message, status) => Object.assign(new Error(message), {status});

  // Validate the serialized copy too. The inference validator checks the
  // counts but deliberately ignores extra metadata. No other fields belong
  // in an upload, including text from the proof being worked on.
  const only = (value, names) => Object.keys(value).every(k => names.includes(k));
  const scores = test => test === null || only(test, ['size','hits','baseline']);
  function checked(value) {
    const raw = JSON.stringify(value);
    if (!raw || raw.length > limit) throw Error('The Milo model is missing or too large.');
    const m = JSON.parse(raw);
    if (!adaMilo.valid(m) || !only(m, ['version','trainedAt','proofs','editions','skipped','failed',
        'strategies','paired','pairs','validation','rows','theorems']) ||
        typeof m.trainedAt !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(m.trainedAt) ||
        !scores(m.validation) || !m.pairs.every(p => only(p,['first','second','count'])) ||
        (m.theorems && (!only(m.theorems,['edges','proofs','editions','rows','overlap','validation']) ||
          !scores(m.theorems.validation)))) {
      throw Error('The Milo model is invalid. Train Milo again.');
    }
    return m;
  }

  const token = value => typeof value === 'string' && value.length > 0;
  async function request(method, data, signal) {
    const reading = method === 'GET';
    const here = globalThis.location;
    const preview = !here || ['localhost','127.0.0.1','[::1]'].includes(here.hostname);
    if (reading && (here?.protocol === 'file:' || typeof fetch !== 'function')) return null;
    const options = {method, credentials:'same-origin', cache:'no-store', signal};
    if (!reading) {
      options.headers = {'Content-Type':'application/json'};
      options.body = JSON.stringify(data);
    }
    let response;
    try { response = await fetch(url, options); }
    catch (error) {
      if (signal?.aborted || error.name === 'AbortError') throw error;
      if (reading && preview) return null;
      throw Error('Could not reach the Lab to '+(reading ? 'load' : 'update')+' Milo. Please retry.');
    }
    if (reading && preview && (response.status === 404 ||
        response.headers?.get('content-type')?.includes('text/html'))) return null;
    if (response.status === 409) throw failure(stale,409);
    if (response.status === 401 || response.status === 403) throw failure(signedOut,response.status);
    if (!response.ok) throw failure('The Lab could not '+(reading ? 'load' : 'update')+
      ' Milo for this account. Please retry.',response.status);
    if (Number(response.headers?.get('content-length')) > limit+512) throw Error(malformed);
    let result;
    try { result = await response.json(); }
    catch (error) {
      if (signal?.aborted || error.name === 'AbortError') throw error;
      throw Error(malformed);
    }
    if (reading && result?.owner === null && result.revision === null && result.model === null) return null;
    if (!reading && result?.owner === null) throw failure(signedOut,401);
    if (!reading && result?.owner !== data.owner) throw failure(stale,409);
    if (!token(result?.owner) || !(result.revision === null || token(result.revision)) ||
        (method === 'PUT' && !result.revision)) {
      throw Error(malformed);
    }
    const model = reading ? (result.model === null ? null : checked(result.model)) : data.model ?? null;
    return {owner:result.owner, revision:result.revision, model, location:'account'};
  }

  // A committed fallback supersedes the legacy key. A null record marks a
  // deletion when browser permissions prevented clearing that key.
  function database(action, value, signal) {
    return new Promise((resolve,reject) => {
      const open = indexedDB.open('ada-milo',1);
      open.onupgradeneeded = () => open.result.createObjectStore('guest');
      open.onerror = open.onblocked = () => {
        // A blocked upgrade can still complete after the caller has retried.
        open.onsuccess = () => open.result.close();
        reject(Error('Milo browser storage is unavailable.'));
      };
      open.onsuccess = () => {
        const db = open.result;
        try {
          signal?.throwIfAborted();
          const tx = db.transaction('guest',action === 'get' ? 'readonly' : 'readwrite');
          const store = tx.objectStore('guest');
          const op = action === 'put' ? store.put(value,adaMilo.key) : store[action](adaMilo.key);
          const cancel = () => tx.abort();
          signal?.addEventListener('abort',cancel,{once:true});
          tx.oncomplete = tx.onabort = event => {
            signal?.removeEventListener('abort',cancel);
            if (event.type === 'abort') reject(tx.error);
            else resolve(op.result);
          };
        } catch (error) { reject(error); }
        finally { db.close(); }
      };
    });
  }

  const guest = model => ({owner:null, revision:model?.trainedAt ?? null, model,
    location:model ? 'browser' : 'none'});
  async function browser() {
    const record = await database('get').catch(() => undefined);
    if (record === undefined) return {snapshot:guest(adaMilo.load()), fallback:false};
    let model = null;
    try { if (record !== null) model = checked(record); } catch {}
    return {snapshot:guest(model), fallback:true};
  }

  async function load() {
    return await request('GET') || (await browser()).snapshot;
  }

  async function updateGuest(previous, model, signal) {
    const {snapshot,fallback} = await browser();
    signal?.throwIfAborted();
    if (snapshot.revision !== previous.revision ||
        JSON.stringify(snapshot.model) !== JSON.stringify(previous.model)) throw failure(stale,409);
    try {
      if (!model) {
        let cleared = false;
        try { adaMilo.clear(); cleared = true; } catch {}
        if (!cleared || fallback) await database(cleared ? 'delete' : 'put',null);
      } else {
        // Continue in IndexedDB after a quota failure so that retraining
        // cannot leave two competing models when localStorage recovers.
        if (!fallback) {
          try {
            localStorage.setItem(adaMilo.key,JSON.stringify(model));
            return guest(model);
          } catch {}
        }
        await database('put',model,signal);
        try { adaMilo.clear(); } catch {}
      }
    } catch {
      signal?.throwIfAborted();
      throw Error('Milo could not change the browser model. Check available space and site permissions.');
    }
    return guest(model);
  }

  let changes, sessions;
  const listeners = new Set();
  function notify() {
    for (const fn of listeners) fn();
  }
  function storage(event) {
    if (event.key === adaMilo.key || event.key === null) notify();
  }
  function subscribe(callback) {
    if (!listeners.size) {
      globalThis.addEventListener?.('storage',storage);
      globalThis.addEventListener?.('ada:signed-out',notify);
      globalThis.addEventListener?.('ada:signed-in',notify);
      try {
        changes = new BroadcastChannel(channelName);
        sessions = new BroadcastChannel('ada-library-session');
        changes.onmessage = sessions.onmessage = notify;
      } catch {}
    }
    listeners.add(callback);
    return () => {
      if (!listeners.delete(callback) || listeners.size) return;
      globalThis.removeEventListener?.('storage',storage);
      globalThis.removeEventListener?.('ada:signed-out',notify);
      globalThis.removeEventListener?.('ada:signed-in',notify);
      changes?.close();
      sessions?.close();
      changes = sessions = undefined;
    };
  }

  async function update(snapshot, model, signal) {
    signal?.throwIfAborted();
    const {owner,revision} = snapshot;
    let result;
    if (owner === null) {
      if (await request('GET',undefined,signal)) throw failure(stale,409);
      const write = () => updateGuest(snapshot,model,signal);
      result = await (globalThis.navigator?.locks ? navigator.locks.request(channelName,write) : write());
    } else {
      if (!token(owner) || !(revision === null || token(revision))) throw failure(stale,409);
      result = model ? await request('PUT',{owner,revision,model},signal)
                     : await request('DELETE',{owner,revision});
    }
    try {
      const sender = changes || new BroadcastChannel(channelName);
      sender.postMessage('changed');
      if (!changes) sender.close();
    } catch {}
    return result;
  }
  async function save(snapshot, model, signal) {
    signal?.throwIfAborted();
    return update(snapshot,checked(model),signal);
  }
  return {load, save, remove:snapshot => update(snapshot,null), subscribe};
})();
