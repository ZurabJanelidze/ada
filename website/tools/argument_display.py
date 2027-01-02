"""Render Leo's argument controls through the shared manuscript model."""
from pathlib import Path


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Restrict math to actual expressions before the line fitter sees
    # them. The proof-word marks also end any open colon group.
    anchor = 'function readerSpans(text,marks,env,declaration=false,unit){'
    layout = Path(__file__).with_name('leo_proof_layout.js').read_text(encoding='utf-8')
    change(anchor, layout + '\n' + anchor)
    change(' return {raw,marks,base:step?.from??row.line.from,rows,i,step,ctx}',
           ' return {raw,marks:leoManuscriptMarks(step,marks),base:step?.from??row.line.from,rows,i,step,ctx}')
    # Direct checker commands bypass the compound parser. At a real
    # proof connector, a method or search hint is also ordinary wording.
    anchor = '         wording(at,v.length)'
    change(anchor, anchor + r"""
         if(visible&&row.argumentInput&&!row.compound&&/^by\b/i.test(v)){
           const hint=s.slice(at+v.length).match(/^\s+([^,;:.]+)/)?.[1]?.trimEnd();
           if(hint&&(leoReasonHint(hint)||/^by\s+using$/i.test(v)&&/^[\p{L} -]+$/u.test(hint))){
             const pos=s.indexOf(hint,at+v.length);
             if(!inCitation(pos))wording(pos,hint.length)
           }
         }""")
    anchor = 'function writerOmitDeclaration(rows,step,env){'
    change(anchor, anchor + "\n if(leoKeepsWords(rows[step.physical]?.paragraph,step))return false;")
    if editor:
        anchor = "if(step.cmd!=='assume'||step.waiting||selection.ranges.some(s=>s.from<=step.to&&step.from<=s.to))continue;"
        change(anchor, anchor.replace('step.waiting||', 'step.waiting||leoKeepsWords(row.paragraph,step)||'))
    # Account for visible inputs at the cited assumption. On the citing
    # side, old handwritten steps retain their explicit # selector until
    # the author applies the display settings.
    anchor = ' if(!counts||counts.i!==i||counts.raw!==raw||counts.prefix!==prefix){'
    change(anchor, ''' const keep=!prefix&&leoKeepsWords(index.rows[i]?.paragraph,target);
 if(!counts||counts.i!==i||counts.raw!==raw||counts.prefix!==prefix||counts.keep!==keep){''')
    anchor = '   if(env?.implicit){\n     const marks=target.mark?'
    change(anchor, anchor.replace('if(env?.implicit)', 'if(env?.implicit&&!keep)'))
    change('counts={i,raw,prefix,inputs,hidden};','counts={i,raw,prefix,inputs,hidden,keep};')
    anchor = "active.displays.showPartNumbers===false?'':displayedPart(target,part)"
    change(anchor, "active.displays.showPartNumbers===false&&(active.displays.applyCitationSettings||!leoKeepsWords(rows[r.physical]?.paragraph,r))?'':displayedPart(target,part)")
    # “Suppose that” can now end a physical line before its first item.
    # Keep the final word in the matched prefix, including before a colon.
    anchor = ' const word=raw.slice(lead).match(/^(?:Assume|Suppose) (?:that |we are given )?/i);'
    change(anchor, r""" const listLead=leo&&step.argumentInput&&raw.slice(lead).match(/^(?:Assume|Suppose)\s+(?:that|we are given)(?=:?$)/i);
""" + anchor.replace('word=', 'word=listLead||'))
    anchor = '   let words=opening?.words||phrase.supposition;'
    change(anchor, anchor + '\n   if(listLead)words=words.trimEnd();')

    # The proof range supplies the italic heading even when an author
    # explicitly types “Proof.”. Keep its source row and all later offsets.
    # Reassemble the manuscript in physical order. A later assumption can
    # precede its conclusion in the checker, even on this same line.
    anchor = '   for(const step of row.steps){\n     const offset=step.from-row.line.from;'
    change(anchor, anchor.replace('row.steps', 'leoSourceSteps(row)'))
    anchor = '     // A bare QED is an end marker. Keep source offsets and the preceding sentence intact.'
    change(anchor, """     if(step.argumentMarker==='header'){at=offset+step.raw.length;continue}
""" + anchor)
    anchor = "   const paragraph=row.paragraph?row.steps?.some(s=>s.cmd!=='qed')"
    change(anchor, anchor.replace("s.cmd", "s.argumentMarker!=='header'&&s.cmd"))
    if editor:
        anchor = " const first=group.steps.find(s=>!s.sectionMarker&&(!s.comment||s.announcement)&&"
        change(anchor, anchor.replace('s=>', "s=>s.argumentMarker!=='header'&&"))
    else:
        # Detached reasons are manuscript text between clauses. In the wiki
        # carry their destination through the rich-text renderer so only the
        # Fitch view can regroup them with their own conclusion.
        anchor = '   for(const step of leoSourceSteps(row)){'
        change(anchor, r"""   const reasons=row.steps.filter(s=>s.compound?.detached);
   function argumentGap(from,to){
     const plainGap=(a,b)=>plain(manuscript(raw.slice(a,b)));
     let gap='';
     for(const s of reasons){
       const c=s.compound,base=s.from-row.line.from;
       const a=base+c.reasonFrom,b=base+c.reasonTo;
       if(a<from||b>to)continue;
       const end=b+(/^[.,;]/.test(raw.slice(b,to))?1:0);
       gap+=plainGap(from,a)+'\\adareason{'+s.n+'}{'+(c.reasonFrom<0?'before':'after')+'}{'+plainGap(a,end)+'}';
       from=end
     }
     return gap+plainGap(from,to)
   }
""" + anchor)
        change('     value+=plain(manuscript(raw.slice(at,offset)));', '     value+=argumentGap(at,offset);')
        change('   return (value+plain(manuscript(raw.slice(at)))).trim()', '   return (value+argumentGap(at,raw.length)).trim()')
        anchor = "       }else if(cmd==='adadest'){"
        change(anchor, """       }else if(cmd==='adareason'){
         const reasonFor=group(),placement=group();
         scan(group(),{...style,reasonFor,placement})
""" + anchor)
        # Wiki proof drawers remove the italic heading. Attach it to the
        # first body row so a standalone “Proof.” creates no empty paragraph.
        anchor = "     const first=body.steps.find(s=>!(s.cmd==='assume'"
        change(anchor, anchor.replace('s=>', "s=>s.argumentMarker!=='header'&&"))
        anchor = '   if(row.paragraph||intuition.test(row.line.text)){'
        change(anchor, anchor + """
     if(row.steps?.length===1&&row.steps[0].argumentMarker==='header')return;""")

    # Use only markers identified by the argument parser. In particular a
    # backslash in TeX, a minus sign or a dash in commentary is still literal.
    # A bullet is an opaque span, like a citation, so neither its hyphens nor
    # their source offsets become part of the formula that follows it.
    # The wiki projects runs into paragraphs without a print margin.
    # There, carry the list inset with the bullet instead.
    pad = "''" if editor else r"'\\hspace{'+Math.min(10,1.5*bullet.level)+'em}'"
    anchor = ' function paragraph(row,i){'
    change(anchor, r""" function argumentBullet(row){
   return row.argumentMarkers?.find(m=>m.kind==='bullet')
 }
 function argumentParts(ctx,step,text,bullet){
   const parts=links(ctx,step.index,text);
   if(bullet?.from===step.from){
     const pad=""" + pad + r""";
     parts.unshift({from:0,to:bullet.level,ref:'\\('+pad+'\\bullet\\)'})
   }
   return parts
 }
""" + anchor)
    anchor = '   const ctx=stepContext(rows,row.paragraph);\n   let value='
    change(anchor, anchor.replace(';\n', ',bullet=argumentBullet(row);\n'))
    anchor = '     let rendered=unit?visible(unit,env,false,0,links(ctx,step.index,text))'
    change(anchor, r"""     if(step.argumentMarker==='open'||step.argumentMarker==='close'){
       // These are transitions, never a proof heading or a closing square.
       value+=step.argumentMarker==='open'?'\\adadepthopen{}':'\\adadepthclose{}';
       at=offset+step.raw.length;
       continue
     }
""" + anchor.replace('links(ctx,step.index,text)', 'argumentParts(ctx,step,text,bullet)'))
    change('plainLinked(text,links(ctx,step.index,text));',
           'plainLinked(text,argumentParts(ctx,step,text,bullet));')

    # In print, move the entire list item, including wrapped lines.
    anchor = "   if(active.displays.writer==='leo'){\n     if(i<=proofEnd&&paragraph){"
    change(anchor, """   const bullet=argumentBullet(row);
   if(bullet)indent=Math.min(10,indent+1.5*bullet.level);
   else if(active.displays.writer==='leo'){
     if(i<=proofEnd&&paragraph){""")
    if editor:
        # A bullet becoming a dash, or vice versa, changes the left margin.
        # Do not borrow a paragraph indent from the previously printed row.
        anchor = '       if(!block||block.kind!==region.block.kind)return this.refresh();'
        change(anchor, anchor.replace(')return', '||block.indent!==region.block.indent)return'))
    # A justification can refer to evidence and a rule on opposite
    # sides of the conclusion. Project each citation independently.
    change('if(hit.target)add(hit.from-shift,hit.to-shift,targetOf(scope,hit.target)',
           'if(hit.target)add(hit.from-leoCitationOffset(r,hit,shift),hit.to-leoCitationOffset(r,hit,shift),targetOf(scope,hit.target)')
    change('const inCitation=pos=>citations.some(h=>h.from<=pos+shift&&pos+shift<h.to);',
           '''const citeShift=hit=>visible?leoCitationOffset(row,hit,shift):shift;
   const inCitation=pos=>citations.some(h=>{
     const at=pos+citeShift(h);
     return h.from<=at&&at<h.to
   });''')
    change('for(const hit of citations)mark(hit.from-shift,hit.to-hit.from,',
           'for(const hit of citations)mark(hit.from-citeShift(hit),hit.to-hit.from,')
    if editor:
        change('const from=base+hit.from-shift,source=hit.raw;',
               'const from=base+hit.from-leoCitationOffset(r,hit,shift),source=hit.raw;')
        change('add(hit.to-(r.offset||0),scope[hit.target.index]);',
               'add(hit.to-leoCitationOffset(r,hit,r.offset||0),scope[hit.target.index]);')
        from authored_layout import install as authored_layout
        html = authored_layout(html, once)
    # Keep the checked naming argument in the verification plan, but do
    # not print or register it as a separate proof in any reading format.
    anchor = '   const body=row.proofGroup||row.argumentBody;\n   if(body){'
    change(anchor, anchor.replace('if(body)', 'if(body&&!body.naming)'))
    anchor = '   if(!row.line.text.trim()||row.reservation)return;'
    change(anchor, '   if(definitionProofRow(row))return;\n' + anchor)
    # The unformatted writer can normally skip the span reader. The
    # declaration before a defining law still needs a source-relative edit.
    anchor = '   if(!env&&unit'
    change(anchor, anchor + '&&!definitionLead(row,raw)')
    return html
