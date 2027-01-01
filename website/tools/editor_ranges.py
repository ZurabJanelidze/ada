"""Display subsection proof badges in the source and folded contents."""
from pathlib import Path

from build_reader import once


def subsection_badges(html):
    widgets = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    marker = 'function visualDecorations(view){'
    html = once(html, marker, widgets + marker)
    marker = "     if(busy.has(n)||(!active.displays.renderAll&&row.cmd==='notation')||row.waiting&&!row.cluster)continue;"
    html = once(html, marker, """     if(row.cluster?.kind==='Subsection')subsectionDecorations(view.state,rows,i,visible,ranges);
""" + marker)
    html = once(html, '     if(end&&end.to>=visible.from&&end.to<=visible.to)',
                '     if(end&&visibleProofMark(view.state,visible,end.to))')
    # A collapsed section and its expanded summaries use displayHeading.
    marker = '   appendMarkedText(node,text,[],headingSpans(text,env));'
    html = once(html, marker, marker + """
   const code=!prefix&&subsectionCode(editor.state,nums.rows,i);
   if(code)node.append(subsectionBadge(code))""")
    # A cached result can be restored without a new checker response. Let
    # the existing debounced proof projection refresh the visible marks.
    marker = '   if(owner!==active||doc!==editor.state.doc||lastResult)return;'
    html = once(html, marker, """   if(owner!==active||doc!==editor.state.doc)return;
   if(lastResult){
     if(proofRecord?.base?.generated?.size||proofRecord?.base?.formerOrigins?.size){
       currentProofView();
       editor.dispatch({effects:originRedraw.of(null)})
     }
     return
   }""")
    marker = """   if(update.transactions.some(t=>t.effects.some(e=>e.is(proofVerdicts))))
     for(const page of update.view.dom.querySelectorAll('.fitchPage'))page.refreshOrigin?.();"""
    html = once(html, marker, """   if(update.transactions.some(t=>t.effects.some(e=>e.is(proofVerdicts)||e.is(originRedraw)))){
     for(const page of update.view.dom.querySelectorAll('.fitchPage'))page.refreshOrigin?.();
     refreshSubsectionBadges(update.view)
   }""")
    # Named theories number their headings even with the display options off.
    marker = '       if(changedFrom(tr)>=at||!active.displays?.numberSections&&!active.displays?.numberSubsections)return;'
    html = once(html, marker, '       if(changedFrom(tr)>=at)return;')
    return once(html, '</head>', """<style data-editor-only>
@media print{.adaSubsectionBadge{display:none}}
</style>
</head>""")
