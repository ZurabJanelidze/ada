"""Apply the Mathematical Theory Lab [ADA] imprint to drafts exported from the web editor."""
from base64 import b64encode
from pathlib import Path


def portrait_script(*, hosted=False):
    # The Pages editor shares the site image to stay under its 25 MiB limit.
    # Local editors and the network-isolated export frame need the bytes.
    image = '../assets/ada-logo.png'
    if not hosted:
        source = Path(__file__).resolve().parents[1] / 'public/assets/ada-logo.png'
        image = 'data:image/png;base64,' + b64encode(source.read_bytes()).decode('ascii')
    return '<script type="text/plain" id="library-portrait">' + image + '</script>'


def style_pdf(html, replace_once, *, standalone=False, hosted=False):
    tools = Path(__file__).resolve().parent
    code = (tools / 'editor_pdf.js').read_text(encoding='utf-8')
    mark = '<script type="application/json" id="library-editions">'
    if standalone:
        mark = '<script>startADAEditor(ADAEditorModules)</script>'
    html = replace_once(html, mark, portrait_script(hosted=hosted) + '\n' + mark)
    running, cover = code.split('// Cover and contents\n')
    reader = html.index('async function pdfBook(model,tick)')
    start = html.index(' function running(p){', reader)
    end = html.index(' function digits(v)', start)
    html = replace_once(html, html[start:end], running)
    start = html.index(" chapter='';section=null;\n page(front,'cover');", reader)
    end = html.index(" await tick(.84,'Linking references and index'", start)
    html = replace_once(html, html[start:end], cover)
    html = replace_once(html, 'C=R-L,T=78,B=H-72;', 'C=R-L,T=87;let B=H-72;')
    abstract = " if(abstract>=0)model.abstract=rich(lines[abstract+1]);"
    html = replace_once(html, abstract, abstract + r"""
 const credits=lines.indexOf('\\begin{adaacknowledgements}');
 model.acknowledgements=credits>=0?rich(lines[credits+1]):[];""")
    html = replace_once(html, " for(const a of [coverTitle,authors,address,abstract,msc])prepare(a);",
                        " const acknowledgements=model.acknowledgements;\n"
                        " for(const a of [coverTitle,authors,address,abstract,msc,acknowledgements])prepare(a);")
    html = replace_once(html, "doc.setCreator('[ADA] Editor')", "doc.setCreator('Mathematical Theory Lab [ADA]')")
    html = replace_once(html, "function textAt(s,x,base,size=bodySize,font='R'){\n   if(!s)return;",
        """function textAt(s,x,base,size=bodySize,font='R',literal=false,ink=pageInk){
   if(!s)return;
   if(!literal&&s.includes('[ADA]')){
     for(const part of s.split(/(\\[ADA\\])/)){
       const w=width(font,size,part);
       if(part==='[ADA]')initialsAt(x,base,size,w);
       else textAt(part,x,base,size,font,true,ink);
       x+=w
     }
     return
   }""")
    html = replace_once(html, "pg.ops.push('BT 0 g /'+run.key", "pg.ops.push('BT '+ink+' /'+run.key")
    html = replace_once(html, "'q 0 G .68 w 1 J [0 4.3] 0 d '", "'q .68 G .68 w 1 J [0 4.3] 0 d '")
    return html
