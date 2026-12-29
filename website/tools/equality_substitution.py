# Inline in the editor's Python language worker. These are explicit, checked
# deductions. They never invoke proof search or introduce premises in the user's
# argument. In particular, a supplied equality is evidence, not a new assumption.
_EQUALITY_REASON = re.compile(
    r'\s+by\s+(reflexivity|substitution(?:\s+(?:with|of)\s+.+)?)\Z', re.I)


def _substitution_context(source, target, old, new, fixed):
    """Locate just the occurrences that changed, including proper subterms."""
    left = ada._expressionStructure(source)
    right = ada._expressionStructure(target)
    stack, spans = [(0, 0)], []
    while stack:
        i, j = stack.pop()
        a, b = left[i], right[j]
        if (a.end-a.start == len(old) and source[a.start:a.end] == old and
                b.end-b.start == len(new) and target[b.start:b.end] == new):
            spans.append((a.start, a.end))
            continue
        # The kernel rechecks both the input and result with their bindings.
        # Local names (e.g. the predicate bound by an equality) can differ.
        if len(a.children) != len(b.children) or (a.token != b.token and
                (a.token in fixed or b.token in fixed or not a.token or not b.token)):
            return ()
        stack.extend(zip(a.children, b.children))
    return spans  # right to left, so each replacement preserves earlier offsets


