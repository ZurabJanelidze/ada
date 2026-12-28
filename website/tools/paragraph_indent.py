"""Indent consecutive body paragraphs in the shared print model."""


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Look at the preceding printed paragraph, not the preceding source
    # line. Empty lines and hidden notes do not interrupt a run of prose.
    anchor = r'\newcommand{\adacomment}[1]{\adapar{0}{#1}}'
    change(anchor, r'\newcommand{\adaindent}{\hspace*{1.5em}}' + '\n' + anchor)
    change(r"""   lines.push('\\adacomment{'+font+commentText(text.trim(),i)+'}')""",
           r"""   const indent=active.displays.writer!=='leo'||lines.at(-1)?.startsWith('\\adacomment{')?'\\adaindent{}':'';
   lines.push('\\adacomment{'+indent+font+commentText(text.trim(),i)+'}')""")
    change("     case 'adacomment':add('comment',rich(group()));break;",
           r"""     case 'adacomment':{
       const words=group(),prefix='\\adaindent{}',firstIndent=words.startsWith(prefix);
       add('comment',rich(firstIndent?words.slice(prefix.length):words),{firstIndent});
       break
     }""")
    anchor = '   if(row.stamp||row.paragraph)words=dest(row)+words;'
    change(anchor, anchor + r"""
   if(!first&&row.paragraph&&(active.displays.writer!=='leo'||lines.at(-1)?.startsWith('\\adaproofstep{'))&&row.steps?.some(s=>s.cmd!=='qed'))
     words='\\adaindent{}'+words;""")
    change("       add(m[1]==='adastep'?'paragraph':'proof',rich(group()),{indent});",
           r"""       const words=group(),prefix='\\adaindent{}',firstIndent=words.startsWith(prefix);
       const runs=rich(firstIndent?words.slice(prefix.length):words);
       add(m[1]==='adastep'?'paragraph':'proof',runs,firstIndent?{indent,firstIndent}:{indent});""")
    if not editor:
        return html

    # The first line alone has less room. A display still has the entire
    # measure, and a continuation on the next page never restarts the indent.
    change('   return {pad,style}', """   style.firstIndent=b.firstIndent?1.5*bodySize:0;
   return {pad,style}""")
    change('function reset(){line={size,a:size*.81',
           'function reset(){line={inset:rows.length?0:style.firstIndent||0,size,a:size*.81')
    change('const spread=line.spaces?(maxWidth-line.w)/line.spaces:0;',
           'const spread=line.spaces?(maxWidth-line.inset-line.w)/line.spaces:0;')
    change('const overflow=line.w+(line.w?space:0)+word.w>maxWidth+.01;',
           'const overflow=line.inset+line.w+(line.w?space:0)+word.w>maxWidth+.01;')
    change('     if(line.w&&overflow)end(true);',
           '''     if(line.w&&overflow)end(true);
     // A single unbreakable word may need the full line.
     if(!line.w&&overflow)line.inset=0;''')
    change('if(line.w+(line.w?space:0)+total<=maxWidth+.01)return false;',
           'if(line.inset+line.w+(line.w?space:0)+total<=maxWidth+.01)return false;')
    change('     if(paper)paper.line(pg,x,y,ww,row.ht,row.size||bodySize,y+row.base);\n     drawLine(row,x,ww,link)',
           '''     const inset=row.display?0:row.inset||0;
     if(paper)paper.line(pg,x,y,ww,row.ht,row.size||bodySize,y+row.base,inset);
     drawLine(row,x+inset,ww-inset,link)''')
    return html
