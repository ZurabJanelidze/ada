"""Cole v1. Try short derivations across methods before extending a search.

The rounds are a scheduling policy. They add no rules or evidence. The
number of applications is a preference, not a guarantee of minimality.
"""
from time import monotonic

import ada_anna as anna
import ada_search as leo
from ada import _ProofContext, _SearchLimit, _check_inferences, components, contextTokens, isInf


def _candidate(trial, request, method, depth, attempts, end):
    """Try one method on an isolated branch and replay its actual steps."""
    from ada_editor_engine import _proof_recipe, _reuse_proof

    branch = trial._branch()
    parts = components(request)
    tree = None
    if method is leo._LocalPlans.solve:
        search = leo._LocalPlans(attempts, end)
        conditional = all(map(isInf, parts))
        plan = search.solve(branch, request, depth) if conditional else None
        tree, label = search.tree, 'Direct proof'
        if not plan:
            # Try short chains through earlier rules as well as local ones.
            # Keep repeated scans small in a large inherited context.
            available = trial._available()
            if len(available) > 64:
                view = anna._shortlist(trial, request, end)
                if view is None:
                    return
                available = view._available()
            facts = tuple(x for x in available if not leo._isDeclarationToken(x))
            pins = frozenset(leo._scope_tokens(trial._fixed_tokens))
            levels = depth if conditional else depth - 1
            result = search.all(parts, pins, facts, levels, set())
            if result:
                steps, tree = result
                plan = [*steps, ['restate', str(request)]]
                label = 'Rule matching'
    elif method is leo._CombiningSearch.solve:
        search = leo._CombiningSearch(attempts, end)
        if not search.solve(branch, request, depth):
            return
        plan = _proof_recipe(branch, 0)
        tree, label = search.tree, 'Direct proof'
    elif method is leo._transport_search:
        # Transport only requires the common attempt counter and deadline.
        if not method(leo._LocalPlans(attempts, end), branch, request, depth):
            return
        plan, label = _proof_recipe(branch, 0), 'Equality substitution'
    else:
        search = leo._WithTheorems(trial, attempts, end)
        if parts and not any(map(isInf, parts)) and not contextTokens(request):
            # A ground conclusion has no introductory block to supply a pool.
            facts = tuple(x for x in trial._available() if not isInf(x))
            if not search._shortcut(branch, parts, facts, chain=depth > 2):
                return
            if branch._steps[-1] != ('conclusion', request):
                branch._restate((request,), '')
        elif not search.solve(branch, request, depth):
            return
        plan, label = _proof_recipe(branch, 0), 'Rule matching'

    if not plan or monotonic() >= end:
        return
    plan = leo._checked_plan(trial, request, plan)
    if not plan:
        return
    if tree:
        label = tree[0]['strategy']
    else:
        label, tree = leo._proposal_trace(label, plan, trial._fixed_tokens)
    private = trial._branch()
    private._context = _ProofContext(None)
    private._definitions = ()
    try:
        local = _reuse_proof(private, request, plan)
    except (ValueError, _SearchLimit, RecursionError):
        local = False
    return ('direct' if local else 'reuse', label, plan), tree


