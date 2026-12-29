"""Provide the editable projection for Leo's printed Notebook paragraphs."""
from pathlib import Path


def install(html, once):
    anchor = 'function nbPrintedRows(regions,inkOnly=false){'
    helpers = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    read = '     spans=readerSpans(raw,marks,env,!!declaration,unit);'
    html = once(html, read, """     if(notebook?.pending&&notebook.pending.key===unit.i)unit.nbPending=notebook.pending;
""" + read)
    render = ' if(situation&&!declaration)writeSituation(situation,env,edits);'
    html = once(html, render, render + """
 if(unit?.nbPending&&!declaration)nbLeoKeepWords(unit,unit.nbPending,edits);""")
    return once(html, anchor, helpers + '\n' + anchor)
