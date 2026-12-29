"""Measure the selected kernel's recorded expressions in the mapper's private worker.

Only the bundled editor and kernel run here. Manuscripts supply ordinary ADA
commands and, for abbreviated steps, replay data checked by the editor. The
public statements of imports provide context without entering the local cost.
"""

import gc
import re
from collections import ChainMap
from contextlib import redirect_stdout
from copy import deepcopy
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


def _reserved_outputs(lines):
    # With the imports' private spellings absent, a generated witness name
    # can otherwise consume a later explicit name or witness. Add only the
    # upcoming spellings to the allocator's private exclusion set. The
    # actual vocabulary, public bindings and manuscript remain untouched.
    reserved = {m[1] for line in lines if
                (m := re.match(r'\s*Introduce\s+(\w+[₀-₉]+)\s*=', line, re.I))}
    reserved.update(m[1] for line in lines if
                    (m := re.search(r'\bcalling the witness (\w+[₀-₉]+)', line, re.I)))
    return reserved


def _protect_introductions(reserved):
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


# A written "by citation" is encoded as a hinted Prove command. The
# measurement reader has no search budget. If the optional replay was
# dropped, try precisely the restatement against this argument's evidence.
# Do not replace a recorded derivation or guess steps for other requests.
_read_goal = engine._search_goal_body


def _measure_goal(A, request, hints, row, seconds, number, report, similar, pattern, strict,
                  choice_refs=None, *, nearby=None):
    if (strict and not seconds and not similar and choice_refs is None
            and row.get('hintRefs') == ['citation'] and '_saved_operations' not in row
            and not row.get('checkedSteps')):
        return _strict_replay(A, request, [['restate', str(request)]], None)
    return _read_goal(A, request, hints, row, seconds, number, report, similar, pattern, strict,
                      choice_refs, nearby=nearby)


engine._search_goal_body = _measure_goal


# A revision trial always refers to its own frozen reference manuscript.
# Live measurements have a separate, single undo cursor in the editor worker.
_revision = None
_live = None


def _catalogue(imports):
    context = engine._prepare_document(False, imports, 0, None, catalogue=True)
    if 'importError' in context:
        raise ValueError(context['importError'])
    return context


def _resume_scores(saved, imports, reserved, lines, numbers, replay):
    # A new witness spelling near the end can affect allocations even in
    # otherwise identical earlier steps. Rewind all local commands then.
    if saved is None or saved.imports != imports:
        context = _catalogue(imports)
        saved = SimpleNamespace(context=context, run=engine._Run(context['options']),
                                imports=deepcopy(imports), registry=ada._Exp,
                                notebook=ada._notebook, reserved=reserved, keys=[])
    ada._Exp, ada._notebook, ada._expNo = saved.registry, saved.notebook, saved.run.expno
    recipes = deepcopy(replay)
    keys = [(n, line, n in recipes, recipes.get(n)) for n, line in zip(numbers, lines)]
    saved.written = keys
    # The undo cursor counts the inferred delimiters too. Reuse the
    # expanded prefix only when the original proof, its context and its
    # replay data are unchanged, including the synthetic address space.
    if getattr(saved, 'scope', None):
        original, expanded, virtual = saved.scope
        tail = len(original)
        if (reserved == saved.reserved and keys[:tail] == original and
                not virtual.intersection(numbers[tail:]) and not any(
                    n in virtual for line in lines[tail:] for n in re.findall(r'@(\d+(?:\.\d+)*)', line))):
            keys = expanded + keys[tail:]
            lines = [k[1] for k in keys]
            numbers = [k[0] for k in keys]
        else:
            saved.scope = None
    start = 0
    if reserved == saved.reserved:
        for old, new in zip(saved.keys, keys):
            if old != new:
                break
            start += 1
    saved.run.undo(start)
    saved.keys, saved.reserved = keys, reserved
    return saved, lines, numbers


