"""Reproduce the six historical conversions of generated proofs offline.

Run python3 -BI tools/revision/automatic.py from ADA_Website. Within each
theory, proof keys are the stamps before the revision removed any statements.
The inputs are frozen public snapshots, the old conversion table and the
v57 kernel. The new manuscript is used only as the comparison target.
"""
import ast
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import sys
from types import ModuleType
import zipfile

SITE = Path(__file__).resolve().parents[2]
REVISION = SITE.parent / 'ADA_Theory_Revision'
HISTORY = REVISION / 'history'
BACKUP = SITE.parent / 'ADA_Standard_Update' / 'before-M2qbQr'
KERNEL = '24a20990714d17521d2e452ba99c9474e5078acf6be048a003f90255aaabdc84'
FILES = {
    'records.json': '93052ec055820c4806b7c46e12c343be107ca0e7442bb26b47d5de0ab648eb47',
    'ordinary/bridge.py': '122bda6e56868a5ab7145e2575cab450842315a98d3ce2bb83ba5a8e6265c1be',
    'ordinary/decode.py': '2f9c35abb845113fdb6cecce92d4e8e4eb426c68dbfbaaf221ae99de6c75d33d',
    'ordinary/deductions.py': '5c82486e5f97f0c07efdcb53ee8a30f1e2620389b3a6a10323eea36a63c81e4b',
    'ordinary/saturation.py': '6d291b6d48b27672bd290fd2f4e9dd9efa388a1898b7b1a68e386f60d20ffd2e',
    'ordinary/steps.json': 'aa9367f0db35114564144bd6aa2d88dad9492d8c0236ebddcfafe8c9a7232bd3',
}

# Public paragraph numbers identify the full scope of each local renaming.
# These were collision repairs when changing the inherited Principles edition.
INITIAL = {
    'Relations': {'3.9': {'z': 'h'}},
    'Ordinal_Arithmetic': {
        '4.48': {'w₇': 't₉₇'},
        **dict.fromkeys(('4.109', '4.122', '4.144'), {'w₁': 't₉₇'}),
    },
    'Cardinals': {
        '7.119': {'w₁₁': 't₉₇', 'w₁₂': 't₉₈'},
        **dict.fromkeys(('7.17', '7.103', '7.161', '7.170', '7.183'), {'w₁': 't₉₇'}),
    },
}
CARDINAL_NAMES = ('7.237', '7.238', '7.295', '7.300', '7.302')


def sha(value):
    return hashlib.sha256(value.encode() if isinstance(value, str) else value).hexdigest()


def digest(value):
    return sha(json.dumps(value, ensure_ascii=False, separators=(',', ':')))


def load_module(name, path, source):
    # Load only previously checked bytes. Never import the downloaded Python
    # exports or execute a line of manuscript text.
    module = ModuleType(name)
    sys.modules[name] = module
    module.__file__ = str(path)
    exec(compile(source, str(path), 'exec'), vars(module))
    return module


def historical_converter():
    pieces = {}
    for name, fingerprint in FILES.items():
        pieces[name] = (HISTORY / name).read_bytes()
        assert sha(pieces[name]) == fingerprint, 'Changed historical evidence in ' + name
    kernels = SITE / 'worker/kernel-sources.json'
    v57 = json.loads(kernels.read_bytes())['57']
    assert sha(v57) == KERNEL, 'Expected the original v57 kernel'
    ada = load_module('ada', kernels, v57)
    assert ada.__version__ == '57'
    for name in ('decode', 'saturation', 'deductions', 'bridge'):
        path = 'ordinary/' + name + '.py'
        load_module(name, HISTORY / path, pieces[path])
    bridge = sys.modules['bridge']
    assert bridge.v.data == json.loads(pieces['ordinary/steps.json'])
    return ada, bridge, json.loads(pieces['records.json'])


def saved_source(raw):
    header = re.match(r'^(?:// @.*\n)+', raw)[0]
    record = json.loads(re.search(r'^// @proofs v1 (.*)$', header, re.M)[1])
    return raw[len(header):], record


