"""Leo's optional scope recovery. Embedded in the Python checking worker.

The reader marks attached Leo proofs. Explicit scopes are never moved. All source
addresses, references and claims stay unchanged. A candidate adds only
balanced Proof and QED commands. A successful guess goes back through the
ordinary strict document check, including the final theorem/argument link.
"""

_LEO_CHECKING = re.compile(r'Proof !checking @(\d+(?:\.\d+)*)\ufe02\Z', re.I)


def _leo_attached(frame, lines):
    """Resolve the owning reader even inside manually nested arguments."""
    while frame is not None and frame.parent is not None:
        if frame.header is not None and _LEO_CHECKING.fullmatch(lines[frame.header]):
            return True
        frame = frame.parent
    return False


def _leo_restatement(frame, lines, rows, index, goal):
    """Classify a restatement without supplying any new evidence.

    The child has already closed. Its exported inference is a statement
    of the parent. Its assumptions are not. Compare under the parent's
    current pins, including on a change of the child's bound names.
    """
    attached = _leo_attached(frame, lines)
    # An explicit subargument also exports its result in a standalone
    # argument. Only the immediately preceding discharge is implicit there.
    if not attached and (frame.theory or not frame.recent):
        return None
    if ada.contextTokens(goal):
        return None
    parts = ada.components(goal)
    fixed = frame.arg._fixed_tokens
    if not parts or ada._missing_components(parts, (), fixed, known=frame.arg._evidence()):
        return None
    for at in range(index-1, -1, -1):
        previous = rows[at]
        kind = previous['kind']
        if kind in ('comment', 'blank', 'goal'):
            continue
        value = previous.get('value')
        if (value and previous.get('status') == 'ok' and
                not ada._missing_components(parts, ada.components(value), fixed)):
            if kind == 'qed':
                return 'discharge'
            return 'repeat' if attached else None
        break
    # A non-adjacent citation still needs an intermediate reference in Fitch.
    return 'earlier' if attached else None


def _leo_guided(commands, rows, target, deadline):
    """Reduce completed branches against the inferences the writer requests.

    Each reduction wraps a suffix of open assumptions around the latest
    conclusion. A following request can need several discharges (nesting)
    or several independent facts (siblings). Look ahead at a branch change
    so a sibling need not be recapitulated before the next one starts.
    This only proposes delimiters. The resulting argument is checked anew.
    """
    steps = [i for i, cmd in commands.items() if cmd not in ('goal', 'comment', 'blank')]

    def statement(row):
        return row.get('value') or row.get('requestedExpression') or row.get('targetValue') or ''

    def inferences(value, depth=0):
        if depth >= 4 or ':' not in value:
            return
        for part in ada.components(value):
            if monotonic() >= deadline:
                return
            if not ada.isInf(part):
                continue
            left, right = ada._inference_parts(part)
            if left and right:
                yield len(ada.components(left)), part
                yield from inferences(right, depth + 1)

    # Record only outstanding requests. A known fact is never an invitation
    # to insert a delimiter. The theorem's own outer premises belong to the
    # surrounding argument and need no extra closure.
    wants = {i:list(inferences(statement(rows[i]))) for i in steps
             if commands[i] != 'assume' and rows[i]['status'] != 'ok'}
    expected = list(inferences(statement(target)))
    if len(ada.components(statement(target))) == 1:
        expected = expected[1:]
    pending, plan, released = [], [], set()
    for n, i in enumerate(steps):
        if monotonic() >= deadline:
            return ()
        value = statement(rows[i])
        if commands[i] == 'assume':
            # A repeated local name in a sibling was still in scope on
            # the flat pass. Estimate its new declaration for matching
            # here. Only the worker can add it during actual checking.
            if released:
                local = dict.fromkeys(t for t in ada.nonContTokens(value) if t in released)
                value = ''.join('[' + t + ']' for t in local) + value
                released.difference_update(ada.contextTokens(value))
            pending.append((i, value, len(ada.components(value))))
            continue
        if not pending or not value:
            continue
        following = steps[n + 1] if n + 1 < len(steps) else None
        if following is None or commands[following] == 'assume':
            options = [pair for k in wants if k > i for pair in wants[k]] + expected
        else:
            options = wants.get(following, ())
        while pending and options:
            for count, requested in options:
                if monotonic() >= deadline:
                    return ()
                # One inference may discharge several written premises.
                for k in range(len(pending)-1, -1, -1):
                    count -= pending[k][2]
                    if count <= 0:
                        break
                if count:
                    continue
                premise = ''.join(a[1] for a in pending[k:])
                candidate = premise + ':' + value
                # The writer's F and the kernel's equality binder need not
                # have the same spelling. Keep ambient names rigid.
                if candidate != requested and not ada.evidenceEquivalence(
                        candidate, requested, ada.nonContTokens(candidate) + ada.nonContTokens(requested)):
                    continue
                plan.extend(((pending[k][0], 'Proof'), (i+1, 'QED')))
                released.update(ada.contextTokens(premise))
                del pending[k:]
                value = '[' + requested + ']'
                break
            else:
                break
    return tuple(sorted(plan, key=lambda pair:(pair[0], pair[1] == 'Proof')))


