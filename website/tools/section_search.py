"""Shared search for section results which are themselves inferences."""


def _section_applications(A, request, rule, depth, deadline):
    # Match the final goal and the hypotheses across all the binders at
    # once. In particular a section parameter may first appear in the goal.
    # The combined patterns are never added to the available evidence.
    fixed = ada._ScopedNames(A._fixed_tokens)
    params, groups, conditions = [], [], []
    current = rule
    for layer in range(depth + 1):
        inputs = ada._inference_parameters(current, fixed)
        groups.append(inputs)
        params.extend(inputs)
        fixed.update(inputs)
        left, right = ada._inference_parts(current)
        conditions.extend(c for c in ada.components(left) if c not in inputs)
        results = ada.components(right)
        if layer == depth:
            break
        if len(results) != 1 or not ada.isInf(results[0]):
            return
        current = results[0]

    matcher = ada._ProofSearch(512)
    for assigned in _candidate_inputs(matcher, params, {}, results, ada.components(request),
                                      conditions, A._evidence(), None, A._fixed_tokens):
        if monotonic() >= deadline:
            return
        trial = A._branch()
        current = rule
        try:
            # Re-read the actual conclusion after every step. The kernel
            # checks every specialization and every premise in this branch.
            for index, inputs in enumerate(groups):
                values = [assigned.get(p, ada.N) for p in inputs]
                result = trial._apply(current, *values, full_only=True)
                if index < depth:
                    parts = ada.components(result)
                    if len(parts) != 1 or not ada.isInf(parts[0]):
                        raise ValueError('Expected an extracted inference.')
                    current = parts[0]
            if result != request:
                trial.restate(request)
            plan = _proof_recipe(trial, 0)
            if _reuse_proof(A._branch(), request, plan):
                return plan
        except ValueError:
            continue


def _section_search(A, request, refs, engine, deadline):
    def match():
        for key, depth in reversed(refs.extracted.items()):
            if monotonic() >= deadline:
                break
            value = refs.get(key)
            if not isinstance(value, str) or value.count(':') < 2:
                continue
            rules = ada.components(value)
            if len(rules) != 1 or not ada.isInf(rules[0]):
                continue
            try:
                # An imported result may itself have crossed a section
                # boundary. Its last layer can be either a fact or a rule.
                for inner in range(1, depth + 1):
                    if monotonic() >= deadline:
                        return
                    plan = _section_applications(A, request, rules[0], inner, deadline)
                    if plan:
                        return plan
            except (ValueError, TypeError, IndexError, KeyError, RecursionError, ada._SearchLimit):
                continue

    if engine in ('jake', 'iris'):
        import ada_saturation as saturation
        if saturation.saturated(request, A._fixed_tokens):
            with saturation.scope():
                return match()
        return
    return match()
