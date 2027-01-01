#!/usr/bin/env python3
"""Build Mathematical Theory Lab [ADA] editor from the unmodified standalone editor.

Run from the ADA workspace with
    python3 ADA_Website/tools/build_editor.py

Open public/editor/index.html, optionally with ?publication=<id>, ?draft=<id>
or ?new=1. The hosted editor lists published editions from the server.
"""
import argparse
import base64
import hashlib
import json
import re
from pathlib import Path
from editor_latex import style_latex
from editor_pdf import style_pdf
from build_search import attach_search
from editor_checks import live_checks
from editor_engines import engine_picker
from editor_kernels import kernel_picker
from check_editions import KERNELS
import editor_fresh_names
from editor_discovery import theorem_creation
from editor_strategies import strategy_records
from editor_ranges import subsection_badges
from core_runtime import core_editor
from editor_without_boolean import without_boolean
from wordmark import MARK, STYLE


TOOLS = Path(__file__).resolve().parent
SITE = TOOLS.parent
from editions import RELEASES, ANCESTORS

LIBRARY_LINK = """<a id="library-back" href="../index.html" title="Back to Mathematical Theory Lab [ADA]" aria-label="Back to Mathematical Theory Lab [ADA]">
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg><span>Lab</span>
  </a>"""

CLOUD_CONTROLS = """<button id="workspaceSave" title="Save to workspace" aria-label="Save to workspace">
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18a5 5 0 0 1-.5-9.9A6.5 6.5 0 0 1 18 9a4.5 4.5 0 0 1 .5 9"/><path d="M12 20V10m-4 4 4-4 4 4"/></svg>
    <span>Save to workspace</span>
  </button>
  <button id="workspacePublish" title="Check whether to update this edition or publish a new one" aria-haspopup="dialog">Review publication</button>"""

LIBRARY_STYLE = "<style>\n" + STYLE + """
/* Keep the whole mark visible when the wider Expression caption is hidden. */
#expression .wordmark,#expression .wordmark>span{display:inline}
#library-back{color:var(--green);display:inline-flex;align-items:center;gap:5px;flex:none;padding:0 7px;height:34px;text-decoration:none;font-size:13px;font-weight:550;border-radius:7px;margin-right:5px}
#library-back:hover{background:var(--hover)}
#library-back:focus-visible{outline:2px solid #bb104f;outline-offset:1px}
@media(max-width:1330px){#library-back{padding-inline:4px;margin-right:2px}header .brand b{display:none}}
@media(max-width:1130px){#library-back span{display:none}#library-back{width:29px;justify-content:center}}
@media(max-width:560px){header .brand{display:none}#library-back{width:27px;margin:0;padding-inline:2px}}
""" + (TOOLS / 'editor_library.css').read_text(encoding='utf-8') + """
</style>
<link rel="stylesheet" href="../assets/editor-theme.css?v=20">
<link rel="stylesheet" href="../assets/proof-badge.css">
<link rel="stylesheet" href="../assets/structure-badge.css?v=4">
<script src="../assets/structure-badge.js?v=5"></script>
<link rel="stylesheet" href="../assets/ada-help/chat.css?v=3">
<script defer src="../assets/ada-help/voice.js?v=1"></script>
<script defer src="../assets/ada-help/chat.js?v=11"></script>"""


def replace_once(html, needle, new):
    if html.count(needle) != 1:
        raise ValueError("Check editor integration point " + repr(needle))
    return html.replace(needle, new, 1)


def portrait_splash():
    """Bundle the landing page artwork, including its controls, for offline use."""
    assets = SITE / 'public/assets'
    styles = []
    for name in ('site.css', 'ada-theme.css'):
        css = (assets / name).read_text(encoding='utf-8')
        for selectors, body in re.findall(r'^(\.(?:adaPortrait|heroArt canvas|motionToggle)\b[^{]*)({[^}]*})',
                                          css, re.MULTILINE):
            styles.append(','.join('#editorSplash ' + s.strip() for s in selectors.split(',')) + body)
    # Prepare layer caches only where the portrait will actually draw.
    layers = '\n'.join((assets / f'ada-{name}.js').read_text(encoding='utf-8')
                       for name in ('streams', 'face', 'hands', 'gem'))
    layers = layers.replace('window.ada', 'art.ada').replace("document.createElement('canvas')", 'makeCanvas()')
    if 'document.' in layers or 'window.' in layers:
        raise ValueError('Portrait layers need a DOM-independent canvas factory')
    editor = SITE / 'src/editor'
    splash = (editor / 'editor_splash.html').read_text(encoding='utf-8')
    splash = replace_once(splash, '/* ADA_PORTRAIT_STYLES */', '\n'.join(styles))
    splash = replace_once(splash, '/* ADA_PORTRAIT_LAYERS */', layers)
    splash = replace_once(splash, '/* ADA_PORTRAIT_PLAYER */', (editor / 'portrait_player.js').read_text(encoding='utf-8'))
    splash = replace_once(splash, '/* ADA_PORTRAIT_MOTION */', (assets / 'ada-motion.js').read_text(encoding='utf-8'))
    return splash.split('<body>\n')


def install_portrait(html):
    """Show the portrait before the editor shell or its bundled runtime is parsed."""
    css, markup = portrait_splash()
    # Make the full-resolution PDF artwork available immediately, just once.
    start = html.index('<script type="text/plain" id="library-portrait">')
    end = html.index('</script>', start) + len('</script>')
    portrait = html[start:end]
    html = html[:start] + html[end:]
    html = replace_once(html, '<html lang="en">', '<html lang="en" data-editor-loading>')
    html = replace_once(html, '</title>\n<style>:root{', '</title>\n' + css + '<style>:root{')
    return replace_once(html, '<body>\n<header>', '<body>\n' + portrait + '\n' + markup + '<header>')


def opening_screen(html):
    html = install_portrait(html)
    anchor = " chooseView('source');\n}\n$('#tokens').onmousedown"
    html = replace_once(html, '()=>{load({});editor.focus();if(store.hints!==false)startCompletion(editor)}',
                        'newEditorDocument')
    html = replace_once(html, anchor, " openManuscriptView();\n}\n$('#tokens').onmousedown")
    return replace_once(html, '<script>startADAEditor(ADAEditorModules)</script>',
                        """<script>try{startADAEditor(ADAEditorModules)}catch(error){
 document.getElementById('editorSplash')?.reveal();
 throw error
}</script>""")


