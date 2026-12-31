"""Iris v2. Compress the logical structure, search it, then replay ordinary ADA.

Only anonymous expressions enter this module. The cache stores syntax, never a
proof, its truth, or a choice of strategy. Neither tags nor unification justify
a deduction. A candidate must expand to operations accepted in the actual
evidence scope. All automatic passes use compressed syntax.
"""
from collections import defaultdict
from functools import lru_cache
from time import monotonic

import ada
import ada_search as net
import ada_saturation as saturation
from ada_search import (_net_head as head, _net_rule as rule,
                        _net_names as names)


class Tag:
    """Search-only heads in a namespace disjoint from ordinary masked names."""
    eq, either, group, neg, bottom = ('\0' + k for k in ('=', '|', '&', '~', '!'))
    false = (bottom,)


@lru_cache(maxsize=16384)
def _pack(t):
    """Contract only the full binding pattern. Keep grouped cases and their order."""
    if isinstance(t, str):
        return t
    if not rule(t):
        return (t[0],) + tuple(map(_pack, t[1:]))
    _, ps, hs, ws, gs = t
    if not ws and len(gs) == 1:
        out = gs[0]
        if (len(ps) == len(hs) == 1 and ps[0].count('[]') == 1
                and head(out) == head(hs[0]) == ps[0]
                and isinstance(out, tuple) and isinstance(hs[0], tuple)
                and len(out) == len(hs[0]) == 2):
            a, b = hs[0][1], out[1]
            if a and b and ps[0] not in names(a) and ps[0] not in names(b):
                return (Tag.eq, _pack(a), _pack(b))
        if (len(ps) == 2 and ps[0].count('[]') == 1 and '[]' not in ps[1]
                and out == ps):
            if not hs:
                return Tag.false
            if len(hs) >= 2 and all(
                rule(h) and not h[1] and not h[3] and h[4] == gs and h[2]
                and all(names(v).isdisjoint(ps) for v in h[2]) for h in hs
            ):
                return (Tag.either,) + tuple((Tag.group,) + tuple(map(_pack, h[2])) for h in hs)
        if not ps and len(hs) == 1 and _pack(out) == Tag.false:
            return (Tag.neg, _pack(hs[0]))
    return net._net_scope(ps, tuple(map(_pack, hs)), ws, tuple(map(_pack, gs)))


def _imp(assumptions, outputs):
    return (None, (), assumptions, (), outputs)


@lru_cache(maxsize=16384)
def _expand(t):
    """Recreate binders in a namespace separate from all search variables."""
    if isinstance(t, str):
        return t
    if rule(t):
        return (None, t[1], tuple(map(_expand, t[2])), t[3], tuple(map(_expand, t[4])))
    if t[0] == Tag.neg:
        return _imp((_expand(t[1]),), (_expand(Tag.false),))
    if t[0] == Tag.eq:
        a, b = map(_expand, t[1:])
        f = 'e' + str(1 + max(net._net_height(a), net._net_height(b))) + '[]'
        return (None, (f,), ((f, a),), (), ((f, b),))
    if t[0] in (Tag.either, Tag.bottom):
        cases = tuple(tuple(map(_expand, group[1:])) for group in t[1:])
        level = 1 + max((net._net_height(p) for group in cases for p in group), default=0)
        h, u = 'r' + str(level) + '[]', 'u' + str(level)
        out = ((h, u),)
        return (None, (h, u), tuple(_imp(group, out) for group in cases), (), out)
    return (t[0],) + tuple(map(_expand, t[1:]))


def _text(t):
    return net._net_text(_expand(t))


def _seq(xs):
    return ''.join('[' + _text(x) + ']' for x in xs)


def _block(given, path, goals):
    intro = (('assume', _seq(given)),) if given or net._EXPLICIT_EMPTY_ASSUMPTION else ()
    block = intro + path + (('restate', _seq(goals)),)
    return ('argument', block, None)


def _call(law, *args):
    return ('apply', _text(law), tuple(_text(a) for a in args), ())


def _abstract(law, var, body, *args):
    return ('apply', _text(law), (((var,), _text(body)),) + tuple(map(_text, args)), ())


def _measure(t, limit=1536):
    """Bound tree size before hashing a shared term that could grow exponentially."""
    stack = [t]
    while stack:
        node = stack.pop()
        limit -= 1
        if limit < 0:
            raise ada._SearchLimit
        if isinstance(node, tuple):
            if len(node) > limit:
                raise ada._SearchLimit
            stack.extend(node)
    return limit


def sub(t, env):
    # Reject excessive expansion before normalisation traverses repeated inputs.
    if any(isinstance(v, tuple) for v in env.values()):
        remaining = 1536
        stack = [t]
        while stack:
            node = stack.pop()
            remaining -= 1
            if remaining < 0:
                raise ada._SearchLimit
            if isinstance(node, tuple):
                stack.extend(node)
            elif node in env and isinstance(env[node], tuple):
                remaining = _measure(env[node], remaining)
    return net._net_sub(t, env)


