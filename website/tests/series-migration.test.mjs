import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';

const migrations = new URL('../migrations/', import.meta.url);
const sql = file => readFileSync(new URL(file, migrations), 'utf8');
const upgrade = sql('0007_publication_series.sql');
const first = '45596dfb-ce56-4929-b13f-dad1c3649c15';
const second = 'e3354fb1-f694-4f13-b398-bb5134264c3e';
const author = 'zurabjanelidze';

function setup(t, { earlier = true, later = true, laterAuthor = author } = {}) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('PRAGMA foreign_keys = ON');
  for (const file of readdirSync(migrations).filter(f => /^000[1-6]_.*\.sql$/.test(f)).sort()) {
    db.exec(sql(file));
  }
  for (const owner of [author, 'another']) {
    db.prepare("INSERT INTO accounts VALUES (?, ?, '', '', 1, 'now')").run('user-' + owner, owner);
  }
  function publish(id, draft, owner, time, title = 'Ordinals', parents = '["relations-v2"]') {
    db.prepare("INSERT INTO drafts VALUES (?, ?, ?, 'unpublished edits', 4, 'now')")
      .run(draft, 'user-' + owner, title);
    db.prepare(`INSERT INTO publications
      (id, draft_id, revision, edition, author, title, raw, manuscript_hash, use_boolean,
       parents, ancestors, summary, published_at, proof_stats)
      VALUES (?, ?, 3, 1, ?, ?, ?, 'hash', 0, ?, ?, 'abstract', ?, '{"confirmed":250}')`)
      .run(id, draft, owner, title, 'display settings for ' + id, parents, parents, time);
    db.prepare('INSERT INTO publication_covers(publication_id, revision, cover) VALUES (?, 2, ?)')
      .run(id, JSON.stringify({acknowledgements:'Credits for ' + id}));
    db.prepare(`INSERT INTO publication_contexts
      VALUES (?, 'checker', 'source', ?, 'plan', 'payload', 0, 1, 'context')`).run(id, parents);
  }
  if (earlier) publish(first, 'original', author, '2026-12-19T23:54:02.366Z');
  if (later) publish(second, 'copy', laterAuthor, '2026-12-20T00:15:13.768Z');
  publish('same-title', 'independent', author, '2026-12-20T00:30:00.000Z');
  publish('foreign', 'foreign-draft', 'another', '2026-12-20T00:40:00.000Z');
  if (earlier && later) publish('dependent', 'dependent-draft', author, 'later', 'Cardinals', JSON.stringify([first]));
  return db;
}

test('Ordinals upgrade preserves both snapshots, working drafts, pinned imports, checks and covers', t => {
  const db = setup(t);
  const rows = table => db.prepare('SELECT * FROM ' + table + ' ORDER BY rowid').all();
  const publications = rows('publications'), drafts = rows('drafts');
  const covers = rows('publication_covers'), contexts = rows('publication_contexts');
  db.exec(upgrade);
  for (const row of publications) {
    row.series_id = row.id === second ? 'original' : null;
    if (row.id === second) row.edition = 2;
  }
  for (const row of drafts) row.source_publication_id = null;
  assert.deepEqual(rows('publications'), publications);
  assert.deepEqual(rows('drafts'), drafts);
  assert.deepEqual(rows('publication_covers'), covers);
  assert.deepEqual(rows('publication_contexts'), contexts);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  // A separate draft can have its own v1, but cannot reuse either number in this history.
  const move = db.prepare("UPDATE publications SET series_id='original', edition=? WHERE id='same-title'");
  for (const n of [1, 2]) assert.throws(() => move.run(n), /UNIQUE constraint failed/);
  assert.equal(move.run(3).changes, 1);
});

test('Ordinals upgrade leaves an incomplete pair or another author’s edition alone', t => {
  for (const options of [{ earlier:false }, { later:false }, { laterAuthor:'another' }]) {
    const db = setup(t, options);
    db.exec(upgrade);
    assert.deepEqual(db.prepare('SELECT id FROM publications WHERE series_id IS NOT NULL OR edition<>1').all(), []);
  }
});

test('Ordinals upgrade does not renumber an unexpected later edition on either draft', t => {
  for (const draft of ['original', 'copy']) {
    const db = setup(t);
    db.prepare(`INSERT INTO publications
      (id, draft_id, revision, edition, author, title, raw, manuscript_hash, use_boolean,
       parents, ancestors, summary, published_at)
      SELECT 'later', draft_id, 4, 2, author, title, raw, manuscript_hash, use_boolean,
             parents, ancestors, summary, '2026-12-21' FROM publications WHERE draft_id=?`).run(draft);
    const editions = () => db.prepare('SELECT id, draft_id, edition FROM publications ORDER BY id').all();
    const before = editions();
    db.exec(upgrade);
    assert.deepEqual(editions(), before);
    assert.equal(db.prepare('SELECT COUNT(series_id) AS linked FROM publications').get().linked, 0);
  }
});
