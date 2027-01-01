"""Keep fresh kernel spellings distinct from manuscript names.

The editor and publication workers from v55 onward share this adapter. They
resolve aliases before kernel operations. Display names cannot supply evidence.
"""
from build_reader import once
from check_editions import kernel_guard


RUNTIME = r"""
_SHORT_KERNEL = getattr(ada, '__version__', None) == '55'


def _protect_template(refs, source):
    # A bare X() in the premise of a substitution can mean the ambient
    # operator with an open slot. Mark this before translating parentheses.
    # A written “for any X₁()” must still own its own, independent pin.
    if (not _SHORT_KERNEL or not getattr(refs, 'template', False) or not refs.aliases
            or refs.template_slots or not any('[]' in key for key in refs.aliases)):
        return refs
    occupied = [source, *refs.names, *refs.aliases.values()]
    for m in re.finditer(_REF, source):
        entry = refs.get(m[1])
        if entry is not None:
            occupied.append(str(entry.statement if isinstance(entry, _Note) else entry))
    marker = '\ue001'
    while any(marker in text for text in occupied):
        marker += '\ue001'
    scope = _LineRefs(refs)
    scope.template_slots = {key:marker+key for key in refs.aliases if '[]' in key}
    scope.template_values = {temp:refs.aliases[key] for key, temp in scope.template_slots.items()}
    scope.bind([*refs.names, *scope.template_values])
    return scope


def _fresh_parameters(refs, parameters, body):
    # In a map (y) ↦ R(x,y) the source x may already denote internal y.
    # Allocate the map's parameter before resolving either occurrence.
    scope = _binding_scope(_template_scope(refs), parameters)
    if not _SHORT_KERNEL or not refs.aliases:
        return scope, parameters
    collision = set(parameters).intersection(refs.aliases.values())
    if not collision:
        return scope, parameters
    occupied = set(scope.names).union(refs.aliases.values())
    history = ada._NameHistory()
    fresh = {}
    for p in parameters:
        if p in collision:
            while True:
                name = ada._rewriteToken(p, occupied, history=history)
                occupied.add(name)
                if name not in body:
                    break
            fresh[p] = name
    scope.aliases = {**scope.aliases, **fresh}
    scope.inputs = scope.inputs.difference(collision).union(fresh.values())
    scope.bind([*scope.names, *fresh.values()])
    return scope, tuple(fresh.get(p, p) for p in parameters)


def _fresh_outputs(A, requested, refs):
    # A previous subproof can have used the manuscript's next indexed
    # witness privately or under a local binder in an exported inference.
    # Give it a free spelling before requesting the application.
    # Existing public names and duplicate outputs must still be rejected.
    if not _SHORT_KERNEL or not requested:
        return requested, {}
    aliases = refs.aliases or {}
    replacements = {}
    occupied = None
    for name in requested:
        if name in A._fixed_tokens or name in aliases:
            raise ValueError('Each output must be a distinct fresh formulator.')
        if (name in replacements or not re.search('[₀-₉]', name)
                or (name not in A._private_tokens and name not in A._reserved_tokens)):
            continue
        if occupied is None:
            occupied = ada._ScopedNames(A._reserved_tokens)
            occupied.update(requested)
            occupied.update(aliases)
            occupied.update(A._private_tokens)
        replacements[name] = ada._rewriteToken(name, occupied, history=A._name_history)
        occupied.add(replacements[name])
    return tuple(replacements.get(n, n) for n in requested), replacements


def _separate_aliases(value, refs, aliases):
    # A private spelling is never an additional name the author may cite.
    # A *bound* use of that spelling is legal. Rename the entire group in
    # the original tree, before an alias can capture a written occurrence.
    actual = set(aliases.values()).intersection(ada.reservedTokens(value))
    if not actual:
        return value
    hidden = actual.difference(aliases, refs.inputs)
    if hidden:
        for token in _ambient_formulators(value, definition_body=True):
            if token in hidden:
                raise ValueError(_source_expression(token) + ' is not in scope. '
                                 'Use the name written in the declaration.')
    nodes, pins = ada._expressionStructure(value), ada._pinBindings(value)
    occupied = set(refs.names).union(aliases, aliases.values(), ada.reservedTokens(value))
    literals = {t.replace('[]', '') for t in occupied}
    history, cursors, local, changes = ada._NameHistory(), {}, {}, {}
    for i, node in enumerate(nodes):
        token, pin = node.token, pins[i]
        if token not in actual or pin is None or token in refs.inputs:
            continue
        if token not in hidden and ada._premise_count(nodes[pin].token) is None:
            continue
        key = (pin, token)
        if key not in local:
            name = ada._rewriteToken(token, occupied, literals, cursors=cursors, history=history)
            occupied.add(name)
            literals.add(name.replace('[]', ''))
            local[key] = name
        changes[i] = local[key]
    return ada._renderExpressionTokens(nodes, changes) if changes else value


"""


