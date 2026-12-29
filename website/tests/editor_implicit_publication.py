"""Read, verify, replay and inherit Leo's proofs with the publication pipeline."""
import json
import subprocess
from unittest import TestCase, main

from search_separation import ROOT, build_checker, runtime


IMPLICIT = 'Let x be any. From F(x) we can conclude F(x). Therefore, x=x.'
PROOFS = (
    IMPLICIT,
    r'Let x be any. \+ Assuming F(x) we get F(x). \- Then x=x.',
    r'Let x be any. \+ Assuming F(x) we can conclude F(x). \- Therefore, x=x.',
)

# Use the full publication reader, including its own proof headers,
# addresses and export metadata. Never patch the verification commands.
READER = r"""
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const js=readFileSync('public/assets/reader-model.js','utf8');
const template=JSON.parse(js.match(/^  const template=(.*);$/m)[1]);
const ctx={addEventListener(){},Blob,Response,TextDecoder,TextEncoder,DecompressionStream,atob,btoa,URL};
ctx.window=ctx;
for(const [,attrs,body] of template.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g))
  if(!attrs.includes('text/plain'))runInNewContext(body,ctx);
const plans=[];
for(const raw of process.argv.slice(1)){
  const model=await ctx.readPublication({raw,ancestors:[]},ctx.ADAEditorModules);
  plans.push(model.verification)
}
console.log(JSON.stringify(plans));
"""