def style_labels(html):
    """Apply the web identity only to known interface labels in this editor release."""
    html = replace_once(html, "<title>ADA · Proof editor</title>",
                        "<title>Proof editor · Mathematical Theory Lab [ADA]</title>")
    html = replace_once(html, "document.title=(title||'Untitled')+' · ADA'",
                        "document.title=(title||'Untitled')+' · Mathematical Theory Lab [ADA]'")
    html = replace_once(html, "<b>ADA</b></div>", "<b>" + MARK + "</b></div>")
    html = replace_once(html, "<b>[ADA]</b>", "<b>" + MARK + "</b>")
    # These are fixed HTML paragraphs in the online guide, outside the source examples.
    html = re.sub(r"^ <p>.*?\[ADA\].*?</p>$", lambda line: line[0].replace("[ADA]", MARK),
                  html, flags=re.MULTILINE)
    for label in (
        "el('div','fitchTip','Open a line to see its justification and [ADA] source.')",
        "el('div','muted','Place the cursor in a statement or proof step to see its full [ADA] expression.')",
    ):
        html = replace_once(html, label, "libraryLabel(" + label + ")")
    html = replace_once(html, "showDialog('[ADA] expression');",
                        "showDialog('[ADA] expression');libraryLabel($('#dialogTitle'));")
    html = replace_once(html, "if(text)b.append(el('span','',text));b.onclick=fn;",
                        "if(text){const caption=el('span','',text);"
                        "if(text==='[ADA] source'||text==='Show [ADA] expression')libraryLabel(caption);"
                        "b.append(caption)}b.onclick=fn;")
    html = replace_once(html, "unfinishedLine(current)?finish:'');",
                        "unfinishedLine(current)?finish:'');"
                        "if(mode==='expression')libraryLabel($('#location'));")
    html = replace_once(html, "prose(r.why));",
                        "prose(r.why));if(r.why.includes('[ADA] source'))"
                        "for(const c of row.lastChild.querySelectorAll('code'))libraryLabel(c);")
    return html


def edit_cover(html, *, standalone=False):
    """Keep cover fields intact in the editor and the saved .ada header."""
    html = replace_once(html, 'id="title" maxlength="95"', 'id="title" maxlength="140"')
    html = replace_once(html, " for(const k of ['author','address','abstract','msc']){",
                        " for(const k of ['author','address','abstract','msc','acknowledgements']){")
    # Preserve the original header of an earlier file with no acknowledgements.
    html = replace_once(html, " return cover\n}\nfunction portable(",
                        " if(!cover.acknowledgements)delete cover.acknowledgements;\n"
                        " return cover\n}\nfunction portable(")
    html = replace_once(html, " const values=()=>Object.fromEntries(Object.entries(controls).map(",
                        """ field('acknowledgements','Acknowledgements','Acknowledgements',owner.cover?.acknowledgements,
       'Cite relevant literature and describe any use of AI tools.',4,
       'Use a blank line between paragraphs and $…$ for inline mathematics.');
 for(const [key,limit] of Object.entries({author:500,address:2000,abstract:12000,msc:1000,acknowledgements:12000}))
   controls[key].maxLength=limit;
 offerPublishedCover(owner,fields,controls,preview);
 const values=()=>Object.fromEntries(Object.entries(controls).map(""")
    html = replace_once(html, "const {title,author,address,abstract,msc}=values();",
                        "const {title,author,address,abstract,msc,acknowledgements}=values();")
    msc = "   if(msc)add('coverCodes','').append(el('strong','','Mathematics Subject Classification. '),msc)"
    html = replace_once(html, msc, msc + r"""
   if(acknowledgements){
     add('coverSummary','Acknowledgements');
     for(const p of acknowledgements.split(/\n\s*\n/))add('coverText',p,true).style.whiteSpace='pre-line'
   }""")
    if standalone:
        html = replace_once(html, " offerPublishedCover(owner,fields,controls,preview);", "")
    return html.replace("author, address, abstract and Mathematics Subject Classification.",
                        "author, address, abstract, Mathematics Subject Classification and acknowledgements.")


