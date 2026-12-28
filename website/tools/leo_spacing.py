"""Fit near-full lines without changing words, letters or formula sizes."""


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Store the selected writer with this layout, including a pending PDF.
    change('const model={blocks,generated,title:name,',
           "const model={blocks,leoSpacing:active.displays.writer==='leo',generated,title:name,")
    anchor = '   style.proofEnd=!!b.runs.at(-1)?.leoEnd;'
    change(anchor, anchor + """
   style.leo=model.leoSpacing&&style.autoDisplay&&style.justify;""")
    # Short last lines stay ragged. Never stretch the gap before a proof
    # square: only the preceding words may share the spare measure.
    change('     line.extra=style.justify&&justify&&spread>0&&spread<=size*.34?spread:0;',
           '''     const near=style.leo&&line.spaces>=2&&spread*line.spaces<=size;
     const limit=justify ? .34 : .075;
     line.extra=style.justify&&(justify||near)&&spread>0&&spread<=size*limit?spread:0;''')
    change('   commit();end();\n   if(reserve&&rows.length)rows.at(-1).proofEnd=reserve;',
           '''   commit();
   if(style.leo&&line.parts.length)line.w+=reserve;
   end();
   if(reserve&&rows.length)rows.at(-1).proofEnd=reserve;''')
    # Use the same calculation in the early display pass and final pass.
    # Shrink only ordinary interword gaps, at most once on any given line.
    anchor = '   function commit(){\n     if(!word.parts.length)return;'
    change(anchor, '''   function tighten(width,over){
     if(!style.leo||line.tight||!line.w||width>Math.min(size*14,maxWidth*.38)||
        over<=0||over>Math.min(size*.7,maxWidth*.02))return false;
     const ordinary=w=>w>=.2*size&&w<.5*size;
     const gaps=line.parts.filter(p=>p.gap&&ordinary(p.w));
     const pending=ordinary(space),count=gaps.length+Number(pending);
     if(count<2||over>size*.05*count)return false;
     const amount=over/count;
     for(const p of gaps)p.w-=amount;
     line.w-=gaps.length*amount;
     if(pending)space-=amount;
     line.tight=true;
     return true
   }
   // If a short expression still overflows, move its short verbal lead
   // with it. A colon, a complete list or an equivalence keeps its own
   // display rules. Move destination anchors along with their words.
   function wrapLead(){
     if(!space||word.w>Math.min(size*12,maxWidth*.32)||
        !word.parts.some(p=>p.formula)||word.parts.some(p=>p.block||p.series||
          p.formula&&/(?:Leftrightarrow|iff|⇔)/.test(p.formula)))return false;
     const parts=line.parts;
     let cut=-1,width=space+word.w,lead='';
     for(let j=parts.length-1;j>0;j--){
       const p=parts[j];
       if(p.img!=null||p.gap&&p.w>size*.55)break;
       if(p.gap){
         if(!lead||width>maxWidth*.6||lead.length>34)break;
         if(/[.!?;]$/.test(parts[j-1].text||'')){cut=j;break}
         if(/^(?:(?:hence|thus|so|conversely,?) )?(?:if|then|let|suppose|assume|we have|we obtain|it follows that|suppose that|this shows that)$/i.test(lead))cut=j;
         lead=' '+lead
       }else if(p.text)lead=p.text+lead;
       width+=p.w
     }
     if(cut<1)return false;
     const pending=space;
     line.parts=parts.slice(0,cut);
     line.w=line.parts.reduce((sum,p)=>sum+p.w,0);
     line.spaces=line.parts.filter(p=>p.gap).length;
     end(true);
     for(const part of parts.slice(cut+1)){
       insert(part);
       if(part.gap)line.spaces++
     }
     space=pending;
     return true
   }
''' + anchor)
    change('     const overflow=line.inset+line.w+(line.w?space:0)+word.w>maxWidth+.01;',
           '''     const over=line.inset+line.w+(line.w?space:0)+word.w-maxWidth;
     const overflow=over>.01&&(word.parts.some(p=>p.block)||!tighten(word.w,over))&&
       !(style.leo&&wrapLead());''')
    change('     if(line.inset+line.w+(line.w?space:0)+total+closing<=maxWidth+.01)return false;',
           '''     const over=line.inset+line.w+(line.w?space:0)+total+closing-maxWidth;
     if(over<=.01||tighten(total,over))return false;''')

    # At the first line box of the bottom-up TeX scan, any formula
    # markers below it have already been read. Measure without rightskip
    # and parfillskip and accept only a line within the word elasticity.
    anchor = r'\newif\ifada@trial'
    change(anchor, anchor + r'''
\newif\ifada@leo
\newif\ifada@filllast
\newbox\ada@natural
\def\ada@lastline{%
  \let\ada@checkline\relax
  \ifada@leo
    \setbox\ada@natural=\hbox{\unhcopy\ada@line\unskip\unskip}%
    \ifdim\wd\ada@natural<\hsize
      \ifdim\wd\ada@natural>\dimexpr\hsize-1em\relax
        \setbox\ada@natural=\hbox to \hsize{\unhbox\ada@natural}%
        \ifnum\badness<101 \global\ada@filllasttrue\fi
      \fi
    \fi
  \fi}''')
    change(r'    \ada@scan}%',
           r'    \global\ada@filllastfalse\let\ada@checkline\ada@lastline\ada@scan}%')
    change(r'\lastnodetype=1 \setbox\ada@line=\lastbox\ada@pair',
           r'\lastnodetype=1 \setbox\ada@line=\lastbox\ada@checkline\ada@pair')
    # Cancel the ragged-right fill on the final line only. All preceding
    # breaks are still measured using the document's original rightskip.
    anchor = r'''  \ada@measure
  \global\ada@id=\z@'''
    change(anchor, anchor + r'''
  \ifada@filllast\parfillskip=\z@ plus -1fil\relax\fi''')
    anchor = r'  \tolerance=1400\relax\emergencystretch=5em\relax'
    change(anchor, anchor + r'''
  ${active.displays.writer==='leo'?'\\ada@leotrue':''}%
  \ifada@leo
    % Prefer one line with a modest adjustment over two ragged lines.
    \linepenalty=260\relax
    \spaceskip=\fontdimen2\font plus .075em minus .05em\relax
    \xspaceskip=\spaceskip
  \fi''')
    # A small penalty favours slight compression over a break immediately
    # before a short, intact formula. Honour explicit nonbreaking spaces.
    change(r'''      \vadjust{\penalty\numexpr100000+\ada@id\relax}%
      \hskip\ada@space
      \vadjust{\penalty\numexpr200000+\ada@id\relax}%''',
           r'''      \ifada@trial\vadjust{\penalty\numexpr100000+\ada@id\relax}\fi
      \ifada@leo\ifdim\wd\ada@mathbox<14em \penalty300\fi\fi
      \hskip\ada@space
      \ifada@trial\vadjust{\penalty\numexpr200000+\ada@id\relax}\fi''')
    change(r'    \ifada@trial\ifinner\else\ada@mark\fi\fi',
           r'    \ifinner\else\ifada@trial\ada@mark\else\ifada@leo\ada@mark\fi\fi\fi')
    return html