class ImplicitPublication(TestCase):
    @classmethod
    def setUpClass(cls):
        files = build_checker.engine_parts(build_checker.EDITOR, '61')[1]['sources']
        checker = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                          for tag, name in [('ada-source', 'ada.py'),
                                            ('language-source', 'ada_editor_engine.py')])
        worker = runtime(checker)
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def replay(self, lines, numbers, imports):
        self.engine.ada.notebook(printing=False, mode='console')
        cache = self.engine.DocumentCache()
        cache.strict_insertion = True
        report = self.engine.run_document(lines, numbers, imports=imports, seconds=0, cache=cache)
        self.assertNotIn('importError', report)
        rows = report['rows']
        self.assertEqual(len(rows), len(lines))
        self.assertEqual([(n, r.get('message')) for n, r in zip(numbers, rows)
                          if r['status'] != 'ok' or r.get('pending') or r.get('provisional')], [])
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        namespace = {'__name__': 'publication_replay'}
        exec(report['pythonTheory'], namespace)
        theory, = namespace['theories']
        ada = self.engine.ada
        claim, = [r['value'] for r in rows if r['kind'] == 'theorem']
        self.assertFalse(ada._missing_components(ada.components(claim), (), theory._fixed_tokens,
                                                 known=theory._evidence()))
        return rows

    def test_publication_and_import_without_search(self):
        header = '// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'
        sources = ['Theory 1 (Identity).\nTheorem 1.1. For any x, we have x=x.\nProof. '+p+' QED.'
                   for p in PROOFS]
        plans = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, *(header+s for s in sources)],
            cwd=ROOT, text=True))
        self.assertEqual(len(plans), len(PROOFS))
        for body, source, plan in zip(PROOFS, sources, plans):
            with self.subTest(body=body):
                self.assertFalse(plan['unfinished'])
                self.assertEqual(plan['imports'], [])
                parent = plan['exportItem']
                self.assertEqual(parent['source'], source)
                rows = self.replay(plan['lines'], plan['numbers'], plan['imports'])
                self.assertEqual(rows[1].get('provedBy'), '@3')
                self.assertEqual(rows[-1]['kind'], 'prooflink')
                inferred = [b['kind'] for r in rows for b in r.get('leoBoundaries', ())]
                self.assertEqual(inferred, ['proof', 'qed'] if body == IMPLICIT else [])
                self.assertEqual([r['value'] for r in rows if r['kind'] == 'assume'],
                                 ['[x]', '[F[]][F[x]]'])
                # A separate checker cache must be able to consume the
                # exported parent and instantiate its theorem at a new input.
                citation = f"Conclude by @{parent['alias']}.2 with z: z=z"
                self.replay(['Theory Child', 'Formulators z', citation], ['1', '2', '3'], [parent])

    def test_local_definitions_in_written_proofs(self):
        header = ('// @displays v1 {"writer":"leo","enabled":true,"renderAll":true,"entries":[]}\n'
                  'Theory 1 (Definitions).\nTheorem 1.1. For any x, y, z, if x=y and y=z then x=z.\n'
                  'Proof. Suppose x=y and  y=z. ')
        examples = [header+verb+' Then F(y). So F(z) by y=z. This gives x=z. QED.' for verb in
                    ('Let F() be x=().', 'Define F() =( x=()).', 'Define F(t) =( x=t).')]
        examples.append(header+'Consider F(t)= (t=z). Since F(y) is true, we obtain F(x) by x=y. '
                        'But F(x) is the same as x=z. So x=z. QED.')
        plans = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, *examples], cwd=ROOT, text=True))
        for source, plan in zip(examples, plans, strict=True):
            with self.subTest(source=source):
                self.assertFalse(plan['unfinished'])
                self.assertEqual(plan['exportItem']['source'], source.split('\n', 1)[1])
                lines, numbers = plan['lines'], plan['numbers']
                rows = self.replay(lines, numbers, plan['imports'])
                self.assertEqual(rows[1]['provedBy'], '@3')
                self.assertEqual(sum(r['kind'] == 'assume' for r in rows), 1)
                self.assertEqual(rows[4]['kind'], 'introduce')
                if 'Consider' in source:
                    subst = rows[5]['substitution']
                    self.assertTrue(subst['reverse'])
                    self.assertFalse(subst['reflexive'])
                    self.assertEqual(subst['premise'], '[F[y]]')
                    self.assertEqual(subst['definitionUse']['direction'], 'fold')
                    self.assertEqual(rows[6]['definitionUse']['source'], 'F(x)')
                    self.assertTrue(rows[7]['directCitation'])
                else:
                    self.assertEqual(rows[5]['definitionUse']['direction'], 'fold')
                    self.assertFalse(rows[6]['substitution']['reverse'])
                    self.assertEqual(rows[7]['definitionUse']['direction'], 'unfold')
                # A published proof must survive exact, search-free replay,
                # even if an unfolded equality has renamed bound variables.
                self.engine.ada.notebook(printing=False, mode='console')
                cache = self.engine.DocumentCache()
                cache.strict_insertion = True
                cache.replay_lines = {n: r['checkedSteps'] for n, r in zip(numbers, rows)
                                      if r['kind'] == 'compute'}
                again = self.engine.run_document(lines, numbers, cache=cache, seconds=0)
                self.assertEqual([r.get('message') for r in again['rows'] if r['status'] != 'ok'], [])
                self.assertEqual(again['rows'][1]['provedBy'], '@3')

    def test_instructions_are_checked_without_search_or_inserted_text(self):
        header = '// @displays v1 {"writer":"leo","enabled":true,"renderAll":true,"entries":[]}\nTheory 1 (Instructions).\n'
        chain = 'Theorem 1.1. For any x, y, z, if x=y and y=z then x=z.\nProof. Suppose x=y and  y=z. '
        rule = ('Formulators 1.1. a, P(), Q().\nAxiom 1.2. For any t, if P(t) then Q(t).\n'
                'Theorem 1.3. If P(a) then Q(a).\nProof. ')
        examples = [chain+s+' QED.' for s in (
            'Use y=z to substitute y in z in x=y to obtain x=z.',
            'Use y=z to substitute y in z in x=y.',
            'Substitute x in y in y=z to obtain x=z.',
            'Substitute x in y in y=z.',
            'Use y=z to substitute x in y in y=z to obtain x=z.',
            'Use y=z to substitute z for y in x=y (Conclusion 1). Cite Conclusion 1.')]
        examples += [rule+s+' QED.' for s in (
            'Assuming P(a), apply Axiom 1.2.', 'Apply Axiom 1.2 assuming P(a).',
            '(Assumption 1) Suppose P(a). Apply Axiom 1.2 to Assumption 1.',
            'Suppose P(a). By Axiom 1.2 (Conclusion 1). Restate Conclusion 1.')]
        examples += ['Theorem 1.1. For any x, y, if x=y then y=x.\n'
                     'Proof. Suppose x=y. Substitute y in the place of the first x in x=x. QED.']
        plans = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, *(header+s for s in examples)],
            cwd=ROOT, text=True))
        for source, plan in zip(examples, plans, strict=True):
            with self.subTest(source=source):
                self.assertEqual(plan['exportItem']['source'], header.split('\n', 1)[1]+source)
                self.assertFalse(any(line.lower().startswith('prove ') for line in plan['lines']))
                rows = self.replay(plan['lines'], plan['numbers'], plan['imports'])
                self.assertTrue(any(r.get('provedBy') for r in rows))


if __name__ == '__main__':
    main()
