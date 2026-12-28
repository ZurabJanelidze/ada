"""Measure the v60 kernel's recorded expressions in the mapper's private worker.

Only the bundled editor and kernel run here. Manuscripts supply ordinary ADA
commands and, for abbreviated steps, replay data checked by the editor. The
public statements of imports provide context without entering the local cost.
"""

import re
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
    """Return exact integer hundredths and a completion flag per ADA address."""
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
            result = _values(lines, rows, records, numbers, frame, units)
        progress(len(lines))
        return result
    finally:
        engine._fresh_outputs = _fresh_outputs
        ada._Exp, ada._notebook, ada._expNo = previous


def _values(lines, rows, records, numbers, frame, units):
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
    return {'theoryUnits': total, 'values': values}
