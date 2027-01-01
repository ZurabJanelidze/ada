"""Create the publishing worker from the exact publication proof checker.

The v53 exporter retains the legacy checker identity. Each later worker
has its own identity covering both the strict check and the replay.
"""
import json
from pathlib import Path

from build_checker import EDITOR, SITE, WRAPPER, engine_parts, verification_worker, write_asset
from build_reader import once

ASSET = SITE / "public/assets/python-export.js"


# Split the strict replay in the same worker, before preparing the import
# context. Neither a second proof pass nor a browser-provided ZIP is needed.
REPLAY = r"""
     if(m.replay){
       py.globals.set('_replay',JSON.stringify(m.replay));
       const bodies=py.runPython(
         "from python_archive import module_bodies\n"+
         "json.dumps(module_bodies(_session['result']['pythonTheory'], _session['lines'], "+
         "_session['numbers'], **json.loads(_replay)))");
       emit({kind:'replay',bodies:JSON.parse(bodies)});
       return;
     }
"""

REPORT = r"""
    // Before a complete replay is available, count the pins the checker
    // actually added to the outer theory. A proof's private scope is discarded
    // at QED. Only its exported names can increase the outer vocabulary.
    let depth=0, size=response.scopes[0].length;
    report.formulators=report.theoremFormulators=0;
    for(const row of raw){
      if(row.kind==='proof'){depth++;continue}
      if(row.kind==='qed'&&depth)depth--;
      if(depth)continue;
      const current=response.scopes[row.scope]?.length;
      if(current==null)continue;
      if(current>size&&row.status==='ok'&&row.kind!=='theory'&&row.kind!=='argument'){
        if(row.provedDefinition||row.kind==='introduce')report.theoremFormulators+=current-size;
        else report.formulators+=current-size;
      }
      size=current;
    }
    report.python=null;
    if(complete){
      if(response.pythonTheory&&!response.pythonTheoryError){
        await check({replay:{count:imports.length,boolean:!!boolean,headings:data.headings}});
        if(response?.kind==='replay')report.python={bodies:response.bodies,boolean:!!boolean};
      }
      if(!report.python)report.pythonError=response?.pythonTheoryError||
        'The checked proof steps could not be separated into Python modules.';
    }
"""