def _leo_candidates(commands, start, end, guided=()):
    """Try the matching tree first, then local, nested and sibling alternatives."""
    assume = [i for i in range(start, end) if commands[i] == 'assume']
    finishes = [i + 1 for i in range(start, end)
                if commands[i] in ('conclude', 'prove', 'compute', 'deduce')]
    seen = set()
    if guided:
        seen.add(guided)
        yield guided
    for first in reversed(range(len(finishes))):
        close = finishes[first]
        openings = [i for i in assume if i < close - 1]
        if not openings:
            continue
        # Start with the nearest assumption, then try successive outer
        # assumptions and balanced groups of nested or sibling scopes.
        for count in range(1, min(4, len(openings)) + 1):
            at = openings[-count]
            choices = [((at, 'Proof'), (close, 'QED'))]
            if count > 1:
                nested = tuple((k, 'Proof') for k in openings[-count:])
                choices.append(nested + ((close, 'QED'),) * count)
                # Each conclusion may restate the result just discharged
                # by the previous one. Try one close per successive result,
                # after trying the innermost discharge by itself.
                if first + count <= len(finishes):
                    choices.append(nested + tuple((k, 'QED') for k in finishes[first:first+count]))
                siblings = []
                for left, right in zip(openings[-count:], openings[1-count:] + [close]):
                    if right not in finishes:
                        break
                    siblings.extend(((left, 'Proof'), (right, 'QED')))
                else:
                    choices.append(tuple(siblings))
            for choice in choices:
                if choice not in seen:
                    seen.add(choice)
                    yield choice


def _leo_verified(rows, claim, proof, link, numbers):
    head = rows[claim]
    # A repeated theorem may already be known and have no provedBy field.
    # The explicit link still checks this argument against its exact claim.
    if (rows[link]['kind'] != 'prooflink' or rows[link]['status'] != 'ok'
            or head['status'] != 'ok' or not head.get('value')
            or head.get('pending') or head.get('provisional') or head.get('dependencies')):
        return False
    return all((r['status'] == 'ok' or r['kind'] in ('goal', 'comment', 'blank')
                and r['status'] in ('idle', 'note')) and not any(r.get(key) for key in
                ('pending', 'provisional', 'dependencies', 'borrowed', 'deferred', 'proofOpen'))
               for r in rows[proof:link + 1])


class _LeoPlan:
    """Private checker rows occupy no author addresses or manuscript lines."""
    def __init__(self, lines, numbers, additions):
        self.lines, self.numbers, self.index, self.hidden = [], [], [], {}
        self.original = lines, numbers
        for i, (line, n) in enumerate(zip(lines, numbers)):
            for command, virtual in additions.get(i, ()):
                self.hidden[len(self.lines)] = i
                self.lines.append(command)
                self.numbers.append(virtual)
            self.index.append(len(self.lines))
            self.lines.append(line)
            self.numbers.append(n)

    def span(self, i):
        return range(self.index[i-1] + 1 if i else 0, self.index[i] + 1)

    def groups(self, groups):
        return [([j for i in positions for j in self.span(i)], complete)
                for positions, complete in groups] if groups else groups

    def project(self, rows):
        # Token scopes are a shared table. Every projected row keeps the
        # exact scope index produced while that command was being checked.
        out = [rows[j] for j in self.index]
        for j, i in self.hidden.items():
            out[i].setdefault('leoBoundaries', []).append(
                dict(rows[j], before=i, number=self.numbers[j]))
        lines, numbers = self.original
        for i, row in enumerate(out):
            receipt = row.get('confirmedReplay')
            if not receipt:
                continue
            # Preserve the original receipt identity and the complete Python
            # fragment, including any implicit openings and discharges.
            positions = {n:k for k,n in enumerate(numbers)}
            commands, code, facts = [], [], []
            pending, markers = [], []
            for (n, text), snippet, fact in zip(receipt['commands'], receipt['code'], receipt['rows']):
                if snippet:
                    pending.append(snippet)
                if n not in positions:
                    markers.append(dict(fact, number=n))
                    continue
                pos = positions[n]
                commands.append([n, lines[pos]])
                code.append('\n'.join(pending))
                facts.append(dict(fact, leoBoundaries=[dict(m, before=pos) for m in markers])
                             if markers else fact)
                pending, markers = [], []
            row['confirmedReplay'] = dict(receipt, commands=commands, code=code, rows=facts)
        return out


