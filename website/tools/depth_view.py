"""Per-manuscript depth labels for the editor and its read-only print model."""
from pathlib import Path

TOOLS = Path(__file__).resolve().parent

def display_model(html, once):
    from depth_labels import install_labels
    anchor = 'function displayData(data){'
    html = once(html, anchor, (TOOLS / 'depth_display.js').read_text() + '\n' + anchor)
    anchor = ' if(data.latexUnpinned!==undefined){'
    html = once(html, anchor, ''' if(data.depthClasses){
   const choice=depthDisplayData(data.depthClasses);
   if(choice)result.depthClasses=choice
 }
''' + anchor)
    html = once(html, 'function hasDisplays(data){return data&&(',
                'function hasDisplays(data){return data&&(!!data.depthClasses||')
    return install_labels(html, once)


def editor_metrics(html, once):
    from depth_labels import install_source_labels
    html = install_source_labels(display_model(html, once), once)
    html = once(html, 'sourceProofState,statuses,verification,numbering,',
                'sourceProofState,statuses,verification,theoryScoreGutter,numbering,')
    anchor = '   if(update.docChanged)scheduleStructure();'
    html = once(html, anchor, anchor + '''
   if(update.docChanged||update.transactions.some(t=>t.effects.some(e=>e.is(proofVerdicts))))
     scheduleTheoryScores(update.docChanged?550:100);''')
    # A new import catalogue is also prepared on a draft or kernel switch.
    anchor = ' importSet++;vocabulary=null;libraryEntries=[];libraryOrigins={};'
    html = once(html, anchor, anchor + '\n queueMicrotask(()=>scheduleTheoryScores(120));')
    return html
