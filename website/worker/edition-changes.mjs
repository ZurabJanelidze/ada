import { publicationStatements } from './declarations.mjs';

const labels = {
  notation: 'Formulators', definition: 'Axiom-Definition', introduce: 'Theorem-Definition',
  inherit: 'Inheritance', qed: 'Theory boundary'
};
function label(row) {
  const kind = labels[row.kind] || (row.kind ? row.kind[0].toUpperCase() + row.kind.slice(1) : 'Declaration');
  return row.stamp ? kind + ' ' + row.stamp : kind;
}
const publish = why => ({compatible:false, reason:why + ' Publish a new edition instead.'});
// When theory numbers are hidden, different chapters may legitimately
// start at 1. Within a chapter, no addition can take an existing number.
const displayKey = row => row.stamp.split('.')[0] + ':' + row.visible;

// The API validates the inherited publication IDs and proof report separately.
// A proof paragraph may grow by any number of lines. Compare the public
// declarations themselves and the numbers used to cite them, in source order.
export function editionChanges(before, after, scans) {
  const grouped = m => m.displays?.groupedConjunction === true;
  if (grouped(before) !== grouped(after)) {
    return publish('Changing how ∧ groups assertions can change the meaning of existing results.');
  }
  // Both manuscripts have a Theory heading. Its displayed number changes
  // as soon as the theory prefix is shown or hidden. This is conclusive
  // even without expanding the two inherited citation tables.
  const showTheory = m => m.displays?.showTheoryNumbers !== false;
  if (showTheory(before) !== showTheory(after)) {
    return publish('The draft ' + (showTheory(after) ? 'shows' : 'hides') +
      ' the theory number in citations. Existing results would be renumbered.');
  }
  // Covers and proof records often change without touching the text.
  // Skip parsing only when numbering and every citation input are equal.
  const identicalImports = (before.imports?.length || 0)===(after.imports?.length || 0) &&
    (before.imports || []).every((item,i)=>{
      const next=after.imports[i];
      return item.alias===next.alias && item.source===next.source && grouped(item)===grouped(next) &&
        (before.ancestors?.[i] ?? item.publicationId)===(after.ancestors?.[i] ?? next.publicationId);
    });
  if (before.body===after.body && identicalImports &&
      ['numberSections','numberSubsections','nestItemNumbers'].every(key=>
        !!before.displays?.[key]===!!after.displays?.[key])) return {compatible:true,reason:''};
  // Each inherited scan sees all aliases and the preceding notation. Share
  // its rows only across this pair of identical ordered import lists. Rebuild
  // the citation and address tables separately for the two manuscripts.
  const sharedImports = identicalImports && before.imports?.every((item,i)=>
    !!item.python===!!after.imports[i].python) ? [] : undefined;
  const read = m => publicationStatements(m.body, m.imports || [], m.displays, m.ancestors, scans, sharedImports);
  const previous = read(before), current = read(after);
  const stamps = new Set(previous.map(row => row.stamp));
  const numbers = new Set(previous.map(row => row.number));
  const visible = new Set(previous.filter(row => row.visible).map(displayKey));
  let i = 0;
  for (const next of current) {
    const old = previous[i];
    if (next.stamp && !stamps.has(next.stamp)) {
      // All declaration kinds may be added. Check the typed number too,
      // since the editor computes fresh canonical addresses independently.
      if (next.number !== next.stamp || numbers.has(next.number) ||
          (next.visible && visible.has(displayKey(next)))) {
        return publish(label(next) + ' was renumbered or uses a duplicate number.');
      }
      numbers.add(next.number);
      if (next.visible) visible.add(displayKey(next));
      continue;
    }
    // An additional chapter may introduce its own unnumbered boundaries.
    if ((next.kind === 'inherit' || next.kind === 'qed') && next.kind !== old?.kind) continue;
    if (!old) return publish('A new declaration has no number.');
    if (next.stamp !== old.stamp || next.number !== old.number) {
      return publish(label(old) + ' was removed or renumbered.');
    }
    if (next.visible !== old.visible) {
      return publish(label(old) + ' would be renumbered from ' + old.visible + ' to ' + next.visible + '.');
    }
    if (old.kind !== next.kind || old.claim !== next.claim ||
        (old.kind !== 'theory' && (old.text !== next.text || old.name !== next.name))) {
      return publish(label(old) + ' changed or was replaced.');
    }
    i++;
  }
  if (i !== previous.length) return publish(label(previous[i]) + ' was removed.');
  return {compatible:true, reason:''};
}
