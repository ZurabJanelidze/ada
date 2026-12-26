"""Strip the optional Boolean package's UI from the hosted v133 editor."""

from build_reader import once


def _omit(text, start, end, replacement=''):
    """Replace a uniquely anchored block, keeping the end marker."""
    if text.count(start) != 1:
        raise ValueError(f"Check editor integration point {start!r}")
    a = text.index(start)
    return text[:a] + replacement + text[text.index(end, a + len(start)):]


def _drop_line(text, start):
    return _omit(text, start, '\n')


def _completion(js):
    # The built-in package supplied a list of rules and mathematical tokens.
    # Keep the ordinary logical shortcuts and all real imported rules.
    js = _omit(js, 'const guideRules={', 'function guideTokenDetail(')
    js = _drop_line(js, " if(role==='Boolean'&&guideBoolean[raw])")
    js = _drop_line(js, ' booleanStart:stepPattern(')
    js = js.replace(r'(?:Boolean\s+)?', '')
    js = once(js, '|contradiction|boolean|if|for any', '|contradiction|if|for any')
    js = once(js, '|from|as|with|boolean)', '|from|as|with)')
    js = once(js, 'canClose,boolean,atEnd=true', 'canClose,atEnd=true')
    js = once(js, "const extension='ADA_Boolean', cite=", 'const cite=')
    js = once(js, 'const rules=boolean||!!(context.imports', 'const rules=!!(context.imports')
    js = once(js, '||(named&&boolean&&!alias?extension:null)', '')
    js = once(js, '||origin&&origin!==extension', '||origin')
    js = once(js, 'shortcuts&&!boolean&&!context.infixEquality', 'shortcuts&&!context.infixEquality')
    js = _omit(js, '   if(!decl&&!raw&&boolean){', "   if(!decl&&!raw)add('P(a)'")
    js = _omit(js, '     if(boolean&&!decl&&', '\n   }')
    js = _omit(js, ' const premise=cases&&top&&', ' // Each implication or equivalence')
    for start in (
            ' const byCases=', "     if(boolean)add('Prove Boolean'", ' const cases=proving&&',
            ' if(cases){space=', ' if(!pair&&proving&&!cases&&top&&boolean&&',
            ' if(cases&&top&&!premise&&', '   if(active.boolean)for(const item of catalogue)',
            'function ruleText(item){'):
        js = _drop_line(js, start)
    js = once(js, 'if(!raw&&(!cases||!top||premise))', 'if(!raw)')
    js = once(js, 'proving&&!premise&&!english', 'proving&&!english')
    js = js.replace('&&!cases', '')
    js = once(js, "libraryOrigins[key]==='ADA_Boolean'?'Boolean':'Imported'", "'Imported'")
    js = once(js, "['Boolean','Imported'].includes(kind)", "kind==='Imported'")
    js = _omit(js, " const owner=entry?.title||(active.boolean&&", '\n', " const owner=entry?.title||'';")
    js = once(js, 'active.boolean||context.imports.length', 'context.imports.length')
    js = once(js, 'boolean:active.boolean,atEnd:ctx.pos', 'atEnd:ctx.pos')
    js = once(js, 'atEnd:false,boolean:active.boolean,', 'atEnd:false,')
    return once(js, 'boolean:active.boolean,infixOr:here.ops', 'infixOr:here.ops')


def _imports(js):
    # Refresh imports on open and on rollback, independently of any switch.
    js = once(js, 'setBoolean(active.boolean,false);', 'refreshImports();')
    js = once(js, 'setBoolean(prior.boolean,false);', 'refreshImports();')
    js = once(js, ' if(enable)setBoolean(true,false);\n', '')
    js = once(js, '   const builtin=index<0;\n', '')
    js = once(js, "builtin?'ADA_Boolean':item.alias", 'item.alias')
    js = once(js, '   if(!builtin){\n     for(const [dir,ico,what]', '   for(const [dir,ico,what]')
    js = once(js, "   }\n   const remove=button(null,'x',()=>builtin?setBoolean(false):changeImports(",
              "   const remove=button(null,'x',()=>changeImports(")
    js = _omit(js, '     if(builtin){', '     const data=importData(item);')
    js = _drop_line(js, " if(active.boolean)show({title:'Classical logic with equality'")
    # User-selected .py files must always go through the normal consent flow.
    js = once(js, "while(id==='ADA_Boolean'||list.some(", 'while(list.some(')
    js = once(js, "let source='',title='',pack,builtin=false;", "let source='',title='',pack;")
    js = _omit(js, "       builtin=filename==='ADA_Boolean.py'", "       title=builtin?")
    js = once(js, "title=builtin?'Classical logic with equality':filename.slice", 'title=filename.slice')
    js = once(js, 'cb.checked=!py||builtin;', 'cb.checked=!py;')
    js = once(js, "builtin?'Built in':py?'Python'", "py?'Python'")
    js = once(js, 'source,builtin,py:py&&!builtin,pack', 'source,py,pack')
    return once(js, '       if(f.builtin){enable=true;continue}\n', '')


