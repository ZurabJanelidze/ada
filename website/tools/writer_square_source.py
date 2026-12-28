"""Render Leo's proof endings in the editable Source view."""


def install(html, once):
    html = once(html, '</head>', """<style data-editor-only>
#editor .cm-line:has(.leoSourceSquare){position:relative;padding-right:calc(var(--pad) + 1.5em)}
#editor .leoSourceSquare{position:absolute;bottom:0;right:var(--pad);font:inherit;color:inherit}
</style>
</head>""")
    marker = 'function visualDecorations(view){'
    html = once(html, marker, r"""class LeoSourceSquare extends WidgetType{
 eq(){return true}
 toDOM(){
   const node=el('span','leoSourceSquare','□');
   node.setAttribute('aria-label','End of proof');
   return node
 }
 ignoreEvent(){return false}
}
function leoSourceEnding(state,rows,i,visible,ranges){
 const row=rows[i],g=row.paragraph;
 let ending;
 if(g){
   if(!g.closed||i!==g.end&&!g.automatic)return;
   ending=row.steps.findLast(s=>s.cmd==='qed'||g.automatic&&s.easy);
   if(!ending||ending.waiting||ending.malformed)return
 }else{
   if(row.cmd!=='qed'||rows[row.owner]?.cmd!=='proof'&&rows[row.root]?.cmd!=='argument')return;
   ending=row.line
 }
 const {from,to}=ending;
 if(from<visible.from||!visibleProofMark(state,visible,to)||observationOmissions(rows).hidden.has(row))return;
 // Replace the parsed command only. Keep any witness and the text of an
 // automatic proof request visible. Editing this line restores its source.
 const raw=state.sliceDoc(from,to),widget=new LeoSourceSquare();
 if(/^\s*QED\s*\.?\s*$/i.test(raw)){
   ranges.push(Decoration.replace({widget}).range(from,to))
 }else{
   const prefix=raw.match(/^\s*QED\s+/i);
   if(prefix)ranges.push(Decoration.replace({}).range(from,from+prefix[0].length));
   ranges.push(Decoration.widget({widget,side:-1}).range(to))
 }
}
""" + marker)
    marker = '     const end=qeds&&qeds.get(i);'
    return once(html, marker, """     if(manuscriptWriters[active.displays.writer]?.proofEnd==='square')leoSourceEnding(view.state,rows,i,visible,ranges);
""" + marker)
