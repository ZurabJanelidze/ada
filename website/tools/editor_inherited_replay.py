"""Share checked imports and Python modules with the publication worker.

Only the interactive editor needs the per-line display projections.
"""
from build_reader import once


REPLAY = r'''
class _ReplayProjections(list):
    """Optional renderings for the background import pass."""


def _save_editor_replay(snapshot, imports, options, projections):
    """Save display data separately from the checked public scope."""
    replay = _python_theory([], [], [], [], options, imports, imports_only=True)
    if 'pythonImports' in replay:
        snapshot['pythonImports'] = replay['pythonImports']
        if len(projections) != len(imports) or not all(projections):
            return
        # _prepare_import normalizes extension headings and closing QEDs.
        # Record the few changed lines instead of duplicating the source or
        # reparsing each inherited command when reopening a language view.
        edits = [[[i, line] for i, line in enumerate(view['lines']) if line != item['lines'][i]]
                 for item, view in zip(imports, projections)]
        snapshot.update(editorReplay=getattr(ada, '__version__', '53'),
                        languageEdits=edits,
                        languageImports=[item['rows'] for item in projections])


def _restore_editor_replay(snapshot, imports, base, *, modules_only=False):
    """The caller has already matched kernel and source. Never evaluate Python text."""
    bodies = snapshot['pythonImports']
    if not isinstance(bodies, list) or len(bodies) != len(snapshot['scopes']):
        raise ValueError('Incomplete editor replay.')
    # A single branch can introduce several arguments. Each argument has
    # a Python body, whereas the language view groups rows by source file.
    for index in range(len(bodies), 0, -1):
        body = bodies[index-1]
        if _SECTIONS and isinstance(body, str):
            body = _section_replay_header(body, index, base)
        if not isinstance(body, str) or not body.startswith('imported_'+str(index)+' = ada.argument('):
            raise ValueError('Missing Python replay.')
        base._python_import_steps = body.partition('\n')[2]
        base = getattr(base, '_section_source', base._parent)
    # A publication stores the checked modules without private display rows.
    # Only opening the explicit language views needs those extra renderings.
    if modules_only and not any(k in snapshot for k in ('editorReplay', 'languageImports', 'languageEdits')):
        return [None] * len(imports)
    if snapshot.get('publishedStatements'):
        # Public declarations are enough for the imported part of the ADA
        # view. Keep all line addresses, without inventing justifications.
        views = {old: dict(title=item['title'], alias=item['alias'], lines=[], numbers=[], rows=[])
                 for (old, _), item in zip(snapshot['bindings'], imports)}
        for entry in snapshot['entries']:
            alias, _, number = entry['key'].partition('.')
            view = views[alias]
            view['numbers'].append(number)
            view['lines'].append(entry['text'])
            view['rows'].append(dict(kind=entry['kind'], depth=0, status='ok', value=entry['value']))
        return list(views.values())
    if snapshot.get('editorReplay') != getattr(ada, '__version__', '53'):
        raise ValueError('Missing editor replay.')
    groups, edits = snapshot['languageImports'], snapshot['languageEdits']
    if (not isinstance(edits, list) or len(edits) != len(imports)
            or not isinstance(groups, list) or len(groups) != len(imports)):
        raise ValueError('Incomplete editor replay.')
    result = []
    for item, rows, changes in zip(imports, groups, edits):
        if (not isinstance(rows, list) or len(rows) != len(item['lines'])
                or any(not isinstance(row, dict) or 'kind' not in row or 'status' not in row for row in rows)):
            raise ValueError('Missing language rows.')
        lines = item['lines'][:]
        for index, value in changes:
            lines[index] = value
        result.append(dict(title=item['title'], alias=item['alias'], lines=lines,
                           numbers=list(map(str, item['numbers'])), rows=rows))
    return result


'''


