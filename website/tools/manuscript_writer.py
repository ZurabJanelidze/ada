"""Bind character profiles to the display reader after layout installation."""
from pathlib import Path


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    def source(name):
        return Path(__file__).with_name(name + '.js').read_text(encoding='utf-8') + '\n'

    anchor = 'function displayData(data){'
    depth = source('depth_display')
    fingerprint = '' if editor or 'function depthDisplaySource(' in html else depth[depth.index('function depthDisplaySource('):depth.index('const depthDisplayCache')]
    change(anchor, fingerprint + source('writer_profiles') + anchor)
    change(' if([1,2,3].includes(data.logicConvention))result.logicConvention=data.logicConvention;',
           ' readWriterSettings(result,data);')
    change('const all=!!active.displays.renderAll,convention=active.displays.logicConvention;',
           'const all=!!active.displays.renderAll,{logicConvention:convention,writer,uniqueExistence}=active.displays;')
    for start in ['if(!g)return all||convention?{convention,tokens:',
                  'g.env.set(key,all||chosen.size||g.implicit||convention?{convention,tokens,']:
        change(start, start.replace('{convention,', '{convention,writer,uniqueExistence,'))
    change('return {raw,marks,base:step?.from??row.line.from}',
           'return {raw,marks,base:step?.from??row.line.from,rows,i,step,ctx}')
    change('const defining=/^(?:definition|axiom|assume|assumption|suppose)$/.test(role);',
           """if(/^(?:assume|assumption|suppose)$/.test(role))return;
       const defining=/^(?:definition|introduce)$/.test(role);""")
    change("if(bare){\n         if(bare[3])", """if(bare){
         if(/^(?:Assume|Suppose)/i.test(bare[2]))return;
         if(bare[3])""")
    change("/^(?:Assume|Suppose)/i.test(bare[2])?'We define: ':'We always have: '", "'We always have: '")
    change('   for(const [at,to] of separators){', "   if(env.writer!=='leo')for(const [at,to] of separators){")
    anchor = 'function readerSpans(text,marks,env,declaration=false){'
    change(anchor, source('writer_implications') + source('writer_sentences') +
           """function readerSpans(text,marks,env,declaration=false,unit){
 const situation=unit&&env?.writer?writerSituation(unit,marks,env):null;
 if(env?.writer==='ada'&&unit)return situation?.native?[situation.native]:[];
 text=writerClosing(situation,env)||text;""")
    anchor = ' if(edits.length){\n   // Keep an operand boundary'
    change(anchor, ' if(situation&&!declaration)writeSituation(situation,env,edits);\n'+anchor)
    change('if(declaration&&env?.templates?.size){',"if(declaration&&env?.templates?.size&&env.writer!=='ada'){")
    change('spans=readerSpans(raw,marks,env,!!declaration);',
           '''spans=readerSpans(raw,marks,env,!!declaration,unit);
     if(parts.length)parts=parts.filter(p=>!spans.some(s=>s.writer&&s.from<=p.from&&s.to>=p.to));''')
    anchor = '     const unit=readerUnit(rows,i,step,ctx,text);'
    change(anchor, anchor + r"""
     if(env?.writer==='leo'&&unit&&writerParagraphBreak(rows,i,step))value+='\\par ';""")
    if editor:
        change("readerSpans(u.raw,u.marks,env,row.cmd==='notation')",
               "readerSpans(u.raw,u.marks,env,row.cmd==='notation',u)")
        change("(!active.displays.renderAll&&row.cmd==='notation')","(!active.displays.renderAll&&active.displays.writer!=='ada'&&row.cmd==='notation')")
        anchor = 'function languageControls(toolbar){'
        change(anchor, """function writerLiveVerdicts(rows){
 if(!editor?.state||structure(editor.state.doc).rows!==rows)return null;
 return editor.state.field(theoremBadges,false)?.verdicts||null
}
""" + anchor)
        anchor = ' const displays=copyDisplays(d.displays),cover=copyCover(d.cover);'
        change(anchor, anchor + """
 if(displays.writer==='leo'&&editor?.state&&editor.state.doc.toString()===d.source&&d.id===active.id&&active.displays.writer==='leo'){
   const rows=structure(editor.state.doc).rows;
   displays.writerProofs={source:depthDisplaySource(rows),confirmed:[...writerConfirmations(rows)]}
 }""")
    from native_writer import install as native_writer
    return native_writer(html, once, editor=editor)
