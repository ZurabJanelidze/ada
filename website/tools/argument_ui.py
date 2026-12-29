"""Install Leo's argument controls in the interactive source editor."""
from pathlib import Path


def install(html, once):
    path = Path(__file__)
    js = path.with_suffix('.js').read_text(encoding='utf-8')
    css = path.with_suffix('.css').read_text(encoding='utf-8')
    anchor = 'class LineNo extends GutterMarker{'
    html = once(html, anchor, js + '\n' + anchor)
    html = once(html, '</head>', '<style>\n' + css + '</style>\n</head>')
    html = once(html, 'numbering,structureState,', 'numbering,argumentControls,structureState,')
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
    anchor = '   if(languageMode===\'notebook\')notebookUpdate(update);'
    html = once(html, anchor, '   if(update.docChanged)leoRememberInput(update);\n' + anchor)
    anchor = 'function edited(update){'
    html = once(html, anchor, path.with_name('leo_rewrite.js').read_text(encoding='utf-8') + '\n' + anchor)
    return html