def _valid_inputs(ps, row):
    return all(p in row and ('[]' not in p or (
        isinstance(row[p], str) and not row[p].startswith('\0') and
        row[p].count('[]') == p.count('[]'))) for p in ps)


def _replace(t, old, new):
    if t == old:
        return new
    if isinstance(t, str):
        return t
    if rule(t):
        return (None, t[1], tuple(_replace(h, old, new) for h in t[2]),
                t[3], tuple(_replace(g, old, new) for g in t[4]))
    return (t[0],) + tuple(_replace(x, old, new) for x in t[1:])


def _context(a, b, x, y, hole):
    """Abstract exactly the occurrences which differ, even under a binder."""
    if a == b:
        return a
    if a == x and b == y:
        return hole
    if (isinstance(a, str) or isinstance(b, str) or a[0] != b[0] or len(a) != len(b)):
        return None
    if rule(a):
        if a[1] != b[1] or a[3] != b[3] or len(a[2]) != len(b[2]) or len(a[4]) != len(b[4]):
            return None
        hs = tuple(_context(i, j, x, y, hole) for i, j in zip(a[2], b[2]))
        gs = tuple(_context(i, j, x, y, hole) for i, j in zip(a[4], b[4]))
        return None if None in hs + gs else (None, a[1], hs, a[3], gs)
    parts = tuple(_context(i, j, x, y, hole) for i, j in zip(a[1:], b[1:]))
    return None if None in parts else (a[0],) + parts


