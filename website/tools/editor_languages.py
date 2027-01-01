"""Read-only projections of editor commands in an isolated, search-free worker.

Use the same checking plan as the editor. Keep this adapter out of the
publication checker, the Python archive and the editable manuscript.
"""
from build_reader import once


RUNTIME = r'''
def _compact_language_rows(records, checked, rows):
    """Shorten only the finished source. Keep each application's incoming scope."""
    scopes = {}
    def scope(names):
        if id(names) not in scopes:
            scopes[id(names)] = ada.ProofSource(names)
        return scopes[id(names)]

    changes = []
    for rec, strict, line in zip(records, checked, rows):
        if line.get('gap') or not strict.get('value'):
            continue
        # A failed presentation pass can leave one checked line without a
        # spelling map. Do not compact its neighbours in isolation.
        if not rec or '_source_names' not in strict:
            return
        prior, current = strict['_source_names']
        # Only automatically generated expressions receive new binders.
        # Authored notation, including deliberate primes, stays literal.
        generated = line['kind'] in ('proof', 'qed', 'compute', 'prove') or 'rule' in line
        source = scope(current).expression(line['value'], hint=strict.get('displayValue'),
                                           simplify=generated)
        update = dict(value=str(source))
        if 'rule' in line:
            argument, _, stop, _, _ = rec
            note = argument._display_notes[stop-1][0]
            rule, inputs = scope(prior).application(note)
            update.update(rule=str(rule), inputs=[str(t)+' ← '+str(v) for t, v in inputs])
        changes.append((line, update))
    # If a spelling is ambiguous, never mix a shortened declaration with
    # an original use further down. All raw rows are still available.
    for line, update in changes:
        line.update(update)


def _language_rows(records, checked, visible, *, fitch=False):
    """One expression for every raw command, including implicit discharges."""
    result = []
    depth = 0
    for rec, strict, shown in zip(records, checked, visible):
        kind = strict['kind']
        line = dict(kind=kind, status=strict['status'])
        # Use the same binders as the Python replay. A draft pass can choose
        # different fresh names, or be the only pass able to read a target.
        line['value'] = next((r[key] for r in (strict, shown)
                              for key in ('value', 'targetValue', 'preview', 'requestedExpression')
                              if r.get(key)), '')
        for field in ('resultKind', 'uses', 'target', 'provedBy', 'dependencies',
                      'emptyAssumption', 'emptyConclusion', 'argumentClosure', 'closureApplied',
                      'pending', 'provisional', 'message', 'ignoredProse'):
            value = strict.get(field) or shown.get(field)
            if value:
                line[field] = value
        # A reopened Fitch proof gets the same inferred inputs and search
        # transcript as a live check. Never start a search for missing rows.
        if fitch and kind == 'assume':
            extra = ('displayValue', 'factParts')
        elif fitch and kind == 'conclude':
            extra = ('directCitation',)
        elif fitch and kind in ('compute', 'prove'):
            extra = ('displayValue', 'trace', 'commands', 'sourceSteps', 'proofLines', 'pythonProof',
                     'proofReadings', 'proofNumbersByStep', 'proofMode', 'proofOrigin', 'directCitation', 'fromDischarge', 'hintRefs')
        else:
            extra = ()
        for field in extra:
            value = strict.get(field) or shown.get(field)
            if value:
                line[field] = value
        if any(r['status'] not in ('ok', 'idle', 'note') or r.get('pending')
               or r.get('dependencies') or r.get('provisional') or r.get('borrowed')
               for r in (strict, shown)):
            line['gap'] = True
            if not line.get('message'):
                line['message'] = ('Expression preview.' if line['status']=='preview'
                                   else 'This line still needs verification.')
        if rec:
            argument, start, stop, frame, ending = rec
            # The event holds the frame *after* the command. Thus a QED
            # belongs to its parent, even when an earlier proof was left open.
            depth = 0
            while frame is not None:
                if frame.parent or (not frame.theory and frame.header is not None):
                    depth += 1
                frame = frame.parent
            if argument is not None and stop > start and not line.get('gap'):
                note, child = argument._display_notes.get(stop-1, (None, None))
                if line.get('emptyConclusion'):
                    if int(ada.__version__) >= 64:
                        line['citation'] = True
                elif not line.get('argumentClosure') and (note is ada._restatement or
                        isinstance(note, ada._ApplicationNote) and note.citation):
                    line['citation'] = True
                elif isinstance(note, ada._ApplicationNote):
                    nodes = ada._parsedExpression(note.rule)
                    line['rule'] = str(note.rule)
                    line['inputs'] = [str(nodes[j].token)+' ← '+str(value)
                                      for (j, _), value in zip(note.positions, note.values) if value != ada.N]
        line['depth'] = max(0, depth - int(kind in ('proof', 'argument')))
        result.append(line)
    # Only v54 projects a compact copy. v55 already records the short names.
    if getattr(ada, '__version__', None)=='54':
        try:
            _compact_language_rows(records, checked, result)
        except (ValueError, TypeError, KeyError, IndexError, RecursionError):
            pass
    return result


def _language_view(run, numbers, checked, visible, options, imports, inherited):
    records = [getattr(step, 'event', None) for step in run.log]
    rows = _language_rows(records, checked, visible, fitch=True)
    replay = _python_theory(records, numbers, checked, visible, options, imports)
    if 'pythonTheoryError' in replay:
        # Do not grant evidence to an unfinished line. Show commands for
        # independent checked lines, and comments where the evidence stops.
        draft = _python_theory(records, numbers, checked, visible, options, imports, preview=rows)
        replay['pythonTheory'] = draft.get('pythonTheory', '')
    return dict(rows=rows, languageImports=inherited, **replay)
'''


