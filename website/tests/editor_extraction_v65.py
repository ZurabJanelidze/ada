"""Check Leo section references through the reader, editor, checker and Python export."""
import json
import os
from pathlib import Path
import subprocess
from unittest import TestCase, main

from editor_implicit_publication import READER
from search_separation import ROOT, build_checker, runtime


DEMO = (ROOT / 'public/examples/Section_Extraction.ada').read_text()
EDITOR = Path(os.getenv('EDITOR65', ROOT / 'public/editor/index.html'))
READER_PATH = Path(os.getenv('READER65', ROOT / 'public/assets/reader-model.js'))
DECLARATIONS = Path(os.getenv('DECLARATIONS65', ROOT / 'worker/declarations.mjs'))


def read(*manuscripts):
    # Ask the production parser for both the displayed numbers and the numeric
    # command addresses. The verification plan itself is never rewritten.
    js = READER.replace("'public/assets/reader-model.js'", json.dumps(str(READER_PATH)))
    js = js.replace('{raw,ancestors:[]}', "{raw,ancestors:[],kernel:'65'}")
    js = js.replace('plans.push(model.verification)', '''
      plans.push({plan:model.verification,counts:model.counts,rows:model.rows})
    ''')
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '--eval', js, *manuscripts], cwd=ROOT, text=True))


def separate_files():
    """Present Tiles as a separate source with assumptions at its own root."""
    header, body = DEMO.split('\n', 1)
    shared, _, receiver = body.split('\n\n')
    source = """Theory (Tiles).
Formulators 1. x.
Axiom 2. Blue(x).
Axiom 3. Square(x).
Theorem 4. Rectangle(x).
Proof. By applying Shapes.Axiom 2 with x, we get Rectangle(x). QED.
Theorem 5. Polygon(x).
Proof. By applying Shapes.Axiom 3 with x, we get Polygon(x). QED."""
    displays = json.loads(header.removeprefix('// @displays v1 '))
    imports = [dict(title=name, alias=name, source=raw, filename=name + '.ada',
                    displays=displays, inherited=True, parents=parents)
               for name, raw, parents in [('Shapes', shared, []), ('Tiles', source, ['Shapes'])]]
    receiver = receiver.replace('Inherit Theory Shapes.', 'Extract from Theory Tiles.')
    receiver = receiver.replace('Tiles.Theorem A1.3', 'Tiles.Theorem 5')
    return '// @imports ' + json.dumps(imports) + '\n' + header + '\n' + receiver


def independent_source():
    """A named source with no logical parent, as in Logical Principles."""
    _, header, _ = separate_files().split('\n', 2)
    rules = r"""Theory Logical Principles.
Section (Equality).
Subsection (Basic laws).
Theorem (reflexivity of equality) A1.1. For any x we have x = x.
Let x be arbitrary. \+ Let F() be such that F(x). Conclude F(x) by citation. \- We have shown x = x. QED."""
    item = dict(title='Logical Principles', alias='Logic', source=rules,
                filename='Logic.ada', inherited=True, parents=[],
                displays=json.loads(header.removeprefix('// @displays v1 ')))
    return '// @imports ' + json.dumps([item]) + '\n' + header + """
Theory (Examples).
Extract from Theory Logic.
Formulators 1. tile.
Theorem 2. tile = tile.
Proof. Conclude by Logic.Theorem A1.1 with tile: tile = tile. QED."""


