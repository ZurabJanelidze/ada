// Reuse complete publication checks only. No part of a saved .ada file can
// supply a context. The proof worker still validates the exact import plan.
(() => {
  'use strict';
  const validId = id => typeof id==='string' && /^[a-z0-9_-]{1,64}$/.test(id);
  const validHash = hash => typeof hash==='string' && /^[a-f0-9]{64}$/.test(hash);
  function checker(kernel) {
    if (!['53','54','55','57','58','59','60','61','62','63','64','65'].includes(kernel)) return;
    return window.adaCheckerVersions?.[kernel] ?? (kernel==='53' ? window.adaCheckerVersion : undefined);
  }
  const validContext = data => validHash(data?.planHash) && typeof data.gzip==='string' &&
    data.gzip.length<=128*80000 && data.gzip.length%4===0 && /^H4sI[A-Za-z0-9+/]+={0,2}$/.test(data.gzip);
  async function digest(text) {
    const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
  }

  // Only contiguous, complete inherited theories can precede the live work.
  // Never send project text, private filenames or titles to the lookup API.
  async function identities(items) {
    const pending = [], seen = new Set();
    for (const item of items.slice(0,31)) {
      const id = item?.publicationId;
      if (item?.inherited!==true || item.python || item.branch!=null ||
          typeof item.source!=='string' || !item.source ||
          (id!=null && (!validId(id) || seen.has(id)))) break;
      if (id!=null) seen.add(id);
      const source = item.source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
      const boolean = !!item.useBoolean;
      const body = item.displays?.groupedConjunction===true ? '// @displays v1 {"groupedConjunction":true}\n'+source : source;
      pending.push(digest(body).then(manuscriptHash=>({id,manuscriptHash,boolean})));
    }
    return Promise.all(pending);
  }

  // A body-only reference must be resolved anew. A second edition with that
  // body may have appeared since we last checked this file.
  // Preserve the original v53 keys in memory and IndexedDB. Even when two
  // kernels have compatible statements, their Python histories can differ.
  const cacheKey = (kernel,version,chain) => chain.every(item=>item.id) &&
    JSON.stringify(kernel==='53' ? ['replay-v1',version,chain] : ['replay-v2',kernel,version,chain]);
  const memory = new Map();
  let database;
  async function storage(key,entry) {
    if (!window.indexedDB) return;
    database ||= new Promise(resolve=>{
      const open = indexedDB.open('ada-publication-contexts',1);
      open.onupgradeneeded = ()=>{
        const store = open.result.createObjectStore('contexts',{keyPath:'key'});
        store.createIndex('age','saved');
      };
      open.onsuccess = ()=>resolve(open.result);
      open.onerror = open.onblocked = ()=>resolve(null);
    });
    const db = await database;
    if (!db) return;
    return new Promise(resolve=>{
      const tx = db.transaction('contexts',entry?'readwrite':'readonly');
      const store = tx.objectStore('contexts');
      const request = entry ? store.put(entry) : store.get(key);
      tx.onabort = ()=>resolve();
      tx.oncomplete = ()=>resolve(request.result);
      if (entry) {
        // Bound the on-disk cache, including contexts from older checker builds.
        const keys = store.index('age').getAllKeys();
        keys.onsuccess = ()=>keys.result.slice(0,-12).forEach(k=>store.delete(k));
      }
    });
  }

  function keep(entry) {
    memory.set(entry.key,entry);
    if (memory.size>4) memory.delete(memory.keys().next().value);
  }
  async function save(key,{planHash,gzip},contextHash) {
    const entry = {key,planHash,gzip,contextHash,saved:Date.now()};
    keep(entry);
    // Private browsing, storage quotas and blocked database upgrades should
    // never delay a publication or prevent a normal proof check.
    let timer;
    const timeout = new Promise(done=>{timer=setTimeout(done,500)});
    await Promise.race([storage(key,entry).catch(()=>{}),timeout]);
    clearTimeout(timer);
  }
  async function load(key,forPython) {
    // A tab-local editor check may temporarily shadow a stored publication
    // context. Its statements are sufficient for editing only.
    if (memory.has(key) && (!forPython||memory.get(key).contextHash)) return memory.get(key);
    const entry = await storage(key).catch(()=>null);
    if (entry?.key===key && validContext(entry) && await digest(entry.gzip)===entry.contextHash) {
      keep(entry);
      return entry;
    }
  }

  // The only producers are the editor's search-free import verification
  // and a successful publication. Keep the former in this tab, since an
  // opened file can contain locally edited copies of public sources.
  async function remember(items,boolean,context,{sessionOnly=false,kernel='53'}={}) {
    const version = checker(kernel);
    if (!validHash(version) || !validContext(context) || !Array.isArray(items) ||
        (context.kernel===undefined?'53':context.kernel)!==kernel ||
        (context.version!==undefined && context.version!==version)) return;
    const {planHash,gzip} = context;
    try {
      const chain = await identities(items);
      if (chain.length!==items.length || chain.at(-1)?.boolean!==!!boolean) return;
      const key = cacheKey(kernel,version,chain);
      if (key && sessionOnly) keep({key,planHash,gzip});
      else if (key) await save(key,{planHash,gzip},await digest(gzip));
    } catch { /* Caching is optional. */ }
  }

  async function lookup(chain,kernel,version,signal) {
    const last = chain.at(-1);
    const path = last.id ? '/'+last.id : '?hash='+last.manuscriptHash;
    const response = await fetch('/api/contexts'+path,{
      signal,mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'
    });
    if (!response.ok) return;
    const {context:c} = await response.json();
    if (!validContext(c) || c.provenance!=='library' || c.version!==version ||
        (c.kernel===undefined?'53':c.kernel)!==kernel ||
        !validHash(c.sourceHash) || !validId(c.id) || (last.id && c.id!==last.id) ||
        c.manuscriptHash!==last.manuscriptHash || c.boolean!==last.boolean ||
        !Array.isArray(c.ancestors) || c.ancestors.length!==chain.length-1 ||
        !Array.isArray(c.ancestorBodies) || c.ancestorBodies.length!==c.ancestors.length ||
        c.ancestors.some((id,i)=>!validId(id) || (chain[i].id && chain[i].id!==id) ||
          c.ancestorBodies[i]?.manuscriptHash!==chain[i].manuscriptHash ||
          c.ancestorBodies[i].boolean!==chain[i].boolean) ||
        new Set([...c.ancestors,c.id]).size!==chain.length ||
        await digest(c.gzip)!==c.contextHash) return;
    return c;
  }

  async function resolve(items,boolean,{signal,forPython=false,kernel='53'}={}) {
    const version = checker(kernel);
    if (!validHash(version) || signal?.aborted || !Array.isArray(items) || !items.length) return [];
    const controller = new AbortController();
    const cancel = ()=>controller.abort();
    let best = [];
    const stopped = new Promise(done=>controller.signal.addEventListener('abort',
      ()=>done(signal?.aborted?[]:best),{once:true}));
    const timeout = setTimeout(cancel,4000);
    signal?.addEventListener('abort',cancel,{once:true});
    const result = ({planHash,gzip},length)=>[{planHash,gzip,length,...(kernel==='53'?{}:{kernel})}];
    async function search() {
      const chain = await identities(items);
      const missing = [];
      for (let n=chain.length; n>0 && !controller.signal.aborted; n--) {
        if (chain[n-1].boolean!==!!boolean) continue;
        const prefix = chain.slice(0,n);
        const key = cacheKey(kernel,version,prefix);
        const cached = key && await load(key,forPython);
        if (cached) {
          best = result(cached,n);
          break;
        }
        missing.push({prefix,key});
      }
      // Prefer the longest exact match. If the network stops responding,
      // even a shorter cached prefix can spare a substantial amount of work.
      if (location.protocol==='https:' || location.protocol==='http:') {
        for (const {prefix,key} of missing) {
          if (controller.signal.aborted) break;
          const context = await lookup(prefix,kernel,version,controller.signal);
          if (context && !controller.signal.aborted) {
            if (key) void save(key,context,context.contextHash);
            return result(context,prefix.length);
          }
        }
      }
      return best;
    }
    try { return await Promise.race([search(),stopped]); }
    catch { return signal?.aborted ? [] : best; }
    finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort',cancel);
    }
  }

  window.adaContexts = {resolve,remember};
})();
