"""Named theories and section arguments. Embedded in the shared ADA reader."""

_SECTIONS = int(getattr(ada, '__version__', '53')) >= 65
_SECTION_COMMAND = re.compile(r'(Section|Subsection|End Section|End Subsection)(?:\s+(.+?))?\.?$', re.I)
_SECTION_LEVELS = {'section': 1, 'subsection': 2, 'end section': 1, 'end subsection': 2}
_EXTRACT_FROM = re.compile(r'Extract\s+from\s+Theory\s+(.+?)\.?$', re.I)


def _section_frame(frame, level=0):
    frame.section_level = level
    frame.exports = {}
    frame.arg._section_nodes = []
    return frame


def _section_remember(frame, key, value):
    """Freeze the exact context of a checked result before the next line."""
    if not hasattr(frame, 'exports') or not key or key in frame.exports:
        return
    if isinstance(value, _Note) or not value:
        return
    facts = [c for c in ada.components(value) if c and not ada._isDeclarationToken(c)]
    if not facts:
        return
    proof = ada.argument(frame.arg, theme='fitch')
    proof.restate(ada._state(facts))
    proof.end()
    proof._section_key = key
    frame.arg._section_nodes.append(proof)
    frame.exports[key] = proof


def _section_transfer(frame, source, *, adjacent=False):
    """Only the kernel's checked extraction can add evidence to the receiver."""
    for key, proof in source.exports.items():
        value = frame.arg.extract(proof)
        frame.refs[key] = value
        if value != proof._conclusion:
            frame.refs.extracted[key] = 1
        if adjacent:
            frame.exports[key] = proof


def _section_leave(frame):
    outer = frame.parent
    if frame.bad or frame.pending:
        outer.bad = True
    _section_transfer(outer, frame, adjacent=True)
    return outer


def _section_event(frame, kind, title, index, base, boundary, run, scopes):
    if not hasattr(frame, 'section_level'):
        raise ValueError('Put the section inside a named theory and outside proofs.')
    end, level = kind.startswith('end '), _SECTION_LEVELS[kind]
    if end and title:
        raise ValueError('End Section and End Subsection take no title.')
    if end and frame.section_level < level:
        raise ValueError('There is no open ' + kind[4:] + ' to end.')
    if level > frame.section_level + int(not end):
        raise ValueError('Open the containing section first.')
    while frame.section_level >= level:
        if boundary:
            boundary.block(run, frame.parent, 'qed')
        frame = _section_leave(frame)
    if not end:
        owner = frame
        frame = _section_frame(_Frame(owner, base, title or '', index, theory=True), level)
        owner.arg._section_nodes.append(frame.arg)
        frame.label = title or ''
    scopes.after(frame)
    return frame


def _section_siblings(frame, roots):
    """Siblings inherit the same snapshot, never one another's local axioms."""
    if not hasattr(frame, 'exports') or frame.arg._parent is None:
        return
    for sibling in roots.values():
        if (sibling is not frame and hasattr(sibling, 'exports') and
                sibling.arg._parent is frame.arg._parent and
                sibling.header < frame.header and not sibling.bad and not sibling.pending):
            _section_transfer(frame, sibling)


def _section_external(frame, alias, base, imported, history, scopes):
    # An independently cited module must be the last source in the verified
    # chain. Re-open the receiving theory on the actual preceding scope.
    # No rule, claim or alias from the source is inherited implicitly.
    if not base or alias != getattr(base, '_section_alias', None):
        raise ValueError('Choose the last loaded theory by its alias.')
    source = base
    if base._parent is None:
        # Independent roots share only the empty argument. Reopen the
        # checked public context there, leaving the original, its timeline
        # and any cached inheritance checks untouched.
        base = _restore_import_scope(_dump_import_scope(source), ada.argument())
    parent = base._parent
    public = _LineRefs()
    picks = []
    for key, value in imported.items():
        if not key.startswith(alias + '.'):
            public[key] = value
            if key in imported.extracted:
                public.extracted[key] = imported.extracted[key]
            continue
        if history.get(('public-kind', key)) not in ('theorem', 'conclude', 'compute', 'prove', 'proof', 'introduce'):
            continue
        if isinstance(value, _Note):
            continue
        facts = [c for c in ada.components(value) if c and not ada._isDeclarationToken(c)]
        if not facts:
            continue
        p = ada.argument(base, theme='fitch')
        p.restate(ada._state(facts))
        p.end()
        p._section_key = key
        picks.append(p)
    if not picks:
        raise ValueError('The selected source has no established results to extract.')
    fixed = [name for name in scopes.table[0] if name in parent._fixed_tokens]
    public.aliases = {k:v for k,v in (getattr(imported, 'aliases', None) or {}).items() if v in fixed}
    frame.refs = public
    frame.arg = ada.argument(parent, name=frame.label, theme='theory', dialect='original', auto_declare=True)
    frame.arg._section_nodes = []
    frame.arg._external_picks = picks
    frame.arg._section_source = source
    frame.first_use = {str(k):('', '') for k in fixed}
    scopes.table.append(list(map(str, fixed)))
    scopes.visible.append(scopes.table[-1])
    scopes.shown.append({str(k):str(k) for k in fixed})
    frame._token_cursor = (len(scopes.table)-1, 0, 0)
    for proof in picks:
        key = proof._section_key
        frame.refs[key] = frame.arg.extract(proof)
        frame.refs.extracted[key] = 1 + imported.extracted.get(key, 0)
    scopes.after(frame)