def _measure_scopes(run, lines, numbers, options, saved):
    """Recover the same implicit arguments as Confirm, with search disabled."""
    if not any(r['kind'] == 'prooflink' and r['status'] != 'ok' for r in run.rows):
        return lines, numbers
    # The probe copies its replay cache. It never publishes a proposal.
    memory = options['report'].memory
    memory.recipes, memory.sizes, memory.fresh = {}, {}, {}
    additions, accepted = engine._leo_probe(run, lines, numbers, options, memory)
    if not accepted:
        return lines, numbers
    plan = engine._LeoPlan(lines, numbers, additions)
    first = accepted[0][1]
    original = run.undo(first, keep=True)
    engine._run_lines(plan.lines, plan.numbers, resume=run, **options)
    if not all(engine._leo_verified(run.rows, plan.index[c], plan.index[p], plan.index[t], plan.numbers)
               for c, p, t in accepted):
        run.undo(first)
        run.redo(original)
        return lines, numbers
    if saved is not None:
        # Store both coordinate systems. An edit inside an inferred proof
        # invalidates the insertion and rewinds to the first changed key.
        keys = iter(saved.keys)
        saved.keys = [(plan.numbers[j], command, False, None) if j in plan.hidden else next(keys)
                      for j, command in enumerate(plan.lines)]
        stop = plan.index[accepted[-1][2]] + 1
        virtual = set(plan.numbers) - {k[0] for k in saved.written}
        saved.scope = saved.written[:stop-len(virtual)], saved.keys[:stop], virtual
    return plan.lines, plan.numbers


def measure(plan, progress=lambda done: None, units=ada.complexityUnits):
    """Return integer hundredths, completion flags and theorem uses by address."""
    global _revision, _live
    # Only a successful, explicitly incremental request can be resumed.
    saved, _live = _live, None
    incremental = plan.get('incremental') and not (plan.get('revision') or plan.get('endRevision'))
    if _revision is not None and (plan.get('revision') or plan.get('endRevision')):
        # Let the combined manuscript reuse the memory of the reference
        # run, including cycles held by the context and undo log.
        _revision = None
        gc.collect()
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
            if 'trial' in plan:
                if _revision is None:
                    raise ValueError('No reference manuscript for this proof.')
                return _revision.trial(str(plan['trial']), lines, numbers, units)
            reserved = _reserved_outputs(lines)
            replay = plan.get('replayLines') or {}
            written = numbers
            leo = any(line.endswith('\ufe02') for line in lines) and hasattr(engine, '_leo_probe')
            if incremental:
                saved, lines, numbers = _resume_scores(saved, imports, reserved, lines, numbers, replay)
                context = saved.context
            else:
                context = _catalogue(imports)
            budget = engine._DocumentBudget(None)
            budget.memory = SimpleNamespace(structure_replay=replay, search_lines=set())
            records = None if incremental or leo else [None] * len(lines)
            last = monotonic()

            def notify(index):
                nonlocal last
                now = monotonic()
                if now - last >= 1:
                    progress(index)
                    last = now

            engine._fresh_outputs = _protect_introductions(reserved)
            draft = _Revision(lines, numbers, context, imports) if plan.get('revision') else None
            resume = saved.run if incremental else draft.run if draft else None
            if leo and resume is None:
                resume = engine._Run(context['options'])
            options = dict(context['options'], seconds=0, report=budget, expand=False)
            rows, _, frame = engine._run_lines(
                lines, numbers, **options, records=records, progress=notify, resume=resume)
            if leo:
                lines, numbers = _measure_scopes(resume, lines, numbers, options, saved if incremental else None)
                rows, frame = resume.rows, resume.frame
                if draft:
                    draft.lines, draft.numbers = lines, numbers
                    draft.positions = {n: i for i, n in enumerate(numbers)}
            if incremental or leo:
                # A later QED can change an earlier claim. Read all current
                # events, including the prefix, to refresh depth and omissions.
                records = [getattr(step, 'event', None) for step in resume.log]
            step_uses = {} if plan.get('stepUses') else None
            result = _values(lines, rows, records, numbers, frame, units, context, imports,
                             draft=draft, step_uses=step_uses)
            if step_uses is not None:
                result['stepUses'] = step_uses
            if numbers is not written:
                # Synthetic rows contribute to their parent exactly once,
                # but have no public line or observation address.
                for n in set(numbers).difference(written):
                    result['values'].pop(n, None)
                    if step_uses is not None:
                        step_uses.pop(n, None)
            if draft:
                _revision = draft
        progress(len(written))
        if incremental:
            _live = saved
        return result
    finally:
        engine._fresh_outputs = _fresh_outputs
        ada._Exp, ada._notebook, ada._expNo = previous


