"""Measure the v60 kernel's recorded expressions in the mapper's private worker.

Only the bundled editor and kernel run here. Manuscripts supply ordinary ADA
commands and, for abbreviated steps, replay data checked by the editor. The
public statements of imports provide context without entering the local cost.
"""

import re
from collections import ChainMap
from contextlib import redirect_stdout
from io import StringIO
from time import monotonic
from types import SimpleNamespace

import ada
import ada_editor_engine as engine


# No editor UI is present in this worker. Skip the otherwise expensive
# re-rendering of every line into alternative proof readings and diagnostics.
def _unused(*args, **kwargs):
    return ''


for _name in ('_result_words', '_present_step', '_editor_proof_cost', '_formulator_history',
              '_uniform_diagnostics', '_source_steps', '_written_inputs', '_python_steps'):
    setattr(engine, _name, _unused)


_strict_replay = engine._saved_derivation
_fresh_outputs = engine._fresh_outputs


def _protect_introductions(lines):
    # With the imports' private spellings absent, a generated witness name
    # can otherwise consume a later explicit name or witness. Add only the
    # upcoming spellings to the allocator's private exclusion set. The
    # actual vocabulary, public bindings and manuscript remain untouched.
    reserved = {m[1] for line in lines if
                (m := re.match(r'\s*Introduce\s+(\w+[₀-₉]+)\s*=', line, re.I))}
    reserved.update(m[1] for line in lines if
                    (m := re.search(r'\bcalling the witness (\w+[₀-₉]+)', line, re.I)))
    if not reserved:
        return _fresh_outputs

    def allocate(arg, requested, refs):
        if not requested:
            return _fresh_outputs(arg, requested, refs)
        names = SimpleNamespace(_fixed_tokens=arg._fixed_tokens,
                                _reserved_tokens=arg._reserved_tokens,
                                _name_history=arg._name_history,
                                _private_tokens=arg._private_tokens | reserved.difference(requested))
        return _fresh_outputs(names, requested, refs)
    return allocate


def _align_inputs(argument, goal, recipe, refs):
    """Account for local fresh spellings when imports omit private proofs.

    Only retry a saved derivation with a final explicit restatement. Match its
    tree to the requested goal, changing only fresh numeric suffixes of local
    parameters. Preserve every step and selection. A name already used in
    the recipe cannot be captured. The editor must still check every operation
    and obtain the exact requested result before the argument can change.
    """
    try:
        return _strict_replay(argument, goal, recipe, refs)
    except ValueError:
        if not engine._valid_saved_operations(recipe) or recipe[-1][0] != 'restate':
            raise
        source = ada._expressionStructure(recipe[-1][1])
        target = ada._expressionStructure(goal)
        if len(source) != len(target):
            raise
        changes = {}
        suffix = '₀₁₂₃₄₅₆₇₈₉'
        for old, new in zip(source, target):
            if len(old.children) != len(new.children):
                raise
            if old.token == new.token:
                continue
            if (old.token.rstrip(suffix) != new.token.rstrip(suffix)
                    or new.token not in argument._fixed_tokens
                    or old.token in argument._fixed_tokens
                    or changes.setdefault(old.token, new.token) != new.token):
                raise
        # A numbered witness may be used only inside the recipe. Match a
        # missing indexed spelling only if precisely one unmentioned local
        # witness of the same stem exists. Never choose between candidates.
        def strings(item):
            if isinstance(item, str):
                yield item
            elif isinstance(item, (list, dict)):
                for value in item.values() if isinstance(item, dict) else item:
                    yield from strings(value)

        names = {node.token for part in strings(recipe)
                 for node in ada._expressionStructure(part)}
        local = set(argument._fixed_tokens.local).difference(names)
        for old in names:
            stem = old.rstrip(suffix)
            if stem and old != stem and old not in argument._fixed_tokens and old not in changes:
                matches = [t for t in local if t.rstrip(suffix) == stem]
                if len(matches) == 1:
                    changes[old] = matches[0]
        outputs = set(changes.values())
        if not changes or len(outputs) != len(changes):
            raise

        def rename(item):
            if isinstance(item, list):
                return [rename(v) for v in item]
            if isinstance(item, dict):
                return {k: rename(v) for k, v in item.items()}
            if not isinstance(item, str):
                return item
            tree = ada._expressionStructure(item)
            if any(node.token in outputs for node in tree):
                raise ValueError('A saved parameter would capture an active name.')
            replace = {i: changes[node.token] for i, node in enumerate(tree)
                       if node.token in changes}
            return str(ada._renderExpressionTokens(tree, replace)) if replace else item

        adjusted = rename(recipe)
        if adjusted[-1][1] != goal:
            raise
        return _strict_replay(argument, goal, adjusted, refs)


