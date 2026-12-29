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


if __name__ == '__main__':
    main()