def _values(lines, rows, records, numbers, frame, units, context, imports, *, draft=None, trial=None, step_uses=None):
    indices = range(trial.start if trial else 0, len(lines))
    values, roots, proofs, attached = {}, {}, {}, {}
    complete = True

    def pending(row):
        return bool(row.get('pending') or row.get('provisional') or
                    row['status'] not in ('idle', 'ok', 'note'))

    # The opening row's frame still owns the entire argument at the end of
    # the pass. Each child occurs exactly once in the logical transcript.
    # v61 preserves goal annotations in _stat, outside the measured proof.
    def transcript(arg):
        return arg._logical_stat if hasattr(type(arg), '_logical_stat') else arg._stat

    for i in indices:
        n, line, row, record = numbers[i], lines[i], rows[i], records[i]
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
            amount = None if missing else units(str(transcript(block.arg)))
            values[n] = [0, amount, [], missing]
            if kind == 'proof':
                proofs[n] = amount
                if valid and block.proving:
                    attached.setdefault(block.proving, n)
            else:
                roots[n] = amount
            if missing:
                complete = False

    for i in indices:
        n, row, record = numbers[i], rows[i], records[i]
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

    if not trial and not roots and frame is not None and not frame.parent and complete:
        # The editor also accepts a bare sequence of argument commands.
        roots[''] = units(str(transcript(frame.arg)))
    if len(roots) == 1 and not complete:
        # An unfinished child is absent from its parent's transcript.
        # Never present that partial transcript as the finished theory.
        values[next(iter(roots))] = [0, None, [], True]
    total = sum(roots.values()) if roots and complete else None
    citations = _citations(lines, rows, records, numbers, attached, context, imports,
                           indices, draft, trial, step_uses)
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


def _index_imports(trace, owners, context, imports):
    options = context['options']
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


def _citations(lines, rows, records, numbers, attached, context, imports, indices, draft, trial, step_uses):
    # Index a proved declaration and its proof address as the same result.
    # In particular an open declaration must not accidentally become evidence.
    # Different Theory headers in one manuscript share numeric addresses.
    # Keep the enclosing header so Inherit @... cannot add another theory's
    # proof cost, even when no external alias is present.
    sources = {}
    homes = trial.homes if trial else {}
    for i in indices:
        frame = records[i] and records[i][3]
        if rows[i]['kind'] in _THEOREMS and frame and not frame.parent:
            n = numbers[i]
            sources[n] = attached.get(n, n)
            if not trial:
                homes[n] = frame.header
    uses = {source: [] for source in sources.values()}
    owners = {n: n for n in sources}
    for n, source in sources.items():
        owners.setdefault(source, n)

    options = context['options']
    if trial:
        trace = trial.trace
        owners = ChainMap(owners, trial.owners)
    else:
        trace = _TheoremTrace()
        _index_imports(trace, owners, context, imports)
        if draft:
            draft.owners = owners
            draft.homes = homes

    for position in indices:
        n, line = numbers[position], lines[position]
        row, record = rows[position], records[position]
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
                if draft and frame and not frame.parent:
                    draft.facts.append((position, arg, value, ref))

        if ending and frame:
            # The child was already visited one command at a time. Publish
            # its result in the parent without counting its body a second time.
            parent = trace.scope(frame.arg)
            result = frame.arg._steps[arg._context.limit][1]
            parent.fixed.update(ada.contextTokens(result))
            ref = numbers[ending.header]
            parent.publish(result, owners.get(ref), ref)
            if draft and not frame.parent:
                draft.facts.append((position, frame.arg, result, ref))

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
            # Keep per-sentence evidence for the editor only. The same
            # selection includes implicit premises and excludes unused hints.
            start_ref = len(uses[source])
            uses[source].extend(scope.references(body, owners))
            if step_uses is not None and block.parent:
                refs = uses[source][start_ref:]
                if refs:
                    step_uses[n] = refs
        except _INSPECTION_ERRORS:
            del uses[source]

    return {n: [key for key in uses[source]
                if key != n and (key not in homes or homes[key] == homes.get(n))]
            for n, source in sources.items() if source in uses}


