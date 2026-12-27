"""Offline tests for Create a theorem. Run with python3 -B tests/search_discovery.py."""
from contextlib import ExitStack
from copy import deepcopy
import importlib
import sys
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


def rule(left, right, name='x'):
    return f'For any {name}, if {left}({name}) then {right}({name})'


CHAIN = ['Axiom ' + rule(a, b) for a, b in ('PQ', 'QR', 'RS')]


class Discovery(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf8')
        cls.editor = stack.enter_context(runtime(html))
        # Use the bundled checker and engines, with discovery from source.
        stack.enter_context(patch.object(sys, 'path', sys.path + [str(ROOT / 'src/search')]))
        cls.discovery = importlib.import_module('ada_discovery')
        cls.leo = importlib.import_module('ada_search')

    def prefix(self, rules, engine='leo', *, declarations='P(), Q(), R(), S()', imports=()):
        self.editor.ada.notebook(printing=False, mode='console')
        cache = self.editor.DocumentCache()
        cache.search_engine = engine
        cache.export_python = False
        cache.search_lines = set()
        lines = ['Theory Chain']
        if declarations:
            lines.append('Formulators ' + declarations)
        lines.extend(rules)
        numbers = [str(i + 1) for i in range(len(lines))]
        result = self.editor.run_document(lines, numbers, seconds=0, cache=cache, imports=list(imports))
        self.assertFalse(result.get('importError'))
        for line, row in zip(lines, cache.run.rows):
            if not line.startswith(('Theorem ', 'Conjecture ')):
                self.assertEqual(row['status'], 'ok', row.get('message'))
        return cache

    def signature(self, cache, words):
        frame = cache.run.frame
        value = self.editor._statement(words, frame.refs, cite=True)
        return self.editor.ada._proof_signature(value, frame.arg._fixed_tokens)

    def checked(self, cache, **kwargs):
        frame = cache.run.frame
        arg = frame.arg
        before = (tuple(arg._steps), tuple(arg._available()), dict(frame.refs),
                  deepcopy(cache.run.rows), tuple(cache.rows_key))
        answers = self.discovery.discover(cache, 2, **kwargs)
        self.assertEqual(before, (tuple(arg._steps), tuple(arg._available()), dict(frame.refs),
                                  cache.run.rows, tuple(cache.rows_key)))
        found = set()
        for answer in answers:
            words, recipe = answer['words'], answer['recipe']
            self.assertTrue(words and not words.endswith('.'), words)
            goal = self.editor._statement(words, frame.refs, cite=True)
            self.assertTrue(self.editor._reuse_proof(arg._branch(), goal, recipe), words)
            self.assertEqual((answer['count'], answer['depth']), self.leo.cost(recipe))
            self.assertGreaterEqual(answer['count'], 2)
            self.assertIsInstance(answer['economy'], dict)
            self.assertGreaterEqual(answer['economy']['searchMillis'], 0)
            self.assertEqual(answer['economy']['engine'], cache.search_engine)
            if cache.search_engine in ('lisa', 'jake', 'iris', 'tess'):
                self.assertEqual(answer['economy']['engineVersion'], 2 if cache.search_engine == 'iris' else 1)
            key = self.signature(cache, words)
            self.assertNotIn(key, found)
            found.add(key)
        return found

    def test_engines_produce_replayable_new_consequences(self):
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            with self.subTest(engine=engine):
                cache = self.prefix(CHAIN, engine)
                found = self.checked(cache)
                consequences = {self.signature(cache, rule(a, b)) for a, b in ('PR', 'PS', 'QS')}
                self.assertTrue(found & consequences)
                for a, b in ('PQ', 'QR', 'RS'):
                    self.assertNotIn(self.signature(cache, rule(a, b)), found)

    def test_tess_discovery_uses_its_own_search_on_v60(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        with runtime(html, kernel='60') as e, patch.dict(sys.modules):
            sys.modules.pop('ada_discovery', None)
            self.editor = e
            self.discovery = importlib.import_module('ada_discovery')
            self.leo = importlib.import_module('ada_search')
            cache = self.prefix(CHAIN, 'tess')
            cache.milo_advice = lambda *_: self.fail('Tess requested a strategy ranking')
            with patch.object(self.leo, 'propose', side_effect=AssertionError('Tess delegated to Leo')):
                self.assertTrue(self.checked(cache))

    def test_missing_conjectural_and_unproved_links_are_not_evidence(self):
        for kind in (None, 'Conjecture', 'Theorem'):
            with self.subTest(kind=kind):
                middle = [kind + ' ' + rule('Q', 'R')] if kind else []
                cache = self.prefix([CHAIN[0], *middle, CHAIN[2]])
                if kind:
                    self.assertNotEqual(cache.run.rows[3]['status'], 'ok')
                found = self.checked(cache)
                for a, b in ('PR', 'PS', 'QS'):
                    self.assertNotIn(self.signature(cache, rule(a, b)), found)

    def test_one_hop_and_renamed_existing_result(self):
        self.assertFalse(self.checked(self.prefix(CHAIN[:1])))
        cache = self.prefix([*CHAIN[:2], 'Axiom ' + rule('P', 'R', 'other')])
        self.assertNotIn(self.signature(cache, rule('P', 'R')), self.checked(cache))

    def test_definition_supplies_a_premise(self):
        cache = self.prefix(['Definition For any x, U(x) iff P(x) and Q(x)',
                             'Axiom ' + rule('P', 'R')])
        self.assertIn(self.signature(cache, rule('U', 'R')), self.checked(cache))

    def test_equation_overlap(self):
        cache = self.prefix(['Axiom f(a) = b', 'Axiom For any x, f(f(x)) = x'],
                            declarations='f(), a, b')
        self.assertIn(self.signature(cache, 'f(b) = a'), self.checked(cache))

    def test_inherited_proofs_and_local_rules(self):
        lines = ['Theory Base', 'Formulators a, P(), Q(), R(), S()', 'Axiom P(a)',
                 *CHAIN[:2], 'Theorem ' + rule('P', 'R'), 'Proof', 'Proof',
                 'Let x be such that P(x)', 'Conclude by @4 with x: Q(x)',
                 'Conclude by @5 with x: R(x)', 'QED', 'QED', 'Proof of @6 by @7']
        base = dict(title='Base', alias='Base', lines=lines,
                    numbers=[str(i + 1) for i in range(len(lines))])
        cache = self.prefix(CHAIN[2:], declarations=None, imports=[base])
        found = self.checked(cache)
        self.assertIn(self.signature(cache, rule('P', 'S')), found)
        self.assertNotIn(self.signature(cache, rule('P', 'R')), found)

    def test_exclude_previous_wording(self):
        cache = self.prefix(CHAIN)
        result = self.discovery.discover(cache, 2)
        self.assertTrue(result)
        previous = result[0]['words']
        self.assertNotIn(self.signature(cache, previous), self.checked(cache, exclude=[previous]))

    def test_zero_time_does_not_search(self):
        for name in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            engine = importlib.import_module('ada_search' if name == 'leo' else 'ada_' + name)
            with self.subTest(engine=name), patch.object(engine, 'propose') as propose:
                self.assertFalse(self.discovery.discover(self.prefix(CHAIN, name), 0))
                propose.assert_not_called()


if __name__ == '__main__':
    main()
