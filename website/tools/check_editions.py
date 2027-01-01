"""Check local ADA manuscripts with the offline publication reader and checker.

Usage: python3 -B tools/check_editions.py path/to/theory.ada [more.ada ...]
Requires PySide6 for the checker. Rebuilding the version files uses only Python.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ASSETS = ROOT / 'public/assets'
FILES = ('reader-model.js', 'publication-checker.js')
KERNELS = ('53', '54', '55', '57', '58', '59', '60', '61', '62', '63', '64', '65')


def kernel_guard(first, kernel):
    """Emit the exact version test used when this publication worker shipped.

    A new interactive engine understands the whole series up to its kernel.
    Extending the guard inside an older worker would change its fingerprint.
    """
    versions = KERNELS[KERNELS.index(first):KERNELS.index(kernel) + 1]
    if not versions:
        raise ValueError(f'Feature introduced in v{first}, unavailable in v{kernel}')
    return f"== {first!r}" if len(versions) == 1 else f"in {versions!r}"


def assets(kernel, produce_python=False):
    if kernel not in KERNELS:
        raise ValueError('Unsupported publication kernel')
    if kernel == '53':
        return ('reader-model.js', 'python-export.js') if produce_python else FILES
    return ('reader-model.js', f'python-export-v{kernel}.js')


def version(kernel='53', *, produce_python=False):
    # The legacy identity must stay stable when another kernel changes.
    # For v54+ hash the whole strict checker that emits the report and replay.
    digest = hashlib.sha256()
    for name in assets(kernel, produce_python):
        digest.update((ASSETS / name).read_bytes())
    return digest.hexdigest()


def invalidate_if_changed():
    """Publish only the identity of the checker, never any edition data."""
    kernels = {k:version(k) for k in KERNELS}
    digest = kernels['53']
    # Legacy v53 reports identify the original checker. Theory splitting
    # loads its separate Python exporter, which must be pinned as well.
    legacy_export = version('53', produce_python=True)
    markers = {
        ROOT / 'worker/checker.json': json.dumps({'version': digest, 'kernels': kernels}) + '\n',
        ASSETS / 'checker-version.js': (f"window.adaCheckerVersion='{digest}';\n"
                                        f"window.adaCheckerVersions={json.dumps(kernels)};\n"
                                        f"window.adaLegacyPythonVersion='{legacy_export}';\n"),
    }
    for path, text in markers.items():
        if not path.exists() or path.read_text(encoding='utf-8') != text:
            path.write_text(text, encoding='utf-8')


VERIFY = r"""
const {raw,ancestors,produceContext,contexts,producePython,kernel}=JSON.parse(document.getElementById('source').textContent);
const model=await window.adaReadingModel(raw,ancestors,{kernel});
const {verification:plan,counts}=model;
if(plan.claims.length!==counts.theorems||plan.imports.some(item=>item.python)||
   (ancestors&&ancestors.length!==plan.imports.length))
  throw Error('Unsupported publication plan.');
// Even an edition with no theorems may export axioms or definitions.
const entry=kernel==='53'?'adaCheckPythonEdition':'adaCheckPythonEditionV'+kernel;
const result=producePython||kernel!=='53'
  ?await window[entry](model,{produceContext,contexts})
  :await window.adaCheckEdition(plan,{produceContext,contexts});
if((result.kernel===undefined?'53':result.kernel)!==kernel||
   result.context&&(result.context.kernel===undefined?'53':result.context.kernel)!==kernel)
  throw Error('Unexpected publication kernel.');
const {confirmed,stamps}=result;
let next=0;
for(const claim of plan.claims)if(claim.stamp===stamps[next])next++;
if(next!==stamps.length)throw Error('The checker returned unexpected theorem numbers.');
const complete=result.complete===true&&plan.unfinished===false&&confirmed===counts.theorems;
return {axioms:counts.axioms,theorems:counts.theorems,confirmed,stamps,complete,
        python:producePython&&complete&&result.python?.boolean===plan.boolean?result.python:null,
        reusedImports:result.reusedImports,
        context:produceContext&&complete?result.context:null};