def _rounds(trial, request, report, end, depth, attempts, record, advice):
    """Increase the depth and work allowance for all eligible methods together."""
    methods = [leo._LocalPlans.solve, leo._WithTheorems.solve]
    if all(map(isInf, components(request))):
        methods.extend((leo._transport_search, leo._CombiningSearch.solve))
    if advice:
        methods = leo._prioritise(methods, advice)

    # Opening the outer assumption can take one level before an application.
    # Unspent time carries forward. Each method gets a fresh attempt counter.
    targets = [n for n in (1, 2, 4) if n + 1 <= depth]
    weight = sum(targets) * len(methods)
    options, traces = [], {}
    for target in targets:
        for method in methods:
            now = monotonic()
            if now >= end or attempts < 1:
                break
            stop = now + (end - now) * target / weight
            cap = min(2048 * target, attempts * target // weight)
            weight -= target
            attempts -= cap
            if not cap:
                continue
            try:
                result = _candidate(trial, request, method, target + 1, cap, stop)
            except (ValueError, KeyError, IndexError, TypeError, _SearchLimit, RecursionError, TimeoutError):
                continue
            if result:
                choice, tree = result
                options.append(choice)
                traces[id(choice[2])] = tree
                # A short search can still solve several independent goals.
                # Keep a longer proof while giving other methods a chance.
                if leo.cost(choice[2])[0] <= target:
                    break
        if any(leo.cost(plan)[0] <= target for _, _, plan in options):
            break
    return leo._record(report, None, None, others=options, traces=traces, record_alternate=record)


def propose(trial, request, hints, row, budget, *, similar, pattern, max_depth,
            max_attempts, record_alternate=None, nearby=(), advice=None):
    """Share one clock and the same anonymous proof interface as Leo and Anna."""
    from ada_editor_engine import _reuse_proof

    if budget <= 0 or max_attempts < 1:
        return None
    if hints or similar or pattern is not None:
        return leo.propose(trial, request, hints, row, budget, similar=similar,
                           pattern=pattern, max_depth=max_depth, max_attempts=max_attempts,
                           record_alternate=record_alternate)
    if not leo._eligible_goal(trial, request):
        return None
    finish = monotonic() + budget
    scope = leo._AnonymousScope(trial, request)
    trial, request = scope.trial, scope.request
    _check_inferences(request, trial._fixed_tokens)
    report, alternatives = {}, []
    record = alternatives.append if record_alternate else None
    result = None
    remaining = finish - monotonic()
    if remaining <= 0:
        return None

    # Repeating established evidence costs no applications.
    if set(components(request)).issubset(trial._available()):
        plan = [['restate', str(request)]]
        if _reuse_proof(trial._branch(), request, plan):
            label, tree = leo._proposal_trace('Direct proof', plan, trial._fixed_tokens)
            result = leo._record(report, None, None, others=[('reuse', label, plan)],
                                 traces={id(plan): tree}, record_alternate=record)

    # Keep over half of both resources for the full search. These allowances
    # are ceilings, never extra time or attempts added to the user's request.
    reserve = finish - remaining * 0.55
    attempts = max_attempts
    if not result and nearby and max_depth >= 2 and attempts >= 640:
        cap = min(4096, max_attempts // 10)
        attempts -= cap
        result = leo._nearby_proof(trial, scope.preferred(nearby), request, report,
                                   max(0, reserve - monotonic()), 2, cap, record)
    if not result and max_depth >= 2 and max_attempts >= 64:
        cap = min(65536, max_attempts // 5)
        attempts -= cap
        end = min(reserve, monotonic() + min(1.5, remaining * 0.20))
        result = _rounds(trial, request, report, end, max_depth, cap, record, advice)
    if not result and max_depth >= 7 and max_attempts >= 512 and monotonic() < reserve:
        cap = min(120000, 3 * max_attempts // 20)
        attempts -= cap
        end = min(reserve, monotonic() + min(1.8, remaining * 0.15))
        try:
            result = anna._local_joins(trial, request, report, end, record, cap)
        except (ValueError, KeyError, TypeError, IndexError, StopIteration, _SearchLimit, RecursionError, TimeoutError):
            pass
    left = finish - monotonic()
    if not result and left > 0:
        result = leo._search_anonymous(trial, request, (), report, left, similar=False,
                                       pattern=None, max_depth=max_depth, max_attempts=attempts,
                                       record_alternate=record, advice=advice)
    if result:
        if 'economy' in report:
            row['economy'] = report['economy']
            row['economy']['engineVersion'] = 1
        for choice in alternatives:
            record_alternate(scope.translate(choice))
        return scope.translate(result)
