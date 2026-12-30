"""Verify Milo's ranking vocabulary against the editor and existing solvers."""
from importlib import import_module
from operator import attrgetter
import runpy
from unittest import TestCase, main

from search_separation import ROOT, runtime
import build_milo_catalogue as builder


class Catalogue(TestCase):
    def test_generated_source(self):
        methods = builder.catalogue()
        self.assertEqual(builder.TARGET.read_text(encoding='utf-8'), builder.render(methods))
        generated = runpy.run_path(str(builder.TARGET))
        self.assertEqual(generated['LABELS'], tuple(methods))
        self.assertEqual(generated['METHODS'], methods)
        self.assertEqual(methods['Intermediate implication'], methods['Scoped rule saturation'])
        self.assertEqual(methods['Parameter lifting'], methods['Joint specialisation'])
        self.assertEqual(methods['Composite term discovery'], methods['Hypothetical closure'])
        self.assertEqual(methods['Linked witness search'],
                         ('_linked_proposals', '_expanded_proposals', '_relay_proposals'))
        self.assertEqual(set(methods['Linked witness search']) & set(methods['Unfold definition']),
                         {'_expanded_proposals'})

    def test_matching_search_agendas(self):
        methods = runpy.run_path(str(builder.TARGET))['METHODS']
        names = {name for group in methods.values() for name in group}
        with runtime((ROOT / 'public/editor/index.html').read_text(encoding='utf-8')) as editor:
            leo = import_module('ada_search')
            anna = import_module('ada_anna')
            for name in names:
                module = editor.ada if name == 'argument.compute' else anna if hasattr(anna, name) else leo
                self.assertTrue(callable(attrgetter(name)(module)), name)
            self.assertEqual({name for name in names if name.endswith('_proposals')},
                             {name for name in vars(leo) if name.endswith('_proposals')
                              and name != '_guarded_proposals'})
            for label, tactic in [('Rule matching', leo._WithTheorems.solve),
                                  ('Witness selection', leo._witness_search),
                                  ('Equality substitution', leo._transport_search)]:
                self.assertIn(tactic.__qualname__, methods[label])


if __name__ == '__main__':
    main(verbosity=2)