def _checked_equality(A, body, refs, row):
    fields = _word_sections(body[5:].strip(), ('from', 'by'))
    reason = fields['by'].lower()
    fixed = A._fixed_tokens
    token = _logical_token(refs, 'equality')
    plan = next((d for d in A._definitions if d.role == 'equality' and d.token == token), None)

    def assertion(text):
        value = (_word_citation(text, refs) if re.fullmatch(_REF, text) or _WORD_SELECTION.match(text)
                 else _statement(text, refs, cite=True))
        items = ada.components(value)
        if len(items) != 1 or not items[0] or ada.contextTokens(value):
            raise ValueError('Choose a single assertion for this equality step.')
        return items[0]

    def sides(expr):
        if plan and expr and expr.rootToken() == plan.token and not ada._isDeclarationToken(expr):
            return tuple(ada.components(expr))
        return ada._leibniz_sides(expr, fixed)

    def available(expr, proof):
        return not ada._missing_components((expr,), (), proof._fixed_tokens, known=proof._evidence())

    def wording(term):
        # A shadowed symbol can have a fresh name in the worker. Prefer the
        # author's token when it resolves back to that same expression.
        for name, bound in (getattr(refs, 'aliases', None) or {}).items():
            if bound == term and '[]' not in name:
                try:
                    if _statement(name, refs, cite=True) == ada._state(term):
                        return name
                except ValueError:
                    pass
        return _argument_words(term, refs)

    def raw_identity(proof, term):
        # A reverse substitution may need a reflexive equality as hidden
        # evidence. Prefer a visible instance or its universally quantified
        # rule, without relying on a particular title or spelling of names.
        for rule in reversed(proof._available()):
            if not ada.isInf(rule):
                continue
            if ada._leibniz_sides(rule, proof._fixed_tokens) == (term, term):
                return rule
            inputs, outputs = map(ada.components, ada._inference_parts(rule))
            if len(inputs) != 1 or len(outputs) != 1 or not ada._isDeclarationToken(inputs[0]):
                continue
            if ada._leibniz_sides(outputs[0], proof._fixed_tokens) != (inputs[0], inputs[0]):
                continue
            trial = proof._branch()
            try:
                actual, = ada.components(trial._apply(rule, term, full_only=True))
            except ValueError:
                continue
            if ada._leibniz_sides(actual, proof._fixed_tokens) == (term, term):
                proof._accept_branch(trial)
                return actual
        f, = ada._local_names(proof, 'F[]')
        test = ada._fill_slots(f, [term])
        return ada._finish_learned(proof, ada._learned_child(proof, f, test), test)

    def reflexive(proof, expr):
        pair = sides(expr)
        if not pair or pair[0] != pair[1]:
            raise ValueError('Reflexivity requires the same expression on both sides of the equality.')
        raw = raw_identity(proof, pair[0])
        if plan and expr.rootToken() == plan.token:
            raw = ada._fold_definition(proof, plan, pair)
        if ada._proof_signature(raw, fixed) != ada._proof_signature(expr, fixed):
            raise ValueError('The checked reflexive equality does not match the requested assertion.')
        return ada._state(raw)

    target = assertion(fields[''])
    base = A._branch()
    if reason == 'reflexivity':
        if 'from' in fields:
            raise ValueError('Reflexivity takes no other premises.')
        result = reflexive(base, target)
        if not base._steps:
            base.restate(result)
        A._accept_branch(base)
        row['reflexivity'] = True
        return result

    facts = A._available()
    if 'from' in fields:
        source = assertion(fields['from'])
    else:
        source = next((f for f in reversed(facts) if f and not ada._isDeclarationToken(f)), None)
        if not source:
            raise ValueError('Give the statement to substitute into after “from”.')
    added = not available(source, base)
    if added:
        pair = sides(source)
        if not pair or pair[0] != pair[1]:
            raise ValueError('First establish the statement after “from”, or cite an earlier proof line.')
        reflexive(base, source)

    detail = re.fullmatch(r'substitution(?:\s+(with|of)\s+(.+))?', fields['by'], re.I)
    option = (detail[1] or '').lower()
    replacement = None
    if option == 'with':
        equation = assertion(detail[2])
        if not sides(equation) or not available(equation, A):
            raise ValueError('Cite an equality already established in this argument.')
        facts = [equation]
    elif option == 'of':
        terms = ada.components(_statement(detail[2], refs, cite=True))
        if len(terms) != 1 or not terms[0]:
            raise ValueError('Give one replacement expression after “of”.')
        replacement = terms[0]

    for equation in reversed(facts):
        pair = sides(equation)
        if not pair or not all(pair) or pair[0] == pair[1]:
            continue
        for reverse in (False, True):
            old, new = pair[::-1] if reverse else pair
            if replacement is not None and new != replacement:
                continue
            if old not in source or new not in target:
                continue
            spans = _substitution_context(source, target, old, new, fixed)
            if not spans:
                continue
            stage = base._branch()
            try:
                raw = (ada._unfold_definition(stage, plan, pair)
                       if plan and equation.rootToken() == plan.token else equation)
                w, = ada._local_names(stage, 'w')
                context = source
                for start, end in spans:
                    context = context[:start] + w + context[end:]
                context = ada.exp(context)
                if reverse:
                    # Establish y=x independently: apply x=y to the predicate
                    # w=x, using a fresh proof of x=x. Only then rewrite R(y).
                    raw_identity(stage, new)
                    h, = ada._local_names(stage, 'H[]')
                    test = ada.exp(ada._state(h) + ada._implication(
                        ada._fill_slots(h, [w]), ada._fill_slots(h, [new])))
                    raw, = ada.components(stage._apply(raw, ada.abstract((w,), test), full_only=True))
                result = stage._apply(raw, ada.abstract((w,), context), full_only=True)
                if ada._proof_signature(result, fixed) != ada._proof_signature(ada._state(target), fixed):
                    continue
            except ValueError:
                continue
            shown = fields.get('from', '')
            if not shown or '@' in shown:
                shown = _result_words(ada._state(source), refs)
            row['substitution'] = {
                'source': shown, 'from': wording(old), 'to': wording(new),
                'equality': ' = '.join(wording(x) for x in pair),
                'reflexive': added, 'reverse': reverse, 'occurrences': len(spans)}
            base._accept_branch(stage)
            A._accept_branch(base)
            return result
    raise ValueError('No available equality changes the cited statement into this conclusion. '
                     'Check the source and which occurrences are being replaced.')
