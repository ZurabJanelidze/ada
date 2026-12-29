"""Keep the language choice with each manuscript, including embedded imports."""
from build_reader import once


def commands(code, *, editor=False):
    # A single invisible variation selector is private to the wire format.
    # Include it in the actual checking lines, so a changed reading cannot
    # reuse a previous proof command or stale imported verification context.
    # Translation removes it before reading tokens, including a declared meet.
    signature = 'function proofPlan(meta' + (',editing=false' if editor else '') + '){'
    code = once(code, signature,
                signature[:-2]+',grouped=active.displays?.groupedConjunction===true){')
    anchor = ' return {lines,numbers,map,blocks}'
    code = once(code, anchor, r""" if(grouped)for(const [i,line] of lines.entries()){
   if(line.includes('∧')&&!isComment(line))lines[i]=line.replaceAll('∧','∧\uFE00')
 }
""" + anchor)
    code = once(code, 'proofImport(rows,!!item.replayLines||item.keepProofOrder)',
                'proofImport(rows,!!item.replayLines||item.keepProofOrder,item.displays?.groupedConjunction===true)')
    return once(code, 'function proofImport(rows,keepOrder=false){\n const plan=proofPlan(rows),',
                'function proofImport(rows,keepOrder=false,grouped=false){\n const plan=proofPlan(rows,' +
                ('false,' if editor else '') + 'grouped),')


def manuscript(code, *, editor=False):
    code = commands(code, editor=editor)
    # @displays is the versioned .ada settings header. This flag is a
    # language choice: it survives changing the writer, disabling displays,
    # exporting, or reading an old edition under a new parent.
    anchor = " const result={enabled:data.enabled,templateSyntax:'latex',entries};"
    code = once(code, anchor, anchor + '\n if(data.groupedConjunction===true)result.groupedConjunction=true;')
    anchor = 'function hasDisplays(data){return data&&('
    code = once(code, anchor, anchor + 'data.groupedConjunction===true||')
    if editor:
        # New is the only operation that lacks a source property. In
        # particular an unmarked .ada with empty source is still legacy.
        anchor = 'function makeDoc(data){return {'
        code = once(code, anchor, """function makeDoc(data){
 if(!Object.hasOwn(data,'source')&&!data.displays)
   data={...data,displays:{enabled:true,entries:[],templateSyntax:'latex',groupedConjunction:true}};
 return {""")
    return code
