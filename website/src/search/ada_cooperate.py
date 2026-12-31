"""Share checked subproofs between searches for one automatic goal.

A contribution is a proposed recipe in the goal's anonymous vocabulary.
It is useful only within this request. Every receiving lane must be able
to replay it with its own visible evidence, including any local premises.
"""
from time import monotonic

import ada
import ada_search as leo
from ada_editor_engine import _reuse_proof
from ada_milo_catalogue import METHODS


_FAILURES = (ValueError, TypeError, KeyError, IndexError, AttributeError,
             ada._SearchLimit, RecursionError, TimeoutError)


def _priorities(advice, index, count, turn):
    """Give each additional lane a different first set of eligible methods."""
    if not index:
        return advice
    ranked = dict(advice or {})
    methods = dict.fromkeys(method for group in METHODS.values() for method in group)
    for j, method in enumerate(methods):
        if (j + turn) % count == index - 1:
            ranked.setdefault(method, (5, 0))
    return ranked


def _open(scope):
    goals = ada.components(scope.request)
    if len(goals) == 1 and ada.isInf(goals[0]):
        fixed = frozenset(leo._scope_tokens(scope.trial._fixed_tokens))
        goal = ada._freshen_local_groups(goals[0], fixed)
        before, after = ada._inference_parts(goal)
        if (before or leo._EXPLICIT_EMPTY_ASSUMPTION) and after and not ada.contextTokens(after):
            child = ada.argument(scope.trial._branch(), theme='fitch', dialect='original')
            child.assume(before)
            return child, after, before
    return scope.trial, scope.request, None


def _tasks(context, target, end, attempts):
    """Find separate conjuncts and instantiated missing inputs of visible rules."""
    jobs, joins = {}, []
    if ada.contextTokens(target):
        return jobs, joins
    fixed = frozenset(leo._scope_tokens(context._fixed_tokens))
    known, rules = set(), []
    for fact in context._available():
        if monotonic() >= end:
            return jobs, joins
        if not ada._isDeclarationToken(fact):
            known.add(ada._proof_signature(fact, fixed))
        if ada.isInf(fact):
            rules.append(fact)
    goals = ada.components(target)
    planner = leo._LocalPlans(min(attempts, 4096), end)

    def add(goal):
        if goal and not ada._isDeclarationToken(goal) and ada._proof_signature(goal, fixed) not in known:
            statement = ada._state(goal)
            if statement != target:
                jobs.setdefault(str(statement), statement)

    if len(goals) > 1:
        for part in goals:
            add(part)
    elif goals:
        rules = tuple(dict.fromkeys(reversed(rules)))
        # A single premise can itself require several independent facts.
        # Look one level further back to give other lanes useful work.
        queue = [goals[0]]
        try:
            for current in queue:
                for law in rules:
                    planner._try()
                    for args, needs in planner.demands(law, current, fixed):
                        if current == goals[0]:
                            joins.append(['apply', str(law), list(map(str, args)), []])
                        for item in needs:
                            add(item)
                        if len(jobs) >= 24 or len(joins) >= 24:
                            return jobs, joins
                if current == goals[0]:
                    queue.extend(ada.components(g)[0] for g in jobs.values())
        except _FAILURES:
            pass
    return jobs, joins


def _checked(context, goal, recipe):
    """On success the kernel commits to this disposable branch alone."""
    try:
        return bool(recipe) and _reuse_proof(context, goal, recipe)
    except _FAILURES:
        return False


def _trace(report):
    score = report.get('economy', {})
    return score.get('strategy_tree') or [
        {'strategy': score.get('strategy', 'General search'), 'children': []}]


def _combine(context, goal, accepted, steps, tree, index, end):
    """Discard whole unused contributions before reporting cost or credit."""
    used = list(accepted)

    def recipe(entries):
        return [op for item in entries for op in item['recipe']] + steps

    validated = context._branch()
    if not _checked(validated, goal, recipe(used)):
        return None
    for j in reversed(range(len(used))):
        if monotonic() >= end:
            return None
        less = used[:j] + used[j + 1:]
        candidate = context._branch()
        if _checked(candidate, goal, recipe(less)):
            used = less
            validated = candidate
    lanes = {index}
    children = []
    for item in used:
        lanes.update(item.get('lanes', [item['lane']]))
        children.extend(item['tree'])
    if leo._uniform_search():
        from ada_editor_engine import _proof_recipe
        # Preserve named inputs from the successful replay in shared work.
        combined = _proof_recipe(validated, 0)
    else:
        combined = recipe(used)
    return dict(goal=str(goal), recipe=combined, tree=children + tree,
                lane=index, lanes=sorted(lanes))