def sources(name, record):
    file = (BACKUP / (record['id'] + '.json')).read_bytes()
    assert sha(file) == record['beforeHash'], 'Changed public backup for ' + name
    old = json.loads(file)
    report = json.loads(old['proof_stats'])
    assert old['author'] == 'zurabjanelidze' and old['id'] == record['id']
    assert old['title'] == record['title'] and 'v' + str(old['edition']) == record['version']
    assert old['adaGenerated'] and old['ada_source_hash'] == report['sourceHash'] == sha(old['raw'])
    assert report['theorems'] == report['confirmed'] == len(set(report['stamps']))
    assert report['editionState']['adaProofs'] == report['stamps']
    before, proofs = saved_source(old['raw'])
    assert sha(before) == old['manuscript_hash'] and not proofs.get('replayLines')
    assert proofs['generated'].replace('-', '') == '1' * report['theorems']
    archive = old['archive']
    assert archive['source_hash'] == report['sourceHash']
    assert [p['part'] for p in old['parts']] == list(range(archive['parts']))
    data = base64.b64decode(''.join(p['data'] for p in old['parts']), validate=True)
    assert sha(data) == archive['payload_hash']
    with zipfile.ZipFile(io.BytesIO(data)) as package:
        code = package.read(name + '_' + record['version'] + '.py').decode().splitlines()
    current = (REVISION / 'original' / (name + '.ada')).read_bytes()
    assert sha(current) == record['oldSourceHash'], 'Unexpected revision input for ' + name
    after, saved = saved_source(current.decode())
    flags = saved['generated'].replace('-', '')
    assert len(flags) == len(report['stamps']) and set(flags) == {'0', '1'}
    missing = [s for s, flag in zip(report['stamps'], flags) if flag == '0']
    return before, after, code, saved['replayLines'], missing, report['sourceHash']


def strings(obj, fn):
    if isinstance(obj, str):
        return fn(obj)
    if isinstance(obj, list):
        return [strings(entry, fn) for entry in obj]
    assert obj is None
    return obj


def witness_names(text):
    return re.sub(r'SavedWitness(\d+)', lambda m: 'w' + m[1].translate(
        str.maketrans('0123456789', '₀₁₂₃₄₅₆₇₈₉')), text)


def original_call(line, step):
    """Match every original input, including each ordered list of parameters."""
    call = ast.parse(line).body[0].value
    assert isinstance(call, ast.Call) and call.func.attr in ('conclude', '_apply')
    assert ast.literal_eval(call.args[0]) == witness_names(step['rule'])
    names = []
    for arg in call.args[1:]:
        if isinstance(arg, ast.Call):
            assert ast.unparse(arg.func) == 'ada.abstract' and not arg.keywords
            params, expression = map(ast.literal_eval, arg.args)
            matches = [k for k, (p, body) in step['D'].items()
                       if list(params) == p and witness_names(body) == expression]
            assert len(matches) == 1, 'Changed or ambiguous template at ' + step['proof']
            names.append(matches[0])
        else:
            names.append(ast.literal_eval(arg))
    assert names == strings(step['u'], witness_names)
    assert set(step['D']) <= set(names) and step['D']
    keywords = {k.arg: ast.literal_eval(k.value) for k in call.keywords}
    assert not keywords or (keywords.keys() == {'full_only', 'outputs'} and keywords['full_only'] is True)
    return keywords


def letters(number):
    result = ''
    while number >= 0:
        number, digit = divmod(number, 52)
        result = chr((65 if digit < 26 else 71) + digit) + result
        number -= 1
    return result


