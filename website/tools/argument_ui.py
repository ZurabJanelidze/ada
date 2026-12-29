"""Install Leo's argument controls in the interactive source editor."""
from pathlib import Path


def install(html, once):
    path = Path(__file__)
    js = path.with_suffix('.js').read_text(encoding='utf-8')
    css = path.with_suffix('.css').read_text(encoding='utf-8')
    anchor = ' let result=math.expand(raw);if(result===raw)return false;'
    html = once(html, anchor, r''' if(!expr&&leoArgumentInput()){
   if(raw==='\\proof'||raw==='\\qed')return leoSourceProofMacro(view,raw);
   if(leoDepthCommand.test(raw)&&structure(state.doc).rows[line.number-1]?.paragraph)return false
 }
''' + anchor)
    anchor = 'class LineNo extends GutterMarker{'
    html = once(html, anchor, js + '\n' + anchor)
    html = once(html, '</head>', '<style>\n' + css + '</style>\n</head>')
    html = once(html, 'numbering,structureState,', 'numbering,argumentControls,leoWordHistory,structureState,')
    html = once(html, 'function syncTextStyles(){', 'function syncTextStyles(){\n syncLeoRewrite();')
    # A change of reader can change sentence boundaries without changing a
    # single character in the document. Rebuild structure before redisplay.
    html = once(html, ' active.displays=next;\n if(next.writer',
                """ const changeReader=(active.displays?.writer==='leo')!==(next.writer==='leo');
 active.displays=next;
 if(changeReader){
   docMaps=new WeakMap();
   languageCache=null;
   vocabulary=null
 }
 if(next.writer""")
    # Source decorations are computed before update listeners. Mark the
    # committed author's text before painting either editing surface.
    anchor = "new EditorView({state,parent:$('#editor')})"
    html = once(html, anchor, """new EditorView({state,parent:$('#editor'),dispatchTransactions(transactions,view){
     for(const tr of transactions)if(tr.docChanged)leoRememberInput(tr);
     view.update(transactions)
   }})""")
    anchor = 'function edited(update){'
    html = once(html, anchor, path.with_name('leo_rewrite.js').read_text(encoding='utf-8') + '\n' + anchor)
    from leo_fitch import install as fitch
    return fitch(html, once)
