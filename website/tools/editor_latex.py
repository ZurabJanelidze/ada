"""Embed the Mathematical Theory Lab [ADA] manuscript design in the editor's standalone .tex downloads."""
from pathlib import Path
import json

TEMPLATE = Path(__file__).resolve().parents[1] / "src" / "template"


def manuscript_style():
    # A .tex download must work without another file. Keep the official
    # portrait when the author has the artwork from a publication source ZIP.
    style = (TEMPLATE / "ada-library.sty").read_text(encoding="utf-8")
    style = style[style.index(r"\RequirePackage"):style.index(r"\newcommand{\ADAcover}")]
    style = style.replace("Published by", "Prepared with")
    # Keep the imprint rule and logo together if a long outline runs over.
    style = style.replace(r"\ada@bar\vskip 13pt", r"\ada@bar\nobreak\vskip 13pt")
    node = style.index(r"\node[inner sep")
    end = style.index(r"\end{pgfinterruptboundingbox}", node)
    style = style[:node] + r"""\IfFileExists{ada-logo.png}{%
          """ + style[node:end].rstrip() + r"""}{%
          \fill[ADAInk] (50,50) circle[radius=50pt];
          \filldraw[fill=ADABerry,draw=ADAPink,line width=3pt]
            (50,85)--(85,50)--(50,15)--(15,50)--cycle;
          \draw[white,line width=2pt] (50,85)--(50,15) (15,50)--(85,50)
            (50,72)--(72,50)--(50,28)--(28,50)--cycle;}
      """ + style[end:]
    style = style.replace(r"\def\l@section", r"""\def\numberline##1{##1\enspace}%
  \def\l@part##1##2{\ada@entry{{\bfseries ##1}}{##2}}%
  \def\l@section""")
    return ("\n" + (TEMPLATE / "wordlinks.tex").read_text(encoding="utf-8")
            + "\\makeatletter\n" + style + r"""
% The title, affiliations, classifications and abstract are all optional.
\newcommand{\adaaddress}{\ADAaffiliations}
\newcommand{\adacoverfont}{\ada@size{47}{52}\ada@tracking{-2.5}}
\newenvironment{abstract}{\vskip 23pt\ada@heading{Abstract}\vskip 6pt
  \ada@style\color{ADAType}\ada@size{10.7}{15.5}}{\par}
\newcommand{\ADAmanuscript}{%
  \thispagestyle{adacover}\parindent=0pt\parskip=0pt
  \phantomsection\pdfbookmark[0]{Title and contents}{ada.home}\par
  \vspace*{0pt}%
  {\raggedright\ada@style\adacoverfont\adaprinttitle{\@title}\par}%
  \ifx\@author\@empty\else\nobreak\vskip 11pt
    {\raggedright\ada@style\ada@size{16}{20}\@author\par}\fi
  \ifx\ada@affiliations\@empty\else\nobreak\vskip 20.359pt
    {\raggedright\ada@style\color{ADAGray}\ada@size{9.4}{14}\ada@affiliations\par}\fi}
\newcommand{\adacontents}{\vskip 24pt\ada@overview}
\makeatother
\hypersetup{pdfcreator={Mathematical Theory Lab [ADA]},bookmarksopen=false,pdfstartview=Fit}
\ADAversion{Manuscript}
""")


# Apply this after the PDF model has returned. It is important to leave
# the parser's existing line numbers and metadata convention unchanged.
FORMAT = r"""
 const manuscriptStyle=STYLE_SOURCE;
 const sections=lines.filter(line=>/^\\(part|section)(?:\{|\[)/.test(line)).length;
 const chapters=lines.filter(line=>line.startsWith('\\chapter{'));
 const theories=rows.filter(row=>row.cmd==='theory'&&!row.depth);
 const single=theories.length===1?theories[0]:null;
 const series=single&&/^[1-9]\d{0,8}$/.test(single.stamp)?
   (active.displays.showTheoryNumbers===false?'Theory':'Theory '+single.stamp):'Manuscript';
 const skip=sections&&single&&chapters.length&&chapters[0].startsWith('\\chapter{'+title+'}')?plates.length:-1;
 const settings=['\\ADAseries{'+series+'}','\\renewcommand{\\ADAintrochapters}{'+skip+'}'];
 if(sections+chapters.length+plates.length>17)settings.push('\\renewcommand{\\ADAcontentsleading}{14.5}');
 if(title.length>17)settings.push('\\renewcommand{\\adacoverfont}{\\fontsize{30}{35}\\selectfont}');
 let preamble=lines[0].replace('top=29mm,bottom=27mm','top=31mm,bottom=25mm')
   .replace('headheight=18pt','headheight=27pt')
   .replace('\\usepackage[monochrome]{xcolor}','\\usepackage{xcolor}')
   .replace(/^\\renewcommand\{\\adacoverfont\}.*\n/m,'');
 for(const [start,end] of [['\\newcommand{\\adacoverfont}', '% A chapter in the back matter'],
                            ['% Keep short front matter','\\makeatother']]){
   const a=preamble.indexOf(start),b=preamble.indexOf(end,a);
   preamble=preamble.slice(0,a)+preamble.slice(b)
 }
 lines[0]=preamble.replace('\\title{',()=>manuscriptStyle+settings.join('\n')+'\n\\title{');
 const titleStart=lines.indexOf('\\maketitle');
 lines.splice(titleStart,2,'\\begingroup','\\ADAmanuscript');
 const contents=lines.indexOf('\\adacontents');
 if(!sections&&!chapters.length&&!plates.length)lines[contents]='';
 lines.splice(lines.indexOf('\\mainmatter'),0,'\\adaimprint','\\endgroup','\\clearpage');
"""


