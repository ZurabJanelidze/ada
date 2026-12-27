"""Add simultaneous conclusions to the editor and v60 publication checker."""


def deduction_commands(html, once):
    """Keep Deduce in the manuscript and classify it as a conclusion for layout."""
    marker = ".replace(/^formulators(?=:?$)/,'notation')"
    html = once(html, marker, marker + ".replace(/^deduce(?=:?$)/,'conclude')")
    marker = "pattern.source.replace('STEP',stepAlternatives)"
    html = once(html, marker, marker + r".replace(/\bConclude\b/i,'(?:Conclude|Deduce)')")
    marker = " if(row.cmd==='conclude'&&hits.hint)"
    html = once(html, marker, r""" if(row.cmd==='conclude'&&/^\s*Deduce\b/i.test(row.clean))return 'Deduce '+s;
""" + marker)
    return once(html, '|Conclude|Then|So|Therefore|Thus|Hence|This|We|Similarly|QED)',
                '|Conclude|Deduce|Then|So|Therefore|Thus|Hence|This|We|Similarly|QED)')


# Parse explicit choices only. The engine has one source of truth for rules,
# citations, template bodies and witnesses, including imported references.
REWRITES = r'''
_REWRITE_NOTE = getattr(ada, '_RewriteNote', ())
_DEDUCE_NOTE = getattr(ada, '_DeduceNote', ())
_REWRITE_MARKERS = re.compile(
    r'[()\[\]{}⟨⟩]|(?<!\S)(and\s+(?:by|as\s+in)|taking|keeping|in\s+order)(?!\S)', re.I)


def _rewrite_clauses(body, *, deduce=False):
    """Split only outer selections. Leave nested formulas and input lists intact."""
    if not _REWRITE_NOTE or not re.match(r'(?:by|as\s+in)\s+', body, re.I):
        if deduce:
            raise ValueError('Start a deduction with “by” or “as in” and a reference.')
        return
    clauses = []
    level = begin = 0
    field = ''
    fields = {}
    for match in _REWRITE_MARKERS.finditer(body):
        if not match[1]:
            level += 1 if match[0] in '([{⟨' else -1
            continue
        if level:
            continue
        marker = match[1].lower().split()[0]
        # A formulator can itself contain a word such as "taking".
        if marker != 'and' and not re.match(r'\s+\d', body[match.end():]):
            continue
        fields[field] = body[begin:match.start()].strip().removesuffix(',').rstrip()
        if field == 'in':
            raise ValueError('Put “in order” at the end of the combined deduction.')
        if marker == 'and':
            clauses.append(fields)
            fields, field = {}, ''
            begin = match.start()+3
        else:
            if marker in fields:
                raise ValueError('Use “taking” and “keeping” at most once per selection.')
            field, begin = marker, match.end()
    if not clauses and not field and not deduce:
        return
    fields[field] = body[begin:].strip()
    clauses.append(fields)
    return clauses


def _rewrite_positions(text):
    if text is None:
        return None
    if not re.fullmatch(r'[1-9]\d*(?:\s*,\s*[1-9]\d*)*', text):
        raise ValueError('Write positions as a comma-separated list starting at 1.')
    return tuple(map(int, text.split(',')))


def _inspected_instance(note, inputs, instantiate):
    """Restore retained nontrailing parameters for diagnostics and dependency tracing."""
    rule = ada.exp(note.rule)
    fixed = set(note.fixed)
    slots = ada._input_positions(str(rule), fixed)
    if note.positions != slots[:len(note.positions)]:
        by_slot = {i:v for (i, _), v in zip(note.positions, inputs)}
        nodes = ada._expressionStructure(rule)
        occupied = fixed | set(ada.reservedTokens(rule))
        for value in inputs:
            occupied.update(ada.reservedTokens(ada._input_body(value)))
        inputs = []
        for i, _ in slots:
            if i in by_slot:
                inputs.append(by_slot[i])
            else:
                fresh = ada._rewriteToken(nodes[i].token, occupied, history=ada._NameHistory())
                occupied.add(fresh)
                fixed.add(fresh)
                inputs.append(fresh)
    return instantiate(rule, inputs, fixed, set(fixed)), fixed


def _deduce(A, body, refs, B, named, *, annotation=None):
    """Read only explicit replacements, even for a single inference."""
    clauses = _rewrite_clauses(body, deduce=True)
    return _rewrite_conclusion(A, clauses, refs, deduce=True, named=named)


def _rewrite_conclusion(A, clauses, refs, *, deduce=False, named=None):
    """Resolve all references in the incoming scope, then record one deduction."""
    def citation(text):
        if deduce:
            # Resolve imports in references only, leaving raw ADA intact.
            text = _WORD_IMPORT.sub(lambda m: _named_call(m[0], named).removesuffix('()'), text)
        return _word_citation(text, refs)

    selections, aliases = [], {}
    order = _rewrite_positions(clauses[-1].get('in'))
    for item in clauses:
        text = item['']
        take = _rewrite_positions(item.get('taking'))
        keep = _rewrite_positions(item.get('keeping')) or ()
        cite = re.match(r'as\s+in\s+', text, re.I)
        if cite:
            if keep or take:
                raise ValueError('Use “by” to choose conclusions or keep premises of an inference.')
            selections.append(ada.cite(citation(text[cite.end():])))
            continue
        fields = _word_sections(re.sub(r'^by\s+', '', text, flags=re.I), ('with','calling'))
        source = citation(fields[''])
        parts = ada.components(source)
        if len(parts) != 1 or not ada.isInf(parts[0]):
            if len(fields) == 1 and not keep and not take and parts:
                selections.append(ada.cite(source))
                continue
            raise ValueError('Select one inference after “by” or cite a fact with “as in”.')
        rule, = parts
        if deduce:
            inputs = (fields['with'],) if 'with' in fields else ()
        else:
            params = ada._inference_parameters(rule, A._fixed_tokens)
            if keep:
                given = ada.components(ada._inference_parts(rule)[0])
                held = {given[n-1] for n in keep if n <= len(given)}
                params = [p for p in params if p not in held]
            values = (_contradiction_input(fields.get('with'), rule, A._fixed_tokens, refs)
                      or _word_inputs(fields.get('with'), params, refs))
            inputs = tuple(ada.N if v is None else v for v in values)
        outputs = _word_outputs(fields.get('calling'), rule, A._fixed_tokens, refs)
        outputs, extra = _fresh_outputs(A, outputs, refs)
        aliases.update(extra)
        selections.append(ada.use(rule, *inputs, take=take, keep=keep, outputs=outputs))
    operation = A.deduce if deduce else A.rewrite
    result = operation(*selections, order=order)
    if aliases:
        refs.aliases = {**(refs.aliases or {}), **aliases}
    return result


'''


