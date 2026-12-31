"""Checked inference of omitted inputs, with optional editor suggestions."""
from pathlib import Path

# The editor, publication verification and exported Python use the same
# matcher and ordinary checked application. Only the editor asks for wording.
INFERENCE = r'''
def _constant_target(rule, params):
    """Recognise a common target R(u) whose argument can be discarded."""
    if len(params) != 2 or ada.order(params[0]) != 1 or not ada.isVar(params[1]):
        return False
    head, arg = params
    _, result = ada._inference_parts(rule)
    if result != ada._state(ada._fill_slots(head, (arg,))):
        return False
    # A separate condition such as P(u) makes u a genuine input. Never
    # hide it or guess its value. Check the actual pins, not printed names.
    nodes, pins = ada._expressionStructure(rule), ada._pinBindings(rule)
    for node, pin in zip(nodes, pins):
        if pin == 0 and node.token == arg and node.parent != 0:
            if nodes[node.parent].token != head or pins[node.parent] != 0:
                return False
    return True


def _contradiction_input(text, rule, fixed, refs):
    if _CONSTANTS.get((text or '').strip().lower()) != 'false':
        return ()
    if not _constant_target(rule, ada._inference_parameters(rule, fixed)):
        return ()
    bottom = _constant('false', refs)
    formal = _available_spelling('t', set(ada.reservedTokens(bottom)))
    # Replacing R removes every use of u. The kernel already handles an
    # unused trailing parameter, even when no individual is in scope.
    return (ada.abstract((formal,), bottom),)


def _call_inputs(text, rule, fixed, refs):
    """Read the same shorthand when replaying generated @n(...) calls."""
    return _contradiction_input(text, rule, fixed, refs) or _application_inputs(text, refs)


def _call_words(call, names, scope):
    """Shorten generated prose only when the omitted argument is immaterial."""
    values = [_display_form(v, names) for v in call.values]
    if values and isinstance(values[0], ada.Abstraction):
        first = values[0]
        if (len(first.parameters) == 1 and first.parameters[0] not in ada.reservedTokens(first.body)
                and _constant_target(call.rule, ada._inference_parameters(call.rule, call.fixed))
                and ada.semanticEquivalence(first.body, _constant('false', scope), scope.names)):
            return 'contradiction'
    return ', '.join(_argument_words(v, scope) for v in values)


def _matching_specialisation(rule, params, stated, fixed):
    """When the author keeps the premises, match the whole conditional."""
    left, right = ada._inference_parts(rule)
    names = set(params)
    premises = [p for p in ada.components(left) if p not in names]
    pattern = ada._state(premises) + ':' + right if premises else right
    target = stated
    if premises:
        target, = ada.components(stated)
        if not ada.isInf(target):
            return ()
    matcher = ada._ProofSearch(4096)
    answer = ()
    for result in matcher._match(pattern, target, names, fixed, {}):
        matcher._try()
        if names.issubset(result):
            values = tuple(result[p] for p in params)
            if answer and answer != values:
                return ()
            answer = values
    return answer


def _nested_input(rule, params, stated, fixed):
    """Invert F(y) when the whole result is a rule containing y once.

    A blank slot inside a bound rule is not a legal ordinary template.
    For example y = x needs the map sending z to z = x. Use a fresh formal
    and replace only an entire free occurrence, never a substring of a name.
    """
    if len(params) != 1 or ada.order(params[0]) != 1:
        return ()
    conclusions = ada.components(ada._inference_parts(rule)[1])
    goals = ada.components(stated)
    if (len(conclusions) != 1 or conclusions[0].rootToken() != params[0] or
            len(goals) != 1 or not ada.isInf(goals[0])):
        return ()
    arg, = ada.components(conclusions[0])
    if arg not in fixed:
        return ()
    body = goals[0]
    nodes = ada._expressionStructure(body)
    # An ambient fixed name takes precedence over a local structural pin.
    matches = [n for n in nodes if n.bare and n.token == arg]
    if len(matches) != 1:
        return ()
    occupied = {t.replace('[]','') for t in ada.reservedTokens(body)}
    z = _available_spelling('z', occupied)
    node = matches[0]
    return (ada.abstract((z,), body[:node.start] + z + body[node.end:]),)


def _with_inputs(body, words):
    # The reference is already an internal address. Insert inputs before
    # any witness names or cited facts.
    tail = re.search(r',?\s+(?:calling|from)\s+', body, re.I)
    pos = tail.start() if tail else len(body)
    return body[:pos] + ' with ' + words + body[pos:]


def _propose_inputs(A, body, refs, B, named, annotation):
    """Parse once in the author's scope, then replay the actual proposed wording."""
    if not re.match(r'by\s+', body, re.I):
        return
    local = _LineRefs(refs)
    local.bind(refs._bound_names or refs.names)
    def match(rule, params, clauses, specialise, evidence, outputs):
        if not params or 'with' in clauses:
            return
        # On a bare colon the author may be about to type a result. Do not
        # prefill the unspecialised conditional or a guessed instance.
        if annotation is None:
            return True
        if not specialise and _contradiction_input(annotation, rule, A._fixed_tokens, local):
            words = 'contradiction'
            _explicit_conclusion(A._branch(), _with_inputs(body, words), local, B, named, annotation)
            return words
        scope = _wording_scope(local)
        scope.bind([*(local._bound_names or local.names), *outputs])
        stated = _statement(annotation, scope, cite=True)
        if specialise:
            values = _matching_specialisation(rule, params, stated, A._fixed_tokens)
        else:
            provided = _nested_input(rule, params, stated, A._fixed_tokens)
            values = _word_match(A, rule, provided, stated, evidence, outputs)
        if not values or len(values) != len(params):
            return
        names = _scope_names(local)
        printed = _printed_scope(names, _logical_roles(A))
        words = ', '.join(_argument_words(_display_form(v,names),printed) for v in values)
        # _word_match permits a subset of the outputs. A colon requires
        # every output, and the printed inputs must parse and work on their own.
        _explicit_conclusion(A._branch(), _with_inputs(body, words), local, B, named, annotation)
        return words
    try:
        return _word_conclude(A._branch(), body, local, B, named, suggest=match)
    except (ValueError, TypeError, KeyError, IndexError, RecursionError, ada._SearchLimit):
        return


def _checked_conclusion(A, body, refs, B, named, annotation, *, report=None):
    """Resolve a labelled result, then try the stated operation and omitted inputs."""
    # A previously applied inference may return another inference or
    # simply a fact. Its label alone doesn't tell the reader which.
    # A bare local citation can repeat precisely that checked value,
    # including a completed argument with a single-part heading address.
    if annotation and getattr(refs, 'argument_input', False):
        local = re.fullmatch(r'by\s+(@\d+(?:\.\d+)*)', body, re.I)
        if local:
            try:
                return _explicit_conclusion(A, 'as in ' + local[1], refs, B, named, annotation)
            except ValueError:
                pass  # only an application of that same label remains

    try:
        return _explicit_conclusion(A, body, refs, B, named, annotation)
    except ValueError:
        if (not annotation or not re.match(r'by\s+', body, re.I)
                or re.search(r'\swith(?:\s|$)', body, re.I)):
            raise
        words = _propose_inputs(A, body, refs, B, named, annotation)
        if not words:
            raise
    # Replay the full application against the original evidence. The
    # annotation is checked independently and never becomes a premise.
    value = _explicit_conclusion(A, _with_inputs(body, words), refs, B, named, annotation)
    if report is not None:
        report.input_proposal = words
    return value


'''


