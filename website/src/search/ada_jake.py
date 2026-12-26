"""Jake v1. Plan with fully applied terms in an anonymous vocabulary.

A direct pass uses only local premises. The next pass retrieves evidence
by head, arity and argument position. Retrieval is an ordering heuristic:
a missed match can still use the entire saturated context on the common
agenda. Only the editor's ordinary checked operations can prove a result.
"""

from collections import defaultdict
from functools import lru_cache
from time import monotonic

import ada
import ada_anna as anna
import ada_saturation as saturation
import ada_search as leo


@lru_cache(maxsize=4096)
def _shape(text):
    """Record the full tree of rigid positions, stopping at each binder.

    A compound argument may itself be a rule. Its local names are not
    rigid positions of the enclosing term. The ordinary matcher handles
    all binding, possible substitutions and repeated parameters.
    """
    nodes = ada._expressionStructure(text)
    todo = [(0, ())]
    out = []
    while todo:
        i, path = todo.pop()
        node = nodes[i]
        if ada._fixedSemanticToken(node.token):
            continue
        out.append((path, node.token, len(node.children)))
        todo.extend((child, path + (slot,)) for slot, child in enumerate(node.children))
    return tuple(out)


class _Plans(leo._LocalPlans):
    """Skip impossible matches before allocating substitutions."""

    def demands(self, rule, goal, fixed):
        # A parameter can stand for a compound term or a predicate. Once
        # it is encountered, none of its descendants constrain this match.
        if not ada.isInf(goal):
            _, rhs = ada._inference_parts(rule)
            aim = dict((p, (t, n)) for p, t, n in _shape(goal))
            for output in ada.components(rhs):
                paths = _shape(output)
                if not paths or paths[0][1] not in fixed:
                    break
                rigid = set()
                for path, token, arity in paths:
                    if token not in fixed or path and path[:-1] not in rigid:
                        continue
                    if aim.get(path) != (token, arity):
                        break
                    rigid.add(path)
                else:
                    break
            else:
                return
        yield from super().demands(rule, goal, fixed)


def _features(value, fixed):
    """Collect heads and parent-slot-child triples in one parsed tree."""
    nodes = ada._expressionStructure(value)
    heads, edges = set(), set()
    for node in nodes:
        if node.token not in fixed or node.bare and node.children:
            continue
        key = (node.token, len(node.children))
        heads.add(key)
        for slot, i in enumerate(node.children):
            child = nodes[i]
            if child.token in fixed:
                edges.add((key, slot, child.token, len(child.children)))
    return heads, edges


