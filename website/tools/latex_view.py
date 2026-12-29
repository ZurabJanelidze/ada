"""Editor-only TeX edition. Keep the source and verification records independent."""
def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # The optional field travels with the editable file. A display-only
    # reader ignores it, like other editor-specific state.
    anchor = ' if(data.latexUnpinned!==undefined){'
    change(anchor, """ const draft=data.latexDraft;
 if(typeof draft?.text==='string'&&draft.text.length<=4000000&&
    typeof draft.base==='string'&&/^[a-z0-9]{1,8}\\.[a-z0-9]{1,8}$/.test(draft.base))
   result.latexDraft={text:draft.text,base:draft.base};
""" + anchor)
    anchor = 'function hasDisplays(data){return data&&('
    change(anchor, anchor + '!!data.latexDraft||')
    anchor = 'function saveDisplays(data=active.displays){\n const next=displayData(data);'
    change(anchor, anchor + """
 if(next&&active.displays?.latexDraft)next.latexDraft=active.displays.latexDraft;""")
    anchor = 'function commitInput(){'
    change(anchor, anchor + '\n latexView?.flush();')
    anchor = " $('#undo').disabled=!undoDepth(s);$('#redo').disabled=!redoDepth(s);"
    change(anchor, anchor + '\n latexView?.position();')
    anchor = 'async function exportPDF(){'
    change(anchor, anchor + "\n if(latexView)return $('#exportNativeTex').click();")
    anchor = 'async function exportLatex(){'
    change(anchor, anchor + '\n if(latexView)return latexView.download();')
    anchor = '     tex=nbNativeDocument()'
    change(anchor, '     tex=latexView?latexView.text():nbNativeDocument()')
    return html
