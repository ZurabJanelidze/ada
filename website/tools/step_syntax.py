"""Keep literal proof labels readable in pastes, imported text and publications."""


def step_syntax(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    # UI edits normally replace these markers by private bracket addresses.
    # When a manuscript still contains its printed spelling, accept only an
    # entire label at a sentence boundary. Numbers never set the counters.
    change('function labelParts(text,prose=false){', r"""const roleMarker=/^\s*(\((Assumption|Conclusion|Argument|Step|Goal)(?:[ \t]+[1-9]\d*)?\))(?=\s|$)|\s+(\((Assumption|Conclusion|Argument|Step|Goal)(?:[ \t]+[1-9]\d*)?\))(?=\.?\s*$)/i;
function labelParts(text,prose=false,goals=false){""")
    change(' const tags=squareTags(text,prose);\n let mark=null;',
           """ const tags=squareTags(text,prose);
 const literal=prose&&text.includes('(')&&text.match(roleMarker);
 if(literal&&(goals||!/^Goal$/i.test(literal[2]||literal[4]))){
   const label=literal[1]||literal[3],role=literal[2]||literal[4];
   const from=literal.index+literal[0].length-label.length,to=from+label.length;
   const masked=text.slice(0,from)+' '.repeat(label.length)+text.slice(to);
   return {mark:{from,to,auto:true,role:role[0].toUpperCase()+role.slice(1).toLowerCase()},masked,tags}
 }
 let mark=null;""")
    change(' const parsed=labelParts(masked,true);\n let error=',
           """ const parsed=labelParts(masked,true,group.leo);
 if(parsed.mark?.auto)parsed.mark.num=group.stamp+'.'+(group.seq+1);
 let error=""")
    change('||(!t.num||word&&!afterWord)&&(!right||right===\'.\')',
           '||(!t.num||word&&!afterWord||goals&&leoGoalLead(left))&&(!right||right===\'.\')')
    # A named subargument or an explicit completion can carry a closing
    # marker too. Keep it out of the subproof name and completion target.
    change('Let|We\\s+can\\s+let|We\\s+have\\s+shown|This\\s+proves)\\b/i)?.[0]||left.match(commandPattern)',
           'Let|We\\s+can\\s+let|We\\s+have\\s+shown|This\\s+proves|We\\s+prove|This\\s+completes)\\b/i)?.[0]||left.match(commandPattern)')
    change(r'const displayed=key.match(/^Step\s+(\d+(?:\.\d+)*)$/i);',
           r"""const displayed=key.match(/^Step\s+(\d+(?:\.\d+)*)$/i)||
   key.match(/^((?:Assumption|Conclusion|Argument)\s+[1-9]\d*)$/i);""")
    change('stepNumbers(group).byNumber.get(displayed[1])',
           r"""stepNumbers(group).byNumber.get(displayed[1].replace(/\s+/g,' ').replace(/^[a-z]+/i,
       word=>word[0].toUpperCase()+word.slice(1).toLowerCase()))""")
    change(r"/^Step\s+\d/i.test(raw)||numberedCitation.test(raw)?'number':'name';",
           r"/^(?:Step|Assumption|Conclusion|Argument)\s+\d/i.test(raw)||numberedCitation.test(raw)?'number':'name';")
    change(r'}else if(/^Step\s+\d+(?:\.\d+)*$/i.test(raw)){',
           r'}else if(/^(?:Step\s+\d+(?:\.\d+)*|(?:Assumption|Conclusion|Argument)\s+\d+)$/i.test(raw)){')
    change('o.localStep&&citationKey(o.localStep)===citationKey(raw)',
           'o.localStep&&(citationKey(o.localStep)===citationKey(raw)||o.legacyStep&&citationKey(o.legacyStep)===citationKey(raw))')
    for text, entry in [('hint', 'e'), ('tail', 'entry')]:
        change(r'if(/\bStep\s+\d/i.test('+text+'))for',
               r'if(/\b(?:Step|Assumption|Conclusion|Argument)\s+\d/i.test('+text+'))for')
        change(f'if(!{entry}.prefix){entry}.localStep=stepDisplay(rows,rows[{entry}.index])',
               f'if(!{entry}.prefix){{{entry}.localStep=stepSourceLabel(rows,rows[{entry}.index]);'
               f'{entry}.legacyStep=legacyStepDisplay(rows,rows[{entry}.index])}}')
    change('     if(label)entries=options(\'stamp:\'+label[2]).filter',
           r"""     const local=(r.physical!=null||r.depth)&&!prefix&&!label&&
       (val.match(/^(?:Step\s+[1-9]\d*(?:\.[1-9]\d*)*|(?:Assumption|Conclusion|Argument)\s+[1-9]\d*)(?![\p{L}\p{N}_]|\.\d)/iu)||
        r.argumentInput&&val.match(/^Goal\s+[1-9]\d*(?![\p{L}\p{N}_]|\.\d)/iu));
     if(local){
       const target=stepByLabel(rows,r,local[0]);
       entries=target?options('stamp:'+target.stamp).filter(o=>!o.prefix&&rows[o.index]===target):[];
       token=local[0];kind='number'
     }else if(label)entries=options('stamp:'+label[2]).filter""")
    change('if(token&&(entries.length||label||prefix||par&&strict||titleOnly))',
           'if(token&&(entries.length||label||local||prefix||par&&strict||titleOnly))')
    change(r'const opening=/^\s*(?:\[\d+(?:\.\d+)*\]\s*)?(?:Now\s+)?(Let|Assume)',
           r'const opening=/^\s*(?:(?:\[\d+(?:\.\d+)*\]|\((?:Assumption|Step) \d+\))\s*)?(?:Now\s+)?(Let|Assume)')
    return html
