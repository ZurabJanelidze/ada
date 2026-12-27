"""Anna v4. Join related premises locally and widen the search in stages.

Only candidate generation uses reduced views. Each proposal is replayed in
the original scope. If the previews fail, the ordinary search retains the
complete context and the rest of the original clock.
"""
from collections import Counter, defaultdict
from itertools import islice
from time import monotonic

import ada_search as leo
from ada import (_SearchLimit, _semanticSignature, _check_inferences, _inference_parameters,
                 _inference_parts, components, contextTokens, isInf, order)
from ada_search import (_net_rule as _rule, _net_head as _head, _net_text as _text,
                        _net_names as _names, _net_terms as _terms,
                        _net_scope as _scope, _net_sub as _subst, _r_merge as _merge)


def _symbols(value, fixed):
    return fixed & leo._rule_tokens(value)


class _Preview(leo._PlanningView):
    """View for the proposal stages, with ordinary branches for validation."""

    def compute(self, *args, **kwargs):
        # The unrestricted final kernel search belongs to the full pass.
        # It cannot be usefully run twice or shortened by a smaller view.
        return None


def _distinct(statements, fixed, end):
    """Retain one representative of each rule modulo bound renaming.

    All free and fixed occurrences retain their identity. Keep non-rule
    facts in their original order, including distinct witness declarations.
    A missing signature gives no reason to suppress a rule.
    """
    seen = set()
    for law in statements:
        if monotonic() >= end:
            raise _SearchLimit
        if isInf(law):
            key = _semanticSignature(law, fixed)
            if key is not None:
                if key in seen:
                    continue
                seen.add(key)
        yield law


def _vocabulary(trial, symbols, end):
    """Expand only along the defining expressions of visible symbols.

    These dependencies guide retrieval. They do not assert a new fact.
    A visited set handles repeated and cyclic dependencies.
    """
    by_token = {}
    for definition in trial._definitions:
        by_token.setdefault(definition.token, []).append(definition.body)
    active = set(symbols)
    pending = list(active)
    while pending:
        if monotonic() >= end:
            raise _SearchLimit
        for body in by_token.get(pending.pop(), ()):
            new = _symbols(body, trial._fixed_tokens) - active
            active.update(new)
            pending.extend(new)
    return active