engine._saved_derivation = _align_inputs


def measure(plan, progress=lambda done: None, units=ada.complexityUnits):
    """Return integer hundredths, completion flags and theorem uses by address."""
    lines = plan['lines']
    numbers = list(map(str, plan['numbers']))
    imports = plan.get('imports', [])
    if len(lines) != len(numbers):
        raise ValueError('Invalid ADA command addresses.')
    if plan.get('boolean') or any(i.get('python') or i.get('useBoolean') for i in imports):
        raise ValueError('Only ADA source can be measured.')
    # Each manuscript has its own registry and naming history. Reuse the
    # Python runtime without retaining arguments from a previous manuscript.
    previous = ada._Exp, ada._notebook, ada._expNo
    ada._Exp, ada._notebook, ada._expNo = {}, [], 0
    try:
        with redirect_stdout(StringIO()):
            context = engine._prepare_document(False, imports, 0, None, catalogue=True)
            if 'importError' in context:
                raise ValueError(context['importError'])
            budget = engine._DocumentBudget(None)
            budget.memory = SimpleNamespace(structure_replay=plan.get('replayLines') or {},
                                            search_lines=set())
            records = [None] * len(lines)
            last = monotonic()

            def notify(index):
                nonlocal last
                now = monotonic()
                if now - last >= 1:
                    progress(index)
                    last = now

            engine._fresh_outputs = _protect_introductions(lines)
            rows, _, frame = engine._run_lines(
                lines, numbers, **context['options'], seconds=0, report=budget,
                expand=False, records=records, progress=notify)
            result = _values(lines, rows, records, numbers, frame, units, context, imports)
        progress(len(lines))
        return result
    finally:
        engine._fresh_outputs = _fresh_outputs
        ada._Exp, ada._notebook, ada._expNo = previous


def _values(lines, rows, records, numbers, frame, units, context, imports):
    values, roots, proofs, attached = {}, {}, {}, {}
    complete = True

    def pending(row):
        return bool(row.get('pending') or row.get('provisional') or
                    row['status'] not in ('idle', 'ok', 'note'))

    # The opening row's frame still owns the entire argument at the end of
    # the pass. Its _stat already embeds each closed subproof exactly once.
    for n, line, row, record in zip(numbers, lines, rows, records):
        kind = row['kind']
        if pending(row):
            complete = False
        elif kind == 'prooflink':
            # A detached explicit proof may point to a declaration which
            # already followed at the point where it was stated.
            link = re.fullmatch(r'Proof\s+of\s+@([\d.]+)\s+by\s+@([\d.]+)', line.strip(), re.I)
            if link:
                attached[link[1]] = link[2]
        if not record:
            continue
        block = record[3]
        if kind in ('theory', 'argument', 'proof'):
            valid = block and block.header is not None and numbers[block.header] == n
            missing = (pending(row) or not valid or block.bad or bool(block.pending)
                       or kind == 'proof' and not block.arg._closed)
            amount = None if missing else units(str(block.arg._stat))
            values[n] = [0, amount, [], missing]
            if kind == 'proof':
                proofs[n] = amount
                if valid and block.proving:
                    attached.setdefault(block.proving, n)
            else:
                roots[n] = amount
            if missing:
                complete = False

    for n, row, record in zip(numbers, rows, records):
        kind = row['kind']
        if not record or kind in ('theory', 'argument', 'proof', 'inherit', 'prooflink'):
            continue
        arg, start, stop, _, _ = record
        missing = pending(row)
        statement = row.get('value') or row.get('targetValue') or row.get('requestedExpression')
        if kind in ('axiom', 'definition', 'assume', 'notation') and stop > start:
            # A displayed equality can omit pinned names added by the kernel.
            statement = arg._steps[stop - 1][1]
        amount = units(str(statement)) if statement else None
        parts = [units(str(part)) for part in ada.components(statement)] if statement else []
        proof = None
        if row.get('provedBy'):
            attached.setdefault(n, row['provedBy'].lstrip('@'))
        source = attached.get(n)
        if source in proofs:
            proof = proofs[source]
            missing = missing or proof is None
        elif (not missing and stop > start and
              kind in ('theorem', 'conclude', 'introduce', 'compute', 'prove')):
            # Each recorded step contributes its embedded proof (if any),
            # the action marker and the actual statement to the transcript.
            fragment = ''.join(arg._transcript_parts[3 * start:3 * stop])
            proof = units('@[' + fragment + ']')
        values[n] = [amount, None if missing else proof, parts, missing]

    # A later Prove or Compute command can also discharge a declaration.
    for n, source in attached.items():
        if n in values and source in values and source not in proofs:
            values[n][1] = values[source][1]
            values[n][3] = values[n][3] or values[source][3]

    if not roots and frame is not None and not frame.parent and complete:
        # The editor also accepts a bare sequence of argument commands.
        roots[''] = units(str(frame.arg._stat))
    if len(roots) == 1 and not complete:
        # An unfinished child is absent from its parent's transcript.
        # Never present that partial transcript as the finished theory.
        values[next(iter(roots))] = [0, None, [], True]
    total = sum(roots.values()) if roots and complete else None
    citations = _citations(lines, rows, records, numbers, attached, context, imports)
    return {'theoryUnits': total, 'values': values, 'citations': citations}


