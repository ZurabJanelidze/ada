"""Tess v1. Search for a short sequence of simultaneous rewrites in ADA v60.

All goals at a boundary share one graph of possible rule applications.
Work backwards to discover relevant instances and forwards to determine
which instances have independent evidence. Only a kernel replay can accept
the resulting sequence. The graph and its bindings live for one request.
"""
from functools import lru_cache
from time import monotonic

import ada
from ada import (
    _SearchLimit, _check_inferences, _freshen_local_groups, _inference_parts,
    _isDeclarationToken, _state, components, contextTokens, isInf,
)
from ada_search import (
    _EXPLICIT_EMPTY_ASSUMPTION, _declaration_proof,
    _AnonymousScope, _branch_proposals, _checked_plan, _eligible_goal, _net_head, _net_names, _net_read,
    _net_rule, _net_seq, _net_sub, _net_terms, _net_text, _net_unify, _proposal_trace,
    _record, _root_key, _sample, _scope_tokens, _witness_route,
)


def propose(trial, request, hints, row, budget, *, similar, pattern, max_depth,
            max_attempts, record_alternate=None, nearby=(), advice=None):
    """Plan the whole goal within one clock, including any local assumptions."""
    if (getattr(ada, '__version__', None) not in ('60', '61', '62', '63', '64', '65') or budget <= 0 or max_depth < 1
            or max_attempts < 1 or not _eligible_goal(trial, request)):
        return None
    if hints or similar or pattern is not None:
        # Explicit author directions use the editor's ordinary guided path.
        from ada_search import propose as guided
        return guided(trial, request, hints, row, budget, similar=similar, pattern=pattern,
                      max_depth=max_depth, max_attempts=max_attempts,
                      record_alternate=record_alternate)
    deadline = monotonic() + budget
    scope = _AnonymousScope(trial, request)
    _check_inferences(scope.request, scope.trial._fixed_tokens)
    try:
        declarations = _declaration_proof(scope.trial, scope.request, row, max_depth,
                                          max_attempts, deadline)
        if declarations:
            result = scope.translate(declarations)
            row['economy'].update(simultaneous=0, engineVersion=1)
            if record_alternate:
                record_alternate(result)
            return result
        search = _Search(scope.trial, max_attempts, deadline, budget)
        proposal = search.plan(scope.request, max_depth, scope.preferred(nearby) if nearby else ())
        if monotonic() >= deadline:
            return None
        label = 'Joint specialisation'
        if proposal:
            plan, batches = proposal
            checked = _checked_plan(scope.trial, scope.request, plan)
        else:
            checked = None
        if not checked:
            # The graph can use an existing premise, but a fresh witness
            # has to be introduced in a subargument of its own.
            if max_depth < 3 or not search.needs_witness:
                return None
            for label, plan in _branch_proposals(scope.trial, scope.request, deadline):
                search.charge()
                checked = _checked_plan(scope.trial, scope.request, plan)
                if checked:
                    checked, batches = search.group_steps(scope.request, checked)
                    break
            if not checked:
                return None
        result = scope.translate(checked)
        # A goal may supply every rule and premise in its own assumptions.
        # Use the editor's distinction between local and earlier evidence.
        from ada_editor_engine import _reuse_proof
        private = scope.trial._branch()
        private._context = ada._ProofContext(None)
        private._definitions = ()
        try:
            local = _reuse_proof(private, scope.request, checked)
        except (ValueError, _SearchLimit, RecursionError):
            local = False
    except (ValueError, KeyError, _SearchLimit, RecursionError, TimeoutError):
        return None
    if monotonic() >= deadline:
        return None
    label, trace = _proposal_trace(label, checked, scope.trial._fixed_tokens)
    route = 'direct' if local else 'reuse'
    _record(row, None, None, others=[(route, label, checked)], traces={id(checked): trace})
    row['economy'].update(simultaneous=batches, engineVersion=1)
    if record_alternate:
        record_alternate(result)
    return result


@lru_cache(maxsize=8192)
def _heads(raw):
    """Cache syntax only. Inference outputs retain their original positions."""
    if ':' not in raw or not isInf(raw):
        return None
    _, after = _inference_parts(raw)
    if contextTokens(after):
        return ()
    return tuple(dict.fromkeys(_root_key(t) for t in components(after) if t))


