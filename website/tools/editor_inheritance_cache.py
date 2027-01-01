"""Share an editor-only, locally authenticated check of inherited arguments."""
from pathlib import Path

from build_reader import once
from editor_inherited_replay import install as install_replay


def install(html):
    html = install_replay(html)
    # An editor snapshot can now also supply a publication's Python modules.
    # The publisher binds v54 separately, even though v53 uses the same names.
    html = once(html, "family=ada.__version__ if getattr(ada, '__version__', None) in ('55','57','58','59','60','61','62','63','64','65') else '53'",
                "family=getattr(ada, '__version__', '53')")
    # A clash is a source warning. Derive it from the same public names as
    # the editor's vocabulary, without changing the publication checker.
    # A name inside a public law can be bound locally, e.g. x in {x∈A|F(x)}.
    html = once(html, """                for token in _ambient_formulators(value):
                    imported_names.setdefault(str(token), title)
""", '')
    # The editor derives imported_names below from the remaining public origins.
    html = once(html, '    imported_names = dict(origins)\n', '    imported_names = {}\n')
    html = once(html, """        origins, imported_names, history = (saved_options[k] for k in ('origins','imported_names','history'))""",
                """        origins, history = saved_options['origins'], saved_options['history']""")
    marker = '    options = dict(base=base,B=B,imported=refs,named=named,origins=origins,history=history,imported_names=imported_names)'
    html = once(html, marker, """    # Rebuild even for a restored prefix. Older snapshots recorded occurrences.
    visible = {token:name for name,token in (refs.aliases or {}).items()}
    imported_names = {visible.get(token,token):title for token,title in origins.items()}
""" + marker)
    html = once(html, """            self.first_use = {str(name):('', title) for name, title in (origins or {}).items()}
            self.first_use.update((str(name), ('', title)) for name, title in (imported_names or {}).items())""",
                """            public = origins if imported_names is None else imported_names
            self.first_use = {str(name):('', title) for name,title in (public or {}).items()}""")
    # The same binder must stay local inside the defining manuscript.
    html = once(html, '    for token in _ambient_formulators(statement):',
                '    for token in _ambient_formulators(statement, definition_body=True):')

    js = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    start = html.index('// Resolve trusted publication metadata in the host.')
    end = html.index('function pageEngine(){', start)
    html = html[:start] + js + '\n' + html[end:]
    html = once(html, 'return usePublishedTheories(endpoint)', 'return withCheckedImports(endpoint)')
    html = once(html, 'return usePublishedTheories(new Worker(workerURL))',
                'return withCheckedImports(new Worker(workerURL))')
    start = html.index('   if(m.importContext){')
    end = html.index("   if(m.kind==='result')receiveTail(m);", start)
    html = html[:start] + html[end:]

    # The editor can include local branch selections and Python line imports.
    # Only its own strictly checked results can supply these snapshots.
    html = once(html, 'if(item.branch||item.python||!/^[A-Za-z_]', 'if(!/^[A-Za-z_]')
    anchor = '       try{result.importContext=await writeADAContext(m.imports,m.boolean,snapshot)}catch{}'
    html = once(html, anchor, anchor + """
       if(!result.importContext&&m.id==='inherit-prepare')result.checkedSnapshot=snapshot""")
    html = once(html, 'function refreshImports(){', 'function refreshImports(force=false){')
    html = once(html, ' renderImports()\n}', ' renderImports();resetInheritance(force)\n}')
    html = once(html, 'renderSourceProofs([]);refreshImports();refreshVisuals();',
                'renderSourceProofs([]);refreshImports(true);refreshVisuals();')
    html = once(html, '   if(task.inheritedTotal&&window.adaContexts&&!task.pythonReplay){',
                '''   if(inheritanceJob?.context||inheritanceJob?.snapshot)task.inheritedTotal=0;
   if(task.inheritedTotal){''')

    # Attach only on local file output. Workspace/publication serializers
    # retain their canonical byte representation, quotas and edition hashes.
    html = once(html, ' else compactHeaders.set(list,headerJSON({gzip:header.gzip}));',
                ''' else compactHeaders.set(list,headerJSON({gzip:header.gzip}));
 if(header.analysis)attachedAnalyses.set(list,header.analysis);''')
    html = once(html, 'function downloadDraft(d){', '''async function downloadDraft(d){
 if(d.imports===inheritanceJob?.items&&inheritanceJob?.ready)await inheritanceJob.ready;''')
    html = once(html, 'download(name,theoryFile(d));', 'download(name,fileWithAnalysis(d,theoryFile(d)));')
    html = once(html, '''   const text=theoryFile(copy);
   await out.write(text);await out.close();out=null;
   if(await (await handle.getFile()).text()!==text)''', '''   if(copy.imports===inheritanceJob?.items&&inheritanceJob?.ready)await inheritanceJob.ready;
   const text=theoryFile(copy),written=fileWithAnalysis(copy,text);
   await out.write(written);await out.close();out=null;
   if(await (await handle.getFile()).text()!==written)''')
    return html
