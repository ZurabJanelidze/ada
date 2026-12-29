"""Checked uses of a formulator introduced in the current proof."""


RUNTIME = r'''
_LOCAL_DEFINITION_USE = re.compile(r'that\s+(.+?)\s+by\s+definition\Z', re.I)


def _leo_has_local_definition(frame):
    scope = frame
    while scope.parent is not None and not scope.parent.theory:
        scope = scope.parent
    outer = scope.arg._parent
    return outer is not None and len(frame.arg._definitions) > len(outer._definitions)


def _leo_local_definition(frame, request, refs, row, *, given=None, branch=None):
    """Return a checked statement or leave the argument unchanged."""
    A = branch if branch is not None else frame.arg
    fixed = A._fixed_tokens
    items = ada.components(request)
    if frame.theory or not items or not all(items) or ada.contextTokens(request):
        return None
    if given is None and not ada._missing_components(items, (), fixed, known=A._evidence()):
        value = A.restate(request)
        words = _result_words(value, refs) or str(value)
        row['definitionUse'] = dict(direction='restate', formulator='', source=words, result=words)
        return value
    if len(items) != 1:
        return None

    # Include enclosing subproofs, stopping at the theory boundary. A
    # global definition or an ordinary assumption must not become a local
    # abbreviation just because it has the same spelling.
    scope = frame
    while scope.parent is not None and not scope.parent.theory:
        scope = scope.parent
    outer = scope.arg._parent
    plans = {d.token: d for d in A._definitions if d.origin == 'theorem' and d.law
             and (outer is None or d.token not in outer._fixed_tokens)}
    if not plans:
        return None

    wanted = ada._proof_signature(request, fixed)
    expected = ada._proof_signature(given, fixed) if given is not None else None

    def apply(term, direction):
        plan = plans.get(term.rootToken())
        if not plan or ada._isDeclarationToken(term):
            return None
        args = tuple(ada.components(term))
        if len(args) != len(plan.parameters) or not all(args):
            return None
        try:
            # Check that the exact source was already available before
            # recording any steps of the conversion. Matching the instance
            # on a temporary branch also handles local binder renaming.
            _, head, body = ada._definition_instance(A._branch(), plan, args)
            fold = direction == 'fold'
            source, target = (body, head) if fold else (head, body)
            if (ada._proof_signature(ada._state(target), fixed) != wanted or
                    (expected is not None and ada._proof_signature(ada._state(source), fixed) != expected) or
                    ada._missing_components((source,), (), fixed, known=A._evidence())):
                return None
            trial = A._branch()
            operation = ada._fold_definition if fold else ada._unfold_definition
            result = ada._state(operation(trial, plan, args))
            if ada._proof_signature(result, fixed) != wanted:
                return None
        except ValueError:
            return None
        A._accept_branch(trial)
        premise = ada._state(source)
        row['definitionUse'] = dict(direction=direction, formulator=_source_expression(plan.token),
                                    source=_result_words(premise, refs) or str(premise),
                                    result=_result_words(result, refs) or str(result))
        return result

    value = apply(items[0], 'fold')
    if value:
        return value
    if given is not None:
        citations = ada.components(given)
        return apply(citations[0], 'unfold') if len(citations) == 1 and citations[0] else None
    # The name was fresh in this proof. No fact in a preceding theorem
    # can be an application of it, so do not scan the whole manuscript.
    current = frame
    while current and not current.theory:
        for _, statement in reversed(current.arg._steps):
            for fact in reversed(ada.components(statement)):
                if fact and (value := apply(fact, 'unfold')):
                    return value
        current = current.parent
    return None
'''


def install(code, once):
    marker = 'def _word_conclude('
    code = once(code, marker, RUNTIME + '\n\n' + marker)
    marker = "                        if (kind == 'conclude' and not deduce and body[:5].lower() in ('that ', 'from ')"
    code = once(code, marker, """                        if (kind == 'conclude' and not deduce
                                and (use := _LOCAL_DEFINITION_USE.fullmatch(body))):
                            stated = _word_sections(use[1], ('from',))
                            request = _statement(stated[''], refs, cite=True)
                            given = _statement(stated['from'], refs, cite=True) if 'from' in stated else None
                            value = _leo_local_definition(frame, request, refs, row, given=given)
                            if not value:
                                raise ValueError('First establish the matching statement for this local definition.')
""" + marker.replace('if (kind', 'elif (kind'))
    if 'def _language_rows(' in code:
        marker = "'message', 'ignoredProse', 'substitution', 'reflexivity', 'implicitConclusion')"
        code = once(code, marker, marker[:-1] + ", 'definitionUse')")
    return code
