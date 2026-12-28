/* Inheritance and citation arrows run from a prerequisite to its users.
   An extension arrow runs back from the new work to the earlier theory. */
(() => {
  'use strict';

  // Remove shortcuts in inheritance only. Edition aliases can introduce
  // cycles, so keep the links in a cycle for the existing list fallback.
  window.adaMapHierarchy = books => {
    const parents=new Map(books.map(t=>[t.slug,t.parentIds]));
    const cache=new Map();
    function ancestors(id) {
      if (!cache.has(id)) {
        const reached=new Set(parents.get(id));
        for (const p of reached) for (const next of parents.get(p)||[]) reached.add(next);
        cache.set(id,reached);
      }
      return cache.get(id);
    }
    return books.map(t=>{
      const ids=t.parentIds;
      if (ids.length<2 || ancestors(t.slug).has(t.slug)) return t;
      const direct=ids.filter(id=>!ids.some(other=>other!==id &&
        ancestors(other).has(id) && !ancestors(id).has(other)));
      return direct.length===ids.length?t:{...t,parentIds:direct};
    });
  };

  // Project the catalogue onto the editions in view. Keep ancestorIds as
  // published so the section reader can still identify the exact citation.
  window.adaMapProjection = (all, aliases, members=null, includePrerequisites=false) => {
    const latest = id => aliases.get(id) || id;
    const links = (ids,slug) => [...new Set(ids.map(latest))].filter(id=>id!==slug);
    // Reduce before filtering. Omitting an intermediate from a library
    // must not turn an indirect relationship into a direct arrow.
    const projected = window.adaMapHierarchy(all.map(t=>({...t, parentIds:links(t.parentIds,t.slug),
      extends:links(t.extends||[],t.slug)})));
    let books=projected, outside=0;
    if (members) {
      const selected=new Set(members.map(latest)), closure=new Set(selected);
      const byId=new Map(projected.map(t=>[t.slug,t]));
      // Walk only inheritance. An extension is a citation, never a prerequisite.
      for (const id of closure) for (const parent of byId.get(id)?.parentIds||[])
        if (byId.has(parent)) closure.add(parent);
      outside=closure.size-selected.size;
      const visible=includePrerequisites?closure:selected;
      const shown=id=>visible.has(id);
      books=projected.filter(t=>shown(t.slug)).map(t=>({...t,
        outsideLibrary:!selected.has(t.slug),
        parentIds:t.parentIds.filter(shown), extends:t.extends.filter(shown)}));
    }
    const visible=new Set(books.map(t=>t.slug));
    const hasPins=all.some(t=>visible.has(t.slug)&&t.parentIds.some(id=>aliases.has(id)&&visible.has(latest(id))));
    return {books, outside, hasPins};
  };

  // A layout preference only. Keep the two relations separate so that
  // extensions cannot create a dependency cycle or change edition pinning.
  window.adaMapLayers = (books, {spatial=false, extensions=true}={}) => {
    const visible = new Set(books.map(t => t.slug)), layers = [], order = new Map();
    const placed = id => !visible.has(id) || order.has(id);
    const earlier = t => extensions ? t.extends || [] : [];
    const rank = t => {
      const above = [...new Set([...t.parentIds, ...earlier(t)])].filter(id => order.has(id));
      return above.reduce((sum,id) => sum + order.get(id), 0) / (above.length || 1);
    };
    let remaining = books;
    while (remaining.length) {
      const ready = remaining.filter(t => t.parentIds.every(placed));
      let row = ready.filter(t => earlier(t).every(placed));
      if (!row.length) {
        // Conflicting extension preferences cannot invalidate the diagram.
        // Only a cycle in ordinary inheritance requires the 2D list view.
        if (ready.length) row = [ready[0]];
        else if (spatial) row = [...remaining];
        else return null;
      }
      row.sort((a,b) => rank(a)-rank(b) || (spatial ? a.title.localeCompare(b.title) : 0));
      row.forEach((t,i) => order.set(t.slug, i-(row.length-1)/2));
      layers.push(row);
      remaining = remaining.filter(t => !order.has(t.slug));
    }
    return layers;
  };

  window.adaMapRoutes = (books, expanded, indexes, aliases = new Map()) => {
    const visible = new Set(books.map(t => t.slug));
    const visibleId = id => visible.has(id) ? id : aliases.get(id) || id;
    const open = new Set([...expanded].filter(id => visible.has(id) && indexes.get(id)?.sections.length));
    const section = (id, key) => id + ':' + key;
    const edges = new Map();
    function add(from, to, kind, via) {
      if (from === to) return;
      const key = from + '>' + to;
      const old = edges.get(key);
      if (old && (!old.via || (via && old.via.length <= via.length))) return;
      edges.set(key, via ? {from, to, kind, via} : {from, to, kind});
    }
    // Extensions always connect whole theories, including when both have
    // open sections. They never participate in a search for citation paths.
    const extensions = [];
    const result = () => [...edges.values(), ...extensions];
    for (const {slug, parentIds, extends: earlier = []} of books) {
      for (const id of new Set(earlier.map(visibleId))) {
        if (id !== slug && visible.has(id)) extensions.push({from:slug, to:id, kind:'extends'});
      }
      if (open.has(slug)) {
        for (const {from, to} of indexes.get(slug).local)
          add(section(slug, from), section(slug, to), 'local');
      } else {
        for (const id of parentIds)
          if (visible.has(id) && !open.has(id)) add(id, slug, 'inherit');
      }
    }
    if (!open.size) return result();

    // A collapsed label represents its whole series. A section, however,
    // belongs to one exact edition. Never reuse a stamp in a later edition.
    const starts = new Map();
    for (const {slug} of books) {
      const targetOpen = open.has(slug);
      for (const {fromEdition, fromStamp, to} of indexes.get(slug)?.external || []) {
        const source = visibleId(fromEdition);
        if (!visible.has(source) || source === slug) continue;
        const target = targetOpen ? section(slug, to) : slug;
        if (open.has(source)) {
          if (source !== fromEdition) continue;
          const owner = indexes.get(source).owners.get(fromStamp);
          if (owner != null) add(section(source, owner), target, 'cross');
        } else if (targetOpen) {
          add(source, target, 'cross');
          if (open.size > 1 && fromStamp) {
            if (!starts.has(target)) starts.set(target, []);
            starts.get(target).push({id:fromEdition, stamp:fromStamp, via:[]});
          }
        }
      }
    }

    // Even a theory that never cites a result from its parent may inherit
    // it. Keep the structural link in that case, also while data is pending.
    const connected = new Set();
    for (const e of edges.values()) {
      if (e.kind === 'cross') connected.add(e.from.split(':')[0] + '>' + e.to.split(':')[0]);
    }
    for (const {slug, parentIds} of books) {
      for (const id of parentIds)
        if (visible.has(id) && !connected.has(id + '>' + slug)) add(id, slug, 'inherit');
    }

    // Follow citations backwards, one item at a time. Two unrelated results
    // in the same middle section must never create a path between its neighbours.
    const incoming = new Map();
    function prerequisites(id) {
      if (incoming.has(id)) return incoming.get(id);
      const index = indexes.get(id), items = new Map();
      function link(to, source, stamp) {
        if (!to || !stamp) return;
        if (!items.has(to)) items.set(to, []);
        items.get(to).push({id:source, stamp});
      }
      for (const ref of index?.localUses || []) link(ref.toStamp, id, ref.fromStamp);
      for (const ref of index?.external || []) link(ref.toStamp, ref.fromEdition, ref.fromStamp);
      incoming.set(id, items);
      return items;
    }
    for (const [target, queue] of starts) {
      const seen = new Set();
      for (let i = 0; i < queue.length; i++) {
        const {id, stamp, via} = queue[i], key = id + ':' + stamp;
        if (seen.has(key)) continue;
        seen.add(key);
        if (open.has(id)) {
          const owner = indexes.get(id).owners.get(stamp);
          if (owner != null && !target.startsWith(id + ':')) add(section(id, owner), target, 'route', via);
          continue;
        }
        for (const ref of prerequisites(id).get(stamp) || []) {
          if (!visible.has(visibleId(ref.id))) continue;
          queue.push({...ref, via:ref.id === id ? via : [id, ...via]});
        }
      }
    }
    return result();
  };
})();
