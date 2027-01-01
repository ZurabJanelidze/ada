"""Connect v65 scopes to the manuscript interpreter, verifier and Python replay."""
from pathlib import Path


def install(code, once):
    def change(old, new):
        nonlocal code
        code = once(code, old, new)

    marker = 'def _run_lines(lines, numbers, base, B, imported, named, origins, seconds, report, expand,'
    change(marker, Path(__file__).with_name('section_runtime.py').read_text() + '\n\n' + marker)
    marker = '        self.closed_arguments = {}'
    change(marker, marker + """
        self.extracted = dict(getattr(parent, 'extracted', {}))""")
    marker = '        self.grow(f.refs, f.borrowed, f.first_use, f.refs.closed_arguments)'
    change(marker, marker + '\n        self.grow(f.refs.extracted)')
    marker = '                    frame.refs.update(imported)\n                    frame.refs.aliases = getattr(imported, \'aliases\', None)\n                    frame.label = body'
    change(marker, marker + """
                    frame.refs.extracted.update(getattr(imported, 'extracted', {}))""")
    marker = "                ref = refs[key] = frame.refs[loc]"
    change(marker, marker + """
                if loc in frame.refs.extracted:
                    refs.extracted[key] = frame.refs.extracted[loc]""")
    marker = "                entries.append(entry)"
    change(marker, """                if key in refs.extracted:
                    entry['extractionDepth'] = refs.extracted[key]
                entries.append(entry)""")
    marker = "        history['public-kind', key] = entry['kind']"
    change(marker, marker + """
        if _SECTIONS and entry.get('extractionDepth'):
            refs.extracted[key] = entry['extractionDepth']""")
    marker = '        return _explicit_conclusion(A, body, refs, B, named, annotation)\n    except ValueError:'
    change(marker, marker + """
        if _SECTIONS and refs.extracted:
            result = _apply_section_result(A, body, refs, B, named, annotation)
            if result is not None:
                return result""")
    # Parse a scope as a command in the reader, strict checker and import pass.
    marker = "    if text.startswith(('#', '//')):"
    change(marker, """    heading = _SECTION_COMMAND.fullmatch(text)
    if heading:
        return heading[1].lower(), heading[2] or ''
    external = _EXTRACT_FROM.fullmatch(text)
    if external:
        return 'extract from theory', external[1]
""" + marker)
    marker = '        kind, body = _parse(source)\n        deduce = kind == \'deduce\''
    change(marker, marker + '''
        section_mark = kind in _SECTION_LEVELS
        external = kind == 'extract from theory'
        named_root = kind == 'theory' and body.startswith('!named ')
        if named_root:
            body = body[7:].strip()''')
    marker = """        if kind in ('blank', 'comment'):
            continue
        # Keep fast batches"""
    change(marker, '''        if kind in ('blank', 'comment'):
            continue
        if (section_mark or named_root or external) and not _SECTIONS:
            row.update(status='error', message='Named section arguments require ADA kernel 65.')
            continue
        if section_mark or external:
            try:
                with redirect_stdout(io.StringIO()):
                    if section_mark:
                        frame = _section_event(frame, kind, body, index, base, boundary, resume, scopes)
                    else:
                        if (not hasattr(frame, 'exports') or frame.parent or frame.arg._steps
                                or frame.arg._parent is not base
                                or any(r['kind'] not in ('blank','comment') for r in rows[frame.header+1:index])):
                            raise ValueError('Put Extract from Theory immediately after a named theory heading.')
                        if boundary and base is not None and base._parent is not None:
                            for ancestor in (base, base._parent):
                                boundary.grow(ancestor._lines)
                                boundary.attr(ancestor, '_lineNo')
                        _section_external(frame, body, base, imported, history, scopes)
                row.update(status='ok', scope=scopes.current)
            except (ValueError, KeyError, TypeError, IndexError) as exc:
                if frame:
                    frame.bad = True
                row.update(status='error', message=str(exc))
            continue
        # Keep fast batches''')
    marker = """                if kind in ('argument', 'theory'):
                    if frame and frame.parent:"""
    change(marker, """                if kind in ('argument', 'theory') or kind == 'qed' and getattr(frame, 'section_level', 0):
                    while getattr(frame, 'section_level', 0):
                        if boundary:
                            boundary.block(resume, frame.parent, 'qed')
                        frame = _section_leave(frame)
                    scopes.after(frame)
                if kind in ('argument', 'theory'):
                    if frame and frame.parent:""")
    marker = '                    roots[number] = frame'
    change(marker, marker + '''
                    if named_root:
                        if not body or any(f is not frame and getattr(f, 'label', '') == body for f in roots.values()):
                            raise ValueError('Give each theory a distinct name.')
                        _section_frame(frame)''')
    marker = '                    frame._token_cursor = (parent._token_cursor[0], 0, 0)'
    change(marker, '''                    if hasattr(frame, 'exports'):
                        _section_frame(frame)
                        _section_siblings(frame, roots)
''' + marker)
    # A theorem is exportable only once its proof has been accepted. Draft
    # copies stay private, even when a later section has the same spelling.
    marker = '            frame.refs[key] = claim\n            # A later proof'
    change(marker, '''            frame.refs[key] = claim
            _section_remember(frame, key, claim)
            # A later proof''')
    marker = '                        frame.refs[loc] = value'
    change(marker, marker + '''
                        if not ending.proving and not loc.endswith('.0.0'):
                            _section_remember(frame, loc, value)
                        elif naming:
                            _section_remember(frame, key, value)''')
    marker = '                    frame.refs[number] = value\n                row.update(status='
    change(marker, '''                    frame.refs[number] = value
                    if kind in ('theorem','conclude','compute','prove','introduce') and not row.get('staged'):
                        _section_remember(frame, number, value)
                row.update(status=''')
    marker = '    ada.notebook(printing=False)\n    # Let the popup distinguish'
    change(marker, '''    if getattr(frame, 'section_level', 0) and start_index < len(rows):
        try:
            with redirect_stdout(io.StringIO()):
                while getattr(frame, 'section_level', 0):
                    if boundary:
                        boundary.implicit_close = True
                        boundary.block(resume, frame.parent, 'qed')
                    frame = _section_leave(frame)
                    scopes.after(frame)
        except (TypeError, ValueError, IndexError, KeyError) as exc:
            rows[-1].update(status='error', message=str(exc))
    ada.notebook(printing=False)
    # Let the popup distinguish''')
    # On append, undo the final line's implicit section closures first.
    change('            self.reused=start', '''            if (start and len(lines)>start and start==len(run.log)
                    and getattr(run.log[-1], 'implicit_close', False)):
                start -= 1
            self.reused=start''')
    # The scoped branch always uses the strict pass. In particular searching
    # an open theorem must never see its own provisional declaration.
    change("    if any(r.get('targetValue') for r in rows):",
           "    if not _named_plan(lines) and any(r.get('targetValue') for r in rows):")
    change('            if fork is not None:', '''            if _named_plan(lines):
                fork = None
            if fork is not None:''')
    change('        super().__init__((n, r[\'targetValue\']) for n, r in zip(numbers, audit) if r.get(\'targetValue\'))',
           """        super().__init__((n, r['targetValue']) for n, r in zip(numbers, audit) if r.get('targetValue') and not _named_plan(lines))""")
    change('        self.grow(a._steps,a._lines,a._transcript_parts,a._witness_tokens,a._display_notes)',
           '''        self.grow(a._steps,a._lines,a._transcript_parts,a._witness_tokens,a._display_notes)
        if _SECTIONS:
            self.grow(a._assumption_lines)
            if hasattr(f, 'exports'):
                self.grow(f.exports, a._section_nodes)''')
    change("        arg._steps.append((kind, ada.exp(statement)))", """        arg._steps.append((kind, ada.exp(statement)))
        if _SECTIONS and kind == 'assumption':
            arg._assumption_lines.append(ada.exp(statement))""")
    marker = '    options = dict(base=base,B=B,imported=refs,named=named,origins=origins,history=history,imported_names=imported_names)'
    change(marker, """    if _SECTIONS and base is not None and imports:
        base._section_alias = imports[-1]['alias']
""" + marker)
    if "if (not frame or frame.parent is None)" in code:
        change("                if (not frame or frame.parent is None) and kind in ('theorem', 'conclude'):",
           "                if (not frame or frame.parent is None or frame.theory) and kind in ('theorem', 'conclude'):")
    change("                        if frame.parent is not None:\n                            raise ValueError('A definition claim belongs outside its proof.')",
           "                        if frame.parent is not None and not frame.theory:\n                            raise ValueError('A definition claim belongs outside its proof.')")
    change('_introduce(A, body, refs, row, theorem=frame.parent is None)',
           '_introduce(A, body, refs, row, theorem=frame.parent is None or frame.theory)')
    change('        if frame.parent is not None or arg is None or stop <= start:',
           '        if (frame.parent is not None and not frame.theory) or arg is None or stop <= start:')
    change('        if kind == \'assumption\' or isinstance(call, ada._Introduction):',
           '''        if _SECTIONS and isinstance(call, ada._ExtractionNote):
            return {call.source._section_key} if hasattr(call.source, '_section_key') else set()
        if kind == 'assumption' or isinstance(call, ada._Introduction):''')
    if "_linked_conclusion(frame, ending" in code:
        change("    if frame.parent is not None or ending.header is None or lines[ending.header] != 'Proof':",
               "    if (frame.parent is not None and not frame.theory) or ending.header is None or lines[ending.header] != 'Proof':")
    return python_replay(import_scopes(code, once), once)