def _index(trial, request, end):
    """Retrieve providers of a goal, then providers of their conditions.

    Each query has its own inverted index. Scope and preference order
    belong to the current argument. Neither proof history nor names of
    declarations enter the scores. Ties follow the order of evidence.
    """
    view = anna._Preview(trial)
    fixed = frozenset(leo._scope_tokens(trial._fixed_tokens))
    wanted, edges = _features(request, fixed)
    if not wanted:
        return None
    # A definition can introduce new heads needed for the same goal.
    bodies = {d.token: d.body for d in trial._definitions}
    active = set(wanted)
    stack = list(wanted)
    while stack:
        if monotonic() >= end:
            raise ada._SearchLimit
        head, _ = stack.pop()
        if head in bodies:
            more, _ = _features(bodies[head], fixed)
            stack.extend(more - active)
            active.update(more)

    facts, rules, schematic = [], [], []
    providers, positions = defaultdict(list), defaultdict(list)
    for item in view.statements:
        if monotonic() >= end:
            raise ada._SearchLimit
        if not ada.isInf(item):
            if not ada._isDeclarationToken(item):
                facts.append(item)
            continue
        # Retain even a schematic conclusion if its guard is relevant.
        heads, links = _features(item, fixed)
        if not heads:
            schematic.append(item)
            continue
        j = len(rules)
        rules.append(item)
        for head in heads:
            providers[head].append(j)
        for link in links & edges:
            positions[link].append(j)
    scores = defaultdict(int)
    for head in active:
        bucket = providers.get(head, ())
        for j in bucket:
            scores[j] += (4 if head in wanted else 1) * (1 + 1024 // len(bucket))
    for bucket in positions.values():
        for j in bucket:
            scores[j] += 4 * (1 + 1024 // len(bucket))
    # Expand the best matches a single hop. Suppress no law permanently.
    chosen = sorted(scores, key=lambda j: (-scores[j], j))[:16]
    support = set()
    for j in chosen:
        lhs, _ = ada._inference_parts(rules[j])
        support.update(_features(lhs, fixed)[0])
    helpers = defaultdict(int)
    for head in support - wanted:
        bucket = providers.get(head, ())
        for j in bucket:
            if j not in chosen:
                helpers[j] += 1 + 1024 // len(bucket)
    chosen.extend(sorted(helpers, key=lambda j: (-helpers[j], j))[:8])
    view.statements = tuple(facts) + tuple(rules[j] for j in chosen)
    # Symbol-free evidence can shorten a derivation even though it
    # contributes no symbols to the retrieval index.
    view.schematic_evidence = tuple(schematic)
    view.schematic = False
    return view


def _direct(trial, request, report, end, depth, attempts, record):
    """Return the first replayable local plan, without an economy tournament."""
    from ada_editor_engine import _proof_recipe, _reuse_proof

    if not all(map(ada.isInf, ada.components(request))):
        return
    private = trial._branch()
    private._context = ada._ProofContext(None)
    private._definitions = ()
    procedures = (_Plans, leo._witness_search, leo._transport_search,
                  leo._WithTheorems.solve, leo._CombiningSearch)
    for i, method in enumerate(procedures):
        now = monotonic()
        if now >= end:
            break
        until = now + (end - now) / (len(procedures) - i)
        cap = min(4096, attempts // len(procedures))
        branch = private._branch()
        try:
            label = 'Direct proof'
            tree = None
            if method is _Plans:
                search = _Plans(cap, until)
                steps = search.solve(private, request, depth)
                if not steps or not _reuse_proof(branch, request, steps):
                    continue
                tree = search.tree
            elif method is leo._CombiningSearch:
                search = method(cap, until)
                if not search.solve(branch, request, depth):
                    continue
                tree = search.tree
            else:
                search = leo._WithTheorems(private, cap, until)
                if not method(search, branch, request, depth):
                    continue
                if method is leo._witness_search:
                    label = 'Witness selection'
                elif method is leo._transport_search:
                    label = 'Equality substitution'
            plan = _proof_recipe(branch, 0)
            if not plan or monotonic() >= end:
                continue
            if method is not _Plans and not _reuse_proof(private._branch(), request, plan):
                continue
            if tree:
                label = tree[0]['strategy']
            else:
                label, tree = leo._proposal_trace(label, plan, trial._fixed_tokens)
            return leo._record(report, plan, None, direct_label=label,
                               traces={id(plan): tree}, record_alternate=record)
        except (ValueError, KeyError, ada._SearchLimit, RecursionError, TimeoutError):
            continue


def _has_operator_input(trial, request):
    """Detect free operators carried by an inference in argument position."""
    pins = frozenset(leo._scope_tokens(trial._fixed_tokens))
    for part in ada.components(request):
        root = leo._net_read(part, pins & leo._rule_tokens(part))
        for term in leo._net_terms(root):
            if leo._net_rule(term) and any("[]" in name for name in leo._net_names(term)):
                return True
    return False


def _preview(trial, request, report, end, depth, attempts, record, advice):
    """Plan on a small view. Replay each suggestion against real evidence."""
    view = _index(trial, request, end)
    if view is None or monotonic() >= end:
        return
    methods = []
    parts = ada.components(request)
    if len(parts) == 1 and ada.isInf(parts[0]):
        pins = frozenset(leo._scope_tokens(trial._fixed_tokens)) & leo._rule_tokens(request)
        root = leo._net_read(parts[0], pins)
        if leo._lifting_candidate(root) and any("[]" in arg for arg in root[1]):
            methods.append(leo._lifting_proposals)
    if any(d.token in leo._rule_tokens(request) for d in trial._definitions):
        methods.extend((leo._definition_proposals, leo._defined_outputs_proposals, leo._nested_conversion_proposals))
    if _has_operator_input(view, request):
        methods.append(anna._local_joins)
    methods.extend((leo._branch_proposals, leo._guarded_backward, leo._guarded_closure))
    if advice:
        methods = leo._prioritise(methods, advice)
    for n, method in enumerate(methods):
        now = monotonic()
        if now >= end:
            break
        until = now + (end - now) / (len(methods) - n + 1)
        try:
            if method is anna._local_joins:
                # Only planning uses the shortlist. A view branches in the
                # original anonymous scope for checked replay.
                found = method(view, request, report, until, record, attempts)
                if found:
                    return found
                continue
            for label, candidate in method(view, request, until):
                if monotonic() >= end:
                    return
                found = anna._checked_join(trial, request, candidate, label, report, record)
                if found:
                    return found
        except (ValueError, KeyError, ada._SearchLimit, RecursionError, TimeoutError):
            continue
    if monotonic() < end:
        return anna._focused(trial, request, report, end, depth, attempts, record,
                             view=view, advice=advice)


def _linked_view(trial, request, end, width):
    """Keep complete rules in a vocabulary suggested by the query and its neighbours.

    Retain a few strong overlaps even when they need extra symbols. The
    compact view is for planning only. Never change the real proof scope.
    """
    from collections import Counter

    view = leo._PlanningView(trial)
    fixed = frozenset(leo._scope_tokens(trial._fixed_tokens))

    def names(value):
        return leo._rule_tokens(value) & fixed

    wanted = names(request)
    local = wanted.union(*(names(d.body) for d in trial._definitions if d.token in wanted))
    choices = []
    frequency = Counter()
    for item in view.statements:
        if monotonic() >= end:
            raise ada._SearchLimit
        if leo._bare_symbol(item) or leo._rule_too_large(item, 1100):
            continue
        used = names(item)
        choices.append((item, used))
        frequency.update(used)

    def rank(pair):
        _, used = pair
        score = sum((4 if x in wanted else 1) / (4 + frequency[x]) for x in sorted(used & local))
        return score / (1 + 2 * len(used - local))

    # Keep positive ties together at both cutoffs, so presentation
    # order never decides membership of the evidence shortlist.
    ranked = [(rank(pair), pair) for pair in choices]
    ranked.sort(key=lambda entry: entry[0], reverse=True)

    def leading(count):
        if not ranked or count <= 0:
            return
        threshold = ranked[min(count, len(ranked)) - 1][0]
        for score, pair in ranked:
            if score <= 0 or score < threshold:
                break
            yield pair

    vocabulary = local.union(*(used for _, used in leading(width)))
    keep = {item for item, _ in leading(3 * width)}
    view.statements = tuple(item for item, used in choices
                            if item in keep or used and used <= vocabulary)
    view._definitions = tuple(d for d in trial._definitions if d.token in vocabulary)
    return view


def _linked_preview(trial, request, report, end, record, advice):
    """Widen the evidence used for short chains before the complete agenda."""
    methods = (leo._constructed_proposals, leo._branch_proposals, leo._linked_proposals,
               leo._bundle_proposals, leo._scoped_proposals, leo._scatter_proposals, leo._sift_proposals,
               leo._witness_decomposition_proposals, leo._thin_proposals,
               leo._premises_proposals, leo._stream_witness_proposals)
    if advice:
        methods = leo._prioritise(methods, advice)
    previous = None
    for width in (14, 24):
        view = _linked_view(trial, request, end, width)
        if view.statements == previous:
            break
        previous = view.statements
        for method in methods:
            now = monotonic()
            if now >= end:
                return
            try:
                for label, plan in method(view, request, min(end, now + .35)):
                    result = anna._checked_join(trial, request, plan, label, report, record)
                    if result:
                        return result
            except (ValueError, KeyError, ada._SearchLimit, RecursionError, TimeoutError):
                continue


def propose(trial, request, hints, row, budget, *, similar, pattern, max_depth,
            max_attempts, record_alternate=None, nearby=(), advice=None):
    """All passes share one deadline and one saturation requirement."""
    finish = monotonic() + budget
    if budget <= 0 or max_attempts < 1 or not saturation.saturated(request, trial._fixed_tokens):
        return None
    with saturation.scope():
        if hints or similar or pattern is not None:
            return leo.propose(trial, request, hints, row, budget, similar=similar, pattern=pattern,
                               max_depth=max_depth, max_attempts=max_attempts,
                               record_alternate=record_alternate)
        scope = leo._AnonymousScope(trial, request)
        proof, goal = scope.trial, scope.request
        ada._check_inferences(goal, proof._fixed_tokens)
        remaining = finish - monotonic()
        if remaining <= 0:
            return None
        report, alternatives = {}, []
        record = alternatives.append if record_alternate else None
        result = None
        attempts = max_attempts
        if nearby and max_depth >= 2 and attempts >= 640:
            cap = min(4096, attempts // 10)
            attempts -= cap
            result = leo._nearby_proof(proof, scope.preferred(nearby), goal, report,
                                       remaining, max_depth, cap, record)
        if not result and max_depth >= 2 and attempts >= 64:
            cap = min(8192, attempts // 5)
            attempts -= cap
            end = min(finish - remaining * .65, monotonic() + min(.45, remaining * .2))
            result = _direct(proof, goal, report, end, max_depth, cap, record)
        if not result and max_depth >= 3 and attempts >= 64:
            cap = min(16384, attempts // 5)
            attempts -= cap
            end = min(finish - remaining * .55, monotonic() + min(1.2, remaining * .25))
            try:
                result = _preview(proof, goal, report, end, max_depth, cap, record, advice)
            except (ValueError, KeyError, ada._SearchLimit, RecursionError, TimeoutError):
                pass
        if not result and attempts >= 64 and max_depth >= 3 and len(frozenset(leo._scope_tokens(proof._fixed_tokens))) > 64:
            left = finish - monotonic()
            try:
                result = _linked_preview(proof, goal, report, monotonic() + min(3, left * .20),
                                         record, advice)
            except (ValueError, KeyError, ada._SearchLimit, RecursionError, TimeoutError):
                pass
        left = finish - monotonic()
        if not result and left > 0:
            result = leo._search_anonymous(proof, goal, (), report, left, similar=False,
                                           pattern=None, max_depth=max_depth, max_attempts=attempts,
                                           record_alternate=record, advice=advice)
        if not result:
            return None
        if 'economy' in report:
            row['economy'] = dict(report['economy'], engineVersion=1)
        if record:
            for alternative in alternatives:
                record_alternate(scope.translate(alternative))
        return scope.translate(result)
