"""Apply result names only to the presentation of a resolved manuscript."""
from pathlib import Path


def install_labels(html, once):
    """Shared display numbering for the reader, editor and print model."""
    helper = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    # Read the original complete sequence before a branch selection hides
    # sibling declarations. Keep display data out of the proof payload.
    anchor = " let rows=structure(item.python?s.doc:expandNamingProofs(s.doc,item.displays),!!item.python).rows;"
    html = once(html, anchor, anchor + """
 const ranks=!item.python&&depthLabelsFromFile(rows,item.displays?.depthClasses);""")
    anchor = " const names=Object.assign(Object.create(null),item.names||{}),labels=Object.create(null);"
    html = once(html, anchor, """ if(ranks){
   inheritedDepthLabels.set(rows,ranks);
   if(item.displays.depthClasses.classes.includes('0'))importsWithObservations.add(rows)
 }
""" + anchor)
    anchor = 'function displayNumbering(rows){'
    html = once(html, anchor, helper + '\n' + anchor)
    html = once(html, ''' if(old?.key===key)return old;
 const changed=!show||sections||subs;''', ''' const depthLabels=inheritedDepthLabels.get(rows)||
   (typeof theoryDepthLabels==='function'?theoryDepthLabels(rows):savedDepthLabels(rows));
 if(old?.key===key&&old.depthLabels===depthLabels)return old;
 const projection=projectedResultLabels(rows,depthLabels);
 const changed=!show||sections||subs;''')
    html = once(html, '''   if(!changed||!r?.stamp||!words||r.name&&(words===r.name||words===r.named))return words;
   const id=String(r.stamp),value=(foreign(r.prefix)||api).number(id);''',
                r'''   if(!r?.stamp||!words||r.name&&(words===r.name||words===r.named))return words;
   const id=String(r.stamp),target=foreign(r.prefix)||api,value=target.number(id);
   const label=target.kind(r)||(r.cmd==='definition'&&citationLabels.definition);
   if(label)words=words.replace(/^(\(?(?:[A-Za-z_]\w*\.)?)([^.\d]+?)(?=\s+\d+(?:\.\d+)+\b)/i,
     (hit,lead,word)=>target.keyword(id,word)===label?lead+label:hit);''')
    html = once(html, r'   if(!changed||!words||!/\d/.test(words))return changes;',
                r'   if(!changed&&!projection.hasLabels||!words||!/\d/.test(words))return changes;')
    html = once(html, '''     const target=foreign(prefix)||api;
     let value=target.number(id),''', '''     const target=foreign(prefix)||api;
     const label=kind&&target.keyword(id,kind);
     if(label&&label!==kind){
       const from=m.index+(prefix?.length||0);
       changes.push({from,to:from+kind.length,value:label})
     }
     let value=target.number(id),''')
    html = once(html, ' const api={key,changed,number,stamp,heading,citation,project,edits,titles,rows,',
                ' const api={key,changed,depthLabels,...projection,number,stamp,heading,citation,project,edits,titles,rows,')
    html = once(html, '   const label=citationLabels[resultKind(row)]||cmd.replace(',
                '   const label=nums.kind(row)||citationLabels[resultKind(row)]||cmd.replace(')
    # Even without renumbering, include the prefix when resolving cross-book
    # references in prose. The normal command parser already supplies it.
    html = once(html, 'text.matchAll(nums.changed?displayRefPattern:',
                'text.matchAll(nums.changed||nums.hasLabels?displayRefPattern:')
    return once(html, '     const prefix=nums.changed&&m[1];',
                '     const prefix=(nums.changed||nums.hasLabels)&&m[1];')


def install_source_labels(html, once):
    """Source decorations, collapsed previews and proof captions."""
    typed = Path(__file__).with_name('depth_references.js').read_text(encoding='utf-8')
    anchor = 'function extensions(){return ['
    html = once(html, anchor, typed + '\n' + anchor + 'EditorState.transactionFilter.of(typeRankReference),')
    html = once(html, '''class DefinitionLabel extends WidgetType{
 constructor(kind){super();this.kind=kind}
 eq(other){return other.kind===this.kind}''', '''class DefinitionLabel extends WidgetType{
 constructor(kind,label){super();this.kind=kind;this.label=label}
 eq(other){return other.kind===this.kind&&other.label===this.label}''')
    html = once(html, "'kw definitionOrigin '+this.kind,citationLabels[this.kind]",
                "'kw definitionOrigin '+this.kind,this.label")
    html = once(html, '   node.title=citationLabels[this.kind];', '   node.title=this.label;')
    html = once(html, '''function definitionDecorations(view){
 const {doc,selection}=view.state,rows=structure(doc).rows,ds=[];''',
                '''function definitionDecorations(view){
 const {doc,selection}=view.state,rows=structure(doc).rows,ds=[],nums=displayNumbering(rows);''')
    html = once(html, r'''       if(r.waiting||r.physical!=null||!['introduce','definition'].includes(r.cmd))continue;
       const head=/^(\s*)(Definition|Introduce)\b/i.exec(r.line.text);
       if(!head)continue;
       const from=r.line.from+head[1].length,to=r.line.from+(definitionPrefix(r.line.text)?.end||head[0].length);
       if(from>=visible.from&&to<=visible.to)ds.push(Decoration.replace({widget:new DefinitionLabel(r.cmd)}).range(from,to))''',
                '''       const edit=nums.headingEdit(r);
       if(!edit)continue;
       const from=r.line.from+edit.from,to=r.line.from+edit.to;
       if(from>=visible.from&&to<=visible.to)ds.push(Decoration.replace({widget:new DefinitionLabel(r.cmd,edit.value)}).range(from,to))''')
    html = once(html, r'     if(!nums.changed&&!/[#\[]/.test(line.text)',
                r'     if(!nums.changed&&!nums.hasLabels&&!/[#\[]/.test(line.text)')
    html = once(html, '''     if(!nums.changed)continue;
     for(const r of row.steps||[row])''', '''     if(!nums.changed&&!nums.hasLabels)continue;
     for(const r of row.steps||[row])''')
    # Folded previews can include unnumbered headings or a name before its
    # stamp. Their source positions, including all emphasis, remain editable.
    html = once(html, ''' function project(words,marks=[],extra=[]){
   const changes=edits(words);''', ''' function project(words,marks=[],extra=[],row){
   const changes=edits(words);
   if(row&&words===row.line.text){
     const head=projection.headingEdit(row);
     if(head&&!changes.some(c=>c.from<head.to&&head.from<c.to))changes.unshift(head)
   }''')
    html = once(html, 'heading?source:nums.project(source.text,source.marks,parts);',
                'heading?source:nums.project(source.text,source.marks,parts,nums.rows[i]);')
    html = once(html, 'new FitchPanel(g,pos,nums.changed?nums:null)',
                'new FitchPanel(g,pos,nums.changed||nums.hasLabels?nums:null,nums.hasObservations?observationOmissions(rows):null)')
    html = once(html, '      displayStamp:nums.stamp(r),displayTheory};',
                '      displayStamp:nums.stamp(r),displayKind:nums.kind(r),displayTheory};')
    html = once(html, 'return n.members?n.name:(citationLabels[n.kind]||',
                'return n.members?n.name:(n.displayKind||citationLabels[n.kind]||')
    return once(html, 'location:(citationLabels[r.cmd]||r.cmd[0].toUpperCase()',
                'location:(nums.kind(r)||citationLabels[r.cmd]||r.cmd[0].toUpperCase()')