def import_scopes(code, once):
    # The archive order includes cited siblings. Logical parentage skips
    # the cited source both in a fresh check and after snapshot restoration.
    marker = "        aliases = {item['alias'] for item in imports[:start]}"
    code = once(code, marker, marker + """
        if _SECTIONS and base is not None and start:
            base._section_alias = imports[start-1]['alias']""")
    marker = '            # A branch contributes its full lineage, once and in order.'
    code = once(code, marker, """            if _SECTIONS:
                frame.arg._section_alias = alias
                if hasattr(frame.arg, '_section_source'):
                    _section_public_context(base, frame, refs, entries, origins, named, imported_names)
                    base = frame.arg._parent
""" + marker)
    code = once(code, '        scopes.append(_dump_import_scope(arg))\n        arg = arg._parent',
                """        scopes.append(_dump_import_scope(arg))
        if hasattr(arg, '_section_source'):
            scopes[-1]['extractsPrevious'] = True
        arg = getattr(arg, '_section_source', arg._parent)""")
    marker = 'def _restore_import_scope(scope, parent):'
    code = once(code, marker, marker + """
    source = parent if _SECTIONS and scope.get('extractsPrevious') else None
    if source is not None:
        parent = source._parent if source._parent is not None else ada.argument()""")
    code = once(code, '    arg._restored_import = True', """    arg._restored_import = True
    if source is not None:
        arg._section_source = source""")
    code = once(code, '            chain.append(base)\n            base = base._parent',
                "            chain.append(base)\n            base = getattr(base, '_section_source', base._parent)")
    marker = '        for index, (item, arg) in enumerate(zip(sources, reversed(chain)), 1):'
    code = once(code, marker, """        # The first module needs an explicit empty owner only when a
        # receiver extracts from that root. Keep ordinary archives unchanged.
        common = False
        if _SECTIONS and chain:
            records = tuple(records)  # the incremental editor supplies an iterator
            def from_root(arg):
                return getattr(arg, '_section_source', None) is chain[-1]
            common = any(map(from_root, chain)) or any(
                from_root(getattr(rec[3], 'arg', None))
                for row, rec in zip(strict, records) if row['kind'] == 'theory' and rec)
""" + marker)
    marker = '    def argument(name, arg, origin, title):'
    code = once(code, marker, marker + """
        # Each Python module has independent temporary names. A cached
        # module can arrive without the proof objects that generated it.
        if name.startswith('imported_') or name == 'theory':
            proof_names.pop('section_serial', None)
        if name == 'imported_1' and common:
            code.append('common = ada.argument()')
            origin = 'common'
        if hasattr(arg, '_section_source'):
            origin = 'common' if common and arg._parent not in labels else labels[arg._parent]
            code.extend(getattr(arg, '_section_preamble', ()))
            for pos, proof in enumerate(getattr(arg, '_external_picks', ()), 1):
                pick = 'proof_0_' + str(pos)
                proof_names[id(proof._steps)] = pick
                code.append(pick + ' = ada.argument(' + labels[arg._section_source] + ')')
                code.append(pick + '.restate(' + repr(str(proof._conclusion)) + ')')
                code.append(pick + '.end()')
""")
    return code