def style_latex(html, replace_once):
    # Imports include both logical parents and independently cited editions.
    # Preserve bibliography numbers and match each directive to its own root.
    html = replace_once(html, r"""       const items=inherited.map(r=>'\\adaref{'+r.n+'}{'+plain(r.item.title)+'~['+r.number+']}');
       lines.push((forPDF?'{\\small\\sffamily ':'{')+'Inherited theories\\quad '+items.join('\\qquad ')+'\\par}\\medskip')""",
        r"""       const target=row.sectionTheory&&rows.find(r=>r.sectionTheory===row.sectionTheory&&r.cmd==='extract from theory')?.sectionCommand;
       const cited=inherited.find(r=>target==='Extract from Theory '+r.item.alias);
       const group=(label,refs)=>{
         if(!refs.length)return;
         const items=refs.map(r=>'\\adaref{'+r.n+'}{'+plain(r.item.title)+'~['+r.number+']}');
         lines.push((forPDF?'{\\small\\sffamily ':'{')+label+'\\quad '+items.join('\\qquad ')+'\\par}\\medskip')
       };
       group('Inherited theories',inherited.filter(r=>r!==cited));
       if(cited&&!notebook)group('Extracts from',[cited])""")
    marker = "   const {cmd,waiting}=row,stamp=nums.stamp(row);"
    html = replace_once(html, marker, marker + """
   if(!notebook&&cmd==='extract from theory'&&inherited.some(r=>row.sectionCommand==='Extract from Theory '+r.item.alias))return;""")
    # Both exporters consume the same escaped cover text and validated math.
    contents = r" lines.push('\\begingroup','\\setlength{\\parskip}{0pt}','\\adacontents','\\endgroup'"
    html = replace_once(html, contents + r",'\\mainmatter');", contents + r""");
 if(cover.acknowledgements){
   const paragraphs=cover.acknowledgements.split(/\n\s*\n/).map(p=>
     p.split('\n').map(coverText).join('\\\\{}\n'));
   lines.push('\\begin{adaacknowledgements}',paragraphs.join('\n\\par\n'),'\\end{adaacknowledgements}')
 }
 lines.push('\\mainmatter');""")
    anchor = " if(forPDF)return {lines,cover,title,pdfEquations,needed,generated,plates,localPlates,headingLabels};"
    if html.count(anchor) != 1:
        raise ValueError("Check LaTeX export integration after updating the editor")
    style = manuscript_style().replace(r"\makeatother", r"\let\adaimprint\ada@imprint" + "\n" + r"\makeatother")
    for part in (r"\newcommand{\adacoverfont}", "% A chapter in the back matter",
                 "% Keep short front matter", r"\makeatother"):
        if part not in html:
            raise ValueError(f"Missing preamble boundary {part}")
    insert = FORMAT.replace("STYLE_SOURCE", json.dumps(style))
    html = html.replace(anchor, anchor + insert)
    # Brand the literal name in prose without rewriting user mathematics.
    plain = " function plain(s){\n   return escape(s).replace(/[₀-₉]+"
    if html.count(plain) != 1:
        raise ValueError("Check LaTeX prose escaping")
    return html.replace(plain, r""" function plain(s){
   return escape(s).replace(/\[ADA\]/g,forPDF?'[ADA]':'\\ADA{}').replace(/[₀-₉]+""")
