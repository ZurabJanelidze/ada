"""Export a self-contained editor with the interactive proof search guide."""
import argparse
from base64 import b64encode
from pathlib import Path
import json

from build_editor import SITE, edit_cover, opening_screen, proof_batch_controls, parallel_search
from editor_latex import style_latex
from editor_pdf import style_pdf
from build_reader import once
from build_search import attach_search
from core_runtime import core_editor
from editor_checks import live_checks
from editor_engines import engine_picker
from editor_kernels import kernel_picker
from check_editions import KERNELS
import editor_fresh_names
from editor_discovery import theorem_creation
from editor_strategies import strategy_records
from editor_ranges import subsection_badges
from editor_without_boolean import without_boolean
from wordmark import MARK, STYLE


def offline_chat(html):
    """Reuse the Lab's dialog, with an embedded library loaded on first question."""
    assets = SITE / 'public/assets/ada-help'
    # The standalone proof visualiser has no route back to the Lab.
    # Embed only the compact portraits, once per available character.
    portraits = {}
    for key in ('ada', 'leo', 'anna', 'cole', 'lisa', 'jake', 'iris', 'tess'):
        icon = assets.parent / 'portraits' / f'{key}-sm.webp'
        portraits[key] = 'data:image/webp;base64,' + b64encode(icon.read_bytes()).decode('ascii')
    html = once(html, 'const embeddedPortraits=null;', 'const embeddedPortraits=' + json.dumps(portraits) + ';')

    def read(filename):
        return (assets / filename).read_text(encoding='utf-8')

    brand = '<div class="brand" aria-label="ADA proof editor">'
    start = html.index(brand)
    html = once(html, html[start:html.index('</div>', start)], brand + '<b>' + MARK + '</b>')
    css = once(read('chat.css'), 'url("../ada-logo.png")', '')
    html = once(html, '</head>', '<style data-editor-only>\n' + STYLE + css + '</style>\n</head>')
    library = '\n;\n'.join(read(name + '.js') for name in
                          ('voice', 'search', 'casual', 'platform', 'technical', 'explain'))
    js = 'document.currentScript.adaHelpLibrary=()=>{\n' + library + '\n};\n' + read('chat.js')
    js += """
{
  const portrait=document.getElementById('library-portrait').textContent.trim();
  for(const face of document.querySelectorAll('#adaChatToggle .adaChatFace,#adaChat .adaFace'))
    face.style.backgroundImage='url("'+portrait+'")';
}
"""
    if '</script' in js.lower():
        raise ValueError('Unexpected script end tag in embedded Ada help')
    # The PDF portrait is available here, before the editor attaches its controls.
    start_editor = '<script>startADAEditor(ADAEditorModules)</script>'
    return once(html, start_editor, '<script>\n' + js + '</script>\n' + start_editor)


def render(*, local=False):
    source = (SITE / 'src/editor/ADA_Editor_v133.html').read_text(encoding='utf-8')
    html = edit_cover(source, standalone=True)
    html = style_pdf(style_latex(html, once), once, standalone=True)
    html = live_checks(proof_batch_controls(attach_search(html)))
    html = strategy_records(html, standalone=True)
    # Include the same structure marks as the hosted editor. An inline script
    # has no script URL from which to resolve the link to the explanation.
    assets = SITE / 'public/assets'
    structure_css = (assets / 'structure-badge.css').read_text(encoding='utf-8')
    structure_js = (assets / 'structure-badge.js').read_text(encoding='utf-8')
    structure_js = once(structure_js, "new URL('../structure.html', document.currentScript.src)",
                        "new URL('https://ada-library.pages.dev/structure.html')")
    html = once(html, '</head>', '<style data-editor-only>\n' + structure_css +
                '</style>\n<script>\n' + structure_js + '\n</script>\n</head>')
    html = subsection_badges(html)
    html = theorem_creation(engine_picker(core_editor(without_boolean(html), standalone=True)))
    # Keep the guide available even when the editor is moved by itself.
    guide = (SITE / 'public/strategies/index.html').read_text(encoding='utf-8')
    guide = guide.replace('<a class="back" href="../index.html">Return to the Lab</a>', '')
    # Reuse the editor's embedded portrait without duplicating the PNG.
    badge = (SITE / 'public/assets/proof-badge.css').read_text(encoding='utf-8')
    guide = guide.replace('<link rel="stylesheet" href="../assets/proof-badge.css">',
                          '<style>' + badge.replace('ada-logo.png', '__ADA_PORTRAIT__') + '</style>')
    literal = json.dumps(guide).replace('<', r'\u003c')
    anchor = "guide.href='ADA_Proof_Strategies_v22.html';"
    html = once(html, anchor, """guide.href='#';
 guide.onclick=event=>{
   event.preventDefault();
   const url=URL.createObjectURL(new Blob([""" + literal + """.replace('__ADA_PORTRAIT__',document.querySelector('#library-portrait').textContent.trim())],{type:'text/html;charset=utf-8'}));
   window.open(url,'_blank','noopener');
   setTimeout(()=>URL.revokeObjectURL(url),60000)
 };""")
    html = once(html, '<title>ADA · Proof editor</title>', '<title>[ADA] · Proof editor · Leo, Anna, Cole, Lisa, Jake, Iris and Tess</title>')
    html = offline_chat(parallel_search(html))
    from editor_languages import language_runtime
    html = language_runtime(html)
    from editor_notebook import notebook_editor
    html = notebook_editor(html, once)
    from step_numbers import proof_steps
    html = proof_steps(html, once)
    from grouped_conjunction import apply as grouped_parser
    html = kernel_picker(grouped_parser(editor_fresh_names.apply(html, kernel=KERNELS[-1])))
    from argument_expressions import install as argument_expressions
    html = argument_expressions(html, once)
    from build_checker import install_verified_replays
    html = install_verified_replays(html)
    from editor_search_rewrite import install as install_search_rewrites
    html = install_search_rewrites(html)
    from editor_inheritance_cache import install as install_inheritance_cache
    html = install_inheritance_cache(html)
    from editor_shorter import install as shorter_proofs
    html = shorter_proofs(html)
    if local:
        from local_confirmations import install as local_confirmations
        html = local_confirmations(html)
    from logic_convention import install as logic_display
    from conjunction_plan import manuscript
    html = manuscript(html, editor=True)
    html = logic_display(html, once, editor=True)
    from editor_complexity import install as complexity_view
    html = complexity_view(html, standalone=True)
    from argument_regulations import install as argument_regulations
    from argument_display import install as argument_display
    from argument_ui import install as argument_ui
    html = argument_regulations(html, once)
    html = argument_display(html, once, editor=True)
    html = argument_ui(html, once)
    from latex_view import install as latex_view
    html = latex_view(html, once)
    return opening_screen(html)


def build(output):
    html = render()
    with output.open('x', encoding='utf-8') as f:
        f.write(html)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output)
