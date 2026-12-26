"""Display subsection coverage without changing the manuscript or proof data."""
from pathlib import Path

from build_reader import once


def subsection_ranges(html):
    ranges, widgets = Path(__file__).with_suffix('.js').read_text(encoding='utf-8').split('// Editor widgets\n')
    # Shared by the editor and the on-demand publication exporter.
    marker = 'function refreshNumbering(){'
    html = once(html, marker, ranges + marker)
    marker = 'function visualDecorations(view){'
    html = once(html, marker, widgets + marker)
    marker = "     if(busy.has(n)||(!active.displays.renderAll&&row.cmd==='notation')||row.waiting&&!row.cluster)continue;"
    html = once(html, marker, """     if(row.cluster?.kind==='Subsection')subsectionDecorations(view.state,displayNumbering(rows),i,visible,ranges);
""" + marker)
    html = once(html, '     if(end&&end.to>=visible.from&&end.to<=visible.to)',
                '     if(end&&visibleProofMark(view.state,visible,end.to))')
    # A collapsed section and its expanded summaries use displayHeading.
    marker = '   appendMarkedText(node,text,[],headingSpans(text,env));'
    html = once(html, marker, """
   const content=subsectionContent(nums,i);
   const body=content?.wrapped?text.slice(0,-1):text;
   appendMarkedText(node,body,[],headingSpans(body,env));
   if(content?.range){
     node.append(subsectionLabel(content.range));
     if(content.wrapped)node.append(')');
     if(!prefix&&subsectionBadged(editor.state.doc,content))node.append(subsectionBadge())
   }""")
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
    # A preceding edit can move the endpoints even with default numbering.
    marker = '       if(changedFrom(tr)>=at||!active.displays?.numberSections&&!active.displays?.numberSubsections)return;'
    html = once(html, marker, '       if(changedFrom(tr)>=at)return;')
    marker = '       const renumbered=list=>list.some(e=>e.children&&('
    html = once(html, marker, marker + """
         subsectionRange(previous,at+e.offset)!==subsectionRange(next,at+e.offset)||""")
    return once(html, '</head>', """<style data-editor-only>
.subsectionRange{white-space:pre;font-variant-numeric:tabular-nums;font-weight:500}
.adaBadgePortrait.adaSubsectionBadge{--ada-badge-size:1.05em;vertical-align:-.15em;margin-inline:.45em .18em;
 box-shadow:0 0 0 1px #fff,0 0 0 2px #e98eaf}
@media print{.adaSubsectionBadge{display:none}}
</style>
</head>""")
