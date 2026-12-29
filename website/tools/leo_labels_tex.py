"""Select Leo's proof labels using the actual TeX paragraph and font."""


def install(html, once):
    # Only the two producers of numbered proof labels can opt in. Leave
    # custom names, comments and the rich-text input to the PDF alone.
    anchor = ' function printedStepMark(label){'
    html = once(html, anchor, r""" function proofTermTeX(label,full){
   if(forPDF||active.displays.writer!=='leo'||!label)return full;
   const role=label.match(/^\(?(Assumption|Conclusion) \d+\)?\.?$/)?.[1];
   if(!role)return full;
   const choices=role==='Assumption'?['Assump.','A.']:['Conc','C.'];
   // Each alternative carries the same destination and part number.
   return '\\adaproofterm{'+full+'}'+choices.map(s=>'{'+full.replace(role,s)+'}').join('')
 }
""" + anchor + r"""
   if(!forPDF)return proofTermTeX(label,plain(label));""")
    anchor = "     out.push({from,to:to+part.length,ref:link(target,plain(text+(active.displays.showPartNumbers===false?'':displayedPart(target,part))),part)})"
    html = once(html, anchor, """     const ref=link(target,plain(text+(active.displays.showPartNumbers===false?'':displayedPart(target,part))),part);
     out.push({from,to:to+part.length,ref:proofTermTeX(local,ref)})""")

    # The current trial already measures both the paragraph and the
    # formulas it would promote. Compare against that result before
    # committing a promotion. Keep choices local to this paragraph.
    html = once(html, r'\def\ada@measure{%', r"""\newcount\ada@term
\newcount\ada@candidate
\newcount\ada@cost
\newcount\ada@best
\newcommand{\adaproofterm}[3]{%
  \global\advance\ada@term\@ne
  \mbox{\ifcsname ada@term@\the\ada@term\endcsname
    \ifnum\csname ada@term@\the\ada@term\endcsname=\@ne #2\else #3\fi
  \else #1\fi}}
\def\ada@trialpar{%
  \global\ada@term=\z@ \global\ada@cost=\z@""")
    anchor = r'\setbox\ada@line=\lastbox\ada@checkline'
    html = once(html, anchor, anchor + r'\global\advance\ada@cost\tw@')
    anchor = r'  \ifnum\ada@first>\z@'
    html = once(html, anchor, r"""  % Two units per line, one more for a pending display.
  \ifnum\ada@first>\z@ \global\advance\ada@cost\@ne\fi}
\def\ada@tryterms#1{%
  \ada@candidate=\ada@term
  \loop
    \ifnum\ada@best>\tw@
      \unless\ifcsname ada@term@\the\ada@candidate\endcsname
        \expandafter\def\csname ada@term@\the\ada@candidate\endcsname{#1}%
        \ada@trialpar
        \ifnum\ada@cost<\ada@best
          \ada@best=\ada@cost
        \else
          \expandafter\let\csname ada@term@\the\ada@candidate\endcsname\@undefined
        \fi
      \fi
    \fi
    \advance\ada@candidate\m@ne
  \ifnum\ada@candidate>\z@ \repeat}
\def\ada@measure{%
  \ada@trialpar
  \ifnum\ada@term>\z@ \ifnum\ada@cost>\tw@
    \ada@best=\ada@cost
    \ada@tryterms{1}\ada@tryterms{2}%
    % Restore the formula and last-line measurements after a rejected trial.
    \ada@trialpar
  \fi\fi
""" + anchor)
    anchor = r"""  \ada@measure
  \global\ada@id=\z@"""
    return once(html, anchor, anchor + r' \global\ada@term=\z@')
