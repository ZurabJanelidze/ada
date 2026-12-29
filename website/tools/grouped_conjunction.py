"""Read grouped ∧ only on commands compiled with the new language setting."""

from build_reader import once


def apply(html):
    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)

    # U+FE00 is part of the internal plan, never a new kernel token.
    # Read the switch on every command so a cached prefix, a second root
    # or an imported parent cannot leak its grammar into the next command.
    code = once(code, '    hint_sources = None', '''    hint_sources = None
    grouped_conjunction = False''')
    code = once(code, '            self.hint_sources = parent.hint_sources',
                '''            self.hint_sources = parent.hint_sources
            self.grouped_conjunction = parent.grouped_conjunction''')
    code = once(code, '        source=lines[index]', r'''        source=lines[index]
        grouped_conjunction = '∧\ufe00' in source and not exact
        if grouped_conjunction:
            source = source.replace('∧\ufe00', '∧')
        if frame is not None:
            frame.refs.grouped_conjunction = grouped_conjunction''')
    code = once(code, '                refs = frame.refs\n                before = len(A._steps)',
                '''                refs = frame.refs
                refs.grouped_conjunction = grouped_conjunction
                before = len(A._steps)''')
    # A paragraph discharge reads the local conclusion in the old
    # scope, then checks the full implication in the enclosing one.
    marker = '                    ending, frame = frame, frame.parent'
    code = once(code, marker, marker + """
                    if frame is not None:
                        frame.refs.grouped_conjunction = grouped_conjunction""")
    # All preview paths create a temporary context, including at top level.
    marker = '                    preview = _LineRefs(frame.refs if frame else imported)'
    code = code.replace(marker, marker+'\n                    preview.grouped_conjunction = grouped_conjunction')
    code = once(code, "    scope.template = getattr(refs, 'template', False)",
                """    scope.template = getattr(refs, 'template', False)
    scope.grouped_conjunction = getattr(refs, 'grouped_conjunction', False)""")

    # Only the verification plan needs the selector. Public declaration
    # text and recalled proof steps are the author's unmarked commands.
    code = once(code, 'text=src[i].strip()', r"text=src[i].strip().replace('∧\ufe00', '∧')")
    code = once(code, 'lambda start=header, stop=index+1: lines[start:stop]',
                r"lambda start=header, stop=index+1: [s.replace('∧\ufe00', '∧') for s in lines[start:stop]]")

    # “If we are given” collects its inputs before _first_order normally
    # runs. Read its condition for this analysis so a logical ∧ never
    # introduces a spurious operator, nor a quantified variable a free name.
    marker = '    facts = [v for v in conditions if not ada._isDeclarationToken(v)]'
    code = once(code, marker, marker + """
    if getattr(refs, 'grouped_conjunction', False) and any('∧' in v for v in facts):
        facts = ada.components(_first_order(ada._state(facts), refs))""")

    # A maximal chain at the current level is one pattern. Parentheses
    # have already been translated into arguments, masked by _surface.
    # Named meet operators and other overloaded patterns retain priority.
    marker = "        existing = {op.strip() for op in getattr(refs, 'operators', ())}"
    code = once(code, marker, marker + """
        if (getattr(refs, 'grouped_conjunction', False) and item.count('∧') > 1
                and _fo_operator(_FO_INFIX['∧'].name, refs)):
            surface = _surface(_packed(item, refs, mask=True))
            count = surface.count('∧')
            if count > 1 and not any(op in surface for op in '∨⇒⇔'):
                chain = '[]' + ' ∧ []' * count
                if chain not in refs.names:
                    patterns += (_Pattern(chain),)""")
    marker = '    if token not in _FO_FORMS:\n        return False'
    code = once(code, marker, r"""    if token not in _FO_FORMS:
        return (getattr(refs, 'grouped_conjunction', False) and token not in declared
                and token not in bound and re.fullmatch(r'\[\](?: ∧ \[\]){2,}', token) is not None
                and _fo_operator(_FO_INFIX['∧'].name, refs, bound))""")
    marker = '            left = read(args[0], bound, names, True)'
    code = once(code, marker, """            if refs.grouped_conjunction and '∧' in token:
                # One empty-premise inference, with all the conjuncts as
                # outputs. Each nested conjunction has its own wrapper.
                return ada._state(':' + ''.join(read(x, bound, names, True) for x in args))
""" + marker)
    compile(code, 'ada_editor_engine.py', 'exec')
    return before + tag + code + '</script>' + after
