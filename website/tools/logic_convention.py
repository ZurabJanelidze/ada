"""Install manuscript display choices without changing the verification reader."""
from pathlib import Path


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # A forced literal inside {{…}} must bypass display templates even when
    # its contents are a single letter. Preserve ordinary ADA spans as-is.
    change('   let end=scan.lastIndex,depth=0;\n   for(;end<text.length;end++){',
           '''   if(text[scan.lastIndex]==='`'){
     const stop=text.indexOf('`}}',scan.lastIndex+1);
     if(stop>=0){
       const ada=text.slice(scan.lastIndex+1,stop);
       at=scan.lastIndex=stop+3;
       yield {from,to:at,ada,rawAda:true};
       continue
     }
   }
   let end=scan.lastIndex,depth=0;
   for(;end<text.length;end++){''')
    change('   if(piece.literal)continue;\n   if(ada!==undefined){',
           '''   if(piece.literal)continue;
   if(piece.rawAda){parts.push({from,to,words:ada,tex:''});continue}
   if(ada!==undefined){''')
    change('label+=p.ada?math.expand(p.ada):p.latex||text.slice(p.from,p.to);',
           'label+=p.rawAda?p.ada:p.ada?math.expand(p.ada):p.latex||text.slice(p.from,p.to);')

    change('for(const {from,to,tex:source,ada=text.slice(from,to)} of commentSpans(text,env,true)){',
           '''for(const {from,to,tex:source,words,ada=text.slice(from,to)} of commentSpans(text,env,true)){
   if(words!==undefined){spans.push({from,to,words,tex:''});continue}''')

    # Older files, and unknown future choices, retain their authored spelling.
    change(' if(data.renderAll)result.renderAll=true;',
           ''' if(data.renderAll)result.renderAll=true;
 if(data.indentSubarguments===false)result.indentSubarguments=false;
 if([1,2,3].includes(data.logicConvention))result.logicConvention=data.logicConvention;''')
    change('data.definitionParagraphs||!!data.localGraphs',
           'data.indentSubarguments===false||[1,2,3].includes(data.logicConvention)||!!data.leoAuthored||data.definitionParagraphs||!!data.localGraphs')
    change('return active.displays?.implicitPremises?.length||active.displays?.renderAll',
           'return [1,2,3].includes(active.displays?.logicConvention)||active.displays?.implicitPremises?.length||active.displays?.renderAll')
    change(' const all=!!active.displays.renderAll;\n if(!g)return all?{tokens:[],',
           ''' const all=!!active.displays.renderAll,convention=active.displays.logicConvention;
 if(!g)return all||convention?{convention,tokens:[],''')
    change('if((active.displays.enabled||all)&&hasFirstOrderNotation(doc))',
           'if((active.displays.enabled||all||convention)&&hasFirstOrderNotation(doc))')
    change('g.env.set(key,all||chosen.size||g.implicit?{tokens,',
           'g.env.set(key,all||chosen.size||g.implicit||convention?{convention,tokens,')
    anchor = ' function content(m,depth,runs,binding){'
    change(anchor, anchor + '\n   if(m.logicTex)return m.logicTex;')
    # Explicit proof steps use the native templates. Match formula()'s
    # grouping of a conjunction on either side of an equivalence.
    change('rank(m)?rank(child)<=rank(m):',
           """rank(m)?rank(child)<=rank(m)||
            (env.groupedConjunction&&m.token==='[] ⇔ []'&&child.token==='[] ∧ []'):""")
    # Proof steps and the "As written" setting use the native templates.
    # Handwritten binary grouping is kept by literalNotation.
    start = html.index('   // In an atomic negation')
    end = html.index('   return displayTex(builder?.template||template,args,runs)', start)
    change(html[start:end], """   if(builtIn(m))
     return displayTex(manuscriptLogicTemplate(m,text,builtIn,template),args,runs)
""")
    anchor = 'function readerSpans(text,marks,env,declaration=false){'
    change(anchor, Path(__file__).with_suffix('.js').read_text(encoding='utf-8') + '\n' + anchor)
    change('if(p.ref||p.from<at||p.stop||p.tex&&hasLayout(p.tex))break;',
           'if(p.logicProseEnd||p.ref||p.from<at||p.stop||p.tex&&hasLayout(p.tex))break;')
    from colon_layout import install as colon_layout
    html = colon_layout(html, once)
    from paragraph_indent import install as paragraph_indent
    html = paragraph_indent(html, once, editor=editor)
    from manuscript_writer import install as writers
    if not editor:
        return writers(html, once)

    # Mark the outside of the existing spans, so the source can keep its
    # normal widgets, reference targets, and verbatim line while editing.
    assets = Path(__file__).resolve().parents[1] / 'public' / 'assets'
    anchor = 'function visualDecorations(view){'
    change(anchor, (assets / 'colon-fit.js').read_text(encoding='utf-8') + """
// Include replacement widgets touching either end of a math-only range.
const sourceTail=Decoration.mark({tagName:'ada-colon',inclusive:true});
function sourceColonDecorations(view){
 if($('#source').dataset.language==='notebook'||!active.displays.logicConvention)return Decoration.none;
 const {doc,selection}=view.state,index=visualCatalogue(doc),ranges=[];
 const busy=new Set(view.hasFocus?selection.ranges.map(s=>doc.lineAt(s.head).number):[]);
 for(const visible of view.visibleRanges){
   const end=doc.lineAt(visible.to).number;
   for(let n=doc.lineAt(visible.from).number;n<=end;n++){
     if(busy.has(n))continue;
     for(const tail of index.spans?.get(n-1)?.tails||[]){
       if(tail.from>=visible.from&&tail.to<=visible.to)ranges.push(tail)
     }
   }
 }
 return Decoration.set(ranges,true)
}
""" + anchor + """
 // Hidden Source widgets must never format a Notebook edit.
 if($('#source').dataset.language==='notebook')return Decoration.none;""")
    change('EditorView.decorations.of(visualDecorations),',
           'EditorView.decorations.of(visualDecorations),EditorView.outerDecorations.of(sourceColonDecorations),')
    anchor = '         for(const {from,to,tex,stop,words} of parts){'
    change(anchor, r"""         if((env?.convention===3||u.equivalences?.length)&&!row.cluster&&row.cmd!=='notation'){
           const start=!note&&row.heading&&!step?row.heading.end:0;
           for(const [mark,end] of outerColonTails(u.raw,start,parts,u.marks,env,u.equivalences)){
             const begin=mark+1+u.raw.slice(mark+1,end).match(/^\s*/)[0].length;
             if(begin<end)(items.tails??=[]).push(sourceTail.range(u.base+begin,u.base+end))
           }
         }
""" + anchor)

    # A conditional written with an infix arrow needs an extra leading "If".
    change('ranges.push(Decoration.replace({widget:new FormulatorDisplay(m.raw,m.tex,m.stop,m.words)}).range(m.from,m.to))',
           '''{
           const widget=new FormulatorDisplay(m.raw,m.tex,m.stop,m.words);
           ranges.push(m.from===m.to?Decoration.widget({widget,side:-1}).range(m.from):
             Decoration.replace({widget}).range(m.from,m.to))
         }''')
    change(" if(words==='. '){", """ if(/^(?:for any|for all|for every|for some|there is some|there exists?|there does not exist|there do not exist|such that|if|then|and|or|iff|is false|it is false that|true|false)$/i.test(words.trim())){
   node.append(el('span',proseClass('inferenceWord',words.trim()),words));
   return node
 }
 if(words==='. '){""")
    # Keep a working copy in the dialog until Apply. Only the two
    # interactive editor builds need the control and its live example.
    anchor = " const switches=el('div','dsSwitches');"
    change(anchor, anchor + """
 const logic=el('div','dsLogic'),convention=el('select'),logicLabel=el('label','','Writer');
 const logicHelp=el('span'),uniqueLabel=el('label','dsUnique'),unique=el('input');
 logicLabel.htmlFor=convention.id='dsLogicConvention';
 logicHelp.id='dsLogicHelp';logicHelp.setAttribute('aria-live','polite');
 convention.setAttribute('aria-describedby',logicHelp.id);
 unique.id='dsUniqueExistence';unique.type='checkbox';unique.checked=!!active.displays.uniqueExistence;
 uniqueLabel.append(unique,'Use ∃! for unique existence');
 convention.append(new Option('As written',''));
 const currentWriter=manuscriptWriter(active.displays);
 for(const [id,{name}] of Object.entries(manuscriptWriters)){
   const value=({anna:'1',cole:'2',lisa:'3'})[id]||id;
   const option=new Option(name,value);
   option.dataset.writer=id;
   convention.append(option);
   if(id===currentWriter)option.selected=true
 }
 const selectedWriter=()=>convention.selectedOptions[0]?.dataset.writer||'';
 const leoCitations=currentWriter==='leo'?active.displays:manuscriptWriters.leo.reading;
 const leoDetails={showSpecialisations:leoCitations.showSpecialisations===true,
                   showPartNumbers:leoCitations.showPartNumbers===true};
 const details=()=>selectedWriter()==='leo'?leoDetails:{showSpecialisations,showPartNumbers};
 unique.onchange=convention.onchange=()=>{
   refresh();notice('Apply to this manuscript. Save the .ada file to keep the writer.')
 };
 logic.append(logicLabel,convention,logicHelp,uniqueLabel);
 switches.append(logic);""")
    change(' switches.append(allText,allMath,specialisations,partNumbers);',
           """ let indentSubarguments=active.displays.indentSubarguments!==false;
 const indent=switcher('dsIndentSubarguments','Indent subarguments',()=>{
   indentSubarguments=!indentSubarguments;refresh()
 });
 indent.title='Start a new line when entering or leaving a subargument. Each level adds the width of one solid square.';
 switches.append(allText,allMath,specialisations,partNumbers,indent);""")
    # Preview presets without overwriting edits to the manual choices.
    change(' let showSpecialisations=active.displays.showSpecialisations!==false;',
           """ const personal=active.displays.manualReading||active.displays;
 let showSpecialisations=personal.showSpecialisations!==false;""")
    for name in ('showPartNumbers','showTheoryNumbers','numberSections','numberSubsections','nestItemNumbers'):
        prefix = ' let '+name+'='+('' if name.startswith('show') else '!!')
        change(prefix+'active.displays.'+name, prefix+'personal.'+name)
    fields = 'showTheoryNumbers,numberSections,numberSubsections,nestItemNumbers'
    change(' function previewItemNumber(){', """ const preset=()=>manuscriptWriters[selectedWriter()]?.reading;
 const numbering=()=>preset()||{"""+fields+"""};
 function previewItemNumber(){
   const {"""+fields+"""}=numbering();""")
    change(' function refreshNumbers(){', """ function refreshNumbers(){
   const {"""+fields+"""}=numbering();
   theories.disabled=sections.disabled=subsections.disabled=!!preset();""")
    change('   nest.disabled=!numberSections&&!numberSubsections;', '   nest.disabled=!!preset()||!numberSections&&!numberSubsections;')
    change('String(!nest.disabled&&nestItemNumbers)', 'String((numberSections||numberSubsections)&&nestItemNumbers)')
    change("nest.title=nest.disabled?", "nest.title=!(numberSections||numberSubsections)?")
    for key in ('showSpecialisations','showPartNumbers'):
        toggle = key+'=!'+key+';'
        change('   '+toggle+'refresh()', f"""   if(selectedWriter()==='leo')leoDetails.{key}=!leoDetails.{key};
   else {toggle}
   refresh()""")
    change("   specialisations.setAttribute('aria-checked',String(showSpecialisations));",
           """   specialisations.setAttribute('aria-checked',String(details().showSpecialisations));""")
    change("   partNumbers.setAttribute('aria-checked',String(showPartNumbers));",
           """   partNumbers.setAttribute('aria-checked',String(details().showPartNumbers));
   indent.setAttribute('aria-checked',String(indentSubarguments));""")
    anchor = "   styles={};formulas=false;showSpecialisations="
    change(anchor, "   convention.value='';unique.checked=false;indentSubarguments=true;\n   leoDetails.showSpecialisations=leoDetails.showPartNumbers=false;\n" + anchor)
    change('Reset text styles, expression colour', 'Reset the writer, text styles, expression colour')
    anchor = "   const premise=()=>['(',styledWord('forAny','for any')"
    change(anchor, """   const id=selectedWriter(),writer=manuscriptWriters[id];
   logicHelp.textContent=writer?.help||'Keep the wording and notation in the manuscript.';
   uniqueLabel.hidden=id!=='leo';
   const reading=writer?.sample&&el('div','dsWriterSample',writer.sample);
   if(reading){
     if(id==='leo'){
       const {showSpecialisations,showPartNumbers}=leoDetails;
       reading.textContent='Suppose that P. By Lemma 2'+(showPartNumbers?'#1':'')+
         (showSpecialisations?' with x':'')+', we obtain Q.';
       if(unique.checked)reading.append('  ∃! x R(x).')
     }
     if(writer.lang)reading.lang=writer.lang;
     if(!['anna','cole','lisa'].includes(id)){
       example.replaceChildren(reading);
       return
     }
   }
   const premise=()=>convention.value?[mathSample('∀y X(y)',true)]:
     ['(',styledWord('forAny','for any')""")
    change(" function mathSample(value){\n   const n=formulas?",
           " function mathSample(value,logical=false){\n   const n=formulas||logical?")
    change('   example.replaceChildren(heading,proof)', """   const equality=el('div');
   equality.append(mathSample('a = b'),' ',styledWord('iff','iff'),' ');
   if(convention.value==='1')equality.append(mathSample('∀P() (P(a) ⇒ P(b))',true));
   else equality.append('(',styledWord('forAny','for any'),' ',mathSample('P()'),', ',
     styledWord('if','if'),' ',mathSample('P(a)'),' ',styledWord('then','then'),' ',mathSample('P(b)'),')');
   equality.append(styledWord('stop'));
   example.replaceChildren(heading,proof,equality);\n   if(reading)example.append(reading)""")
    anchor = "     showTheoryNumbers,numberSections,numberSubsections,nestItemNumbers:!nest.disabled"
    change(anchor,"""     manualReading:selectedWriter()==='leo'?{showSpecialisations,showPartNumbers,showTheoryNumbers,
       numberSections,numberSubsections,nestItemNumbers}:undefined,
     ...details(),writer:selectedWriter()||undefined,logicConvention:manuscriptWriters[selectedWriter()]?.notation,
     applyCitationSettings:selectedWriter()==='leo'||undefined,
     uniqueExistence:selectedWriter()==='leo'&&unique.checked||undefined,indentSubarguments,
""" + anchor)
    change('nestItemNumbers:!nest.disabled&&nestItemNumbers', 'nestItemNumbers:(numberSections||numberSubsections)&&nestItemNumbers')
    css = Path(__file__).with_suffix('.css').read_text(encoding='utf-8')
    css += '\n' + (assets / 'colon-fit.css').read_text(encoding='utf-8')
    change('</head>', '<style data-editor-only>\n' + css + '</style>\n</head>')
    from leo_spacing import install as leo_spacing
    from leo_labels_tex import install as leo_labels_tex
    html = leo_spacing(writers(html, once, editor=True), once)
    return leo_labels_tex(html, once)
