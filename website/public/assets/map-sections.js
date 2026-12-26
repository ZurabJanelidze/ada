/* Project the publication reader's resolved citations onto manuscript sections.
 * All links point from the cited result to the result that uses it. */
(() => {
  'use strict';

  window.adaMapSections = function adaMapSections(model, ancestors = []) {
    const {rows, blocks, verification, external: references} = model;
    const {units, numbers, imports} = verification;
    const sections = [], owners = new Map(), byNumber = new Map();
    const local = [], localUses = [], external = [];
    const seenLocal = new Set(), seenUses = new Set(), seenExternal = new Set();

    // The label in the PDF can include display numbering. The source marker
    // gives the actual title. Two headings with equal titles are distinct.
    let current;
    function section(title) {
      current = {id:'s' + (sections.length + 1), title, stamp:''};
      sections.push(current);
    }
    for (const row of rows) {
      if (row.depth) continue; // Includes headings inside paragraph proofs.
      if (row.cmd === 'theory' || row.cmd === 'argument' ||
          row.cluster === 'Supercluster' ||
          /^ *#+\s+End\s+(?:Section|Cluster|Supercluster)[.:]?\s*$/i.test(row.line)) {
        current = null;
        continue;
      }
      if (row.cluster === 'Section') {
        const title = /^ *#+\s+(?:Section|Cluster)\s+\((.+)\)\s*:\s*$/i.exec(row.line)?.[1];
        section(title?.trim().replace(/\{\{(.+?)\}\}/g, '$1') || 'Untitled section');
        continue;
      }
      if (!row.stamp || row.cmd === 'proof' || row.cmd === 'prooflink') continue;
      if (!current) section(sections.length ? 'Other statements' : 'Overview');
      current.stamp ||= row.stamp;
      owners.set(row.stamp, current.id);
      byNumber.set(row.num, row.stamp);
    }

    // Map proof steps (including separate, explicitly attached arguments)
    // to their claim. Step numbers and printed item numbers are different.
    for (const unit of units) {
      if (owners.has(unit.stamp)) {
        for (const k of unit.at) byNumber.set(numbers[k], unit.stamp);
      }
    }
    function citeLocal(fromStamp, toStamp) {
      const from = owners.get(fromStamp), to = owners.get(toStamp);
      if (!from || !to || fromStamp === toStamp) return;
      const use = fromStamp + '/' + toStamp;
      if (seenUses.has(use)) return;
      seenUses.add(use);
      // Preserve even an intra-section step for exact paths through an
      // intermediate theory. Only the visible projection drops self-loops.
      localUses.push({fromStamp, toStamp});
      const pair = from + '/' + to;
      if (from !== to && !seenLocal.has(pair)) {
        seenLocal.add(pair);
        local.push({from, to});
      }
    }
    for (const unit of units) {
      for (const n of unit.refs) citeLocal(byNumber.get(n), unit.stamp);
    }

    // adaReadingModel binds each import to the server's edition ID in
    // ancestry order. Never infer provenance from titles or shared notation.
    const editions = new Map();
    imports.forEach((item, i) => {
      const id = ancestors[i] || item.publicationId;
      if (id) editions.set(item.publicationId || id, id);
    });
    for (const block of blocks) {
      if (block.kind !== 'paragraph' && block.kind !== 'proof') continue;
      const toStamp = byNumber.get(block.runs.find(run => byNumber.has(run.dest))?.dest);
      if (!toStamp) continue;
      for (const run of block.runs) {
        if (!run.link) continue;
        const ref = references[run.link];
        if (!ref?.stamp) {
          citeLocal(byNumber.get(run.link), toStamp);
          continue;
        }
        const fromEdition = editions.get(ref.id) || ref.id;
        if (!fromEdition) continue;
        const key = fromEdition + '/' + ref.stamp + '/' + toStamp;
        if (seenExternal.has(key)) continue;
        seenExternal.add(key);
        external.push({fromEdition, fromStamp:ref.stamp, to:owners.get(toStamp), toStamp});
      }
    }
    return {sections, owners, local, localUses, external};
  };
})();