def _shortlist(trial, request, end):
    """Rank laws by their outputs, then retrieve support for their premises.

    Only fixed symbols participate. The integer weights give an uncommon
    symbol more influence than one that occurs throughout the context.
    Stable ties use the ambient evidence order. No results survive this call.
    """
    fixed = trial._fixed_tokens
    view = leo._PlanningView(trial)
    wanted, given = set(), set()
    for part in components(request):
        if isInf(part):
            left, right = _inference_parts(part)
            given.update(_symbols(left, fixed))
            wanted.update(_symbols(right, fixed))
        else:
            wanted.update(_symbols(part, fixed))
    view.schematic = not wanted and not given
    if view.schematic and view.statements and all(map(isInf, components(request))):
        # There is no fixed vocabulary to rank. Try matching the local
        # hypotheses and schematic rules before opening the full agenda.
        view.statements = tuple(law for law in _distinct(view.statements, fixed, end)
                                if isInf(law) and not _symbols(law, fixed))
        view.wider = ()
        return view
    if not wanted:
        return None

    facts, laws, counts = [], [], Counter()
    unique = tuple(_distinct(view.statements, fixed, end))
    for law in unique:
        if monotonic() >= end:
            raise _SearchLimit
        if not isInf(law):
            facts.append(law)
            continue
        left, right = _inference_parts(law)
        need, offer = _symbols(left, fixed), _symbols(right, fixed)
        counts.update(need | offer)
        laws.append((law, need, offer))

    # The base pass is deliberately narrow. Score small overlaps with goal
    # inputs too, e.g. when a law's output is a predicate parameter.
    weights = {x: 1 + 1024 // n for x, n in counts.items()}
    def weight(symbols):
        return sum(weights[x] for x in symbols)

    def rank(entry):
        _, need, offer = entry
        return (4 * weight(offer & wanted) + 2 * weight(need & given)
                + weight(need & wanted) + weight(offer & given))

    scores = {entry[0]: rank(entry) for entry in laws}
    direct = sorted((e for e in laws if scores[e[0]]),
                    key=lambda e: scores[e[0]], reverse=True)[:16]
    if not direct or monotonic() >= end:
        return None
    support = set().union(*(e[1] for e in direct)) - given
    chosen = {e[0] for e in direct}
    helpers = [e for e in laws if e[0] not in chosen and support & e[2]]
    helpers.sort(key=lambda e: (weight(e[2] & support), scores[e[0]]), reverse=True)
    selected = direct + helpers[:12]
    # Include rules whose conclusions are entirely schematic. They can
    # mediate between disjoint vocabularies or introduce a bound predicate.
    schematic = (entry for entry in laws if not entry[2] and entry[0] not in chosen)
    selected.extend(islice(schematic, 4))
    # Try the full agenda over the language of the problem, including
    # the symbols in its definitions. A rule introducing an unrelated
    # operator stays available on the unrestricted pass.
    visible = _vocabulary(trial, given | wanted, end)
    keep = {law for law, need, offer in laws
            if (need or offer) and need <= visible and offer <= visible}
    wider = tuple(law for law in unique if not isInf(law) or law in keep)
    # Even when all relevant rules fit on the shortlist, the wider
    # agenda tries other strategies that the quick pass never attempted.
    view.wider = wider if keep and len(wider) * 4 <= len(view.statements) * 3 else ()
    view.statements = tuple(facts) + tuple(e[0] for e in selected)
    return view


def _agenda(view, request):
    """Choose inexpensive attempts from syntax and the shortlisted premises."""
    parts = components(request)
    if len(parts) > 1:
        yield leo._component_flow_proposals
    if not all(map(isInf, parts)):
        return
    left_right = [_inference_parts(p) for p in parts]
    if any(contextTokens(right) for _, right in left_right):
        yield leo._completed_witness_proposals
        yield leo._linked_witnesses_proposals
    if any(isInf(out) for _, right in left_right for out in components(right)):
        yield leo._scoped_equation_proposals
        yield leo._equational_proposals
    if any(order(p) for law in view.statements if isInf(law)
           for p in _inference_parameters(law, view._fixed_tokens)):
        yield leo._schema_proposals
        yield leo._guarded_predicate_proposals
    yield leo._guarded_backward
    yield leo._guarded_closure
    yield leo._projected_rules_proposals


class _Demand(leo._ScopeCompletion):
    """Construct local certificates by joining active premises, then open
    only the remaining conditions of an application in their own scope."""

    cases = staticmethod(leo._PackBranches.cases)
    schema = staticmethod(leo._Continuation.schema)

    limit = 120000
    focused = False

    def tick(self):
        self.nodes += 1
        if self.nodes > self.limit or monotonic() >= self.end:
            raise _SearchLimit

    absurd = staticmethod(leo._TraceClosure.absurd)

    def run(self):
        """Build a per-request index using only anonymous terms in scope.

        A pair of opposite rules is a useful suggestion to unfold one side.
        Each direction must already be available as a rule. We never add the
        converse or assume that unfolding preserves information by itself.
        """
        self.index()
        # Leave time and attempts for the original, wider search when a
        # useful rule cannot be derived from the immediate premises alone.
        end, limit = self.end, self.limit
        self.focused, self.deferred = True, False
        self.end = (monotonic() + end) / 2
        self.limit = (self.nodes + limit) // 2
        try:
            plan = self.search()
            if plan is not None or not self.deferred:
                return plan
        except _SearchLimit:
            pass
        finally:
            self.focused = False
            self.end, self.limit = end, limit

        # Neither the closure nor a failed subgoal is final after widening.
        self.cache.clear()
        self.table.clear()
        return self.search()

    def search(self):
        # Give short joins and case arguments a chance before following
        # the first promising candidate to the full depth.
        for depth in (3, 7):
            if len(self.goals) == 1 and _rule(self.goals[0]) and not self.sides(self.goals[0]):
                plan = self.frame(self.fixed, self.goals[0], depth, frozenset())
            else:
                plan = self.solve(self.fixed, self.goals, depth, frozenset())
            if plan is not None:
                return plan

    def index(self):
        active = set().union(*map(_names, self.goals))
        self.paired = {}
        for r in self.laws:
            self.tick()
            if not r[3] and _scope(r[1], r[4], (), r[2]) in self.laws:
                self.paired[r] = None
        self.seed = active.copy()
        for _ in range(6):
            self.tick()
            count = len(active)
            for r in self.paired:
                if len(r[2]) == 1 and _head(r[2][0]) in active:
                    active.update(_names(r))
            for r in self.fixed:
                pair = self.sides(r)
                if pair and _head(pair[0]) in active:
                    active.update(_names(r))
            if len(active) == count:
                break
        # Keep conclusions in the active language even when the proof
        # passes through an auxiliary predicate.
        visible = active.copy()
        for r in self.laws:
            if r[3] or len(_names(r) - visible) > 1:
                continue
            if any(_names(g) & visible and _names(g) <= visible for g in r[4]):
                active.update(_names(r))
            elif any(_names(h) and _names(h) <= visible for h in r[2]) and r in self.paired:
                active.update(_names(r))
        for r in self.paired:
            if len(r[2]) == 1 and _head(r[2][0]) in active:
                active.update(_names(r))
        for r in self.fixed:
            if _names(r) & active and not self.sides(r):
                active.update(_names(r))
        for rule in self.paired:
            if any(_names(h) - set(rule[1]) and _names(h) - set(rule[1]) <= self.seed for h in rule[2]):
                active.update(_names(rule))
        # Retain partial applications suggested by the same operator
        # occurring on multiple inputs or by a requested case distinction.
        self.triggers = set(self.seed)
        outputs = [o for g in self.goals if _rule(g) for o in g[4]]
        repeated = {
            op
            for o in outputs
            if isinstance(o, tuple) and not _rule(o)
            for op, n in Counter(map(_head, o[1:])).items()
            if n > 1
        }

        for law in self.paired:
            if len(law[2]) != 1 or _rule(law[2][0]):
                continue
            for c in law[4]:
                if _head(c) in law[1] and any(_head(t) in repeated for t in c[1:]):
                    self.triggers.add(_head(law[2][0]))
                if self.cases(c) and any(map(self.cases, outputs)):
                    self.triggers.add(_head(law[2][0]))
        if any(map(self.absurd, outputs)):
            # Count only declared symbols here. Grouping a nested rule
            # introduces a structural head without adding to the vocabulary.
            for rule in self.laws:
                if (
                    any(_rule(g) and any(self.absurd(c) for c in g[4]) for g in rule[4])
                    and len((_names(rule) & self.pins) - active) <= 2
                ):
                    active.update(_names(rule))
        self.laws = {
            r: None
            for r in self.laws
            if not r[3]
            and (_names(r) <= active or len(_names(r) - active) <= 1 and _names(r) & self.seed)
        }
        self.fixed = {
            r: ()
            for r in self.fixed
            if _names(r) <= active and (not self.sides(r) or _head(self.sides(r)[0]) in self.seed)
        }
        # These per-search tables store substitutions and progress, never
        # reusable evidence. Proof steps always come from the current branch.
        self.pool = {}
        self.cache = {}
        self.table = {}
        self.stem = {}
        self.back = defaultdict(list)
        self.forward = []
        for r in self.laws:
            for c in r[4]:
                self.back[None if _head(c) in r[1] else self.shape(c)].append(r)
            if r[2] and not self.cases(r) and (_names(r) <= active or _names(r) & self.triggers):
                self.forward.append(r)

    def match(self, pat, val, params, row):
        """Try each slot of a partial application, then align bound variables."""
        if (
            not _rule(pat)
            and isinstance(pat, tuple)
            and pat[0] in params
            and pat[0] not in row
            and isinstance(val, tuple)
            and val[0]
            and len(val) > len(pat)
            and len(pat) == 2
        ):
            for i in range(len(val) - 1, 0, -1):
                trial = row.copy()
                if self.match(pat[1], val[i], params, trial):
                    trial[pat[0]] = val[:i] + ("",) + val[i + 1 :]
                    if self.sub(pat, trial) == val:
                        row.update(trial)
                        return True
        try:
            return self.align(pat, val, params, row) and self.sub(pat, row) == val
        except (ValueError, StopIteration):
            return False

    def shape(self, x):
        if not _rule(x):
            return _head(x)
        if self.sides(x):
            return ("eq",)
        return tuple(map(len, x[1:]))

    def join(self, hs, ps, ix, env):
        """Enumerate consistent substitutions, starting with the rarest premise."""
        self.tick()
        if not hs:
            if len(env) == len(ps):
                yield env
            return
        h = hs[0]
        if (_names(h) & ps) <= env.keys():
            try:
                v = self.sub(h, env)
            except ValueError:
                return
            if v in ix.get(self.shape(v), ()):
                yield from self.join(hs[1:], ps, ix, env)
            return
        head = _head(h)
        if head in ps and head not in env:
            if isinstance(h, str) or not any(isinstance(t, tuple) and _head(t) not in ps for t in h[1:]):
                return
            for f in tuple(ix):
                if isinstance(f, str):
                    for value in ix[f]:
                        row = env.copy()
                        if self.match(h, value, ps, row):
                            yield from self.join(hs[1:], ps, ix, row)
            return
        want = self.shape(env[head]) if head in ps else self.shape(h)
        for f in ix.get(want, ()):
            row = env.copy()
            if self.match(h, f, ps, row):
                yield from self.join(hs[1:], ps, ix, row)

    def saturate(self, known, jobs):
        """Build a bounded closure, revisiting rules when an input changes."""
        if tuple(known) in self.cache and all(
            t in self.cache[tuple(known)] for g in jobs for t in _terms(g)
        ):
            return dict(known)
        facts = dict(known)
        terms = set(v for g in tuple(known) + jobs for v in _terms(g))
        done = set()
        delta = list(facts)
        for f in tuple(known):
            if not _rule(f) or self.sides(f) or self.cases(f):
                continue
            for h in f[2]:
                if len(facts) >= 72:
                    return facts
                pair = self.sides(h)
                if pair and set(f[1]) & _names(h):
                    for a, b in (pair, pair[::-1]):
                        env = {}
                        if not _names(b).intersection(f[1]) and self.match(a, b, set(f[1]), env):
                            eq = self.sub(h, env)
                            if eq not in facts and len(facts) < 72:
                                vs, hs, gs = leo._Lifted.enter(self, eq)
                                facts[eq] = leo._Lifted.wrap(self, vs, hs, gs, ())
                                delta.append(eq)
                if self.sides(h) and not _names(h).intersection(f[1]) and h not in facts:
                    p = self.equality(known, h)
                    if p is not None:
                        facts[h] = p
                        delta.append(h)
        ix = defaultdict(dict)
        laws = list(self.forward)
        for stage in range(6):
            self.tick()
            if not delta or len(facts) >= 72:
                break
            changed = set()
            for f in delta:
                key = self.shape(f)
                ix[key][f] = None
                changed.add(key)
                if _rule(f):
                    laws.append(f)
            added = []
            for law in laws:
                self.tick()
                if law[3] or not law[2] or self.sides(law) or self.cases(law):
                    continue
                if law not in self.stem:
                    ps = frozenset(law[1])
                    self.stem[law] = ps, tuple(self.shape(h) for h in law[2] if _head(h) not in ps)
                ps, heads = self.stem[law]
                if any(h not in ix for h in heads):
                    continue
                if (
                    stage
                    and law not in delta
                    and not changed.intersection(heads)
                    and len(heads) == len(law[2])
                ):
                    continue
                hs = sorted(law[2], key=lambda h: 1000 if _head(h) in ps else len(ix[self.shape(h)]))
                for row in self.join(hs, ps, ix, {}):
                    key = (law, tuple(row[p] for p in law[1]))
                    if key in done:
                        continue
                    done.add(key)
                    try:
                        if key not in self.pool:
                            self.pool[key] = (
                                tuple(self.sub(g, row) for g in law[4]),
                                tuple(self.sub(h, row) for h in law[2]),
                            )
                        outs, inputs = self.pool[key]
                    except ValueError:
                        continue
                    if not all(x in facts for x in inputs):
                        continue
                    fresh = []
                    for f in outs:
                        if f in facts:
                            continue
                        if (
                            not _rule(f)
                            and _head(f) not in ps
                            and any(
                                isinstance(t, tuple)
                                and "" in t
                                and _head(t) in self.triggers
                                and len(_names(t) - self.pins) <= 1
                                and _text(t).count("[]") <= 2
                                and _text(t).count("[") < 7
                                for t in f[1:]
                            )
                            and sum(1 for a in facts if _head(a) == _head(f)) < 7
                            and _text(f).count("[") < 12
                        ):
                            fresh.append(f)
                        elif f in jobs:
                            fresh.append(f)
                        elif (
                            _rule(f)
                            and not f[1]
                            and len(f[4]) == 1
                            and self.absurd(f[4][0])
                            # No equality search is needed if the entire
                            # antecedent already holds in this scope.
                            and (all(x in facts for x in f[2]) or not any(self.sides(x) for x in f[2]))
                        ):
                            fresh.append(f)
                        else:
                            unfold = law in self.paired and len(inputs) == 1 and not _rule(law[2][0])
                            if not unfold and any(
                                t not in terms for t in _terms(f) if isinstance(t, tuple)
                            ):
                                continue
                            # Bound variables hide compound terms from the ground-term
                            # index. Repeatedly deriving rules about them can fill the
                            # fact table before a new assumption has a chance to act.
                            if (
                                self.focused and _rule(f) and not self.sides(f)
                                and law not in facts and not (unfold and not facts[inputs[0]])
                            ):
                                self.deferred = True
                                continue
                            fresh.append(f)
                    if not fresh:
                        continue
                    path = _merge(facts.get(law, ()), *(facts[h] for h in inputs)) + (
                        self.call(law, row),
                    )
                    for f in fresh:
                        if len(facts) >= 72:
                            return facts
                        facts[f] = path
                        added.append(f)
                    if all(g in facts for g in jobs):
                        return facts
            delta = added
        self.cache[tuple(facts)] = terms
        return facts

    def frame(self, known, g, depth, trail):
        """Try the entire rule before introducing its local assumptions."""
        if depth > 0 and (g[1] or g[2]) and not g[3] and not self.sides(g):
            candidates = []
            # Aligning the binders can determine a predicate argument that
            # would be ambiguous if we matched the final expression alone.
            for law in dict.fromkeys(self.back.get(self.shape(g), ())):
                for needs, path in self.paths(known, g, (law,)):
                    if not needs:
                        return path
                    if len(needs) <= 3 and not trail.intersection(needs):
                        supplied = len(law[2]) - len(needs)
                        candidates.append(((-supplied, len(needs)), needs, path))
            # A rewrite may expose a conclusion with all its premises given.
            # Opening the rule has already been charged one depth level by
            # the caller. A rewrite replaces that move rather than adding to it.
            if not self.cases(g) and not self.absurd(g):
                path = self.transport(known, g, depth + 1, trail | {g})
                if path is not None:
                    return path
            for _, needs, path in sorted(candidates, key=lambda item: item[0])[:3]:
                steps = self.solve(known, needs, depth - 1, trail | {g})
                if steps is not None:
                    return _merge(steps, path)
        return super().frame(known, g, depth, trail)

    def solve(self, known, jobs, depth, trail):
        """Prove conjunctive goals, keeping the scope of each new hypothesis."""
        if depth < 0:
            return
        if any(g in trail and g not in known for g in jobs):
            return
        if all(g in known or g in self.laws for g in jobs):
            return _merge(*(known.get(g, ()) for g in jobs))
        if (
            len(jobs) == 1
            and _rule(jobs[0])
            and not self.cases(jobs[0])
            and not self.absurd(jobs[0])
            and not self.sides(jobs[0])
            and not jobs[0][3]
        ):
            if jobs[0] in trail:
                return
            return self.frame(known, jobs[0], depth - 1, trail | set(jobs))
        # A failed sibling must not block a later use of a successful
        # subproof. Cycle pruning also depends on the current ancestors.
        key = (tuple(known), jobs, frozenset(trail))
        if key in self.table and self.table[key] >= depth:
            return
        facts = self.saturate(known, jobs)
        paths = []
        for g in jobs:
            p = self.prove(facts, g, depth, trail)
            if p is None:
                self.table[key] = depth
                return
            facts[g] = p
            paths.append(p)
        return _merge(*paths)

    def prove(self, facts, g, depth, trail):
        """Try transport, direct rule instances, then bounded alternatives."""
        self.tick()
        if g in facts:
            return facts[g]
        if g in self.laws:
            return ()
        if g in trail or depth < 1:
            return
        trail = trail | {g}
        sides = self.sides(g)
        if sides and sides[0] == sides[1]:
            vs, hs, goals = leo._Lifted.enter(self, g)
            return leo._Lifted.wrap(self, vs, hs, goals, ())
        rule = _rule(g) and not sides and not self.cases(g) and not self.absurd(g)
        # Ordinary rules try substitution in frame, including when they are
        # the only goal. Other goals still use the same substitution pass.
        if not (rule and depth > 1 and (g[1] or g[2]) and not g[3]):
            p = self.transport(facts, g, depth, trail)
            if p is not None:
                return p
        if rule:
            return self.frame(facts, g, depth - 1, trail)
        return self.applications(facts, g, depth, trail)

    def transport(self, facts, g, depth, trail):
        pending = []
        names = _names(g)
        for eq, proof in facts.items():
            pair = self.sides(eq)
            if not pair or pair[0] == pair[1]:
                continue
            for a, b, rev in ((pair[0], pair[1], False), (pair[1], pair[0], True)):
                if _head(b) not in names:
                    continue
                v = self.fresh()
                pat = self.replace(g, {b: v})
                if pat == g:
                    continue
                f = _subst(pat, {v: a})
                if f in facts or f in self.laws:
                    return _merge(proof, facts.get(f, ())) + self.transfer(eq, pat, v, g, f, rev)
                if rev and eq in self.fixed and f not in trail:
                    pending.append((eq, proof, pat, v, f))
        # Exhaust direct substitutions before spending depth on any one of them.
        for eq, proof, pat, v, f in pending:
            p = self.solve(facts, (f,), depth - 1, trail)
            if p is not None:
                return _merge(proof, p) + self.transfer(eq, pat, v, g, f, True)
        if any(self.sides(f) or (_rule(f) and not f[2] and self.schema(f)) for f in facts):
            p = self.equality(facts, g)
            if p is not None:
                return p
        if not self.absurd(g) and any(self.sides(f) for f in facts):
            for law, plan in facts.items():
                if (
                    not _rule(law)
                    or law[1]
                    or law[3]
                    or len(law[2]) != 1
                    or len(law[4]) != 1
                    or not self.absurd(law[4][0])
                ):
                    continue
                h = law[2][0]
                if not self.sides(h):
                    continue
                # A local assumption has an empty proof path. Reuse it
                # just as we reuse a derived equality with a nonempty path.
                p = facts[h] if h in facts else self.equality(facts, h)
                if p is None:
                    continue
                proof = _merge(plan, p) + (self.call(law, {}),)
                p = self.equality({law[4][0]: proof}, g)
                if p is not None:
                    return p

    def operator_inputs(self, facts):
        """Index higher-order inputs by arity, preferring explicit inputs.

        A rule used as an argument can carry an operator without ever
        passing it bare. Walk its tokens in occurrence order, keeping only
        free operators. Neither its parameters nor its witnesses escape.
        """
        explicit, applied = {}, {}
        for fact in facts:
            self.tick()
            for term in _terms(fact):
                if isinstance(term, str):
                    if "[]" in term:
                        explicit[term] = None
                elif _rule(term):
                    free = _names(term)
                    for token in leo.reservedTokens(_text(term)):
                        if "[]" in token and token in free:
                            applied[str(token)] = None
        explicit.update(applied)
        by_arity = defaultdict(list)
        for token in explicit:
            by_arity[token.count("[]")].append(token)
        return by_arity

    def applications(self, facts, g, depth, trail):
        # Prefer applications with many premises already supplied. Keep
        # schematic conclusions behind the more selective matches.
        sides = self.sides(g)
        cand = []
        for law in list(facts) + list(
            dict.fromkeys(law for key in (self.shape(g), None) for law in self.back.get(key, ()))
        ):
            self.tick()
            if not _rule(law) or law[3] or self.sides(law) or self.cases(law):
                continue
            ps = set(law[1])
            for c in law[4]:
                if _head(c) != _head(g) and _head(c) not in ps:
                    continue
                if _head(c) in ps and _rule(g):
                    continue
                env = {}
                if not self.match(c, g, ps, env):
                    continue
                for row in self.rows(ps, law[2], facts, env, True):
                    try:
                        needs = tuple(self.sub(h, row) for h in law[2])
                        if self.sub(c, row) != g:
                            continue
                    except ValueError:
                        continue
                    missing = tuple(t for t in needs if t not in facts and t not in self.laws)
                    if trail.intersection(missing):
                        continue
                    path = _merge(facts.get(law, ()), *(facts[t] for t in needs if t in facts)) + (
                        self.call(law, row),
                    )
                    if not missing:
                        return path
                    if all(self.sides(t) and self.sides(t)[0] == self.sides(t)[1] for t in missing):
                        return _merge(*(self.equality({}, t) for t in missing), path)
                    if any(
                        _head(t) == _head(g) and _text(t).count("[") > _text(g).count("[") + 1
                        for t in missing
                        if not self.absurd(g) and not _rule(t)
                    ) and not (
                        self.sides(g)
                        and any(self.sides(t) and self.sides(t) != sides for t in needs if t in facts)
                    ):
                        continue
                    score = (
                        len(missing)
                        - len(needs)
                        - int(law in facts)
                        + 3 * int(_head(c) in ps)
                        - 4 * int(law in self.paired and len(law[4]) == 1 and not _rule(c)),
                        len(missing),
                    )
                    cand.append((score, missing, path))
        # Matching through a rule-valued output requires two explicit
        # applications. The inner parameters are local to the second one.
        for missing, path in self.paths(facts, g, self.laws, nested=True):
            missing = tuple(t for t in missing if t not in self.laws)
            if not missing:
                return path
            if not trail.intersection(missing) and len(missing) <= 2:
                cand.append(((-2, len(missing)), missing, path))
        if self.absurd(g):
            inputs = None
            for r in self.laws:
                if len(r[1]) != 1 or "[]" not in r[1][0]:
                    continue
                for h in r[4]:
                    if not _rule(h) or h[1] or h[4] != (g,) or len(h[2]) != 1:
                        continue
                    if inputs is None:
                        inputs = self.operator_inputs(facts)
                    for v in inputs[r[1][0].count("[]")]:
                        self.tick()
                        row = {r[1][0]: v}
                        neg = self.sub(h, row)
                        needs = tuple(self.sub(x, row) for x in r[2]) + neg[2]
                        if any(x in trail for x in needs):
                            continue
                        if any(x not in facts for x in needs):
                            cand.append(((1, len(needs)), needs, (self.call(r, row), self.call(neg, {}))))
            for f in facts:
                if _rule(f) and not f[1] and not f[3] and f[4] == (g,) and f[2]:
                    if trail.intersection(f[2]):
                        continue
                    missing = tuple(t for t in f[2] if t not in facts)
                    path = _merge(facts[f], *(facts[t] for t in f[2] if t in facts)) + (self.call(f, {}),)
                    cand.append(((-5, len(missing)), missing, path))

        return self.alternatives(facts, g, depth, trail, cand)

    def alternatives(self, facts, g, depth, trail, cand):
        def supplied(arm):
            return all(t in facts or self.sides(t) and self.sides(t)[0] == self.sides(t)[1] for t in arm)

        if self.cases(g):
            for arm in self.cases(g):
                if all(t in facts or t in self.laws for t in arm):
                    return self.frame(facts, g, depth - 1, trail)
        for score, needs, path in sorted(cand, key=lambda pair: pair[0])[:3]:
            if (
                score[0] > -3
                or any(self.cases(t) for t in needs)
                or len(needs) > 1
                and any(self.cases(f) and not any(supplied(arm) for arm in self.cases(f)) for f in facts)
            ):
                continue
            p = self.solve(facts, needs, depth - 1, trail)
            if p is not None:
                return _merge(p, path)
        if self.cases(g):
            p = self.frame(facts, g, depth - 1, trail)
            if p is not None:
                return p
        for f in facts:
            arms = self.cases(f)
            if not arms or f in trail:
                continue
            if any(supplied(arm) for arm in arms):
                continue
            if not any(g in arm or any(_names(x) & _names(g) for x in arm) for arm in arms):
                continue
            # Each arm is proved from the same outer context. No fact
            # derived under one assumption can supply the other arm.
            rest = {t: p for t, p in facts.items() if t != f}
            steps = []
            for arm in arms:
                p = self.frame(rest, _scope((), arm, (), (g,)), depth - 1, (trail - {g}) | {f})
                if p is None:
                    break
                steps.append(p)
            else:
                return _merge(facts[f], *steps) + (leo._PackBranches.finish(self, f, g),)
        for _, needs, path in sorted(cand, key=lambda pair: pair[0])[:4]:
            p = self.solve(facts, needs, depth - 1, trail)
            if p is not None:
                return _merge(p, path)
        return None


class _Closure(_Demand):
    """Infer operators from a group of conditions before solving a remaining
    instance. A derived rule carries the whole path needed to invoke it.
    """
    frame = leo._ScopeCompletion.frame

    @staticmethod
    def group(x):
        return _rule(x) and not x[1] and not x[2] and not x[3] and x[4]

    def eligible(self, r):
        return _rule(r) and r[2] and not r[3] and not self.sides(r) and not self.cases(r)

    def setup(self):
        visible = frozenset().union(*map(_names, self.goals))
        active = set(visible)
        laws = [r for r in self.laws if self.eligible(r) and _names(r)]
        outputs = [c for g in self.goals if _rule(g) for c in g[4]]
        # Allow auxiliary symbols introduced in a package about the desired
        # result and those introduced by a transformation of such a package.
        if not any(map(self.group, outputs)):
            targets = set(map(_head, outputs))
            packages = [(r, _names(r), frozenset().union(*map(_names, r[2])) - set(r[1]))
                        for r in laws if any(map(self.group, r[4]))]
            for r, symbols, inputs in packages:
                if symbols & targets and inputs <= visible:
                    active.update(symbols)
            previous = active.copy()
            for r, symbols, inputs in packages:
                if inputs <= previous and symbols & visible and any(map(self.group, r[2])):
                    active.update(symbols)
        # Opposite implications can expose the conditions of a defined
        # predicate. Only actual, visible implications can be used here.
        self.paired = {
            r for r in laws if _scope(r[1], r[4], (), r[2]) in self.laws
        }
        for r in self.paired:
            if any(_head(h) in visible for h in r[2]):
                active.update(_names(r))
        self.selected = [r for r in laws if _names(r) <= active]
        self.direct = defaultdict(list)
        self.memo = {}
        for r in self.selected:
            for c in r[4]:
                if not _rule(c) and _head(c) not in r[1]:
                    self.direct[_head(c)].append((r, c))
        self.fixed = {k: () for k in self.fixed if _names(k) <= visible and not self.sides(k)}

    def leaf(self, facts, g):
        if g in facts:
            return facts[g]
        if self.sides(g) or any(self.absurd(f) or self.sides(f) for f in facts):
            proof = self.equality(facts, g)
            if proof is not None:
                return proof
        for law, c in self.direct.get(_head(g), ()):
            self.tick()
            env = {}
            if not self.match(c, g, set(law[1]), env) or len(env) != len(law[1]):
                continue
            try:
                needs = tuple(self.sub(h, env) for h in law[2])
            except ValueError:
                continue
            if all(h in facts for h in needs):
                return _merge(*(facts[h] for h in needs)) + (self.call(law, env),)

    def keep(self, o, g, law, needs, domain, known, proof):
        if o == g or self.absurd(o):
            return True
        arms = self.cases(o)
        if arms:
            return any(g in arm for arm in arms) or all(h in known for h in needs)
        if _rule(o):
            if not o[1] and len(o[4]) == 1 and self.absurd(o[4][0]):
                return True
            # Avoid generating arbitrarily deep compositions of operators.
            return ((self.group(o) or any(self.shape(o) == self.shape(h) for h in needs))
                    and len(_text(o)) < 850 and all(t in domain for t in _terms(o))
                    and not any(s[0] == 'apply' and s[1] == _text(law) for s in proof))
        lifted = any(_head(c) in law[1] for c in law[4])
        return all(t in domain or (lifted and isinstance(t, tuple) and not _rule(t)
                   and all(x in domain for x in t[1:])) for t in _terms(o))

    def saturate(self, known, g):
        facts = known.copy()
        for f in known:
            pair = self.sides(f)
            if pair and pair[0] != pair[1]:
                rev = self.equation(*pair[::-1])
                p = self.equality(known, rev)
                if p is not None:
                    facts[rev] = p
        domain = {t for f in tuple(facts) + (g,) for t in _terms(f)}
        done, ix = set(), defaultdict(dict)
        added = list(facts)
        for _ in range(8):
            if not added or len(facts) > 96:
                break
            for f in added:
                ix[self.shape(f)][f] = None
            added = []
            for law in self.selected + list(filter(self.eligible, facts)):
                self.tick()
                ps = frozenset(law[1])
                if any(_head(h) not in ps and self.shape(h) not in ix for h in law[2]):
                    continue
                hs = sorted(law[2], key=lambda h: 1000 if _head(h) in ps else len(ix[self.shape(h)]))
                # Once the other premises can determine an operator, defer
                # one of its instances and check that instance explicitly.
                if (_head(hs[-1]) in ps and
                        _names(hs[-1]) & ps <= frozenset().union(*map(_names, hs[:-1]))):
                    hs.pop()
                for env in self.join(hs, ps, ix, {}):
                    key = law, tuple(env[v] for v in law[1])
                    if key in done:
                        continue
                    if key not in self.memo:
                        try:
                            self.memo[key] = (
                                tuple(self.sub(h, env) for h in law[2]),
                                tuple(self.sub(c, env) for c in law[4]),
                            )
                        except ValueError:
                            continue
                    needs, outs = self.memo[key]
                    if all(o in facts for o in outs):
                        done.add(key)
                        continue
                    proofs = [self.leaf(facts, h) for h in needs]
                    if None in proofs:
                        continue
                    done.add(key)
                    prior = _merge(facts.get(law, ()), *proofs)
                    for o in outs:
                        if o in facts or not self.keep(o, g, law, needs, domain, known, prior):
                            continue
                        facts[o] = prior + (self.call(law, env),)
                        added.append(o)
                        if o == g or self.absurd(o):
                            return facts
            if self.leaf(facts, g) is not None:
                break
        return facts

    def single(self, known, g, depth, trail):
        self.tick()
        if g in known:
            return known[g]
        if _rule(g) and not self.sides(g) and not self.cases(g) and not self.absurd(g):
            if not g[3]:
                return self.frame(known, g, depth, trail)
            return
        facts = self.saturate(known, g)
        path = self.leaf(facts, g)
        if path is not None or not depth:
            return path
        for law, c in self.direct.get(_head(g), ()):
            if law not in self.paired:
                continue
            env = {}
            if self.match(c, g, set(law[1]), env) and len(env) == len(law[1]):
                needs = tuple(self.sub(h, env) for h in law[2])
                path = self.solve(facts, needs, depth - 1, trail)
                if path is not None:
                    return path + (self.call(law, env),)
        for f in facts:
            arms = self.cases(f)
            if not arms or f in trail or any(all(x in facts for x in arm) for arm in arms):
                continue
            branches = []
            for arm in arms:
                child = _scope((), arm, (), (g,))
                p = self.frame(known, child, depth - 1, trail | {f})
                if p is None:
                    break
                branches.append(p)
            else:
                return _merge(facts[f], *branches) + (leo._PackBranches.finish(self, f, g),)

    def solve(self, known, jobs, depth, trail):
        paths = []
        for g in jobs:
            path = self.single(known, g, depth, trail)
            if path is None:
                return
            paths.append(path)
        return _merge(*paths)


def _closure_plan(trial, request, deadline, attempts=120000):
    p = _Closure(trial, request, deadline)
    p.limit = min(p.limit, attempts)
    p.setup()
    return p.finish(request, p.solve(p.fixed, p.goals, 1, set()))


class _StructuredPremises(_Demand):
    """Match whole conclusions, then discharge their structured premises.

    The forward index supplies atomic inputs. Each missing implication gets
    a fresh local scope. We can also redo the joins under a case assumption
    or under a negation when the required elimination law is in scope.
    """

    def index(self):
        super().index()
        active = set(self.seed)
        for law in self.paired:
            if any(_head(h) in self.seed for h in law[2]):
                active.update(_names(law))
        # A matching quantified conclusion can have an auxiliary operator
        # that only occurs in its premises, e.g. a constructor for induction.
        wanted = self.goals[0][4][0]
        if _rule(wanted):
            for law in self.back[self.shape(wanted)]:
                if len(_names(law) - self.seed) <= 1:
                    active.update(_names(law))
        self.laws = {r: None for r in self.laws if _names(r) <= active and r[2]}
        self.forward = [
            r for r in self.forward
            if r in self.laws and any(
                not _rule(t) or self.sides(t) or self.cases(t) or self.absurd(t) for t in r[4]
            )
        ]
        self.fixed = {r: () for r in self.fixed if _names(r) <= self.seed}
        self.focused = not _rule(wanted)

    def direct(self, goal):
        """Use only matches that determine every argument of the rule."""
        for rule in self.back[self.shape(goal)]:
            self.tick()
            if rule not in self.laws:
                continue
            params = set(rule[1])
            for result in rule[4]:
                row = {}
                if self.match(result, goal, params, row) and params == row.keys():
                    yield rule, tuple(self.sub(t, row) for t in rule[2]), self.call(rule, row)

    def discharge(self, facts, vs, hs, gs, path):
        # Keep steps supplying outer facts outside the new argument.
        prior = {step for proof in facts.values() for step in proof}
        prefix = tuple(step for step in path if step in prior)
        local = tuple(step for step in path if step not in prior)
        return prefix + leo._Lifted.wrap(self, vs, hs, gs, local)

    def choice(self, facts, goal):
        for i, arm in enumerate(self.cases(goal) or ()):
            if all(t in facts for t in arm):
                vs, hs, gs = leo._Lifted.enter(self, goal)
                prefix = _merge(*(facts[t] for t in arm))
                return prefix + leo._Lifted.wrap(self, vs, hs, gs, (self.call(hs[i], {}),))

    def contradiction(self, facts, goal):
        for deny, path in facts.items():
            if self.absurd(deny):
                return path + (leo._PackBranches.finish(self, deny, goal),)
            if not (
                _rule(deny) and not deny[1] and not deny[3]
                and len(deny[2]) == len(deny[4]) == 1 and self.absurd(deny[4][0])
            ):
                continue
            item = deny[2][0]
            proof = facts.get(item)
            if proof is None:
                # A disjunct just established can refute an assumed negation
                # through either direction of an available equivalence.
                for rule, need, call in self.direct(item):
                    if rule in self.paired and len(need) == 1:
                        supplied = self.choice(facts, need[0])
                        if supplied is not None:
                            proof = supplied + (call,)
                            break
            if proof is not None:
                return _merge(path, proof) + (
                    self.call(deny, {}), leo._PackBranches.finish(self, deny[4][0], goal)
                )

    def branch(self, facts, goal):
        for f, path in facts.items():
            arms = self.cases(f)
            if not arms or not any(goal in arm for arm in arms):
                continue
            steps = []
            for arm in arms:
                local = self.saturate({**facts, **dict.fromkeys(arm, ())}, (goal,))
                proof = local[goal] if goal in local else self.contradiction(local, goal)
                if proof is None:
                    break
                steps.append(self.discharge(facts, (), arm, (goal,), proof))
            else:
                return _merge(path, *steps) + (leo._PackBranches.finish(self, f, goal),)

    def join_rules(self, facts, goal, depth=2, trail=()):
        self.tick()
        if goal in facts:
            return facts[goal]
        if _rule(goal) and not self.sides(goal) and not goal[3]:
            if self.cases(goal):
                return self.choice(facts, goal)
            vs, hs, gs = leo._Lifted.enter(self, goal)
            local = self.saturate({**facts, **dict.fromkeys(hs, ())}, gs)
            for t in gs:
                if t not in local:
                    path = self.equality(local, t)
                    if path is not None:
                        local[t] = path
            if all(t in local for t in gs):
                return self.discharge(facts, vs, hs, gs, _merge(*(local[t] for t in gs)))
        if depth < 0:
            return
        trail = trail + (goal,)
        proposals = []
        for law, need, step in self.direct(goal):
            missing = tuple(t for t in need if t not in facts)
            if any(not _rule(t) or t in trail for t in missing):
                continue
            # More supplied premises first, with specific outputs before
            # abstract ones. Count expression nodes rather than name lengths.
            priority = (len(missing) - len(need), -_text(law[4][0]).count("["))
            prefix = _merge(*(facts[t] for t in need if t in facts))
            proposals.append((priority, missing, prefix + (step,)))
        for _, missing, step in sorted(proposals, key=lambda t: t[0]):
            proofs = []
            for t in missing:
                path = self.join_rules(facts, t, depth - 1, trail)
                if path is None:
                    break
                proofs.append(path)
            else:
                return _merge(*proofs, step)

    def refute(self, facts, goal):
        value = next((t for t in _terms(goal) if not _rule(t) and "[]" not in _text(t)), None)
        if value is None:
            return
        for rule, path in facts.items():
            schema = self.schema(rule)
            if not schema or len(rule[2]) != 1:
                continue
            row = dict.fromkeys(rule[1], value)
            row[schema[0]] = (False, tuple(self.fresh() for _ in schema[1:]), goal)
            if self.sub(rule[4][0], row) != goal:
                continue
            neg2 = self.sub(rule[2][0], row)
            if not (_rule(neg2) and len(neg2[4]) == 1 and self.absurd(neg2[4][0])):
                continue
            neg = _scope((), (goal,), (), neg2[4])
            if neg2 != _scope((), (neg,), (), neg2[4]):
                continue
            # Any unary implication to the denied goal can also refute
            # its antecedent. Build a separate proof of that negation.
            local = {**facts, neg: ()}
            for _, need, op in self.direct(goal):
                if len(need) == 1 and not _rule(need[0]) and _head(need[0]) == _head(goal):
                    contra = _scope((), need, (), neg[4])
                    local[contra] = leo._Lifted.wrap(self, (), need, neg[4], (op, self.call(neg, {})))
            proof = self.join_rules(local, goal)
            if proof is not None:
                argument = self.discharge(facts, (), (neg,), neg[4], proof + (self.call(neg, {}),))
                return _merge(path, argument) + (self.call(rule, row),)

    def run(self):
        self.index()
        vs, hs, gs = leo._Lifted.enter(self, self.goals[0])
        goal, = gs
        local = self.saturate({**self.fixed, **dict.fromkeys(hs, ())}, gs)
        path = self.branch(local, goal) or self.join_rules(local, goal) or self.refute(local, goal)
        if path is not None:
            return leo._Lifted.wrap(self, vs, hs, gs, path)


def _comparison_plan(trial, request, deadline, attempts=120000):
    parts = components(request)
    if len(parts) != 1 or not isInf(parts[0]):
        return
    pins = frozenset(leo._scope_tokens(trial._fixed_tokens))
    root = leo._net_read(parts[0], pins & leo._rule_tokens(parts[0]))
    if root[3] or len(root[4]) != 1:
        return
    scoped = _rule(root[4][0]) and root[4][0][1]
    if not any(
        _rule(h) and (scoped or _Demand.schema(h) or any(map(_Demand.absurd, h[4])))
        for h in root[2]
    ):
        return
    solver = _StructuredPremises(trial, request, deadline)
    solver.limit = min(solver.limit, attempts)
    return solver.finish(request, solver.run())


class _Bounds(_Demand):
    """Restrict local joins to the goal's language and its direct equalities.
    Open packaged hypotheses, then match quantified goals before introducing
    their binders, even when every condition still requires a subproof.
    """

    def index(self):
        seed = set().union(*map(_names, self.goals))
        names = set(seed)
        # A direct consequence or a two-way presentation can supply a
        # predicate that links the separate parts of a grouped condition.
        root = self.goals[0]
        if _Closure.group(root) or not any(map(_rule, root[2] + root[4])):
            for r in self.laws:
                if any(_head(h) in seed for h in r[2]) and (
                    _scope(r[1], r[4], (), r[2]) in self.laws
                    or (len(r[2]) == 1 and len(_names(r) - seed) <= 1)
                ):
                    names.update(_names(r))
        for fact in self.fixed:
            pair = self.sides(fact)
            if pair and _head(pair[0]) in seed:
                names.update(_names(fact))
        # A rule that packages established facts may supply one extra
        # operator for matching a compound condition.
        for f in self.laws:
            if not f[1] and len(_names(f) - seed) == 1 and any(
                _rule(g) and not g[1] and not g[2] for g in f[4]
            ):
                names.update(_names(f))
        self.fixed = {f: () for f in self.fixed if _names(f) <= names}
        self.laws = {f: None for f in self.laws if _names(f) <= names}
        super().index()
        for f in self.laws:
            if not f[1] and not f[2] and not f[3]:
                self.fixed[f] = ()
        # Compound rules can still be used backwards. Instantiate local
        # rules on demand rather than populating the pool with implications.
        self.forward = [
            f for f in self.forward if not f[1] or all(not _rule(g) or self.absurd(g) for g in f[4])
        ]

    def saturate(self, known, jobs):
        facts = known.copy()
        for f, p in known.items():
            if _rule(f) and not f[1] and not f[2] and not f[3]:
                for out in f[4]:
                    facts.setdefault(out, p + (self.call(f, {}),))
        # An instantiated equation may expose one new term needed to
        # specialise another local premise. Seed these terms before joining.
        wanted = set(t for g in jobs for t in _terms(g))
        ix = defaultdict(dict)
        for f in facts:
            ix[self.shape(f)][f] = None
        for f, plan in tuple(facts.items()):
            if not _rule(f) or f[3] or not f[2] or not any(map(self.sides, f[4])):
                continue
            for row in self.join(f[2], frozenset(f[1]), ix, {}):
                for out in f[4]:
                    if not self.sides(out):
                        continue
                    v = self.sub(out, row)
                    if v in facts or wanted.isdisjoint(self.sides(v)):
                        continue
                    needs = tuple(self.sub(h, row) for h in f[2])
                    facts[v] = _merge(plan, *(facts[h] for h in needs)) + (self.call(f, row),)
        facts = super().saturate(facts, jobs)
        # Transport each original fact through a name for a term once.
        for eq, path in tuple(facts.items()):
            pair = self.sides(eq)
            if not pair or not isinstance(pair[0], str) or '[]' in pair[0] or pair[0] == pair[1]:
                continue
            v = self.fresh()
            for fact, prior in known.items():
                self.tick()
                if pair[0] not in _names(fact) or self.sides(fact):
                    continue
                term = self.replace(fact, {pair[0]: v})
                out = self.sub(term, {v: pair[1]})
                if out not in facts:
                    facts[out] = _merge(path, prior) + self.transfer(eq, term, v, out, fact)
        return facts

    def alternatives(self, facts, g, depth, trail, cand):
        def projection(h):
            return _rule(h) and not h[3] and h[4] and all(k in h[2] for k in h[4])

        # Smaller existing terms tend to close an equation more readily
        # than repeated expansion of both sides under the same symbol.
        terms = set(_terms(g))
        ranked = []
        for score, needs, path in cand:
            delta = 0
            if any(map(projection, needs)) and all(projection(h) or _head(h) != _head(g) for h in needs):
                delta = -6
            elif all(not _rule(h) and terms.issuperset(_terms(h)) for h in needs):
                delta = -3
            elif any(leo._net_height(h) > 2 for h in needs):
                delta = 4
            elif any(self.sides(h) and len(_text(h)) > len(_text(g)) for h in needs):
                delta = 2
            ranked.append(((score[0] + delta, score[1]), needs, path))
        return super().alternatives(facts, g, depth, trail, ranked)

    def frame(self, known, g, depth, trail):
        if depth >= 2 and g[1] and not g[3] and not self.sides(g):
            for f in self.back.get(self.shape(g), ()):
                if not f[1] or not any("[]" in p for p in f[1]):
                    continue
                for out in f[4]:
                    row = {}
                    if not self.match(out, g, set(f[1]), row) or len(row) != len(f[1]):
                        continue
                    if not any(isinstance(x, tuple) and x[0] is False for x in row.values()):
                        continue
                    needs = tuple(self.sub(h, row) for h in f[2])
                    if any(h in trail or h == g for h in needs):
                        continue
                    p = self.solve(known, needs, depth - 1, trail | {g})
                    if p is not None:
                        return p + (self.call(f, row),)
        return leo._ScopeCompletion.frame(self, known, g, depth, trail)

    def transport(self, facts, g, depth, trail):
        # Chain a bounded number of rewrites under arbitrary surrounding
        # operators. Each link records a checked transfer in its direction.
        if self.sides(g):
            def via(h, left):
                self.tick()
                if h in facts:
                    return facts[h]
                x, y = self.sides(h)
                if x == y:
                    return self.equality({}, h)
                if not left:
                    return
                for eq in left:
                    a, b = self.sides(eq)
                    for src, dst, rev in ((a, b, True), (b, a, False)):
                        v = self.fresh()
                        schema = self.replace(h, {src: v})
                        if schema == h:
                            continue
                        prev = self.sub(schema, {v: dst})
                        p = via(prev, tuple(e for e in left if e != eq))
                        if p is not None:
                            return _merge(p, facts[eq]) + self.transfer(eq, schema, v, h, prev, rev)
            links = tuple(eq for eq in facts if self.sides(eq) and self.sides(eq)[0] != self.sides(eq)[1])
            if 1 <= len(links) <= 4:
                plan = via(g, links)
                if plan is not None:
                    return plan
        return super().transport(facts, g, depth, trail)


def _bounds_plan(trial, request, deadline, attempts=120000):
    m = _Bounds(trial, request, deadline)
    m.limit = min(m.limit, attempts)
    if len(m.goals) != 1 or not _rule(m.goals[0]) or m.goals[0][3]:
        return
    m.index()
    return m.finish(request, m.frame(m.fixed, m.goals[0], 7, frozenset()))


class _Strengthened(_Demand):
    """Search for an invariant by matching a rule which implies the target
    or by guarding a conclusion with equality to an observed term."""

    enter = leo._Lifted.enter
    wrap = leo._Lifted.wrap

    def prepare(self):
        # Require an actual principle yielding the predicate on a guarded
        # domain. No induction rule is built into the search or checker.
        self.schemas = []
        for law in self.laws:
            if len(law[1]) != 1 or law[3] or not law[2] or len(law[4]) != 1:
                continue
            p, out = law[1][0], law[4][0]
            if p.count("[]") != 1 or not _rule(out) or len(out[1]) != 1 or out[3] or not out[2]:
                continue
            if out[4] == ((p, out[1][0]),) and any(p in _names(h) for h in law[2]):
                self.schemas.append((law, p, out))

    def invariants(self, facts, goal):
        # A stronger invariant is useful when an elimination rule recovers
        # the desired property pointwise using just the original guards.
        vs, hs, gs = self.enter(goal)
        if len(vs) != 1 or len(gs) != 1 or "[]" in vs[0]:
            return
        x, target = vs[0], gs[0]
        scoped = {**facts, **dict.fromkeys(hs, ())}
        for rule in reversed(self.rules):
            for needs, path in self.paths(scoped, target, (rule,)):
                if len(needs) != 1:
                    continue
                v = needs[0]
                if _rule(v) and v[1] and v[2] and x in _names(v) and _head(target) in _names(v):
                    yield (False, vs, v), hs, gs, path

    def supply(self, facts, g):
        # Look for a rule with all conditions already present.
        if g in facts:
            return facts[g]
        if g in self.laws:
            return ()
        pair = self.sides(g)
        if pair:
            a, b = pair
            if a == b:
                return self.wrap(*self.enter(g), ())
            path = self.transport(facts, g, 0, frozenset())
            if path is not None:
                return path
        for rule in list(facts) + self.by_shape[self.shape(g)] + ([] if _rule(g) else self.generic):
            if not _rule(rule) or rule[3] or self.sides(rule):
                continue
            for needs, path in self.paths(facts, g, (rule,)):
                if not needs:
                    return path

    def prove_inner(self, facts, g, depth):
        self.tick()
        plan = self.supply(facts, g)
        if plan is not None:
            return plan
        if depth < 1:
            return
        # Match the whole requested rule before opening its assumptions.
        for law in self.by_shape[self.shape(g)]:
            for needs, path in self.paths(facts, g, (law,)):
                if not needs or len(needs) > 2:
                    continue
                ready = {h: self.supply(facts, h) for h in needs}
                left = [h for h in needs if ready[h] is None]
                if not left:
                    return _merge(*ready.values(), path)
                if (
                    len(left) == 1
                    and _rule(left[0])
                    and left[0][1]
                    and not self.sides(left[0])
                    and _names(left[0]) <= _names(g) | frozenset().union(*map(_names, facts))
                ):
                    p = self.introduce(facts, left[0], depth - 1)
                    if p is not None:
                        return _merge(p, *(v for v in ready.values() if v), path)
        if _rule(g) and not g[3] and not self.sides(g):
            return self.introduce(facts, g, depth - 1)
        if not _rule(g):
            return self.atomic(facts, g)

    def introduce(self, facts, g, depth):
        vs, hs, jobs = self.enter(g)
        known = {**facts, **dict.fromkeys(hs, ())}
        body = []
        for goal in jobs:
            p = self.prove_inner(known, goal, depth)
            if p is None:
                return
            body.append(p)
        return self.wrap(vs, hs, jobs, _merge(*body))

    def atomic(self, facts, g):
        if any(map(self.sides, facts)):
            q = self.exclude(facts, g) or self.from_nested(facts, g)
            if q is not None:
                return q
        for f in facts:
            if not _rule(f) or self.sides(f) or f[3]:
                continue
            for needs, path in self.paths(facts, g, (f,)):
                ready = [self.supply(facts, t) for t in needs]
                if None not in ready:
                    return _merge(*ready, path)
        # A predicate inferred from quantified premises can yield a new
        # rule. Specialise it or use it as an input to an elimination rule.
        for law in reversed(self.rules):
            if not any(_head(c) in law[1] for c in law[4]) or len(law[2]) < 2:
                continue
            ps = set(law[1])
            for row in self.rows(ps, law[2], facts, {}, True):
                if not any(isinstance(v, tuple) and v[0] is False for v in row.values()):
                    continue
                try:
                    needs = tuple(self.sub(h, row) for h in law[2])
                    outputs = tuple(self.sub(c, row) for c in law[4])
                except ValueError:
                    continue
                rest = [t for t in needs if t not in facts]
                if len(rest) > 1:
                    continue
                ready = [self.supply(facts, t) for t in needs]
                if None in ready:
                    continue
                path = _merge(*ready) + (self.call(law, row),)
                done = self.supply({**facts, **dict.fromkeys(outputs, path)}, g)
                if done is not None:
                    return done

    def guarded(self, known, g):
        # A compound instance of an induction hypothesis can be handled by
        # leaving the induction variable free and carrying equality as a guard.
        vs, hs, gs = self.enter(g)
        if len(gs) != 1 or _rule(gs[0]):
            return
        for law, p, out in self.schemas:
            free = set(out[1])
            for binding in self.rows(free, out[2], known, {}, True):
                term = binding[out[1][0]]
                if not isinstance(term, tuple) or _rule(term):
                    continue
                guards = tuple(self.sub(h, binding) for h in out[2])
                if any(h not in known for h in guards):
                    continue
                facts = {**known, **dict.fromkeys(hs, ())}
                self.select(facts, g, law)
                x = self.fresh()
                new = _scope((), (self.equation(x, term),), (), gs)
                actual = {p: (False, (x,), new)}
                jobs = [self.sub(t, actual) for t in law[2]]
                for f in self.rules:
                    if not f[1] and not f[2]:
                        facts[f] = ()
                proof = []
                for h in jobs:
                    if not _rule(h) or h[3]:
                        break
                    step = self.introduce(facts, h, 3)
                    if step is None:
                        break
                    proof.append(step)
                else:
                    eq = self.equation(term, term)
                    general = self.sub(out, actual)
                    ins = {general[1][0]: term}
                    transfer = self.sub(general[4][0], ins)
                    q = _merge(*proof) + (self.call(law, actual), self.call(general, ins))
                    return self.wrap(vs, hs, gs, q + self.supply(facts, eq) + (self.call(transfer, {}),))

    def from_nested(self, facts, g):
        # A required antecedent may simply be a projection of its inputs.
        for law in reversed(self.rules):
            if len(law[2]) < 2:
                continue
            for needs, path in self.paths(facts, g, (law,), nested=True):
                if len(needs) > 2:
                    continue
                ready = []
                for h in needs:
                    if _rule(h) and h[1] and not h[3] and set(h[4]) <= set(h[2]):
                        q = self.wrap(*self.enter(h), ())
                    else:
                        q = self.supply(facts, h)
                    if q is None:
                        break
                    ready.append(q)
                else:
                    return _merge(*ready, path)

    def exclude(self, facts, g):
        for law in self.rules:
            for denial in law[4]:
                if (
                    not _rule(denial)
                    or denial[1]
                    or denial[3]
                    or len(denial[4]) != 1
                    or not self.absurd(denial[4][0])
                ):
                    continue
                absurd = denial[4][0]
                for needs, path in self.paths(facts, absurd, (law,), nested=True):
                    ready = [self.supply(facts, h) for h in needs]
                    if None not in ready:
                        return _merge(*ready, path) + (leo._PackBranches.finish(self, absurd, g),)

    def strengthen(self, known, g):
        if not _rule(g) or not g[1] or g[3] or self.sides(g):
            return
        v = self.guarded(known, g)
        if v is not None:
            return v
        for law, p, out in self.schemas:
            if len(g[1]) == 1:
                env = {}
                if not self.match(out, g, {p}, env):
                    continue
                self.select(known, g, law)
                for value, hs, gs, finish in self.invariants(known, g):
                    actual = {p: value}
                    work = []
                    for h in law[2]:
                        step = self.prove_inner(known, self.sub(h, actual), 4)
                        if step is None:
                            break
                        work.append(step)
                    else:
                        result = self.sub(out, actual)
                        vs = value[1]
                        step = self.call(result, {result[1][0]: vs[0]})
                        return (
                            _merge(*work)
                            + (self.call(law, actual),)
                            + self.wrap(vs, hs, gs, (step,) + finish)
                        )

    def select(self, known, g, law):
        names = frozenset().union(*map(_names, (*known, g, law)))
        # The rule projecting an invariant onto the requested predicate can
        # introduce one extra relation in its quantified premise.
        extra = set()
        for r in self.laws:
            if len(_names(r) - names) != 1 or not _names(r) & names or r[3]:
                continue
            if any(_head(o) in r[1] for o in r[4]) and any(_rule(h) and h[1] for h in r[2]):
                extra.update(_names(r) - names)
        names |= extra
        self.rules = [r for r in self.laws if _names(r) <= names and not r[3] and r != law]
        self.generic = [r for r in reversed(self.rules) if any(_head(c) in r[1] for c in r[4])]
        self.by_shape = defaultdict(list)
        for r in reversed(self.rules):
            for out in r[4]:
                self.by_shape[self.shape(out)].append(r)

    def run(self):
        self.prepare()
        if not self.schemas:
            return
        root = self.goals[0]
        self.fixed = {
            f: ()
            for f in self.fixed
            if _names(f) <= _names(root) or self.sides(f) and _names(f) & _names(root)
        }
        vs, hs, gs = self.enter(root)
        if len(gs) == 1:
            proof = self.strengthen({**self.fixed, **dict.fromkeys(hs, ())}, gs[0])
            if proof is not None:
                return self.wrap(vs, hs, gs, proof)


def _lift_plan(trial, request, deadline, attempts=120000):
    p = _Strengthened(trial, request, deadline)
    p.limit = min(p.limit, attempts)
    if len(p.goals) != 1 or not _rule(p.goals[0]) or p.goals[0][3]:
        return
    return p.finish(request, p.run())


def _scoped_plan(trial, request, deadline, attempts):
    """Give a short chain a turn within the existing shared allowance."""
    proposals = leo._branch_proposals(trial, request, deadline)
    if proposals:
        return proposals[0][1]


def _join_methods():
    """Strategies 223–227 in the common agenda, independent of search policy."""
    return {
        _local_plan: "Joining premises in local scopes",
        _closure_plan: "Specialising derived rules",
        _comparison_plan: "Structured premises under alternatives",
        _bounds_plan: "Transport through local equations",
        _lift_plan: "Strengthening an induction predicate",
    }


def _structured_joins(trial, request, report, end, record, attempts, advice, *, scoped_first=False):
    """Use the original language of the request to choose a short agenda.

    Structure selects the passes. Only replayed recipes are eligible, and
    every pass shares a deadline with the other local search strategies.
    """
    parts = components(request)
    if len(parts) != 1 or not isInf(parts[0]):
        return
    pins = frozenset(leo._scope_tokens(trial._fixed_tokens))
    root = leo._net_read(parts[0], pins & leo._rule_tokens(parts[0]))
    if not _rule(root) or root[3] or not root[4]:
        return

    def equation(term):
        return _rule(term) and (_Demand.sides(term) or any(map(equation, term[2] + term[4])))

    # Avoid building a higher-order index for a plain first-order chain.
    nested = any(map(_rule, root[2] + root[4]))
    compound = any(isinstance(x, tuple) for h in root[2] + root[4] for x in _terms(h))
    if not nested and not compound:
        return
    jobs = []
    labels = _join_methods()
    if (root[1] and not _Demand.sides(root) and
            (scoped_first or (not nested and leo._witness_route(trial, root[4])))):
        jobs.append(("Scoped rule chaining", _scoped_plan))
    if nested:
        jobs.append((labels[_comparison_plan], _comparison_plan))
    if any(map(equation, root[2])) or _Closure.group(root) or (compound and not nested):
        jobs.append((labels[_bounds_plan], _bounds_plan))
    if any(_rule(x) and x[1] and x[2] and not _Demand.sides(x) for x in root[4]):
        jobs.append((labels[_lift_plan], _lift_plan))
    if compound or _Closure.group(root) or any(_rule(x) and x[4] and not x[3] for x in root[2]):
        jobs.append((labels[_closure_plan], _closure_plan))
    if advice:
        jobs = leo._prioritise(jobs, advice)
    for i, (label, method) in enumerate(jobs):
        start = monotonic()
        if start >= end:
            break
        until = start + (end - start) / (len(jobs) - i)
        try:
            plan = method(trial, request, until, attempts)
            if plan and monotonic() < end:
                result = _checked_join(trial, request, plan, label, report, record)
                if result:
                    return result
        except (ValueError, KeyError, TypeError, IndexError, StopIteration, _SearchLimit, RecursionError, TimeoutError):
            continue


def _local_plan(trial, request, end, attempts):
    """Construct a candidate for the common agenda or an early pass."""
    planner = _Demand(trial, request, end)
    planner.limit = min(planner.limit, attempts)
    if monotonic() >= end or not planner.ops:
        return None
    vocabulary = frozenset().union(*map(_names, planner.goals))
    if not any(_names(law) & vocabulary for law in planner.ops):
        return None
    steps = planner.run()
    if steps is None:
        return None
    return planner.finish(request, steps)


def _local_joins(trial, request, report, end, record, attempts):
    """Accept a local join only after replay in an isolated branch."""
    plan = _local_plan(trial, request, end, attempts)
    if plan and monotonic() < end:
        return _checked_join(trial, request, plan, _join_methods()[_local_plan], report, record)


def _checked_join(trial, request, plan, strategy, report, record):
    from ada_editor_engine import _reuse_proof
    from ada import _ProofContext

    plan = leo._checked_plan(trial, request, plan)
    if not plan:
        return None
    private = trial._branch()
    private._context = _ProofContext(None)
    private._definitions = ()
    try:
        local = _reuse_proof(private, request, plan)
    except (ValueError, _SearchLimit, RecursionError):
        local = False
    label, tree = leo._proposal_trace(strategy, plan, trial._fixed_tokens)
    return leo._record(
        report,
        None,
        None,
        others=[("direct" if local else "reuse", label, plan)],
        traces={id(plan): tree},
        record_alternate=record,
    )


def _focused(trial, request, row, end, depth, attempts, record_alternate, *, view=None, advice=None):
    """Share one short time slice, including retrieval and validation."""
    from ada_editor_engine import _proof_recipe, _reuse_proof
    from ada import _ProofContext

    if view is None:
        view = _shortlist(trial, request, end)
    if view is None:
        return None

    def match(scope, goal, until):
        solver = leo._WithTheorems(scope, min(attempts, 4096), until)
        branch = trial._branch()
        if solver.solve(branch, goal, min(6, depth)):
            yield 'Rule matching', _proof_recipe(branch, 0)

    # Try a cheap application first, followed by structural methods.
    # Unspent shares carry forward. The complete agenda has a separate reserve.
    methods = [match] if view.schematic else [match, *_agenda(view, request)]
    if advice:
        methods = leo._prioritise(methods, advice)
    for i, method in enumerate(methods):
        now = monotonic()
        if now >= end:
            break
        until = now + (end - now) / (len(methods) - i)
        try:
            for label, plan in method(view, request, until):
                if monotonic() >= end:
                    return None
                plan = leo._checked_plan(trial, request, plan)
                if not plan:
                    continue
                private = trial._branch()
                private._context = _ProofContext(None)
                private._definitions = ()
                try:
                    local = _reuse_proof(private, request, plan)
                except (ValueError, _SearchLimit, RecursionError):
                    local = False
                label, tree = leo._proposal_trace(label, plan, trial._fixed_tokens)
                return leo._record(row, None, None,
                                   others=[('direct' if local else 'reuse', label, plan)],
                                   traces={id(plan): tree}, record_alternate=record_alternate)
        except (ValueError, KeyError, _SearchLimit, RecursionError, TimeoutError):
            continue
    return None


def propose(trial, request, hints, row, budget, *, similar, pattern, max_depth,
            max_attempts, record_alternate=None, nearby=(), advice=None):
    """Keep the original structured and relevance-ranked passes."""
    return _propose(
        trial, request, hints, row, budget, similar=similar, pattern=pattern,
        max_depth=max_depth, max_attempts=max_attempts, record_alternate=record_alternate,
        nearby=nearby, advice=advice, scoped_first=False, engine_version=4,
    )


def _propose(trial, request, hints, row, budget, *, similar, pattern, max_depth,
             max_attempts, record_alternate, nearby, advice, scoped_first, engine_version):
    """Use the same anonymous vocabulary, clock and proof format as Leo."""
    if hints or similar or pattern is not None:
        return leo.propose(trial, request, hints, row, budget, similar=similar,
                           pattern=pattern, max_depth=max_depth, max_attempts=max_attempts,
                           record_alternate=record_alternate)
    if not leo._eligible_goal(trial, request):
        return None
    finish = monotonic() + budget
    scope = leo._AnonymousScope(trial, request)
    remaining = finish - monotonic()
    if remaining <= 0:
        return None
    report, alternatives = {}, []
    record = alternatives.append if record_alternate else None
    result = None
    if max_depth >= 3 and max_attempts >= 64:
        _check_inferences(scope.request, scope.trial._fixed_tokens)
        if nearby:
            result = leo._nearby_proof(scope.trial, scope.preferred(nearby), scope.request, report,
                                       remaining, max_depth, max_attempts, record)
            remaining = finish - monotonic()
    reserve = finish - 0.6 * remaining
    if not result and remaining > 0 and max_depth >= 7 and max_attempts >= 64:
        # Keep the final 60% for the complete agenda. Unused time passes
        # on to the existing local joins and previews.
        end = min(reserve, monotonic() + min(8.0, 0.28 * remaining))
        result = _structured_joins(scope.trial, scope.request, report, end, record, max_attempts,
                                   advice, scoped_first=scoped_first)
        remaining = finish - monotonic()
    if not result and remaining > 0 and max_depth >= 7 and max_attempts >= 64:
        try:
            # Bound the additional pass and leave the existing fallback
            # schedule its own share of this request's remaining clock.
            end = min(reserve, monotonic() + min(2.4, 0.32 * remaining))
            result = _local_joins(scope.trial, scope.request, report, end, record, max_attempts)
        except (ValueError, KeyError, TypeError, IndexError, StopIteration, _SearchLimit, RecursionError, TimeoutError):
            pass
        remaining = finish - monotonic()
    if not result and remaining > 0 and max_depth >= 3 and max_attempts >= 64:
        view = None
        first = min(reserve, finish - 0.9 * remaining)
        try:
            view = _shortlist(scope.trial, scope.request, first)
            if view is not None:
                # Schematic matching has no wider vocabulary pass. Let it
                # use that share while preserving the full-search reserve.
                until = reserve if view.schematic else first
                result = _focused(scope.trial, scope.request, report, until, max_depth,
                                  max_attempts, record, view=view, advice=advice)
        except (ValueError, KeyError, _SearchLimit, RecursionError, TimeoutError):
            pass
        # The joins, retrieval and previews share the same 40% allowance.
        # Leave the complete search its original reserve on a fresh branch.
        if not result and view is not None and view.wider:
            until = reserve
            preview = _Preview(scope.trial._branch())
            preview.statements = view.wider
            allowance = until - monotonic()
            if allowance > 0:
                try:
                    result = leo._search_anonymous(
                        preview, scope.request, (), report, allowance,
                        similar=False, pattern=None, max_depth=max_depth,
                        max_attempts=min(16384, max_attempts), record_alternate=record,
                        advice=advice, scoped_first=scoped_first)
                except (ValueError, KeyError, _SearchLimit, RecursionError, TimeoutError):
                    pass
    if not result:
        remaining = finish - monotonic()
        if remaining <= 0:
            return None
        result = leo._search_anonymous(scope.trial, scope.request, (), report, remaining,
                                       similar=False, pattern=None, max_depth=max_depth,
                                       max_attempts=max_attempts, record_alternate=record,
                                       advice=advice, scoped_first=scoped_first)
    if result:
        if 'economy' in report:
            row['economy'] = report['economy']
            row['economy']['engineVersion'] = engine_version
        if record:
            for alternative in alternatives:
                record_alternate(scope.translate(alternative))
        return scope.translate(result)
    return None
