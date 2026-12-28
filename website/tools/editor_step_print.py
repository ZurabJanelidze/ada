"""Print proof-local numbers while preserving the parser's citation targets."""


def step_print(html, once, verification=False):
    # This is the same formatter for Notebook, PDF, LaTeX and the reader.
    # A resolved reference keeps its original target and optional part.
    html = once(html, ' function links(scope,k,raw){', r""" function printedStepMark(label){
   // Mark the label run so Fitch can move it into the margin without
   // pattern matching the author's formulas or text.
   return forPDF?'\\adaproofmark{'+plain(label)+'}':plain(label)
 }
 function links(scope,k,raw){""")
    html = once(html, '   function add(from,to,target,caption){',
                '   function add(from,to,target,caption,numbered=true){')
    html = once(html, '     const text=nums.citation(target,caption??printedCitation(target,raw.slice(from,to)));',
                '''     const local=numbered&&!target.prefix&&stepDisplay(rows,target);
     const text=local||nums.citation(target,caption??printedCitation(target,raw.slice(from,to)));''')
    html = once(html, 'if(hit.target)add(hit.from-shift,hit.to-shift,targetOf(scope,hit.target))',
                "if(hit.target)add(hit.from-shift,hit.to-shift,targetOf(scope,hit.target),null,hit.kind!=='name')")
    html = once(html, '''       const {from,to}=r.mark,source=raw.slice(from,to),shown=nums.citation(r,source);
       if(source!==shown)out.push({from,to,ref:plain(shown)})''',
                '''       const {from,to}=r.mark,source=raw.slice(from,to),label=stepTagLabel(rows,r,r.mark);
       const shown=label||nums.citation(r,source);
       if(source!==shown||''' + ('r.mark.custom||r.mark.title' if verification else 'label') + ''')out.push({from,to,ref:label?printedStepMark(label):plain(shown)})''')
    # Older manuscripts with explicit Proof / QED have headings in addition
    # to local step numbers. Preserve the role and any author-supplied name.
    html = once(html, "   const heading=label+(stamp?' '+stamp:'')+(name?' ('+manuscript(name)+')':'')+'.';",
                """   const localStep=stepDisplay(rows,row);
   const heading=label+(stamp&&!localStep?' '+stamp:'')+(name?' ('+manuscript(name)+')':'')+'.';""")
    html = once(html, '     let caption=plain(heading);',
                "     let caption=(localStep?printedStepMark(localStep+'.')+' ':'')+plain(heading);" if verification else
                """     let caption=plain(heading);
     if(localStep){
       const mark=printedStepMark('('+localStep+')');
       caption=localStep.startsWith(label+' ')&&!name?mark:mark+' '+caption
     }""")
    html = once(html, "       else if(cmd==='textit')scan(group(),{...style,italic:true});",
                """       else if(cmd==='adaproofmark')scan(group(),{...style,stepMark:true});
       else if(cmd==='textit')scan(group(),{...style,italic:true});""")
    return html
