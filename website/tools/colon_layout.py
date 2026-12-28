"""Fit a continuous expression immediately following an outer colon."""
from pathlib import Path


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Comments already identify inline formulas, explicit displays and prose.
    # Use the exact same spans as the regular comment renderer.
    parts = 'publicationProseSpans(text,commentSpans(text,visualEnv(i)))'
    if 'notebook?nbRawSpans(text,' + parts in html:
        parts = 'notebook?nbRawSpans(text,' + parts + ',true):' + parts
    change('   for(const part of ' + parts + '){',
           '   const env=visualEnv(i),ordered=' + parts.replace('visualEnv(i)', 'env') + ''';
   if(env?.convention===3){
     const layout=colonLayout(text,0,ordered,prose,null,env);
     if(layout)return layout
   }
   for(const part of ordered){''')
    code = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    offset = code.index(' function colonLayout(')
    shared = 'function readerSpans(text,marks,env,declaration=false){'
    # The wiki and the edition downloader extract only the reading code.
    # Put the same bracket scanner there for all three builds.
    raw = Path(__file__).with_name('notebook_raw.js').read_text(encoding='utf-8')
    scanner = raw[raw.index('function nbRawRanges('):raw.index('// Raw text owns')]
    if scanner in html:
        change(scanner, '')
    change(shared, scanner + code[:offset] + shared)
    anchor = ' function visible(unit,env,declaration=false,from=0,parts=[]){'
    change(anchor, code[offset:] + anchor)
    change('   for(const part of publicationSpans(raw,parts.concat(spans).sort((a,b)=>a.from-b.from))){',
           '''   const ordered=publicationSpans(raw,parts.concat(spans).sort((a,b)=>a.from-b.from));
   if(!declaration&&(env?.convention===3||unit.equivalences?.length)){
     const layout=colonLayout(raw,from,ordered,gap,marks,env,unit.equivalences);
     if(layout)return layout
   }
   for(const part of ordered){''')
    # A final QED must stay with the concluding sentence in both renderers.
    anchor = '   // Keep QED with the concluding sentence or its final displayed formula.'
    change(anchor, r'''   if(i<=proofEnd&&/\}\s+QED$/.test(words)){
     const last=words.lastIndexOf('\\adacolon{');
     if(last>=0&&diagramRead(words,last+9).end===words.search(/\s+QED$/))
       words=words.replace(/\}\s+QED$/,forPDF?' QED}':'~QED}')
   }
''' + anchor)

    # The existing trial paragraph already distinguishes inline from a
    # line break before a measured box. Disable nested list promotion and
    # use ordinary breakable text and math for a tail wider than the page.
    anchor = r'\def\ada@show#1#2{%'
    change(anchor, r'''\def\adacolon#1{\begingroup
  \let\adalist\@firstofone
  \setbox\ada@mathbox=\hbox{\let\ada@liststyle\displaystyle\ada@listbox{#1}}%
  \ifdim\wd\ada@mathbox>\dimexpr\hsize-\leftskip\relax
    \unskip\hfil\break
    \let\adaexpr\ada@listitem #1%
  \else
    \ada@fit{\ada@listbox{#1}}{}%
  \fi
  \endgroup}
''' + anchor)
    change("       }else if(cmd==='adalist'){",
           """       }else if(cmd==='adacolon'){
         scan(group(),{...style,colon:++listId})
       }else if(cmd==='adalist'){""")
    # Reuse the actual paper/font measurements and final indented width.
    # When the entire tail wraps, no individual operand is promoted again.
    change('   function promoteList(first,last){\n     if(word.w||last<=first)return false;',
           '''   function promoteList(first,last,colon=false){
     if(colon)commit();
     else if(word.w||last<=first)return false;''')
    change('       if(r.formula&&!r.block&&r.img!=null){',
           '       if((r.formula||colon)&&!r.block&&r.img!=null){')
    if 'function nbRawAdvance(size)' in html:
        # Match the width and face of an inline native expression when
        # measuring and centering its standalone counterpart.
        change("         const font='R'+(r.bold||r.heading||style.bold?",
               "         const font=paper&&r.nbRaw?'NbRaw':'R'+(r.bold||r.heading||style.bold?")
    change('         parts.push({img:r.img,formula:r.tex,link,w});total+=w',
           '''         parts.push({img:r.img,formula:r.tex,link,w,a:size*im.above,d:size*im.below});total+=w''')
    change('     if(line.w+(line.w?space:0)+total<=maxWidth+.01)return false;',
           '''     if(line.w+(line.w?space:0)+total<=maxWidth+.01)return false;
     if(colon&&total>maxWidth+.01){end();return false}''')
    change('     if(wide>maxWidth+.01)return false;',
           '     if(wide>maxWidth+.01){if(colon)end();return false}')
    change('     if(style.autoDisplay&&r.series&&r.series!==stream[i-1]?.series){',
           '''     if(style.autoDisplay&&r.colon){
       if(r.colon!==stream[i-1]?.colon){
         let last=i;
         while(stream[last+1]?.colon===r.colon)last++;
         if(promoteList(i,last,true)){i=last;continue}
       }
     }else if(style.autoDisplay&&r.series&&r.series!==stream[i-1]?.series){''')
    change('       if(style.autoDisplay&&r.formula){',
           '       if(style.autoDisplay&&r.formula&&(!r.colon||r.block)){')
    return html