class _Planner:
    def __init__(self, trial, request, end, attempts):
        self.end, self.left = end, attempts
        self.pins = frozenset(net._scope_tokens(trial._fixed_tokens))
        self.goals = tuple(self.read(x) for x in ada.components(request))
        self.serial = 0
        self.index = defaultdict(list)
        self.forward = []
        self.initial = {}
        self.evidence = trial
        self.seen = set()

    def tick(self):
        self.left -= 1
        if self.left < 0 or monotonic() >= self.end:
            raise ada._SearchLimit

    def fresh(self, like=''):
        self.serial += 1
        return 'i' + str(self.serial) + '[]' * like.count('[]')

    def read(self, x):
        return _pack(net._net_read(x, self.pins & net._rule_tokens(x)))

    def load(self):
        for raw in self.evidence._available():
            self.tick()
            t = self.read(raw)
            if t in self.seen:
                continue
            self.seen.add(t)
            if rule(t) and not t[3]:
                if t[2] and not any('[]' in p for p in t[1]):
                    self.forward.append(t)
                for g in t[4]:
                    self.index[head(g)].append((t, g))
            elif not rule(t) and len(self.initial) < 96:
                self.initial[t] = None

    def introduce(self, facts, t, depth, trail):
        if rule(t):
            _, ps, hs, ws, gs = t
            if ws or not gs or not (ps or hs or net._EMPTY_PREMISE_INFERENCE):
                return
            env = {p: self.fresh(p) for p in ps}
            inputs = tuple(env.values())
            given = tuple(sub(h, env) for h in hs)
            goals = tuple(sub(g, env) for g in gs)
        elif head(t) == Tag.neg:
            inputs, given, goals = (), (t[1],), (Tag.false,)
        elif head(t) == Tag.eq:
            f = self.fresh('[]')
            inputs, given, goals = (f,), ((f, t[1]),), ((f, t[2]),)
        elif head(t) in (Tag.either, Tag.bottom):
            f, u = self.fresh('[]'), self.fresh()
            inputs, goals = (f, u), ((f, u),)
            given = tuple(_imp(group[1:], goals) for group in t[1:])
        else:
            return
        local = dict(facts)
        local.update(dict.fromkeys(given))
        # The child may use new hypotheses even if its conclusion was sought outside.
        path = self.solve(local, goals, depth - 1, frozenset())
        if path is not None:
            return (_block(inputs + given, path, goals),)

    def equalities(self, facts, g):
        """Direct transport costs one application. In reverse, use an identity."""
        eqs = [e for e in facts if head(e) == Tag.eq and e[1] != e[2]]
        if not eqs:
            return
        hole = self.fresh()
        pool = [f for f in facts if head(f) == head(g)]
        if head(g) == Tag.eq:
            pool.extend([(Tag.eq, g[1], g[1]), (Tag.eq, g[2], g[2])])
        for reverse in (False, True):
            for eq in eqs:
                self.tick()
                a, b = eq[1:]
                if reverse:
                    a, b = b, a
                for f in pool:
                    ctx = _context(f, g, a, b, hole)
                    if ctx is None or ctx == hole:
                        continue
                    prefix = () if f in facts else self.introduce(facts, f, 1, ())
                    if prefix is None:
                        continue
                    if not reverse:
                        return prefix + (_abstract(eq, hole, ctx),)
                    ident = _block((g,), (), (g,))
                    return prefix + (ident, _abstract(eq, hole, _imp((ctx,), (g,))),
                                     _call(_imp((f,), (g,))))

    def cases(self, facts, g, depth, trail):
        """Prove a common target in independent branches, preserving case groups."""
        for disj in facts:
            if head(disj) != Tag.either or disj in trail or any(
                all(x in facts for x in group[1:]) for group in disj[1:]
            ):
                continue
            path = ()
            for group in disj[1:]:
                need = _imp(group[1:], (g,))
                if need in facts:
                    continue
                local = dict(facts)
                local.update(dict.fromkeys(group[1:]))
                body = self.prove(local, g, depth - 1, trail | {disj})
                if body is None:
                    break
                path += (_block(group[1:], body, (g,)),)
            else:
                return path + (self.target(disj, g),)

    def target(self, law, g):
        # A constant predicate can return a compound rule, too. The closed
        # witness expression fills the ignored nullary argument.
        if (isinstance(g, tuple) and len(g) == 2 and g[0] != Tag.neg
                and isinstance(g[1], str) and g[0].count('[]') == 1 and '[]' not in g[1]):
            return _call(law, g[0], g[1])
        return _abstract(law, self.fresh(), g, ':' + _seq((self.fresh(),)))

    def bindings(self, law, pattern, g, facts):
        """Join unresolved parameters against hypotheses, never guessed names."""
        params = frozenset(law[1])
        env = {}
        if not net._net_unify(pattern, g, params, env):
            return

        def bind(row):
            self.tick()
            missing = params - row.keys()
            if not missing:
                # Tag names cannot escape as higher-order inputs.
                if _valid_inputs(params, row):
                    yield row
                return
            for h in law[2]:
                if not missing.intersection(names(h)):
                    continue
                for f in facts:
                    if head(f) != head(h) and head(h) not in params:
                        continue
                    other = row.copy()
                    if net._net_unify(h, f, params, other) and len(other) > len(row):
                        yield from bind(other)
                # One join order suffices on this bounded pass.
                return
        yield from bind(env)

    def backward(self, facts, g, depth, trail):
        matches = []
        local = ((f, x) for f in facts if rule(f) and not f[3] for x in f[4])
        for candidates in (local, self.index.get(head(g), ())):
            for law, output in candidates:
                self.tick()
                for row in self.bindings(law, output, g, facts):
                    args = tuple(row[p] for p in law[1])
                    needs = tuple(v for v in (sub(h, row) for h in law[2]) if v not in facts)
                    if not needs:
                        return (_call(law, *args),)
                    if depth > 1 and all(h != g and h not in trail for h in needs):
                        matches.append((needs, law, args))
                    if len(matches) >= 32:
                        break
                if len(matches) >= 32:
                    break
        matches.sort(key=lambda x: (len(x[0]), sum(bool(rule(v)) for v in x[0])))
        for jobs, law, args in matches[:8]:
            path = self.solve(facts, jobs, depth - 1, trail | {g})
            if path is not None:
                return path + (_call(law, *args),)

    def prove(self, facts, g, depth, trail):
        self.tick()
        if g in facts:
            return ()
        if depth <= 0 or g in trail:
            return
        if Tag.false in facts:
            return (self.target(Tag.false, g),)
        if head(g) == Tag.eq and g[1] == g[2]:
            return self.introduce(facts, g, depth, trail)
        for f in facts:
            if head(f) == Tag.neg and f[1] in facts:
                path = (_call(f),)
                return path if g == Tag.false else path + (self.target(Tag.false, g),)
        path = self.equalities(facts, g)
        if path is not None:
            return path
        if rule(g) or head(g) in (Tag.neg, Tag.either):
            path = self.introduce(facts, g, depth, trail)
            if path is not None:
                return path
        # A ready implication or a case split needs no global rule retrieval.
        for law in facts:
            if rule(law) and not law[1] and not law[3] and g in law[4] and all(
                h in facts for h in law[2]
            ):
                return (_call(law),)
        path = self.cases(facts, g, depth, trail)
        if path is not None:
            return path
        path = self.backward(facts, g, depth, trail)
        if path is not None:
            return path
        # Work backwards through a succession of equalities. Only change
        # occurrences of the right-hand side that actually occur in the goal.
        if depth > 1:
            for eq in facts:
                if head(eq) != Tag.eq or eq[1] == eq[2]:
                    continue
                old = _replace(g, eq[2], eq[1])
                _measure(old)
                if old == g or old in trail:
                    continue
                v = self.fresh()
                tmpl = _context(old, g, eq[1], eq[2], v)
                if tmpl is None or tmpl == v:
                    continue
                path = self.prove(facts, old, depth - 1, trail | {g})
                if path is not None:
                    return path + (_abstract(eq, v, tmpl),)
        if head(g) == Tag.eq:
            return self.introduce(facts, g, depth, trail)

    def close(self, facts, goals):
        """Close a small frontier of fully matched laws, then extract used steps only.

        A compressed equation may identify an asserted atom with a whole
        inference. Obtain its directions by checked substitution, never by
        silently treating an equality as an equivalence.
        """
        paths = dict.fromkeys(facts, ())
        wanted = set(goals)
        for _ in range(4):
            prior = len(paths)
            available = {head(x) for x in paths}
            for law in self.forward:
                self.tick()
                ps, hs = law[1], law[2]
                if not hs or any(head(h) not in available for h in hs):
                    continue
                rows = [({}, ())]
                for h in hs:
                    joined = []
                    for row, path in rows:
                        for x, origin in paths.items():
                            if head(x) != head(h):
                                continue
                            self.tick()
                            env = row.copy()
                            if net._net_unify(h, x, ps, env):
                                joined.append((env, net._r_merge(path, origin)))
                        if len(joined) >= 12:
                            break
                    rows = joined[:12]
                    if not rows:
                        break
                for row, path in rows:
                    if not all(p in row for p in ps):
                        continue
                    out = tuple(sub(v, row) for v in law[4])
                    if all(x in paths for x in out):
                        continue
                    if len(paths) > 52:
                        break
                    step = _call(law, *(row[p] for p in ps))
                    for x in out:
                        paths.setdefault(x, path + (step,))
                        available.add(head(x))
                    if wanted <= paths.keys():
                        return net._r_merge(*(paths[x] for x in goals))
            if prior == len(paths):
                break
        for law, eq in self.index.get(Tag.eq, ()):
            if law[2] or len(law[4]) != 1 or head(eq[1]) is None:
                continue
            for x in (*goals, *facts):
                if head(eq[1]) != head(x):
                    continue
                self.tick()
                env = {}
                if not net._net_unify(eq[1], x, law[1], env) or not _valid_inputs(law[1], env):
                    continue
                body = sub(eq[2], env)
                pair = (Tag.eq, x, body)
                unpack = rule(body) and not any(body[1:4])
                parts = body[4] if unpack else (body,)
                v = self.fresh()
                steps = (_call(law, *(env[p] for p in law[1])),)
                if x in goals and all(y in paths for y in parts):
                    steps = net._r_merge(*(paths[y] for y in parts), steps)
                    if unpack:
                        intro = () if net._EMPTY_PREMISE_INFERENCE else (self.fresh(),)
                        steps += (_block(intro, (), parts),)
                    steps += (_block((x,), (), (x,)), _abstract(pair, v, _imp((v,), (x,))),
                              _call(_imp((body,), (x,))))
                    paths.setdefault(x, steps)
                elif x in facts and any(y in wanted for y in parts):
                    test = _imp((x,), (body,))
                    identity = _imp((body,), (body,))
                    steps += (_block((test,), (_call(test),), (body,)),
                              _abstract(pair, v, _imp((_imp((v,), (body,)),), (body,))),
                              _block((body,), (), (body,)), _call(_imp((identity,), (body,))))
                    if unpack:
                        steps += (_call(body),)
                    for y in parts:
                        paths.setdefault(y, steps)
                if wanted <= paths.keys():
                    return net._r_merge(*(paths[x] for x in goals))

    def solve(self, facts, goals, depth, trail):
        if self.seen and facts and depth >= 3 and any(g not in facts for g in goals):
            direct = self.close(facts, goals)
            if direct is not None:
                return direct
        known = dict(facts)
        steps = ()
        for g in goals:
            path = self.prove(known, g, depth, trail)
            if path is None:
                return
            steps = net._r_merge(steps, path)
            known[g] = None
        return steps


