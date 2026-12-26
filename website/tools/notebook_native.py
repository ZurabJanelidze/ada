"""Expose native author TeX only on an explicit interactive export."""
from pathlib import Path


def native_patch(html, once):
    # The standard exports never supply a row writer. The UI is outside the
    # declaration ranges copied to the reader and wiki export sandbox.
    html = once(html, 'function latexDocument(notify=()=>{},forPDF=false,notebook=false){',
                'function latexDocument(notify=()=>{},forPDF=false,notebook=false,nativeRow=null){')
    html = once(html, '   if(!nbRows)return writeManuscriptRow(row,i);', '''   if(!nbRows){
     if(!forPDF&&nativeRow&&nativeRow(i,lines))return;
     return writeManuscriptRow(row,i)
   }''')
    source = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    return once(html, 'function exportLatex(){', source + '\nfunction exportLatex(){')
