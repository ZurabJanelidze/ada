"""Install the common proof-local labels in the interactive and print models."""
from pathlib import Path


def install_step_numbers(html, once):
    from editor_rewrite import deduction_commands
    html = deduction_commands(html, once)
    from step_syntax import step_syntax
    html = step_syntax(html, once)
    point = 'function displayNumbering(rows){'
    code = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    return once(html, point, code + '\n' + point)


def proof_steps(html, once):
    from editor_step_numbers import step_renumber
    from editor_step_print import step_print
    from editor_step_ui import apply_step_ui

    html = install_step_numbers(html, once)
    html = step_renumber(html, once)
    html = step_print(html, once)
    html = apply_step_ui(html, once)

    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    point = 'function typeVisibleParts(tr){'
    step_menus = r"""
// Source and Notebook offer the same roles. The legacy Step and square
// bracket triggers still browse eligible lines, with their current labels.
function stepOptionMatches(label,typed){
 const query=typed.toLowerCase().replace(/\s+/g,' ');
 if(label.toLowerCase().startsWith(query))return true;
 const legacy=query.match(/^(?:\[|st(?:e(?:p ?)?)?)([\d.]*)$/);
 return !!legacy&&label.split(' ').at(-1).startsWith(legacy[1])
}
function stepMarkerChoice(left,after){
 const token=left.match(/(?:^|[ \t])(\([a-z]{2,})$/i)?.[1];
 if(!token)return;
 const role=['Assumption','Conclusion','Step',...(leoArgumentInput()?['Goal']:[])].find(name=>name.toLowerCase().startsWith(token.slice(1).toLowerCase()));
 if(!role)return;
 const head=left.slice(0,-token.length),lead=/(?:^|\.\s+)\s*(?:Next\s*,\s*)?$/i.test(head);
 if(leoArgumentInput())after=after.replace(/\s+QED\.\s*$/,'');
 if(!lead&&(beforeStepNumber.test(head)||!/^\)?\s*(?:\.(?:\s|$)|$)/.test(after)))return;
 const label='('+role+')',space=lead&&!/^\)?\s/.test(after);
 return {token,label,insert:label+(space?' ':'')}
}
function prospectiveStepLabel(rows,step){
 const group=stepGroup(rows,step),role=stepRole(step);
 if(!group)return stepDisplay(rows,step)||role;
 let number=1;
 for(const prior of group.steps){
   if(prior===step)break;
   if(numberedStep(prior)&&stepRole(prior)===role)number++
 }
 return role+' '+number
}
function stepMenuText(scope,row){
 return proofStepText(scope,row).replace(/^\((?:Assumption|Conclusion|Argument|Goal|Step) \d+\)\s*|\s+\((?:Assumption|Conclusion|Argument|Goal|Step) \d+\)(?=\.?$)/,'').trim()
}
"""
    change(point, Path(__file__).with_name('step_input.js').read_text(encoding='utf-8') + step_menus + point)
    # Every inline search opener, including “This yields”, participates in
    # the same incremental proof recognition and citation menus as “Then”.
    change("if(!['','assume','introduce','conclude','then'].includes(base.rows[j].cmd))break;",
           "if(!isProofStep(base.rows[j].cmd)&&!['','assume','introduce','conclude'].includes(base.rows[j].cmd))break;")
    change("['introduce','conclude','proof','compute','prove','then'].includes(kind)",
           "isSearch(kind)||['introduce','conclude','proof'].includes(kind)")
    change("const step=scope[k],at=step.from??step.line.from;",
           "const step=scope[k],at=stepCommandFrom(step,ctx.pos);")
    change("if(sentence&&!sentence.step.comment&&wordGuidance(s.sliceDoc(sentence.step.from,p),sentence.rows,sentence.i)?.live){startCompletion(view);return}",
           """if(sentence&&(!sentence.step.comment||sentence.step.announcement)){
       const input=s.sliceDoc(stepCommandFrom(sentence.step,p),p);
       const prefix=sentence.step.announcement?input.replace(goalLead,'Then'):input;
       if(wordGuidance(prefix,sentence.rows,sentence.i)?.live){startCompletion(view);return}
     }""")
    change("const also={label:'and',apply:'and ',detail:",
           "const also={label:'and',apply:'and ',continuation:true,detail:")
    change("choice?.continuation||/(?:^|",
           "choice?.continuation||choice?.detail===useHintsDetail||isProofStep(commandKey(text.toString()))||/(?:^|")
    # Guidance sees the stored bracket address before the checker replaces
    # it by a margin reference. Treat a selected step as a complete hint.
    change("if(raw.startsWith('@')){\n   kind='margin';matches=entries.filter(o=>o.ref===raw)",
           """if(raw.startsWith('[')){
   kind='number';matches=entries.filter(o=>o.localStep&&o.stepInput===raw)
 }else if(raw.startsWith('@')){
   kind='margin';matches=entries.filter(o=>o.ref===raw)""")
    # A marker can be the entire first line while the user is still typing.
    # Only its own address qualifies. A standalone earlier address is a use.
    change(r"first=raw.trim().replace(/^\[(?:[\d.]+)?\]\s*/,'');",
           r"first=raw.trim().replace(/^\[(?:[\d.]+)?\]\s*(?=\S)/,'');")
    # In explicit Proof / QED blocks there is one command per physical
    # row. Reserve the address while the command word is still incomplete.
    change("const tagged=!exact&&!announcement&&!isComment(line.text)",
           r"""const tagged=!exact&&stack.length>1&&/^\s*\((?:Assumption|Conclusion)\)(?=\s|$)/i.test(line.text)?
     labelParts(line.text,true):!exact&&!announcement&&!isComment(line.text)""")
    anchor = "   const expected=(frame.stamp||section||1)+'.'+(frame.step+1);"
    change(anchor, anchor + """
   if(tagged?.mark?.auto)tagged.mark.num=expected;
   if(!typed&&stack.length>1&&tagged&&line.text.trim()==='['+expected+']'){
     tagged.mark=tagged.tags.shift();
     tagged.masked=''
   }
   const pendingMark=!typed&&stack.length>1&&tagged?.mark&&
     !line.text.slice(0,tagged.mark.from).trim()&&!tagged.masked.trimEnd().endsWith('.');
   if(pendingMark)part.waiting=true;""")
    change("}else if(typed&&typed!=='qed'&&typed!=='prooflink'&&typed!=='inherit'){",
           "}else if(pendingMark||typed&&typed!=='qed'&&typed!=='prooflink'&&typed!=='inherit'){")
    # A pasted Step citation carries the displayed selector, even when a
    # complete sentence was copied. Plain .ada pastes keep stored selectors.
    change(r"if(paste&&!/^(?:\[[\d.]+\])?#?\d+$/.test(text))return;",
           r"if(paste&&!tr.effects.some(e=>e.is(visibleStepPaste))&&!/^(?:\[[\d.]+\])?#?\d+$/.test(text))return;")
    change("if(!found)return '!citation-error ['+t.num+'] is not an earlier marked step in this scope.';",
           "if(!found)return '!citation-error '+(stepDisplay(rows,r,t.num)||'['+t.num+']')+' is not an earlier marked step in this scope.';")
    change('EditorState.transactionFilter.of(formatHeadings),',
           'proofNameEdits,EditorState.transactionFilter.of(formatHeadings),'
           'EditorState.transactionFilter.of(followProofNames),EditorState.transactionFilter.of(typeStepReferences),')
    # Preserve an unfinished word boundary when editing a subproof name
    # immediately before the full stop at the end of a physical paragraph.
    change('if(space&&space.index>0&&(!h||space.index>=h.end||h.number||!stamp))',
           '''if(space&&space.index>0&&(!h||space.index>=h.end||h.number||!stamp)&&
        !tr?.effects.some(e=>e.is(proofNameRenamed)&&e.value.some(p=>p.to===line.from+space.index+space[0].length)))''')
    change('EditorView.clipboardInputFilter.of(pasteText),',
           'EditorView.clipboardInputFilter.of(pasteText),EditorView.clipboardOutputFilter.of(copyStepReferences),EditorView.atomicRanges.of(stepAtomicRanges),')
    # Keep proof numbers visible while editing, including on a line that
    # also has a hidden assumption or renumbered component selector.
    change(' if(!nums.changed&&!showParts&&!view.hasFocus)return;', '')
    change("     if(!nums.changed&&!line.text.includes('#'))continue;",
           "     if(!nums.changed&&!/[#\\[]/.test(line.text)&&!numericStepSyntax.test(line.text))continue;")
    change("     if((showParts||editing.has(n))&&line.text.includes('#')){",
           """     if(line.text.includes('[')||numericStepSyntax.test(line.text))for(const {from,to,value} of stepLineEdits(doc,i))
       replace(line.from+from,line.from+to,value,true);
     if((showParts||editing.has(n))&&line.text.includes('#')){""")
    change("if(tag?.num)replace(base+tag.from+1,base+tag.to-1,nums.number(tag.num))",
           "if(tag?.num&&!stepTagLabel(rows,r,tag))replace(base+tag.from+1,base+tag.to-1,nums.number(tag.num))")
    # A stable Notebook proof can be renumbered in isolation. Keep original
    # row indices for scope resolution and restrict just the marker scans.
    change("const rows=changedStructure(tr).rows,edits=headingChanges(rows,tr);",
           "const rows=changedStructure(tr).rows,local=notebookNumberingScope(tr,rows);\n"
           " const edits=headingChanges(rows,tr,local);")
    change(" renumberReferences(tr,rows,edits);", " if(!local)renumberReferences(tr,rows,edits);")
    change("function headingChanges(rows,tr){\n const changes=[];\n for(let i=tr?changedFrom(tr):0;i<rows.length;i++){",
           "function headingChanges(rows,tr,local){\n const changes=[],stop=local?.stop??rows.length;\n"
           " for(let i=tr?changedFrom(tr):0;i<stop;i++){")
    change(" numberSteps(rows,tr,changes);", " numberSteps(rows,tr,changes,local);")
    change("function numberSteps(rows,tr,edits){\n const {labels,uses}=stepTags(rows);",
           """function numberSteps(rows,tr,edits,local){
 if(tr)followParagraphNumbers(rows,tr,edits,local?.stop);
 const tags=all=>stepTags(local?all.slice(local.start,local.stop):all);
 const {labels,uses}=tags(rows);""")
    change("const old=tr?stepTags(structure(tr.startState.doc).rows)",
           "const old=tr?tags(structure(tr.startState.doc).rows)")
    change("         if(!hit.target||hit.kind!=='number')continue;",
           """         if(!hit.target||hit.kind!=='number')continue;
         if(!hit.target.prefix&&stepDisplay(rows,r,hit.target.stamp))continue;""")
    # The ordinary "by" menu includes both local sentences and public
    # statements. Keep a stored address for insertion, including unmarked
    # targets in old manuscripts that cite an Assumption or Conclusion.
    change(" const entries=citationOptions(rows,i);\n const checked=equalPrefix(vocabulary,rows,i)?vocabulary.rows:null;",
           r""" const entries=citationOptions(rows,i);
 for(const entry of entries){
   if(entry.prefix)continue;
   const target=rows[entry.index],label=stepDisplay(rows,target);
   if(!label)continue;
   entry.localStep=label;
   entry.stepInput=stepCitation(target,target.stamp);
   entry.text=stepMenuText(rows,target)
 }
 const checked=equalPrefix(vocabulary,rows,i)?vocabulary.rows:null;""")
    change("   const caption=nums.citation(entry,printed),short=nums.citation(entry,label);",
           "   const caption=entry.localStep||nums.citation(entry,printed),short=entry.localStep||nums.citation(entry,label);")
    change("   const insert=byName?named:printed;", "   const insert=byName?named:entry.stepInput||printed;")
    change("   const detail=[other,ref,!labelMatch", "   const detail=[other,entry.localStep?'':ref,!labelMatch")
    # Selecting a menu item inserts its stored identity, not its caption.
    change(" const options=markedSteps(scope,k).filter(c=>nums.number(c.stamp).startsWith(match[1])||c.stamp.startsWith(match[1])).map(c=>{\n   const label='['+nums.number(c.stamp)+']',row=scope[c.index];",
           """ const options=markedSteps(scope,k).filter(c=>
   stepOptionMatches(stepDisplay(rows,scope[c.index]),'['+match[1])||
   nums.number(c.stamp).startsWith(match[1])||c.stamp.startsWith(match[1])).map(c=>{
   const row=scope[c.index],label=stepDisplay(rows,row)||'['+nums.number(c.stamp)+']';""")
    change(r"detail:nums.text((row.raw||row.line.text).replace(/\s*\[[\d.]+\]/,'').trim())",
           "detail:nums.text(stepMenuText(scope,row))")
    change("options.push({label:'[]',detail:'Show this step’s number so you can cite it later.',input:'[]',apply:replace});",
           """options.push({label:'('+prospectiveStepLabel(rows,scope[k])+')',
     detail:'Label this line so you can cite it later.',input:'[]',apply:replace});""")
    change("give the name of an open subproof or a Step inside it.",
           "give the name of an open subproof or cite a line inside it.")
    change("Close the named subproof or the one containing a Step, including any subproofs inside it.",
           "Close a subproof by name or cite a line inside it. This also closes its nested subproofs.")
    change("if('step'.startsWith(query))options.push({label:'Step',apply:'Step ',detail:completesHelp});",
           """for(const o of proofStepOptions(ctx.state.doc,ctx.pos))
     if(citationKey(o.label).startsWith(query))options.push({label:o.label,apply:o.input,detail:o.detail});""")
    change(" const brackets=bracketMenu(ctx,rows,i);",
           r""" const marker=stepMarkerChoice(raw,ctx.state.sliceDoc(ctx.pos,line.to));
 if(marker&&(here.paragraph||here.depth)){
   const apply=(view,option,from,to)=>{
     if(view.state.sliceDoc(to,to+1)===')')to++;
     view.dispatch({changes:{from,to,insert:marker.insert},selection:{anchor:from+marker.insert.length},
       userEvent:'input.type',scrollIntoView:true})
   };
   return {from:ctx.pos-marker.token.length,filter:false,options:[
     {label:marker.label,detail:'Number this line in the current proof.',apply}]}
 }
 const typedStep=stepQuery(raw);
 if(typedStep){
   const options=proofStepOptions(ctx.state.doc,ctx.pos).filter(o=>stepOptionMatches(o.label,typedStep))
     .map(o=>({label:o.label,detail:o.detail,apply:o.input}));
   return options.length?{from:ctx.pos-typedStep.length,options,filter:false}:null
 }
 if(/\bStep[ \t]*$/i.test(raw))return null;
 const brackets=bracketMenu(ctx,rows,i);""")
    change(r"if(/(?:^|[\s)}])\[[\d.]*$/.test(raw)||sentence&&",
           r"if(stepQuery(raw)||stepMarkerChoice(raw,'')||/(?:^|[\s)}])\[[\d.]*$/.test(raw)||sentence&&")
    return html
