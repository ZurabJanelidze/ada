"""Per-manuscript depth labels for the editor and its read-only print model."""
from pathlib import Path

TOOLS = Path(__file__).resolve().parent

def display_model(html, once):
    from depth_labels import install_labels
    anchor = 'function displayData(data){'
    html = once(html, anchor, (TOOLS / 'depth_display.js').read_text() + '\n' + anchor)
    anchor = ' if(data.latexUnpinned!==undefined){'
    html = once(html, anchor, r''' if(data.depthClasses){
   const choice=depthDisplayData(data.depthClasses);
   if(choice)result.depthClasses=choice
 }
 const uses=data.observationUses;
 if(typeof uses?.source==='string'&&/^[a-z0-9]{1,8}\.[a-z0-9]{1,8}$/.test(uses.source)&&
    Array.isArray(uses.steps)&&uses.steps.length<=100000&&uses.steps.every(pair=>
      Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&typeof pair[1]==='string'&&
      /^\d+(?:\.\d+)*$/.test(pair[0])&&/^(?:[a-zA-Z_]\w*\.)?\d+(?:\.\d+)+$/.test(pair[1])))
   result.observationUses={source:uses.source,steps:uses.steps.map(pair=>pair.slice())};
''' + anchor)
    html = once(html, 'function hasDisplays(data){return data&&(',
                'function hasDisplays(data){return data&&(!!data.depthClasses||!!data.observationUses||')
    return install_labels(html, once)


def editor_metrics(html, once):
    from depth_labels import install_source_labels
    html = install_source_labels(display_model(html, once), once)
    anchor = '   if(!g||g.end!==i||!g.steps.length)continue;'
    html = once(html, anchor, anchor + '\n   if(g.attached&&observationOmissions(rows).proofs.has(g.claim))continue;')
    anchor = 'function stepAtomicRanges(view){'
    html = once(html, anchor, (TOOLS / 'editor_observations.js').read_text() + '\n' + anchor)
    html = once(html, 'constructor(group,pos,nums){super();Object.assign(this,{group,pos,nums,settings:active.displays})}',
                'constructor(group,pos,nums,omitted){super();Object.assign(this,{group,pos,nums,omitted,settings:active.displays})}')
    html = once(html, 'this.group===w.group&&this.pos===w.pos&&this.nums===w.nums&&this.settings===w.settings',
                'this.group===w.group&&this.pos===w.pos&&this.nums===w.nums&&this.settings===w.settings&&this.omitted===w.omitted')
    html = once(html, ' const list=group.steps,depthOf=t=>', """ const omitted=observationOmissions(meta).hidden;
 const list=group.steps,depthOf=t=>""")
    html = once(html, ' for(const [at,step] of list.entries()){\n   const depth=depthOf(step);',
                ' for(const [at,step] of list.entries()){\n   if(omitted.has(step))continue;\n   const depth=depthOf(step);')
    html = once(html, 'sourceProofState,statuses,verification,numbering,',
                'sourceProofState,statuses,verification,theoryScoreGutter,rankHistory,observationSteps,numbering,')
    anchor = '   if(update.docChanged)scheduleStructure();'
    html = once(html, anchor, anchor + '''
   if(update.docChanged||update.transactions.some(t=>t.effects.some(e=>e.is(proofVerdicts))))
     scheduleTheoryScores(update.docChanged?550:100);''')
    # A new import catalogue is also prepared on a draft or kernel switch.
    anchor = ' importSet++;vocabulary=null;libraryEntries=[];libraryOrigins={};'
    html = once(html, anchor, anchor + '\n queueMicrotask(()=>scheduleTheoryScores(120));')
    anchor = ' active.source=editor.state.doc.toString();'
    html = once(html, anchor, anchor + '\n saveLeoDepthLabels(editor.state.doc);')
    return html
