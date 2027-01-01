"""Align Leo's proof heading and closing square in LaTeX editions."""


def install(html, once):
    # The trial paragraph already knows which expressions became displays.
    # After a promoted expression it is in vertical mode. Remember that
    # expression's id so that the real display owns the square.
    anchor = r'\newcount\ada@id'
    html = once(html, anchor, anchor + r"""
\newcount\ada@lastdisplay
% Keep the heading and its square together in the hanging proof margin.
\newcommand{\adaoutline}[2]{\begingroup\fboxsep=0pt\fboxrule=#2em%
  \raisebox{#2em}{\fbox{\rule{0pt}{#1em}\rule{#1em}{0pt}}}\endgroup}
\newcommand{\adaproofsquare}{\hbox{\adaoutline{.54}{.055}}}
\newcommand{\adastartproof}[1]{\makebox[0pt][l]{\hspace*{-\leftskip}%
  \makebox[${proofLabelIndent}em][l]{\textit{Proof.}}\rule{.65em}{.65em}}}
\newcommand{\adadepthopen}[1]{\makebox[.56em]{\raisebox{.07em}{\rule{.36em}{.36em}}}}
\newcommand{\adadepthclose}[1]{\makebox[.56em]{\raisebox{.07em}{\adaoutline{.27}{.045}}}}
\newcommand{\adaendproof}[1]{%
  \ifada@trial\ifvmode\global\ada@lastdisplay=\ada@id\fi\fi
  \ifnum\ada@lastdisplay=\ada@id\else
    \unskip\nobreak\hskip .5em plus 1fill\adaproofsquare
  \fi}""")
    anchor = r'\def\ada@measure{%'
    html = once(html, anchor, anchor + '\n' + r'  \global\ada@lastdisplay=\m@ne')

    # Keep the equation centered while reserving a gap at the right.
    # A multiline vbox has its reference point on the final baseline.
    anchor = r'\def\ada@show#1#2{%'
    html = once(html, anchor, r"""\def\ada@displaybody#1#2{%
  \ifdim\wd\ada@mathbox>\displaywidth
    \ada@wide{#1}{#2}%
  \else\box\ada@mathbox\fi}
""" + anchor)
    html = once(html, r"""      \ifdim\wd\ada@mathbox>\displaywidth
        \ada@wide{#1}{#2}%
      \else\box\ada@mathbox\fi""", r"""      \ifnum\ada@lastdisplay=\ada@id
        \hbox to \displaywidth{%
          \setbox\ada@line=\adaproofsquare
          \advance\displaywidth by -\dimexpr 2\wd\ada@line+1em\relax
          \hfil\ada@displaybody{#1}{#2}\hfil\llap{\adaproofsquare}}%
      \else\ada@displaybody{#1}{#2}\fi""")
    html = once(html, r'    \vcenter{\box\ada@multi}%',
                r'    \ifmmode\vcenter{\box\ada@multi}\else\box\ada@multi\fi%')

    # Explicit displays bypass the trial paragraph. Use the same unnumbered
    # AMS tag position as the traditional closing word, inside the display.
    anchor = r"""   .replace(/\\adaTail\{\}([.,;:!?)\]’”]*(?:~QED\b)?)/gu,'{$1}')"""
    return once(html, anchor, anchor + r"""
   .replace(/\\\](\s*\\endgroup)?\s*\\adaendproof\{\}/g,'\\tag*{\\adaproofsquare}\\]$1')""")