"""


def valid_counts(data):
    return (isinstance(data, dict)
            and all(type(data.get(key)) is int and data[key] >= 0
                    for key in ('axioms', 'theorems', 'confirmed'))
            and data['confirmed'] <= data['theorems'])


def python_replay(data, ancestors, contexts, kernel='53'):
    """Require a full replay even when restoring a verified prefix. The Worker validates its grammar."""
    replay = data.get('python')
    if not isinstance(replay, dict) or not isinstance(replay.get('boolean'), bool):
        return None
    if replay.get('kernel','53') != kernel:
        raise RuntimeError('Unexpected replay kernel.')
    bodies = replay.get('bodies')
    count, reused = len(ancestors), data.get('reusedImports', 0)
    if (not isinstance(bodies, list) or len(bodies) != count + 1 or
            type(reused) is not int or not 0 <= reused <= count or
            (reused and not any(c.get('length') == reused for c in contexts))):
        return None
    total = 0
    for body in bodies:
        if not isinstance(body, str) or not body.strip() or '\0' in body:
            return None
        total += len(body.encode('utf-8'))
        if total > 64 * 1024 * 1024:
            return None
    return {'boolean': replay['boolean'], 'bodies': bodies}


def check(raw, ancestors=None, *, produce_context=False, contexts=(), produce_python=False, kernel="53"):
    """Read manuscript data in an ephemeral offline profile. No credentials enter it."""
    with tempfile.TemporaryDirectory() as folder:
        page = Path(folder) / 'proof.html'
        files = assets(kernel, produce_python)
        contexts = [c for c in contexts if c.get('kernel','53') == kernel]
        scripts = ''.join(f'<script src="{(ASSETS / name).as_uri()}"></script>' for name in files)
        payload = json.dumps({'raw': raw, 'ancestors': ancestors, 'produceContext': produce_context,
                              'contexts': contexts, 'producePython': produce_python, 'kernel': kernel}).replace('<', r'\u003c')
        page.write_text('<!doctype html><meta charset="utf-8"><body>' + scripts +
                        '<script id="source" type="application/json">' + payload + '</script>', encoding='utf-8')
        js = page.with_suffix('.js')
        js.write_text(VERIFY, encoding='utf-8')
        # preview_test.py blocks external requests. Give its interpreter only
        # local runtime paths, never deployment tokens or account settings.
        env = {key: os.environ[key] for key in ('PATH', 'LANG', 'SYSTEMROOT') if key in os.environ}
        # Guard page startup only. The sandbox and worker guard their
        # own startup, and a strict replay may need the entire lineage.
        env.update(HOME=folder, TMPDIR=folder, ADA_PREVIEW_STARTUP_MS='180000')
        proc = subprocess.run([sys.executable, '-B', str(HERE / 'preview_test.py'),
                               str(page), str(page.with_suffix('.png')), '410', '250', str(js)],
                              capture_output=True, env=env)
        if proc.returncode:
            if b"No module named 'PySide6" in proc.stderr:
                raise RuntimeError('This Python interpreter needs PySide6 for offline checks.')
            if proc.returncode == 3:
                raise RuntimeError('The offline publication page could not start.')
            # Forward only known checker messages. Browser errors can contain
            # manuscript text and must not be copied into deployment logs.
            try:
                failure = json.loads(proc.stdout)
            except (ValueError, UnicodeError):
                failure = None
            if isinstance(failure, dict):
                for reason in ('An inherited theory could not be verified.',
                               'The publication reader could not start.',
                               'The ADA proof checker could not start.',
                               'Unsupported publication plan.'):
                    if failure.get('message') == 'Error: ' + reason:
                        raise RuntimeError(reason)
            raise RuntimeError(f'Offline publication check failed (exit {proc.returncode}).')
        try:
            data = json.loads(proc.stdout)
        except (ValueError, UnicodeError) as exc:
            raise RuntimeError('Invalid response from the offline checker.') from exc
    if not valid_counts(data) or data['axioms'] + data['theorems'] > len(raw.splitlines()) + 1:
        raise RuntimeError('The offline checker returned invalid counts.')
    stamps = data.get('stamps')
    if (not isinstance(stamps, list) or len(stamps) != data['confirmed']
            or any(not isinstance(s, str) or len(s) > 48 or not re.fullmatch(r'[0-9]+(?:\.[0-9]+)+', s) for s in stamps)
            or len(set(stamps)) != len(stamps)):
        raise RuntimeError('The offline checker returned invalid theorem numbers.')
    report = {key: data[key] for key in ('axioms', 'theorems', 'confirmed', 'stamps')}
    if produce_context or produce_python:
        report['complete'] = data.get('complete') is True and report['confirmed'] == report['theorems']
    if produce_context:
        report['context'] = data.get('context') if report['complete'] else None
    if produce_python:
        report['python'] = python_replay(data, ancestors or [], contexts, kernel) if report['complete'] else None
    if kernel != '53':
        report.update(kernel=kernel, version=version(kernel))
        if report.get('python'):
            report['python']['kernel'] = kernel
    return report


def precheck(path):
    data = check(path.read_bytes().decode('utf-8-sig'))
    print(f"{path.name}: {data['confirmed']}/{data['theorems']} confirmed, {data['axioms']} axioms",
          flush=True)
    return data


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    try:
        for filename in sys.argv[1:]:
            precheck(Path(filename))
    except (OSError, ValueError, RuntimeError) as exc:
        sys.exit(str(exc))