def _key(term):
    if _net_rule(term):
        _, ps, hs, ws, gs = term
        return '[]' * (len(ps) + len(hs)) + ':' + '[]' * (len(ws) + len(gs))
    return _net_head(term)


def _match(pattern, target, params, env):
    # A local implication such as F(x) -> F(y) can be used at a concrete
    # predicate. Only rename the head with the very same number of slots.
    if (isinstance(pattern, tuple) and not _net_rule(pattern) and pattern[0] in params
            and isinstance(target, tuple) and not _net_rule(target)
            and len(pattern) == len(target) and not ada._fixedSemanticToken(target[0])):
        if env.setdefault(pattern[0], target[0]) != target[0]:
            return False
        pattern = (target[0], *pattern[1:])
    return _net_unify(pattern, target, params, env)


class _Search:
    def __init__(self, trial, attempts, deadline, budget):
        self.trial = trial
        self.remaining = attempts
        self.deadline = deadline
        self.needs_witness = False
        badge = getattr(ada, 'search_badge', None)
        self.bound = badge[0] if badge else None
        # A graph holds entire candidate substitutions. Allow more on
        # longer searches, with a per-worker ceiling even without a timer.
        self.capacity = max(1024, int(512 * min(budget, 32)))

    def charge(self):
        self.remaining -= 1
        if self.remaining < 0 or monotonic() >= self.deadline:
            raise _SearchLimit

    def plan(self, request, depth, preferred):
        self.evidence = tuple(dict.fromkeys((*preferred, *self.trial._available())))
        pins = frozenset(_scope_tokens(self.trial._fixed_tokens))
        goals = components(request)
        opened, local = [], ()
        # Remember each opening, even when it contributes no evidence.
        # Its explicit boundary determines the result at closure.
        while depth > 0:
            self.charge()
            conditional = len(goals) == 1 and isInf(goals[0])
            if opened or not conditional:
                if opened and not goals and _EXPLICIT_EMPTY_ASSUMPTION:
                    solution = [['restate', '']], 0
                else:
                    solution = self.boundary(goals, depth, pins, local)
                if solution:
                    plan, batches = solution
                    for assumption, statement in reversed(opened):
                        intro = [['assume', assumption]] if assumption or _EXPLICIT_EMPTY_ASSUMPTION else []
                        plan = [['argument', intro + plan, None], ['restate', statement]]
                    return plan, batches
            if not conditional:
                return None
            fresh = _freshen_local_groups(goals[0], pins, history=self.trial._name_history)
            before, after = _inference_parts(fresh)
            if contextTokens(after):
                return None
            opened.append((str(before), str(request)))
            local += tuple(components(before))
            pins = pins.union(contextTokens(before))
            request = after
            goals = components(after)
            depth -= 1
        return None

    def boundary(self, goals, depth, pins, local):
        if not goals or any(not g or _isDeclarationToken(g) for g in goals):
            return None
        self.pins = pins
        self.facts, self.by_head, self.rules, self.schematic = {}, {}, {}, {}
        self.inferences = {}
        targets = tuple(_net_read(g, pins) for g in goals)
        if any(not _net_names(g) <= pins for g in targets):
            return None

        # A nearby rule can break a tie, never create a fact or skip a layer.
        for raw in dict.fromkeys((*self.evidence, *local)):
            self.charge()
            if not raw or _isDeclarationToken(raw):
                continue
            heads = _heads(raw)
            if heads is not None:
                for head in heads:
                    self.by_head.setdefault(head, []).append(raw)
                if raw not in local:
                    self.inferences.setdefault(_root_key(raw), []).append(raw)
                    continue
                # A local inference can be selected intact or applied. A
                # schematic head is indexed by arity only within this scope.
                params = ada._inference_parameters(raw, pins)
                for head in heads:
                    if head in params and '[]' in head:
                        self.schematic.setdefault(head.count('[]'), []).append(raw)
            term = _net_read(raw, pins)
            if _net_names(term) <= pins:
                self.facts.setdefault(term, str(raw))

        if all(self.known(t) for t in targets):
            return [['restate', str(_state(goals))]], 0
        solution = self.solve(targets, depth)
        if not solution and local and not self.needs_witness:
            self.needs_witness = _witness_route(self.trial, targets)
        return solution

    def group_steps(self, request, plan):
        """Join independent neighbours in a subargument only after kernel replay."""
        def blocks(steps):
            for op in steps:
                if op[0] == 'argument':
                    yield from blocks(op[1])
            yield steps

        batches = 0
        for block in blocks(plan):
            for i in reversed(range(len(block) - 1)):
                self.charge()
                pair = block[i:i+2]
                if any(len(op) != 4 or op[0] != 'apply' or op[3] for op in pair):
                    continue
                block[i:i+2] = [['rewrite', [op + [[]] for op in pair], []]]
                try:
                    # Simultaneous selections see the same earlier evidence.
                    # This also checks the scope and final witness selection.
                    if _checked_plan(self.trial, request, plan):
                        batches += 1
                        continue
                except (ValueError, KeyError, RecursionError):
                    pass
                block[i:i+1] = pair
        return plan, batches

    def known(self, term):
        # Index earlier inferences as intact evidence on first demand.
        # They remain available for independent specialisations as well.
        if _net_rule(term) and term not in self.facts:
            for raw in self.inferences.pop(_key(term), ()):
                self.charge()
                t = _net_read(raw, self.pins)
                if _net_names(t) <= self.pins:
                    self.facts.setdefault(t, str(raw))
        return term in self.facts

    def candidates(self, head):
        if head not in self.rules:
            matches = self.rules[head] = []
            wild = () if ':' in head else self.schematic.get(head.count('[]'), ())
            for raw in dict.fromkeys((*self.by_head.get(head, ()), *wild)):
                self.charge()
                term = _net_read(raw, self.pins)
                _, params, needs, witnesses, outputs = term
                if witnesses:
                    continue
                for pattern in outputs:
                    if (_key(pattern) == head or
                            (raw in wild and _key(pattern) in params)):
                        matches.append((pattern, str(raw), term))
        return self.rules[head]

    def bindings(self, params, needs, env, index, terms):
        """Fill connecting parameters, possibly absent from every output."""
        visited = set()

        def complete(values):
            key = tuple(values.get(p) for p in params)
            if key in visited:
                return
            visited.add(key)
            missing = set(params).difference(values)
            if not missing:
                yield values
                return
            for pattern in needs:
                if _net_names(pattern).isdisjoint(missing):
                    continue
                head = _key(pattern)
                for value in index.get(values.get(head, head), ()):
                    self.charge()
                    new = values.copy()
                    if _match(pattern, value, params, new) and len(new) > len(values):
                        yield from complete(new)
            # If both sides of a join still need proving there may be no
            # matching fact yet. Try a shared input from the visible terms.
            if len(missing) == 1:
                parameter = next(iter(missing))
                if '[]' in parameter:
                    return
                for term in terms:
                    self.charge()
                    yield from complete({**values, parameter: term})
        yield from complete(env)

    def solve(self, targets, depth):
        # Explore ordinary chains before expanding nested implications.
        # Otherwise a single schematic rule can crowd out a short join.
        if not any(map(_net_rule, targets)):
            result = self.routes(targets, depth, ordinary=True)
            if result or not self.skipped:
                return result
        return self.routes(targets, depth, ordinary=False)

    def routes(self, targets, depth, ordinary):
        self.connector = self.skipped = False
        result = self.expand(targets, depth, (), ordinary)
        if result or not self.connector:
            return result
        terms = {}
        for t in (*targets, *self.facts):
            if _net_rule(t):
                continue
            for value in _net_terms(t):
                self.charge()
                if not _net_rule(value) and _net_names(value) <= self.pins:
                    terms[value] = None
        if terms:
            return self.expand(targets, depth, terms, ordinary)

    def instances(self, frontier, index, terms, ordinary, uses):
        for target in frontier:
            _sample(target, _net_text)
            for pattern, law, (_, params, needs, _, outputs) in self.candidates(_key(target)):
                self.charge()
                env = {}
                if not _match(pattern, target, params, env):
                    continue
                if ordinary and any(map(_net_rule, needs)):
                    self.skipped = True
                    continue
                if len(env) < len(params):
                    self.connector = True
                for binding in self.bindings(params, needs, env, index, terms):
                    key = law, tuple(binding[p] for p in params)
                    if key in uses:
                        continue
                    # A bare fixed head passes all its arguments. Drop it
                    # before choosing a producer so a shorter admissible
                    # map can still establish the same result. The editor
                    # checks every actual map again on kernel replay.
                    if self.bound is not None and any(
                            isinstance(v, str) and v in self.pins and v.count('[]') > self.bound
                            for v in key[1]):
                        continue
                    # Bound the size of recursive substitutions before
                    # inserting their proposed premises in the term index.
                    if len(law) > 8192 or sum(len(_net_text(v)) for v in binding.values()) > 4096:
                        continue
                    required = tuple(_net_sub(t, binding) for t in needs)
                    if target in required:
                        continue
                    results = tuple(_net_sub(t, binding) for t in outputs)
                    if target in results:
                        yield key, required, results

    def expand(self, targets, depth, terms, ordinary):
        index = {}
        seen = set(self.facts)
        frontier = dict.fromkeys(t for t in targets if t not in seen)
        for t in (*self.facts, *frontier):
            index.setdefault(_key(t), []).append(t)
        uses = {}
        for distance in range(1, depth + 1):
            if not frontier:
                break
            seen.update(frontier)
            more = {}
            for key, required, results in self.instances(frontier, index, terms, ordinary, uses):
                uses[key] = required, results
                for t in required:
                    if t not in seen and not self.known(t):
                        more[t] = None
                if len(uses) >= self.capacity:
                    # Still check every support discovered so far.
                    more.clear()
                    break
            # A chain between requested goals can close before widening.
            # If a longer chain is possible, first explore the remaining
            # nearer alternatives. Only strictly earlier levels are evidence.
            horizon = min(depth, distance + 1) if more else depth
            levels, producers = dict.fromkeys(self.facts, 0), {}
            for level in range(1, min(horizon, len(uses)) + 1):
                changed = False
                for key, (required, results) in uses.items():
                    self.charge()
                    if not all(levels.get(t, level) < level for t in required):
                        continue
                    for pos, t in enumerate(results, 1):
                        if t not in levels:
                            producers[t] = key, pos
                            levels[t] = level
                            changed = True
                if all(t in levels for t in targets):
                    return _schedule(targets, self.facts, uses, levels, producers)
                if not changed:
                    break
            for t in more:
                index.setdefault(_key(t), []).append(t)
            frontier = more
        return None


