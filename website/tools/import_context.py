"""Public state at a verified import boundary, embedded in ada_editor_engine.

The caller authenticates the edition, checker and ordered source prefix before
restoring. A snapshot contains data only. It is never evidence for checking an
arbitrary document supplied by the editor.
"""


def _import_bindings(imports):
    bindings = [[item['alias'], item['title']] for item in imports]
    seen = set()
    for alias, title in bindings:
        if (not re.fullmatch('[a-zA-Z_][a-zA-Z_0-9]*', alias) or alias in seen
                or not isinstance(title, str)):
            raise ValueError('Duplicate or invalid import name.')
        seen.add(alias)
    return bindings


def _dump_import_scope(arg):
    # Only top-level assumptions and checked conclusions cross this boundary.
    # A closed proof occupies a notebook slot but its inner steps, names and
    # search state do not enter the enclosing argument.
    if arg._closed or arg._pending is not None:
        raise ValueError('Expected an open, committed import.')
    if arg._parent is not None and (
            arg._context.limit != len(arg._parent._steps)
            or arg._context.output_limit != len(arg._parent._witness_tokens)):
        raise ValueError('The enclosing theory changed after import.')
    inherited = len(arg._parent._definitions) if arg._parent else 0
    slots = [i for i, line in enumerate(arg._lines) if type(line) is str and line == '']
    if len(arg._lines) != 1 + len(slots) + len(arg._steps):
        raise ValueError('Inconsistent imported notebook.')
    return dict(
        name=arg._name, theme=arg._theme, prefix=arg._lineNoPrefix, auto=arg._auto_declare,
        steps=list(arg._steps), slots=slots,
        fixed=list(arg._fixed_tokens.local), reserved=list(arg._reserved_tokens.local),
        display=list(arg._display_names.local), abbreviations=list(arg._abbreviations.local),
        witnesses=list(arg._witness_tokens), definitionIndices=sorted(arg._definition_indices),
        definitions=[vars(plan) for plan in arg._definitions[inherited:]])


def _restore_import_scope(scope, parent):
    # Opening each level normally captures its exact lexical and evidence
    # boundaries. The citation index is rebuilt lazily by the ADA kernel.
    arg = ada.argument(parent, theme=scope['theme'], dialect='original', auto_declare=scope['auto'])
    if parent is not None and getattr(parent, '_restored_import', False):
        # The parent's saved notebook already includes this child's slot.
        parent._lines.pop()
        parent._lineNo -= 1
    arg._restored_import = True
    arg._name = scope['name']
    arg._lineNoPrefix = scope['prefix']
    for kind, statement in scope['steps']:
        if kind not in ('assumption', 'conclusion') or not isinstance(statement, str):
            raise ValueError('Invalid imported statement.')
        arg._steps.append((kind, ada.exp(statement)))
    slots = set(scope['slots'])
    count = len(arg._steps) + len(slots)
    if any(not isinstance(i, int) or not 1 <= i <= count for i in slots):
        raise ValueError('Invalid imported line number.')
    statements = iter(value for _, value in arg._steps)
    arg._lines.extend('' if i in slots else next(statements) for i in range(1, count+1))
    arg._lineNo = len(arg._lines)
    arg._fixed_tokens.update(map(ada.exp, scope['fixed']))
    arg._reserved_tokens.update(map(ada.exp, scope['reserved']))
    arg._name_history.reserve(arg._reserved_tokens.local)
    arg._display_names.update(scope['display'])
    arg._abbreviations.update(scope['abbreviations'])
    arg._witness_tokens.extend(map(ada.exp, scope['witnesses']))
    arg._definition_indices = frozenset(scope['definitionIndices'])
    arg._definitions += tuple(
        ada.DefinitionPlan(d['origin'], ada.exp(d['token']), tuple(map(ada.exp, d['parameters'])),
                           ada.exp(d['body']), ada.exp(d['law']), tuple(map(ada.exp, d['rules'])),
                           d['role'], tuple(d['strategies']))
        for d in scope['definitions'])
    return arg