def web_controls(html):
    """Separate local file import from the Lab's only inheritance path."""
    def strip_between(start, end):
        nonlocal html
        offset = html.index(start)
        html = replace_once(html, html[offset:html.index(end, offset)], "")

    # A private workspace document must never enter the ordinary shared
    # local drafts, backup history, or session checkpoint of an unrelated tab.
    html = replace_once(html, "const storeKey='ada-proof-editor-v1',historyKey=storeKey+'-revisions';",
                        """const libraryRoute=new URLSearchParams(location.search);
let scopedDraft=libraryRoute.has('draft')||libraryRoute.get('new')==='1';
let workspaceKey=libraryRoute.get('draft')||window.history.state?.workspaceKey||('new-'+Math.random().toString(36).slice(2));
let storeKey='ada-proof-editor-v1'+(scopedDraft?'-workspace:'+workspaceKey:'');
let historyKey=storeKey+'-revisions';
function draftStorage(){return scopedDraft?window.sessionStorage:window.localStorage}""")
    # The first workspace save and Save a separate copy move the active
    # document into a private, per-tab store keyed by the new draft ID.
    for key in ("sessionDraftKey", "checkpointKey"):
        html = replace_once(html, f"const {key}=storeKey+", f"let {key}=storeKey+")
    for key in ("getItem(storeKey)", "getItem(historyKey)", "setItem(historyKey,JSON.stringify(all))",
                "setItem(storeKey,JSON.stringify(data))", "setItem(storeKey,JSON.stringify(lean))"):
        html = replace_once(html, "localStorage." + key, "draftStorage()." + key)
    html = replace_once(html, "showDialog('Local drafts',true);",
                        "showDialog(scopedDraft?'Drafts in this tab':'Local drafts',true);")
    html = replace_once(html, "These drafts are kept in this browser.",
                        "These drafts are kept in '+(scopedDraft?'this tab':'this browser')+'.")
    html = replace_once(html, ":'Browser draft';", ":(scopedDraft?'Tab draft':'Browser draft');")
    html = replace_once(html, '  <button id="saveTheory"', '  ' + CLOUD_CONTROLS + '\n  <button id="saveTheory"')
    html = replace_once(html, " ['Open file…','folder-open',chooseTheoryFile],",
                        """ ['Open file…','folder-open',chooseTheoryFile],
 ['Save to workspace…','file-text',()=>workspaceAction('saveAs')],
 ['Review publication…','layers',()=>workspaceAction('publish')],""")
    # A cover can give an opened .ada file a different display title. Keep
    # its basename in the editor, outside the manuscript and publication.
    html = replace_once(html, '   else load({...active,proofs:incoming.proofs},true);',
                        '''   else load({...active,proofs:incoming.proofs},true);
   active.workspaceFilename=file.name;''')
    html = replace_once(html, '<input type="file" id="inheritFile" accept=".ada" hidden>\n', "")
    strip_between("function pickParent(replace=''){", "function checkLineage(list)")
    # The Lab's inheritance manager and edition picker live in editor_library.js.
    strip_between("function openInherited(){", "function loadSnapshot(data)")
    # Keep the original imports, including extensions and local Python consent.
    # Neither a file input nor a folder can invoke the library chooser.
    html = replace_once(html, "async function readFolder(files,inherit=false,reload=''){",
                        "async function readFolder(files){")
    html = replace_once(html, "showDialog(inherit?(reload?'Reload inherited theory':'Inherit a theory'):",
                        "showDialog(")
    html = replace_once(html, r"(!inherit||/\.ada$/i.test(f.name))&&", "")
    strip_between(r"       if(inherit&&!/^\s*Theory", "       const label=sourceLine(first,[]);")
    strip_between(" if(inherit)info.textContent=choices.length?", " const consent=el('label','consent')")
    strip_between("     const prior=reload?", "     const copy={...item,path,alias};")
    html = replace_once(html, "     const copy={...item,path,alias};",
                        """     const prior=list.findIndex(x=>!x.inherited&&(x.path===path||x.filename===item.filename&&sameSource(x.source,item.source)));
     const alias=prior<0?aliasFor(item.filename,list):list[prior].alias;
     const copy={...item,path,alias};""")
    strip_between("       if(inherit){\n         // A replacement", "     }\n   };\n   try{\n     let enable=false;")
    html = replace_once(html, """         if(inherit&&sameSource(dep.source.trim(),editor.state.doc.toString().trim()))throw Error('A theory cannot inherit itself.');
         list.push(inherit?{...dep,inherited:true,parents:dep.parents||[]}:dep)""", "         list.push(dep)")
    strip_between("       if(inherit){\n         item.inherited=true;", "       if(hasDisplays(f.pack.displays))")
    html = replace_once(html, "blink(inherit?(reload?'Reloaded ':'Inherited ')+selected[0].title+'.':", "blink(")
    html = replace_once(html, "textContent=inherit?(reload?'Reload':'Inherit'):", "textContent=")
    html = replace_once(html, "if(inherit)pickParent(reload);else $('#importFiles').click()", "$('#importFiles').click()")
    if "inheritFile" in html:
        raise ValueError("Unrecognised file-based inheritance handler")
    html = replace_once(html, " ['Inherit theory…','layers',openInherited,'.ada'],",
                        """ ['Inherit theory…','layers',openInherited,'Lab'],
 ['Extend a theory…','file-plus',openExtendTheory],""")
    marker = '     item.parents=[...new Set(d.parents||[])];'
    html = replace_once(html, marker, marker + """
     if(d.boundAncestors!==undefined){
       if(!Array.isArray(d.boundAncestors)||d.boundAncestors.length!==item.parents.length||
          !d.boundAncestors.every(validLibraryId))throw Error('Invalid published prerequisite list.');
       item.boundAncestors=d.boundAncestors.slice()
     }""")
    marker = ' const copy={...item,imports,boolean:!!item.useBoolean};'
    html = replace_once(html, marker, marker + """
 // Imported declarations omit proof metadata. Recover the record only
 // from this exact public snapshot when downloading it for editing.
 if(item.publicationId)try{
   const edition=await publishedEdition(item.publicationId),saved=await unpackEdition(edition);
   if(saved.proofs&&saved.source===item.source&&saved.imports.length===imports.length&&
      saved.imports.every((p,i)=>p.publicationId===imports[i].publicationId&&p.source===imports[i].source))
     copy.proofs=saved.proofs
 }catch{} // The embedded manuscript remains downloadable offline.""")
    # Blurring an unchanged title must not clear the current edition badge.
    html = replace_once(html, "||'Untitled document';setTitle(active.title);save()",
                        "||'Untitled document';if($('#title').value!==active.title)setTitle(active.title);save()")
    # The title badge identifies only the public snapshot while it is open.
    for marker in ("function setTitle(title){", "function edited(update){", "function changeImports(items,enable=false){"):
        html = replace_once(html, marker, marker+"\n clearEditionBadge();\n")

    html = replace_once(html, " setTitle(active.title);sync();syncMathMode();syncTextStyles();",
                        " setTitle(active.title);sync();syncMathMode();syncTextStyles();\n   proofUploadFor(active).display();")
    html = replace_once(html, "Load a theory without including its text in this document",
                        "Inherit a published theory from the Lab")
    html = replace_once(html, "to load an external .ada file.", "to select a published edition from the Lab.")
    html = replace_once(html, "reload it after changes, add another theory or remove one. Reloading",
                        "change its edition, add another publication or remove one. Changing editions")
    return html


