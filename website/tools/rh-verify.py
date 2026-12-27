"""Check a standalone RH draft with the Lab's v60 exporter. Emit the publish payload as JSON."""
import contextlib
import hashlib
import importlib
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
SITE = HERE.parent


def replay(plan, worker):
    start = worker.rindex('"sources": {', 0, worker.index('"ada_editor_engine.py"'))
    sources = json.JSONDecoder().raw_decode(worker[start + len('"sources": '):])[0]
    runtime = json.loads((SITE / 'worker/kernel-sources.json').read_bytes())
    if set(sources) != {'ada.py', 'ada_editor_engine.py', 'python_archive.py'} or sources['ada.py'] != runtime['60']:
        raise ValueError("The v60 export bundle does not match the Lab's Python kernel.")
    with tempfile.TemporaryDirectory() as tmp, contextlib.redirect_stdout(io.StringIO()):
        for name, code in sources.items():
            (Path(tmp) / name).write_text(code, encoding='utf8')
        sys.path.insert(0, tmp)
        engine = importlib.import_module('ada_editor_engine')
        archive = importlib.import_module('python_archive')
        if engine.ada.__version__ != '60':
            raise ValueError('Wrong kernel.')
        engine.ada.notebook(printing=False, mode='console')
        cache = engine.DocumentCache()
        cache.export_python = True
        cache.replay_lines = None
        cache.restored = {}
        lines, numbers = plan['lines'], plan['numbers']
        result = engine.run_document(lines, numbers, False, imports=[], seconds=0, expand=False, cache=cache)
        rows = result['rows']
        if result.get('importError') or len(rows) != len(lines):
            raise ValueError('Incomplete manuscript replay.')
        for n, row in zip(numbers, rows):
            if row.get('status') != 'ok' and row.get('kind') not in ('blank', 'comment'):
                raise ValueError(f"Check step {n}. {row.get('message', '')[:250]}")
        if not result.get('pythonTheory') or result.get('pythonTheoryError'):
            raise ValueError(result.get('pythonTheoryError') or 'Missing Python export.')
        bodies = archive.module_bodies(result['pythonTheory'], lines, numbers, count=0,
                                       boolean=False, headings=plan['headings'])
        return rows, bodies


def check(raw):
    # Use the same fingerprint as ADA_Website/tools/check_editions.py.
    assets = SITE / 'public/assets'
    bundle = (assets / 'python-export-v60.js').read_bytes()
    version = hashlib.sha256((assets / 'reader-model.js').read_bytes() + bundle).hexdigest()
    if version != json.loads((SITE / 'worker/checker.json').read_bytes())['kernels']['60']:
        raise ValueError("The local reader and exporter do not match the published v60 checker version.")
    plan = json.loads(subprocess.check_output(['node', str(HERE / 'rh-plan.mjs')], input=raw))
    worker = json.JSONDecoder().raw_decode(bundle.decode().split('new Blob([', 1)[1])[0]
    rows, bodies = replay(plan, worker)
    # Apply the shipped exporter's exact claim grouping and acceptance rules.
    # Only local worker code is executable. All manuscript data goes through stdin.
    code = 'const {plan,raw}=JSON.parse(require("fs").readFileSync(0,"utf8")),response={rows:raw},contexts=[];\n'
    code += worker[worker.rindex('function verifiedResult('):].split('self.onmessage=async', 1)[0]
    code += worker[worker.rindex('const {lines,numbers,boolean,imports=[],claims,unfinished,units=[],exportItem}=plan;'):].split('    let response;', 1)[0]
    code += worker[worker.rindex('const stamps=[],verdicts={},prerequisites={};'):].split('    // Before a complete replay', 1)[0]
    code += 'process.stdout.write(JSON.stringify({confirmed:report.confirmed,stamps,complete}))'
    result = json.loads(subprocess.check_output(['node', '-e', code],
                         input=json.dumps(dict(plan=plan, raw=rows)).encode()))
    if not result['complete'] or result['confirmed'] != plan['counts']['theorems']:
        raise ValueError('The checker did not confirm every theorem.')
    result.update(plan['counts'], kernel='60', version=version, sourceHash=hashlib.sha256(raw).hexdigest())
    return {'proofStats': result, 'python': {'kernel': '60', 'bodies': bodies}}


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Use python3 -IB rh-verify.py MANUSCRIPT.ada')
    try:
        payload = check(Path(sys.argv[1]).read_bytes())
    except subprocess.CalledProcessError as error:
        raise SystemExit('The Lab reader or verification worker failed.') from error
    except (OSError, ValueError) as error:
        raise SystemExit(f'v60 check failed. {error}') from error
    sys.stdout.buffer.write(json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode())
