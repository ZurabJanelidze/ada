"""Check the complete manuscripts and Python snippets displayed in Ask Ada."""
import json
from pathlib import Path
from subprocess import check_output
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from benchmark_iris_plans import extract
from search_separation import ROOT, runtime


# Follow the same backtick delimiters as chat.js, including nested replies.
EXAMPLES = """
require('./public/assets/ada-help/technical.js');
const blocks = new Set();
function visit(answer, replies=[]) {
  const parts = answer.split(String.fromCharCode(96));
  for (let i=1; i<parts.length; i+=2) {
    const block = parts[i];
    if (/^(Theory |import ada)/.test(block) && block.includes('\\n')) blocks.add(block);
  }
  for (const [,text,next] of replies) visit(text,next);
}
for (const {a,replies} of AdaSources.technical()) visit(a,replies);
console.log(JSON.stringify([...blocks]));
"""


class AdaHelpExamples(TestCase):
    def test_worked_examples(self):
        blocks = json.loads(check_output(['node', '-e', EXAMPLES], cwd=ROOT))
        html = (ROOT / 'public/editor/index.html').read_text()
        manuscripts = python = searches = 0
        with TemporaryDirectory() as folder, runtime(html, kernel='60') as editor:
            path = Path(folder) / 'help.ada'
            for block in blocks:
                with self.subTest(example=block[:130]):
                    editor.ada.notebook(printing=False, mode='console')
                    if block.startswith('import ada'):
                        python += 1
                        exec(block, {'__name__': 'ask_ada_example'})
                        continue
                    if block.startswith('Theory 2 '):
                        # The inheritance exercise appends this to the Seed trays proof.
                        parent = next(b for b in blocks if b.startswith('Theory 1 (Seed trays)')
                                      and 'Theorem 1.4. Warm(t).' in b)
                        block = parent + '\n' + block
                    search = block.startswith('Theory 1 (Two signals)') and 'QED.' not in block
                    if not search and 'QED.' not in block:
                        continue
                    path.write_text(block)
                    plan = extract(path)['plan']
                    lines, numbers = plan['lines'], plan['numbers']
                    if search:
                        searches += 1
                        cache = editor.DocumentCache()
                        cache.search_engine = 'tess'
                        result = editor.run_document(lines + ['Prove @'+numbers[-1]],
                                                     numbers + [str(len(lines)+1)],
                                                     seconds=3, cache=cache)['rows'][-1]
                        self.assertEqual(result['status'], 'ok', result.get('message'))
                        self.assertEqual(result['economy']['simultaneous'], 1)
                        lines = lines + result['sourceSteps']
                        numbers = [str(i+1) for i in range(len(lines))]
                    manuscripts += 1
                    report = editor.run_document(lines, numbers, seconds=0)
                    self.assertEqual(len(report['rows']), len(lines))
                    for line, row in zip(lines, report['rows']):
                        expected = 'idle' if line.startswith('#') else 'ok'
                        self.assertEqual(row['status'], expected, row.get('message'))
                        self.assertFalse(row.get('pending') or row.get('provisional'))
                    self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
                    env = {'__name__': 'ask_ada_replay'}
                    exec(report['pythonTheory'], env)
                    if block.startswith('Theory 1 (A named replacement)'):
                        proof, = [obj for key, obj in env.items() if key.startswith('proof_')]
                        self.assertEqual(proof.replacementBadge(), 'S2I2')
        self.assertGreaterEqual(manuscripts, 20)
        self.assertGreaterEqual(python, 3)
        self.assertEqual(searches, 1)


if __name__ == '__main__':
    main()
