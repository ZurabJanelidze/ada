"""Supply the Notebook's XeLaTeX and PDF.js workers entirely from the local HTML."""
from base64 import b64encode
import gzip
from pathlib import Path

from build_reader import once
from build_notebook_tex import manifest

HERE = Path(__file__).resolve().parent
TEX = HERE.parent / 'public/assets/notebook-tex'
PDFJS = TEX / 'pdfjs-6.5.438'


def compiler(files):
    # The three runtime modules have distinct exports and just one import.
    # Bundle them in dependency order into one isolated module worker.
    engine = once(files['engine.js'].decode(),
                  'import { createImports, ExitStatus } from "./imports.js";', '')
    code = (TEX / 'compile.js').read_text(encoding='utf-8')
    code = code[code.index('const progress='):]
    code = once(code, 'async function prepare(){', '''async function prepare(bundle){
 function fetchAsset(name){
   const file=bundle[name];
   if(!file)throw Error('Missing local LaTeX component '+name);
   return new Response(name==='core.bin'?file.stream().pipeThrough(new DecompressionStream('gzip')):file)
 }''')
    code = once(code, "const {files}=await (await fetchAsset('manifest.json')).json();",
                'const {files}=' + manifest(files).strip() + ';')
    code = once(code, 'data:{tex,files}', 'data:{tex,files,bundle}')
    code = once(code, 'ready??=prepare()', 'ready??=prepare(bundle)')
    code = once(code, 'Incomplete LaTeX download. Reload the page and try again.',
                'The embedded LaTeX files are incomplete. Reopen an intact copy of this app.')
    return '\n'.join([files['imports.js'].decode(), engine, files['tar.js'].decode(), code])


def controls():
    code = (HERE / 'notebook_online.js').read_text(encoding='utf-8')
    code = (HERE / 'local_tex.js').read_text(encoding='utf-8') + '\n' + code[code.index('const nbTeXFiles='):]
    code = once(code, "new URL('compile.js?v=1',nbTexRoot)", "nbLocalModule('compiler')")
    code = once(code, 'worker.postMessage({tex,files:files||[]})',
                'worker.postMessage({tex,files:files||[],bundle:nbLocalBundle()})')
    code = once(code, " const base=new URL('pdfjs-6.5.438/',nbTexRoot);", '')
    for name in ('pdf.js', 'pdf.worker.js'):
        code = once(code, f"new URL('{name}',base).href", f"nbLocalModule('{name}')")
    code = once(code, 'Use a current browser over HTTPS to run LaTeX.',
                'Open this HTML file in a current browser with WebAssembly and gzip support.')
    code = once(code, 'The first run downloads the compiler and packages.',
                'The compiler, fonts and packages are bundled in this app.')
    return code.replace('Check the connection and try again.', 'Reopen this local app and try again.')


def embedded(name, data):
    if isinstance(data, bytes):
        data = b64encode(data).decode('ascii')
    if '</script' in data.lower():
        raise ValueError(f'Unexpected script end tag in {name}')
    return f'<script id="nbLocal-{name}" type="text/plain">{data}</script>\n'


def install(html):
    files = {path.name: path.read_bytes() for path in (TEX / 'v1').iterdir()
             if path.suffix in ('.txt', '.js', '.zip', '.bin')}
    if manifest(files) != (TEX / 'v1/manifest.json').read_text(encoding='utf-8'):
        raise ValueError('Notebook TeX files do not match the release manifest')
    css = (HERE / 'notebook_online.css').read_text(encoding='utf-8')
    html = once(html, '</head>', '<style data-editor-only>\n' + css + '</style>\n</head>')
    # The standalone app never probes or submits source to a local service.
    start = html.index('// A local copy launched by notebook_server.py')
    end = html.index('function nbEditTeXBlock(', start)
    html = once(html[:start] + html[end:], 'nbNativeCompiler(source,actions,save,note)',
                'nbDialogCompiler(source,actions,save,note)')
    anchor = 'const languageChoices=['
    html = once(html, anchor, controls() + '\n' + anchor)
    notices = [(name, files[name].decode()) for name in sorted(files) if name.endswith('.txt')]
    notices.extend(('PDF.js · ' + name, (PDFJS / name).read_text(encoding='utf-8'))
                   for name in ('README.txt', 'LICENSE.txt'))
    anchor = '<script id="licenses" type="text/plain">'
    html = once(html, anchor, anchor + '\n'.join(name + '\n' + text for name, text in notices) + '\n')
    anchor = "el('pre','',$('#licenses').textContent));body.append(d)"
    html = once(html, anchor, anchor + ";d.firstChild.after(button('Download TeX sources.zip','download',"
                "()=>download('sources.zip',nbLocalFile('sources.zip'),'application/zip'),'packageLink'))")

    parts = [embedded('compiler', compiler(files))]
    for name in ('pdf.js', 'pdf.worker.js'):
        parts.append(embedded(name, (PDFJS / name).read_text(encoding='utf-8')))
    # An extra gzip layer saves ~4 MB of base64 on the core package alone.
    # The worker restores and verifies the original published bytes.
    for name in ('compiler.bin', 'core.bin', 'packages.bin', 'sources.zip'):
        data = files[name]
        parts.append(embedded(name, gzip.compress(data, mtime=0) if name == 'core.bin' else data))
    anchor = '<script id="packed" type="application/octet-stream">'
    return once(html, anchor, ''.join(parts) + anchor)