class Converter:
    """Record the v57 operations the original ordinary-specialisation code emits."""

    def __init__(self, ada, bridge):
        self.ada, self.bridge = ada, bridge
        self.blocks = {}
        self.children = {}
        use = ada.argument._use

        def remember(parent, arg, *args, **kw):
            self.blocks[id(arg._steps)] = arg
            n = len(parent._steps)
            result = use(parent, arg, *args, **kw)
            if len(parent._steps) > n:
                self.children[id(parent._steps), n] = (arg._display_notes, arg._steps)
            return result

        ada.argument._use = remember

    def capture(self, steps, notes):
        ada = self.ada
        operations = []
        for i, (kind, value) in enumerate(steps):
            call, child = notes.get(i, (None, None))
            if not call and not child and kind == 'conclusion':
                child = self.children.get((id(steps), i))
            if kind == 'assumption':
                operation = ['assume', str(value)]
            elif child:
                detail, nested = child
                end = self.blocks[id(nested)]._closing_selection
                operation = ['argument', self.capture(nested, detail), None if end is None else str(end)]
            elif isinstance(call, ada._Introduction):
                operation = ['introduce', str(call.formulator), list(map(str, call.parameters)), str(call.expression)]
            elif call is ada._restatement or (call and call.citation):
                operation = ['restate', str(value)]
            else:
                assert call and not any(isinstance(a, ada.Abstraction) for a in call.values)
                operation = ['apply', str(call.rule), list(map(str, call.values)), list(map(str, ada.contextTokens(value)))]
            operations.append(operation)
        return operations

    def convert(self, step, keywords, edit):
        ada = self.ada
        self.blocks.clear()
        self.children.clear()
        fixed = step['fixed']
        context = ada.argument(name='conversion', dialect='original', auto_declare=False)
        if fixed:
            context.assume(*fixed)
        context.assume(step['rule'])
        hypotheses = ada._inference_parts(step['T'])[0]
        if hypotheses:
            context.assume(ada.exp(hypotheses))
        proof = ada.argument(context, dialect='original', auto_declare=True)
        internal = keywords.copy()
        if keywords:
            # The historical conversion assigned fresh, temporary names before
            # restoring the published witness labels in the captured proof.
            output, = keywords['outputs']
            assert re.fullmatch(r'w[₀-₉]+', output)
            name = 'SavedWitness' + output[1:].translate(str.maketrans('₀₁₂₃₄₅₆₇₈₉', '0123456789'))
            assert witness_names(name) == output
            internal['outputs'] = (name,)
        self.bridge.replace(proof, step, **internal)
        ops = strings(self.capture(proof._steps, proof._display_notes), witness_names)
        target = witness_names(str(proof._steps[-1][1]))
        keep = set(strings(fixed, witness_names)) | set(ada.contextTokens(target))
        names = {}
        prefix = 'ζ' + letters(step['n']) + 'ω'

        def fresh(body):
            nodes = ada._expressionStructure(body)
            replace = {}
            for i, node in enumerate(nodes):
                token = node.token
                if token and token not in keep and not ada._fixedSemanticToken(token):
                    if token not in names:
                        names[token] = prefix + letters(len(names)) + '[]' * len(node.children)
                    replace[i] = names[token]
            return str(ada._renderExpressionTokens(nodes, replace)) if replace else body

        def encode(op):
            kind = op[0]
            if kind == 'argument':
                return [kind, list(map(encode, op[1])), None if op[2] is None else fresh(op[2])]
            if kind == 'apply':
                return [kind, fresh(op[1]), list(map(fresh, op[2])), list(map(fresh, op[3]))]
            if kind == 'introduce':
                return [kind, fresh(op[1]), list(map(fresh, op[2])), fresh(op[3])]
            assert kind in ('assume', 'restate')
            return [kind, fresh(op[1])]

        regenerated = list(map(encode, ops))
        target = fresh(target)
        if not keywords:
            regenerated.append(['restate', target])
        assert digest(regenerated) == edit['operationsHash'], 'Different converter operations'
        if keywords:
            # Separate the closed existence proof from the following choice.
            assert regenerated[-1][0] == 'apply' and regenerated[-1][3] == list(keywords['outputs'])
            regenerated[-1][3] = []
            start = ['assume', '[Θfresh' + str(step['n']) + 'x]']
            regenerated = [['argument', [start, *regenerated], None], ['restate', '[:' + target + ']']]
        mapping = edit['rename']
        tokens = re.compile(r"[^\[\]\s:!@,()]+")
        rename = lambda s: tokens.sub(lambda m: mapping.get(m[0], m[0]), s)
        adapted = strings(regenerated, rename)
        assert adapted[-1][0] == 'restate'
        # Only the spelling of the closing restatement may differ. A recorded
        # target cannot be used to replace a different conclusion.
        signature = lambda t: ada._proof_signature(t, set(map(rename, strings(fixed, witness_names))))
        assert signature(adapted[-1][1]) == signature(edit['request'])
        adapted[-1][1] = edit['request']
        assert digest(adapted) == edit['adaptedHash'], 'Different adapted operations'
        return adapted


def rewrite_line(line, stamp, no, keywords):
    """Change exactly the cited sentence, shifting later references after a choice."""
    sentences = re.split(r'\. (?=[A-Z\[])', line)
    original = sentences[no - 1]
    pos = original.index('Conclude by ')
    assert '↦' in original and bool(keywords) == ('calling the witness' in original)
    conclusion = original.split(': ', 1)[1]
    if not keywords:
        sentences[no - 1] = original[:pos] + 'Then ' + conclusion
    else:
        binder, fact = conclusion.split(' and ', 1)
        assert re.fullmatch(r'w[₀-₉]+', binder)
        assert tuple(keywords['outputs']) == (binder,)
        label = f'[{stamp}.{no}]'
        sentences[no - 1] = (
            f'{label} Then there is some h such that {fact.replace(binder, "h")}. '
            + (f'[{stamp}.{no+1}] ' if pos else '')
            + f'Conclude by {label}, calling the witness {binder}: {conclusion}'
        )

        def shift(match):
            n = int(match[1])
            return f'[{stamp}.{n + (n >= no)}]'

        ref = re.compile(r'\[' + re.escape(stamp) + r'\.(\d+)\]')
        sentences[no:] = [ref.sub(shift, text) for text in sentences[no:]]
    return '. '.join(sentences)


