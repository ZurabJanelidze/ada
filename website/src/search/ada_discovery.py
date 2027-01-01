"""Generate short conjectures from visible laws, then prove them on isolated branches."""
from collections import defaultdict
from time import monotonic

import ada
import ada_editor_engine as editor
import ada_search as search
from ada_identities import _unifier, identities
from ada_search import (_R_ALL, _R_EQ, _R_OTHER, _atomic, _ev_parse, _r_head, _r_leaves,
                        _r_list, _r_read, _r_sub, _r_unify, _rule_tokens)


def _pattern(term, params, fixed, closed):
    """Represent a nested implication by a template, without lifting bound names."""
    if _atomic(term):
        if all(x and ':' not in x and '[' not in x for x in _r_leaves(term)):
            return term
    elif _r_head(term) == _R_ALL and not term[1]:
        _, _, before, after = term
        parts = tuple(_pattern(t, params, fixed, closed) for t in before + after)
        if None not in parts:
            return ('[]'*len(before) + ':' + '[]'*len(after), *parts)
    elif _r_head(term) == _R_OTHER and not set(params).intersection(_rule_tokens(term[1])):
        # A closed subformula such as falsity can have many binder spellings.
        return closed.setdefault(ada._proof_signature(term[1], fixed), term[1])


def _laws(arg, deadline):
    """Expose composable fragments. The prover still sees the full theory."""
    fixed, closed = arg._fixed_tokens, {}
    for law in reversed(tuple(dict.fromkeys(arg._available()))):
        if monotonic() >= deadline:
            break
        if (not law or len(law) > 560 or ada._isDeclarationToken(law)
                or not search._eligible_goal(arg, law)):
            continue
        info = _ev_parse(law, frozenset(fixed & _rule_tokens(law)))
        if not info:
            goal = _r_read(law, fixed)
            if _atomic(goal) and _pattern(goal, (), fixed, closed):
                yield str(law), (), (), (goal,), ()
            continue
        raw, ps, hs, gs, outputs = info[1]
        if outputs or len(hs) > 4 or len(ps) > 6:
            continue
        guards = tuple(_pattern(h, ps, fixed, closed) for h in hs)
        if None in guards:
            continue
        for g in gs:
            goal = _pattern(g, ps, fixed, closed)
            if goal and _atomic(goal):
                yield raw, ps, guards, (goal,), ()
            # A specialised conclusion can be a second rule. Include its
            # premises when considering a chain through this inner rule.
            if _r_head(g) == _R_ALL and not g[1]:
                needs = guards + tuple(_pattern(h, ps, fixed, closed) for h in g[2])
                if None not in needs and len(needs) <= 4:
                    for out in g[3]:
                        target = _pattern(out, ps, fixed, closed)
                        if target and _atomic(target) and target not in needs:
                            yield raw, ps, needs, (target,), ()


def _immediate(index, hs, goal, facts=()):
    """Reject instances of old rules, even with permuted or additional premises."""
    def match(needs, env):
        if not needs:
            return True
        if _r_sub(needs[0], env) in facts and match(needs[1:], env):
            return True
        for fact in hs:
            trial = env.copy()
            if _r_unify(needs[0], fact, ps, trial) and match(needs[1:], trial):
                return True
        return False

    for ps, needs, out in index.get(_r_head(goal), ()):
        env = {}
        if _r_unify(out, goal, ps, env) and match(needs, env):
            return True
    return False