def build(editor_path=EDITOR, output_path=ASSET, *, kernel='53'):
    engine, runtime, licenses = engine_parts(editor_path, kernel)
    sources = runtime['sources']
    sources['python_archive.py'] = Path(__file__).with_name('python_archive.py').read_text(encoding='utf-8')
    # A published argument and that argument checked as an import can have
    # different internal binder names. Save the import replay alongside the
    # exact public scope that produced it. No stored Python is executed.
    language = once(sources['ada_editor_engine.py'],
                    "if getattr(self, 'export_python', True) and not self.reused_imports:",
                    "if getattr(self, 'export_python', True):")
    language = once(language, "def _python_theory(records, numbers, strict, visible, options, imports):",
                    "def _python_theory(records, numbers, strict, visible, options, imports, *, imports_only=False):")
    language = once(language, "if not any(r['status']=='ok' for r in strict):",
                    "if not imports_only and not any(r['status']=='ok' for r in strict):")
    language = once(language,
        """            argument(name, arg, parent, item['title'])
            record(arg)
            parent = name""",
        """            argument(name, arg, parent, item['title'])
            if getattr(arg, '_restored_import', False):
                # The child may rename its parent. Refresh only that
                # argument header, keeping the saved proof bytes verbatim.
                steps = arg._python_import.partition('\\n')[2]
                if steps:
                    code.append(steps)
            else:
                record(arg)
            parent = name
        if imports_only:
            bodies = [s.strip() for s in '\\n'.join(code).split('\\n# Imported theory.\\n')[1:]]
            if len(bodies) != len(imports):
                raise ValueError('Missing Python import bodies.')
            return dict(pythonImports=bodies)""")
    language = once(language,
        """    for scope in snapshot['scopes']:
        base = _restore_import_scope(scope, base)""",
        """    bodies = snapshot['pythonImports']
    if len(bodies) != len(snapshot['scopes']):
        raise ValueError('Missing Python import bodies.')
    for scope, body in zip(snapshot['scopes'], bodies):
        base = _restore_import_scope(scope, base)
        base._python_import = body""")
    if int(kernel) >= 65:
        language = once(language, "    for scope, body in zip(snapshot['scopes'], bodies):",
                        "    for index, (scope, body) in enumerate(zip(snapshot['scopes'], bodies), 1):")
        language = once(language, '        base._python_import = body',
                        '        base._python_import = _section_replay_header(body, index, base)')
    sources['ada_editor_engine.py'] = language
    # Use the same serializer and its closed-child registry immediately
    # after publish_context verifies the edition as an imported argument.
    engine = once(engine,
        "    return json.dumps(_dump_import_context(result['options'],result['entries'],imports))",
        """    from ada_editor_engine import _python_theory
    snapshot = _dump_import_context(result['options'],result['entries'],imports)
    replay = _python_theory([], [], [], [], result['options'], imports, imports_only=True)
    snapshot['pythonImports'] = replay['pythonImports']
    return json.dumps(snapshot)""")
    # Legacy snapshots remain valid for the ordinary checker. For Python
    # export try the next prefix, then fall back to checking fresh imports.
    engine = once(engine, "data.snapshot.bindings?.length===n)",
        """data.snapshot.bindings?.length===n&&
          Array.isArray(data.snapshot.pythonImports)&&data.snapshot.pythonImports.length===n&&
          data.snapshot.pythonImports.every((s,i)=>typeof s==='string'&&s.startsWith('imported_'+(i+1)+' = ada.argument(')))""")
    hook = "     if(m.packed)return await initialise(m.packed,m.sources);"
    engine = once(engine, hook, hook + REPLAY)
    # Numeric request IDs opt into the editor's _python_theory serializer.
    worker = once(verification_worker(kernel), "id:'publication'", "id:1")
    worker = once(worker, "    let context=null;", REPORT + "    let context=null;")
    wrapper = once(WRAPPER, 'tools/build_checker.py', 'tools/build_python_export.py')
    wrapper = once(wrapper, 'window.adaCheckEdition=(plan,', 'window.adaCheckPythonEdition=(model,')
    wrapper = once(wrapper, 'worker.postMessage({plan,contexts,produceContext});',
                   """const plan=model.verification;
      const headings=plan.claims.map(c=>[String(c.num),model.rows[c.index].line]);
      worker.postMessage({plan,contexts,produceContext,headings});""")
    if kernel != '53':
        # Keep the v53 files byte-identical. Each new worker has one fixed
        # runtime and a distinct callable, even in a tab with several loaded.
        wrapper = once(wrapper, 'window.adaCheckPythonEdition=',
                       f'window.adaCheckPythonEditionV{kernel}=')
        worker = once(worker, REPORT + '    let context=null;', REPORT + f"""    report.kernel='{kernel}';
    if(report.python)report.python.kernel=report.kernel;
    let context=null;""")
        # Match the kernel in the decoded snapshot as well as the outer key.
        engine = once(engine, 'JSON.stringify({planHash,snapshot})',
                      "JSON.stringify({planHash,snapshot:{...snapshot,kernel:'"+kernel+"'}})")
        engine = once(engine, 'data.snapshot?.format===1&&',
                      f"data.snapshot?.format===1&&data.snapshot.kernel==='{kernel}'&&")
        engine = once(engine, 'return {planHash,gzip:btoa(binary)}',
                      "return {planHash,gzip:btoa(binary),kernel:'"+kernel+"'}")
    worker = engine + once(worker, "/* ADA_RUNTIME */", json.dumps(runtime))
    write_asset(output_path, once(wrapper, "/* ADA_WORKER */", json.dumps(worker)), licenses)
    return sources['ada.py']


def build_all(editor_path=EDITOR):
    """Generate the selectable workers and trusted ZIP sources together."""
    from check_editions import KERNELS, assets
    sources = {kernel: build(editor_path, ASSET.with_name(assets(kernel, True)[1]), kernel=kernel)
               for kernel in KERNELS}
    # Retain the original v53 file layout for old releases and maintenance.
    legacy = {'ada.py': sources.pop('53')}
    for name, data in [('runtime.json', legacy), ('kernel-sources.json', sources)]:
        (SITE / 'worker' / name).write_text(json.dumps(data) + '\n', encoding='utf-8')


if __name__ == '__main__':
    build_all()