def parallel_search(html):
    """Interactive search probes have separate interpreters and no verdict channel."""
    from editor_uniformity import uniformity
    from editor_uniform_ui import uniform_ui
    # The role is fixed at worker startup. Never let a packet turn the editor's
    # checker into a probe, or move a probe's history into the main worker.
    html = replace_once(html, 'async function initialise(packed,sources){',
                        'async function initialise(packed,sources,lookAhead){')
    html = replace_once(html, 'await initialise(m.packed,m.sources);',
                        'await initialise(m.packed,m.sources,m.lookAhead===true);')
    marker = "   stage='Loading ADA';"
    html = replace_once(html, marker, marker + "\n   py.globals.set('_look_ahead',lookAhead);")
    marker = "        cache.batch_partial=data.get('batchPartial',False)"
    html = replace_once(html, marker, marker + """
        cache.conditional_line=data.get('conditionalLine')
        cache.pending_proof=None
        cache.contribution=None
        cache.cooperate=None
        if _look_ahead:
            cache.cooperate=data.get('cooperate')
            at=data['probeAt']
            if not cache.batch_partial or not (0 <= at < len(_session['numbers'])):
                raise ValueError('Invalid search probe.')
            cache.conditional_line=str(_session['numbers'][at])
        cache.search_found=_search_found if isinstance(data['id'],int) and not _look_ahead else None""")
    # Leave proof bodies out of the temporary search context without
    # renumbering their statements or changing the worker's document.
    marker = "        output=run_document(_session['lines'],_session['numbers'],False,"
    html = replace_once(html, marker, """        lines=_session['lines']
        if data.get('deferProofLines'):
            deferred=set(data['deferProofLines'])
            lines=['' if str(n) in deferred else line for n,line in zip(_session['numbers'],lines)]
        output=run_document(lines,_session['numbers'],False,""")
    # Only the current goal sees the additional statements. Neither the
    # checked prefix nor later goals inherit a provisional argument.
    marker = "        cache.strict_insertion=data.get('strictInsertion',False)"
    html = replace_once(html, marker, marker + " or cache.conditional_line is not None")
    marker = "                if old!=new or retry and row['status']=='miss':"
    html = replace_once(html, marker, """                if new[0]==getattr(self,'conditional_line',None):
                    break
""" + marker)
    marker = "def _prove(row, A, refs, B, history, number, body, prefix, seconds, report, hints, similar, pattern, strict, *, attached=None, nearby=None):"
    html = replace_once(html, marker, (TOOLS / 'conditional_search.py').read_text(encoding='utf-8') + '\n\n' + marker)
    marker = 'value = _prove(row, A, refs, B, history, number, body, prefix, seconds, report, hints, similar, pattern, draft is None, attached=frame.proving, nearby=nearby)'
    html = replace_once(html, marker, 'value = _prove_with_claims(frame, row, A, refs, B, history, number, body, prefix, seconds, report, hints, similar, pattern, draft is None, nearby)')
    marker = "            if cache is not None:\n                cache.remember(key, [row['checkedSteps'], row.get('hintMode')])"
    html = replace_once(html, marker, marker.replace('is not None:', "is not None and not row.get('_privateProposal'):"))
    # The draft checker hides a theorem from its own attached proof.
    # Mirror that boundary in the dependency index too. Otherwise the
    # restatement of a nested conclusion can select the goal's old gap.
    marker = "    if kind=='qed' and row['status']=='ok' and ending is not None:"
    html = replace_once(html, marker, """    if (kind=='proof' and frame and frame.parent and frame.proving
            and frame.proving in frame.parent.borrowed and frame.proving not in frame.borrowed):
        scope = tracker._scope(frame.arg)
        scope.facts = {k:v for k,v in scope.facts.items() if frame.proving not in v}
        scope.names = {k:v for k,v in scope.names.items() if frame.proving not in v}
        return
""" + marker)
    # Find the actual selected conclusions in still-private proof blocks.
    marker = '                    selections = {id(a._steps):a for a in ada._Exp.values()'
    html = replace_once(html, marker, """                    blocks = ada._Exp.values() if A._pending is None else (item[2] for item in A._pending)
                    selections = {id(a._steps):a for a in blocks""")
    marker = '        if cache.captured_imports:'
    html = replace_once(html, marker, """        if cache.pending_proof:
            delta['pendingProof']={k:v for k,v in cache.pending_proof.items() if k!='recipe'}
""" + marker)
    marker = "        prev=_session['result']"
    html = replace_once(html, marker, """        if _look_ahead:
            rows=output.get('rows',())
            # A helper may borrow earlier theorems, never a missing
            # declaration. Discard text written in an incomplete vocabulary.
            if not cache.cooperate and any(r.get('kind')=='introduce' and r.get('status')!='ok'
                                           for r in rows[:at]):
                return json.dumps(dict(recipe=None, importError=output.get('importError')))
            if cache.pending_proof:
                return json.dumps(cache.pending_proof)
            row=rows[at] if at < len(rows) else {}
            recipe=row.get('checkedSteps') if row.get('status')=='ok' else None
            # Send just the spelling of the proposed steps, never checker
            # handles, verdicts, imports or any of the borrowed premises.
            fields=('sourceSteps','proofLines','proofReadings','language','proofMode',
                    'hintRefs','hintMode','similarMode','similarEngine','reusedProof')
            writing={k:row[k] for k in fields if k in row} if recipe else None
            return json.dumps(dict(recipe=recipe, economy=row.get('economy') if recipe else None,
                                   contribution=cache.contribution,
                                   writing=writing, needs=row.get('dependencies',[]) if recipe else [],
                                   importError=output.get('importError')))
""" + marker)
    # A genuine successful search emits exactly one notification. Cached
    # derivations, candidate replays and written checks bypass this point.
    marker = "     py.globals.set('_search_sample',expression=>{"
    html = replace_once(html, marker, """     py.globals.set('_search_found',line=>emit({kind:'proof-found',id:m.id,line}));
""" + marker)
    marker = "            row['checkedSteps'] = _proof_recipe(A, start)"
    html = replace_once(html, marker, marker + """
            found=getattr(report.memory,'search_found',None)
            if found is not None:
                found(number)""")
    marker = ' if(task)startFindClock(task,started);'
    html = replace_once(html, marker, ' if(task){task.searched=true;startFindClock(task,started)}')
    marker = "   if(m.kind==='search-sample'){"
    html = replace_once(html, marker, """   if(m.kind==='proof-found'){
     if(running?.id===m.id&&running.revision===revision&&running.importSet===importSet)
       proofLens.found(1);
     return
   }
""" + marker)
    return uniform_ui(uniformity(html))


