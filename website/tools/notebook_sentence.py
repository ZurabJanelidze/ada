"""Expose the authored sentence in Leo's active Notebook paragraph only."""
from pathlib import Path


def install(html, once):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    anchor = 'function nbPrintedRows(regions){'
    change(anchor, Path(__file__).with_suffix('.js').read_text(encoding='utf-8') + '\n' + anchor)
    # Keep the editable spelling out of stored manuscripts and exports.
    # Keep expression delimiters hidden in marked prose.
    anchor = ' function writeManuscriptRow(row,i){'
    change(anchor, r""" function draftText(value,i){
   return value.includes('{{')?commentText(value,i):plain(value)
 }
""" + anchor + r"""
   const sentence=notebook?.sentence;
   if(sentence?.key===i&&sentence.whole!=null){
     lines.push('\\adastep{'+Math.min(10,row.depth*1.5)+'}{'+draftText(sentence.whole,i)+'}');
     return
   }""")
    anchor = '     let rendered=unit?visible(unit,env,false,0,links(ctx,step.index,text))'
    change(anchor, """     if(notebook?.sentence?.key===i&&notebook.sentence.steps?.has(offset)){
       value+=draftText(notebook.sentence.steps.get(offset),i);
       at=offset+step.raw.length;
       continue
     }
""" + anchor)
    anchor = '   const end=row.steps?.at(-1);\n   return row.paragraph.closed'
    change(anchor, """   const end=row.steps?.at(-1);
   if(end?.cmd==='qed'&&notebook?.sentence?.key===end.physical&&
      notebook.sentence.steps?.has(end.from-row.line.from))return false;
   return row.paragraph.closed""")
    return html