def _compact(trial, request, report, end, depth, attempts, record):
    """Look for a local proof first, then use visible rules in compressed form."""
    declarations = net._declaration_proof(trial, request, report, depth, attempts, end, record)
    if declarations:
        return declarations
    worker = _Planner(trial, request, end, attempts)
    for reuse in (False, True):
        if reuse:
            worker.load()
        path = worker.solve(worker.initial, worker.goals, min(depth, 6 if reuse else 5), frozenset())
        if path is None:
            continue
        plan = list(net._net_recipe(path + (('restate', str(request)),)))
        plan = net._checked_plan(trial, request, plan)
        if not plan or monotonic() >= end:
            continue
        label = 'Compressed logical expressions'
        trace = [{'strategy': label, 'children': []}]
        route = 'reuse' if reuse else 'direct'
        return net._record(report, None, None, others=[(route, label, plan)],
                           traces={id(plan): trace}, record_alternate=record)


@lru_cache(maxsize=8192)
def _features(statement):
    """Cache immutable syntax only. Visibility and pin ownership are query-specific."""
    return tuple((v, net._rule_tokens(v), len(ada._expressionStructure(v)), ada.isInf(v))
                 for v in ada.components(statement) if v and not net._bare_symbol(v))


def _shortlist(trial, request, until, preferred=()):
    """Project visible evidence by shared pins, without consulting source names.

    Construct a disposable subset before numbering thousands of local binders.
    No projected record is ever used as an editor proof. Its selected operations
    must replay against the full source scope.
    """
    pins = frozenset(net._scope_tokens(trial._fixed_tokens))
    target = pins.intersection(net._rule_tokens(request))
    candidates = []
    # Each outer scope has its own lexical cut-off. Never use later lines
    # or a whole previous search's collection of facts.
    contexts = [level.steps[:level.limit] for level in trial._context._levels()]
    for lines in (*contexts, trial._steps):
        for _, statement in lines:
            if monotonic() >= until:
                raise ada._SearchLimit
            for item, tokens, size, inference in _features(statement):
                visible = pins.intersection(tokens)
                overlap = len(visible & target)
                if not overlap and inference and item not in preferred:
                    continue
                score = (item not in preferred, len(visible) - overlap, -overlap, size)
                candidates.append((score, item))
    view = trial._branch()
    view._context = ada._ProofContext(None)
    view._definitions = ()
    # Keep the original evidence order for equally ranked rules.
    candidates.sort(key=lambda pair: pair[0])
    for _, item in candidates[:36]:
        view._steps.append(('assumption', ada._state(item)))
    return view


