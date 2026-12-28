"""Install manuscript display choices without changing the verification reader."""
from pathlib import Path


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # Older files, and unknown future choices, retain their authored spelling.
    change(' if(data.renderAll)result.renderAll=true;',
           ' if(data.renderAll)result.renderAll=true;\n if([1,2].includes(data.logicConvention))result.logicConvention=data.logicConvention;')
    change('data.definitionParagraphs||!!data.localGraphs', '[1,2].includes(data.logicConvention)||data.definitionParagraphs||!!data.localGraphs')
    change('return active.displays?.implicitPremises?.length||active.displays?.renderAll',
           'return [1,2].includes(active.displays?.logicConvention)||active.displays?.implicitPremises?.length||active.displays?.renderAll')
    change(' const all=!!active.displays.renderAll;\n if(!g)return all?{tokens:[],',
           ''' const all=!!active.displays.renderAll,convention=active.displays.logicConvention;
 if(!g)return all||convention?{convention,tokens:[],''')
    change('if((active.displays.enabled||all)&&hasFirstOrderNotation(doc))',
           'if((active.displays.enabled||all||convention)&&hasFirstOrderNotation(doc))')
    change('g.env.set(key,all||chosen.size||g.implicit?{tokens,',
           'g.env.set(key,all||chosen.size||g.implicit||convention?{convention,tokens,')
    anchor = ' function content(m,depth,runs,binding){'
    change(anchor, anchor + '\n   if(m.logicTex)return m.logicTex;')
    anchor = 'function readerSpans(text,marks,env,declaration=false){'
    change(anchor, Path(__file__).with_suffix('.js').read_text(encoding='utf-8') + '\n' + anchor)
    change(' const edits=declaration?[]:premiseEdits(text,marks,env).filter',
           ' let edits=declaration?[]:premiseEdits(text,marks,env).filter')
    change(' let masked=expressionMask(text,marks);\n if(edits.length){', ''' let masked=expressionMask(text,marks);
 if(!declaration&&[1,2].includes(env.convention)){
   const logic=logicalNotation(text,masked,marks,env);
   if(logic.length){
     // In a symbolic subformula retain its binders. Elsewhere the existing
     // proof abbreviations and their source positions still take priority.
     edits=edits.filter(e=>!logic.some(p=>p.tex&&p.from<=e.from&&e.to<=p.to||
       p.logicProseEnd&&p.from<=e.from&&e.to<=p.logicProseEnd));
     edits=edits.concat(logic.filter(p=>!edits.some(e=>e.from<p.to&&p.from<e.to)))
   }
 }
 if(edits.length){''')
    change("if(e.words)chars[e.from]=','", "if(e.words&&e.from<e.to)chars[e.from]=','")
    # Sort prefix insertions before the operand that starts at the same offset.
    change(')).concat(edits).sort((a,b)=>a.from-b.from)\n}',
           ')).concat(edits).sort((a,b)=>a.from-b.from||a.to-b.to)\n}')
    change('if(p.ref||p.from<at||p.stop||p.tex&&hasLayout(p.tex))break;',
           'if(p.logicProseEnd||p.ref||p.from<at||p.stop||p.tex&&hasLayout(p.tex))break;')
    if not editor:
        return html

    # A conditional written with an infix arrow needs an extra leading "If".
    change('ranges.push(Decoration.replace({widget:new FormulatorDisplay(m.raw,m.tex,m.stop,m.words)}).range(m.from,m.to))',
           '''{
           const widget=new FormulatorDisplay(m.raw,m.tex,m.stop,m.words);
           ranges.push(m.from===m.to?Decoration.widget({widget,side:-1}).range(m.from):
             Decoration.replace({widget}).range(m.from,m.to))
         }''')
    change(" if(words==='. '){", """ if(/^(?:for any|for all|for some|there is some|there exists|there does not exist|such that|if|then|and|or|iff|is false|it is false that|true|false)$/i.test(words.trim())){
   node.append(el('span',proseClass('inferenceWord',words.trim()),words));
   return node
 }
 if(words==='. '){""")
    # Keep a working copy in the dialog until Apply. Only the two
    # interactive editor builds need the control and its live example.
    anchor = " const switches=el('div','dsSwitches');"
    change(anchor, anchor + """
 const logic=el('div','dsLogic'),convention=el('select'),logicLabel=el('label','','Logical notation');
 const logicHelp=el('span');
 logicLabel.htmlFor=convention.id='dsLogicConvention';
 logicHelp.id='dsLogicHelp';convention.setAttribute('aria-describedby',logicHelp.id);
 convention.append(new Option('As written',''),new Option('Convention 1','1'),new Option('Convention 2','2'));
 convention.value=String(active.displays.logicConvention||'');
 convention.onchange=()=>{
   drawPreview();notice('The wiki and PDF use the setting saved at publication.')
 };
 logic.append(logicLabel,convention,logicHelp);
 switches.append(logic);""")
    anchor = "   styles={};formulas=false;showSpecialisations="
    change(anchor, "   convention.value='';\n" + anchor)
    change('Reset text styles, expression colour', 'Reset logical notation, text styles, expression colour')
    anchor = "   const premise=()=>['(',styledWord('forAny','for any')"
    change(anchor, """   logicHelp.textContent=convention.value==='2'?
     'Nested inferences use symbols unless they bind a formulator with argument slots, such as P().':
     convention.value==='1'?'Use words at the outer level and symbols in nested inferences.':
     'Keep the notation in the manuscript.';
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
   example.replaceChildren(heading,proof,equality)""")
    anchor = "     showTheoryNumbers,numberSections,numberSubsections,nestItemNumbers:!nest.disabled"
    change(anchor,"     logicConvention:Number(convention.value)||undefined,\n" + anchor)
    css = Path(__file__).with_suffix('.css').read_text(encoding='utf-8')
    change('</head>', '<style data-editor-only>\n' + css + '</style>\n</head>')
    return html