def proof_batch_controls(html):
    """Add web editing commands without changing the shared proof checker."""
    controls = """  <button id="computeAllProofs" title="Compute all proofs within one time limit, including checking" aria-label="Compute all proofs" aria-describedby="batchHelp"><i data-i="play"></i><span>Compute all proofs</span></button>
  <button id="deleteProofs" title="Choose which proofs to keep" aria-haspopup="dialog"><i data-i="trash-2"></i><span>Delete proofs…</span></button>
  <span hidden id="batchHelp">Adjust Parallel searches and On the same proof in the Proof menu or in the visualizer. The remaining slots search ahead. The main search works in order with one batch time limit of up to 10 hours. Check after search controls verification of generated text. Insertions stay in place when time runs out or you choose Stop. Run again to retry the gaps.</span>
"""
    marker = '  <button id="stopCompute"'
    html = replace_once(html, marker, controls + marker)
    graph = " ['Dependence graph…','dependence',openDependence],"
    html = replace_once(html, graph, """ ['Compute all proofs','play',computeAllProofs,'',!!(running||queued)],
 ['Delete proofs…','trash-2',confirmProofDeletion,'',!!(running||queued)],
""" + graph)
    html = replace_once(html, '</head>', '<style>\n' + (TOOLS / 'editor_batch.css').read_text(encoding='utf-8') + '\n</style>\n</head>')
    code = '\n'.join((TOOLS / name).read_text(encoding='utf-8') for name in ('editor_erase.js', 'editor_cooperate.js', 'editor_parallel.js', 'editor_batch.js'))
    html = replace_once(html, 'function busy(flag){', code + """
function busy(flag){
 if(!flag)clearTimeout(batchAlarm);
 $('#deleteProofs').disabled=$('#computeAllProofs').disabled=flag;""")
    html = replace_once(html, " worker.postMessage(proposedPayload(running));\n setVerification(activity(i));",
                        " submitProofSearch(running,proposedPayload(running));\n setVerification(activity(i));")
    marker = " const task=running?.id===m.id?running:null;\n if(!task?.local)rememberResponse(m,received);"
    html = replace_once(html, marker, marker.replace(' if(!task?.local)', ' teamEconomy(task,rows);\n if(!task?.local)'))
    for marker in ("function restoreProofs(){", "function stopCheck(msg='Check stopped. Your source is unchanged.'){",
                   "function broken(msg){", "function boot(){"):
        html = replace_once(html, marker, marker + '\n closeTeam(running);')
    html = replace_once(html, 'function edited(update){', """function edited(update){
 if(!applying&&running?.team){
   // The editor packet has not been sent yet. Discard its delta base
   // along with the team so a stale result cannot reach the new source.
   closeTeam(running);boot();busy(false)
 }""")
    html = replace_once(html, 'function restoreProofs(){', '''function restoreProofs(){
 if(running?.batch)closeParallelSearch(running.batch);''')
    # A batch can confirm only strict proofs. Don't spend the search budget
    # retrying earlier gaps with provisional evidence. The final document
    # still receives the ordinary draft diagnostics, handles and Python export.
    html = replace_once(html, "cache.export_python=isinstance(data['id'], int) and not local",
                        """cache.batch_partial=data.get('batchPartial',False)
        cache.export_python=isinstance(data['id'], int) and not local and not cache.batch_partial""")
    html = replace_once(html, "if isinstance(data['id'],int):\n            for i,row in enumerate(output['rows']):",
                        "if isinstance(data['id'],int) and not cache.batch_partial:\n            for i,row in enumerate(output['rows']):")
    html = replace_once(html, "            budget.memory=self",
                        """            budget.memory=self
            budget.strict_only=getattr(self,'batch_partial',False)""")
    html = replace_once(html, "            fork=next((i for i,r in enumerate(audit)",
                        "            fork=None if budget.strict_only else next((i for i,r in enumerate(audit)")
    # A missing proof elsewhere must not cut independent search to 350 ms.
    # A provisional pass may only use time left over from the strict pass.
    start = html.index("    # A first pass tries independent evidence.")
    end = html.index("    start = monotonic()", start)
    html = html[:start] + "    budget = left\n" + html[end:]
    start = html.index("        report.fast.discard(number)")
    end = html.index("def _follow_proofs(", start)
    html = html[:start] + "\n\n" + html[end:]
    for line in ("        self.fast = set()", "        report.fast.clear()", "                budget.fast.clear()"):
        html = replace_once(html, line+"\n", "")
    html = replace_once(html, """                if draft is None and kind in ('compute','prove'):
                    if not prefix:
                        _reserve_preview_time(frame, body, search_number, report)
""", "")
    html = replace_once(html, " const seconds=task?.seconds??tokenQuery?.seconds??store.seconds;",
                        " const seconds=m.seconds;")
    # Leave normal automatic GC enabled, and collect the whole Python heap
    # explicitly only after a complete check, not twice for every theorem.
    html = replace_once(html, "        gc.collect()", "        if not data.get('batchPartial'):\n            gc.collect()")
    html = replace_once(html, 'function broken(msg){', '''function broken(msg){
 closeParallelSearch(running?.batch||forceRequest?.batch);''')
    html = replace_once(html, 'function boot(){', '''function boot(){
 // A solo search can restart as a team while later searches continue.
 if(running?.batch&&running.batch!==forceRequest?.batch)closeParallelSearch(running.batch);''')
    html = replace_once(html, 'function performCheck(){', """function dispatchCheck(){
 if(forceRequest?.batch){
   const {batch}=forceRequest;forceRequest=false;queued=false;
   runProofBatch(batch);return
 }""")
    html = replace_once(html, 'function finishResult(done,m){', """function finishResult(done,m){
 if(done.batch){finishProofBatch(done,m);return}""")
    html = replace_once(html, 'source:task.polish?.group.claim', 'source:task.batch?.source[index]??task.polish?.group.claim')
    html = replace_once(html, 'function edited(update){', """function edited(update){
 const pendingBatch=running?.batch||forceRequest?.batch;
 if(pendingBatch&&!applying)queueMicrotask(()=>{
   if(running?.batch===pendingBatch||forceRequest?.batch===pendingBatch)
     stopCheck('Proof search stopped because the manuscript changed.')
 });""")
    html = replace_once(html, '!running?.polish&&localEdit(update,after)',
                        '!running?.polish&&!running?.batch&&!forceRequest?.batch&&localEdit(update,after)')
    # A stopped worker cannot finish the render that normally follows its
    # last edit. Use the committed document, never its pending proposal.
    html = replace_once(html, "function stopCheck(msg='Check stopped. Your source is unchanged.'){",
                        """function stopCheck(msg='Check stopped. Your source is unchanged.',timedOut=null){
 const batch=timedOut||running?.batch||forceRequest?.batch;
 closeParallelSearch(batch);
 if(!timedOut&&batch?.inserted&&batchCurrent(batch))
   msg='Stopped. '+batchKept(batch)+' Undo restores the previous text.';
 forceRequest=false;""")
    # Use seconds in saved settings and worker requests. Explicit checks
    # may need a search for a written instruction in the manuscript.
    start = html.index("store.seconds=Number.isInteger(store.seconds)")
    end = html.index("\nshowLimit();", start) + len("\nshowLimit();")
    html = html[:start] + (TOOLS / 'editor_limits.js').read_text(encoding='utf-8') + html[end:]
    html = replace_once(html, ' store.seconds=+limit.value;showLimit();',
                        ' setSearchTime(searchTimes[limit.valueAsNumber]);\n if(store.proofSeconds)changeBatchTime(store.proofSeconds);')
    html = replace_once(html, 'manual:manualRequest,seconds:store.seconds',
                        'manual:manualRequest,seconds:manualRequest?store.proofSeconds:store.seconds')
    html = replace_once(html, ''' if(store.seconds&&running&&running.seconds!==store.seconds){
   const manual=running.manual;
   clearClock();boot();requestCheck(manual)''',
                        ''' if(running?.batch||forceRequest?.batch)return;
 if(running?.uniformOnly||running?.plan||running?.polish||running?.proposal?.compact)return;
 const seconds=running?.manual?store.proofSeconds:store.seconds;
 if(seconds&&running&&running.seconds!==seconds){
   const {manual,fullCheck,pythonReplay}=running;
   clearClock();boot();requestCheck(manual,fullCheck||pythonReplay,pythonReplay)''')
    html = replace_once(html, " busy(false);\n summary('dirty',msg);blink(msg)",
                        " busy(false);\n stoppedProofOutput(batch);\n summary('dirty',msg);blink(msg)")
    html = replace_once(html, 'function showProofView(view,loading=false){',
                        'function showProofView(view,loading=false,stopped=null){')
    html = replace_once(html, """ const review=entries.filter(([,s])=>s==='review').length;
 const msg=total?(n+' of '+total+' confirmed · '+(review?review+(review===1?' needs review':' need review'):n===total?'saved results':'see proof status')):
   'Ready to check.';""", """ const counts=[];
 for(const [state,label] of Object.entries({dependent:'pending',missing:'missing',review:'for review',invalid:'invalid',unchecked:'unchecked'})){
   const count=entries.filter(([,s])=>s===state).length;
   if(count)counts.push(count+' '+label)
 }
 const msg=total?n+' of '+total+' confirmed · '+(counts.join(' · ')||'saved results'):'Ready to check.';""")
    html = replace_once(html, " box.append(el('p','',total?'Saved proof status",
                        """ if(stopped){
   box.classList.add('stoppedProofs');
   box.append(el('p','',total?'Proof status · '+n+' of '+total+' confirmed. Select a statement to go to it.':
     'Check stopped. No theorem results are available.'))
 }else box.append(el('p','',total?'Saved proof status""")
    html = replace_once(html, "   const item=button(nums.citation(r,resultLabel(r))+' · '+proofBadgeLabels[state]",
                        """   const label=nums.citation(r,resultLabel(r))+(stopped&&r.name?' ('+r.name+')':'');
   const item=button(label+' · '+(state==='dependent'?'Pending':proofBadgeLabels[state])""")
    html = replace_once(html, "   item.classList.add(state);box.append(item)",
                        """   item.classList.add(state);box.append(item);
   if(stopped)stoppedProofEntry(box,item,r,i,state,stopped,view.layout.meta)""")
    html = replace_once(html, '#steps .savedProofs button{', '#steps .savedProofs>button{')
    html = replace_once(html, """ $('#copy').disabled=true;
 outputView.doc=active;outputView.imports=importSet;outputView.steps=[];outputView.links.clear();
 $('#steps').replaceChildren();$('#steps').style.minHeight='';$('#proof').scrollTop=0;""",
                        ' resetProofOutput();')
    html = replace_once(html, " const panel=$('#proof'),steps=$('#steps'),view=outputView;",
                        """ const panel=$('#proof'),steps=$('#steps'),view=outputView;
 if(cut!==Infinity||view.doc!==active||view.imports!==importSet)view.report=null;""")
    html = replace_once(html, '   else steps.append(node);', """   else{
     // A reduced check can replace a gap between retained rows. Reinsert
     // each new element next to its predecessor, keeping disclosures open.
     let j=i-1;
     while(j>=0&&!view.steps[j])j--;
     steps.insertBefore(node,j<0?steps.firstChild:view.steps[j].el.nextSibling)
   }""")
    html = replace_once(html, " steps.style.minHeight='';if(panel.scrollTop!==y)panel.scrollTop=y;",
                        """ view.report=lastResult.response.pendingEdits?null:{doc:editor.state.doc,result:lastResult};
 steps.style.minHeight='';if(panel.scrollTop!==y)panel.scrollTop=y;""")
    html = replace_once(html, 'Set a limit of 1 to 600 seconds (10 minutes) for each search, including individual steps and whole proofs.',
                        'Set up to 10 hours for a search you start, including a step requested in a written proof. Automatic searches can use up to 10 minutes.')
    html = replace_once(html, ' <h3>Proof search</h3>', """ <h3>Proof search</h3>
 <p>Choose the default engine beside <b>Proof search time</b>. All engines use the same proof checker. <b>Leo</b> uses the v22 search order. <b>Anna v4</b> combines local rules, follows equations and can strengthen an induction predicate when an induction principle is available. <b>Cole</b> tries short proofs across several methods before searching deeper. <b>Lisa v1</b> uses Anna’s approach and tries Scoped rule chaining (Strategy 23) earlier. <b>Jake v1</b> searches for saturated proofs. He uses the structure of the goal and the number of places in each formulator to select relevant rules. Every use of a formulator must fill all its places. Declarations and substitution templates can still have open places. <b>Iris v2</b> recognises equality and disjunction by the structure of their inferences. She uses compressed expressions throughout automatic search and translates each solution into ordinary [ADA] steps for checking. Jake and Iris require saturated proofs. <b>Tess v1</b> uses v60 or later to combine independent rewrites in one deduction. She can also derive several premises together on the way to one conclusion. To try another engine on the gaps, change engines after the current run and choose <b>Compute all proofs</b> again.</p>
 <p>Click the [ADA] portrait beside QED to open a proof certificate. It shows the engine, search time for that proof, deduction count, Fitch depth sum and recorded strategy tree. Milo’s suggestions appear separately. The proof check reflects the current verdict, including when you have deferred confirmation.</p>
 <p>Choose <b>Proof → Next proof without A</b> to find a written proof without Ada generation credit. Choose <b>Proof → Next proof without S</b> for a non-saturated proof. Both actions skip gaps and inherited proofs. The second also skips proofs whose saturation is unknown.</p>
 <p>Choose <b>Theory → Complexity</b> to see this draft’s own complexity and rank its declarations. <b>Depth</b> starts with the proof’s own complexity and adds each local theorem’s full depth once per use. An inherited theorem can justify a step, but its proof adds no depth. <b>Substantiality</b> multiplies depth by proof complexity. Select a bar or row and choose <b>Improve proof</b>. You can also put the cursor in a proof and choose <b>Proof → Improve proof</b>. Each available engine tries the goal under your current time and badge settings. Review the old and new complexities before deciding whether to replace the proof.</p>
 <p>Open <b>View → Performance monitor</b> to inspect this tab’s CPU estimate and Lab transfers. Drag the title bar to move the panel, or minimise it while working. One busy worker represents roughly one core. The information button explains the estimate.</p>
 <p>Choose <b>View → Complexity and depth</b> to show complexity (C) and local proof depth (D) in the margin. In <b>Theory → Complexity</b>, classify results by proof complexity, depth or substantiality. Adjust the four sliders or enter the minimum scores for Lemma, Proposition and Theorem. Equal scores stay together. <b>Confirm labels</b> saves the criterion, cutoffs and labels in the .ada file for use by inheriting theories. <b>Original labels</b> restores the original wording.</p>
 <p>In Notebook, Source, the wiki, PDF and LaTeX, Leo shows the proofs of observations and all steps that use them. Other prose writers omit those proofs and steps, hiding the proof heading and closing mark when every deduction is omitted.</p>
 <p>For writers that omit steps, choose <b>View → Show omitted proof steps</b> to inspect or edit the full proof in Notebook or Source. This switch leaves PDF and LaTeX unchanged. [ADA], the saved manuscript and the checker retain every step. Theorem-definitions appear as Definition and retain their proofs.</p>
 <p>Choose <b>Proof → Revise all proofs…</b> or <b>Revise all proofs…</b> in the complexity chart. Select <b>Substantiality</b> (the default) or <b>Proof complexity</b>, then <b>Start revision</b>. Ada works in manuscript order, skipping shared or detached proofs, naming introductions and proofs she cannot verify or measure. Each available engine gets the current search time per local proof and follows your badge settings. In Substantiality mode, earlier improvements update the depths used for later comparisons. Review the verified improvements. Choose <b>Apply revisions</b> to check and apply them together or <b>Cancel</b> to keep the draft unchanged. One <b>Undo</b> restores all originals.</p>
 <p>Open <b>Proof</b> for automatic checking, inserting steps, proof strategies and deleting proofs. <b>Check after search</b> is on initially. Turn it off to insert generated steps as unchecked text. Choose <b>Confirm</b> beside a theorem or <b>Recheck all</b> when ready. Publication still requires verification. <b>Find</b> and <b>Check</b> show the time spent searching and checking generated text. For one theorem, Find shows elapsed search time. For parallel searches on different theorems, it adds the time spent by each worker.</p>
 <p><b>Compute all proofs</b> looks for missing proofs in manuscript order and keeps written proofs and conjectures. <b>Proof search time</b> sets a shared limit of up to 10 hours, including local checking. The slider moves in seconds up to one minute, then in progressively larger steps. <b>Find proof</b> gives one theorem the full selected time, up to 10 hours. Changing the time during an individual search restarts that search. Moving the slider during a batch changes its total allowance and keeps the time already spent. The countdown starts after inherited theories are ready. The main search works in order with no individual timeout. It moves on when the engine finds a proof or exhausts its methods.</p>
 <p>In <b>Proof</b>, set <b>Parallel searches</b> from 1 to 8. Under <b>Engines by stream</b>, choose a different engine for each stream or leave it on <b>Default</b>. <b>Find proof</b> uses every stream on the selected theorem. With different engines, each first tries the entire theorem briefly. Iris and Tess each continue to search the complete goal independently. The other streams can tackle subgoals and exchange deductions. The editor checks the combined result. If several searches contributed, the certificate shows how many. Raising the slider from one restarts a solo search with the remaining time. For <b>Compute all proofs</b>, use <b>On the same proof</b> to choose how many slots work together on the current theorem, including the lead. For example, with four slots and two on the same proof, two can search ahead.</p>
 <p>Extra workers can search later theorems using earlier statements provisionally. Their written proofs appear immediately. An amber <b>Pending</b> button marks proofs waiting on earlier results or verification. Stop keeps these paragraphs. With <b>Check after search</b> on, ADA checks them in order when the earlier proofs are available. You can also click Pending to check a proof yourself. Only confirmed proofs turn green.</p>
 <p>Click Ada to watch live expressions. Inside the circle, turn <b>Parallel searches</b> to change the total. During a batch, <b>On the same proof</b> sets how many work together on the current goal. Drag a dial up or down, tap its arc, use the plus and minus buttons or focus it and press the arrow keys.</p>
 <p>Each stream shows its engine, goal and current activity between expressions. Click the engine name to switch that stream to another engine for the same proof with the time left. <b>Skip</b> ends that stream’s attempt. Other streams working on the same goal can continue. If no one is left on that goal, it stays open and the batch moves on. Click outside the visualizer or press Escape to dismiss it.</p>
 <p>A flash means a search has found a proposed proof. The badge shows whether the written proof has been checked. The editor inserts each written proof beside its theorem, even when <b>Insert proof steps</b> is off. If time runs out or you choose <b>Stop</b>, those insertions stay in place. Choose <b>Compute all proofs</b> again to retry the gaps or <b>Find proof</b> to give one statement its own time limit. <b>Undo</b> removes all proofs inserted by that run in one step.</p>
 <p>Choose <b>View → Axioms first</b> for a list of axioms and axiom-definitions at the start of each theory. Follow an arrow to the original line. This view leaves the source and line numbers unchanged.</p>
 <p>Use <b>Proof → Delete proofs…</b> to choose which proofs to keep. Each checkbox represents a complete proof badge. Initially all proofs are kept. Uncheck the groups you want to remove, or choose <b>Keep none</b> to remove every separate proof. Review the counts before confirming. Sections and subsections inside the selected proofs are removed with them. The editor keeps theory headings, theorem statements, axioms and inherited theories. Undo restores the proofs together.</p>""")
    return html


