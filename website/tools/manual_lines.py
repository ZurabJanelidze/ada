"""Keep author-selected baselines inside a single notebook/PDF paragraph."""
from pathlib import Path


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # A whitespace marker at the end of a step should survive the same
    # trimming that removes normal word spaces before punctuation and QED.
    change(" function plain(s){\n   return escape(s)", r""" let manualRow='';
 function plain(s){
   if(manualRow&&s.includes('\u200a'))return s.split('\u200a').map(plain).join('\\adasoft{}');
   return escape(s)""")
    change("       }else if(cmd==='adacolon'){", r"""       }else if(cmd==='adasoft'){
         group();text('\u200a')
       }else if(cmd==='adacolon'){""")
    # Without display templates, expression() handles the entire formula
    # itself. Preserve breaks even inside an unfinished parenthesis.
    change(" function expression(s){", r""" function expression(s){
   if(manualRow&&s.includes('\u200a'))return s.split('\u200a').map(expression).join('\\adasoft{}');""")
    # Treat the bullet marker like a protected reference. Preserve the
    # author's dash in the text stream for editing and replace it only
    # when laying out that baseline. Otherwise math reads "- P(x)" as
    # subtraction, potentially joining it to the previous expression.
    anchor = "   const marks=parts.length?unit.marks.concat(parts.map(p=>({...p,cls:'citation'}))):unit.marks;"
    change(anchor, r"""   if(manualRow&&raw.includes('\u200a')&&raw.includes('-')){
     const items=[];
     let start=0;
     // The step reader trims the space on a newly inserted, empty
     // bullet. Keep it in the layout scan, including just before QED.
     const scan=raw.endsWith('-')&&manualRow.includes(raw+' ')?raw+' ':raw;
     for(const marker of leoSoftBullets(scan)){
       if(marker){
         const offset=start+marker[0].indexOf('-');
         items.push({from:offset,to:Math.min(raw.length,start+marker[0].length),ref:marker[1]+' '})
       }
       start=raw.indexOf('\u200a',start)+1
     }
     if(items.length){parts=parts.concat(items);unit.softList=true}
   }
""" + anchor)
    change("if(!refs.length&&!proofDetailEdits(raw,unit.marks).length)return expression(manuscript(text))+stop;",
           "if(!manualRow&&!refs.length&&!proofDetailEdits(raw,unit.marks).length)return expression(manuscript(text))+stop;")
    # A single typeset expression may span the soft break in the input.
    # Split before building TeX so each side owns its own measured formula.
    change(" function renderPart(part,raw){", r""" function renderPart(part,raw){
   if(manualRow&&raw.includes('\u200a')){
     const original=raw.slice(part.from,part.to);
     if(original.includes('\u200a')){
       if(!part.tex||part.nbRaw!==undefined)return plain(original);
       return original.split('\u200a').map(s=>{
         const piece=s.trim().replace(/^(?:\{\{|\$\$?)|(?:\}\}|\$\$?)$/g,'');
         return piece?inlineMath(readerTex(piece)):''
       }).join('\\adasoft{}')
     }
   }""")
    change(" function colonLayout(raw,from,spans,gap,marks,env,equivalences){",
           r""" function colonLayout(raw,from,spans,gap,marks,env,equivalences){
   if(manualRow&&raw.includes('\u200a'))return;""")
    # citationBody deliberately omits the white space after a heading.
    # A manual break between a theorem number and its body still counts.
    change("   const result=verified?.[i];\n   if(result&&showSourceReading", r"""   if(cmd&&row.line.text.includes('\u200a')){
     const gap=row.line.text.slice(0,citationBody(row).start).match(/\s+$/)?.[0];
     if(gap?.includes('\u200a'))step+=plain(gap)
   }
   const result=verified?.[i];
   if(result&&showSourceReading""")
    # Local TeX line breaks keep a single adapar, including proof marks.
    change(' function emitRow(row,i){', r""" function manualTeXLine(line,source){
   const marker='\\adasoft{}';
   const match=/^(\\(?:adacomment|ada(?:proof)?step\{[0-9.]+\})\{)([\s\S]*)\}$/.exec(line);
   if(!match)return line.replaceAll(marker,' ').replace(/[\u200a\u2003]/g,' ');
   const raw=source.replace(/^[ \t]*(?:Proof\.|#+)[ \t]*/i,'').split('\u200a');
   const bullets=leoSoftBullets(source);
   const chunks=match[2].split(marker);
   const opening='\\adastartproof{}',ending='\\adaendproof{}',pad='\\adaindent{}';
   const opens=chunks[0].startsWith(opening),ends=chunks.at(-1).endsWith(ending);
   if(opens)chunks[0]=chunks[0].slice(opening.length);
   if(ends)chunks[chunks.length-1]=chunks.at(-1).slice(0,-ending.length);
   const first=raw.findIndex(s=>s.trim());
   const printed=chunks.findIndex(s=>s.replaceAll(pad,'').trim());
   if(first>printed&&printed>=0&&raw.length>chunks.length)
     chunks.unshift(...Array(Math.min(first-printed,raw.length-chunks.length)).fill(''));
   while(chunks.length<raw.length)chunks.push('');
   const text=chunks.map((chunk,j)=>{
     const level=/^[ \t]*(\u2003{1,3})/.exec(raw[j]||'')?.[1].length||0;
     let s=chunk.replace(/[\u200a\u2003]/g,' ').trim();
     if(level&&s.startsWith(pad))s=s.slice(pad.length);
     const last=ends&&j===chunks.length-1;
     const bullet=bullets[j]?.[1];
     if(bullet&&s.startsWith(bullet)){
       s='\\(\\bullet\\) '+s.slice(bullet.length).trimStart();
       if(level!==2)s='\\hspace*{'+Math.min(10,1.5*bullet.length)+'em}'+s
     }
     if(level===1)s=pad+s;
     if(level===2&&!s.includes('\\['))
       s='\\hspace*{\\fill}'+s.replaceAll('\\(','\\(\\displaystyle ')+(last?'':'\\hspace*{\\fill}');
     return (opens&&!j?opening:'')+'\\strut{}'+s+(last?ending:'')
   }).join('\\newline{}');
   return match[1]+text+'}'
 }
 function emitRow(row,i){""")
    # Pass only the marked rows through the private PDF model. A saved
    # file or an exported source never contains an internal TeX command.
    change(" function emitRow(row,i){", r""" function emitRow(row,i){
   if(!/[\u200a\u2003]/.test(row.line.text))return emitNormalRow(row,i);
   const first=lines.length;
   manualRow=row.line.text;
   try{emitNormalRow(row,i)}finally{manualRow=''}
   for(let k=first;k<lines.length;k++){
     if(forPDF)(lines.manual??=new Map()).set(k,row.line.text);
     else lines[k]=manualTeXLine(lines[k],row.line.text)
   }
 }
 function emitNormalRow(row,i){""")
    change("     blocks.push(block)\n   }\n   switch(m?.[1])", """     if(lines.manual?.has(at)&&!extra.plate)nbManualRuns(block,lines.manual.get(at));
     blocks.push(block)
   }
   switch(m?.[1])""")
    # Keep this helper in the shared PDF export range as well as the editor.
    change('async function pdfFormulaImages(', Path(__file__).with_suffix('.js').read_text() +
           '\nasync function pdfFormulaImages(')
    change('   if(formatted.has(runs))return formatted.get(runs);',
           '''   if(formatted.has(runs))return formatted.get(runs);
   if(runs.manual)return runs.manual.flatMap(part=>prepare(part.runs));''')
    change('out.push({...run,img:imageIndex(run.tex,run.block)});',
           'out.push({...run,img:imageIndex(run.tex,run.block||run.manualDisplay)});')
    change("   const {size=bodySize,leading=1.34}=style;", """   const {size=bodySize,leading=1.34}=style;
   if(runs.manual){
     const combined=[];
     for(const {index,indent,flush,bullet,runs:content} of runs.manual){
       const display=indent===2;
       const pad=bullet&&!display?Math.min(10,1.5*bullet)*bodySize:0;
       const firstIndent=indent===1?1.5*bodySize:display||index||flush?0:style.firstIndent;
       const sub={...style,autoDisplay:false,firstIndent,manual:true,
         justify:!display&&style.justify,leo:!display&&style.leo,leoStart:!index&&style.leoStart,proofStart:!index&&style.proofStart,
         proofEnd:index===runs.manual.length-1&&style.proofEnd};
       const lines=linesFor(content,sub,maxWidth-pad);
       if(pad)for(const line of lines)line.inset=(line.inset||0)+pad;
       lines[0].manual={index,indent};
       if(display)for(const row of lines){
         row.display=true;
         row.ht=row.a+row.d+size*.88;
         row.base=row.a+size*.44
       }
       for(const row of lines)combined.push(row)
     }
     return combined
   }""")
    change("   if(style.leoStart){\n     if(!rows.length)end(false,true);",
           """   if(style.manual&&!rows.length)end(false,true);
   if(style.leoStart){
     if(!rows.length)end(false,true);""")
    # Use exactly the same origin for the painted glyphs and hit-testing.
    change('   if(row.display)x+=row.proofEnd?Math.max(0,Math.min((ww-row.w)/2,ww-row.w-row.proofEnd)):(ww-row.w)/2;',
           '   if(row.display)x+=displayInset(row,ww);')
    change(' function drawLine(row,x,ww,link){', """ function displayInset(row,ww){
   const dx=(ww-row.w)/2;
   return row.proofEnd?Math.max(0,Math.min(dx,ww-row.w-row.proofEnd)):dx
 }
 function drawLine(row,x,ww,link){""")
    change('     if(paper)paper.line(pg,x,y,ww,row.ht,row.size||bodySize,y+row.base,inset);',
           '''     if(paper)paper.line(pg,x,y,ww,row.ht,row.size||bodySize,y+row.base,
       row.display&&row.manual?displayInset(row,ww):inset,row.manual);''')
    return html
