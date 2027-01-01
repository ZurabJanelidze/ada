"""Keep an author's inline math inline, including in mixed proof paragraphs."""


def install(html, once):
    # The book and the Notebook share a LaTeX intermediate. Carry the
    # decision on each formula instead of switching the whole page or
    # paragraph. A literal display or diagram takes its own block path.
    anchor = ' function inlineMath(body){'
    html = once(html, anchor, r''' let manualInline=false;
 function authoredLayout(row,step,render){
   const before=manualInline,owner=manuscriptAuthorship(step||row);
   manualInline=!!row&&(/[\u200a\u2003]/.test(row.line.text)||
     owner!=='writer'&&(!!owner||!!step&&leoKeepsWords(row.paragraph,step,owner)));
   try{return render()}finally{manualInline=before}
 }
''' + anchor + r'''
   if(manualInline){
     const expr='\\('+body+'\\)';
     return forPDF?'\\adainline{'+expr+'}':'{\\mdseries\\upshape\\unboldmath'+expr+'}'
   }''')
    anchor = ' function visible(unit,env,declaration=false,from=0,parts=[]){'
    html = once(html, anchor, anchor + '''
   return authoredLayout(unit.rows[unit.i],unit.step,()=>visibleRuns(unit,env,declaration,from,parts))
 }
 function visibleRuns(unit,env,declaration,from,parts){''')
    anchor = ' function commentText(text,i){'
    # Even an imported comment with no recorded authorship is the
    # author's prose. Only explicit display delimiters can center math.
    html = once(html, anchor, anchor + r'''
   if(notebook)return '\\adainline{'+nbTextLine(text,prose,escape,renderPart,true)+'}';
   return authoredLayout(rows[i],null,()=>commentRuns(text,i))
 }
 function commentRuns(text,i){''')
    html = once(html, '   if(env?.convention===3){\n     const layout=colonLayout(text,',
                '   if(!manualInline&&env?.convention===3){\n     const layout=colonLayout(text,')
    html = once(html, 'if(!declaration&&(env?.convention===3||unit.equivalences?.length)){',
                'if(!manualInline&&!declaration&&(env?.convention===3||unit.equivalences?.length)){')
    anchor = "       }else if(cmd==='adacolon'){"
    html = once(html, anchor, """       }else if(cmd==='adainline'){
         scan(group(),{...style,keepInline:true})
""" + anchor)
    html = once(html, 'if(style.autoDisplay&&r.formula&&(!r.colon||r.block)){',
                'if(style.autoDisplay&&!r.keepInline&&r.formula&&(!r.colon||r.block)){')
    return html