# The general rule planners share a five-field interface for inferences.
# Store the logical constructors themselves, never their defining rule trees.
# A planner that opens one as a rule can request a single field. In particular
# there is no table of previously solved goals, names, or tactic successes.
class _Logical(tuple):
    """Immutable compressed operands with a lazy view of each rule field.

    Native five-tuples can also occur as temporary patterns in the planners.
    The canonical rule hash preserves dictionary lookup against these patterns.
    """
    def __new__(cls, op, operands, rule_key, height):
        obj = tuple.__new__(cls, operands)
        object.__setattr__(obj, 'op', op)
        object.__setattr__(obj, 'logical_height', height)
        object.__setattr__(obj, 'key_hash', hash(rule_key))
        return obj

    def __setattr__(self, key, value=None):
        raise AttributeError("immutable syntax")

    __delattr__ = __setattr__

    def __hash__(self):
        return self.key_hash

    def __eq__(self, other):
        if self is other:
            return True
        if isinstance(other, _Logical):
            return self.op == other.op and tuple.__eq__(self, other)
        return isinstance(other, tuple) and len(other) == 5 and all(
            self[i] == other[i] for i in range(5))

    def __ne__(self, other):
        return not self == other

    def __len__(self):
        return 5

    def __iter__(self):
        return (self[i] for i in range(5))

    def __getitem__(self, i):
        if isinstance(i, slice):
            return tuple(self[j] for j in range(*i.indices(5)))
        if i < 0:
            i += 5
        if i == 0:
            return None
        if i == 3:
            return ()
        if i not in (1, 2, 4):
            raise IndexError(i)
        get = tuple.__getitem__
        op = self.op
        if op == Tag.neg:
            return () if i == 1 else ((get(self, 0),) if i == 2 else (_bottom(),))
        key = _binders(self.logical_height)
        if op == Tag.eq:
            return key[:1] if i == 1 else ((key[0], get(self, 0 if i == 2 else 1)),)
        if i == 1:
            return key
        if i == 4:
            return (key,)
        return tuple(_imp(group, (key,)) for group in tuple.__iter__(self))

    def logical_choices(self):
        if self.op == Tag.either:
            return tuple.__getitem__(self, slice(None))

    def logical_sides(self):
        if self.op == Tag.eq:
            return tuple.__getitem__(self, slice(None))

    def logical_names(self, syntax):
        visit = net._net_heads if syntax else names
        if self.op == Tag.either:
            return frozenset().union(*(visit(x) for group in tuple.__iter__(self) for x in group))
        return frozenset().union(*map(visit, tuple.__iter__(self)))

    def logical_unify(self, other, params, env):
        if self.op != other.op or tuple.__len__(self) != tuple.__len__(other):
            return False
        pairs = zip(tuple.__iter__(self), tuple.__iter__(other))
        if self.op == Tag.either:
            return all(len(a) == len(b) and all(net._net_unify(i, j, params, env)
                       for i, j in zip(a, b)) for a, b in pairs)
        return all(net._net_unify(a, b, params, env) for a, b in pairs)

    def logical_sub(self, env):
        if not env or names(self).isdisjoint(env):
            return self
        pairs = tuple.__iter__(self)
        if self.op == Tag.either:
            args = tuple(tuple(net._net_sub(x, env) for x in group) for group in pairs)
        else:
            args = tuple(net._net_sub(x, env) for x in pairs)
        return _logical(self.op, args)


@lru_cache(maxsize=128)
def _binders(level):
    prefix = 'b' + str(level) + 'v'
    return prefix + '0[]', prefix + '1'


