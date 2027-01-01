"""Preserve explicit proof references through checking, dependency tracking and replay."""


REASONS = r'''
_EARLIER_CLOSURE = int(getattr(ada, '__version__', '53')) >= 64


def _earlier_argument(text, refs):
    # A component selection, a claim or a public import names a statement.
    # Only a local heading with a live checked proof names an argument.
    if _EARLIER_CLOSURE:
        ref = re.fullmatch(_REF, text)
        if ref and not ref[2] and ref[1] in refs:
            return getattr(refs, 'closed_arguments', {}).get(ref[1])


def _explicit_reason(A, method, claim, refs, row):
    """Check the named rule alone. Never search, permute, or apply an inference."""
    if not _EARLIER_CLOSURE:
        raise ValueError('Explicit citation and closure require ADA kernel 64.')
    if not claim or claim.lower() == 'nothing':
        raise ValueError('Give the statement established by the argument.')
    wanted = _statement(claim, refs, cite=True)
    if method == 'citation':
        if ada.contextTokens(wanted):
            raise ValueError('Cite established assertions without declaring new names.')
        value = A.restate(wanted)
        row['directCitation'] = True
        return value
    for number, proof in reversed(refs.closed_arguments.items()):
        if number not in refs:
            continue
        value = refs[number]
        if value == wanted or ada.evidenceEquivalence(value, wanted, A._fixed_tokens):
            return A.rewrite(ada.close(proof))
    raise ValueError('No earlier accessible argument has this result by closure.')


def _closure_selection(A, start):
    note = A._display_notes.get(start, (None,))[0]
    if isinstance(note, _REWRITE_NOTE) and len(note.selections) == 1:
        selection = note.selections[0]
        if isinstance(selection.source, ada.argument):
            return selection


'''


def install(code, once):
    # A frame inherits just the visible handles. A failed or rolled-back QED
    # cannot publish one. Keep the statement table unchanged for ordinary
    # citation, search, imports and all earlier kernels.
    marker = '        super().__init__(parent)\n        if isinstance(parent, _LineRefs):'
    code = once(code, marker, '''        super().__init__(parent)
        self.closed_arguments = {}
        if isinstance(parent, _LineRefs):
            self.closed_arguments = parent.closed_arguments.copy()''')
    marker = '        self.grow(f.refs, f.borrowed, f.first_use)'
    code = once(code, marker, marker[:-1] + ', f.refs.closed_arguments)')
    marker = '                        frame.refs[loc] = value'
    code = once(code, marker, marker + '''
                        if (_EARLIER_CLOSURE and A._published_at is not None
                                and frame.arg._steps[A._published_at][1] == value):
                            A._notebook_number = loc
                            frame.refs.closed_arguments[loc] = A''')
    marker = 'def _word_conclude('
    code = once(code, marker, REASONS + marker)
    marker = '''        citations = text[copy.end():] if copy else text'''
    code = once(code, marker, marker + '''
        proof = _earlier_argument(citations, refs)
        if proof is not None:
            return A.rewrite(ada.close(proof))''')
    marker = '    rule = _word_citation(source, refs)\n    parts = ada.components(rule)'
    code = once(code, marker, marker + '''
    proof = _earlier_argument(source, refs)''')
    marker = '            return A.restate(rule)\n        if len(parts) > 1:'
    code = once(code, marker, '''            return A.rewrite(ada.close(proof)) if proof is not None else A.restate(rule)
        if len(parts) > 1:''')
    marker = '        result = trial._apply(rule, *values, full_only=required, outputs=outputs)'
    code = once(code, marker, '''        if proof is not None:
            result = trial.rewrite(ada.use(proof, *values, full_only=required, outputs=outputs))
        else:
    ''' + marker)
    # A mismatch may instead mean "apply that inference". It must not
    # introduce a hidden permutation or another inference to fix the claim.
    marker = '        if (deduce or _rewrite_clauses(body) or not _derive_order(trial, actual, stated)):'
    code = once(code, marker, '''        if (deduce or _rewrite_clauses(body) or (_EARLIER_CLOSURE and _closure_selection(trial, 0))
                or not _derive_order(trial, actual, stated)):''')
    # The shared reader previously emitted a search request for "by
    # citation". Retain that interpretation on earlier interactive kernels.
    # For v64 reuse the empty-conclusion path including its zero-width line.
    marker = "        kind, body = _parse(source)\n        deduce = kind == 'deduce'"
    code = once(code, marker, r'''        if not _EARLIER_CLOSURE and not exact and '!citation' in source:
            previous = re.fullmatch(r'conclude\s+!citation\s+(.+)', source, re.I)
            if previous:
                source = 'Prove ' + previous[1] + ' by using citation'
                argument_input = False
''' + marker + r'''
        if (_EARLIER_CLOSURE and kind == 'conclude' and not exact
                and re.fullmatch(r'!citation\s+nothing', body, re.I)):
            source, body = 'Conclude nothing', 'nothing'
''')
    marker = """                        elif deduce:
                            value = _explicit_conclusion(A, body, refs, B, named, annotation, deduce=True)"""
    code = once(code, marker, marker + """
                        elif kind == 'conclude' and body.partition(' ')[0] in ('!citation', '!closure'):
                            method, _, claim = body.partition(' ')
                            value = _explicit_reason(A, method[1:], claim.strip(), refs, row)""")
    marker = """                row.pop('requestedExpression', None)
                if choice is not None:"""
    code = once(code, marker, """                if _EARLIER_CLOSURE and kind in ('conclude', 'theorem'):
                    selection = _closure_selection(A, before)
                    if selection is not None:
                        row.update(argumentClosure=selection.source._notebook_number,
                                   closureApplied=selection.kind == 'use')
""" + marker)
    code = _dependencies(code, once)
    return _python(code, once)


