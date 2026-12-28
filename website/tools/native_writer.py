"""Install [ADA]'s saved reading in the editor and display-only readers."""
from pathlib import Path


def install(html, once, *, editor=False):
    def change(old, new):
        nonlocal html
        html = once(html, old, new)

    def source(name):
        return Path(__file__).with_name(name + '.js').read_text(encoding='utf-8')

    anchor = 'function displayData(data){'
    change(anchor, source('native_transcript') + '\n' + anchor)
    anchor = ' if(data.latexUnpinned!==undefined){'
    change(anchor, """ if(data.writer==='ada'&&data.nativeTranscript){
   const transcript=nativeTranscriptData(data.nativeTranscript);
   if(transcript)result.nativeTranscript=transcript
 }
""" + anchor)
    if not editor:
        return html

    # Keep all editor machinery outside the ranges extracted by the two
    # publication builders. A writer change can reuse an existing reading.
    anchor = 'function languageControls(toolbar){'
    change(anchor, source('native_writer') + '\n' + anchor)
    anchor = ' active.displays=next;\n checkpoint(editor.state.doc);'
    change(anchor, """ if(next.writer==='ada'&&!next.nativeTranscript&&active.displays?.writer==='ada')
   next.nativeTranscript=active.displays.nativeTranscript;
 active.displays=next;
 if(next.writer==='ada')queueMicrotask(nativeWriterStart);
 checkpoint(editor.state.doc);""")

    # A complete ordinary check has already done the translation. Otherwise
    # request the same expression fields on the usual background scan, which
    # can resume an edited document and never runs a search.
    anchor = ' const report=structureReport(structureLayout(layout.meta,layout.plan),raw.rows,kernel,true);'
    change(anchor, ' nativeWriterRecord(layout,raw.rows);\n' + anchor)
    anchor = "            return json.dumps(dict(rows=[{k:r[k] for k in fields if k in r}"
    change(anchor, """            if data.get('nativeWriter'):
                fields += ('value','targetValue','preview','requestedExpression')
""" + anchor)
    change(' if(!editor||liveStructure()||!editor.state.doc.length)return;',
           ''' if(!editor||!editor.state.doc.length)return;
 const nativeWriter=nativeWriterDue();
 if(!nativeWriter&&liveStructure())return;''')
    change(' if(!shape.lines.some(Boolean)){', ''' if(!shape.lines.some(Boolean)&&!nativeWriter){''')
    change(' if(moved){showStructureReport(moved,layout,true,input);return}',
           ' if(moved&&!nativeWriter){showStructureReport(moved,layout,true,input);return}')
    anchor = "   engine.postMessage({id:'structure',boolean:active.boolean,seconds:0,searchLines:[],...options,"
    change(anchor, anchor + 'nativeWriter,')
    anchor = '   if(current())showStructureReport(structureReport(shape,m.rows||[],kernelVersion,true),layout,true,input);'
    change(anchor, '''   if(nativeWriter&&owner===active&&doc===editor.state.doc&&imports===importSet&&nativeWriterDue())
     nativeWriterRecord(layout,m.rows);
''' + anchor)
    anchor = '   if(current())showStructureReport(structureReport(shape,[],kernelVersion,true),layout)'
    change(anchor, '   if(nativeWriter)nativeWriterReady();\n' + anchor)

    # Keep normal saves synchronous with respect to the existing file picker.
    # Wait only after the browser grants a file handle or the user downloads.
    anchor = ' const displays=copyDisplays(d.displays),cover=copyCover(d.cover);'
    change(anchor, anchor + """
 if(displays.nativeTranscript&&displays.nativeTranscript.source!==nativeWriterSource(d.source,d))
   delete displays.nativeTranscript;""")
    anchor = 'async function downloadDraft(d){'
    change(anchor, anchor + "\n if(d.displays?.writer==='ada')await prepareNativeWriter(d);")
    anchor = '   const text=theoryFile(copy),written=fileWithAnalysis(copy,text);'
    change(anchor, "   if(copy.displays?.writer==='ada')await prepareNativeWriter(copy);\n" + anchor)
    anchor = "   await tick(.01,'Preparing the manuscript',true);"
    change(anchor, anchor + "\n   if(active.displays?.writer==='ada')await prepareNativeWriter();")
    change('function exportLatex(){\n try{',
           """async function exportLatex(){
 try{
   if(active.displays?.writer==='ada')await prepareNativeWriter();""")
    change(""" const open=button('Full LaTeX','file-text',()=>{
   let tex;
   try{tex=nbNativeDocument()}""", """ const open=button('Full LaTeX','file-text',async()=>{
   let tex;
   try{
     if(active.displays?.writer==='ada')await prepareNativeWriter();
     tex=nbNativeDocument()
   }""")
    anchor = '   if(owner===active)await service[action](workspaceAPI(parents))'
    if anchor in html:
        change(anchor, "   if(owner===active&&owner.displays?.writer==='ada')await prepareNativeWriter();\n" + anchor)
    return html
