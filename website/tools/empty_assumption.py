"""Compile v63 empty blocks in the checker, never in the typing loop."""


def install(html, once):
    # The interactive runtime is shared by all kernels. The archived v62
    # publication checker is still built without this adapter.
    # Capital Truth switched to the zero-premise, zero-output inference.
    # Preserve the lower-case identity abbreviation and earlier kernels'
    # existential abbreviation. Declared names still win in _is_truth.
    html = once(html, "def _truth(refs):", """
_EXPLICIT_EMPTY = hasattr(ada.argument, '_has_assumption_block')


def _truth(refs):
    if _EXPLICIT_EMPTY:
        return ada.exp(':')""")
    html = once(html, """    if (not left and len(right) == 1 and ada.isVar(right[0])
            and right[0] not in fixed and _is_truth('Truth', refs)):
        return 'Truth'""", """    if not left and _is_truth('Truth', refs):
        if _EXPLICIT_EMPTY:
            if not right:
                return 'Truth'
        elif len(right) == 1 and ada.isVar(right[0]) and right[0] not in fixed:
            return 'Truth'""")
    flag = "_APPLY_CHILD = getattr(ada, '_apply_child', None)"
    html = once(html, flag, flag + '''


def _can_apply_closure(child):
    # A proof which directly returns [:A] has not discharged anything.
    # Only a real outer discharge can be removed by conclude(..., apply=True).
    return _APPLY_CHILD is not None and (not _EXPLICIT_EMPTY or child._has_assumption_block())
''')
    html = once(html, "if _APPLY_CHILD is None or not value.startswith('[:'):",
                "if not value.startswith('[:') or not _can_apply_closure(ending.arg):")
    for parent, child in [('A', 'proof'), ('trial', 'child')]:
        call = f'{parent}.conclude({child}, apply=True) if '
        html = once(html, call + '_APPLY_CHILD is not None', call + f'_can_apply_closure({child})')

    # Draft checking can carry a provisional discharge without a checked
    # child transcript. There is no proof for Leo to write in that case.
    marker = '            # Actual names, not their shortened spellings, index all'
    html = once(html, marker, """            if _APPLY_CHILD is not None and call is _APPLY_CHILD and not child:
                raise ValueError('A checked subargument is needed to write this proof.')
""" + marker)

    # Only the complete instruction is special. In particular, 'Let nothing
    # be arbitrary' and raw '[nothing]' still spell ordinary names. Keep
    # the step in the checked argument but supply no evidence or reference.
    marker = "                elif kind in ('assume', 'axiom', 'definition'):"
    html = once(html, marker, r"""                elif (_EXPLICIT_EMPTY and not exact and kind in ('assume', 'conclude')
                      and re.fullmatch(kind + r'\s+nothing', source.strip(), re.I)):
                    if kind == 'assume':
                        A.assume(ada.N)
                        row['emptyAssumption'] = True
                    else:
                        A.conclude(ada.N)
                        row['emptyConclusion'] = True
                    row.update(status='ok', trace=trace.getvalue().strip())
                    continue
""" + marker)
    # A direct argument may finish with a deliberate zero-output step.
    # Keep the checked transcript and leave claims and references untouched.
    # Never let a missing conclusion or a stated discharge take this path.
    marker = """                    if not value:
                        command = 'Theorem' if ending.theory else 'Conclude'"""
    html = once(html, marker, """                    if (not value and _EXPLICIT_EMPTY and not body and A._steps
                            and A._steps[-1] == ('conclusion', ada.N)):
                        if frame is not None:
                            if ((ending.proving and ending.proving != frame.proving)
                                    or _linked_conclusion(frame, ending, lines, numbers, index,
                                                          scopes.table[rows[ending.header]['scope']])):
                                raise ValueError('An empty conclusion cannot establish a theorem.')
                            frame.arg.conclude(A)
                            rows[ending.header].update(status='ok', message='', value='')
                        row.update(status='ok', trace=trace.getvalue().strip())
                        continue
""" + marker)
    # Only a genuinely empty QED has no public evidence. Check this
    # discharge, even if the manuscript ends with a value-less proof link.
    marker = "            start = ending.arg._context.limit"
    html = once(html, marker, """            if not run.rows[index]['value']:
                continue
""" + marker)
    # A recipe represents an empty conclusion as a zero-width citation.
    # restate('') alone deliberately adds no line to the kernel transcript.
    html = once(html, "                block.restate(ada.exp(op[1]))",
                """                if _EXPLICIT_EMPTY and not op[1]:
                    block.conclude(ada.N)
                else:
                    block.restate(ada.exp(op[1]))""")
    # The Python archive grammar reserves ada.N for omitted substitution
    # inputs. Use its ordinary statement literal here, including ''.
    html = once(html, "line = parent + '.assume(' + literal(premise) + ')'",
                "line = parent + '.assume(' + repr(str(premise)) + ')'")
    return once(html, "                line = parent + '.restate(' + literal(statement) + ')'",
                """                if _EXPLICIT_EMPTY and statement == ada.N:
                    line = parent + ".conclude('')"
                else:
                    line = parent + '.restate(' + literal(statement) + ')'""")
