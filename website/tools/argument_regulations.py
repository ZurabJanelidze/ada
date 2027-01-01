"""Install the same Leo input grammar in all manuscript readers."""
from pathlib import Path


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Both proof-link wordings resolve to the same pair of addresses. Try
    # the full title first in case its last words really are "is given".
    change("   if(left.target)break", r"""   if(left.target)break;
   const given=/\s+is\s+given$/i.exec(body.slice(0,m.index));
   if(given){
     first=linkReference(body.slice(0,given.index),entries.results,false);
     if(first.target)break
   }""")
    change("by:start+split.index,argument:raw.slice(argStart)",
           "by:start+first.raw.length,argument:raw.slice(argStart)")
    change(r"for(const w of s.matchAll(/\b(?:of|by)\b/gi))",
           r"for(const w of s.matchAll(/\b(?:of|(?:is\s+given\s+)?by)\b/gi))")

    # In equality substitution 'with Assumption 1' names the equality,
    # whereas in ordinary applications 'with' starts a list of inputs.
    change('const marker=(at===0||/\\s/.test(s[at-1]))&&/^(?:that|with|calling|by|from|',
           'const marker=(at===0||/\\s/.test(s[at-1]))&&/^(?:that|with|calling|by|from|using|')
    point = "       if(['with','calling','that'].includes(word))formula=true;"
    change(point, r"""       if((word==='with'||word==='using')&&r.compound?.justification?.kind==='substitution'&&
          /^\s+(?:Assumption|Conclusion|Step)\s+\d+\b/i.test(s.slice(at+marker[0].length)))formula=false;
       else if(['with','calling','that'].includes(word))formula=true;""")
    change('function newStep(group,item,physical,ops){', 'function newStep(group,item,physical,ops,rows){')
    point = '     entries=chooseCitation(entries,prefix);'
    change(point, point+"""
     if(!entries.length&&!token&&r.compound?.justification?.kind==='application'&&
         citationKey(val)===citationKey(r.compound.justification.reference)){
       const name=leoSuggestedCitation(val,options,prefix);
       if(name)return [{error:'No earlier result called “'+val+'” is visible. Did you mean “'+name+'”?'}]
     }""")
    # The worker has no display library. Use the same manuscript key
    # routine in the structural reader and the UI.
    source = Path(__file__).with_name('writer_profiles.js').read_text(encoding='utf-8')
    key = source[source.index('function leoWordingKey('):source.index('function manuscriptAuthorship(')]
    key = key.replace('function leoWordingKey(', 'function leoCommandKey(')
    point = 'function proofSentences(text,hardBreak){'
    change(point, key + '\n'.join(Path(__file__).with_name(name+'.js').read_text(encoding='utf-8')
                            for name in ('manuscript_syntax','leo_catalogue','argument_regulations','leo_reasons','leo_compounds')) + '\n' +
           'function proofSentences(text,hardBreak,regulations=false){')
    change(' add(text.length,hardBreak);\n return out',
           ' add(text.length,hardBreak);\n if(regulations)leoTrailingRole(text,out);\n return out')
    change('function goalAnnouncement(text){\n const lead=text.match(goalLead);',
           'function goalAnnouncement(text,lead=text.match(goalLead)){')
    change('comment:intuition.test(word)||goalLead.test(word),',
           'comment:intuition.test(word)||goalLead.test(word)&&!(regulations&&leoGoalLead(word)),')
    change('const announcement=(item.comment||next)&&!isComment(body)&&goalAnnouncement(body);',
           'const announcement=(item.comment||next)&&!isComment(body)&&!(group.leo&&leoGoalLead(body))&&goalAnnouncement(body);')
    change(r"   if(p+1<text.length&&!/\s/.test(text[p+1])){",
           r'''   if(p+1<text.length&&!/\s/.test(text[p+1])&&
       !(regulations&&(/[\])}⟩]/.test(text[p-1])||leoStarter(text.slice(p+1))))) {''')
    change("text[p+1]!=='.'&&closeLead.test(text.slice(start,p))&&",
           "text[p+1]!=='.'&&(closeLead.test(text.slice(start,p))||regulations&&leoRecapLead.test(text.slice(start,p)))&&")
    change('function structure(doc,exact=false,base=null,start=0){',
           '''function structure(doc,exact=false,base=null,start=0,leo=!exact&&leoArgumentInput(),settings=active?.displays){
 const commandProofs=leo&&Array.isArray(settings?.commandProofs)&&settings.commandProofs.length?new Set(settings.commandProofs):null;''')
    change("preparedCommands.set(row,resolveSquareSteps(rows,index))",
           "preparedCommands.set(row,manuscriptCommandText(resolveSquareSteps(rows,index)))")
    change(r"const tabComment=/^ *\t/;", r"const tabComment=/^[ \u2003]*\t/;")
    # Use the manuscript's own reader even when it is imported by another writer.
    point = '   r.theory=atTheory();'
    change(point, point + '\n   if(leo&&!r.depth&&theoremWords.has(cmd))r.leoClaim=true;')
    point = '     let command=commandAt(meta,i);'
    change(point, '     let command=leoSoftCommand(meta,i);\n     if(r.leoClaim)command=leoClaimCommand(command);')
    change('expandNamingProofs(s.doc,item.displays),!!item.python).rows;',
           'expandNamingProofs(s.doc,item.displays),!!item.python,null,0,!item.python&&leoArgumentInput(item.displays||{}),item.displays||{}).rows;')
    change('function paragraphAt(doc,start,claim,ops){',
           'function paragraphAt(doc,start,claim,ops,leo=leoArgumentInput()){')
    change('group=paragraphAt(doc,i+1,i,frame.ops);', '''group=paragraphAt(doc,i+1,i,frame.ops,leo);
       // A migrated manuscript can mix classic command paragraphs with
       // new Leo prose. Opt in by exact statement and proof text only.
       if(commandProofs&&group?.closed&&!group.manualDepth){
         const raw=Array.from({length:group.end-i+1},(_,j)=>doc.line(i+j+1).text).join('\\n');
         if(commandProofs.has(leoCommandKey({raw:manuscriptCommandText(raw)}))){
           if(!group.unread)group=paragraphAt(doc,i+1,i,frame.ops,false);
           if(group)group.commandProof=true
         }
       }''')
    change('group=paragraphAt(doc,i,-1,stack.at(-1).ops)', 'group=paragraphAt(doc,i,-1,stack.at(-1).ops,leo)')
    # In a prose argument the closing QED is a sentence in the last
    # paragraph. The last physical row need not be a QED command.
    change("r.cmd!=='proof'||data.rows[r.end]?.cmd==='qed'",
           "r.cmd!=='proof'||r.argumentBody?.closed||data.rows[r.end]?.cmd==='qed'")
    for limit in ('i', 'line.number-1'):
        change("r.end>="+limit+"||rows[r.end]?.cmd!=='qed'||rows[r.end]?.waiting",
               "r.end>="+limit+"||!(r.argumentBody?.closed??(rows[r.end]?.cmd==='qed'&&!rows[r.end]?.waiting))")
    change("t.end>=(inside?i:rows.length)||rows[t.end]?.cmd!=='qed'",
           "t.end>=(inside?i:rows.length)||!t.argumentBody?.closed&&rows[t.end]?.cmd!=='qed'")
    # An Argument heading already opens the kernel frame. Use the same
    # paragraph reader as a theorem proof, without manufacturing a theorem,
    # a second frame or a Proof-of link. Keep older line-command blocks
    # with explicit nested headings and declarations on their native path.
    point = '   r.cursor={top:{...stack.at(-1)},root,closed,section,maxDigits}'
    change(point, point + r"""
   if(!exact&&(cmd==='argument'||cmd==='proof'&&/^\s*Argument\b/i.test(line.text))){
     r.argumentHeading=true;
     // In older manuscripts an explicit opening square opts in just
     // this body. Other paragraphs retain their original grammar.
     const first=nextBodyLine(doc,i+1);
     const stamp=first.match(stampedProof);
     const pair=leoProofHeading(first)||!!stamp&&first.length>stamp[0].length;
     const body=paragraphAt(doc,i+1,-1,frame.ops,leo||pair);
     // An unfinished argument ends at the next declaration for layout.
     // Its missing QED must still prevent confirmation and theorem links.
     const draft=!r.depth&&(!body||body.interrupted)&&
       manuscriptSibling(body?nextBodyLine(doc,body.end+1):first,leo||pair);
     if(body&&(draft||(leo||pair)&&!body.interrupted)){
       group=body;
       body.argumentHead=i;
       r.argumentBody=body;
       r.end=body.end
     }else if(draft){
       r.emptyArgument=true;
       r.end=i;
       leaveArgument(r,r)
     }
   }""")
    point = " const atTheory=()=>stack.length===1&&rows[root]?.cmd==='theory';"
    change(point, point + """
 function leaveArgument(heading,last){
   if(heading.cmd==='proof')stack.pop();
   else{root=-1;closed=true}
   last.cursor={top:{...stack.at(-1)},root,closed,section,maxDigits};
   last.afterTheory=atTheory()
 }""")
    change('if(g&&(!g.closed||g.automatic||start<=g.end))start=g.attached?g.claim:g.start;',
           """if(g&&(!g.closed||g.automatic||start<=g.end))start=g.attached?g.claim:(g.argumentHead??g.start);
   else if(r.argumentHeading||leo&&!r.paragraph&&r.cmd==='proof')start=prev;""")
    point = '     maxDigits=addParagraphRow(group,line,stack.at(-1),root,section,maxDigits,closed,stack.length-1,rows);'
    change(point, """     const heading=rows[group.argumentHead];
     const nested=heading?.cmd==='proof';
     maxDigits=addParagraphRow(group,line,stack.at(-1),root,section,maxDigits,closed,stack.length-1-Number(nested),rows);
     if(heading&&i===group.end&&(group.closed||group.interrupted))leaveArgument(heading,rows[i]);""")
    change("   group.stamp=group.attached?rows[group.claim].stamp:(frame.stamp||section||1)+'.'+(++frame.step)",
           """   const heading=rows[group.argumentHead];
   if(heading){group.number=heading.n;group.stamp=heading.stamp}
   else group.stamp=group.attached?rows[group.claim].stamp:(frame.stamp||section||1)+'.'+(++frame.step)""")
    change('      (goalLead.test(line.text)||', r"""      (leo&&(leoProofHeading(line.text)||/^\s*(?:Consider\b|Case\b|\\\+|\\subproof(?![\p{L}\p{M}\p{N}_])|∵)/u.test(line.text))||goalLead.test(line.text)||""")
    change('||proofSentences(line.text,false).length>1||implicitProse(doc,i)',
           '||leo||proofSentences(line.text,false).length>1||implicitProse(doc,i)')
    change('if(next>=doc.lines||!explicitProof.test(doc.line(next+1).text.trim()))',
           'if(next>=doc.lines||!explicitProof.test(doc.line(next+1).text.trim())||paragraphOpener(doc,next,leo))')
    point = '   const marker=clusterMarker(raw,true);'
    change(point, """   const stamp=!started&&raw.match(stampedProof);
   const opener=!started&&(leo||claim>=0)&&
     (leoProofHeading(first)||stamp&&paragraphOpener(doc,j,leo,claim>=0));
""" + point)
    change('   }else if(!isComment(raw)&&(proofBoundary.test(first)||',
           '   }else if(!isComment(raw)&&!opener&&(manuscriptBoundary(first)||')
    change('     if(explicitProof.test(first)||',
           '     if(explicitProof.test(first)&&!opener||')
    change('const steps=proofSentences(raw,j+1<doc.lines);',
           'const steps=paragraphFragments(raw,j+1<doc.lines,leo,opener&&stamp);')
    # Repair a previously stamped paragraph on opening, before the user
    # starts editing. Keep this out of the keystroke and suggestion paths.
    change("""function numberHeadings(doc){
 const edits=headingChanges(structure(doc).rows);
 if(!edits.length)return doc;
 return EditorState.create({doc}).changes(edits).apply(doc)
}""", """function numberHeadings(doc,settings){
 const rows=structure(doc).rows,edits=headingChanges(rows);
 let repaired=false;
 for(const row of rows){
   if(row.steps?.[0]?.argumentMarker!=='header')continue;
   const stamp=row.line.text.match(stampedProof);
   if(!stamp)continue;
   const to=row.line.from+stamp[0].length-1;
   edits.push({from:to-stamp[2].length,to,insert:''});
   repaired=true
 }
 if(!edits.length)return doc;
 const state=EditorState.create({doc});
 if(repaired){
   // Resolve only surviving citations in their original scope. In
   // particular a quoted number in a comment is not a reference.
   const before=rows.map(r=>r.heading?.number?{...r,stamp:r.heading.number}:r);
   followCitations(state.update({}),before,rows,0,edits);
   edits.sort((a,b)=>a.from-b.from)
 }
 const changes=state.changes(edits);
 if(repaired&&settings?.leoAuthored){
   const moved={};
   for(const [pos,value] of Object.entries(settings.leoAuthored)){
     if(+pos<doc.length)moved[changes.mapPos(+pos,1)]=value
   }
   settings.leoAuthored=moved
 }
 return changes.apply(doc)
}""")
    change(' return {start,end,claim,closed,automatic,parts,ops,steps:[],levels:[],seq:0,headings:0,attached:claim>=0,interrupted:',
           r""" let manualDepth=false;
 const opener=parts.find(row=>row.some(s=>!s.comment))?.find(s=>!s.comment);
 if(opener?.text==='Proof.')opener.argumentMarker='header';
 if(leo){
   leoArgumentEntries(parts);
   leoExpandCompounds(parts);
   manualDepth=parts.some(row=>row.some(s=>s.argumentMarker));
 }
 return {start,end,claim,closed,automatic,parts,ops,leo,manualDepth,steps:[],levels:[],seq:0,headings:0,attached:claim>=0,interrupted:""")

    # The raw step always remains an exact physical source slice. Apply any
    # replacement only to the checking line and account for the changed lead
    # length when resolving square labels and references.
    point = r" const letText=original.replace(/\.$/,'').trimEnd();"
    change(point, r''' const letRaw=original.replace(/\.$/,'').trimEnd();
 const letText=group.leo?leoLetText(letRaw):letRaw;''')
    change(r"const letter=combinedLet||letText.match(/^(?:Now\s+)?Let\s+(.+?)\s+be\s+(?:arbitrary|such\s+that(?:\s+|(?=:))(.+))$/i);",
           "const letter=combinedLet||leoLetBinding(letText);")
    change(' const body=item.text.slice(next);',
           r""" // The comma or semicolon belongs to the manuscript. For label
 // recognition the preceding clause ends immediately before it.
 const clause=(item.argumentText??item.text).slice(next);
 const body=item.compound?clause.replace(/[,;]$/,' '):clause;""")
    change('tags:[]}:customStepParts(group,body);',
           'tags:[]}:item.compound?leoCompoundLabels(group,body,item.compound):customStepParts(group,body);')
    point = r" const original=raw.trim().replace(/\s+\.$/,'.');"
    change(point, r""" const regulation=group.leo&&leoArgumentPhrase(raw,group,item,mark,rows);
 const goal=regulation?.goal;
 if(item.argumentError||regulation?.error)malformed=item.argumentError||regulation.error;
 if(regulation?.phrase){
   const leading=raw.slice(0,raw.length-raw.trimStart().length);
   const replacement=leading+regulation.phrase;
   offset+=replacement.length-raw.length;
   if(item.compound){
     const c=item.compound,ref=c.justification?.references?.[0];
     c.padding=leading.length;
     offset=ref?leading.length+ref.commandFrom-c.reasonFrom-ref.from:
       replacement.lastIndexOf(item.text.slice(c.bodyFrom,c.bodyTo))-c.bodyFrom;
     if(c.detached)for(const t of squareTags(c.reason,true)){
       if(t.num)tags.push({...t,from:c.reasonFrom+t.from,to:c.reasonFrom+t.to})
     }
     for(const t of tags){
       const detached=t.from<0||t.to>item.text.length;
       const literal=detached?c.reason.slice(t.from-c.reasonFrom,t.to-c.reasonFrom):item.text.slice(t.from,t.to);
       const at=replacement.indexOf(literal);
       if(at>=0)t.argumentOffset=at-t.from
     }
     tags.sort((a,b)=>a.from+(a.argumentOffset??offset)-b.from-(b.argumentOffset??offset))
   }
   if(regulation.referenceEnd){
     item.referenceEnd=leading.length+regulation.referenceEnd;
     for(const t of tags)if(t.from<item.referenceEnd)t.argumentOffset='Conclude by '.length-'By '.length
   }
   raw=replacement
 }
""" + point)
    change('   const a=(r.offset||0)+t.from,b=(r.offset||0)+t.to;',
           '   const offset=t.argumentOffset??r.offset??0,a=offset+t.from,b=offset+t.to;')
    # Keep the established language of the other writers. For Leo,
    # Next and Now only introduce the following instruction.
    change(' if(next){\n   if(!levels.length)malformed=',
           ' if(next&&!group.leo){\n   if(!levels.length)malformed=')
    change(' const exitNote=!!next&&', ' const exitNote=!group.leo&&!!next&&')
    change('     sibling=siblingLead.test(original);',
           '     sibling=!group.leo&&siblingLead.test(original);')
    change(' const shown=raw.match(closeLead);',
           ' const shown=!group.leo&&raw.match(closeLead);')
    change(' if(!item.comment){\n   if(exitNote){', r""" if(!item.comment&&!goal){
   if(item.argumentMarker){
     if(item.argumentMarker==='open'){
       raw='Proof.';open=true
     }else{
       raw='QED.';fill=true;
       if(!levels.length)malformed='Already at proof depth 1. Use \\+ to begin a subargument before typing \\-.';
       else close=true
     }
   }else if(exitNote){""")
    point = ' if(open&&!namedProof&&!sibling&&levels.at(-1)?.first)open=false;'
    change(point, """ if(group.leo){
   if(!item.argumentMarker&&!namedProof)open=false;
   if(!item.comment){
     if(item.argumentMarker||namedProof)group.argumentRole='';
     else if(close||next||choice)group.argumentRole='conclude';
     else if(regulation?.role)group.argumentRole=regulation.role
   }
 }
 if(!item.argumentMarker&&open&&!namedProof&&!sibling&&levels.at(-1)?.first)open=false;""")
    change('if(!item.comment&&item.complete&&levels.length)levels.at(-1).first=false;',
           'if(!item.comment&&!goal&&item.complete&&levels.length)levels.at(-1).first=false;')
    change('const cmd=item.comment||exitNote?', "const cmd=goal?'goal':item.comment||exitNote?")
    change("const stamp=item.comment||exitNote||cmd==='qed'?'':group.stamp+'.'+(++group.seq);",
           """const stamp=item.argumentMarker||item.comment||exitNote||cmd==='qed'?'':
   goal&&!goal.explicit?group.stamp+'.0.'+(group.headings+1):group.stamp+'.'+(++group.seq);
 if(goal&&mark?.auto)mark.num=stamp;""")
    change("if(open&&item.complete)levels.push({k,ops,name:namedProof,first:!!namedProof});",
           "if(open&&item.complete)levels.push({k,ops,name:namedProof,first:!!namedProof||!!item.argumentMarker});")
    change("unwind:cmd==='qed'?levels.length:0,", "unwind:cmd==='qed'&&!item.argumentMarker?levels.length:0,")
    change("||cmd==='qed'&&item!==group.parts[", "||cmd==='qed'&&!item.argumentMarker&&item!==group.parts[")
    change(' if(mark?.custom||mark?.title){', r""" if(group.leo){
   step.argumentInput=true;
   if(item.referenceEnd)step.referenceEnd=item.referenceEnd;
   if(item.compound){step.compound=item.compound;step.argumentProse=true}
   if(goal){
     step.announcement=goal;
     step.waiting=!item.complete;
     step.argumentProse=true
   }
   if(item.argumentMarker)step.argumentMarker=item.argumentMarker;
   else if(close&&path.length>levels.length&&group.steps[path.at(-1)-1]?.argumentMarker==='open')
     step.closesMarker=true;
   if(item.argumentList||item.argumentContinuation||regulation?.phrase&&
      !/^(?:Assume|Suppose|Let|Conclude)\b/.test(item.text))step.argumentProse=true;
 }
 if(mark?.custom||mark?.title){""")
    change('if(marker||step.announcement){', 'if(marker||step.announcement&&!step.announcement.explicit){')
    change(" if(r.fill||r.completes)return 'QED';",
           """ if(r.cmd==='goal'&&r.announcement&&(!r.announcement.explicit||r.announcement.hint))
   return math.expand('Goal '+r.announcement.goal);
 if(r.fill||r.completes)return 'QED';""")
    change("       else announced?.delete(key)", """       else announced?.delete(key);
       if(step.cmd==='goal'&&hint&&goal.startsWith('Prove '))
         announced.set(announcedGoalKey(scope,'@'+step.n),hint)""")
    change(" return (isProofStep(row.cmd)?'Prove':row.cmd)+' '+s",
           """ return (isProofStep(row.cmd)||row.cmd==='prove'&&hits[0]?.target?.cmd==='goal'?'Prove':row.cmd)+' '+s""")
    point = """ for(const item of group.parts[i-group.start]){
   const step=newStep(group,item,r,group.ops);"""
    change(point, """ const items=group.parts[i-group.start];
 for(const item of items){
   if(item.argumentContinuation||item.argumentMarker==='header'){
     const prior=group.steps.at(-1);
     const fragment=newStep(group,{...item,comment:true},r,group.ops);
     Object.assign(fragment,{argumentMarker:item.argumentMarker,argumentContinuation:!!item.argumentContinuation,comment:false,waiting:false,
       cmd:item.argumentContinuation?prior.cmd:'proof',n:item.argumentContinuation?prior.n:group.number});
     // This fragment is editable and printable, but has no checker step
     // or independent citation label. Keep other step indices stable.
     group.headings++;
     group.steps.push(fragment);r.steps.push(fragment);continue
   }
   const step=newStep(group,item,r,group.ops,rows);""")
    point = ' r.cursor={top:{...frame},root,closed,section,maxDigits:Math.max(maxDigits,n.length)};'
    change(point, ' if(group.leo)leoArgumentRow(r,group,items);\n' + point)
    change("""   for(const step of r.steps){
     const k=step.index;""", """   for(const step of r.steps){
     if(step.argumentContinuation||step.argumentMarker==='header'){
       // Keep paragraph projection and the caret transcript aligned with
       // the physical fragments without executing another deduction.
       cell.steps.push({step,at:lines.length-1,structureStart:lines.length,fragment:true});continue
     }
     const k=step.index;""")
    change('     let text=paragraphCommand(commandAt(context,k)),previous;',
           "     let text=step.argumentMarker==='open'?'Proof':paragraphCommand(leoSoftCommand(context,k)),previous;")
    anchor = "       text=orderedProofPremise(text,commandAt(meta,g.claim));"
    change(anchor, anchor + r"""
     else if(g.leo&&g.attached&&!g.naming&&(step.open&&step.path.length===1||!step.path.length)&&
          !step.arbitrary&&!step.combinedLet&&/^Assume [\p{L}_]\w*\([^)]*\w/u.test(text)&&
          !g.steps.slice(0,k-g.start-1).some(s=>!s.argumentMarker&&!s.comment&&!s.announcement)){
       const implicit=text.replace(/^Assume /,'Assume we are given ');
       const recovered=orderedProofPremise(implicit,commandAt(meta,g.claim));
       if(recovered!==implicit)text=recovered
     }""")
    change("if(step.open&&!step.namedProof)block.checks.push(put('Proof',step.n+'.0'));",
           "if(step.open&&!step.namedProof&&!step.argumentMarker)block.checks.push(put('Proof',step.n+'.0'));")
    change("if(step.cmd==='qed'&&/^QED$/i.test(text)&&g.attached",
           "if(!step.argumentMarker&&step.cmd==='qed'&&/^QED$/i.test(text)&&g.attached")
    change("       const at=put(text,step.n);",
           "       const at=put(leoArgumentCommand(step,text,lines.at(-1),numbers.at(-1)),step.n);")
    # Read the claim once. Premise ordering, hint matching and the two
    # directions of an equivalence all use that statement without wire flags.
    point = ' const lines=[],numbers=[],map=[],blocks=[];'
    change(point, point + r"""
 const claimText=g=>lines[map[g.claim].at].replace(/\uFE01$/,'');""")
    for prefix in ('     ', 'orderedProofPremise(text,', 'orderedProofPremise(implicit,', 'const target='):
        change(prefix + 'commandAt(meta,g.claim)', prefix + 'claimText(g)')
    # Mark finished Leo arguments, including those with explicit boundaries.
    # An ignored draft must not open a kernel frame before the next claim.
    # The edit plan already ends a partial body with !end-draft.
    interrupted = 'r.argumentBody?.interrupted'
    if 'if(g.interrupted&&!editing)' in html:
        interrupted += '&&!editing'
    change('     if(r.leoClaim)command=leoClaimCommand(command);',
           f"""     if(r.leoClaim)command=leoClaimCommand(command);
     if(r.emptyArgument||{interrupted})command='';""")
    change('block={g,begin:put(g.interrupted', 'block={g,begin:map[g.argumentHead]?.at??put(g.interrupted')
    if 'function localLayout(meta,plan){' in html:
        point = '   const r=meta[i],cell=map[i],block=cell.block;'
        change(point, point + """
   if(r.argumentBody&&map[r.argumentBody.start]?.block)continue;""")
        change("     const part=add(rows[0]??i,'proof',at,rows);",
               """     if(g.argumentHead!=null)rows.unshift(g.argumentHead);
     const part=add(rows[0]??i,meta[g.argumentHead]?.cmd||'proof',at,rows);""")
    # The worker always checks the literal sequence before trying alternatives.
    anchor = "plan.lines[begin]='Proof !checking @'+task.meta[g.claim].n"
    change(anchor, anchor + '+leoBoundaryHint(g)')
    anchor = "lines[begin]='Proof !checking @'+rows[g.claim].n;"
    if anchor in html:
        change(anchor, anchor[:-1] + '+leoBoundaryHint(g);')
        change('   if(g.naming||keepOrder){', '   if(g.naming||keepOrder||leoBoundaryHint(g)){')
    if 'function projectResult(m,plan){' in html:
        point = '   if(!g.closed&&projected[g.end]){'
        change(point, """   if(g.argumentHead!=null){
     const written=g.steps.some(s=>!s.comment&&!s.argumentMarker&&s.cmd!=='qed'&&!s.waiting);
     const state=!written||!g.closed?'missing':valid?'confirmed':'invalid';
     projected[g.argumentHead].argumentVerdict={state,message:written?message:'Write the argument before confirming it.'}
   }
""" + point)
        change('   const results=cell.steps.map(({step,at,previous,finish})=>{',
               """   const results=cell.steps.map(({step,at,previous,finish,fragment})=>{
     if(fragment)return {step,result:{status:'idle'}};""")
    from section_numbers import install as section_numbers
    return section_numbers(html, once)