def _schedule(targets, facts, uses, levels, producers):
    """Keep just the support for the requested outputs. Emit one step per layer."""
    last = max(levels[t] for t in targets)
    layers = [{} for _ in range(last + 1)]

    def retain(t):
        level = levels[t]
        if level and t not in layers[level]:
            layers[level][t] = None
            for prior in uses[producers[t][0]][0]:
                retain(prior)

    for t in targets:
        retain(t)
    plan, batches = [], 0
    for level in range(1, last + 1):
        wanted = targets if level == last else tuple(layers[level])
        grouped = {}
        for i, t in enumerate(wanted, 1):
            if levels[t] == level:
                key, pos = producers[t]
            else:
                key, pos = (None, t), 1
            grouped.setdefault(key, []).append((i, pos))
        selections, order = [], []
        for (law, args), positions in grouped.items():
            order.extend(i for i, _ in positions)
            if law is None:
                op = ['restate', str(_state(facts.get(args) or _net_text(args)))]
                selections.extend([op] * len(positions))
                continue
            take = [pos for _, pos in positions]
            if take == list(range(1, len(uses[law, args][1]) + 1)):
                take = []
            selections.append(['apply', law, list(map(_net_text, args)), [], take])
        if len(selections) == 1 and not selections[0][4]:
            plan.append(selections[0][:4])
        else:
            permutation = []
            if order != sorted(order):
                permutation = [0] * len(order)
                for i, position in enumerate(order, 1):
                    permutation[position - 1] = i
            plan.append(['rewrite', selections, permutation])
            if len(selections) > 1 or len(wanted) > 1:
                batches += 1
    return plan, batches