# Editors and publication workers from v57 share this reader. Keep the older
# verification bundles byte-for-byte stable for existing certificates.
FIRST_MATCH = r'''
_FIRST_VALID = getattr(ada, '__version__', None) == '57'


def _input_words(params, values, scope):
    # Preserve positional spelling for a prefix. With a gap, name the
    # actual substitutions so no later value slides into an earlier pin.
    if ada.N in values:
        def spelling(v):
            if (not isinstance(v, ada.Abstraction) and ada.isInf(v)
                    and ada.semanticEquivalence(v, _constant('false', scope), scope.names)):
                return 'false'
            return _argument_words(v, scope)
        return ', '.join(spelling(v) + ' for ' + _source_expression(p)
                         for p, v in zip(params, values) if v != ada.N)
    return ', '.join(_argument_words(v, scope) for v in values)


def _candidate_inputs(matcher, params, supplied, results, goals, conditions,
                      evidence, cited, fixed):
    """Depth-first matching in written order, stopping on the caller's first success."""
    # Named inputs may already erase all other parameters. Validate
    # that possibility before matching any unused argument to a fact.
    try_supplied = len(supplied) < len(params) and any(
        ada.order(p) > len(ada._free_slot_indices(ada._input_body(v), fixed))
        for p, v in supplied.items() if not isinstance(v, ada.Abstraction))
    if try_supplied:
        yield supplied
    names = set(params)
    stages = [(results, goal) for goal in goals] + [([p], None) for p in conditions]
    seen = [set() for _ in stages]

    def extend(index, assigned):
        patterns, goal = stages[index]
        if not any(t in names and t not in assigned
                   for p in patterns for t in ada.reservedTokens(p)):
            yield assigned
            return
        for pattern in patterns:
            facts = (goal,) if goal is not None else (
                cited if cited is not None else evidence.facts())
            for fact in facts:
                if goal is None and (not fact or ada._isDeclarationToken(fact)):
                    continue
                matcher._try()
                for found in matcher._match(pattern, fact, names, fixed, assigned):
                    matcher._try()
                    key = tuple(found.get(p) for p in params)
                    if key not in seen[index]:
                        seen[index].add(key)
                        yield found

    # A complete assignment goes straight to the kernel. It checks all
    # hypotheses at once, including those not needed for inferring inputs.
    stack = [iter((supplied,))]
    while stack:
        assigned = next(stack[-1], None)
        if assigned is None:
            stack.pop()
            continue
        index = len(stack) - 1
        if index == len(stages) or len(assigned) == len(params):
            if not try_supplied or len(assigned) > len(supplied):
                yield assigned
        else:
            stack.append(extend(index, assigned))


'''