_THEOREMS = ('theorem', 'conclude', 'introduce')
_INSPECTION_ERRORS = (ValueError, TypeError, AttributeError, KeyError, IndexError,
                      RecursionError, NotImplementedError)


class _TheoremTrace(engine._Dependencies):
    """Replay only the dependencies of accepted steps, never proof search.

    Reuse the editor's inspection of rule applications, their actual premises,
    rewrites and embedded proofs. Unlike provisional dependency sets, keep an
    occurrence list. A local hypothesis or intermediate result shadows an
    outer fact. Merely using a name is not an application of its definition.
    """
    class _Scope:
        def __init__(self, parent, fixed):
            self.fixed = fixed
            # The scan runs in command order. An enclosing scope cannot gain
            # new facts until its open child has finished.
            self.index = ada._CitationIndex(parent.index if parent else None, None)
            self.owners = parent.owners.new_child() if parent else ChainMap()
            self.signatures = parent.signatures if parent else {}
            self.calls = parent.calls if parent else []
            # The editor also tracks provisional names and gaps. There are
            # none here, but its embedded-proof traversal expects these fields.
            self.names = {}
            self.used = set()

        def signature(self, part):
            if part and not ada._isDeclarationToken(part):
                return ada._proof_signature(part, self.fixed)

        def required(self, value):
            # Let the kernel choose the spelling, including when two public
            # rules differ only in bound names. Keep each application separate.
            matched = {}
            for part in ada.components(value):
                key = self.signature(part)
                if key is not None and key in self.index:
                    spelling = self.index.source(key, part)
                    address = self.owners[key, spelling]
                    if address:
                        matched[key] = address
            if matched:
                self.calls.append(matched)
            return set()

        def publish(self, value, address, reference=None):
            # _step passes its (empty) set of gaps for embedded local steps.
            keys = []
            for part in ada.components(value):
                key = self.signature(part)
                keys.append(key)
                if key is not None:
                    self.index.add(key, part, 0)
                    self.owners.maps[0].setdefault((key, part), address or None)
            if address or reference:
                # Keep the signature in its original scope. A later proof may
                # pin a name which was bound locally in this rule.
                self.signatures[address or reference] = keys

        def references(self, body, owners):
            # An explicit choice overrides the expression-based match, even
            # when it selects an equivalent axiom, local step or second proof.
            for match in re.finditer(engine._REF, body):
                address = owners.get(match[1])
                keys = self.signatures.get(address or match[1], ())
                if match[2]:
                    pos = int(match[2])
                    keys = keys[pos - 1:pos]
                if address and (not keys or any(key is not None for key in keys)):
                    yield address
                for call in self.calls:
                    covered = call.keys() & keys
                    if covered:
                        for key in covered:
                            del call[key]
                        break
            # Selecting a whole multi-part statement is a single reference.
            for call in self.calls:
                yield from dict.fromkeys(call.values())

    def scope(self, arg):
        if arg not in self.blocks:
            parent = self.scope(arg._parent) if arg._parent is not None else None
            fixed = ada._ScopedNames(arg._fixed_tokens.parent)
            fixed.limit = arg._fixed_tokens.limit
            self.blocks[arg] = self._Scope(parent, fixed)
        return self.blocks[arg]