def _leo_probe(run, lines, numbers, options, memory=None):
    """Try only the affected proof on the strict branch. Restore even a failed trial."""
    from copy import copy
    deadline = monotonic() + .65
    attempts = 0
    additions, accepted = {}, []
    positions = {n:i for i,n in enumerate(numbers)}
    used = set(numbers)
    # A synthetic number cannot accidentally repair an invalid reference.
    for text in lines:
        used.update(re.findall(r'@(\d+(?:\.\d+)*)', text))
    for proof, text in enumerate(lines):
        if attempts >= 32 or monotonic() >= deadline:
            break
        header = _LEO_CHECKING.fullmatch(text)
        if not header:
            continue
        claim = positions.get(header[1])
        if claim is None or claim >= proof or run.rows[claim]['kind'] != 'theorem':
            continue
        link = next((k for k in range(proof + 1, min(len(lines), proof + 67))
                     if lines[k].lower() == 'proof of @'+header[1]+' by @'+numbers[proof]), None)
        if (link is None or not re.fullmatch(r'QED(?: !directions .+)?', lines[link-1].strip(), re.I)
                or run.rows[link]['status'] == 'ok'):
            continue
        commands = {k:_parse(lines[k].removesuffix('\ufe01'))[0] for k in range(proof+1, link-1)}
        if 'assume' not in commands.values():
            continue
        if any(cmd not in ('assume', 'conclude', 'prove', 'compute', 'deduce', 'goal', 'comment', 'blank')
               for cmd in commands.values()):
            continue
        # The original suffix and all of its mutations are held by the
        # same rollback log used by the worker for provisional checking.
        guided = _leo_guided(commands, run.rows, run.rows[claim], deadline)
        original = run.undo(proof, True)
        try:
            for choice in _leo_candidates(commands, proof+1, link-1, guided):
                if attempts >= 32 or monotonic() >= deadline:
                    break
                attempts += 1
                proposal = {}
                serial = 0
                for i, cmd in choice:
                    while True:
                        serial += 1
                        virtual = numbers[proof]+'.0.0.'+str(serial)
                        if virtual not in used:
                            break
                    proposal.setdefault(i, []).append((cmd, virtual))
                trial = _LeoPlan(lines[:link+1], numbers[:link+1], proposal)
                context = dict(options, expand=False)
                # An unsuccessful proposal must neither spend a whole
                # search allowance nor publish advice, recipes or progress.
                budget = context['report'] = _DocumentBudget(None)
                if memory is not None:
                    private = copy(memory)
                    for key in ('progress', 'search_found', 'search_sample', 'check_sample', 'proof_progress'):
                        setattr(private, key, None)
                    for key in ('recipes', 'sizes', 'fresh'):
                        setattr(private, key, getattr(memory, key).copy())
                    budget.memory = private
                if hasattr(options['report'], 'replay_lines'):
                    budget.replay_lines = options['report'].replay_lines
                context['seconds'] = min(options['seconds'], .06, max(0, deadline - monotonic()))
                try:
                    _run_lines(trial.lines, trial.numbers, resume=run, **context)
                    if _leo_verified(run.rows, claim, proof, trial.index[link], trial.numbers):
                        additions.update(proposal)
                        accepted.append((claim, proof, link))
                        break
                except (ValueError, TypeError, KeyError, IndexError, RecursionError, _TimedOut):
                    pass
                finally:
                    run.undo(proof)
        finally:
            run.redo(original)
    return additions, accepted