def first_match(code, once, *, kernel):
    """Use the first valid application from v57 onward, including for input suggestions."""
    from textwrap import indent
    from check_editions import kernel_guard
    signature = 'def _word_match(A, rule, provided, target=None, premises=None, outputs=()):'
    first = once(FIRST_MATCH, "== '57'", kernel_guard('57', kernel))
    code = once(code, signature, first + signature.replace('outputs=()', 'outputs=(), *, accept=None'))
    start = code.index('        for goal in goals:\n            options = constrain(')
    end = code.index('        for assigned in options:', start)
    code = code[:start] + '''        if _FIRST_VALID:
            options = _candidate_inputs(matcher, params, supplied, results, goals,
                                        conditions, evidence, cited, fixed)
        else:
''' + indent(code[start:end], '    ') + code[end:]
    # Let the kernel decide which declarations survive all substitutions.
    marker = """            # ADA can omit unused trailing parameters, but positional
            # arguments cannot skip an interior declaration.
            while values and values[-1] is None:
                values = values[:-1]
            if None in values:"""
    code = once(code, marker, """            while values and values[-1] is None:
                values = values[:-1]
            if _FIRST_VALID and None in values:
                values = tuple(ada.N if v is None else v for v in values)
            elif None in values:""")
    marker = '    return _contradiction_input(text, rule, fixed, refs) or _application_inputs(text, refs)'
    code = once(code, marker, """    if _FIRST_VALID and any('for' in _word_sections(part, ('for',))
                            for part in _parts(text)):
        values = _word_inputs(text, ada._inference_parameters(rule, fixed), refs)
        return tuple(ada.N if v is None else v for v in values)
""" + marker)
    marker = '    values = [_display_form(v, names) for v in call.values]'
    code = once(code, marker, marker + """
    if _FIRST_VALID and ada.N in values:
        return _input_words(ada._inference_parameters(call.rule, call.fixed), values, scope)""")
    marker = '    def literal(x):'
    code = once(code, marker, marker + """
        if _FIRST_VALID and x == ada.N:
            return 'ada.N'""")
    marker = '            if answer is not None and values != answer:'
    code = once(code, marker, '''            if _FIRST_VALID:
                if accept is None or accept(values):
                    return values
                continue
''' + marker)
    marker = 'def _matching_specialisation(rule, params, stated, fixed):'
    code = once(code, marker, marker.replace('fixed):', 'fixed, accept=None):'))
    marker = '        if names.issubset(result):\n            values = tuple(result[p] for p in params)'
    code = once(code, marker, '''        if _FIRST_VALID:
            values = tuple(result.get(p) for p in params)
            while values and values[-1] is None:
                values = values[:-1]
            if values and None not in values and (accept is None or accept(values)):
                return values
            continue
''' + marker)
    # A partial explicit list still constrains the match. Never replace it
    # with an inferred list when the first compatible premise gives a
    # different result. Witness names are resolved by the application.
    marker = 'def _word_conclude(A, body, refs, B, named, *, suggest=None):'
    code = once(code, marker, marker.replace('suggest=None', 'suggest=None, annotation=None'))
    marker = '    actual = _word_conclude(trial, body, refs, B, named)'
    code = once(code, marker, marker[:-1] + ', annotation=annotation)')
    marker = '                values = _word_match(A, rule, values, target, evidence, outputs)'
    code = once(code, marker, '''                wanted = target
                if (_FIRST_VALID and annotation and 'with' in clauses and not outputs
                        and (None in values or len(values) < len(params))):
                    wanted = _statement(annotation, refs, cite=True)
                values = _word_match(A, rule, values, wanted, evidence, outputs)''')
    marker = '        stated = _statement(annotation, scope, cite=True)\n        if specialise:'
    return once(code, marker, '''        stated = _statement(annotation, scope, cite=True)
        if _FIRST_VALID:
            names = _scope_names(local)
            printed = _printed_scope(names, _logical_roles(A))
            words = None
            def accept(values):
                # A colon reports the entire result. Replay the spelling
                # against the original evidence before committing to it.
                nonlocal words
                if not values:
                    return False
                candidate = _input_words(params, [_display_form(v,names) for v in values], printed)
                try:
                    _explicit_conclusion(A._branch(), _with_inputs(body, candidate), local, B, named, annotation)
                except ValueError:
                    return False
                words = candidate
                return True
            if specialise:
                _matching_specialisation(rule, params, stated, A._fixed_tokens, accept)
            else:
                # For a bound result such as y = x, try the constant
                # first. If it fails, keep the readable named map.
                nested = _nested_input(rule, params, stated, A._fixed_tokens)
                if nested and (accept(ada.components(stated)) or accept(nested)):
                    return words
                _word_match(A, rule, (), stated, evidence, outputs, accept=accept)
            return words
        if specialise:''')