def advise(trial, request, propose, budget, config, row, *, max_depth, max_attempts,
           advice=None, nearby=()):
    """Return (complete recipe, None) or (None, checked partial contribution).

    The caller retains responsibility for actual proof insertion and replay.
    No information from a previous request is consulted or retained here.
    """
    from contextlib import nullcontext
    policy = nullcontext()
    if getattr(propose, '__module__', None) in ('ada_jake', 'ada_iris'):
        import ada_saturation
        if not ada_saturation.saturated(request, trial._fixed_tokens):
            return None, None
        policy = ada_saturation.scope()
    with policy:
        return _advise(trial, request, propose, budget, config, row, max_depth,
                       max_attempts, advice, nearby)


def _advise(trial, request, propose, budget, config, row, max_depth, max_attempts,
            advice, nearby):
    if not leo._eligible_goal(trial, request):
        return None, None
    end = monotonic() + budget
    index, count = config['index'], config['count']
    turn, finish = config.get('round', 0), config.get('finish', False)
    # A mixed team's opening round gives each engine its own search order.
    priorities = advice if config.get('whole') else _priorities(advice, index, count, turn)

    def solve(context, statement, report, nearby=()):
        left = end - monotonic()
        if left <= 0:
            return None
        # The engine masks an already anonymous subgoal a second time. Keep
        # both display maps available without allocating any proof names.
        observer = leo._SearchObserver.active
        if observer is not None and context is not trial:
            def display(value):
                text = observer.spelling(value)
                if text:
                    observer.callback(text)
            leo.set_search_observer(display)
        try:
            return propose(context._branch(), statement, (), report, left, similar=False,
                           pattern=None, max_depth=max_depth, max_attempts=max_attempts,
                           advice=priorities, nearby=nearby)
        finally:
            leo._SearchObserver.active = observer

    def ordinary():
        # In particular lane zero keeps the engine's native search order.
        return solve(trial, request, row, nearby), None

    # Iris needs her compressed vocabulary. Tess plans independent
    # selections together, so splitting them into serial subproofs would
    # defeat her search. Both lanes always tackle the complete goal.
    if getattr(propose, '__module__', None) in ('ada_iris', 'ada_tess'):
        return ordinary()
    if config.get('whole') or count <= 1 or budget <= 0 or max_depth < 3 or max_attempts < 64:
        return ordinary()
    shared = config.get('shared', ())
    if finish and not shared:
        return ordinary()
    try:
        scope = leo._AnonymousScope(trial, request)
        context, target, before = _open(scope)
        jobs, joins = _tasks(context, target, min(end, monotonic() + min(0.45, budget * 0.18)),
                             max_attempts)
        if not jobs:
            return ordinary()

        branch = context._branch()
        accepted = []
        for entry in shared[:24]:
            if monotonic() >= end:
                return None, None
            goal = jobs.get(entry.get('goal'))
            if goal and _checked(branch, goal, entry.get('recipe')):
                accepted.append(entry)
                del jobs[entry['goal']]

        result = None
        if accepted:
            # Conjuncts can be selected directly. A single consequence may
            # need one final application with the collected premises.
            for call in [None, *joins]:
                if monotonic() >= end:
                    return None, None
                steps = ([call] if call else []) + [['restate', str(target)]]
                result = _combine(context, target, accepted, steps, [], index, end)
                if result:
                    break

        if not result and not finish and index < len(jobs):
            subgoal = list(jobs.values())[index]
            report = {}
            recipe = solve(branch, subgoal, report)
            if recipe:
                contribution = _combine(context, subgoal, accepted, recipe, _trace(report), index, end)
                return None, contribution
            return None, None

        if not result and accepted:
            report = {}
            recipe = solve(branch, target, report)
            if recipe:
                result = _combine(context, target, accepted, recipe, _trace(report), index, end)

        if result and monotonic() < end:
            recipe = result['recipe']
            if before is not None:
                recipe = [['argument', [['assume', str(before)], *recipe], None],
                          ['restate', str(scope.request)]]
            recipe = scope.translate(recipe)
            if _checked(trial._branch(), request, recipe):
                label = 'Sequential discharge' if len(ada.components(target)) > 1 else 'Premise completion'
                tree = [{'strategy': label, 'children': result['tree']}]
                private = trial._branch()
                private._context = ada._ProofContext(None)
                private._definitions = ()
                route = 'direct' if _checked(private, request, recipe) else 'reuse'
                leo._record(row, None, None, others=[(route, label, recipe)], traces={id(recipe): tree})
                if propose.__module__ == 'ada_anna':
                    row['economy']['engineVersion'] = 4
                elif propose.__module__ in ('ada_cole', 'ada_lisa', 'ada_jake'):
                    row['economy']['engineVersion'] = 1
                row['economy']['contributors'] = len(result['lanes'])
                return recipe, None
    except _FAILURES:
        # An unsupported decomposition cannot prevent ordinary proof search.
        pass
    return ordinary()
