"""Include checked section exports in the dependency trace for invalidation."""

from pathlib import Path


def search_dispatch(code, once):
    """Apply the same section-search hook for a full build and its refresh guard."""
    marker = '                    recipe = propose(A._branch(), request, hints, row, budget, similar=similar, pattern=pattern,'
    code = once(code, marker, '''                    section = None
                    if (strict and not hints and not rules and not similar and pattern is None
                            and not row.get('similarEngine') and hasattr(nearby, 'sections')):
                        section = _section_search(A, request, nearby.sections, engine,
                                                  monotonic() + min(.06, budget * .15))
                        # Allow the selected engine to find a shorter proof.
                        # Reserve time for replay when we already have one.
                        budget = (search_deadline - monotonic()) * (.9 if section else 1)
''' + marker)
    marker = '                if recipe and automatic and not team:'
    code = once(code, marker, '''                    if section:
                        from ada_search import _record, cost
                        if not recipe or cost(section) < cost(recipe):
                            recipe = _record(row, None, None, others=[('reuse', 'Extracted theorem', section)])
''' + marker)
    return code


def install(code, once):
    # This hook exists only in the interactive editor. Keep the publication
    # checker independent of automatic search, including section strategies.
    marker = 'def _leo_single_step(A, request, rules, deadline):'
    if marker in code:
        source = Path(__file__).with_name('section_search.py').read_text(encoding='utf-8')
        code = once(code, marker, source + '\n\n' + marker)
        marker = '                    nearby.observations = lambda chosen, sources:'
        code = once(code, marker, '''                    if _SECTIONS and frame.refs.extracted:
                        nearby.sections = frame.refs
''' + marker)
        code = search_dispatch(code, once)
    # A section boundary has no proof row of its own. Walk the steps between
    # events up to the next consumer, including an otherwise empty section's
    # exports present at a child opening. A sibling must never inherit later
    # steps by consulting the parent's final list of results.
    start = code.index('        if arg not in trace.blocks:')
    stop = code.index('        # An undo discards the suffix', start)
    block = code[start:stop]
    code = once(code, block, '        scope = scope_for(arg, start)\n')
    marker = '            parent = arg._parent'
    block = once(block, marker, marker + '''
            if (_SECTIONS and hasattr(parent, '_section_nodes') and parent is not run.base
                    and not hasattr(arg, '_external_picks')):
                scope_for(parent, arg._context.limit)''')
    marker = '    trace._argument_sources = {}'
    code = once(code, marker, marker + '''

    def scope_for(arg, limit):
''' + block + '''
        if _SECTIONS and hasattr(arg, '_section_nodes'):
            if not hasattr(scope, 'section_cursor'):
                scope.section_cursor = 0
                scope.section_premises = set(getattr(trace.blocks.get(arg._parent), 'section_premises', ()))
                scope.external = set(getattr(arg, '_external_picks', ()))
            for k in range(scope.section_cursor, limit):
                note = arg._display_notes.get(k, (None,))[0]
                if isinstance(note, ada._ExtractionNote) and hasattr(note.source, '_section_key'):
                    value = arg._steps[k][1]
                    key = str(note.source._section_key)
                    if note.source in scope.external:
                        key = '@' + key
                    scope.fixed.update(ada.contextTokens(value))
                    scope.publish(value, {key})
            scope.section_cursor = max(scope.section_cursor, limit)
        return scope''')
    marker = '            scope.publish(value, producers)'
    return once(code, marker, marker + '''
        if hasattr(scope, 'section_cursor'):
            scope.section_cursor = max(scope.section_cursor, stop)
            if any(arg._steps[i][0] == 'assumption' for i in range(start, stop)):
                # Every local premise appears in the extracted inference,
                # even when this particular proof did not rely on it.
                if getattr(frame, 'section_level', 0) or arg._parent in trace.blocks:
                    scope.section_premises.update(producers)
            else:
                used.update(scope.section_premises)''')
