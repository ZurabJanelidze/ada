"""Share an editor-only, locally authenticated check of inherited arguments."""
from pathlib import Path

from build_reader import once
from editor_inherited_replay import install as install_replay


def install(html):
    html = install_replay(html)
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