def build(editor, theories, output):
    # Embed only the documents explicitly selected for this edition. This
    # also makes links work from a copy of the site opened via file://.
    catalog = {}
    for path in theories:
        if path.suffix.lower() != ".ada":
            raise ValueError(f"Expected an ADA theory, got {path.name}")
        slug = re.sub(r"_v\d+$", "", path.stem).lower()
        if slug not in RELEASES or slug in catalog:
            raise ValueError(f"Invalid or duplicate theory slug {slug!r}")
        source = path.read_text(encoding="utf-8-sig")
        if not re.search(r"^Theory \d+ \(", source, re.MULTILINE):
            raise ValueError(f"No numbered theory in {path.name}")
        original, version, parents = RELEASES[slug]
        if source != original.read_text(encoding="utf-8-sig"):
            raise ValueError(f"Expected the published edition of {slug}")
        cover = re.search(r"^// @cover v1 (.+)$", source, re.MULTILINE)
        details = json.loads(cover[1])
        catalog[slug] = {"id": slug, "file": f"{details['title']}_v{version}.ada",
                         "version": f"v{version}", "parents": parents, "title": details["title"],
                         "ancestors": ANCESTORS[slug],
                         "author": details["author"], "raw": source}

    data = json.dumps(catalog, ensure_ascii=False, separators=(",", ":"))
    data = data.replace("<", r"\u003c").replace("\u2028", r"\u2028").replace("\u2029", r"\u2029")
    # The editor and the publication validator use the same extension compiler.
    compiler = (SITE / "worker/extend.mjs").read_text(encoding="utf-8")
    compiler = replace_once(compiler, "export const ADAExtend", "const ADAExtend")
    launch = "\n".join([compiler] + [(TOOLS / name).read_text(encoding="utf-8")
                       for name in ("editor_import_updates.js", "editor_autosave.js",
                                    "editor_extend_ui.js", "editor_library.js",
                                    "editor_published_imports.js", "editor_inherited_modules.js")])
    source = editor.read_text(encoding="utf-8")
    if "# BEGIN VERIFIED IMPORT CONTEXT" in source:
        implementation = (TOOLS / "import_context.py").read_text(encoding="utf-8").rstrip()
        start = source.index("# BEGIN VERIFIED IMPORT CONTEXT\n") + len("# BEGIN VERIFIED IMPORT CONTEXT\n")
        end = source.index("# END VERIFIED IMPORT CONTEXT\n", start)
        updated = source[:start] + implementation + "\n" + source[end:]
        if updated != source and editor.resolve() == (SITE / "src/editor/ADA_Editor_v133.html").resolve():
            editor.write_text(updated, encoding="utf-8")
            source = updated
    html = web_controls(edit_cover(style_labels(source)))
    html = replace_once(html, "\n</head>\n<body>\n<header>\n",
                        f'\n{LIBRARY_STYLE}\n</head>\n<body>\n<header>\n  {LIBRARY_LINK}\n')
    html = replace_once(html, "\nload(active,true);\n}</script>",
                        "\n" + launch + "\n}</script>")
    boot = "<script>startADAEditor(ADAEditorModules)</script>"
    html = replace_once(html, boot, f'<script type="application/json" id="library-editions">{data}</script>\n'
                        f'<script src="../assets/checker-version.js?v=26"></script>\n'
                        f'<script src="../assets/contexts.js?v=36"></script>\n'
                        f'<script src="../assets/edition-stats.js?v=28"></script>\n'
                        f'<script src="../assets/cloud-editor.js?v=62"></script>\n{boot}')
    hosted = output.resolve() == (SITE / "public/editor/index.html").resolve()
    html = style_pdf(style_latex(html, replace_once), replace_once, hosted=hosted)
    output.parent.mkdir(parents=True, exist_ok=True)
    if output.resolve() in {p.resolve() for p in [editor, *theories]}:
        raise ValueError("Output cannot overwrite an editor or theory input")
    if hosted:
        from build_reader import build as build_reader
        from build_checker import build as build_checker
        from build_python_export import build_all as build_python_exports
        from build_declarations import build as build_declarations
        build_reader(editor, SITE / "public/assets/reader-model.js")
        build_checker(editor, SITE / "public/assets/publication-checker.js")
        build_python_exports(editor)
        build_declarations(editor)
        from check_editions import invalidate_if_changed
        invalidate_if_changed()
        # Pin cached contexts to this editor's own engine even if a newer
        # release goes live while the tab remains open.
        version = (SITE / 'public/assets/checker-version.js').read_text(encoding="utf-8").strip()
        integrity = {}
        exports = ['python-export', *(f'python-export-v{version}' for version in KERNELS[1:])]
        for name in ('reader-model', 'publication-checker', *exports):
            digest = hashlib.sha256((SITE / 'public/assets' / (name+'.js')).read_bytes()).digest()
            integrity[name] = 'sha256-' + base64.b64encode(digest).decode('ascii')
        html = replace_once(html, '<script src="../assets/checker-version.js?v=26"></script>',
                            f'<script>{version}window.adaCheckerIntegrity={json.dumps(integrity)};</script>')
    # Verification, publication and replay above all use the same standalone
    # source. Only the interactive editor receives the optional search module.
    from build_milo_catalogue import build as milo_catalogue
    from editor_milo import build_predictor, milo_adviser
    predictor = build_predictor(milo_catalogue())
    if output.resolve() == (SITE / 'public/editor/index.html').resolve():
        (SITE / 'public/assets/milo.js').write_text(predictor, encoding='utf-8')
        from build_milo_validation import build as build_milo_validation
        build_milo_validation(predictor)
    html = live_checks(proof_batch_controls(attach_search(html)))
    html = strategy_records(html)
    html = subsection_badges(html)
    html = theorem_creation(engine_picker(core_editor(without_boolean(html))))
    html = milo_adviser(parallel_search(html), predictor)
    from editor_languages import language_runtime
    html = language_runtime(html)
    from editor_notebook import notebook_editor
    html = notebook_editor(html, replace_once, online=True)
    from step_numbers import proof_steps
    html = proof_steps(html, replace_once)
    from grouped_conjunction import apply as grouped_parser
    html = kernel_picker(grouped_parser(editor_fresh_names.apply(html, kernel=KERNELS[-1])))
    from argument_expressions import install as argument_expressions
    html = argument_expressions(html, replace_once)
    from build_checker import install_verified_replays
    html = install_verified_replays(html)
    from editor_search_rewrite import install as install_search_rewrites
    html = install_search_rewrites(html)
    from editor_inheritance_cache import install as install_inheritance_cache
    html = install_inheritance_cache(html)
    from editor_shorter import install as shorter_proofs
    html = shorter_proofs(html)
    from editor_status import install as install_editor_status
    from editor_confirmations import install as install_confirmations
    html = install_confirmations(install_editor_status(html))
    from editor_statement_imports import install as install_statement_imports
    html = install_statement_imports(html)
    from editor_premise_modules import install as install_premise_modules
    html = install_premise_modules(html)
    from logic_convention import install as logic_display
    from conjunction_plan import manuscript
    html = manuscript(html, editor=True)
    html = logic_display(html, replace_once, editor=True)
    from editor_complexity import install as complexity_view
    html = complexity_view(html)
    from argument_regulations import install as argument_regulations
    from argument_display import install as argument_display
    from argument_ui import install as argument_ui
    html = argument_regulations(html, replace_once)
    html = argument_display(html, replace_once, editor=True)
    html = argument_ui(html, replace_once)
    from latex_view import install as latex_view
    html = latex_view(html, replace_once)
    if hosted:
        from build_publication_export import build as build_export, shared_katex
        html = shared_katex(html)
    output.write_text(opening_screen(html), encoding="utf-8")
    if hosted:
        build_export(output, SITE / "public/assets/publication-export.js")
    print(f"{output.name} · {editor.name} · {', '.join(catalog) or 'no bundled editions'}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--editor", type=Path, default=SITE / "src/editor/ADA_Editor_v133.html")
    parser.add_argument("--theories", type=Path, nargs="+", default=[item[0] for item in RELEASES.values()])
    parser.add_argument("--output", type=Path, default=SITE / "public/editor/index.html")
    args = parser.parse_args()
    build(args.editor, args.theories, args.output)