def _chains(rules, deadline):
    """Resolve a premise with a conclusion from another law, in disjoint scopes."""
    sources = defaultdict(list)
    frontier = []
    for raw, ps, hs, gs, _ in rules:
        for g in gs:
            if not _atomic(g) or g in hs or (_r_head(g) == _R_EQ and g[1] == g[2]):
                continue
            if len(sources[_r_head(g)]) < 48:
                sources[_r_head(g)].append((raw, ps, hs, g))
            if hs:
                frontier.append((ps, hs, g, (raw,)))
    # Bound the branching factor separately from the user's proof clock.
    for _ in range(3):
        following = []
        for ps, hs, g, path in frontier[:384]:
            if monotonic() >= deadline:
                return
            for i, premise in enumerate(hs):
                for raw, qs, needs, out in sources[_r_head(premise)]:
                    if monotonic() >= deadline:
                        return
                    # Local placeholders are integers below all structural tags.
                    fresh = {v: -j-1 for j, v in enumerate(qs)}
                    variables = (*ps, *fresh.values())
                    env = _unifier(premise, _r_sub(out, fresh), variables)
                    if env is None:
                        continue
                    guards = hs[:i] + _r_sub(needs, fresh) + hs[i+1:]
                    guards, goal = _r_sub((guards, g), env)
                    guards = tuple(dict.fromkeys(guards))
                    if len(guards) > 3 or goal in guards:
                        continue
                    used = {v for t in (*guards, goal) for v in _r_leaves(t)}
                    params = tuple(v for v in variables if v in used)
                    if len(params) > 4 or len(set(params)) != len(params):
                        continue
                    support = (*path, raw)
                    yield params, guards, goal, support
                    if guards and len(following) < 384 and raw not in path:
                        # Keep each subsequent renaming disjoint as well.
                        names = {v: -j-10 for j, v in enumerate(params)}
                        following.append((*_r_sub((params, guards, goal), names), support))
        frontier = following


def _redundant(hs, goal):
    """Avoid contradictory assumptions and implications with idle hypotheses."""
    for item in (*hs, goal):
        for t in search._r_expand(item):
            kind = search._head_key(_r_head(t))
            if kind == _R_EQ and t[1] == t[2]:
                return True
            if isinstance(kind, str) and ':' in kind:
                cut = kind.index(':') // 2 + 1
                before, after = t[1:cut], t[cut:]
                if len(set(before)) != len(before) or len(set(after)) != len(after):
                    return True
                if set(before).intersection(after):
                    return True
                if any(search._head_key(_r_head(part)) == '[]:[]' and part[1] in before for part in after):
                    return True
                if item == goal and t == goal and (set(hs).intersection(before) or set(hs).intersection(after)):
                    return True
    for h in hs:
        if search._head_key(_r_head(h)) == '[]:[]' and h[1] in hs:
            return True
    return False