class SectionExtraction(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.editor = EDITOR.read_text()
        sources = build_checker.engine_parts(build_checker.EDITOR, '65')[1]['sources']
        cls.checker = ''.join(f'<script id="{tag}" type="text/plain">{sources[name]}</script>'
                              for tag, name in [('ada-source', 'ada.py'),
                                                ('language-source', 'ada_editor_engine.py')])
        changed = DEMO.replace('Subsection (Two consequences).',
                               'Axiom A1.4. Polygon(x).\nSubsection (Two consequences).')
        cls.demo, cls.later, cls.external, cls.missing = read(
            DEMO, changed, separate_files(),
            DEMO.replace('Axiom A.1. Blue(tile).', 'Axiom A.1. Polygon(tile).'))

    def engines(self):
        for html, tag in [(self.editor, '65'), (self.checker, '53')]:
            with runtime(html, kernel=tag) as engine:
                self.assertEqual(engine.ada.__version__, '65')
                yield engine

    def check(self, engine, model, *, valid=True):
        engine.ada.notebook(printing=False, mode='console')
        cache = engine.DocumentCache()
        cache.strict_insertion = True
        plan = model['plan']
        self.assertFalse(plan['unfinished'])
        report = engine.run_document(plan['lines'], plan['numbers'], imports=plan['imports'],
                                     cache=cache, seconds=0)
        self.assertNotIn('importError', report)
        errors = [(n, row.get('message', '')) for n, row in zip(plan['numbers'], report['rows'])
                  if row['status'] not in ('ok', 'idle', 'note') or row.get('pending')
                  or row.get('provisional') or row.get('gap')]
        if not valid:
            self.assertTrue(errors)
            self.assertNotIn('pythonTheory', report)
            return errors
        self.assertEqual(errors, [])
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        replay = {'__name__': 'section_extraction_replay'}
        exec(report['pythonTheory'], replay)
        return report['rows'], replay

    def test_numbering_and_worker_agree_on_the_same_four_results(self):
        header, body = DEMO.split('\n', 1)
        displays = header.removeprefix('// @displays v1 ')
        script = '''
        const {manuscriptDeclarations,publicationStatements,draftProofCommands}=await import(process.argv[1]);
        const body=process.argv[2], displays=JSON.parse(process.argv[3]);
        const claims=manuscriptDeclarations(body,[]);
        const rows=publicationStatements(body,[],displays).filter(row=>row.claim);
        const commands=draftProofCommands(body,[],displays,'65').units.flatMap(unit=>unit.commands);
        console.log(JSON.stringify({claims,rows,commands}));
        '''
        worker = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', script, DECLARATIONS.resolve().as_uri(),
             body, displays], cwd=ROOT, text=True))
        self.assertEqual(worker['claims']['counts'], {'axioms': 7, 'theorems': 4})
        self.assertEqual(worker['claims']['counts'], self.demo['counts'])
        self.assertEqual(worker['claims']['stamps'], [c['stamp'] for c in self.demo['plan']['claims']])
        visible = ['A1.2', 'A1.3', 'A2.2', 'A1.2']
        self.assertEqual([r['visible'] for r in worker['rows']], visible)
        for model in (self.demo, self.later):
            self.assertEqual([r['visible'] for r in model['rows'] if r['cmd'] == 'theorem'], visible)
            self.assertEqual([r['visible'] for r in model['rows'] if r['cmd'] == 'theory'], ['', '', ''])
        plan = self.demo['plan']
        self.assertIn('Section Blue objects', plan['lines'])
        self.assertIn('Subsection Squares', plan['lines'])
        self.assertEqual(plan['lines'].count('End Section'), 2)
        self.assertEqual(worker['commands'], [[n, line] for n, line in zip(plan['numbers'], plan['lines'])
                                               if line.strip()])

    def test_sibling_subsections_and_theories_replay_with_their_own_scopes(self):
        for engine in self.engines():
            for model in (self.demo, self.later):
                rows, replay = self.check(engine, model)
                for kind, count in [('section', 2), ('subsection', 3), ('end section', 2)]:
                    self.assertEqual([r['status'] for r in rows if r['kind'] == kind], ['ok'] * count)
                claims = model['plan']['claims']
                source_number = claims[1]['num']
                for claim in claims[2:]:
                    self.assertIn(source_number, rows[claim['at']]['uses'])
                shared, source, target = replay['theories']
                self.assertIs(source._parent, shared)
                self.assertIs(target._parent, shared)
                self.assertNotIn('x', target._fixed_tokens)
                self.assertIn(('conclusion', '[[x][Blue[x]][Square[x]]:[Polygon[x]]]'), target._steps)
                self.assertIn(('conclusion', '[[Blue[tile]][Square[tile]]:[Polygon[tile]]]'), target._steps)
                with self.assertRaises(ValueError):
                    target.restate('Polygon[tile]')

    def test_an_unused_source_assumption_still_has_to_be_supplied(self):
        for engine in self.engines():
            errors = self.check(engine, self.missing, valid=False)
            self.assertTrue(any('Blue(tile)' in message or 'established hypotheses' in message
                                for _, message in errors), errors)

    def test_extraction_between_independent_theories_retains_unused_axioms(self):
        raw = independent_source()
        dependent = raw.replace('Theory Logical Principles.', 'Theory Logical Principles.\\nAxiom 1. Law of Excluded Middle.')
        supplied = dependent.replace('Theorem 2.', 'Axiom 2. Law of Excluded Middle.\nTheorem 3.')
        root, missing, complete = read(raw, dependent, supplied)
        for engine in self.engines():
            for model in (root, complete):
                _, replay = self.check(engine, model)
                parent = replay['common']
                self.assertIsNone(parent._parent)
                self.assertEqual(len(parent._steps), 0)
                self.assertIs(replay['imported_1']._parent, parent)
                self.assertIs(replay['theory']._parent, parent)
            self.check(engine, missing, valid=False)

    def test_extract_from_an_imported_sibling_via_its_own_parent(self):
        self.assertIn('Extract from Theory Tiles', self.external['plan']['lines'])
        self.assertIn('conclude by @Tiles.7 with tile: Polygon(tile)', self.external['plan']['lines'])
        for engine in self.engines():
            rows, replay = self.check(engine, self.external)
            parent, source, target = replay['imported_1'], replay['imported_2'], replay['theory']
            self.assertIs(target._parent, parent)
            self.assertIs(source._parent, parent)
            self.assertIn('x', source._fixed_tokens)
            self.assertNotIn('x', target._fixed_tokens)
            self.assertIn(('conclusion', '[[x][Blue[x]][Square[x]]:[Polygon[x]]]'), target._steps)
            theorem, = [r for r in rows if r['kind'] == 'theorem']
            self.assertEqual(theorem['value'], '[Polygon[tile]]')
            if 'inheritedUses' in theorem:
                self.assertIn('Tiles.7', theorem['inheritedUses'])
            else:
                self.assertIn('@Tiles.7', theorem['uses'])


if __name__ == '__main__':
    main()
