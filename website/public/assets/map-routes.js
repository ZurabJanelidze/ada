/* Project edition-specific citations onto the visible theory and section nodes.
   All arrows run from a prerequisite to the material that uses it. */
(() => {
  'use strict';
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
    for (const {slug, parentIds} of books) {
      if (open.has(slug)) {
        for (const {from, to} of indexes.get(slug).local)
          add(section(slug, from), section(slug, to), 'local');
      } else {
        for (const id of parentIds)
          if (visible.has(id) && !open.has(id)) add(id, slug, 'inherit');
      }
    }
    if (!open.size) return [...edges.values()];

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
    return [...edges.values()];
  };
})();
