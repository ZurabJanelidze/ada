"""Build the editor and private workspace confirmation path, leaving historical checkers intact."""
from pathlib import Path
from build_reader import once
from build_checker import VERIFY
from build_python_export import REPORT

HERE = Path(__file__).parent


def install(html, *, standalone=False):
    # A closed subargument with only assumptions and a selected conclusion
    # can have no display notes. Resolve it by its exact parent and boundary,
    # just as _python_steps does, so abbreviated searches remain replayable.
    html = once(html, """            call, child = notes.get(i, (None, None))
            if kind == 'assumption':
                op = ['assume', str(value)]
            elif child:
                nested, local = child
                if children is None:
                    blocks = ada._Exp.values() if A._pending is None else (item[2] for item in A._pending)
                    children = {id(a._steps): a for a in blocks
                                if isinstance(a, ada.argument) and a._closed}
                block = children.get(id(local))""", """            call, child = notes.get(i, (None, None))
            if child or (kind == 'conclusion' and not call):
                if children is None:
                    blocks = ada._Exp.values() if A._pending is None else (item[2] for item in A._pending)
                    children = {id(a._steps): a for a in blocks
                                if isinstance(a, ada.argument) and a._closed}
                    for block in tuple(children.values()):
                        if block._parent and not block._display_notes:
                            children[id(block._context.steps), block._context.limit] = block
                if not child:
                    closed = children.get((id(steps), i))
                    if closed is not None:
                        child = (closed._display_notes, closed._steps)
            if kind == 'assumption':
                op = ['assume', str(value)]
            elif child:
                nested, local = child
                block = children.get(id(local))""")
    marker = 'def _python_theory(records, numbers, strict, visible, options, imports, *, preview=None, imports_only=False):'
    html = once(html, marker, (HERE/'confirmed_replay.py').read_text() + '\n\n' +
                marker.replace('imports_only=False', 'imports_only=False, fragments=None, copies=None'))
    html = once(html, '        if preview is not None:\n            break',
                '        if preview is not None or fragments is not None:\n            break')
    html = once(html, "        base = options['base']\n        chain = []",
                "        base = None if fragments is not None else options['base']\n        chain = []")
    marker = '        for index, (n, row, rec) in enumerate(zip(numbers, strict, records)):'
    html = once(html, marker, '''        offsets = {}
''' + marker + '''
            if fragments is not None and index not in fragments and row['kind'] not in ('theory', 'argument'):
                continue''')
    marker = "            code.extend(['', '# @'+n])"
    html = once(html, marker, marker + '''
            if fragments is not None:
                offsets[index] = len(code)
            if copies and index in copies:
                if copies[index][2]:
                    code.append(copies[index][2])
                continue''')
    html = once(html, '        if targets and preview is None:', r'''        if fragments is not None:
            stop = len(code)
            for k, offset in reversed(list(offsets.items())):
                if k in fragments:
                    fragments[k] = '\n'.join(code[offset:stop])
                stop = offset - 2
            return {}
        if targets and preview is None:''')
    marker = "        output=run_document(lines,_session['numbers'],False,"
    html = once(html, marker, """        publishing = data['id'] == 'confirmed-publication'
        cache.copies = None
        cache.capture_groups = data.get('proofGroups') if isinstance(data['id'], int) or publishing else None
        editing = isinstance(data['id'], int) and data.get('confirmations')
        if publishing or data['id'] == 'publication-steps' and data.get('confirmations') or editing:
            if not editing:
                cache.strict_insertion = True
                cache.export_python = cache.requested_replay = publishing
            lines, cache.restored, cache.copies = _resume_confirmations(
                lines, _session['numbers'], data['confirmations'])
""" + marker)
    marker = "            if getattr(self, 'export_python', True) and (not self.reused_imports or getattr(self, 'requested_replay', False)):"
    html = once(html, marker, """            copies = getattr(self, 'copies', None)
            if getattr(self, 'capture_groups', None):
                try:
                    _confirmed_fragments(run, lines, numbers, audit, rows, options, self.capture_groups,
                                         getattr(self, 'structure_replay', {}))
                except (TypeError, AttributeError, ValueError, IndexError, KeyError, RecursionError):
                    pass  # A missing rendering never changes the result of a check.
            if copies:
                _resume_rows(rows, copies)
                audit = rows
""" + marker)
    html = once(html, 'result.update(_python_theory(events,numbers,audit,rows,options,imports))',
                'result.update(_python_theory(events,numbers,audit,rows,options,imports,copies=copies))')
    # Split at the same fixed markers as the standalone publication worker.
    marker = "        if local and 'rows' in output and any(not output['rows'][i].get('restored') for i in cache.restored):"
    # A one-proof check also sets local.first to force a fresh attempt.
    # Validate expiry only for the handles it sent. Receipt-backed rows
    # have already passed _resume_rows and carry resumed, not restored.
    handles = marker.replace('for i in cache.restored', "for i, _, _ in local['restore']")
    html = once(html, marker, """        if publishing:
            output['reusedImports'] = getattr(cache, 'reused_imports', 0)
            if 'pythonTheory' in output:
                output['bodies'] = module_bodies(output.pop('pythonTheory'), _session['lines'],
                    _session['numbers'], count=len(_session['imports']), boolean=False, headings=data['headings'])
            return json.dumps(output, ensure_ascii=True)
""" + handles)
    marker = 'import json,gc\nimport ada'
    html = once(html, marker, marker + '\n' + (HERE/'python_archive.py').read_text().replace('\\', '\\\\') + '\nfrom ada_editor_engine import _resume_confirmations')
    js = (HERE/'editor_confirmations.js').read_text()
    workspace = (HERE/'editor_workspace_confirmations.js').read_text()
    if standalone:
        # Retain the same receipt matching and dependency checks. Do not
        # include a workspace client or a publication path in the local UI.
        matching = workspace[workspace.index('function matchedConfirmation('):
                             workspace.index('// An unchanged saved draft')]
        js = js[:js.index('function confirmedPublicationReport(')] + matching + js[js.index('async function sendOpeningEdit('):]
        js = once(js, '   if(entries.length)queueWorkspaceConfirmations(owner)', '')
        js = once(js, '''   const [remote]=await Promise.all([workspaceRecordsFor(owner,kernel),...confirmationWrites]);
   const matches=await workspaceMatches(snapshot,remote);''', '''   await Promise.all(confirmationWrites);
   const matches=await workspaceMatches(snapshot);''')
        marker = 'function packProofs(view,version=kernelVersion){'
    else:
        # Derive the verdict, progress and dependency logic from the same source
        # as the public checker. The interactive path never sees document badges.
        verdict = VERIFY[VERIFY.index('    const owners='):VERIFY.index('    const publicInput=')]
        verdict += VERIFY[VERIFY.index('    const raw=response?.rows;'):]
        verdict += REPORT[:REPORT.index('    report.python=null;')]
        js = js.replace('/* PUBLICATION_VERDICTS */', verdict) + '\n' + workspace
        marker = 'function workspaceAPI(resolvedParents){'
    html = once(html, marker, js + '\n' + marker)
    html = once(html, ' busy(true);worker.postMessage(checkPayload(running,false,prefix,prefix===plan?key:null))',
                ''' busy(true);
 if(running.prefixEdits&&!running.boolean)sendOpeningEdit(running,prefix);
 else worker.postMessage(checkPayload(running,false,prefix,prefix===plan?key:null))''')
    marker = "   if(m.kind==='result')receiveTail(m);"
    html = once(html, marker, marker + '''
   if(m.kind==='result'&&m.rows&&running?.id===m.id&&running.opening&&running.revision===revision&&
      running.importSet===importSet&&retryOpeningEdit(running,received.rows))return;''')
    html = once(html, ' teamEconomy(task,rows);', ''' captureConfirmations(task,rows);
 teamEconomy(task,rows);''')
    return html