def _candidates(arg, refs, deadline):
    start = monotonic()
    rules = list(_laws(arg, start + (deadline-start)*.4))
    index = defaultdict(list)
    for _, ps, hs, gs, _ in rules:
        for g in gs:
            index[_r_head(g)].append((ps, hs, g))
    # Use free letters only for the final printed theorem. Pins are never renamed.
    letters = [v for v in 'xyzuvwabcdefghijklmnopqrst'
               if v not in arg._fixed_tokens and v not in refs.names]
    if len(letters) < 4:
        letters.extend('x'+str(i) for i in range(1, 32) if 'x'+str(i) not in arg._fixed_tokens)
    choices = {}
    facts = {out for _, ps, hs, gs, _ in rules if not ps and not hs for out in gs}
    # Avoid suggesting mere changes of variable order, or the same equation
    # in reverse. Also keep the weaker hypothesis set for a given conclusion.
    by_goal = defaultdict(list)

    def consider(params, hs, goal, support=()):
        if len(params) > min(len(letters), 4) or len(hs) > 3:
            return
        params = tuple(dict.fromkeys(v for t in (goal, *hs) for v in _r_leaves(t) if v in params))
        rename = dict(zip(params, letters))
        ps, hs, goal = _r_sub((params, hs, goal), rename)
        hs = tuple(h for h in hs if h not in facts)
        if any(isinstance(h, str) and ada._proof_signature(h, arg._fixed_tokens) == editor._FALSUM for h in hs):
            return
        if goal in hs or _redundant(hs, goal):
            return
        if _r_head(goal) == _R_EQ:
            reverse = (_R_EQ, goal[2], goal[1])
            if reverse in hs or _immediate(index, hs, reverse, facts):
                return
            if all(_r_head(t) == _R_EQ and t[1] in ps and t[2] in ps for t in (*hs, goal)):
                return
        if any(p not in set(_r_leaves(goal)) and
               sum(p in set(_r_leaves(h)) for h in hs) < 2 for p in ps):
            return
        if _immediate(index, hs, goal, facts) or any(
                _immediate(index, hs[:i]+hs[i+1:], h, facts) for i, h in enumerate(hs)):
            return
        raw = _r_list(((_R_ALL, ps, hs, (goal,)),)) if ps or hs else _r_list((goal,))
        if len(raw) > 240:
            return
        key = frozenset(goal[1:]) if _r_head(goal) == _R_EQ else goal
        guard_set = frozenset(hs)
        for known, other in by_goal[key]:
            if known <= guard_set and raw != other:
                return
            if guard_set < known:
                choices.pop(other, None)
        if raw not in choices:
            by_goal[key].append((guard_set, raw))
        # Prefer connecting distinct laws, short hypotheses and general statements.
        span = len(set(support)) if support else 2
        rank = 10 * min(span, 4) + 28 * bool(ps) - 3 * len(hs) - len(raw) / 4
        if not support:
            rank += 12
        if search._head_key(_r_head(goal)) == '[]:[]' and isinstance(goal[2], str):
            rank += 9
        if isinstance(_r_head(goal), str) and ':' not in _r_head(goal) and len(goal) > 2 and goal[1] == goal[2]:
            rank -= 22
        if any(_r_head(h) == _R_EQ for h in hs):
            rank -= 7
        if len(support) != len(set(support)):
            rank -= 6
        if raw not in choices or rank > choices[raw][0]:
            choices[raw] = rank, support

    for item in identities(rules, start + (deadline-start)*.6):
        consider(*item)
    for item in _chains(rules, deadline):
        consider(*item)
    # Alternate the leading suggestions from independent sets of laws.
    groups = defaultdict(list)
    for raw in sorted(choices, key=lambda key: -choices[key][0]):
        support = choices[raw][1]
        groups[support[:1]].append(raw)
    for i in range(max(map(len, groups.values()), default=0)):
        for group in groups.values():
            if i < len(group):
                raw = group[i]
                yield ada.exp(raw), choices[raw][1]


def repeated_later(cache, claim, later):
    """Compare actual statements including assertions that remain unproved."""
    run = cache.run
    row = run.rows[claim]
    fixed = run.scopes.table[row['scope']]
    goal = row.get('value')
    if not goal:
        return False
    key = ada._proof_signature(goal, fixed)
    for i in later:
        other = run.rows[i]
        value = other.get('targetValue') or other.get('value')
        if value and (goal == value or key == ada._proof_signature(value, run.scopes.table[other['scope']])):
            return True
    return False


