"""Native bridge to the installed publication checker, and independent ZIP replay.

Invoked by certify.mjs with an isolated interpreter and a fresh working directory.
Only code extracted from the trusted publication assets and the worker's
grammar-checked archive is executed. Manuscripts supply data only.
"""
import hashlib
import importlib
import json
from pathlib import Path
import sys
import zipfile


def rewrite():
    # Reuse the revision's notation transform on the original statements,
    # recorded recipes and the actual engine output, never on proof verdicts.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from notation import rewrite_line, rewrite_replay
    data = json.load(sys.stdin)
    mapping = data['mapping']

    if data['removed']:
        from notation import relabel

    def translate(text):
        lines = text.split('\n')
        if data['removed']:
            lines = [relabel(line, data['removed']) for line in lines]
        return '\n'.join(rewrite_line(line, mapping) for line in lines)

    body = translate(data['body'])
    if data.get('alignInputs'):
        # Only reconcile old declarations in the original credited paragraphs.
        # New search records must still match their own exact engine output.
        from align_inputs import align_body
        body = align_body(body)
    print(json.dumps(dict(body=body,
                          replay=rewrite_replay(data['replay'], mapping),
                          changes=[translate(p) for p in data['changes']])))


def publish():
    request = json.loads(Path('request.json').read_text(encoding='utf-8'))
    if (request['seconds'] != 0 or request.get('boolean') or
            any(k in request for k in ('snapshot', 'local', 'remembered'))):
        raise ValueError('Expected a strict publication check with search off.')
    sys.path.insert(0, str(Path.cwd()))
    import ada
    import driver
    import python_archive

    kernel = sys.argv[2] if len(sys.argv) > 2 else '60'
    if kernel not in ('60', '65') or ada.__version__ != kernel:
        raise ValueError('Wrong kernel.')
    # The hosted Python driver calls these JavaScript progress callbacks.
    driver._checking_line = driver._proof_counts = driver._search_event = lambda *args: None
    result = json.loads(driver.check_document(json.dumps(request)))
    if 'rows' not in result:
        raise ValueError(str(result.get('importError', 'Missing checker rows.'))[:800])
    bodies = None
    if result.get('pythonTheory'):
        bodies = python_archive.module_bodies(
            result['pythonTheory'], request['lines'], request['numbers'],
            count=len(request['imports']), boolean=False,
            headings=json.loads(Path('headings.json').read_text(encoding='utf-8')))
    # Preserve all fields used in the publication worker's verification pass.
    fields = ('kind', 'status', 'scope', 'pending', 'provisional', 'dependencies',
              'proofOpen', 'provedDefinition', 'uses', 'inheritedUses', 'proofOrigin', 'provedBy')
    rows = [{key: row[key] for key in fields if key in row} for row in result['rows']]
    errors = [(n, line[:150], row.get('message', '')[:200])
              for n, line, row in zip(request['numbers'], request['lines'], result['rows'])
              if row['status'] not in ('ok', 'idle', 'note') and row['kind'] not in
              ('proof', 'prooflink', 'theorem', 'qed')]
    if errors:
        print('First failed commands:', errors[:5], file=sys.stderr, flush=True)
    response = dict(kind='result', rows=rows, scopes=result['scopes'],
                    pythonTheory=bool(bodies), pythonTheoryError=result.get('pythonTheoryError'),
                    reusedImports=result.get('reusedImports', 0))
    Path('response.json').write_text(json.dumps(dict(response=response, bodies=bodies),
                                               separators=(',', ':')), encoding='utf-8')


def replay(grades=False):
    path = Path('checked.zip').resolve()
    if hashlib.sha256(path.read_bytes()).hexdigest() != sys.argv[2]:
        raise ValueError('Archive fingerprint mismatch.')
    with zipfile.ZipFile(path) as archive:
        modules = [f[:-3] for f in archive.namelist() if f.endswith('.py') and f != 'ada.py']
        if (archive.testzip() or archive.read('ada.py') != Path('ada.py').read_bytes()
                or len(modules) != int(sys.argv[3])):
            raise ValueError('Unexpected contents of publication archive.')
    sys.path.insert(0, str(path))
    for name in ('ada', *modules):
        module = importlib.import_module(name)
        if Path(module.__file__) != path / (name + '.py'):
            raise ValueError('Unexpected module used for replay.')
    if grades:
        # These two exports use one physical line for each complete proof.
        # A top-level proof's grade includes all nested arguments.
        import re
        proofs = {name[6:]: proof.replacementBadge()
                  for name, proof in vars(module).items() if re.fullmatch(r'proof_[0-9]+', name)}
        print(json.dumps(dict(grade=module.theory.replacementBadge(), proofs=proofs)))


if __name__ == '__main__':
    if not __debug__:
        sys.exit('The replay requires Python without optimisation.')
    {'publish': publish, 'replay': replay, 'grades': lambda: replay(True), 'rewrite': rewrite}[sys.argv[1]]()