def _help(js):
    js = _omit(js, " {title:'Classical logic',boolean:true,", " {title:'Fresh outputs',")
    js = once(js, "e.boolean?'ADA_Boolean':'Core ADA'", "'Core ADA'")
    js = _omit(js, ' <h3>Classical logic and equality</h3>', ' <h3>Symbols and shortcuts</h3>')
    js = _omit(js, ',\n      {\n        "title": "Assert a Boolean formula"', '\n    ]\n  },')
    for old, new in (
            ('formulator catalogue, imported theory snapshots and Boolean setting',
             'formulator catalogue and imported theory snapshots'),
            (' With ADA_Boolean you can also use its rules, such as <code>$truth</code>.', ''),
            ('computed proofs, recorded Python and Boolean rules', 'computed proofs and recorded Python'),
            (' The built-in ADA_Boolean switch loads the bundled theory.', ''),
            ('With <b>ADA_Boolean</b> off, write', 'Write'),
            (' With <b>ADA_Boolean</b> on, use <code>⊢((x) = (y))</code> to assert Boolean equality.', ''),
            (' The Boolean connective <code>∧</code> still combines formulas inside a single expression.', ''),
            (' They work with ADA_Boolean off.', ''),
            (' The symbol <code>↔</code> keeps its meaning inside Boolean formulas.', ''),
            (' With ADA_Boolean enabled, <code>Conclude $</code> and <code>Theorem $</code> also offer named rules.', ''),
            ('ordinary ADA with the optional Boolean extension off unless specified', 'ordinary ADA'),
            ('The Python checker and the optional ADA_Boolean theory run locally.', 'The Python checker runs locally.'),
            ('Download the package with its user guide, proofs and tests, or open the source used by this editor.',
             'Open or download the source files used by this editor.')):
        js = once(js, old, new)
    return _drop_line(js, " body.append(button('ADA_Boolean.zip'")


def without_boolean(html):
    """Remove the package, examples, menus and suggestions from the online UI."""
    header, marker, body = html.partition('<script id="editor-source">')
    js, end, tail = body.partition('</script>')
    if not marker or not end:
        raise ValueError('Missing editor source')
    header = once(header, 'h1,.tab{', 'h1{')
    header = _omit(header, '.tab{height:100%;', '#editor{flex:1;')
    header = header.replace(' #output .tab', ' #output h1').replace(' .tab{margin-right:', ' #output h1{margin-right:')
    header = _omit(header, '#rules{display:flex;', '.search{display:flex;')
    header = _omit(header, '#ruleinfo{font-size:', '.exampletop{display:flex;')
    header = _omit(header, '.rulename svg{color:', '#pop{position:')
    header = header.replace('#category,#boolean{', '#category{').replace(',#boolean svg,', ',')
    for prefix in ('#boolean{padding:', '#boolean[aria-checked=true]', ' #boolean .switch{',
                   '  <button id="boolean"', '      <button class="tab" id="showRules"'):
        header = _drop_line(header, prefix)
    header = _omit(header, '    <section id="rules" hidden>', '</dialog>')
    header = once(header, '<button class="tab active" id="showProof" data-icon="list-checks">Proof output</button>',
                  '<h1 id="showProof" data-icon="list-checks">Proof output</h1>')
    header = header.replace('Proof output and Boolean rules', 'Proof output')
    header = _omit(header, '<script id="catalogue" type="application/json">', '<script id="licenses"')
    tail = _drop_line(tail, '<script id="boolean-package"')
    js = _omit(js, 'function packageDownload(){', '// Prefer a background checker.')
    js = once(js, 'Proof output and Boolean rules · ', 'Proof output · ')
    js = once(js, "(active.boolean?'Checking with ADA_Boolean…':'Checking proof…')", "'Checking proof…'")
    js = once(js, 'commandMode=theory;updateRuleInfo();', 'commandMode=theory;')
    js = _omit(js, 'function updateRuleInfo(){', "const output=$('#output');")
    js = _omit(js, 'function togglePanel(mode){', 'function chooseView(mode){')
    js = js.replace("togglePanel('proof');", '')
    js = _omit(js, " togglePanel(mode==='output'?", ' if(!output.open)output.showModal();')
    js = _drop_line(js, " if(mode==='rules')$('#rulequery').focus()")
    js = _omit(js, "$('#showProof').onclick=", "$('#closeOutput').onclick=")
    js = _drop_line(js, "$('#rulequery').oninput=")
    return header + marker + _help(_imports(_completion(js))) + end + tail
