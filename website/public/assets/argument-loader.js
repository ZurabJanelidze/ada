// Read-only source adapter for the argument mapper. An edition's .ada file
// already contains its ordered prerequisites. Only the reverse direction
// (theories inheriting this one) needs additional public requests.
(() => {
  'use strict';

  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
  const text = value => typeof value === 'string' ? value.trim() : '';
  const normalize = raw => raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lineage = p => p.ancestors ?? p.parents ?? [];
  const equal = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
  const version = p => Number(String(p.version || '').replace(/^v/i, '')) || 0;

  async function request(path, signal) {
    signal?.throwIfAborted();
    const controller = new AbortController(), abort = () => controller.abort();
    const timer = setTimeout(abort, 30000);
    signal?.addEventListener('abort', abort, {once:true});
    try {
      const response = await fetch('/api/publications' + path, {
        signal:controller.signal, cache:'no-store', redirect:'error', headers:{Accept:'application/json'}
      });
      if (!response.ok) throw Error('The Lab could not load this publication request (' + response.status + ').');
      return await response.json();
    } catch (error) {
      signal?.throwIfAborted();
      if (controller.signal.aborted) throw Error('The Lab took too long to respond. Try again.');
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  async function catalogue({signal} = {}) {
    const {publications} = await request('?history=1', signal);
    if (!Array.isArray(publications)) throw Error('The list of publications is unavailable.');
    const seen = new Set(), rows = [];
    for (const p of publications) {
      if (!validId(p?.id) || seen.has(p.id) || !text(p.title) ||
          !Array.isArray(lineage(p)) || !lineage(p).every(validId)) continue;
      seen.add(p.id);
      rows.push({...p, title:p.title.trim(), latestId:validId(p.latestId) ? p.latestId : p.id});
    }
    return rows;
  }

  // Keep the editor's 64 MiB ceiling while streaming compressed snapshots.
  // A saved proof cache is irrelevant here and is never interpreted.
  async function unpack(header, signal) {
    if (Array.isArray(header)) return header;
    if (typeof header?.gzip !== 'string') throw Error('Unrecognised theory dependency data.');
    if (!globalThis.DecompressionStream) throw Error('This browser cannot open compressed dependencies.');
    const binary = atob(header.gzip), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const input = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'), {signal}).getReader();
    const decoder = new TextDecoder('utf-8', {fatal:true}), chunks = [];
    let size = 0;
    for (;;) {
      const {value, done} = await input.read();
      if (done) break;
      if ((size += value.length) > 64 * 1024 * 1024) {
        await input.cancel();
        throw Error('The uncompressed dependencies exceed 64 MiB.');
      }
      chunks.push(decoder.decode(value, {stream:true}));
    }
    chunks.push(decoder.decode());
    const items = JSON.parse(chunks.join(''));
    if (!Array.isArray(items)) throw Error('Invalid inherited theory list.');
    return items;
  }

  async function readFile(raw, signal) {
    signal?.throwIfAborted();
    if (typeof raw !== 'string') throw Error('No ADA source was supplied.');
    let source = normalize(raw);
    function take(prefix) {
      if (!source.startsWith(prefix)) return null;
      const end = source.indexOf('\n');
      if (end < 0) throw Error('Missing source after the ADA file header.');
      const data = source.slice(prefix.length, end);
      source = source.slice(end + 1);
      return data;
    }
    const boolean = source.startsWith('// @use ADA_Boolean\n');
    if (boolean) take('// @use ADA_Boolean');
    const header = take('// @imports ');
    const imports = header === null ? [] : await unpack(JSON.parse(header), signal);
    function optional(prefix) {
      try { return JSON.parse(take(prefix)); } catch { return null; }
    }
    const displays = optional('// @displays v1 '), cover = optional('// @cover v1 ');
    // Only abbreviated, written operations go to the private metric reader.
    // It replays them through the kernel. Cached verdicts are never read.
    const replayLines = optional('// @proofs v1 ')?.replayLines;
    const heading = source.match(/^ *(?:Theory|Argument|Extension)\b([^\n]*)/im);
    if (!heading && !/^ *(?:Axiom|Formulators?|Definition|Theorem|Lemma|Proposition|Corollary|Conjecture|Assume|Conclude)\b/im.test(source))
      throw Error('Choose an ADA theory or argument with a manuscript to map.');
    const name = heading?.[1].trim().replace(/^\d+\.?\s*/, '').replace(/^:\s*|\.$/g, '').replace(/^\((.+)\)$/, '$1');
    return {source, boolean, imports, displays, replayLines, title:text(cover?.title), heading:text(name)};
  }

  // A local filename or a draft's publication ID alone does not identify a
  // public theory. Compare manuscript bodies and the ordered chain locally.
  // Never transmit source, digests, aliases or IDs supplied by a local file.
  async function matchFile(file, editions, options, warnings) {
    if (!editions.length || file.boolean) return;
    if (!globalThis.crypto?.subtle) {
      warnings.push('This browser cannot match local files to their published inheritors.');
      return;
    }
    async function digest(source, displays) {
      if (displays?.groupedConjunction === true) source = '// @displays v1 {"groupedConjunction":true}\n' + source;
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
      options.signal?.throwIfAborted();
      return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
    }
    function match(candidates, hash, ids) {
      const hits = candidates.filter(p => p.manuscriptHash === hash && equal(lineage(p), ids) ||
        p.previousSources?.some(prior => prior.hashes.includes(hash) && equal(prior.ancestors, ids)));
      if (hits.length === 1) return hits[0];
      if (hits.length > 1) warnings.push('Several published editions match this file. Open a specific edition to see its inheritors.');
    }
    // Most drafts have changed. Skip hashing their (possibly large)
    // imported sources unless the draft body itself has a public match.
    const hash = await digest(file.source, file.displays);
    const candidates = editions.filter(p => (!options.publicationId || options.publicationId === p.id) &&
      (p.manuscriptHash === hash || p.previousSources?.some(prior => prior.hashes.includes(hash))));
    if (!candidates.length) return;
    const aliases = new Map(), families = new Map(editions.map(p => [p.id, p.latestId || p.id]));
    for (const item of file.imports) {
      if (!item?.inherited || item.python || item.branch || item.useBoolean ||
          typeof item.source !== 'string' || !Array.isArray(item.parents ?? [])) return;
      const parents = (item.parents || []).map(alias => aliases.get(alias));
      // The editor can rebind a shared prerequisite to another edition
      // within its publication history. Match the source against its own
      // history while retaining the aliases of this manuscript's binding.
      const original = item.boundAncestors ?? parents;
      if (!Array.isArray(original) || original.length !== parents.length ||
          original.some((id, i) => !families.has(id) || families.get(id) !== families.get(parents[i]))) return;
      const pool = item.publicationId ? editions.filter(p => p.id === item.publicationId) : editions;
      const p = match(pool, await digest(normalize(item.source), item.displays), original);
      if (!p || aliases.has(item.alias)) return;
      aliases.set(item.alias, p.id);
    }
    const ancestors = [...aliases.values()], found = match(candidates, hash, ancestors);
    // Previous snapshots of an in-place update keep their original pins.
    if (found) return {...found, ancestors};
  }

  function documents(file, edition, byId, options, warnings) {
    const list = [], aliases = new Map(), used = new Set([edition?.id]);
    const ancestry = new Map();
    const ids = edition && lineage(edition);
    if (edition?.ancestors && ids.length !== file.imports.length)
      warnings.push('The embedded prerequisites of ' + edition.title + ' differ from the catalogue.');
    function bind(doc, names) {
      const parents = names.map(name => aliases.get(name)).filter(Boolean);
      if (parents.length !== names.length) warnings.push('Some prerequisites of ' + doc.title + ' are unavailable.');
      // A file's ordered aliases include indirect imports needed by the
      // parser. Compute one-step links separately from the aliases actually
      // bound here. Older copies may only list each item's direct parents.
      const imports = parents.map(p => p.id);
      const indirect = new Set(imports.flatMap(id => ancestry.get(id)));
      const directParents = imports.filter(id => !indirect.has(id));
      ancestry.set(doc.id, [...new Set([...imports, ...indirect])]);
      return {...doc, imports, directParents, aliases:parents.map(p => p.alias),
        importNames:parents.map(p => p.names)};
    }
    for (const [i, item] of file.imports.entries()) {
      if (!item || typeof item.source !== 'string' || !text(item.alias) || aliases.has(item.alias) ||
          !Array.isArray(item.parents ?? [])) throw Error('Invalid or duplicate import in the ADA manuscript.');
      if (item.python) {
        warnings.push('Python extension ' + item.alias + ' is omitted from the argument map.');
        continue;
      }
      // Legacy files may lack publicationId. The publication API's ordered
      // ancestors array identifies those entries without a title lookup.
      const pin = item.publicationId ?? (ids?.length === file.imports.length ? ids[i] : undefined);
      if (edition?.ancestors && ids.length === file.imports.length && pin !== ids[i])
        throw Error('An embedded edition ID differs from its published dependency.');
      const id = validId(pin) && !used.has(pin) ? pin : (edition?.id || 'file') + ':import:' + i;
      used.add(id);
      const p = byId.get(id);
      const doc = bind({id, title:text(item.title) || p?.title || item.alias, version:p?.version,
        role:'import', source:normalize(item.source), boolean:!!item.useBoolean,
        displays:item.displays, replayLines:item.replayLines, branch:item.branch}, item.parents || []);
      // Older publications sometimes omit the nested aliases. Recover
      // hierarchy only from exact editions already bound in this file.
      // Do not change the parser's aliases or substitute a newer edition.
      if (edition && !item.parents?.length && !item.boundAncestors && Array.isArray(p?.parents)) {
        doc.directParents = p.parents.filter(parent => ancestry.has(parent) && parent !== id);
        ancestry.set(id, [...new Set(doc.directParents.flatMap(parent => [parent, ...ancestry.get(parent)]))]);
      }
      aliases.set(item.alias, {id, alias:item.alias, names:item.names || {}});
      list.push(doc);
    }
    const root = bind({id:edition?.id || 'file:root', title:text(options.title) || edition?.title ||
      file.title || file.heading || text(options.filename).replace(/\.ada$/i, '') || 'Untitled theory', version:edition?.version,
      source:file.source, boolean:file.boolean, displays:file.displays, replayLines:file.replayLines}, [...aliases.keys()]);
    return {root, imports:list};
  }

  // The history endpoint gives exact, flattened ancestor IDs. Older
  // catalogues with just direct parents need the reverse transitive closure.
  // Extensions do not confer inheritance. Keep one latest matching edition
  // per theory, plus any earlier editions actually pinned by a visible user.
  function descendants(root, byId) {
    const children = new Map(), reachable = new Set([root.id]), chosen = new Map();
    for (const p of byId.values()) {
      for (const id of lineage(p)) {
        if (p.ancestors && id !== root.id) continue;
        if (!children.has(id)) children.set(id, []);
        children.get(id).push(p);
      }
    }
    for (const id of reachable) {
      for (const p of children.get(id) || []) {
        if (reachable.has(p.id)) continue;
        reachable.add(p.id);
        const family = p.latestId || p.id;
        if (family === (root.latestId || root.id)) continue;
        const previous = chosen.get(family);
        if (!previous || p.id === family || version(p) > version(previous)) chosen.set(family, p);
      }
    }
    reachable.delete(root.id);
    return {targets:[...chosen.values()], reachable};
  }

  // An imported book may have users outside the original map. Explore
  // those from catalogue metadata only, keeping the actual bindings of
  // any manuscripts already loaded. Unmatched drafts stay self-contained.
  function theoryBranch(documents, editions, focusId, direction) {
    const users = direction === 'inheritors', byId = new Map();
    let pins;
    if (documents[0]?.id !== 'file:root') {
      for (const {id, title, version, latestId, parents, ancestors} of editions) {
        // Flattened ancestry constrains the exact editions on this path.
        // Only one-step parents establish a connection to the focus.
        if (users && id !== focusId && ancestors && !ancestors.includes(focusId)) continue;
        if (!users && id === focusId && ancestors) pins = new Set(ancestors);
        byId.set(id, {id, title, version, latestId, parents:parents ?? ancestors ?? []});
      }
    }
    for (const {id, title, version, directParents, imports} of documents) {
      if (id === focusId) pins = undefined;
      byId.set(id, {id, title, version, latestId:byId.get(id)?.latestId, parents:directParents ?? imports ?? []});
    }
    const focus = byId.get(focusId);
    if (!focus) return [];
    // Legacy lists and examples can include the entire import chain.
    for (const doc of byId.values()) {
      if (doc.parents.length < 2) continue;
      const indirect = new Set(doc.parents.flatMap(id => byId.get(id)?.parents ?? []));
      for (const id of indirect) for (const parent of byId.get(id)?.parents ?? []) indirect.add(parent);
      doc.parents = doc.parents.filter(id => !indirect.has(id));
    }
    const included = new Set([focusId]);
    if (users) {
      const {targets, reachable} = descendants(focus, byId);
      pins = reachable;
      for (const doc of documents) if (reachable.has(doc.id)) included.add(doc.id);
      for (const doc of targets) included.add(doc.id);
    }
    // Retain earlier editions pinned by visible consumers, including
    // shared intermediates, without adding their unrelated prerequisites.
    for (const id of included) for (const parent of byId.get(id).parents) {
      if (byId.has(parent) && (!pins || pins.has(parent))) included.add(parent);
    }
    return [...included].map(id => {
      const {title, version, parents} = byId.get(id);
      return {id, title, version, directParents:parents.filter(parent => included.has(parent))};
    });
  }

  async function fetchEdition(id, byId, options, warnings) {
    if (!validId(id)) throw Error('Invalid publication link.');
    const {publication:p} = await request('/' + id, options.signal);
    if (p?.id !== id || !text(p.title) || typeof p.raw !== 'string') throw Error('This edition is unavailable.');
    const edition = {...byId.get(id), id, title:p.title};
    for (const key of ['version','latestId','ancestors','parents']) if (p[key] != null) edition[key] = p[key];
    const file = await readFile(p.raw, options.signal);
    const pack = documents(file, edition, byId, {}, warnings);
    // Publication metadata carries the direct IDs even for legacy files
    // missing the per-item ancestry. Local and rebound copies instead keep
    // the exact bindings calculated above, independent of newer editions.
    if (Array.isArray(edition.parents) && edition.parents.length) {
      const direct = new Set(edition.parents.filter(validId));
      const matches = pack.root.directParents.filter(id => direct.has(id));
      // If an intermediate source is absent, retain its ID for the
      // connectivity check. Never attach a grandchild to its grandparent.
      pack.root.directParents = matches.concat([...direct].filter(id => !pack.root.imports.includes(id)));
    }
    return {...pack, edition};
  }

  async function assemble(pack, byId, options, warnings) {
    const {signal, onProgress} = options;
    signal?.throwIfAborted();
    const {targets, reachable} = pack.edition ? descendants(pack.edition, byId) : {targets:[], reachable:new Set()};
    const docs = new Map([[pack.root.id, {...pack.root, role:'root'}]]);
    function addImports(items) {
      for (const item of items) {
        if (docs.has(item.id)) continue;
        docs.set(item.id, item);
      }
    }
    addImports(pack.imports);
    // Limit simultaneous downloads and decompression. Commit in catalogue
    // order for a stable layout, and prefer a full edition to a saved copy.
    for (let i = 0; i < targets.length; i += 3) {
      signal?.throwIfAborted();
      onProgress?.('Loading inheriting theories (' + i + ' of ' + targets.length + ')…');
      const batch = targets.slice(i, i + 3);
      const results = await Promise.allSettled(batch.map(p => fetchEdition(p.id, byId, options, warnings)));
      signal?.throwIfAborted();
      results.forEach((result, j) => {
        if (result.status === 'rejected') {
          warnings.push('Could not load ' + batch[j].title + '. ' + result.reason.message);
          return;
        }
        const {root, imports} = result.value;
        docs.set(root.id, {...root, role:'inheritor'});
        addImports(imports);
      });
    }
    // Only follow actual one-step links from the loaded edition. An
    // intermediate may have survived inside another publication even if
    // its request failed, or be rebound in that particular snapshot.
    const children = new Map();
    for (const doc of docs.values()) for (const parent of doc.directParents) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent).push(doc.id);
    }
    const connected = new Set([pack.root.id]);
    for (const id of connected) for (const child of children.get(id) || []) connected.add(child);
    // Keep each visible manuscript's complete citation context. A broken
    // inheritance chain cannot create a shortcut to the starting theory.
    const retained = new Set(connected);
    for (const id of retained) for (const parent of docs.get(id).imports) {
      if (docs.has(parent)) retained.add(parent);
    }
    for (const [id, doc] of docs) {
      if (id === pack.root.id) continue;
      if (reachable.has(id) && !connected.has(id))
        warnings.push('Could not connect ' + doc.title + ' to ' + pack.root.title + ' through its direct parents.');
      if (!retained.has(id)) docs.delete(id);
      else doc.role = connected.has(id) ? 'inheritor' : 'import';
    }
    return {documents:[...docs.values()], warnings:[...new Set(warnings)]};
  }

  async function published(id, editions = [], options = {}) {
    const byId = new Map(editions.map(p => [p.id, p])), warnings = [];
    options.onProgress?.('Opening published theory…');
    const pack = await fetchEdition(id, byId, options, warnings);
    return assemble(pack, byId, options, warnings);
  }

  async function local(raw, editions = [], options = {}) {
    const byId = new Map(editions.map(p => [p.id, p])), warnings = [];
    options.onProgress?.('Reading the manuscript…');
    const file = await readFile(raw, options.signal);
    const edition = await matchFile(file, editions, options, warnings);
    const pack = documents(file, edition, byId, options, warnings);
    return assemble({...pack, edition}, byId, options, warnings);
  }

  globalThis.ADAArgumentLoader = {catalogue, published, local, theoryBranch, unpack, readFile};
})();
