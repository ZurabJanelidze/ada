"""Share public section addresses across the interactive and publication readers."""
from pathlib import Path


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    source = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    marker = 'function sourceHeading(text,readOrigin=true){'
    change(marker, source + '\n' + '''function sourceHeading(text,readOrigin=true,single=false){
 const theory=namedTheory(text);
 if(theory)return theory;''')
    change('const h=sourceHeading(origin.text,false);','const h=sourceHeading(origin.text,false,single);')
    change("function labelled(text,words=[]){", "function labelled(text,words=[],single=false){")
    change(" const heading=sourceHeading(text);\n if(!heading)return unnumbered(text,words);",
           " const heading=sourceHeading(text,true,single);\n if(!heading)return unnumbered(text,words);")
    change("function sourceLine(text,ops,exact=false){","function sourceLine(text,ops,exact=false,single=false){")
    change(" const raw=text.trimEnd(),heading=sourceHeading(raw);", " const raw=text.trimEnd(),heading=sourceHeading(raw,true,single);")
    change(" const part=labelled(body,ops);", " const part=labelled(body,ops,single);")
    change("root?number.includes('.'):!number.includes('.')", "root?number.includes('.'):!single&&!number.includes('.')")
    change(" if(alternate&&alternate[2].trim()){",
           " if(alternate&&alternate[2].trim()&&(single||alternate[3].includes('.'))){")
    # Extend the two title orders, but never treat a decimal formula as
    # an incomplete section address. Standalone proof steps stay numeric.
    for kind, old, new in [
        ('alternateHeading', r'(\d+(?:\.\d+)+)', r'((?:[A-Z]+\d*\.)?\d+(?:\.\d+)*)'),
        ('numberedHeading', r'(\d+(?:\.\d+)*)', r'((?:[A-Z]+\d*\.)?\d+(?:\.\d+)*)'),
        ('commandStart', 'Theory|Inherit|', 'Theory|Inherit|Extract from Theory|'),
        ('missingCitation', r'\s+\d', r'\s+(?:[A-Z]+\d*\.)?\d'),
        ('citationStart', r'\s+\d', r'\s+(?:[A-Z]+\d*\.)?\d')
    ]:
        at = html.index(' '+kind+':stepPattern(')
        pattern = html[at:html.index('\n',at)]
        change(pattern, once(pattern, old, new))
    change(r'\d+\.\d+(?!\d|\.\d)|Theory|Theorem(?!-Definition',
           r'(?:[A-Z]+\d*\.)?\d+(?:\.\d+)?(?!\d|\.\d)|Theory|Extract from Theory|Theorem(?!-Definition')
    change(r'\d+\.\d+\.(?:\s|$)/i.test(text)', r'(?:[A-Z]+\d*\.)?\d+(?:\.\d+)?\.(?:\s|$)/i.test(text)')
    change('const part=sourceLine(tagged?.masked||line.text,stack.at(-1).ops,exact);',
           'const part=sourceLine(tagged?.masked||line.text,stack.at(-1).ops,exact,stack.length===1&&!!rows[root]?.sectionTheory);')
    change("   let typed=blockCommand(line,part,rows.at(-1)?.cursor,exact);",
           """   let typed=blockCommand(line,part,rows.at(-1)?.cursor,exact);
   if(typed==='argument'&&rows[root]?.sectionTheory&&part.heading?.number)typed='proof';""")
    change("   if(h?.number&&!h.section&&!h.name&&h.number!==expected&&h.end===line.text.trimEnd().length){",
           "   if(h?.number&&!h.section&&!h.name&&h.number!==expected&&!rows[root]?.sectionTheory&&h.end===line.text.trimEnd().length){")
    change("// Sections are comment ranges, independent of the argument stack and of\n// the checker's statement numbering. A leading tab is always a plain note.",
           "// Section commands share the outline and folding index with legacy headings.")
    change("function clusterMarker(text,inProof=false){\n if(!/^ *#/.test(text))return null;",
           "function clusterMarker(text,inProof=false){\n if(!/^ *#/.test(text))return sectionMarker(text);")
    change("   const marker=clusterMarker(raw,true);\n   if(marker){",
           "   const marker=clusterMarker(raw,true);\n   if(marker?.formal)break;\n   if(marker){")
    change("   if(clusterMarker(raw)?.kind==='Supercluster')break;",
           "   if(sectionMarker(raw)||clusterMarker(raw)?.kind==='Supercluster')break;")
    change(" return proofBoundary.test(text)||", " return !!sectionMarker(text)||proofBoundary.test(text)||")
    # Insert first-class commands from Source and retain the legacy menu
    # when a writer has explicitly entered a hash prefix.
    change("   options.push({label,detail:details[i]+' Use {{…}} for an ADA expression in the name.',input:hashes+label+' (name):'})",
           """   const command=!afterHash&&!inProof&&label!=='Supercluster';
   const input=command?label+' (name).':hashes+label+' (name):';
   options.push({label,detail:details[i]+' Use {{…}} for an ADA expression in the name.',input})""")
    change("   options.push({label,detail:'Close this '+name.toLowerCase()+' here.',input:(afterHash?'':'# ')+label})",
           """   const command=!afterHash&&!inProof&&['Section','Subsection'].includes(name);
   const input=command?label+'.':(afterHash?'':'# ')+label;
   options.push({label,detail:'Close this '+name.toLowerCase()+' here.',input})""")
    change("     for(const opt of clusterOptions(context.cluster))add(opt.label,opt.detail,opt.input)",
           """     for(const opt of clusterOptions(context.cluster,false,nested))add(opt.label,opt.detail,opt.input)""")
    change(" if(isComment(prefix))return result;\n const head=start.match(commandPattern)",
           r""" if(isComment(prefix))return result;
 if(!nested&&/^(?:S(?:e\w*|u\w*)?|End(?:\s+\w*)?)$/i.test(start)){
   for(const opt of clusterOptions(context.cluster)){
     if(opt.label.toLowerCase().startsWith(start.toLowerCase()))add(opt.label,opt.detail,opt.input)
   }
   if(options.length&&start.length>1)return filterFrom(start)
 }
 const head=start.match(commandPattern)""")
    change(r" const open=/^ *#+[ \t]+(?:Supercluster|Section|Subsection|Cluster|Subcluster|Part|Subpart)",
           r""" const heading=sectionMarker(s);
 if(heading?.title)return {from:line.from+heading.titleFrom,to:line.from+heading.titleFrom+heading.title.length};
 const open=/^ *#+[ \t]+(?:Supercluster|Section|Subsection|Cluster|Subcluster|Part|Subpart)""")
    for view in ('s.sliceDoc(pos,line.to)', 'v.state.sliceDoc(sel.head,line.to)'):
        change(r"/^\)?:$/.test("+view+")", r"/^\)?[:.]$/.test("+view+")")
    change("   if(clusterMarker(row.line.text,row.depth>0)?.closing)return;",
           "   if(clusterMarker(row.line.text,row.depth>0)?.closing&&!(typeof notebook!=='undefined'&&notebook&&row.sectionBoundary&&!isComment(row.line.text)))return;")
    change("if(cmd==='prooflink'||cmd==='inherit'){",
           "if(cmd==='prooflink'||cmd==='inherit'||cmd==='extract from theory'||row.sectionBoundary){")
    change("   const row=data[i],{cmd,ops}=row;\n   if(isComment(s))",
           """   const row=data[i],{cmd,ops}=row;
   if(row.sectionBoundary&&!isComment(s)){
     mark(0,s.length,row.cluster?'headingText dt-'+headingKeys[row.cluster.kind]:'kw');
     return
   }
   if(isComment(s))""")
    change("inherit:line.clean.trim(),proof:'Argument'", "inherit:line.clean.trim(),'extract from theory':line.clean.trim(),proof:'Argument'")
    change("'a “# Section (Title):”':'a “## Subsection (Title):”'", "'a “Section (Title).”':'a “Subsection (Title).”'")
    change("typed!=='prooflink'&&typed!=='inherit'", "typed!=='prooflink'&&typed!=='inherit'&&typed!=='extract from theory'")
    change("   if(marker)groupLine(rows,frame,r,i,marker);",
           """   if(marker)groupLine(rows,frame,r,i,marker);
   if(!exact)sectionRow(frame,r,marker,rows[root]);
   if(r.depth&&stack[0].sectionLabels)r.sectionPath=stack[0].sectionLabels.number;""")
    # Also cover the Notebook's incremental paragraph reparses and search
    # previews, which can bypass the ordinary document traversal.
    change("   root,bases:frame.bases,beforeRoot:root,owner:group.start,depth:depth+1,",
           """   sectionPath:rows[group.claim]?.sectionPath??rows[group.argumentHead]?.sectionPath??frame.sectionLabels?.number,
   root,bases:frame.bases,beforeRoot:root,owner:group.start,depth:depth+1,""")
    change("   owner:group.start,root:physical.root,bases:physical.bases,beforeRoot:physical.beforeRoot,",
           "   sectionPath:physical.sectionPath,owner:group.start,root:physical.root,bases:physical.bases,beforeRoot:physical.beforeRoot,")
    change("       frame.ops=base.ops;", "       frame.ops=sectionBaseOps(base);")
    change("   if(r.hidden||r.depth||r.waiting)return [];\n   const t=r.line.text;",
           "   if(r.hidden||r.depth||r.waiting||r.sectionPath)return [];\n   const t=r.line.text;")
    change(" const src=origin.row;\n if(origin.step){",
           """ const src=origin.row;
 if(src.sectionPath&&(src.root!==row.root||!sectionContains(src.sectionPath,row.sectionPath)))return false;
 if(origin.step){""")
    change(" if(row.hidden)return '';\n if(!preparedCommands.has(row))",
           """ if(row.hidden)return '';
 if(row.sectionCommand!=null)return row.sectionCommand;
 if(!preparedCommands.has(row))""")
    change("return row?.cmd==='theory'&&!row.waiting&&!row.depth&&!row.hidden&&row.root>=0&&",
           "return row?.cmd==='theory'&&!row.sectionTheory&&!row.waiting&&!row.depth&&!row.hidden&&row.root>=0&&")
    change("     const match=/^Inherit\\s+Theory\\s+([1-9]\\d*)$/i.exec(part.text.trim());\n     const p=match?rows.findIndex((v,k)=>k<root&&v.stamp===match[1]&&parentTheory(rows,v,k)):-1;",
           r"""     const match=/^Inherit\s+Theory\s+(.+)$/i.exec(part.text.trim());
     const label=match?.[1].replace(/^\((.*)\)$/,'$1').trim();
     const parents=match?rows.filter((v,k)=>k<root&&parentTheory(rows,v,k)&&
       (v.stamp===label||!!v.sectionTheory&&v.sectionTheory===label)):[];
     const p=parents.length===1?parents[0].root:-1;""")
    change(" return {ref:'@'+prefix+r.n,label,name:name||'',kind,origin:item?.title||'',qualified:prefix+label,",
           """ return {ref:'@'+prefix+r.n,label,name:name||'',kind,origin:item?.title||'',qualified:prefix+label,
   sectionTheory:r.sectionTheory,sectionNumber:r.sectionNumber,""")
    change("function resultLabel(r){return (citationLabels[resultKind(r)]||r.cmd)+' '+r.stamp}",
           "function resultLabel(r){return (citationLabels[resultKind(r)]||r.cmd)+' '+publicNumber(r)}")
    change(" const changed=!show||sections||subs;", " const changed=!show||sections||subs||rows.some(r=>r.sectionTheory);")
    change(" function number(id){\n   id=String(id??'');", """ if(changed)for(const row of rows){
   if(row.sectionNumber!=null&&row.stamp)map.set(row.stamp,row.sectionNumber);
   if(row.sectionLabel)headings.set(row,row.sectionLabel)
 }
 function number(id){
   id=String(id??'');""")
    change("   if(value===id)return words;", "   if(value===id||r.sectionNumber!=null&&words.includes(r.sectionNumber))return words;")
    change("   const {line,stamp}=rows[i];\n   let h=rows[i].heading;", """   const {line}=rows[i],stamp=publicNumber(rows[i]);
   let h=rows[i].heading;""")
    change("   if(old.stamp!==next.stamp||old.name!==next.name||resultKind(old)!==resultKind(next))",
           "   if(old.stamp!==next.stamp||publicNumber(old)!==publicNumber(next)||old.name!==next.name||resultKind(old)!==resultKind(next))")
    change("rows[i].stamp===before[i].stamp&&\n     rows[i].name", "rows[i].stamp===before[i].stamp&&publicNumber(rows[i])===publicNumber(before[i])&&\n     rows[i].name")
    change(r" return hit.raw.replace(/\d+(?:\.\d+)+(?=\)?$)/,next.stamp)",
           r" return hit.raw.replace(/(?:[A-Z]+\d*\.)?\d+(?:\.\d+)*(?=\)?$)/,publicNumber(next))")
    change("   const parent=before[r.inherit],start=parent.line.from+parent.line.text.search(/\\S/);",
           """   const parent=before[r.inherit],start=parent.line.from+parent.line.text.search(/\\S/);
   if(parent.sectionTheory&&!/\\d+\\s*\\.\\s*$/.test(r.line.text))continue;""")
    # A same-file sibling can supply a theorem via their shared parent.
    # The checker decides whether its enclosing prerequisites hold.
    change("   if(!r||(r.waiting&&!r.renameTail)||!citationLabels[r.cmd]||r.cmd==='notation'||(r.root!==here.beforeRoot&&!here.bases?.includes(r.root)))return;",
           """   if(!r||(r.waiting&&!r.renameTail)||!citationLabels[r.cmd]||r.cmd==='notation'||!sectionVisible(r,here))return;
   const otherTheory=r.root!==here.beforeRoot&&!here.bases?.includes(r.root);
   if(otherTheory&&(!r.sectionTheory||!r.bases?.length||r.bases[0]!==here.bases?.[0]||
       !rows[here.beforeRoot]?.sectionTheory||r.depth||!sectionExport(r.cmd)))return;""")
    change("   out.push(citationRecord(r,j))", """   const entry=citationRecord(r,j);
   if(otherTheory||r.sectionTheory&&r.root!==here.beforeRoot){
     entry.otherTheory=otherTheory;
     entry.ancestor=!otherTheory;
     entry.qualified=r.sectionTheory.replace(/\\s+/g,'_')+'.'+entry.label
   }
   out.push(entry)""")
    change("   if(!r.depth&&!r.waiting&&citationLabels[r.cmd]&&r.cmd!=='notation'",
           "   if(!r.depth&&!r.waiting&&(!r.sectionPath||sectionExport(r.cmd))&&citationLabels[r.cmd]&&r.cmd!=='notation'")
    change("   if(r.waiting||r.hidden)continue;\n   if(!r.depth&&r.name)labels[r.n]=r.name;",
           """   if(r.waiting||r.hidden)continue;
   if(r.sectionPath&&!sectionExport(r.cmd)){
     if(item.names)for(const [key,n] of Object.entries(item.names))if(String(n)===String(r.n))delete names[key];
     continue
   }
   if(!r.depth&&r.name)labels[r.n]=r.name;""")
    change("   if(r.waiting||r.cmd==='inherit'||here.closed||", "   if(!sectionVisible(r,here)||r.waiting||r.cmd==='inherit'||here.closed||")
    change("     const add=token=>{\n       if(!token?.trim()||g.own.has(token)||",
           """     let own=g.own;
     if(r.sectionPath){
       const areas=g.sectionDeclarations??=new Map();
       if(!areas.has(r.sectionPath))areas.set(r.sectionPath,new Map());
       own=areas.get(r.sectionPath)
     }
     const add=token=>{
       if(!token?.trim()||own.has(token)||""")
    change("       g.own.set(token,{token,group:g,i,source:r.line.text,reference:",
           "       own.set(token,{token,group:g,i,source:r.line.text,reference:")
    change("   return ctx?.roots.get(row?.root??-1)", "   return sectionPins(ctx?.roots.get(row?.root??-1),row?.sectionPath)")
    change("   const row={n:key,cmd,stamp,root:line.root,bases:line.bases,beforeRoot:line.beforeRoot,owner:-1,depth:depth+1,",
           "   const row={n:key,cmd,stamp,root:line.root,bases:line.bases,beforeRoot:line.beforeRoot,sectionPath:line.sectionPath??meta[line.claim]?.sectionPath,owner:-1,depth:depth+1,")
    change(" const number=key.match(numberedCitation),paren=key.match(/^\\(([^()[\\]]+)\\)$/);",
           r""" const number=key.match(numberedCitation),paren=key.match(/^\(([^()[\]]+)\)$/);
 const site=sectionReference(raw);
 if(site&&site.raw===raw&&(site.number.includes('.')||entries.some(o=>o.sectionNumber===site.number)&&
     !entries.some(o=>o.localStep&&citationKey(o.localStep)===citationKey(raw)))){
   const hit=sectionHit(site,entries);
   if(hit.target&&isNote(hit.target.kind))hit.error=raw+' is a target. Choose an established result.';
   return hit
 }""")
    change("     const val=rest.slice(prefix.length),label=val.match(numberedCitation);",
           """     const site=sectionReference(rest);
     if(site&&(site.number.includes('.')||site.theory||site.label&&
        !/^(?:Assumption|Conclusion|Goal|Argument)$/i.test(site.label)||
        site.label&&!stepByLabel(rows,r,site.raw)&&rows[r.beforeRoot]?.sectionTheory)){
       const hit=sectionHit(site,options());
       if(hit.target||site.number.includes('.')||site.theory){
         hits.push({...hit,from:start+at,to:start+at+site.raw.length,article});
         at+=site.raw.length;strict=false;article=0;continue
       }
     }
     const val=rest.slice(prefix.length),label=val.match(numberedCitation);""")
    if 'function metadataOnly(tr){' in html:
        change("if(text.trim()&&(!isComment(text)||reserveStart.test(text)))out.push(text)",
               "if(text.trim()&&(!isComment(text)||reserveStart.test(text)||clusterMarker(text)))out.push(text)")
    # Chapter labels in the PDF/Notebook preview are generated separately
    # from the source projection. Keep old numbered chapters in mixed files.
    change("const unnumbered=label==='Theory'&&active.displays.showTheoryNumbers===false;",
           """const unnumbered=label==='Theory'&&(active.displays.showTheoryNumbers===false||
         structure(editor.state.doc).rows.some(row=>row.n===id&&row.sectionTheory));""")
    change("active.displays.showTheoryNumbers===false?'':' '+heading.stamp",
           "heading.sectionTheory||active.displays.showTheoryNumbers===false?'':' '+heading.stamp")
    if "active.displays.showTheoryNumbers===false?'Theory':'Theory '+single.stamp" in html:
        change("active.displays.showTheoryNumbers===false?'Theory':'Theory '+single.stamp",
               "single.sectionTheory||active.displays.showTheoryNumbers===false?'Theory':'Theory '+single.stamp")
    change("root?.cmd!=='argument'&&active.displays?.showTheoryNumbers===false?",
           "root?.cmd!=='argument'&&(root?.sectionTheory||active.displays?.showTheoryNumbers===false)?")
    return html