def _dump_import_context(options, entries, imports):
    """Capture a checked prefix before opening the importing manuscript."""
    B, arg = options['B'], options['base']
    outer = B.theory if B else None
    scopes = []
    while arg is not outer:
        scopes.append(_dump_import_scope(arg))
        arg = arg._parent
    refs, history = options['imported'], options['history']
    if list(refs) != [entry['key'] for entry in entries]:
        raise ValueError('Imported public references do not match their entries.')
    # Earlier derivations are available for display on Prove. Resolve lazy
    # renderers now, retaining no functions, private references or arguments.
    readings = {}
    for key in refs:
        reading = {}
        if key in history:
            source = history[key]
            try:
                reading['lines'] = source() if callable(source) else source
            except (ValueError, TypeError, KeyError, IndexError, RecursionError):
                pass
        for field in ('closed', 'python'):
            if (field, key) in history:
                reading[field] = history[field, key]
        if reading:
            readings[key] = reading
    # Lists preserve declaration order across JavaScript's integer-like keys.
    return dict(format=1, boolean=bool(B), bindings=_import_bindings(imports),
                scopes=scopes[::-1], entries=list(entries), readings=readings,
                notes=[key for key, ref in refs.items() if isinstance(ref, _Note)],
                aliases=list((refs.aliases or {}).items()),
                origins=list(options['origins'].items()),
                importedNames=list(options['imported_names'].items()))


def _restore_import_context(snapshot, B, imports):
    """Rebind public file references while preserving ADA expression spellings."""
    bindings = _import_bindings(imports)
    if (snapshot['format'] != 1 or snapshot['boolean'] != bool(B)
            or len(snapshot['bindings']) != len(bindings) or len(snapshot['scopes']) < len(bindings)):
        raise ValueError('Incompatible imported context.')
    aliases, titles = {}, {'ADA_Boolean': 'ADA_Boolean'} if B else {}
    for (old, title), (new, current) in zip(snapshot['bindings'], bindings):
        if old in aliases or titles.setdefault(title, current) != current:
            raise ValueError('Ambiguous imported context.')
        aliases[old] = new

    def qualified(key):
        alias, dot, loc = key.partition('.')
        return aliases[alias] + dot + loc

    renamed = {old: new for old, new in aliases.items() if old != new}

    def citations(line):
        # Only the source rendering of qualified commands changes. Logical
        # expressions, public token aliases and private line numbers are fixed.
        if not renamed:
            return line
        def rewrite(match):
            start = line[:match.start()]
            if match[2] in renamed and start.count('[') == start.count(']'):
                return match[1]+renamed[match[2]]+'.'
            return match[0]
        return re.sub(r'([@$])([a-zA-Z_][a-zA-Z_0-9]*)\.', rewrite, line)

    refs, entries, named, history = _LineRefs(), [], {}, {}
    refs.aliases = dict(snapshot['aliases']) or None
    notes = set(snapshot['notes'])
    for original in snapshot['entries']:
        old = original['key']
        key = qualified(old)
        if key in refs or key.count('.') != 1:
            raise ValueError('Invalid public reference.')
        value = ada.exp(original['value'])
        refs[key] = _Note(value) if old in notes else value
        entry = dict(original, key=key, title=titles[original['title']],
                     names=[qualified(name) for name in original['names']])
        if 'proofOrigin' in entry:
            entry['proofOrigin'] = citations(entry['proofOrigin'])
        if 'proofSteps' in entry:
            entry['proofSteps'] = list(map(citations, entry['proofSteps']))
        entries.append(entry)
        for full in entry['names']:
            name = full.split('.')[1]
            named[full] = key, entry['rule']
            if not (B and name in B.rules):
                named[name] = (None, False) if name in named else named[full]
        history['public-kind', key] = entry['kind']
        reading = snapshot['readings'].get(old, {})
        if 'lines' in reading:
            lines = reading['lines']
            history[key] = None if lines is None else list(map(citations, lines))
        for field in ('closed', 'python'):
            if field in reading:
                history[field, key] = reading[field]

    base = B.theory if B else None
    for scope in snapshot['scopes']:
        base = _restore_import_scope(scope, base)
    options = dict(base=base, B=B, imported=refs, named=named, history=history,
                   origins={token: titles[title] for token, title in snapshot['origins']},
                   imported_names={token: titles[title] for token, title in snapshot['importedNames']})
    return dict(options=options, entries=entries)
