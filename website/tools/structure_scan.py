"""Inspect a reader plan with the installed editor, without searches or extensions."""
import contextlib
import importlib
import io
import json
from pathlib import Path
import sys
import tempfile


def scan(plan):
    if plan.get('boolean') or any(i.get('python') or i.get('useBoolean') for i in plan['imports']):
        return None
    # Only code shipped inside the editor is loaded. A manuscript supplies
    # plain ADA statements, never a module, a recipe or a saved proof handle.
    html = (Path(__file__).resolve().parents[1] / 'public/editor/index.html').read_text(encoding='utf8')
    with tempfile.TemporaryDirectory() as folder:
        for name, tag in [('ada', 'ada-source'), ('ada_editor_engine', 'language-source'),
                          ('ada_saturation', 'saturation-source')]:
            src = html.split(f'<script id="{tag}"', 1)[1].split('>', 1)[1].split('</script>', 1)[0]
            (Path(folder) / (name + '.py')).write_text(src, encoding='utf8')
        sys.path.insert(0, folder)
        editor = importlib.import_module('ada_editor_engine')
        cache = editor.DocumentCache()
        cache.uniform_search = False
        cache.search_lines = set()
        result = editor.run_document(plan['lines'], plan['numbers'], imports=plan['imports'],
                                     cache=cache, seconds=0, expand=False)
        if 'importError' in result:
            return None
        fields = ('status', 'kind', 'expressionStructure', 'structureIncomplete', 'pending',
                  'provisional', 'deferred', 'restored', 'searchDeferred', 'proofOpen')
        # Return only structural data. Neither manuscript text nor error
        # messages should appear in a Terminal transcript.
        rows = []
        for row in result['rows']:
            data = {k: row[k] for k in fields if row.get(k)}
            for key in ('dependencies', 'saturation', 'uniformity'):
                if row.get(key):
                    data[key] = [True]
            rows.append(data)
        return rows


if __name__ == '__main__':
    with contextlib.redirect_stdout(io.StringIO()):
        outcome = scan(json.load(sys.stdin))
    print(json.dumps(outcome, separators=(',', ':')))