def install(code, once):
    """Share the v60 parser. Older runtime digests must remain unchanged."""
    # Share the conclusion lifecycle, but skip all input inference for Deduce.
    marker = '    match = _COMMAND.fullmatch(text)'
    code = once(code, marker, r"""    deduction = re.fullmatch(r'Deduce(?=:|\s|$):?\s*(.*)', text, re.I)
    if deduction and _DEDUCE_NOTE:
        return 'deduce', deduction[1]
""" + marker)
    marker = '        kind, body = _parse(source)'
    code = once(code, marker, marker + """
        deduce = kind == 'deduce'
        if deduce:
            kind = 'conclude'""")
    marker = '                        if restored and index in restored and not prefix and not frame.parent:'
    code = once(code, marker, """                        if deduce:
                            value = _explicit_conclusion(A, body, refs, B, named, annotation, deduce=True)
                        elif restored and index in restored and not prefix and not frame.parent:""")
    marker = 'def _conclusion_annotation(body):'
    code = once(code, marker, REWRITES + 'def _conclusion_annotation(body, *, deduce=False):')
    code = once(code, 'body, annotation = _conclusion_annotation(body)',
                'body, annotation = _conclusion_annotation(body, deduce=deduce)')
    code = once(code, r"    if ':' in body and re.match(r'by\s+', body, re.I):",
                r"""    if ':' in body and (deduce or re.match(r'by\s+', body, re.I) or
                         (_REWRITE_NOTE and re.match(r'as\s+in\s+', body, re.I)
                          and re.search(r'\sand\s+by\s+', body, re.I))):""")
    code = once(code, "if body[i-1] == ']' and body.startswith(':[',i):",
                "if not deduce and body[i-1] == ']' and body.startswith(':[',i):")
    marker = 'def _explicit_conclusion(A, body, refs, B, named, annotation):'
    code = once(code, marker, marker[:-2] + """, *, deduce=False):
    conclude = _deduce if deduce else _word_conclude""")
    for marker in ('        return _word_conclude(A, body, refs, B, named)',
                   '    actual = _word_conclude(trial, body, refs, B, named, annotation=annotation)'):
        code = once(code, marker, marker.replace('_word_conclude(', 'conclude('))
    marker = '    text = _WORD_IMPORT.sub(imported, body)'
    code = once(code, marker, marker + """
    selections = _rewrite_clauses(text)
    if selections:
        if suggest is not None:
            return
        return _rewrite_conclusion(A, selections, refs)""")
    # A mismatched annotation must never trigger a chain of corrective steps
    # on a line that explicitly requested one simultaneous deduction.
    code = once(code, '        if not _derive_order(trial, actual, stated):',
                """        if (deduce or _rewrite_clauses(body) or not _derive_order(trial, actual, stated)):""")
    # A compound line has its own display note, not one rule and argument list.
    code = once(code, '        if call and call is not ada._restatement and not isinstance(call, ada._Introduction):',
                '        if isinstance(call, ada._ApplicationNote):')
    marker = "                line = parent + '.introduce(' + ', '.join(args) + ')'"
    code = once(code, marker, marker + """
            elif isinstance(call, _REWRITE_NOTE):
                line = call.python(parent)""")
    # The interactive engine passes source history while polishing. Install
    # precisely those two source-history hooks in the search-free checker.
    marker = 'def _source_steps(A, start, refs, B, theory, stop=None, *, first=None, target=None, prove=False, readings=None):'
    if marker in code:
        code = once(code, marker, marker[:-2] + ', written=None):')
        marker = 'script = _source_steps(frame.arg, first, prior, B, False, first=loc,'
        code = once(code, marker, marker+' written=history,')
    # Keep the authored prose for a stored proof and for explicit proof views.
    # Reducing it to a citation of the final statement would lose its evidence.
    marker = '    stop = len(A._steps)\n    def useful(i):'
    code = once(code, marker, """    stop = len(A._steps)
    if written and stop == start+1 and isinstance(A._display_notes.get(start, (None,))[0], _REWRITE_NOTE):
        history['rewrite', id(A._steps), start] = written
        command = 'Deduce ' if isinstance(A._display_notes[start][0], _DEDUCE_NOTE) else 'Conclude '
        history[_origin(key, prefix)] = ['Proof', command+written, 'QED']
        return
    def useful(i):""")
    marker = '            elif isinstance(call, ada._Introduction):\n                # Recover the equation'
    code = once(code, marker, """            elif isinstance(call, _REWRITE_NOTE):
                source = (written or {}).get(('rewrite', id(steps), i))
                if isinstance(call, _DEDUCE_NOTE) and not source:
                    raise ValueError('This deduction needs its original replacements.')
                if not source:
                    raise ValueError('This rewrite needs its original references.')
                lines.append(('Deduce ' if isinstance(call, _DEDUCE_NOTE) else command) + source)
            elif isinstance(call, ada._Introduction):
                # Recover the equation""")
    # One simultaneous rewrite is not a single-application search hint.
    code = once(code, '            elif call and call is not ada._restatement and not isinstance(call, ada._Introduction) and not call.citation:',
                '            elif isinstance(call, ada._ApplicationNote) and not call.citation:')
    code = once(code, '        elif call and call is not ada._restatement and not call.citation:\n            included.append(i)',
                '        elif isinstance(call, ada._ApplicationNote) and not call.citation:\n            included.append(i)')
    marker = '        instance = ada._instantiate_inference(rule, tuple(map(_recorded_input, call.values)), fixed, set(fixed))\n        premise = ada._inference_parts(ada._omit_unused(instance, fixed))[0]\n        holes.update(scope.required(premise))'
    code = once(code, marker, """        inputs = tuple(map(_recorded_input, call.values))
        if _REWRITE_NOTE:
            instance, fixed = _inspected_instance(call, inputs, ada._instantiate_inference)
        else:
            instance = ada._instantiate_inference(rule, inputs, fixed, set(fixed))
        premise = ada._inference_parts(ada._omit_unused(instance, fixed))[0]
        holes.update(scope.required(premise))""")
    # Pending claims used for implicit conditions must stay attached to any
    # selected result. Every selection sees the same incoming context.
    marker = '        if call is None or call is ada._restatement or call.citation:'
    code = once(code, marker, """        if isinstance(call, _REWRITE_NOTE):
            holes = set()
            for part in call.parts:
                if isinstance(part.call, ada._ApplicationNote) and part.call.citation:
                    holes.update(scope.required(ada._state(part.call.source)))
                else:
                    holes.update(self._step(scope, kind, part.statement, (part.call, part.embedded)))
            return holes
""" + marker)
    return code
