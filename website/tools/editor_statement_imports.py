"""Read public declarations of authenticated Lab editions in the hosted editor."""

from build_reader import once


def install(html):
    # The host has authenticated a complete source and its ancestors and
    # removed paragraph bodies before sending this private worker packet.
    # The manuscript reader cannot set this option. No new ADA syntax.
    marker = "        cache.capture_imports=data.get('captureImports',False)"
    html = once(html, marker, marker + """
        cache.no_import_replay = (data['id'] in ('publication-steps', 'confirmed-publication')
                                  or data['id']=='structure' and bool(data.get('noImportReplay')))
        cache.catalogue = data['id']=='inherit-statements' and cache.capture_imports""")
    html = once(html, '                                       language_imports=projections)',
                "                                       language_imports=projections, catalogue=getattr(self, 'catalogue', False))")
    html = catalogue_reader(html)
    # Retain a statement-only snapshot in memory. It is never returned as a
    # Python archive without binding the matching complete published modules.
    marker = "            delta['verifiedPrefix']=cache.captured_imports"
    html = once(html, marker, marker + """
            if cache.catalogue:
                delta['verifiedPrefix']['publishedStatements']=True""")
    marker = "       try{result.importContext=await writeADAContext(m.imports,m.boolean,snapshot)}catch{}"
    html = once(html, marker, """       if(m.id==='inherit-statements')result.checkedSnapshot=snapshot;
       else try{result.importContext=await writeADAContext(m.imports,m.boolean,snapshot)}catch{}""")
    # Never let a failed restore turn into an unrequested inherited check.
    marker = '            return _prepare_document(boolean, imports, seconds, report, import_progress, language_imports=language_imports)'
    html = once(html, marker, """            if snapshot.get('publishedStatements') or getattr(report, 'no_import_replay', False):
                return dict(importError='Could not restore the published statements. Reload the inherited edition.')
""" + marker)
    marker = "                import_search.check_sample=getattr(self,'check_sample',None)"
    html = once(html, marker, marker + """
                import_search.no_import_replay = getattr(self, 'no_import_replay', False)
                if import_search.no_import_replay and imports and (
                        not self.import_snapshot or len(self.import_snapshot.get('bindings', ())) != len(imports)):
                    return dict(importError='The inherited statements do not match the full edition chain. Review the inherited editions.')""")
    html = once(html, 'import_search if capture or import_search.check_sample is not None else report,',
                'import_search if capture or import_search.check_sample is not None or import_search.no_import_replay else report,')
    # An explicit Python download needs a new request, even if the same
    # worker already holds the public statements for a previous proof.
    html = once(html, ' const same=sent&&sent.importSet===task.importSet&&sent.boolean===task.boolean;',
                ' const same=!task.pythonReplay&&sent&&sent.importSet===task.importSet&&sent.boolean===task.boolean;')
    # Refreshing an in-place edition during the publication review must not
    # launch a concurrent automatic editor check of the whole manuscript.
    marker = ' currentProofView();save();\n if(store.auto)requestCheck();'
    html = once(html, marker, marker.replace('if(store.auto)', 'if(store.auto&&!publicationKernel)'))
    return html


def catalogue_reader(html):
    """Allow the isolated reader to build a vocabulary from public declarations."""
    marker = "def _prepare_document(boolean, imports, seconds, report, import_progress=None, snapshot=None, seed=None, language_imports=None):"
    html = once(html, marker, marker[:-2]+', catalogue=False):')
    marker = """            rows, frame = _verify_import(src, item, base, B, refs, named, origins, seconds, report, history,
                                         progress, language_imports)"""
    html = once(html, marker, """            if catalogue:
                if item.get('branch') or item.get('python') or any(
                        _parse(s)[0] in ('proof','prooflink','prove','compute') for s in src):
                    raise ValueError('A published declaration list cannot contain proof commands.')
                budget = _DocumentBudget(None)
                budget.catalogue = True
                rows, _, frame = _run_lines(src, list(map(str, item['numbers'])), base, B,
                    refs, named, origins, 0, budget, False, prefix=alias+'.', history=history)
            else:
                rows, frame = _verify_import(src, item, base, B, refs, named, origins, seconds, report, history,
                                             progress, language_imports)""")
    # Ordinary theorem headings carry an assertion. Derive its exact
    # spelling using the real parser, vocabulary and public line references.
    # A one-line deduction with no separate assertion uses the normal reader.
    marker = """                    except _NeedsProof as missing:
                        target = missing.target
                        if draft is not None and draft.get(number) == str(target):"""
    html = once(html, marker, """                    except _NeedsProof as missing:
                        target = missing.target
                        if prefix and (frame.parent is None or frame.theory) and getattr(report, 'catalogue', False):
                            if ada.contextTokens(target):
                                raise ValueError('An inherited theorem cannot declare new names.')
                            value = A._record('conclusion', target)
                        elif draft is not None and draft.get(number) == str(target):""")
    # The pending-claim branch ends in continue. Indent it under the
    # ordinary path, so the catalogue value reaches normal entry creation.
    i = html.index("                        elif draft is not None and draft.get(number) == str(target):",
                   html.index("An inherited theorem cannot declare new names."))
    j = html.index("                elif kind == 'compute':", i)
    block = html[i:j]
    html = html[:i] + '                        else:\n' + ''.join(
        '    '+line if line.strip() else line for line in block.replace('elif draft', 'if draft', 1).splitlines(True)) + html[j:]
    return html