def _citations(lines, rows, records, numbers, attached, context, imports):
    # Index a proved declaration and its proof address as the same result.
    # In particular an open declaration must not accidentally become evidence.
    sources = {n: attached.get(n, n) for n, row, record in zip(numbers, rows, records)
               if row['kind'] in _THEOREMS and record and record[3] and not record[3].parent}
    uses = {source: [] for source in sources.values()}
    owners = {n: n for n in sources}
    for n, source in sources.items():
        owners.setdefault(source, n)

    options = context['options']
    trace = _TheoremTrace()
    if options['base'] is not None:
        base, scopes = None, {}
        for item in imports:
            base = scopes[item['alias']] = trace._Scope(base, options['base']._fixed_tokens)
        trace.blocks[options['base']] = base
        # The catalogue may represent a proved theorem by a plain assertion.
        # Prefer the original declaration kinds when the caller supplies them.
        declared = {item['alias']: set(map(str, item['theorems']))
                    for item in imports if 'theorems' in item}
        for entry in context['entries']:
            key = entry['key']
            alias, _, number = key.partition('.')
            theorem = number in declared[alias] if alias in declared else entry['kind'] in _THEOREMS
            if theorem:
                owners[key] = key
            value = options['imported'].get(key)
            if value and not isinstance(value, engine._Note):
                scopes[alias].publish(value, owners.get(key), key)

    for n, line, row, record in zip(numbers, lines, rows, records):
        if not record or row['status'] != 'ok':
            continue
        arg, start, stop, frame, ending = record
        if arg is None or (stop <= start and not ending):
            continue
        # The outer proof heading owns all events in its nested arguments.
        block = ending or frame
        while block.parent and block.parent.parent:
            block = block.parent
        source = numbers[block.header] if block.parent else n
        scope = trace.scope(arg)
        scope.calls.clear()
        for i in range(start, stop):
            kind, value = arg._steps[i]
            if source in uses:
                try:
                    trace._step(scope, kind, value, arg._display_notes.get(i, (None, None)))
                except _INSPECTION_ERRORS:
                    # A new or unsupported proof note makes this depth unknown.
                    # Keep the checked expression costs and all unrelated proofs.
                    del uses[source]
            scope.fixed.update(ada.contextTokens(value))
            # A detached proof can be attached even to a claim which the
            # editor could immediately restate. Keep its earlier support
            # visible to the proof and publish this claim at discharge.
            if n not in attached:
                ref = n if i == stop - 1 else None
                scope.publish(value, owners.get(ref), ref)

        if ending and frame:
            # The child was already visited one command at a time. Publish
            # its result in the parent without counting its body a second time.
            parent = trace.scope(frame.arg)
            result = frame.arg._steps[arg._context.limit][1]
            parent.fixed.update(ada.contextTokens(result))
            ref = numbers[ending.header]
            parent.publish(result, owners.get(ref), ref)

        if source not in uses:
            continue
        try:
            # Written references distinguish equivalent results and repeated
            # selections on a single line. Ignore result annotations, proof
            # headings, links, search hints and the target of Prove/Compute.
            body = ''
            if ending and arg._closing_selection:
                scope.required(arg._closing_selection)
                _, body = engine._parse(line)
                if body.startswith(('!shown ', '!directions ')):
                    body = ''
            elif row['kind'] in ('conclude', 'theorem'):
                command, body = engine._parse(line)
                body, _ = engine._conclusion_annotation(body, deduce=command == 'deduce')
                body = engine._WORD_IMPORT.sub(
                    lambda m: engine._named_call(m[0], options['named']), body)
            uses[source].extend(scope.references(body, owners))
        except _INSPECTION_ERRORS:
            del uses[source]

    return {n: [key for key in uses[source] if key != n]
            for n, source in sources.items() if source in uses}