def _dependencies(code, once):
    # The exact source is essential when two arguments prove equal results.
    # For use(...), keep the independently supplied premises and inputs too.
    code = once(code, '    def _application(self, scope, call):',
                '    def _application(self, scope, call, *, source=None):')
    code = once(code, '        holes = scope.required(ada._state(rule))',
                '        holes = scope.required(ada._state(rule)) if source is None else set(source)')
    marker = '''            for part in call.parts:
                if isinstance(part.call, ada._ApplicationNote) and part.call.citation:'''
    code = once(code, marker, '''            for item, part in zip(call.selections, call.parts):
                if _EARLIER_CLOSURE and isinstance(item.source, ada.argument):
                    earlier = item.source
                    if hasattr(self, '_argument_sources'):
                        # Nested children have already contributed their own
                        # inputs to the enclosing argument, never a public id.
                        source = self._argument_sources.get(earlier, ())
                    elif earlier in self.blocks:
                        local = self.blocks[earlier]
                        source = local.used.copy()
                        if earlier._closing_selection:
                            source.update(local.required(earlier._closing_selection))
                    else:
                        source = scope.required(earlier._conclusion)
                    holes.update(source)
                    if item.kind == 'use':
                        holes.update(self._application(scope, part.call, source=source))
                elif isinstance(part.call, ada._ApplicationNote) and part.call.citation:''')
    marker = '    def inputs(scope, arg, i):'
    code = once(code, marker, '''    trace._argument_sources = {}

''' + marker)
    marker = '        producers = {numbers[j] for j in targets} or {numbers[source]}'
    return once(code, marker, marker + '''
        if ending is not None:
            trace._argument_sources[ending.arg] = {str(numbers[source])}''')


def _python(code, once):
    # Use the serializer's own variable names, including generated names in
    # imported source theories. Missing child handles fail replay closed.
    marker = 'def _python_steps(A, start, stop=None, *, target=None, children=None, theorem=None):'
    code = once(code, marker, marker[:-2] + ', proof_names=None):')
    marker = """    if target:
        code = []
    serial = 0"""
    code = once(code, marker, marker + '''
    if proof_names is None:
        proof_names = {}''')
    marker = '                emit(name, child_steps, child_notes, 0, len(child_steps))'
    code = once(code, marker, '''                proof_names[id(child_steps)] = name
''' + marker)
    code = once(code, '                line = call.python(parent)',
                '''                line = call.python(parent, proof_names) if _EARLIER_CLOSURE else call.python(parent)''')
    marker = '    def argument(name, arg, origin, title):'
    code = once(code, marker, '''    proof_names = {}

''' + marker)
    marker = '        labels[arg] = name'
    code = once(code, marker, marker + '''
        proof_names[id(arg._steps)] = name''')
    marker = 'target=labels[arg], children=children, theorem=theorem)'
    return once(code, marker, marker[:-1] + ', proof_names=proof_names)')