@lru_cache(maxsize=32768)
def _logical(op, args):
    # Only the anonymous pattern keys require an ordinary tuple hash.
    # Discard the key immediately. The stored operands share the term DAG.
    if op == Tag.eq:
        level = 1 + max(map(net._net_height, args))
        symbol = _binders(level)[0]
        key = (None, (symbol,), ((symbol, args[0]),), (), ((symbol, args[1]),))
    elif op == Tag.neg:
        level = 1 + max(1, net._net_height(args[0]))
        key = _imp(args, (_bottom(),))
    else:
        height = max((net._net_height(v) for group in args for v in group), default=0)
        level = height + (2 if args else 1)
        output = _binders(level)
        key = (None, output, tuple(_imp(group, (output,)) for group in args), (), (output,))
    return _Logical(op, args, key, level)


def _bottom():
    return _logical(Tag.bottom, ())


@lru_cache(maxsize=65536)
def _intern(term):
    return term


@lru_cache(maxsize=32768)
def _dag_scope(ps, hs, ws, gs):
    node = net._canonical_scope(ps, hs, ws, gs)
    _, ps, hs, ws, gs = node
    if not ws and len(gs) == 1:
        out = gs[0]
        if not ps and len(hs) == 1 and out == _bottom():
            return _logical(Tag.neg, hs)
        if (len(ps) == len(hs) == 1 and ps[0].count('[]') == 1
                and isinstance(hs[0], tuple) and isinstance(out, tuple)
                and len(hs[0]) == len(out) == 2 and head(hs[0]) == head(out) == ps[0]):
            a, b = hs[0][1], out[1]
            if a and b and ps[0] not in names(a) and ps[0] not in names(b):
                return _logical(Tag.eq, (a, b))
        if len(ps) == 2 and ps[0].count('[]') == 1 and '[]' not in ps[1] and out == ps:
            if not hs:
                return _bottom()
            if len(hs) >= 2 and all(rule(x) and not x[1] and x[2] and not x[3]
                                    and x[4] == gs and all(names(h).isdisjoint(ps) for h in x[2])
                                    for x in hs):
                return _logical(Tag.either, tuple(x[2] for x in hs))
    return _intern(node)


@lru_cache(maxsize=65536)
def _dag_parse(x, pins):
    return _intern(net._parse_term(x, pins, _dag_parse))


@lru_cache(maxsize=32768)
def _dag_read(x, pins):
    value, local = net._branch_coordinates(x, pins, shared_only=True)
    return _dag_parse(value, pins | local if local else pins)


class _Arena:
    """A search-local gateway to immutable, anonymous, interned syntax."""
    scope = staticmethod(_dag_scope)
    parse = staticmethod(_dag_parse)

    def __init__(self):
        self.branch = _BranchArena()

    def read(self, text, pins):
        return _dag_read(text, pins)


class _BranchLogical(tuple):
    """A compact connective in the scoped-chaining planner.

    The planner can ask for a rule's declarations, premises or results.
    Supply these fields lazily. No continuations are stored in a choice.
    A negative premise shares its contradiction with other negatives.
    """
    __slots__ = ()

    def __len__(self):
        return 4

    def __iter__(self):
        for field in range(4):
            yield self[field]

    def __getitem__(self, field):
        if isinstance(field, slice):
            return tuple(self[k] for k in range(*field.indices(4)))
        if field < 0:
            field += 4
        if field == 0:
            return net._R_ALL
        if field == 1:
            return tuple.__getitem__(self, 1)
        if field not in (2, 3):
            raise IndexError(field)
        payload = tuple.__getitem__(self, 2)
        if tuple.__getitem__(self, 0) == '!':
            return (payload[field - 2],)
        result = (self[1],)
        if field == 3:
            return result
        return tuple((net._R_ALL, (), group, result) for group in payload)

    def __eq__(self, other):
        if isinstance(other, _BranchLogical):
            return tuple.__eq__(self, other)
        return tuple(self) == other

    def __ne__(self, other):
        return not self == other

    def __hash__(self):
        return tuple.__getitem__(self, 3)


def _branch_disjoint(x, params):
    if isinstance(x, tuple):
        return all(_branch_disjoint(y, params) for y in x)
    return x not in params