class _Revision:
    """Reuse a checked draft for alternative paragraphs, in manuscript order.

    The kernel's reversible document cursor supplies the exact earlier facts,
    spellings and references at a declaration. A trial never replaces any of
    them. The editor updates the depths associated with those stable addresses
    separately and checks the combined manuscript before applying the edits.
    """

    def __init__(self, lines, numbers, context, imports):
        self.lines, self.numbers = lines, numbers
        self.positions = {n: i for i, n in enumerate(numbers)}
        self.context, self.imports = context, imports
        self.run = engine._Run(context['options'])
        self.registry, self.notebook = ada._Exp, ada._notebook
        self.facts, self.steps, self.prefix = [], None, None

    def _seek(self, start):
        # Keep the suffix detached. Reattach only the intervening original
        # steps on the way to the next claim. An out-of-order retry rewinds.
        run = self.run
        if self.steps is None:
            self.steps = list(run.log)
        if len(run.log) > start or self.prefix is None:
            run.undo(0, keep=True)
            self.prefix = _TheoremTrace()
            self.next_fact = 0
            _index_imports(self.prefix, self.owners, self.context, self.imports)
        run.redo(self.steps[len(run.log):start])
        while self.next_fact < len(self.facts):
            i, arg, value, ref = self.facts[self.next_fact]
            if i >= start:
                break
            scope = self.prefix.scope(arg)
            scope.fixed.update(ada.contextTokens(value))
            scope.publish(value, self.owners.get(ref), ref)
            self.next_fact += 1
        # Isolate the trial's local proof steps and closing result. They
        # must not shadow a dependency in the next trial of the same goal.
        trace = _TheoremTrace()
        if run.frame:
            arg = run.frame.arg
            prefix = self.prefix.scope(arg)
            scope = trace._Scope(prefix, ada._ScopedNames(prefix.fixed))
            scope.signatures = ChainMap({}, prefix.signatures)
            scope.calls = []
            trace.blocks[arg] = scope
        return SimpleNamespace(start=start, trace=trace, owners=self.owners, homes=self.homes)

    def trial(self, claim, lines, numbers, units):
        if not numbers or numbers[0] != claim or claim not in self.positions:
            raise ValueError('The replacement has no matching declaration.')
        start = self.positions[claim]
        ada._Exp, ada._notebook, ada._expNo = self.registry, self.notebook, self.run.expno
        trial = self._seek(start)
        budget = engine._DocumentBudget(None)
        budget.memory = SimpleNamespace(structure_replay={}, search_lines=set())
        engine._fresh_outputs = _protect_introductions(_reserved_outputs(lines))
        lines, numbers = self.lines[:start] + lines, self.numbers[:start] + numbers
        records = [None] * len(lines)
        try:
            rows, _, frame = engine._run_lines(
                lines, numbers, **self.context['options'], seconds=0, report=budget,
                expand=False, records=records, resume=self.run)
            result = _values(lines, rows, records, numbers, frame, units, self.context,
                             self.imports, trial=trial)
            row = result['values'].get(claim)
            if (not row or row[1] is None or row[3] or claim not in result['citations']
                    or any(r['status'] not in ('ok', 'idle', 'note') for r in rows[start:])):
                raise ValueError('Could not measure this replacement proof.')
            return result
        finally:
            self.run.undo(start)