def checked_inputs(html, once):
    """Install the language rule before the editor and checker diverge."""
    marker = 'def _checked_conclusion(A, body, refs, B, named, annotation):'
    html = once(html, marker, marker.replace('_checked_conclusion', '_explicit_conclusion'))
    marker = 'def _word_conclude(A, body, refs, B, named):'
    html = once(html, marker, INFERENCE + 'def _word_conclude(A, body, refs, B, named, *, suggest=None):')
    html = once(html, "    values = _word_inputs(clauses.get('with'), params, refs)",
                """    shorthand = _contradiction_input(clauses.get('with', claim), rule, A._fixed_tokens, refs)
    values = shorthand or _word_inputs(clauses.get('with'), params, refs)""")
    html = once(html, "        if required or len(values) < len(params):",
                """        # A constant target leaves no choice to search for. An explicit
        # 'from' list still needs the matcher's exact evidence check.
        if shorthand and evidence is None:
            required = True
        elif required or len(values) < len(params):""")
    html = once(html, "    inputs = _application_inputs(args, refs) if args else ()",
                "    inputs = _call_inputs(args, pieces[0], A._fixed_tokens, refs) if args else ()")
    html = once(html, "        values = _application_inputs(material, refs) if material.strip() else ()",
                "        values = _call_inputs(material, ada.components(rule)[0], A._fixed_tokens, refs) if material.strip() else ()")
    html = once(html, "                args = ', '.join(_argument_words(_display_form(v,names),scope) for v in call.values)",
                "                args = _call_words(call, names, scope)")
    marker = "    outputs = _word_outputs(clauses.get('calling'), rule, A._fixed_tokens, refs)"
    return once(html, marker, marker + """
    if suggest is not None:
        return suggest(rule, params, clauses, specialise, evidence, outputs)""")