class _BranchArena:
    """Per-search hash-consing for the alternate scoped rule vocabulary.

    _R_EQ and _R_EXISTS are already compact. Recognise the precise binders
    of disjunction, negation and contradiction during parsing and substitution.
    No local assumption, judgment or successful proof enters this table.
    """
    def __init__(self):
        self.syntax = {}
        self.patterns = {}
        self.schemes = {}

    def specializations(self, planner, terms):
        """Bind a higher-order rule's rigid application on interned terms.

        Match schematic predicate heads and their arguments together. Only a
        token of the declared arity can fill a predicate slot. The source law
        and the printed inputs are used solely for the replay operation.
        """
        seen = set()
        for term in terms:
            for law, fixed, pattern, params in planner.templates.get(net._r_head(term), ()):
                planner.limited()
                key = pattern, fixed, params
                if key not in self.patterns:
                    anchored = net._branch_local_names(pattern, fixed.union(params))
                    self.patterns[key] = net._r_term(anchored)
                env = {}
                if (not net._r_unify(self.patterns[key], term, params, env)
                        or not all(p in env for p in params)):
                    continue
                if any(not isinstance(env[p], str) or env[p].count('[]') != p.count('[]')
                       or net._fixedSemanticToken(env[p]) for p in params if '[]' in p):
                    continue
                args = tuple(env[p] for p in params)
                if (law, args) in seen:
                    continue
                seen.add((law, args))
                if len(seen) > 32:
                    return
                key = law, fixed
                if key not in self.schemes:
                    value = net._branch_local_names(law, fixed)
                    self.schemes[key] = net._branch_standard(net._branch_read(value, fixed))
                rule = self.schemes[key]
                if net._r_head(rule) != net._R_ALL or len(rule[1]) != len(params):
                    continue
                given, result = net._r_sub(rule[2:], dict(zip(rule[1], args)))
                instance = self.node((net._R_ALL, (), given, result))
                yield ('apply', str(law), tuple(map(net._r_text, args)), ()), instance

    def node(self, x):
        old = self.syntax.get(x)
        if old is not None:
            return old
        if len(x) == 4 and x[0] == net._R_ALL:
            _, ps, hs, gs = x
            if (len(ps) == 2 and ps[0].count('[]') == 1 and '[]' not in ps[1]
                    and gs == (ps,) and (not hs or len(hs) >= 2)
                    and all(net._r_head(h) == net._R_ALL and not h[1]
                            and h[2] and h[3] == gs
                            and _branch_disjoint(h[2], ps)
                            for h in hs)):
                x = _BranchLogical(('|', ps, tuple(h[2] for h in hs), hash(x)))
            elif (not ps and len(hs) == len(gs) == 1
                  and isinstance(gs[0], _BranchLogical)
                  and tuple.__getitem__(gs[0], 0) == '|' and not gs[0][2]):
                x = _BranchLogical(('!', (), (hs[0], gs[0]), hash(x)))
        if len(self.syntax) < 32768:
            self.syntax[x] = x
        return x


def _neighbourhood(view, request, width, until):
    """Rank evidence by free symbols of the compressed terms, then close
    over the vocabulary of the closest rules. Preserve source order."""
    pins = frozenset(net._scope_tokens(view._fixed_tokens))
    target = set().union(*(names(net._net_read(x, pins & net._rule_tokens(x)))
                           for x in ada.components(request))) & pins
    local = set(target)
    # One layer only. Recursively expanding the definitions of newly
    # encountered symbols tends to pull the entire library into the index.
    for d in view._definitions:
        if d.token in target:
            local.update(pins.intersection(net._rule_tokens(d.body)))
    items, frequency = [], defaultdict(int)
    for x in view.statements:
        if monotonic() >= until:
            raise ada._SearchLimit
        if not x or net._bare_symbol(x):
            continue
        fixed = pins & net._rule_tokens(x)
        symbols = names(net._net_read(x, fixed)) & fixed
        items.append((x, symbols))
        for name in symbols:
            frequency[name] += 1
    def weight(i):
        used = items[i][1]
        return sum((4 if v in target else 1) / (4 + frequency[v])
                   for v in sorted(used & local)) / (1 + 2 * len(used - local))
    ranked = sorted((i for i, (_, syms) in enumerate(items) if syms & local),
                    key=weight, reverse=True)
    vocabulary = local.union(*(items[i][1] for i in ranked[:width]))
    selected = set(ranked[:width * 3])
    small = net._PlanningView(view)
    small.statements = tuple(x for i, (x, syms) in enumerate(items)
                             if i in selected or (syms and syms <= vocabulary))
    return small