def python_replay(code, once):
    # The ordinary serializer already walks proof children. Section arguments
    # and completed selectors are additional children *between* deductions.
    # Emit them at their original opening offsets, not at first use.
    marker = '''        for i in range(begin, end):
            kind, statement = steps[i]'''
    code = once(code, marker, '''        owner_arg = A if steps is A._steps else (children or {}).get(id(steps))
        nested = {}
        if target and _SECTIONS and getattr(owner_arg, '_section_nodes', None):
            for node in owner_arg._section_nodes:
                nested.setdefault(node._context.limit, []).append(node)
        for i in range(begin, end + 1):
            for node in nested.get(i, ()):
                serial += 1
                child_name = 'p' + str(serial)
                children[id(node._steps)] = node
                proof_names[id(node._steps)] = child_name
                code.append(child_name + ' = ada.argument(' + parent + ')')
                emit(child_name, node._steps, node._display_notes, 0, len(node._steps))
                code.append(child_name + ('.end()' if hasattr(node, '_section_key') else ".end('')"))
            if i == end:
                break
            kind, statement = steps[i]''')
    code = once(code, '    serial = 0\n    if proof_names is None:',
                """    serial = proof_names.get('section_serial', 0) if proof_names else 0
    if proof_names is None:""")
    marker = "    emit(target or 'A', A._steps, A._display_notes, start, len(A._steps) if stop is None else stop)"
    code = once(code, marker, marker + """
    if _SECTIONS and hasattr(A, '_section_nodes'):
        proof_names['section_serial'] = serial""")
    marker = '            elif isinstance(call, _REWRITE_NOTE):\n                line = call.python(parent, proof_names)'
    code = once(code, marker, """            elif _SECTIONS and isinstance(call, ada._ExtractionNote):
                source = proof_names[id(call.source._steps)]
                line = parent + '.rewrite(ada.close(' + source + '))'
""" + marker)
    # A named root uses one recursive replay including every checked section.
    # The recorded argument holds the exact pins even after a subsequent
    # Inherit command has replaced the initially empty root.
    marker = "            if row['status']=='idle':\n                continue\n            n = str(n)"
    return once(code, marker, """            if row['status']=='idle':
                continue
            if _SECTIONS:
                if row['kind'] in ('argument', 'theory'):
                    scoped_root = rec and rec[3] if row['kind'] == 'theory' else None
                    if hasattr(scoped_root, 'exports'):
                        arg = scoped_root.arg
                        name = 'theory' if not roots else 'theory_'+str(len(roots)+1)
                        roots.append(name)
                        code.extend(['', '# @' + str(n)])
                        argument(name, arg, labels.get(arg._parent, parent), scoped_root.label)
                        record(arg)
                        if arg._closed:
                            selection = arg._closing_selection
                            code.append(name + '.end(' + (repr(str(selection)) if selection is not None else '') + ')')
                if hasattr(scoped_root, 'exports'):
                    continue
            n = str(n)""").replace("    proof_names = {}\n\n    def argument(name, arg, origin, title):",
                                    "    proof_names = {}\n    scoped_root = None\n\n    def argument(name, arg, origin, title):")
