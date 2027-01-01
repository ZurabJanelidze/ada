"""Map the printable manuscript back to its editable lines.

The PDF builder lays out the same blocks used by Notebook. Attach source
coordinates while each row is being exported, before automatic numbering,
reference expansion or line wrapping could make it ambiguous.
"""


def mapping_patch(html, once):
    html = once(html, 'function pdfModel(notify=()=>{}){',
                'function pdfModel(notify=()=>{},notebook=false){')
    html = once(html, 'function latexDocument(notify=()=>{},forPDF=false){',
                'function latexDocument(notify=()=>{},forPDF=false,notebook=false){')
    html = once(html, 'headingLabels}=latexDocument(notify,true);',
                'headingLabels,nbRows}=latexDocument(notify,true,notebook);')
    html = once(html, 'generated,plates,localPlates,headingLabels};',
                'generated,plates,localPlates,headingLabels,nbRows};')

    # Retain the exact resolved target for each live Notebook link. A part
    # selector can differ between two references to the very same item.
    html = once(html, ' function link(r,text){', """ function link(r,text,part=''){
   let id=r.n;
   if(notebook?.references){
     id='nbref'+notebook.references.size;
     notebook.references.set(id,{target:r,part})
   }""")
    html = once(html, r"return '\\adaref{'+r.n+'}{'+text", r"return '\\adaref{'+id+'}{'+text")
    html = once(html, 'displayedPart(target,part))))})', 'displayedPart(target,part))),part)})')
    # Mark literal bracket notation only for the editable page. The normal
    # PDF, TeX, proof source and checker keep their existing representations.
    html = once(html, ' function renderPart(part,raw){', r''' function renderPart(part,raw){
   if(notebook&&(part.nbRaw!==undefined||part.nbFormula!==undefined||part.latex!==undefined))
     return nbTextPart(part,raw,plain,escape,renderPart);''')
    anchor = ' function headingText(text,i,moving){'
    html = once(html, anchor, anchor + '\n   if(notebook)return nbTextLine(text,plain,escape,renderPart);')
    html = once(html, '   for(const part of publicationSpans(raw,parts.concat(spans)',
                '''   if(notebook){
     spans=unit.step?nbStepSpans(raw,spans):nbRawSpans(raw,spans);
     // Source-relative word substitutions are kept on the notebook block
     // only. They never enter the PDF, saved source or proof checker.
     const row=rows[unit.i],base=unit.base-row?.line.from;
     if(notebook.caretRuns&&row&&base>=0&&row.line.text.slice(base,base+raw.length)===raw){
       for(const s of spans){
         if(s.from<from||s.to<s.from||s.words===undefined&&(!s.operand||unit.step))continue;
         let list=notebook.caretRuns.get(unit.i);
         if(!list)notebook.caretRuns.set(unit.i,list=[]);
         // Keep the editable operand aligned with the page when the
         // writer used prose in place of its outside grouping.
         if(s.operand){
           list.push({from:base+s.from,to:base+s.operand.from,words:''},
             {from:base+s.operand.to,to:base+s.to,words:''});
           continue
         }
         list.push({from:base+s.from,to:base+s.to,words:s.words});
         // Elided sentences should not leave extra caret positions in
         // the single space between two visible sentences. Keep their
         // original separators as independent reversible source ranges.
         if(unit.step&&env?.writer==='leo'&&s.words===''&&s.from===0&&s.to===raw.length){
           const after=base+s.to;
           let end=after;
           while(row.line.text[end]===' '||row.line.text[end]==='\\t')end++;
           if(end>after)list.push({from:after,to:end,words:''})
         }
       }
     }
   }
   for(const part of publicationSpans(raw,parts.concat(spans)''')
    html = once(html, '   if(!env&&unit){',
                '   if(!env&&unit&&!(notebook&&nbRawRanges(text).length)){')
    html = once(html, '   if(result&&showSourceReading(result,row)&&!result.provisional){',
                '   if(result&&showSourceReading(result,row)&&!result.provisional&&!(notebook&&nbRawRanges(body).length)){')
    # Older command blocks can carry a separate, citable proof address.
    # Keep that scope, but don't turn every unmarked sentence into a
    # numbered statement on the page. Explicit labels still use the normal
    # citation formatter, including on the line where they are defined.
    point = '   const indent=Math.min(10,depth*1.5);'
    html = once(html, point, point + r"""
   if(notebook&&!row.name&&!row.mark){
     if(cmd==='proof'&&!body&&proofRanges.has(i)&&/^ *Proof\b/i.test(source)&&
        !rows[i+1]?.heading&&theoremWords.has(previous?.cmd)){
       writeStep(i,1.5,' ');
       return
     }
     if(row.depth&&!row.heading&&(cmd==='assume'||cmd==='conclude'||isSearch(cmd))&&stepProof(rows,row)){
       const text=row.line.text,unit=readerUnit(rows,i);
       if(unit){
         writeStep(i,indent,visible(unit,visualEnv(i),false,0,links(rows,i,text)));
         return
       }
     }
   }""")
    html = once(html, "       else if(cmd==='textit')scan(group(),{...style,italic:true});",
                '''       else if(notebook&&cmd==='nbphrase')scan(group(),{...style,nbPhrase:true});
       else if(notebook&&(cmd==='nbraw'||cmd==='nbformula')){
         const first=runs.length;
         scan(group(),{...style,[cmd==='nbraw'?'nbRaw':'nbFormula']:true});
         // Escaping a literal &, _, etc. can split one marked expression
         // into several text runs. Fit them as one inline phrase.
         if(style.keepInline&&runs.length>first+1){
           const parts=runs.slice(first);
           if(parts.every(p=>p.text!=null)){
             runs[first].text=parts.map(p=>p.text).join('');
             runs.length=first+1
           }
         }
       }
       else if(cmd==='textit')scan(group(),{...style,italic:true});''')

    # An untitled argument has a single numbered heading. A named
    # argument keeps the usual chapter label and title on separate lines.
    anchor = "       add('chapter',runs,{id,label:back?'':unnumbered?label:label+' '+chapter});"
    html = once(html, anchor, """       if(notebook&&!back&&label==='Argument'&&runs.length===1&&runs[0].text===label)
         add('chapter',[{text:label+' '+chapter}],{id,label:''});
       else """ + anchor.lstrip())
    # Keep check state in the margin, leaving literal references intact
    # while they are being typed. The download still reports unfinished work.
    html = once(html, 'const manuscript=s=>s.replace(', 'const manuscript=s=>notebook?s:s.replace(')
    # An ordinary comment and a comment within a proof share the same
    # one-character margin marker. Structural headings are handled separately.
    for name in ('source', 'text'):
        stripped = name + r".replace(/^\s*#+\s*/,'')"
        html = once(html, stripped, f'notebook?nbCommentBody({name}):{stripped}')
    # Use one word space before an inline proof ending, even for ".QED.".
    # The original offsets still identify the two editable sentences.
    html = once(html, '     value+=plain(manuscript(raw.slice(at,offset)));',
                """     value+=notebook&&step.cmd==='qed'&&at&&raw[at-1]==='.'?' ':plain(manuscript(raw.slice(at,offset)));""")
    html = once(html, "const state=waiting?' [incomplete]'",
                "const state=notebook?'':waiting?' [incomplete]'")
    html = once(html, r"if(waiting)step+=' \\textit{[incomplete]}';",
                r"if(waiting&&!notebook)step+=' \\textit{[incomplete]}';")

    html = once(html, ''' rows.forEach((row,i)=>{
   if(!row.line.text.trim()||row.reservation)return;''', ''' const nbRows=notebook?new Map():null;
 let nbMacros;
 function writeManuscriptRow(row,i){
   const native=nbTeXSource(row.line.text);
   if(native!==null){
     const rendered=nbTeXPreview(native,nbMacros??=nbPreviewMacros(rows));
     if(rendered)commentLine(rendered,i);
     return
   }
   if(!row.line.text.trim()||row.reservation)return;''')
    html = once(html, '''   if(step)writeStep(i,indent,step);
 });''', r'''   if(step)writeStep(i,indent,step);
   else if(notebook&&waiting)commentLine(source,i)
 }
 function emitRow(row,i){
   if(!nbRows)return writeManuscriptRow(row,i);
   const first=lines.length;
   try{writeManuscriptRow(row,i)}
   catch{
     // A partially typed expression may have no printable form yet.
     // Keep that row editable without dropping the surrounding document.
     lines.length=first;
     if(row.paragraph&&usesSquares(row)){
       // Even if the expression cannot be printed yet, its enclosing
       // commands still own the squares. Only the body falls back to text.
       let body=row.line.text;
       if(row.steps?.[0]?.argumentMarker==='header')body=body.replace(nbOpener,'');
       if(squareEnding(row))body=body.replace(/(?<![^\s.])QED\.\s*$/i,'');
       writeStep(i,Math.min(10,1.5*(row.depth||1)),escape(body.trim()))
     }else lines.push('\\adacomment{'+escape(row.line.text.trim())+'}')
   }
   // A chapter also emits counters and may append a generated inheritance
   // summary in a separate group. Only commands can own source blocks.
   for(let at=first;at<lines.length;at++){
     if(lines[at].startsWith('\\'))nbRows.set(at,i)
   }
 }
 if(notebook?.line!=null)emitRow(rows[notebook.line],notebook.line);
 else rows.forEach(emitRow);''')
    html = once(html, '   function add(kind,runs,extra={}){blocks.push({kind,runs,indent:0,...extra})}',
                '''   function add(kind,runs,extra={}){
     const block={kind,runs,indent:0,...extra};
     const source=nbRows?.get(at);
     if(source!=null&&!extra.plate){
       block.nbFrom=block.nbTo=source;
       block.nbWords=notebook?.caretRuns?.get(source)
     }
     blocks.push(block)
   }''')
    # The outline already knows about End Section, proof parts and theory
    # boundaries. Bind a subsection to its actual parent, never to its title.
    html = once(html, '     if(forPDF)headingLabels.set(lines.length,prefix+headingLabel(row.cluster.title));',
                '''     const parent=heading==='subsection'?row.cursor?.top.clusters?.parent?.index:null;
     const owner=parent!=null&&rows[parent].root===row.root&&rows[parent].cluster?.kind==='Section'?
       headingLines.get(parent):undefined;
     if(forPDF)headingLabels.set(lines.length,{bookmark:prefix+headingLabel(row.cluster.title),owner,number});''')
    html = once(html, " let chapter=0,label='',back=false;",
                " const sectionBlocks=new Map();\n let chapter=0,label='',back=false;")
    html = once(html, "       add(m[1]==='part'?'section':m[1],runs,{id,noToc:!!m[2],bookmark:headingLabels.get(at)});",
                """       const {bookmark,owner,number}=headingLabels.get(at)||{};
       add(m[1]==='part'?'section':m[1],runs,{id,noToc:!!m[2],bookmark});
       const block=blocks.at(-1),section=sectionBlocks.get(owner);
       if(m[1]==='section'&&!block.noToc)sectionBlocks.set(at,block);
       if(section&&!block.noToc)(section.subsections??=[]).push({block,number});""")
    # Typing in a long book first composes only the changed paragraph.
    # Numbering, proof scope and the vocabulary still use the complete rows.
    html = once(html, ' const options=active.displays.localGraphs;', """ if(notebook?.line!=null){
   for(const at of nbRows.keys())lines[at]=publicationLists(lines[at],true);
   return {lines,cover,title,pdfEquations,needed,generated,plates:[],localPlates:new Map(),headingLabels,nbRows}
 }
 const options=active.displays.localGraphs;""")
    return html