def _leo_document(cache, lines, numbers, boolean, imports, seconds, report, expand, retry):
    cache = cache or DocumentCache()
    numbers = list(map(str, numbers))
    settings = boolean, imports, seconds, report, expand, retry
    # The memo contains only a placement of delimiters. It conveys no facts.
    # Reuse the normal strict prefix across checks and later unrelated edits.
    memo = getattr(cache, '_leo_plan', None)
    if memo and not retry and cache.key == (boolean, imports) and cache.seconds == seconds:
        prefix, addresses, additions, accepted = memo
        end = len(prefix)
        if (prefix == lines[:end] and addresses == numbers[:end] and
                not any(s.endswith('\ufe02') for s in lines[end:]) and
                not any(n in numbers[end:] for pairs in additions.values() for _, n in pairs)):
            result = _leo_apply(cache, _LeoPlan(lines, numbers, additions), accepted, settings)
            if result is not None:
                return result
    cache._leo_plan = None
    flat = cache.check(lines, numbers, *settings)
    if ('rows' not in flat or getattr(cache, 'conditional_line', None) is not None or
            getattr(cache, 'batch_partial', False) or not any(r['kind']=='prooflink' and
                r['status'] != 'ok' for r in cache.run.rows)):
        return flat
    saved = ada._Exp, ada._notebook, ada._expNo
    ada._Exp, ada._notebook, ada._expNo = cache.registry, cache.notebook, cache.run.expno
    try:
        opts = dict(cache.options, seconds=seconds, report=_DocumentBudget(None))
        additions, accepted = _leo_probe(cache.run, lines, numbers, opts, cache)
    finally:
        ada._Exp, ada._notebook, ada._expNo = saved
    if not accepted:
        return flat
    plan = _LeoPlan(lines, numbers, additions)
    checked = _leo_apply(cache, plan, accepted, settings)
    if checked is None:
        return cache.check(lines, numbers, *settings)
    end = accepted[-1][2] + 1
    cache._leo_plan = lines[:end], numbers[:end], additions, accepted
    return checked


def _leo_apply(cache, plan, accepted, settings):
    index = plan.index
    prev = {}
    for name in ('capture_groups', 'proof_progress', 'restored', 'copies'):
        setting = getattr(cache, name, None)
        if not setting:
            continue
        prev[name] = setting
        if name == 'capture_groups':
            cache.capture_groups = plan.groups(setting)
        elif name == 'proof_progress':
            cache.proof_progress = plan.groups(setting[0]), setting[1]
        elif name == 'restored':
            cache.restored = {index[k]:v for k,v in setting.items()}
        else:
            cache.copies = {index[k]:(index[h], row, code) for k,(h,row,code) in setting.items()}
    try:
        checked = cache.check(plan.lines, plan.numbers, *settings)
    finally:
        for name, value in prev.items():
            setattr(cache, name, value)
    if not all(_leo_verified(cache.run.rows, index[c], index[h], index[t], plan.numbers)
               for c,h,t in accepted):
        # Context-sensitive searches can change on replay. Never substitute
        # their partial outcome for the author's original diagnostic.
        return None
    cache.leo_index = index
    cache.reused = sum(i < cache.reused for i in index)
    checked['rows'] = plan.project(checked['rows'])
    return checked


def _leo_import(lines, numbers, **options):
    """An inherited source must pass the same check before it exports facts."""
    if options.get('exact') or not any(_LEO_CHECKING.fullmatch(line) for line in lines):
        return (*_run_lines(lines, numbers, **options), None)
    run = _Run(options)
    plan = None
    rows, scopes, frame = _run_lines(lines, numbers, resume=run, **options)
    if any(r['kind'] == 'prooflink' and r['status'] != 'ok' for r in rows):
        private = {key:value for key,value in options.items() if key not in
                   ('records', 'proof_progress', 'progress')}
        additions, accepted = _leo_probe(run, lines, numbers, private)
        if accepted:
            plan = _LeoPlan(lines, numbers, additions)
            run.undo(accepted[0][1])
            rows, scopes, frame = _run_lines(plan.lines, plan.numbers, resume=run, **private)
            if not all(_leo_verified(rows, plan.index[c], plan.index[h], plan.index[t], plan.numbers)
                       for c,h,t in accepted):
                raise ValueError('An inferred subproof could not be replayed.')
            if options.get('records') is not None:
                options['records'][:] = [getattr(step, 'event', None) for step in run.log]
    options['history'].update(run.history)
    return rows, scopes, frame, plan