def instructions(text):
    # The export cites the rule by line number. The text of the replacement,
    # its arguments and the conclusion must still match the original command.
    return text[text.rindex(' with '):].replace(', ', ',').removesuffix('.')


def convert_book(name, record, converter):
    before, after, code, saved, missing, previous_hash = sources(name, record)
    old = before.split('\n')
    lines = old.copy()
    proofs = {}
    for i, heading in enumerate(old):
        if heading.startswith('Theorem '):
            stamp = re.search(r' (\d+\.\d+)\. ', heading)[1]
            if stamp in missing:
                assert stamp not in proofs
                proofs[stamp] = dict(line=i + 2, inputHash=sha(old[i+1]), renames={}, steps=[])
    assert list(proofs) == missing, 'Missing or reordered proofs for ' + name

    def rename_local(stamp, mapping):
        proof = proofs[stamp]
        i = proof['line'] - 1
        for token, value in mapping.items():
            assert not re.search(r'\b' + re.escape(value) + r'\b', lines[i])
            lines[i], count = re.subn(r'\b' + re.escape(token) + r'\b', value, lines[i])
            assert count > 0
            proof['renames'][token] = value

    for stamp, mapping in INITIAL.get(name, {}).items():
        rename_local(stamp, mapping)

    assert record['edits'].keys() == saved.keys(), 'Unaccounted proof steps for ' + name
    canonical = {}
    for key, edit in record['edits'].items():
        row, no = map(int, key.split('.'))
        step = converter.bridge.v.data[edit['record']]
        stamp = step['proof']
        assert step['theory'] == name + '_' + record['version']
        assert str(step['n']) == edit['record'] and proofs[stamp]['line'] == row
        location = step['line'] - 1
        heading = next(l for l in reversed(code[:location]) if l.startswith('# Proof of '))
        assert heading == '# Proof of ' + old[row-2]
        sentence = re.split(r'\. (?=[A-Z\[])', old[row-1])[no-1]
        assert instructions(sentence) == instructions(code[location-1])
        keywords = original_call(code[location], step)
        recipe = converter.convert(step, keywords, edit)
        lines[row-1] = rewrite_line(lines[row-1], stamp, no, keywords)
        if name in ('Ordinals', 'Ordinal_Arithmetic') and 'k' in step['fixed']:
            value = 'i' if name == 'Ordinals' else 't₉₆'
            recipe = strings(recipe, lambda s: re.sub(r'\bk\b', value, s))
            canonical[stamp] = {'k': value}
        assert recipe == saved[key], f'Different replay in {name} at {key}'
        proofs[stamp]['steps'].append(dict(number=key, record=step['n'], archiveLine=step['line'],
                                           callHash=sha(code[location]), recipeHash=digest(recipe),
                                           choice=bool(keywords)))
    if name == 'Cardinals':
        canonical.update(dict.fromkeys(CARDINAL_NAMES, {'l': 't₉₄'}))
    for stamp, mapping in canonical.items():
        rename_local(stamp, mapping)

    assert '\n'.join(lines) == after, 'Different converted manuscript for ' + name
    assert {i + 1 for i, (a, b) in enumerate(zip(old, lines)) if a != b} == {
        proof['line'] for proof in proofs.values()
    }
    for proof in proofs.values():
        proof['outputHash'] = sha(lines[proof['line']-1])
        proof['reason'] = 'ordinary-specialisation' if proof['steps'] else 'local-renaming'
    return dict(id=record['id'], oldSourceHash=record['oldSourceHash'],
                previousSourceHash=previous_hash, stamps=missing, proofs=proofs)


def main():
    if not __debug__:
        raise SystemExit('The historical proof checks require assertions to be enabled.')
    ada, bridge, records = historical_converter()
    converter = Converter(ada, bridge)
    report = {name: convert_book(name, book, converter) for name, book in records.items()}
    proofs = [proof for book in report.values() for proof in book['proofs'].values()]
    steps = [s for proof in proofs for s in proof['steps']]
    assert len(proofs) == 78 and sum(bool(p['steps']) for p in proofs) == 69
    assert len(steps) == 83 and sum(s['choice'] for s in steps) == 5
    assert {str(s['record']) for s in steps} == set(bridge.v.data)
    assert not bridge.v._counts['issues']
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
