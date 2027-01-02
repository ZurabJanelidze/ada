"""Shared replay of new proposals and bounded comparisons for automatic Leo searches.

Compare the new fragment, including embedded arguments, using the same units
as the complexity graph. Always replay from the original evidence boundary.
"""


def _without_dummy_inputs(plan, fixed, local=frozenset()):
    """Drop unused input declarations in proposed subarguments, never in saved proofs."""
    def mentions(value):
        # Include explicit application inputs, abstractions, witness selections
        # and inner subproofs. A shadowed name can conservatively stay.
        if isinstance(value, str):
            yield from ada.reservedTokens(value)
        elif isinstance(value, (list, tuple, dict)):
            for part in value.values() if isinstance(value, dict) else value:
                yield from mentions(part)

    changed = None
    for i, op in enumerate(plan):
        if op[0] != 'argument':
            continue
        _, body, selected = op
        first = body[0][1] if body and body[0][0] == 'assume' else ''
        names = {p for p in ada.contextTokens(first) if p not in fixed and p not in local}
        revised = _without_dummy_inputs(body, fixed, local | names)
        if names:
            parts = ada.components(first)
            assertions = [p for p in parts if p not in names]
            used = set(mentions((assertions, revised[1:], selected)))
            unused = names - used
            if unused:
                premise = ada._state([p for p in parts if p not in unused])
                opening = [['assume', str(premise)]] if premise or _EXPLICIT_EMPTY else []
                revised = opening + list(revised[1:])
        # Some engines close by selecting earlier facts directly. Give
        # them an explicit citation so the inserted text can be rechecked.
        empty = not revised or len(revised) == 1 and revised[0][0] == 'assume' and not revised[0][1]
        if selected and empty and not ada.contextTokens(selected):
            revised = [*revised, ['restate', selected]]
            selected = None
        if revised is not body:
            if changed is None:
                changed = list(plan)
            changed[i] = ['argument', revised, selected]
    return plan if changed is None else changed


def _replay_proposal(A, request, plan, row):
    """All engines must establish the exact requested result from the same evidence."""
    if _EXPLICIT_EMPTY or getattr(ada, '__version__', None) == '62':
        start = len(A._transcript_parts)
        try:
            revised = _without_dummy_inputs(plan, A._fixed_tokens)
            accepted = revised is not plan and _reuse_proof(A, request, revised)
        except (ValueError, TypeError, IndexError, KeyError, RecursionError, ada._SearchLimit):
            accepted = False
        if accepted:
            report = row.get('economy', {})
            if 'selected_units' in report:
                report['selected_units'] = _proof_units('@[' + ''.join(A._transcript_parts[start:]) + ']')
            return True
    return _reuse_proof(A, request, plan)


def _leo_single_step(A, request, rules, deadline):
    branch = A._branch()
    try:
        branch.restate(request)
        if branch._steps[-1][1] == request:
            return _proof_recipe(branch, 0)
    except (ValueError, ada._SearchLimit):
        pass
    for rule in rules:
        if monotonic() >= deadline:
            break
        if not ada.isInf(rule):
            continue
        branch = A._branch()
        try:
            inputs = _word_match(branch, rule, (), target=request)
            result = branch._apply(rule, *inputs, full_only=True)
            if result != request:
                # The rule may return multiple conclusions or rename a binder.
                branch.restate(request)
            plan = _proof_recipe(branch, 0)
            if _reuse_proof(A._branch(), request, plan):
                return plan
        except (ValueError, TypeError, IndexError, KeyError, RecursionError, ada._SearchLimit):
            continue


def _leo_observation_step(A, request, nearby, memory, sources, until):
    chosen = getattr(memory, 'leo_observations', ())
    if not chosen or not hasattr(nearby, 'observations'):
        return
    rules = nearby.observations(chosen, sources)
    if rules and monotonic() < until:
        return _leo_single_step(A, request, rules, until)


def _leo_edits(plan):
    """Test deletions from the end, including redundant nested arguments."""
    for i in range(len(plan)-1, -1, -1):
        step = plan[i]
        if step[0] == 'assume':
            continue
        if i+1 < len(plan):
            yield plan[:i]+plan[i+1:]
        if step[0] == 'argument':
            for local in _leo_edits(step[1]):
                yield plan[:i]+[['argument', local, step[2]]]+plan[i+1:]


def _leo_minimise(A, request, first, row, alternatives, deadline):
    from ada_search import cost

    def units(plan):
        branch = A._branch()
        if _reuse_proof(branch, request, plan):
            return _proof_units('@[' + ''.join(branch._transcript_parts) + ']')

    # A lone application or citation already has the smallest possible
    # transcript for this result. A lone embedded proof need not be minimal.
    if (len(first) == 1 and first[0][0] in ('apply', 'restate', 'introduce')
            or len(first) > 96 or monotonic() >= deadline):
        return first
    best = first
    route = strategy = None
    try:
        initial = score = units(first)
        if score is None:
            return first

        def consider(plan, how, label):
            nonlocal best, score, route, strategy
            if plan and plan != best and monotonic() < deadline:
                try:
                    measured = units(plan)
                except (ValueError, TypeError, KeyError, IndexError, ada._SearchLimit):
                    return
                if measured is not None and measured < score:
                    best, score, route, strategy = plan, measured, how, label

        # Try a single application even for goals that are themselves
        # inferences. The ordinary solver may have opened a subargument.
        now = monotonic()
        if now < deadline:
            short = _leo_single_step(A, request, reversed(A._available()), now+(deadline-now)*.4)
            consider(short, 'reuse', 'Rule matching')
        for how, label, candidate in alternatives:
            if monotonic() >= deadline:
                break
            consider(candidate, how, label)
        for _ in range(3):
            previous = best
            for index, candidate in enumerate(_leo_edits(previous)):
                if index >= 12 or monotonic() >= deadline:
                    break
                consider(candidate, route or row.get('economy', {}).get('route', 'direct'),
                         strategy or row.get('economy', {}).get('strategy', 'Direct proof'))
                if best is not previous:
                    break
            if best is previous:
                break
    except (_TimedOut, RecursionError, ValueError, TypeError, IndexError, KeyError, ada._SearchLimit):
        # An interrupted comparison cannot invalidate a successful search.
        if best is first:
            return first
    report = row.setdefault('economy', {})
    report.update(initial_units=initial, selected_units=score)
    if best is not first:
        report.update(initial_strategy=report.get('strategy'), initial_count=report.get('selected_count'),
                      initial_depth=report.get('selected_depth'))
        count, depth = cost(best)
        report.pop('strategy_tree', None)
        report.update(route=route, strategy=strategy, selected_count=count, selected_depth=depth)
        if route in ('reuse', 'direct') and (report.get(route+'_count') is None or
                (count, depth) < (report[route+'_count'], report[route+'_depth'])):
            report[route+'_count'], report[route+'_depth'] = count, depth
    return best
