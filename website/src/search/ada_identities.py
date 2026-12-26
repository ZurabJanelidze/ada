"""Propose small critical pairs of visible equations for independent proof search."""
from time import monotonic

from ada_search import _R_EQ, _atomic, _r_expand, _r_head, _r_leaves, _r_sub, _r_unify


def _unifier(left, right, variables):
    """First-order unification with an occurs check and idempotent substitution."""
    env, pending = {}, [(left, right)]
    while pending:
        a, b = (_r_sub(t, env) for t in pending.pop())
        if a == b:
            continue
        if b in variables:
            a, b = b, a
        if a in variables:
            if a in _r_leaves(b):
                return None
            env = {key: _r_sub(value, {a: b}) for key, value in env.items()}
            env[a] = b
        elif _r_head(a) is not None and _r_head(a) == _r_head(b) and len(a) == len(b):
            pending.extend(zip(a[1:], b[1:]))
        else:
            return None
    return env


def _overlaps(term, pattern, replacement, variables):
    # Only rewrite at a non-variable position, once per occurrence.
    if term in variables:
        return
    if _r_head(term) == _r_head(pattern):
        env = _unifier(term, pattern, variables)
        if env is not None:
            yield replacement, env
    if isinstance(term, tuple):
        for i, child in enumerate(term[1:], 1):
            for changed, env in _overlaps(child, pattern, replacement, variables):
                yield term[:i] + (changed,) + term[i + 1:], env


def _size(term):
    return sum(1 for _ in _r_expand(term))


def identities(rules, deadline):
    """Overlap two laws in disjoint scopes, retaining both sets of hypotheses."""
    laws, occupied = [], set()
    for raw, ps, hs, gs, witnesses in rules:
        if monotonic() >= deadline:
            return
        if witnesses or len(ps) > 4 or len(hs) > 4 or len(raw) > 360 or not all(map(_atomic, hs)):
            continue
        for eq in gs:
            if _r_head(eq) != _R_EQ or _size(eq) > 15:
                continue
            leaves = {x for t in (*hs, eq) for x in _r_leaves(t)}
            if any(not x or '[' in x or ':' in x for x in leaves):
                continue
            occupied.update(leaves)
            occupied.update(ps)
            _, x, y = eq
            for a, b in ((x, y), (y, x)):
                if a != b and a not in ps:
                    laws.append((ps, hs, a, b))
        if len(laws) >= 48:
            break

    seen = set()
    for ps, hs, start, end in laws:
        fresh = {}
        for p in ps:
            name = p + "'"
            while name in occupied or name in fresh.values():
                name += "'"
            fresh[p] = name
        guards, lhs, rhs = _r_sub((hs, start, end), fresh)
        for qs, needs, pattern, replacement in laws:
            if monotonic() >= deadline:
                return
            variables = (*fresh.values(), *qs)
            for changed, env in _overlaps(lhs, pattern, replacement, variables):
                if monotonic() >= deadline:
                    return
                left, right, conditions = _r_sub((rhs, changed, guards + needs), env)
                conditions = tuple(dict.fromkeys(conditions))
                if left == right or len(conditions) > 4 or _size(left) + _size(right) > 16:
                    continue
                # Try one further contraction at the root when its guards are
                # already present. This often eliminates a redundant operation.
                for vs, required, old, new in laws:
                    match = {}
                    if not _r_unify(old, right, vs, match) or not set(vs) <= match.keys():
                        continue
                    reduced = _r_sub(new, match)
                    if _size(reduced) < _size(right) and set(_r_sub(required, match)) <= set(conditions):
                        right = reduced
                        break
                key = frozenset((left, right)), frozenset(conditions)
                if left == right or key in seen:
                    continue
                seen.add(key)
                used = {v for t in (*conditions, left, right) for v in _r_leaves(t)}
                params = tuple(v for v in variables if v in used)
                if len(params) <= 4:
                    if _size(left) < _size(right):
                        left, right = right, left
                    yield params, conditions, (_R_EQ, left, right)
