"""Fit near-full lines with measured word spacing and shorter proof labels."""


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Store the selected writer with this layout, including a pending PDF.
    change('const model={blocks,generated,title:name,',
           "const model={blocks,leoSpacing:active.displays.writer==='leo',generated,title:name,")
    anchor = '   style.proofEnd=!!b.runs.at(-1)?.leoEnd;'
    change(anchor, anchor + """
   style.proofStart=(b.kind==='proof'||b.kind==='proofHeading')&&b.runs[0]?.italic&&b.runs[0].text==='Proof.';
   style.leo=model.leoSpacing&&style.autoDisplay&&style.justify;
   style.leoLabels=style.leo&&b.kind!=='comment';""")
    # The space after the italic proof heading is one word space.
    # Only gaps in the body participate in fitting and justification.
    change('     if(line.w&&space){insert({gap:true,w:space});line.spaces++}',
           '''     if(line.w&&space){
       const fixed=style.proofStart&&!rows.length&&line.parts.length===1;
       insert({gap:true,fixed,w:space});
       if(!fixed)line.spaces++
     }''')
    change('     if(p.gap){x+=p.w+row.extra;continue}',
           '     if(p.gap){x+=p.w+(p.fixed?0:row.extra);continue}')
    # Short last lines stay ragged. Never stretch the gap before a proof
    # square: only the preceding words may share the spare measure.
    change('     line.extra=style.justify&&justify&&spread>0&&spread<=size*.34?spread:0;',
           '''     const near=style.leo&&line.spaces>=2&&spread*line.spaces<=size;
     const limit=justify ? .34 : .075;
     line.extra=style.justify&&(justify||near)&&spread>0&&spread<=size*limit?spread:0;''')
    change('   commit();end();\n   if(reserve&&rows.length)rows.at(-1).proofEnd=reserve;',
           '''   commit(true);
   if(style.leo&&line.parts.length)line.w+=reserve;
   end();
   if(reserve&&rows.length)rows.at(-1).proofEnd=reserve;''')
    # A number stays attached to its semantic label, including when the
    # incoming label itself would otherwise fall across the line break.
    anchor = '     const chunks=r.text.split(/(\\n|[^\\S\\n]+)/u);'
    change(anchor, r'''     if(style.leoLabels&&(r.stepMark||link!=null)){
       const label=/^(\(?)(Assumption|Conclusion)( \d+\)?\.?)$/.exec(r.text);
       if(label){
         const forms=label[2]==='Assumption'?['Assump.','A.']:['Conc','C.'];
         add({text:r.text,font,size:em,link,w:width(font,em,r.text),
              shorter:forms.map(name=>label[1]+name+label[3])});
         continue
       }
     }
''' + anchor)
    # Use the same calculation in the early display pass and final pass.
    # Shrink only ordinary interword gaps, at most once on any given line.
    anchor = '   function commit(){\n     if(!word.parts.length)return;'
    change(anchor, '''   function tighten(width,over){
     if(!style.leo||line.tight||!line.w||width>Math.min(size*14,maxWidth*.38)||
        over<=0||over>Math.min(size*.7,maxWidth*.02))return false;
     const ordinary=w=>w>=.2*size&&w<.5*size;
     const gaps=line.parts.filter(p=>p.gap&&!p.fixed&&ordinary(p.w));
     const pending=ordinary(space)&&!(style.proofStart&&!rows.length&&line.parts.length===1),count=gaps.length+Number(pending);
     if(count<2||over>size*.05*count)return false;
     const amount=over/count;
     for(const p of gaps)p.w-=amount;
     line.w-=gaps.length*amount;
     if(pending)space-=amount;
     line.tight=true;
     return true
   }
   // Try ordinary spacing first. Only change the local ink if the next
   // word or intact formula actually fits. A failed trial must not affect
   // later lines, the other measuring pass, or the reference target.
   function fitInline(w,over,incoming=[],last=false){
     if(over<=.01||tighten(w,over))return true;
     if(!style.leoLabels||!line.w)return false;
     const remaining=maxWidth-line.inset-line.w;
     // Already close enough for the normal justification of a running
     // line. Prefer the full name unless a formula or the ending fits.
     if(incoming.length&&!last&&!incoming.some(p=>p.formula)&&
        remaining<=Math.min(size,line.spaces*size*.075))return false;
     const labels=[...line.parts,...incoming].filter(p=>p.shorter).reverse();
     for(let level=0;level<2;level++)for(const p of labels){
       const text=p.shorter[level];
       if(!text)continue;
       const next=width(p.font,p.size,text),saved=p.w-next;
       if(saved<=0)continue;
       const pending=incoming.includes(p);
       // Do not exchange a small gap for an even larger one.
       if(saved-over>=remaining)continue;
       if(saved<over-.01&&!tighten(pending?w-saved:w,over-saved))continue;
       p.text=text;p.w=next;p.shorter[level]=null;
       if(pending)word.w-=saved;
       else line.w-=saved;
       return true
     }
     return false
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
     line.spaces=line.parts.filter(p=>p.gap&&!p.fixed).length;
     end(true);
     for(const part of parts.slice(cut+1)){
       insert(part);
       if(part.gap&&!part.fixed)line.spaces++
     }
     space=pending;
     return true
   }
''' + anchor.replace('commit()', 'commit(last=false)'))
    change('     const overflow=line.inset+line.w+(line.w?space:0)+word.w>maxWidth+.01;',
           '''     const over=line.inset+line.w+(line.w?space:0)+word.w-maxWidth;
     const overflow=over>.01&&(word.parts.some(p=>p.block)||!fitInline(word.w,over,word.parts,last))&&
       !(style.leo&&wrapLead());''')
    change('     if(line.inset+line.w+(line.w?space:0)+total+closing<=maxWidth+.01)return false;',
           '''     const over=line.inset+line.w+(line.w?space:0)+total+closing-maxWidth;
     if(fitInline(total,over))return false;''')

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
