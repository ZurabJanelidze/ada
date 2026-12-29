"""Render Leo's proof boundaries in the editable Source view."""


def install(html, once):
    html = once(html, '</head>', """<style data-editor-only>
#editor .cm-line:has(.leoSourceStart){position:relative;background-image:none}
#editor .cm-line:not(.nested):has(.leoSourceStart){padding-left:calc(var(--pad) + 1.5em)}
#editor .leoSourceStart{position:absolute;top:0;left:var(--pad);font:inherit;text-indent:0;color:inherit}
#editor .cm-line:has(.leoSourceSquare){position:relative;padding-right:calc(var(--pad) + 1.5em)}
#editor .leoSourceSquare{position:absolute;bottom:0;right:var(--pad);font:inherit;color:inherit}
</style>
</head>""")
    marker = 'function visualDecorations(view){'
    html = once(html, marker, r"""class LeoSourceSquare extends WidgetType{
 constructor(start=false){super();this.start=start}
 eq(other){return this.start===other.start}
 toDOM(){
   const node=el('span',this.start?'leoSourceStart':'leoSourceSquare',this.start?'■':'□');
   node.setAttribute('aria-label',this.start?'Start of proof':'End of proof');
   return node
 }
 ignoreEvent(){return false}
}
function leoSourceBeginning(state,rows,i,visible,ranges){
 const {line,paragraph,steps,cmd,depth}=rows[i],from=line.from;
 let width=0;
 if(paragraph?.attached){
   // An introductory note can belong to the parser's paragraph while
   // remaining outside the proof. Begin at the first actual proof row.
   if(nbFirstProofRow(paragraph)!==i)return;
   const header=steps.find(s=>s.argumentMarker==='header');
   if(header)width=header.to-from+line.text.slice(header.to-from).match(/^\s*/)[0].length
 }else{
   // Preserve the label and name of a numbered proof, and never touch
   // named subarguments, references or a literal “Proof.” in a comment.
   if(cmd!=='proof'||depth)return;
   width=line.text.match(/^\s*Proof(?:\.\s*|\s+)/i)?.[0].length;
   if(!width)return
 }
 if(!visibleProofMark(state,visible,from)||from+width>visible.to||
    observationOmissions(rows).hidden.has(rows[i]))return;
 const widget=new LeoSourceSquare(true);
 ranges.push(width?Decoration.replace({widget}).range(from,from+width):
   Decoration.widget({widget,side:-1}).range(from))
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
    return once(html, marker, """     if(manuscriptWriters[active.displays.writer]?.proofEnd==='square'){
       leoSourceBeginning(view.state,rows,i,visible,ranges);
       leoSourceEnding(view.state,rows,i,visible,ranges)
     }
""" + marker)
