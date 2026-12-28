"""Use the mapper's measurement worker and chart inside both interactive editors."""
from pathlib import Path

from build_argument_runtime import reader_tail
from build_reader import once
from editor_statement_imports import catalogue_reader


def install(html, standalone=False):
    tools = Path(__file__).resolve().parent
    assets = tools.parent / 'public/assets'
    if standalone:
        html = catalogue_reader(html)
    css = (assets / 'argument-chart.css').read_text() + (tools / 'editor_complexity.css').read_text()
    from depth_view import editor_metrics
    html = editor_metrics(html, once)
    css += (tools / 'editor_depth_view.css').read_text()
    chart = (assets / 'argument-chart.js').read_text()
    scores = (assets / 'argument-complexity.js').read_text()
    reader = (tools / 'argument_measure.py').read_text()
    # Reuse the editor's copy of the offline WASM loader and its currently
    # selected ada.py. A separate worker owns the read-only measurement.
    runtime = reader_tail() + """
const start=createADAEngine(message=>self.postMessage(message));
let ready;
self.onmessage=async ({data})=>{
  try{
    const run=await (ready??=start(data));
    self.postMessage({result:run(data.plan)});
  }catch(error){
    self.postMessage({error:String(error).slice(-500)});
  }
};
"""
    pieces = {'complexity-source': reader, 'complexity-runtime': runtime}
    if any('</script' in part.lower() for part in [*pieces.values(), chart]):
        raise ValueError('Unexpected script end in the complexity reader.')
    scripts = ''.join(f'<script type="text/plain" id="{key}">{part}</script>\n'
                      for key, part in pieces.items())
    html = once(html, '</head>', '<style data-editor-only>\n' + css + '</style>\n' +
                scripts + '<script id="complexity-score">\n' + scores + '</script>\n' +
                '<script>\n' + chart + '</script>\n</head>')
    anchor = 'function improveProofControl(){'
    controls = '\n'.join((tools / name).read_text() for name in
                         ['editor_complexity.js','editor_depth_view.js','editor_depth_dialog.js'])
    return once(html, anchor, controls + '\n' + anchor)