def _named_plan(lines):
    return _SECTIONS and any(line.lower().startswith('theory !named ') for line in lines)


def _section_public_context(source, owner, refs, entries, origins, named, imported_names):
    """Replace the source namespace by its conditional exports in downstream imports."""
    prefix = source._section_alias + '.'
    available = {p._section_key for p in owner.arg._external_picks}
    for key in list(refs):
        if key.startswith(prefix):
            if key in available:
                refs[key] = owner.refs[key]
                refs.extracted[key] = owner.refs.extracted[key]
            else:
                refs.pop(key)
                refs.extracted.pop(key, None)
    entries[:] = [entry for entry in entries if entry['key'] in refs]
    named.clear()
    for index, item in enumerate(entries):
        key = item['key']
        if key in available:
            value = refs[key]
            parts = ada.components(value)
            rule = len(parts) == 1 and ada.isInf(parts[0])
            args = list(map(str, ada._inference_parameters(parts[0], owner.arg._fixed_tokens))) if rule else []
            entries[index] = dict(item, value=str(value), rule=rule, args=args, iff=False,
                                  extractionDepth=refs.extracted[key],
                                  ruleParts=[1] if rule else [], language='')
        for full in item['names']:
            name = full.split('.')[1]
            named[full] = key, entries[index]['rule']
            named[name] = (None, False) if name in named else named[full]
    for table in (origins, imported_names):
        for name in list(table):
            if name not in owner.arg._parent._fixed_tokens:
                del table[name]
    refs.aliases = {k:v for k,v in (refs.aliases or {}).items() if v in origins}


def _section_replay_header(body, index, base):
    """Keep sibling selectors before a restored argument's header."""
    marker = 'imported_' + str(index) + ' = ada.argument('
    lines = body.splitlines()
    if index == 1 and lines[:1] == ['common = ada.argument()']:
        lines = lines[1:]
    header = next((k for k, line in enumerate(lines) if line.startswith(marker)), None)
    if header is None or (header and not hasattr(base, '_section_source')):
        raise ValueError('Missing Python import header.')
    base._section_preamble = lines[:header]
    return '\n'.join(lines[header:])


def _apply_section_result(A, body, refs, B, named, annotation):
    """Read one named application as successive, fully checked applications.

    Inputs for the crossed scopes precede the theorem's own inputs. A
    rejected candidate stays on its private branch, including fresh names.
    """
    phrase = re.fullmatch(r'(?:(.*?)\s+)?by\s+' + _REF + r'(?:\s+with\s+(.+))?', body, re.I)
    if not phrase or phrase[3] or phrase[2] not in refs.extracted:
        return
    claim, key, _, text = phrase.groups()
    parts = list(_parts(_and_list(text, refs=refs))) if text else []
    trial = A._branch()
    local = _LineRefs(refs)
    local.bind(refs._bound_names or refs.names)
    local.logical = refs.logical
    # Descend only through the actual inference returned at the preceding
    # step. Never match the requested result against another available law.
    count = refs.extracted[key]
    for depth in range(count):
        candidates = ada.components(local[key])
        if len(candidates) != 1 or not ada.isInf(candidates[0]):
            return
        rule = candidates[0]
        params = ada._inference_parameters(rule, trial._fixed_tokens)
        outer, parts = parts[:len(params)], parts[len(params):]
        values = _word_inputs(', '.join(outer), params, local)
        if len(values) < len(params) or None in values:
            values = _word_match(trial, rule, values, unique=True)
        result = trial._apply(rule, *values, full_only=True)
        if ada.contextTokens(result):
            return
        local[key] = result
        call = ((claim + ' ') if claim else '') + 'by @' + key
        if parts:
            call += ' with ' + ', '.join(parts)
        try:
            value = _explicit_conclusion(trial, call, local, B, named, annotation)
        except ValueError:
            if depth + 1 == count:
                raise
            continue
        A._accept_branch(trial)
        return value