def install(html):
    """Apply after language_runtime and kernel_picker in both editor builds."""
    html = once(html, "data.update(seconds=0, searchLines=[], snapshot=None)",
                "data.update(seconds=0, searchLines=[])")
    marker = "        cache.capture_imports=data.get('captureImports',False)"
    html = once(html, marker, marker + """
        cache.prepare_replay=cache.capture_imports and data['id'] in ('inherit-prepare','inherit-check')
        cache.requested_replay=bool(data.get('pythonReplay'))""")

    tag = '<script id="language-source" type="text/plain">'
    before, tail = html.split(tag)
    code, after = tail.split('</script>', 1)
    marker = 'def _python_theory(records, numbers, strict, visible, options, imports, *, preview=None):'
    code = once(code, marker, REPLAY + marker.replace('preview=None', 'preview=None, imports_only=False'))
    code = once(code, "if preview is None and not any(r['status']=='ok' for r in strict):",
                "if not imports_only and preview is None and not any(r['status']=='ok' for r in strict):")
    marker = '        for index, (item, arg) in enumerate(zip(sources, reversed(chain)), 1):'
    code = once(code, marker, '        bodies = []\n' + marker)
    code = once(code, """            argument(name, arg, parent, item['title'])
            record(arg)
            parent = name""", r"""            # Rebuild the header in case this child renamed its last parent.
            first = len(code)
            argument(name, arg, parent, item['title'])
            if getattr(arg, '_restored_import', False):
                if arg._python_import_steps:
                    code.append(arg._python_import_steps)
            else:
                record(arg)
            if imports_only:
                bodies.append('\n'.join(code[first:]))
            parent = name
        if imports_only:
            return dict(pythonImports=bodies)""")

    # Collect display rows in the same pass, without putting the bootstrap
    # into the language worker's early-return path. An unavailable rendering
    # must never affect whether the imported argument checks.
    code = once(code, """        language_imports.append(dict(title=item['title'], alias=item['alias'], lines=src,
                                     numbers=numbers, rows=_language_rows(records, rows, rows)))""",
                """        try:
            view = dict(title=item['title'], alias=item['alias'], lines=src,
                        numbers=numbers, rows=_language_rows(records, rows, rows))
        except Exception:
            if not isinstance(language_imports, _ReplayProjections):
                raise
            view = None
        language_imports.append(view)""")
    marker = "            data = _restore_import_context(snapshot, B, imports[:start])"
    code = once(code, marker, marker + """
            if language_imports is not None:
                language_imports.extend(_restore_editor_replay(snapshot, imports[:start], data['options']['base'],
                                        modules_only=isinstance(language_imports, _ReplayProjections)))""")
    code = once(code, 'return _prepare_document(boolean, imports, seconds, report, import_progress)',
                'return _prepare_document(boolean, imports, seconds, report, import_progress, language_imports=language_imports)')
    marker = "                capture=getattr(self,'capture_imports',False)"
    code = once(code, marker, marker + """
                projections=getattr(self,'language_imports',None)
                if projections is None and (getattr(self,'prepare_replay',False) or getattr(self,'requested_replay',False)):
                    projections=_ReplayProjections()""")
    code = once(code, "language_imports=getattr(self,'language_imports',None))", 'language_imports=projections)')
    marker = '                        self.captured_imports=None\n                self.run=_Run(self.options)'
    code = once(code, marker, """                        self.captured_imports=None
                    if self.captured_imports and getattr(self,'prepare_replay',False):
                        try:
                            _save_editor_replay(self.captured_imports,imports,self.options,projections)
                        except Exception:
                            pass  # The checked scope remains usable without either view.
                self.run=_Run(self.options)""")
    code = once(code, "if getattr(self, 'export_python', True) and not self.reused_imports:",
                "if getattr(self, 'export_python', True) and (not self.reused_imports or getattr(self, 'requested_replay', False)):")
    compile(code, 'ada_editor_engine.py', 'exec')
    html = before + tag + code + '</script>' + after

    # Keep large Python renderings out of ordinary proof-search responses.
    # An explicit export needs its own complete replay even on a UI cache hit.
    html = once(html, 'const memory=proofMemory().versions,hit=memory.get(key);',
                'const memory=proofMemory().versions,hit=!running.pythonReplay&&memory.get(key);')
    html = once(html, 'if(done.pythonReplay&&!m.partial&&!m.reusedImports)exportPython()',
                'if(done.pythonReplay&&!m.partial)exportPython()')
    return once(html, 'if((lastResult?.response.partial||lastResult?.response.reusedImports)&&!running&&!queued){',
                """const response=lastResult?.response;
 if((response?.partial||response?.reusedImports&&!response.pythonTheory&&!response.pythonTheoryError)&&!running&&!queued){""")
