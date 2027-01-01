"""Leo's proof and depth marks in the shared manuscript and print compositor."""


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Distinguish end commands from the same words in the author's prose.
    # Move a witness in front of the mark without changing its source offsets.
    anchor = ' function paragraph(row,i){'
    change(anchor, r""" const squareProofs=manuscriptWriters[active.displays.writer]?.proofEnd==='square';
 const usesSquares=row=>squareProofs||row.paragraph?.leo;
 function squareEnding(row){
   if(!usesSquares(row))return false;
   if(!row.paragraph)return row.cmd==='qed'&&!row.waiting&&(rows[row.owner]?.cmd==='proof'||rows[row.root]?.cmd==='argument');
   const end=row.steps?.at(-1);
   return row.paragraph.closed&&end&&!end.waiting&&!end.malformed&&!end.comment&&
     (end.cmd==='qed'||row.paragraph.automatic&&end.easy)
 }
""" + anchor)
    # The first visible step owns the opening, including when a proof
    # begins at a part heading. Preserve titles on named explicit arguments.
    anchor = ' const proofRanges=new Map();'
    change('if(block&&!block.depth)proofRanges.set(argument.index,block.end)',
           'if(block&&!block.depth&&!block.argumentBody)proofRanges.set(argument.index,block.end)')
    change(anchor, r""" const proofOpening=row=>usesSquares(row)?'\\adastartproof{}':'\\textit{Proof.} ';
""" + anchor)
    point = "   if(row.cmd==='proof'&&!row.depth&&theoremWords.has(rows[i-1]?.cmd)&&"
    change(point,r"   if(row.cmd==='proof'&&!row.depth&&(theoremWords.has(rows[i-1]?.cmd)||squareProofs&&/^\s*Proof\b/i.test(row.line.text))&&")
    for body in ('words', 'title'):
        change(r"(first?'\\textit{Proof.} ':'')+" + body, r"(first?proofOpening(row):'')+" + body)
    point = '   const first=proofRanges.has(i),row=rows[i];'
    change(point, point + """
   if(usesSquares(row)&&(first||i<=proofEnd))indent=Math.max(1.5,indent);""")
    point = r"step=cmd==='proof'&&caption==='Proof.'?'\\textit{Proof.}'"
    change(point, r"step=cmd==='proof'&&caption==='Proof.'?(squareProofs&&proofRanges.has(i)?' ':'\\textit{Proof.}')")
    # Both headings attach the opening mark to the first visible step.
    change("""   if(row.proofGroup?.attached){
     const first=row.proofGroup.steps.find(""", """   const body=row.proofGroup||row.argumentBody;
   if(body){
     const first=body.steps.find(""")
    change('proofRanges.set(first.physical,row.proofGroup.end)', 'proofRanges.set(first.physical,body.end)')
    # Dedicated runs keep the shapes independent of font support and
    # distinguish them from ordinary notation or black squares in comments.
    point = "       }else if(cmd==='adadest'){"
    change(point, """       }else if(cmd==='adastartproof'){
         group();runs.push({leoStart:true})
       }else if(cmd==='adadepthopen'||cmd==='adadepthclose'){
         group();runs.push({leoShift:cmd==='adadepthopen'?'open':'close'})
""" + point)
    anchor = "     const rendered=unit?visible(unit,env,false,0,links(ctx,step.index,text))"
    change(anchor,anchor.replace('const rendered','let rendered'))
    anchor = "     // Render the legacy spelling after resolving references at their source offsets."
    change(anchor, r"""     if(step.cmd==='qed'&&squareEnding(row)&&step===row.steps.at(-1)){
       const witness=text.match(/^\s*QED\s+(\p{L}[\p{L}\p{N}′_]*)\s*(\.?)\s*$/iu);
       rendered=witness?inlineMath(readerTex(witness[1]))+witness[2]:rendered.replace(/^\s*QED\b\s*\.?\s*/i,'')
     }
""" + anchor)
    anchor = r"   if(cmd==='qed'&&!waiting)step+='\\hfill\\(\\square\\)';"
    change(anchor, anchor.replace("step+=", "step+=squareEnding(row)?' ':"))
    anchor = "   if(row.stamp||row.paragraph)words=dest(row)+words;"
    change(anchor, r"""   if(squareEnding(row)){
     const mark='\\adaendproof{}';
     // A closing command on its own line belongs to the preceding step.
     if(!first&&!words.replace(/\\adadest\{[\d.]+\}/g,'').trim()&&/^\\ada(?:proof)?step\{/.test(lines.at(-1))){
       lines[lines.length-1]=lines.at(-1).slice(0,-1)+words.trim()+mark+'}';
       return
     }
     words=words.trimEnd()+mark
   }
""" + anchor)
    anchor = r"""       const words=group(),prefix='\\adaindent{}',firstIndent=words.startsWith(prefix);
       const runs=rich(firstIndent?words.slice(prefix.length):words);"""
    change(anchor, r"""       const raw=group(),suffix='\\adaendproof{}',finish=raw.endsWith(suffix);
       const words=finish?raw.slice(0,-suffix.length):raw,prefix='\\adaindent{}',firstIndent=words.startsWith(prefix);
       const runs=rich(firstIndent?words.slice(prefix.length):words);
       if(finish)runs.push({text:' QED',leoEnd:true});""")
    # Keep the starting depth on the paragraph, including continuations.
    # A single-row Notebook refresh must not depend on earlier pages having
    # been typeset. The checker and the editable text never see these breaks.
    point = "   lines.push(command+'{'+indent+'}{'+(first?proofOpening(row):'')+words+'}')"
    change(point, """   if(active.displays.indentSubarguments!==false&&row.paragraph?.manualDepth){
     const depth=leoDepthAt(rows,i,'')-1;
     if(depth||row.argumentMarkers?.some(m=>m.kind==='open'||m.kind==='close'))
       (lines.proofDepths??=new Map()).set(lines.length,depth)
   }
""" + point)
    point = "       add(m[1]==='adastep'?'paragraph':'proof',runs,firstIndent?{indent,firstIndent}:{indent});"
    change(point, point + """
       if(lines.proofDepths?.has(at))blocks.at(-1).proofDepth=lines.proofDepths.get(at);""")
    if not editor:
        return html

    # Use a separate semantic run for the wiki and its proof badges.
    # In print, reserve space only when composing the very last word.
    change('   for(const run of runs){\n     if(run.tex!==undefined){',
           '   for(const run of runs){\n     if(run.leoEnd||run.leoStart)continue;\n     if(run.tex!==undefined){')
    # Reserve 3 em for the label before the existing square. Set this on
    # each proof block so mixed manuscripts can use square and ordinary
    # proofs, and the same margin survives edits and manual line breaks.
    change('indent=Math.max(1.5,indent);', 'indent=proofLabelIndent+Math.max(1.5,indent);')
    change('Math.min(10,row.depth*1.5+(sub?1:0))',
           '(Math.min(10,row.depth*1.5+(sub?1:0))+(usesSquares(row)?proofLabelIndent:0))')
    change(r"lines.push('\\adaproofstep{1.5}{'+label",
           r"lines.push('\\adaproofstep{'+(1.5+(usesSquares(row)?proofLabelIndent:0))+'}{'+label")
    anchor = 'function latexDocument('
    change(anchor, 'const proofLabelIndent=3,proofSquareWidth=.65;\n' + anchor)
    change('   return {pad,style}', '''   style.leoStart=!!b.runs[0]?.leoStart;
   style.proofEnd=!!b.runs.at(-1)?.leoEnd;
   return {pad,style}''')
    change('   const rows=[];\n   let line,word,space;',
           '''   const rows=[],reserve=style.proofEnd?size*1.35:0;
   let line,word,space;''')
    change('     const items=stream.slice(first,last+1);',
           '''     const items=stream.slice(first,last+1),closing=last===stream.length-1?reserve:0;''')
    change('line.w?space:0)+total<=maxWidth+.01', 'line.w?space:0)+total+closing<=maxWidth+.01')
    change('if(wide>maxWidth+.01){if(colon)', 'if(wide+closing>maxWidth+.01){if(colon)')
    # A long final colon expression may be fragmented by mathParts
    # without visiting displayWord. Keep the punctuation beside it too.
    change('       const parts=mathParts(r.img,link,maxWidth);', r'''       let limit=maxWidth;
       if(reserve&&r.colon&&i>=stream.length-2){
         const stop=stream[i+1]?.text;
         if(i===stream.length-1)limit-=reserve;
         else if(stop&&/^[.,;:!?]+$/.test(stop))limit-=reserve+width(font,em,stop)
       }
       const parts=mathParts(r.img,link,Math.max(size,limit));''')
    change('   commit();end();return rows', '''   if(reserve&&word.parts.length)word.w+=reserve;
   commit();end();
   if(style.leoStart){
     if(!rows.length)end(false,true);
     rows[0].leoStart=true
   }
   if(reserve&&rows.length)rows.at(-1).proofEnd=reserve;
   return rows''')
    anchor = '     if(r.dest!=null)add({dest:String(r.dest),w:0});'
    change(anchor, """     if(r.leoShift){
       add({leoShift:r.leoShift,size,w:.56*size});
       continue
     }
""" + anchor)
    # All dimensions describe the outer ink. An outlined square is
    # inset by half its stroke so it matches the corresponding solid one.
    anchor = ' function drawLine(row,x,ww,link){'
    change(anchor, """ function proofMark(kind,x,baseline,size){
   const start=kind==='start',side=size*(start?proofSquareWidth:.36),stroke=kind==='close'?size*.045:0;
   const left=x+(start?0:.1*size)+stroke/2;
   const top=baseline-(start?side:.43*size)+stroke/2,w=side-stroke;
   if(paper)paper.proofMark(pg,kind,left,top,w,stroke,baseline,size,L);
   else pg.ops.push('q '+(stroke?'0 G '+num(stroke)+' w ':'0 g ')+num(left)+' '+num(H-top-w)+' '+num(w)+' '+num(w)+(stroke?' re S Q':' re f Q'))
 }
""" + anchor)
    change('     if(p.img!=null)drawFormula(p,x,baseline);',
           """     if(p.leoShift)proofMark(p.leoShift,x,baseline,p.size);
     else if(p.img!=null)drawFormula(p,x,baseline);""")
    change('   if(row.display)x+=(ww-row.w)/2;', '''   if(row.leoStart){
     if(!paper)textAt('Proof.',L,baseline,bodySize,'RItalic');
     proofMark('start',L+proofLabelIndent*bodySize,baseline,bodySize)
   }
   if(row.proofEnd){
     const side=bodySize*proofSquareWidth,stroke=.6,left=x+ww-side+stroke/2,top=baseline-side+stroke/2;
     if(paper)paper.square(pg,left,top,side-stroke,stroke);
     else pg.ops.push('q 0 G '+num(stroke)+' w '+num(left)+' '+num(H-baseline+stroke/2)+' '+num(side-stroke)+' '+num(side-stroke)+' re S Q')
   }
   if(row.display)x+=row.proofEnd?Math.max(0,Math.min((ww-row.w)/2,ww-row.w-row.proofEnd)):(ww-row.w)/2;''')
    anchor = '       lines[lines.length-1]=lines.at(-1).slice(0,-1)+words.trim()+mark+'
    change(anchor, '       if(nbRows)(notebook.proofEndSources??=new Map()).set(lines.length-1,i);\n' + anchor)
    anchor = '       block.nbFrom=block.nbTo=source;'
    change(anchor, anchor + '''
       const end=notebook.proofEndSources?.get(at);
       if(end!=null)block.proofEndSource=end;''')
    from writer_square_tex import install as square_tex
    html = square_tex(html, once)
    from writer_square_source import install as source_square
    return source_square(html, once)