def infer_with(html, once):
    marker = '        cache.restart_at=None'
    html = once(html, marker, marker + """
        cache.propose_inputs=bool(data.get('proposeInputs') and
            (data['id']=='expression' or str(data['id']).startswith('tokens-')))
        cache.inspect_inputs=data.get('proposeInputs')=='inspect'
        cache.input_proposal=None
        if cache.propose_inputs:
            cache.restart_at=max(0,len(_session['lines'])-1)""")
    marker = "        if cache.inspect_expression:\n            return json.dumps(dict(expression=output['rows'][-1]), ensure_ascii=True)"
    html = once(html, marker, """        if cache.propose_inputs and cache.input_proposal and output.get('rows'):
            # Copy the reply, never the memoized rows of the checked document.
            output=dict(output,rows=[*output['rows'][:-1],
                dict(output['rows'][-1],inputProposal=cache.input_proposal)])
""" + marker)
    marker = '                            value = _checked_conclusion(A, body, refs, B, named, annotation)'
    html = once(html, marker, """                            input_report = None
                            if (not prefix and index==len(lines)-1
                                    and getattr(observer,'propose_inputs',False)):
                                input_report = observer
                                if annotation is None:
                                    observer.input_proposal=_propose_inputs(A, body, refs, B, named, None)
                            # Keep the pre-step evidence for an explicit request to see
                            # the inputs, even when the deduction succeeds directly.
                            inspect_inputs = annotation and getattr(input_report, 'inspect_inputs', False)
                            if inspect_inputs:
                                input_context, input_refs = A._branch(), _LineRefs(refs)
                                input_refs.bind(refs._bound_names or refs.names)
                            value = _checked_conclusion(A, body, refs, B, named, annotation, report=input_report)
                            if inspect_inputs and not input_report.input_proposal:
                                input_report.input_proposal=_propose_inputs(input_context, body, input_refs, B, named, annotation)""")
    code = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    marker = 'function completeConclusion(update,rows){'
    html = once(html, marker, code + '\n' + marker + '\n completeInputs(update,rows);')
    marker = '     if(!result||!verifiedResult(result)||!result.value){'
    html = once(html, marker, """     if(result?.inputProposal===true)return;
""" + marker)
    html = once(html, '   },true)\n })\n}\n// Translate through the selected sentence',
                """   },'inputs')
 })
}
// Translate through the selected sentence""")
    html = once(html, '   worker.postMessage(checkPayload(tokenQuery,false,prefix));',
                """   const packet=checkPayload(tokenQuery,false,prefix);
   if(completion==='inputs'||completion==='inspect')packet.proposeInputs=completion==='inspect'?'inspect':true;
   worker.postMessage(packet);""")
    html = once(html, " const request={id:'expression',boolean:active.boolean,imports:importPayload,seconds:0,...prefix,",
                """ const request={id:'expression',boolean:active.boolean,imports:importPayload,seconds:0,...prefix,
   proposeInputs:completion==='inspect'?'inspect':completion==='inputs',""")
    return html