def discover(cache, seconds, *, exclude=(), report=None):
    """Use only visible laws to suggest goals. Never commit a trial to the document."""
    run = cache.run
    frame = run and run.frame
    if seconds <= 0 or not frame or not frame.theory or frame.parent or run.closed:
        return []
    arg = frame.arg
    refs = editor._LineRefs(frame.refs)
    refs.bind(run.scopes.table[run.scopes.current])
    refs.logical = editor._logical_roles(arg)
    engine = getattr(cache, 'search_engine', 'leo')
    if engine == 'tess':
        if getattr(ada, '__version__', None) not in ('60', '61', '62', '63', '64', '65'):
            return []
        from ada_tess import propose
    elif engine == 'iris':
        from ada_iris import propose
    elif engine == 'jake':
        from ada_jake import propose
    elif engine == 'lisa':
        from ada_lisa import propose
    elif engine == 'cole':
        from ada_cole import propose
    elif engine == 'anna':
        from ada_anna import propose
    else:
        from ada_search import propose
    results = []
    seen = {ada._proof_signature(part, arg._fixed_tokens)
            for fact in refs.values() if isinstance(fact, editor._Note)
            for part in ada.components(fact.statement)}
    evidence = arg._evidence()
    sample = getattr(cache, 'search_sample', None)
    if sample:
        search.set_search_observer(sample)
    try:
        with editor._proposal_scope(editor._search_policy(cache)), \
                editor._search_clock(seconds, cache.rows_key[-1][0], report):
            start = monotonic()
            end = start + seconds * .95
            attempts = 0
            for candidate, support in _candidates(arg, refs, start + min(1.4, seconds * .23)):
                if monotonic() >= end or attempts >= 16 or len(results) >= 5:
                    break
                try:
                    key = ada._proof_signature(ada.components(candidate)[0], arg._fixed_tokens)
                    if key in evidence or key in seen:
                        continue
                    seen.add(key)
                    words = editor._result_words(candidate, refs)
                    if not words or words in exclude or len(words) > 112 or '\n' in words:
                        continue
                    goal = editor._statement(words, refs, cite=True)
                    if (ada.contextTokens(goal) or not search._eligible_goal(arg, goal) or
                            ada._proof_signature(ada.components(goal)[0], arg._fixed_tokens) != key):
                        continue
                    budget = min(2.5, seconds / 5, end - monotonic())
                    if budget <= 0:
                        break
                    attempts += 1
                    row = {}
                    # Each suggestion is a separate search, even when several
                    # come from the same Create a theorem request.
                    search_started = monotonic()
                    suggestions = []
                    advice = None
                    if engine != 'tess' and getattr(cache, 'milo_advice', None):
                        from ada_milo import advice_for
                        advice = advice_for(cache, cache.rows_key[-1][0], row, statement=words, suggestions=suggestions)
                    recipe = propose(arg._branch(), goal, (), row, budget, similar=False, pattern=None,
                                     **({'advice': advice} if advice else {}),
                                     nearby=tuple(map(ada.exp, dict.fromkeys(support))),
                                     max_depth=32, max_attempts=max(4096, int(budget * 1000000)))
                    search_millis = round((monotonic() - search_started) * 1000, 3)
                    if not recipe or search.cost(recipe)[0] < 2:
                        continue
                    branch = arg._branch()
                    if not editor._reuse_proof(branch, goal, recipe):
                        continue
                    recipe = search._simplify(arg, goal, recipe, branch, min(end, monotonic()+.08))
                    count, depth = search.cost(recipe)
                    if count < 2 or not editor._reuse_proof(arg._branch(), goal, recipe):
                        continue
                    # A logical consequence suggested by several established
                    # laws may have a shorter proof directly in ADA. Require
                    # more work in that case, and report the shorter proof.
                    private = arg._branch()
                    private._context = ada._ProofContext(None)
                    private._definitions = ()
                    try:
                        if editor._reuse_proof(private, goal, recipe) and (count < 3 or len(set(support)) < 2):
                            continue
                    except (ValueError, ada._SearchLimit):
                        pass
                    economy = dict(row.get('economy', {}), engine=engine,
                                   selected_count=count, selected_depth=depth, searchMillis=search_millis)
                    if suggestions:
                        economy['milo'] = suggestions
                    results.append(dict(words=words, recipe=recipe, count=count, depth=depth,
                                        economy=economy, value=str(goal)))
                except (ValueError, KeyError, IndexError, RecursionError, ada._SearchLimit, TimeoutError):
                    continue
    finally:
        if sample:
            search.set_search_observer(None)

    def score(item):
        return 22 * min(item['count'], 10) + min(item['depth'], 20) - len(item['words'])

    return sorted(results, key=score, reverse=True)