def _agenda(scope, report, end, budget, attempts, advice, preferred):
    """Run rule tactics against the compact node pool under one deadline."""
    from ada_editor_engine import _reuse_proof
    trial, request = scope.trial, scope.request
    private = trial._branch()
    private._context = ada._ProofContext(None)
    private._definitions = ()
    view = net._PlanningView(trial)
    if preferred:
        first = scope.preferred(preferred)
        view.statements = tuple(dict.fromkeys(first + view.statements))
    local = net._PlanningView(private)
    inference = all(map(ada.isInf, ada.components(request)))
    methods, priority = net._structured_methods(view, request, True, inference, False)
    # These solvers use a different representation for matching.
    excluded = {net._joint_proposals, net._ground_proposals, net._congruence_proposals,
                net._equational_proposals,
                net._path_proposals, net._aligned_proposals, net._middle_proposals}
    fast = (net._branch_proposals, net._defined_outputs_proposals,
            net._nested_conversion_proposals, net._constructed_proposals,
            net._linked_proposals, net._bundle_proposals, net._scoped_proposals,
            net._scatter_proposals, net._sift_proposals,
            net._witness_decomposition_proposals, net._thin_proposals,
            net._premises_proposals, net._stream_witness_proposals,
            net._subterm_closure_proposals)
    # Complete evidence often matters for an intermediate guard or for an
    # instance that is invisible from the vocabulary of the final goal.
    closure = (net._scatter_proposals, net._stream_witness_proposals,
               net._constructed_proposals, net._continuation_proposals,
               net._scoped_subterms_proposals, net._subterm_closure_proposals,
               net._guard_construction_proposals, net._tracejoin_proposals,
               net._evidence_join_proposals, net._scoped_join_proposals,
               net._partner_terms_proposals, net._finite_responses_proposals,
               net._scoped_instances_proposals, net._openproducer_proposals)

    def passes():
        if inference:
            yield local, (net._packbranches_proposals, net._scoped_proposals,
                          net._bundle_proposals, net._branch_proposals), .12
        if len(view.statements) > 48:
            try:
                small = _neighbourhood(view, request, 14, min(end, monotonic() + budget * .12))
                yield small, fast, min(.6, budget * .04)
                # Expand the vocabulary for rules whose intermediate terms are
                # absent from the target. Reserve time for unrestricted search.
                if end - monotonic() > budget * .7:
                    wider = _neighbourhood(view, request, 24, min(end, monotonic() + budget * .06))
                    if wider.statements != small.statements:
                        yield wider, (net._constructed_proposals, net._stream_witness_proposals,
                                      net._scatter_proposals, net._subterm_closure_proposals), min(.9, budget * .04)
            except (ada._SearchLimit, ValueError, RecursionError):
                pass
        yield view, (net._branch_proposals,), min(3, budget * .10)
        yield view, tuple(dict.fromkeys(priority + closure + methods)), min(7, budget * .25)

    for context, tactics, slice_seconds in passes():
        if advice:
            tactics = net._prioritise(tactics, advice)
        for method in tactics:
            if method in excluded:
                continue
            now = monotonic()
            if now >= end or attempts <= 0:
                return
            attempts -= 1
            try:
                for label, plan in method(context, request, min(end, now + slice_seconds)):
                    if monotonic() >= end:
                        return
                    plan = net._checked_plan(trial, request, plan)
                    if not plan:
                        continue
                    try:
                        direct = _reuse_proof(private._branch(), request, plan)
                    except (ValueError, KeyError, RecursionError, ada._SearchLimit):
                        direct = False
                    label, tree = net._proposal_trace(
                        label, plan, trial._fixed_tokens,
                        expanded_terms=method is net._expanded_proposals)
                    route = 'direct' if direct else 'reuse'
                    return net._record(report, None, None, others=[(route, label, plan)],
                                       traces={id(plan): tree})
            except (ValueError, KeyError, ada._SearchLimit, RecursionError, TimeoutError):
                continue


def propose(trial, request, hints, row, budget, *, similar, pattern, max_depth,
            max_attempts, record_alternate=None, nearby=(), advice=None):
    end = monotonic() + budget
    if budget <= 0 or max_attempts < 1 or max_depth < 1:
        return None
    if not saturation.saturated(request, trial._fixed_tokens):
        return None
    with saturation.scope():
        # Explicit directions affect evidence ranking only. A previous
        # derivation cannot supply a step, even for a similarity request.
        preferred = dict.fromkeys(hints or nearby)
        if hints:
            row['hintMode'] = 'wider'
        if similar or pattern is not None:
            row['similarMode'] = 'wider'
            if pattern:
                old, begin, stop = pattern
                for i in range(begin, stop):
                    if monotonic() >= end:
                        return None
                    call, _ = old._display_notes.get(i, (None, None))
                    law = getattr(call, 'rule', None)
                    if law:
                        preferred[law] = None
        pool = _Arena()
        token = net._node_pool.set(pool)
        try:
            for quick in (True, False):
                if monotonic() >= end or max_attempts < 1:
                    break
                try:
                    report = {}
                    if quick:
                        cap = min(16000, max(1, max_attempts // 5))
                        max_attempts -= cap
                        until = min(end, monotonic() + min(.35, budget * .22))
                        source = _shortlist(trial, request, until, preferred)
                    else:
                        source = trial
                    scope = net._AnonymousScope(source, request)
                    ada._check_inferences(scope.request, scope.trial._fixed_tokens)
                    if quick:
                        result = _compact(scope.trial, scope.request, report, until,
                                          max_depth, cap, None)
                    else:
                        result = _agenda(scope, report, end, budget, max_attempts, advice, preferred)
                    if result:
                        plan = scope.translate(result)
                        if plan and monotonic() < end:
                            row['economy'] = dict(report['economy'], engineVersion=2,
                                                  representation='compressed')
                            if record_alternate:
                                record_alternate(plan)
                            return plan
                except (ValueError, KeyError, ada._SearchLimit, RecursionError, TimeoutError):
                    continue
        finally:
            net._node_pool.reset(token)