def language_runtime(html):
    """Run after the ordinary editor patches so no other bundle changes."""
    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)
    # Only the editor knows which citation was being resolved. Keep the
    # number attached to its reference so the view can hide implicit inputs
    # in both the failed citation and the last available part.
    code = once(code, "    value = ada.select(value, int(position)) if position else value",
                """    if position:
        try:
            value = ada.select(value, int(position))
        except ValueError:
            if not ada.isSta(value):
                raise
            count = len(ada.components(value))
            ref = '@' + str(key)
            if count > 1:
                detail = f'The last available part is {ref}#{count}.'
            elif count == 1:
                detail = f'{ref} has only one part.'
            else:
                detail = f'{ref} has no numbered parts.'
            raise ValueError(f'{ref}#{position} asks for a part that does not exist. {detail} '
                             f'To cite the whole statement, use {ref} without a part number.') from None""")
    before = once(before, "        cache.inspect_expression=data['id']=='expression'",
                  """        cache.inspect_expression=data['id'] in ('expression','languages')
        if data['id']=='languages':
            # Recipes, when present, replay as real checked steps. A missing
            # or stale recipe must never start a new proof search in a view.
            data.update(seconds=0, searchLines=[], snapshot=None)
            if cache.run is None:
                cache.language_imports=[]""")
    before = once(before, "        prev=_session['result']", """        if data['id']=='languages':
            return json.dumps(output, ensure_ascii=True)
        prev=_session['result']""")
    code = once(code, "            result = dict(rows=rows,scopes=scopes,origins=options['origins'],entries=self.entries)",
                """            if getattr(self, 'language_imports', None) is not None:
                return _language_view(run, numbers, audit, rows, options, imports, self.language_imports)
            result = dict(rows=rows,scopes=scopes,origins=options['origins'],entries=self.entries)""")

    # _TokenScopes never modifies a spelling map after appending it. Retain
    # references only inside the private translation worker, never in a
    # normal check, a proof recipe, or a saved manuscript.
    code = once(code, 'restored=None, proof_progress=None):',
                'restored=None, proof_progress=None, source_names=False):')
    code = once(code, "proof_progress=getattr(self,'proof_progress',None))",
                """proof_progress=getattr(self,'proof_progress',None),
                                      source_names=getattr(self,'language_imports',None) is not None)""")
    marker = '                    _present_step(row,scopes,prior_slot,A,before,ending,rows,body)'
    code = once(code, marker, marker + """
                    if source_names and getattr(ada, '__version__', None)=='54':
                        row['_source_names'] = (scopes.shown[prior_slot], scopes.shown[row['scope']])
                        if ending is not None and ending.parent is not None and row['status']=='ok':
                            rows[ending.header]['_source_names'] = row['_source_names']
                            if row.get('provedDefinition'):
                                # The deferred claim gets its exact value at
                                # QED, when its new name first enters scope.
                                heading['_source_names'] = row['_source_names']""")

    # Retain only the small display records on this path. The usual import
    # pass still exports public information alone, without inner proofs.
    code = once(code, "import_progress=None, snapshot=None, seed=None):",
                "import_progress=None, snapshot=None, seed=None, language_imports=None):")
    code = once(code, "getattr(self,'import_progress',None),getattr(self,'import_snapshot',None))",
                """getattr(self,'import_progress',None),getattr(self,'import_snapshot',None),
                                       language_imports=getattr(self,'language_imports',None))""")
    code = once(code, "report, history, progress=None):\n    \"\"\"Export only a clean strict frame",
                "report, history, progress=None, language_imports=None):\n    \"\"\"Export only a clean strict frame")
    code = once(code, "            rows, frame = _verify_import(src, item, base, B, refs, named, origins, seconds, report, history, progress)",
                """            rows, frame = _verify_import(src, item, base, B, refs, named, origins, seconds, report, history,
                                         progress, language_imports)""")
    code = once(code, "    rows, _, frame = _run_lines(src, numbers, history=trial, proof_progress=progress, **options)",
                """    records = [None]*len(src) if language_imports is not None else None
    rows, _, frame = _run_lines(src, numbers, history=trial, proof_progress=progress, records=records,
                                source_names=records is not None, **options)""")
    code = once(code, "                                              history=trial, **options)\n                rows = [None]*len(order)",
                """                                              history=trial, records=moved_records,
                                              source_names=records is not None, **options)
                if records is not None:
                    for k, event in zip(order, moved_records):
                        records[k] = event
                rows = [None]*len(order)""")
    code = once(code, "                replay, _, frame = _run_lines([src[k] for k in order]",
                """                moved_records = [None]*len(order) if records is not None else None
                replay, _, frame = _run_lines([src[k] for k in order]""")
    code = once(code, "    history.update(trial)\n    return rows, frame",
                """    if language_imports is not None:
        language_imports.append(dict(title=item['title'], alias=item['alias'], lines=src,
                                     numbers=numbers, rows=_language_rows(records, rows, rows)))
    history.update(trial)
    return rows, frame""")

    # The normal export remains all-or-nothing. Only the private worker can
    # request a command preview. Its gaps are comments, never assumptions.
    code = once(code, 'def _python_theory(records, numbers, strict, visible, options, imports):',
                'def _python_theory(records, numbers, strict, visible, options, imports, *, preview=None):')
    code = once(code, '    for n, checked, shown in zip(numbers, strict, visible):\n        for r in (checked, shown):',
                """    for n, checked, shown in zip(numbers, strict, visible):
        if preview is not None:
            break
        for r in (checked, shown):""")
    code = once(code, "    if not any(r['status']=='ok' for r in strict):",
                "    if preview is None and not any(r['status']=='ok' for r in strict):")
    code = once(code, "        for n, row, rec in zip(numbers, strict, records):",
                "        for index, (n, row, rec) in enumerate(zip(numbers, strict, records)):")
    code = once(code, """            code.extend(['', '# @'+n])
            if kind=='prooflink':""",
                """            code.extend(['', '# @'+n])
            if preview is not None and preview[index].get('gap'):
                item = preview[index]
                detail = item['message'] + ' ' + item['value']
                code.append('# ' + ' '.join(detail.split()))
                # Preserve an opening command so the accepted steps in
                # this unfinished argument still refer to their own parent.
                if kind!='proof' or not rec or not rec[3] or rec[3].header!=index:
                    continue
            if kind=='prooflink':""")
    code = once(code, "        if targets:\n            return unavailable('A deferred claim",
                "        if targets and preview is None:\n            return unavailable('A deferred claim")
    return before + tag + code + '\n' + RUNTIME + '\n</script>' + after
