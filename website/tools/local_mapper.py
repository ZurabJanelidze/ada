"""Bundle the argument mapper in the local editor, sharing its selected kernel."""
import json
from pathlib import Path
import re

from build_reader import once

PUBLIC = Path(__file__).resolve().parents[1] / 'public'


def asset(name):
    return (PUBLIC / 'assets' / name).read_text(encoding='utf-8')


def script(source, attrs=''):
    if '</script' in source.lower():
        raise ValueError('Unexpected closing tag in argument mapper script')
    return f'<script{attrs}>\n{source}\n</script>\n'


def mapper_page():
    """Build static frame contents. The source never forms part of this HTML."""
    page = (PUBLIC / 'arguments.html').read_text(encoding='utf-8')
    page = re.sub(r'<link rel="stylesheet" href="assets/([\w.-]+\.css)[^"]*">',
                  lambda m: '<style>' + asset(m[1]) + '</style>', page)
    page = once(page, 'Choose a published edition or open a local .ada file.',
                'The map shows your draft and the theories saved inside it. '
                'Choose Open .ada to explore another file without changing your draft.')
    page = once(page, 'data-icon="expand" title="Full screen" aria-label="Full screen" aria-pressed="false"',
                'data-icon="x" title="Return to editor" aria-label="Return to editor"')
    # Reuse the icon table without booting Lab navigation, sessions, or the catalogue.
    app = asset('app.js')
    scripts = script(app[app.index('const pict='):app.index('const url=')])
    loader = asset('argument-loader.js')
    loader = loader[:loader.index('  async function request(')] + """
  async function catalogue() { return []; }
  async function request() { throw Error('Open a local .ada file to view this theory.'); }
""" + loader[loader.index('  // Keep the editor'):]
    scripts += script(loader)
    for name in ('graph', 'space', 'complexity', 'chart'):
        scripts += script(asset(f'argument-{name}.js'))

    # The editor already has the offline expression reader. Its first message
    # supplies the runtime, subsequent messages carry just the measurement plan.
    measure = asset('argument-measure.js')
    measure = measure[:measure.index('  let bundle;')] + measure[measure.index('  // No manuscript'):]
    measure = once(measure, '        await load();', '')
    measure = once(measure, 'const runtime=active??=ADAArgumentRuntime();',
                   'const request=active?{plan}:{...localKernel,plan};\n'
                   '        const runtime=active??=ADAArgumentRuntime();')
    measure = once(measure, 'runtime.postMessage(plan)', 'runtime.postMessage(request)')
    measure = once(measure, "'argument-v5\\n'", "'argument-local-v5-'+localKernel.version+'\\n'")
    scripts += script(measure)

    # Parse in a disposable Blob worker even under file://, preserving the
    # existing on-page fallback when a browser disables worker creation.
    parser = asset('argument-parser.js') + '\n' + asset('argument-model.js')
    scripts += script(parser, ' id="am-parser"')
    worker = asset('argument-worker.js')
    scripts += script(worker[worker.index('self.onmessage='):], ' id="am-worker" type="text/plain"')
    ui = asset('argument-map.js')
    ui = ui[:ui.index("  el('full').onclick=")] + ui[ui.index('  // These are ordinary source examples'):]
    ui = ui[:ui.index("      for(const name of ['parser'")] + ui[ui.index('      signal.throwIfAborted();\n      return ADAArgumentModel'):]
    ui = once(ui, "if(location.protocol==='file:'||!globalThis.Worker)", 'if(!globalThis.Worker)')
    worker_marker, = re.findall(r"worker=new Worker\('assets/argument-worker\.js(?:\?v=\d+)?'\);", ui)
    ui = once(ui, worker_marker, """
      const url=URL.createObjectURL(new Blob([el('parser').textContent,'\\n',el('worker').textContent],
        {type:'text/javascript'}));
      try{worker=new Worker(url)}
      catch{return fallback().then(resolve,reject)}
      finally{URL.revokeObjectURL(url)}""")
    # The local picker retains the snapshot while exploring a second .ada
    # or the Paths example. Never put a local title or file path in history.
    ui = ui[:ui.index('  let offline=false;')] + """
  const localBooks=new Map(), catalogue=Promise.resolve([]);
""" + ui[ui.index("  async function load(id="):]
    ui = ui[:ui.index("      current=local?'@file':id;")] + """
      current=local?(local.editor?'@editor':'@file'):'';
      if(local){
        localBooks.set(current,local);
        let item=Array.from(book.options).find(o=>o.value===current);
        if(!item)book.add(item=new Option('',current));
        item.textContent=root.title+' · '+(local.editor?'Editor':'Local file');
      }
      book.value=current;
      notice([...(pack.warnings||[]),...(model.warnings||[])].join(' '));
      document.title=root.title+' · Argument mapper · ADA Local';
""" + ui[ui.index("      el('tools').scrollTop=0;"):]
    ui = once(ui, "book.onchange=()=>{if(book.value!=='@file')load(book.value)};",
              "book.onchange=()=>load('',localBooks.get(book.value));")
    ui = ui[:ui.index("  if(location.hash==='#editor'")] + """
  window.openLocalMap=(snapshot, kernel, createReader, close)=>{
    window.localKernel=kernel;
    window.ADAArgumentRuntime=createReader;
    el('full').onclick=close;
    load('',snapshot);
  };
})();
"""
    scripts += script(ui)
    return page[:page.index('<script src="data/catalogue.js">')] + scripts + '</body></html>'


def install(html):
    page = json.dumps(mapper_page(), ensure_ascii=True).replace('<', r'\u003c')
    css = """<style data-editor-only>
#localMapper {width:100%;height:100%;max-width:none;max-height:none;margin:0;padding:0;overflow:hidden;border:0}
#localMapper iframe {width:100%;height:100%;display:block;border:0}
</style>"""
    html = once(html, '</head>', css + '\n</head>')
    bridge = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    bridge = once(bridge, '/* MAPPER_PAGE */', page)
    anchor = 'function arrangeEditorTools(){'
    return once(html, anchor, bridge + '\n' + anchor)
