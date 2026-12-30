"""Exercise Saturated search through the editor's actual proposal and replay paths."""
from unittest import TestCase, main

from search_separation import ROOT, runtime, source


class SaturatedSearch(TestCase):
    engines = ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris')
    # T(P()) is uniform, yet P's slot is open. The goal Q(a) is saturated.
    prefix = ['Theory R', 'Formulators T(), P(), Q(), a', 'Axiom T(P())']
    indirect = prefix + ['Axiom T(P()) implies Q(a)']

    @classmethod
    def setUpClass(cls):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        cls.html = html

    def rows(self, editor, cache, lines, seconds=.5):
        editor.ada.notebook(printing=False, mode='console')
        numbers = list(map(str, range(1, len(lines) + 1)))
        return editor.run_document(lines, numbers, cache=cache, seconds=seconds)['rows']

    def test_switch_rechecks_direct_citations_and_preserves_engine_requirements(self):
        lines = self.prefix + ['Theorem T(P())', 'Prove @4']
        with runtime(self.html) as editor:
            for engine in self.engines:
                cache = editor.DocumentCache()
                cache.search_engine = engine
                cache.uniform_search = False
                for enabled in (False, True, False):
                    with self.subTest(engine=engine, enabled=enabled):
                        cache.saturated_search = enabled
                        row = self.rows(editor, cache, lines)[-1]
                        if enabled or engine in ('jake', 'iris'):
                            self.assertEqual(row['status'], 'miss')
                            self.assertIn('requires a saturated goal', row['message'])
                        else:
                            self.assertEqual(row['status'], 'ok')
                            self.assertTrue(row['saturation'])

    def test_all_engines_skip_unsaturated_cited_rules_but_keep_other_evidence(self):
        html = self.html.replace(source(self.html, 'ada-source'), source(self.html, 'ada-source-v57'), 1)
        with runtime(html) as editor:
            for engine in self.engines:
                with self.subTest(engine=engine):
                    cache = editor.DocumentCache()
                    cache.search_engine = engine
                    cache.uniform_search = False
                    cache.saturated_search = True
                    cache.standard_search = True
                    cache.strict_insertion = True
                    blocked = self.indirect + ['Theorem Q(a)', 'Prove @5']
                    row = self.rows(editor, cache, blocked)[-1]
                    self.assertEqual(row['status'], 'miss')
                    self.assertFalse(row.get('checkedSteps'))
                    allowed = self.indirect + ['Axiom P(a)', 'Axiom For all x, if P(x) then Q(x)',
                                               'Theorem Q(a)', 'Prove @7']
                    row = self.rows(editor, cache, allowed)[-1]
                    self.assertEqual(row['status'], 'ok', row.get('message'))
                    self.assertEqual(row['economy']['engine'], engine)
                    self.assertTrue(row['checkedSteps'])
                    self.assertFalse(row.get('saturation'))
                    self.assertTrue(row['standard'])
                    self.assertFalse(editor.ada.uniform_search_active())

    def test_parallel_recipe_is_rechecked_but_authored_proof_is_unaffected(self):
        lines = self.indirect + ['Theorem Q(a)', 'Prove @5']
        with runtime(self.html) as editor:
            # Uniform search alone permits this rule. Model a parallel proposal
            # found before the preference changed and handed back without time.
            proposal = self.rows(editor, editor.DocumentCache(), lines)[-1]
            self.assertTrue(proposal['saturation'])
            self.assertFalse(proposal.get('uniformity'))
            cache = editor.DocumentCache()
            cache.saturated_search = True
            cache.replay_lines = {'6': proposal['checkedSteps']}
            row = self.rows(editor, cache, lines, 0)[-1]
            self.assertEqual(row['status'], 'miss')
            self.assertFalse(row.get('checkedSteps'))
            cache.replay_lines = {}
            written = lines[:-1] + ['Proof', 'Conclude by @4: Q(a)', 'QED']
            rows = self.rows(editor, cache, written, 0)
            self.assertTrue(all(row['status'] == 'ok' for row in rows))
            self.assertTrue(rows[-2]['saturation'])


if __name__ == '__main__':
    main()
