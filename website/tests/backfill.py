"""Exercise the offline proof report writer against the real D1 migration."""
import base64
import gzip
import hashlib
import json
from pathlib import Path
import random
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import backfill_editions as backfill
import check_editions


def edition(key, *ancestors):
    return {'id': key, 'publishedAt': '2026-12-19T01:02:03Z', 'ancestors': list(ancestors),
            'raw': 'Theory ' + key}


def catalogue(*entries):
    def read(path):
        if path == '?history=1':
            return {'publications': list(entries)}
        return {'publication': next(e for e in entries if e['id'] == path[1:])}
    return read


class BackfillTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(':memory:')
        self.addCleanup(self.db.close)
        self.db.execute('CREATE TABLE publications (id TEXT PRIMARY KEY, published_at TEXT, '
                        'ancestors TEXT, proof_stats TEXT)')
        self.db.executescript((ROOT / 'migrations/0004_publication_contexts.sql').read_text())
        self.base = edition('base')
        self.child = edition('child', 'base')
        self.books = [self.child, self.base]
        self.db.executemany('INSERT INTO publications VALUES (?,?,?,NULL)', [
            (e['id'], e['publishedAt'], json.dumps(e['ancestors'])) for e in self.books])
        data = random.Random(0).getrandbits(70_000 * 8).to_bytes(70_000, 'big')
        self.snapshot = {'planHash': 'a' * 64, 'gzip': base64.b64encode(gzip.compress(data)).decode()}
        build = patch.object(backfill, 'version', return_value='b' * 64)
        build.start()
        self.addCleanup(build.stop)

    def test_revised_public_download_cannot_replace_a_checked_hash(self):
        self.base['coverRevision'] = 1
        with self.assertRaisesRegex(ValueError, 'original D1 snapshots'):
            list(backfill.updates(catalogue(self.base)))

    def test_manual_backfill_never_checks_other_kernels(self):
        with patch.object(backfill, 'check') as check:
            for kernel in ('54', '55', '56', '57', '58', '59', '60', 53, None):
                entry = dict(self.base, proofStats={'kernel': kernel})
                self.assertEqual(list(backfill.updates(catalogue(entry))), [])
                for python_only in (False, True):
                    with self.assertRaisesRegex(ValueError, 'kernel 53'):
                        list(backfill.updates(catalogue(entry), force=True,
                                              emit_python=self.fail, python_only=python_only))
            # A concurrent publication can change between the two reads.
            def read(path):
                if path == '?history=1':
                    return {'publications': [self.base]}
                return {'publication': dict(self.base, proofStats={'kernel': '55'})}
            with self.assertRaisesRegex(ValueError, 'kernel 53'):
                list(backfill.updates(read))
            check.assert_not_called()

    def test_same_source_kernel_switch_blocks_stale_sql_and_keeps_certificates(self):
        entry = dict(self.base, proofStats={'kernel': '53'})
        result = {'axioms': 0, 'theorems': 0, 'confirmed': 0, 'stamps': [],
                  'complete': True, 'context': self.snapshot}
        with patch.object(backfill, 'check', return_value=result):
            sql = ''.join(backfill.updates(catalogue(entry)))
        self.db.executescript(sql)
        query = "SELECT proof_stats FROM publications WHERE id='base'"
        stats = json.loads(self.db.execute(query).fetchone()[0])
        self.assertEqual(stats['kernel'], '53')
        for kernel in ('54', '55', '57', '58', '59', '60'):
            state = {'adaProofs': ['1.1'], 'adaStrategies': {'1.1': {'engine': 'Leo'}}}
            report = json.dumps(dict(stats, kernel=kernel, version='d'*64, editionState=state))
            self.db.execute("UPDATE publications SET proof_stats=? WHERE id='base'", (report,))
            self.db.execute("UPDATE publication_contexts SET checker_version=?", ('d'*64,))
            contexts = self.db.execute('SELECT * FROM publication_contexts').fetchall()
            self.assertTrue(contexts)
            self.db.executescript(sql)
            self.assertEqual(self.db.execute(query).fetchone()[0], report)
            self.assertEqual(self.db.execute('SELECT * FROM publication_contexts').fetchall(), contexts)

    def test_catalogue_kernel_label_does_not_retag_older_reports(self):
        result = {'axioms': 0, 'theorems': 0, 'confirmed': 0, 'stamps': [],
                  'complete': True, 'context': self.snapshot}
        for kernel, stats in ((None, None), ('53', {'version': 'old'})):
            entry = dict(self.base, kernel=kernel, proofStats=stats)
            with patch.object(backfill, 'check', return_value=result) as check:
                self.db.executescript(''.join(backfill.updates(catalogue(entry))))
                check.assert_called_once()
            row = self.db.execute("SELECT proof_stats FROM publications WHERE id='base'").fetchone()
            self.assertNotIn('kernel', json.loads(row[0]))

    def test_backfill_rejects_wrong_kernel_replay_before_writing_output(self):
        result = {'axioms': 0, 'theorems': 0, 'confirmed': 0, 'stamps': [], 'complete': True,
                  'python': {'kernel': '55', 'bodies': ['different'], 'boolean': False}}
        with patch.object(backfill, 'check', return_value=result):
            with self.assertRaisesRegex(ValueError, 'Unexpected kernel'):
                list(backfill.updates(catalogue(self.base), emit_python=self.fail, python_only=True))

    def test_recheck_preserves_credits_and_cannot_overwrite_an_update(self):
        original = hashlib.sha256(self.base['raw'].encode()).hexdigest()
        state = {'adaProofs': ['1.1'], 'previousSources': [{'ancestors': [], 'hashes': ['c' * 64]}]}
        record = {'sourceHash': original, 'editionState': state}
        self.db.execute("UPDATE publications SET proof_stats=? WHERE id='base'", (json.dumps(record),))
        result = {'axioms': 1, 'theorems': 1, 'confirmed': 1, 'stamps': ['1.1'],
                  'complete': True, 'context': self.snapshot}
        with patch.object(backfill, 'check', return_value=result):
            statements = list(backfill.updates(catalogue(self.base)))
        for statement in statements:
            self.db.execute(statement)
        query = "SELECT proof_stats FROM publications WHERE id='base'"
        checked = json.loads(self.db.execute(query).fetchone()[0])
        self.assertTrue(checked['complete'])
        self.assertEqual(checked['editionState'], state)

        # Same ID and publication date, different source since the offline check.
        latest = json.dumps(dict(record, sourceHash='d' * 64))
        self.db.execute("UPDATE publications SET proof_stats=? WHERE id='base'", (latest,))
        self.db.execute("DELETE FROM publication_contexts")
        for statement in statements:
            self.db.execute(statement)
        self.assertEqual(self.db.execute(query).fetchone()[0], latest)
        self.assertEqual(self.db.execute("SELECT count(*) FROM publication_contexts").fetchone()[0], 0)

    def test_only_completed_editions_can_supply_a_context(self):
        def check(raw, ancestors, *, produce_context, contexts, produce_python):
            self.assertTrue(produce_context)
            self.assertFalse(produce_python)
            # The parent contains no proofs. The child has an invalid proof,
            # so even a context mistakenly returned by the checker is dropped.
            self.assertEqual(contexts, [dict(self.snapshot, length=1)] if ancestors else [])
            return {'axioms': 1, 'theorems': len(ancestors), 'confirmed': 0, 'stamps': [],
                    'complete': not ancestors, 'context': self.snapshot}
        with patch.object(backfill, 'check', side_effect=check):
            for statement in backfill.updates(catalogue(*self.books)):
                self.assertLess(len(statement.encode()), 100_000)
                self.db.execute(statement)
        stats = {key: json.loads(value) for key, value in
                 self.db.execute('SELECT id, proof_stats FROM publications')}
        self.assertTrue(stats['base']['complete'])
        self.assertNotIn('pythonImports', stats['base'])
        self.assertFalse(stats['child']['complete'])
        self.assertNotIn('contextHash', stats['child'])
        chunks = self.db.execute('SELECT publication_id,part,parts,gzip FROM publication_contexts '
                                 'ORDER BY part').fetchall()
        self.assertEqual([row[:3] for row in chunks], [('base', 0, 2), ('base', 1, 2)])
        data = ''.join(row[3] for row in chunks)
        self.assertEqual(data, self.snapshot['gzip'])
        self.assertEqual(stats['base']['contextHash'], hashlib.sha256(data.encode()).hexdigest())

    def test_stale_or_misplaced_parents_are_ignored(self):
        result = {'axioms': 0, 'theorems': 1, 'confirmed': 0, 'stamps': [], 'complete': False}
        parent = dict(self.snapshot, version=backfill.version(), id='base', ancestors=[], provenance='library')
        self.child['context'] = parent  # Untrusted catalogue input.
        for candidate in (None, dict(parent, id='other'), dict(parent, version='old'),
                          dict(parent, kernel='54'), dict(parent, kernel='55'), dict(parent, kernel='57'), dict(parent, kernel='58'), dict(parent, kernel='59'), dict(parent, kernel='60'),
                          dict(parent, provenance='publisher'), dict(parent, ancestors=['other']), parent):
            with patch.object(backfill, 'check', return_value=result) as check:
                list(backfill.updates(catalogue(self.child), certified=candidate))
                self.assertEqual(check.call_args.kwargs['contexts'],
                                 [dict(self.snapshot, length=1)] if candidate is parent else [])

    def test_replay_must_include_all_bodies_even_when_reusing_a_context(self):
        bodies = ['base', 'child', 'main']
        replay = {'boolean': False, 'bodies': bodies}
        contexts = [dict(self.snapshot, length=1)]

        def validate(items, reused=1, available=contexts):
            return check_editions.python_replay({'reusedImports': reused, 'python': dict(replay, bodies=items)},
                                                ['base', 'child'], available)
        self.assertEqual(validate(bodies), replay)
        self.assertIsNone(validate(bodies, available=[]))
        self.assertIsNone(validate(bodies, reused=2))
        self.assertEqual(validate(bodies, reused=0), replay)
        for invalid in ([None, 'child', 'main'], ['base', None, 'main'], ['base', 'child'],
                        ['base', 'child', None], ['base', 'child', '  '],
                        ['base', 'child', {}], ['base', 'child', 'bad\x00data']):
            self.assertIsNone(validate(invalid))

    def test_replay_is_separate_from_proof_stats_and_sql(self):
        parent = dict(self.snapshot, version=backfill.version(), id='base', ancestors=[], provenance='library')
        replay = {'bodies': ['imported_1 = ada.argument()', '# Checked π\ntheory.assume("α")'], 'boolean': False}
        result = {'axioms': 1, 'theorems': 0, 'confirmed': 0, 'stamps': [], 'complete': True,
                  'python': replay, 'context': self.snapshot}
        with tempfile.TemporaryDirectory() as folder:
            sql, data = Path(folder) / 'updates.sql', Path(folder) / 'replay.json'
            for python_only in (False, True):
                with patch.object(backfill, 'check', return_value=result) as check:
                    backfill.write_updates(catalogue(self.child), sql, force=True, certified=parent,
                                           python_output=data, python_only=python_only)
                check.assert_called_once_with(self.child['raw'], ['base'], produce_context=not python_only,
                                              contexts=[dict(self.snapshot, length=1)], produce_python=True)
                self.assertEqual(json.loads(data.read_text()), replay)
                if python_only:
                    self.assertEqual(sql.read_bytes(), b'')
                else:
                    self.db.executescript(sql.read_text())
                    row = self.db.execute("SELECT proof_stats FROM publications WHERE id='child'").fetchone()
                    self.assertNotIn('python', json.loads(row[0]))
                    self.assertEqual(json.loads(row[0])['pythonImports'], 1)
                    self.assertNotIn('theory.assume', sql.read_text())

    def test_incomplete_edition_never_writes_a_replay(self):
        result = {'axioms': 0, 'theorems': 1, 'confirmed': 0, 'stamps': [], 'complete': False,
                  'python': {'bodies': ['stale'], 'boolean': True}}
        with tempfile.TemporaryDirectory() as folder, patch.object(backfill, 'check', return_value=result):
            sql, data = Path(folder) / 'updates.sql', Path(folder) / 'replay.json'
            backfill.write_updates(catalogue(self.base), sql, python_output=data)
            self.assertIsNone(json.loads(data.read_text()))
            self.assertIn('"complete":false', sql.read_text())
            self.assertNotIn('pythonImports', sql.read_text())
            self.assertNotIn('stale', sql.read_text())
            with self.assertRaisesRegex(ValueError, 'requires --python-output'):
                backfill.write_updates(catalogue(self.base), sql, python_only=True)
            with self.assertRaisesRegex(ValueError, 'must differ'):
                backfill.write_updates(catalogue(self.base), sql, python_output=sql)


if __name__ == '__main__':
    unittest.main()
