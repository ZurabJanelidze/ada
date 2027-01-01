"""Add an SVG output device to the editor's existing PDF compositor."""
from pathlib import Path


def paper_patch(html, once):
    # Keep the reader model, the editor's manuscript and all export options
    # independent of live drawing. Only the compositor accepts a second device.
    begin = html.index('async function pdfFormulaImages(')
    end = html.index('async function exportPDF()', begin)
    code = html[begin:end]

    def change(old, new):
        nonlocal code
        code = once(code, old, new)

    change('async function pdfFormulaImages(requests,tick=async()=>{})',
           'async function pdfFormulaImages(requests,tick=async()=>{},forPaper=false)')
    # The safety border catches overhanging strokes. Only the fallback
    # bitmap owns it. Glyphs, line breaks and adjacent punctuation use
    # the unrounded advance of the typeset expression on both devices.
    change('const {glyphs,placed}=pdfGlyphs(text,box,base,pad,em);',
           'const {glyphs,placed}=pdfGlyphs(text,box,base,0,em);')
    change('const metrics={width:pixelWidth/(em*scale),above,',
           '''const metrics={width:box.width/em,inkWidth:pixelWidth/(em*scale),inset:pad/em,
     above,''')
    change('cuts.push(tx/(em*scale));found=true;',
           '''const cut=tx/(em*scale)-metrics.inset;
             if(cut>0&&cut<metrics.width)cuts.push(cut);
             found=true;''')
    # Use the measured height for scaling so a zero-advance TeX run can
    # still draw its ink. White bitmap borders must not hide nearby text.
    change('const item=imgs[p.img],scale=(p.full||p.w)/item.width;',
           'const item=imgs[p.img],scale=(p.a+p.d)/(item.above+item.below);')
    change('BitsPerComponent:8,ColorSpace:\'DeviceGray\',Interpolate:true',
           "BitsPerComponent:8,ColorSpace:'DeviceGray',Interpolate:true,Mask:[255,255]")
    change("num(p.full||p.w)+' 0 0 '+num(h)+' '+num(origin)",
           "num(item.inkWidth*scale)+' 0 0 '+num(h)+' '+num(origin-item.inset*scale)")
    # Ordinary typeset letters are already vector glyphs. The bitmap
    # still owns fraction bars, paths, rules, and unplaced fallback text.
    # Use the very same selector as paint() so the two paths cannot drift.
    start = code.index("if(n.matches('.frac-line,") + len("if(n.matches(")
    selector = code[start:code.index(")){", start)]
    change(' function paint(n,text,placed){',
           ' const paintedElements=' + selector + ';\n function paint(n,text,placed){')
    change('if(n.matches(' + selector + ')){', 'if(n.matches(paintedElements)){')
    change('   const levels=mask(placed);', '''   if(forPaper&&placed.size===text.size&&!root.matches(paintedElements)&&
       !root.querySelector('svg,'+paintedElements))return {...metrics,cuts,ink:null};
   const levels=mask(placed);
   if(forPaper)return {...metrics,cuts,ink:levels.some(k=>k!==255)?canvas.toDataURL():null};''')
    change('async function pdfBook(model,tick){', '''async function pdfBook(model,tick,paper=null){
 const measureImages=paper?paper.measure:pdfFormulaImages;
 const romanFace=key=>paper?(pdfRomanFonts[key]||pdfRomanSupplement[key]):pdfRomanFace(ctx,key);''')
    # Screen layout needs font advances, never a PDF document, metadata,
    # encoded strings or page objects. Keep export on its original path.
    change('const doc=await PDFDocument.create(),ctx=doc.context;',
           'const doc=paper?null:await PDFDocument.create(),ctx=doc?.context;')
    change(" doc.setTitle(title||'ADA');", " if(doc){doc.setTitle(title||'ADA');")
    change("doc.setProducer('[ADA] · pdf-lib');", "doc.setProducer('[ADA] · pdf-lib')}")
    change('if(hex)runs.push({key,data:PDFHexString.of(hex),w:w/1000});',
           'if(paper?w:hex)runs.push({key,data:paper?null:PDFHexString.of(hex),w:w/1000});')
    change('w+=f.widths[id-32];hex+=id.toString', 'w+=f.widths[id-32];if(!paper)hex+=id.toString')
    change('const face=fonts[font]??=pdfRomanFace(ctx,font);', 'const face=fonts[font]??=romanFace(font);')
    change('const f=fonts[k]??=pdfRomanFace(ctx,k);','const f=fonts[k]??=romanFace(k);')
    change('const imgs=await pdfFormulaImages(requests,','const imgs=await measureImages(requests,')
    change('const extra=await pdfFormulaImages(requests.slice(imgs.length),',
           'const extra=await measureImages(requests.slice(imgs.length),')
    change('   group.push(pg);y=top', '''   group.push(pg);y=top;
   if(paper)paper.begin(pg,W,H)''')
    change('   for(const run of wordRuns(font,s)){', '''   if(paper)return paper.text(pg,s,x,base,size,font,ink);
   for(const run of wordRuns(font,s)){''')
    change(' function lineAt(x,y1,x2,y2,w=.42){',''' function lineAt(x,y1,x2,y2,w=.42){
   if(paper)return paper.rule(pg,x,y1,x2,y2,w);''')
    change(' function drawFormula(p,x,baseline){',''' function drawFormula(p,x,baseline){
   if(paper)return paper.formula(pg,imgs[p.img],p,x,baseline);''')
    change('function reset(){line={a:size*.81', 'function reset(){line={size,a:size*.81')
    change('     drawLine(row,x,ww,link)', '''     if(paper)paper.line(pg,x,y,ww,row.ht,row.size||bodySize,y+row.base);
     drawLine(row,x,ww,link)''')
    change('   const left=L+(C-w)/2,top=y+47;', '''   const left=L+(C-w)/2,top=y+47;
   if(paper)paper.graph(pg,plate,left,top);''')
    # The graph label renderer uses a local coordinate system whose baseline
    # origin in the PDF is H. Compensate for the scale before translating.
    change('       y=H-hh/2;', '''       y=H-hh/2;
       if(paper)paper.label(pg,x,H-base-zoom*H,zoom);''')
    change('       y=startY;pg.ops.push', '''       if(paper)paper.label(null);
       y=startY;pg.ops.push''')

    # Use the same painted portrait, wordmark, running matter and leader dots.
    change('const artwork=await publicationArtwork().catch(()=>null);',
           '''const artwork=paper?await notebookArtwork(publicationArtwork):await publicationArtwork().catch(()=>null);''')
    change("    const image=await doc.embedPng(node.toDataURL('image/png'));", """    if(paper){
      art[name]={href:node.toDataURL('image/png'),w:node.width/em,h:node.height/em};return
    }
    const image=await doc.embedPng(node.toDataURL('image/png'));""")
    change('  const object=artwork[key];','''  const object=artwork[key];
  if(paper)return paper.art(pg,object,x,top,w,h,false,key,base);''')
    change('  pg.images.add(image.id);','''  if(paper)return paper.art(pg,image,x+offset*size,top+offset*size,image.w*size,image.h*size,true);
  pg.images.add(image.id);''')
    change('function hairline(at){',"""function hairline(at){
  if(paper)return paper.rule(pg,L,at,R,at,.45,'#b9b6c7');""")
    change('     const begin=x+last.w+6;',"""     const begin=x+last.w+6;
     if(paper&&to>begin+10)paper.rule(pg,begin,base-1,to-6,base-1,.68,'#adadad',true);""")
    # Share the cover's dotted leaders and folio alignment. The local
    # contents point forward, so fill the page numbers after pagination.
    footer = '''   jump(id,x,start===pg?top:y-last.ht,R-x,start===pg?y-top:last.ht);
   y+=3.5
 }'''
    contents = Path(__file__).with_name('section_contents.js').read_text(encoding='utf-8')
    change(footer, ' }\n' + contents)
    change('   const no=digits(id);', '   listingEnd(last,x,base,id,number);\n' + footer + '''
 function listingEnd(last,x,base,id,number){
   const no=digits(id);''')
    change("     need(height(rows)+before+(following?.kind==='localGraph'?following.plate.h+85:following?.kind==='subsection'?67:38));",
           """     const outline=b.subsections&&sectionOutline(b.subsections);
     const reserve=following?.kind==='localGraph'?following.plate.h+85:following?.kind==='subsection'?67:38;
     const headingSpace=height(rows)+before;
     need(headingSpace+(outline?outlineReserve(outline,headingSpace,reserve):reserve));""")
    # An opening moved to a fresh page inherits the previous running head
    # until we know which section starts the page.
    change("if(!pg.section)pg.section=section", "if(!pg.section||y<=T+.01)pg.section=section")
    change("     mark(b.id);mark(headings.get(b));put(rows);y+=big?5:4;continue",
           """     mark(b.id);mark(headings.get(b));put(rows);y+=big?5:4;
     if(outline)putOutline(outline);
     continue""")
    change(" for(const p of main)running(p);",
           " finishOutlines();\n for(const p of main)running(p);")

    # A literal command in Raw mode is editable text, not the imprint.
    change("if(!literal&&s.includes('[ADA]'))", "if(!literal&&font!=='NbRaw'&&font!=='NbFormula'&&s.includes('[ADA]'))")
    # Keep literal [ADA] runs in the compositor, with the same fixed
    # advance for line wrapping, painting and caret hit testing.
    change('     if(!run.text){out.push(run);continue}',
           '     if(!run.text||paper&&(run.nbRaw||run.nbFormula)){out.push(run);continue}')
    change(' function width(font,size,s){', ''' function width(font,size,s){
   if(paper&&font==='NbFormula')return nbFormulaWidth(s,size);
   if(paper&&font==='NbRaw')return nbRawAdvance(size)*Array.from(s).length;''')
    change("     const font='R'+(r.bold||head||style.bold?",
           "     const font=paper&&r.nbRaw?'NbRaw':paper&&r.nbFormula?'NbFormula':'R'+(r.bold||head||style.bold?")
    # Keep spaces inside a short inline expression. A longer expression
    # wraps like prose, and manual lines have already been separated.
    anchor = '     if(!r.text)continue;'
    change(anchor, anchor + r'''
     if(paper&&r.nbPhrase){
       add({text:r.text,font,size:em,link,w:width(font,em,r.text)});
       continue
     }
     if(paper&&r.keepInline&&(r.nbFormula||r.nbRaw)&&/\S +\S/u.test(r.text)){
       const text=r.text.trim(),w=width(font,em,text);
       if(w<=maxWidth){
         if(r.text.startsWith(' ')){commit();space=width(font,em,' ')}
         add({text,font,size:em,link,w});
         if(r.text.endsWith(' ')){commit();space=width(font,em,' ')}
         continue
       }
     }''')

    # PDF readers can concatenate separate text draws when copying a
    # heading. Keep the label, space and address together, leaving any
    # parenthesised title free to wrap. Notebook maps each word for edits.
    anchor = r'     const chunks=r.text.split(/(\n|[^\S\n]+)/u);'
    change(anchor, anchor + r'''
     if(!paper&&head&&chunks[1]===' '&&/^(?:[A-Z]+\d*\.)?\d+(?:\.\d+)*\.?$/u.test(chunks[2]))
       chunks.splice(0,3,chunks.slice(0,3).join(''));''')

    # Measure and draw an individual paragraph between complete layouts.
    # Use the exact same line breaking and math promotion rules as the book.
    change(" await tick(.71,'Laying out the manuscript',true);", """ if(paper&&model.nbLine){
   const b=blocks[0],{pad,style}=bodyLayout(b);
   page(main,'normal',model.nbLine.y);paper.scope(b);
   put(linesFor(b.runs,style,C-pad),L+pad);
   return paper.finish(main,targets)
 }
 await tick(.71,'Laying out the manuscript',true);""")
    # Body folios start at one regardless of the number of cover sheets.
    # A cover edit needs only the previously measured heading destinations.
    change(" await tick(.71,'Laying out the manuscript',true);", """ if(paper&&model.nbFront){
   for(const {ref,b} of toc)if(b.destination)targets.set(ref,b.destination)
 }else{
 await tick(.71,'Laying out the manuscript',true);""")
    change(' for(const p of main)running(p);', ''' for(const p of main)running(p);
 }''')
    # Tag only actual manuscript rows for editing. The automatically generated
    # index, references, running heads, graphs and contents remain print matter.
    change(' for(const [i,b] of blocks.entries()){',''' for(const [i,b] of blocks.entries()){
   if(paper)paper.scope(Number.isInteger(b.nbFrom)&&!b.plate?b:null);''')
    # Leading blank lines should sit above the first theory heading rather
    # than force a page break just before it. Retain normal overflow pages.
    change(" await tick(.71,'Laying out the manuscript',true);",
           """ const firstContent=paper?blocks.findIndex(b=>!b.nbBlank):0;
 await tick(.71,'Laying out the manuscript',true);""")
    change("     page(main,'opening',91);", """     if(paper&&i===firstContent&&i>0&&pg&&y+95<B){
       pg.kind='opening';pg.chapter=chapter;pg.section=section;
       y+=Math.max(10,91-T)
     }else page(main,'opening',91);""")
    change('     mark(b.id,0);mark(headings.get(b),0);','''     mark(b.id,0);mark(headings.get(b),0);
     if(paper&&b.label)paper.line(pg,L,y-10,C,15,b.label.startsWith('Theory')?20:bodySize,y);''')
    change(' if(!main.length)throw Error("Add some text to the document before exporting.");',''' if(paper){
   paper.scope(null);
   if(!main.length)next()
 }
 if(!main.length)throw Error("Add some text to the document before exporting.");''')
    change('  put(frontRows(runs,style),L,C,extra)',"""  if(paper)paper.scope(null,runs===coverTitle?'title':runs===authors?'author':
      runs===address?'address':runs===abstract?'abstract':'msc');
  put(frontRows(runs,style),L,C,extra);
  if(paper)paper.scope(null)""")
    change("    pageInk='.11 .098 .153 rg';put(rows,L,C,extra)", """    if(paper)paper.scope(null,'acknowledgements');
    pageInk='.11 .098 .153 rg';put(rows,L,C,extra);
    if(paper)paper.scope(null)""")
    change(' const sheets=[...front,...main];', ''' const sheets=[...front,...main];
 if(paper)return paper.finish(sheets,targets,toc);''')
    device = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    return html[:begin] + code + device + '\n' + html[end:]