def apply(html, *, kernel='55'):
    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)
    marker = 'def _resolve_names(value, refs):'
    # Preserve the exact Python source of historical publication workers.
    runtime = RUNTIME
    if kernel in ('57', '58', '59', '60', '61', '62', '63', '64', '65'):
        runtime = once(RUNTIME, "== '55'", kernel_guard('55', kernel))
    if kernel in ('60', '61', '62', '63', '64', '65'):
        # A hidden binder (for example the one in Truth) may already use
        # an unindexed name. Use the same internal alias as for w₁, keeping
        # the kernel's freshness check and rejecting any in-scope name.
        # Keep the archived v60 worker byte-identical.
        legacy = "!= '60'" if kernel == '60' else "not " + kernel_guard('60', kernel)
        runtime = once(runtime, "not re.search('[₀-₉]', name)",
                       f"(getattr(ada, '__version__', None) {legacy} and not re.search('[₀-₉]', name))")
    code = once(code, marker, runtime + marker)
    code = once(code, '    protected = None\n    hint_sources = None',
                '    protected = None\n    template_slots = template_values = None\n    hint_sources = None')
    code = once(code, '            self.protected = parent.protected',
                '''            self.protected = parent.protected
            self.template_slots = parent.template_slots
            self.template_values = parent.template_values''')
    code = once(code, '    scope = _template_scope(refs)\n    grouped = _group_clauses(text, scope, nested_only=True)',
                '''    scope = _protect_template(_template_scope(refs), text)
    grouped = _group_clauses(text, scope, nested_only=True)''')
    code = once(code, '    if not notation:\n        source = _group_clauses(source, refs)',
                '''    if not notation:
        refs = _protect_template(refs, source)
        source = _group_clauses(source, refs)''')
    code = once(code, "            values = (refs.aliases.get(v, v) if '[]' in v and v not in refs.inputs else v",
                """            slots_by_name = refs.template_slots or refs.aliases
            values = (slots_by_name.get(v, v) if '[]' in v and v not in refs.inputs else v""")
    code = once(code, '        if token not in aliases or token in refs.inputs:',
                '''        if refs.template_values and token in refs.template_values:
            changes[i] = refs.template_values[token]
            continue
        if token not in aliases or token in refs.inputs:''')
    code = once(code, '''    if not aliases:
        return value
    nodes = ada._expressionStructure(value)''', '''    if not aliases:
        return value
    if _SHORT_KERNEL:
        value = _separate_aliases(value, refs, aliases)
    nodes = ada._expressionStructure(value)''')
    code = once(code, '''    if exact or not refs.aliases or "'" not in body:''',
                '''    if exact or not refs.aliases or (not _SHORT_KERNEL and "'" not in body):''')
    code = once(code, '    collisions = [n for n in ada.contextTokens(written) if n in actual and n not in refs.aliases]',
                '''    declarations = ada.contextTokens(written)
    if _SHORT_KERNEL and not notation:
        declarations = dict.fromkeys([*declarations, *_ambient_formulators(written, definition_body=True)])
    collisions = [n for n in declarations if n in actual and n not in refs.aliases]''')
    code = once(code, '    return read(local), extra',
                '''    result = read(local)
    if _SHORT_KERNEL:
        used = set(ada.reservedTokens(result))
        extra = {k:v for k,v in extra.items() if v in used}
    return result, extra''')
    code = once(code, '        scope.protected = {k:mask+k for k in aliases}',
                '''        protected = set(aliases).union(aliases.values()) if _SHORT_KERNEL else aliases
        scope.protected = {k:mask+k for k in protected}''')
    code = once(code, '    scope = _binding_scope(_template_scope(refs), names)',
                '    scope, names = _fresh_parameters(refs, names, match[2])')
    code = once(code, '    scope = _binding_scope(_template_scope(refs), params)',
                '    scope, params = _fresh_parameters(refs, params, right)')
    code = once(code, '    return A._apply(pieces[0], *inputs, full_only=True, outputs=outputs)',
                '''    outputs, extra = _fresh_outputs(A, outputs, refs)
    result = A._apply(pieces[0], *inputs, full_only=True, outputs=outputs)
    if extra:
        refs.aliases = {**(refs.aliases or {}), **extra}
    return result''')
    code = once(code, '''    actual = _word_conclude(trial, body, refs, B, named)''',
                '''    original = refs
    if _SHORT_KERNEL and re.search(r'\\b(?:calling|as)\\b', body, re.I):
        refs = _LineRefs(original)
        refs.bind(original.names)
    actual = _word_conclude(trial, body, refs, B, named)''')
    code = once(code, '''    A._accept_branch(trial)
    return actual''', '''    A._accept_branch(trial)
    if original is not refs:
        original.aliases = refs.aliases
    return actual''')
    code = once(code, '''    outputs = _word_outputs(clauses.get('calling'), rule, A._fixed_tokens, refs)''',
                '''    outputs = _word_outputs(clauses.get('calling'), rule, A._fixed_tokens, refs)
    outputs, extra = _fresh_outputs(A, outputs, refs)''')
    code = once(code, '''    A._accept_branch(trial)
    return result


def _conclude''', '''    A._accept_branch(trial)
    if extra:
        refs.aliases = {**(refs.aliases or {}), **extra}
    return result


def _conclude''')
    code = once(code, '                    fresh = ada._rewriteToken(x, occupied)',
                '''                    fresh = ada._rewriteToken(x, occupied,
                                              history=ada._NameHistory() if _SHORT_KERNEL else None)''')
    code = once(code, r'''    matches = [i for i,p in enumerate(params)
               if re.sub(r"'(?:'|\d)*(?=\[|$)", '', p, count=1) == token]''',
                r'''    suffix = r"'(?:'|\d)*(?=\[|$)" if not _SHORT_KERNEL else r"(?:'(?:'|\d)*|[₀-₉]+)(?=\[|$)"
    matches = [i for i,p in enumerate(params)
               if re.sub(suffix, '', p, count=1) == token]''')
    if kernel in ('57', '58', '59', '60', '61', '62', '63', '64', '65'):
        from editor_infer_with import first_match
        code = first_match(code, once, kernel=kernel)
    if kernel in ('60', '61', '62', '63', '64', '65'):
        from editor_rewrite import install
        code = install(code, once)
    compile(code, 'ada_editor_engine.py', 'exec')
    return before + tag + code + '</script>' + after
