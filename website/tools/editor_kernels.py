"""Bundle the interactive kernels and separate incompatible replay caches."""
from pathlib import Path

from build_reader import once
from check_editions import KERNELS


def _kernel_help(html):
    # Both editors can change kernels without a reload. Read the selection
    # when showing a hint, opening the guide or copying a dictionary entry.
    html = once(html, "const truthDetail=",
                "const truthDetail=['63','64','65'].includes(kernelVersion)?"
                "'[:] is the inference with no premises and no conclusions.':")
    html = once(html, "Write <code>Truth</code> with a capital T for <code>[:[x]]</code>. ",
                "Write <code>Truth</code> with a capital T for "
                "${['63','64','65'].includes(kernelVersion)?'<code>[:]</code>. To prove it, write "
                "<code>Assume nothing. Conclude nothing.</code>':'<code>[:[x]]</code>. ")
    html = once(html, "example <code>[:[x₀]]</code>. Both",
                "example <code>[:[x₀]]</code>.'} Both")
    html = once(html, "<code>Truth</code><code>There exists x</code>",
                "<code>Truth</code><code>${['63','64','65'].includes(kernelVersion)?'[:]':'There exists x'}</code>")
    html = once(html, '''"title": "Truth by existence",
        "src": "Truth",
        "out": "[:[x]]",
        "why": "The inference has one fresh output and no premise. If x is in use the editor chooses another name. The spelling «True» still has the same meaning as «true».",''',
                '''get title(){return ['63','64','65'].includes(kernelVersion)?'Truth with empty blocks':'Truth by existence'},
        "src": "Truth",
        get out(){return ['63','64','65'].includes(kernelVersion)?'[:]':'[:[x]]'},
        get why(){return ['63','64','65'].includes(kernelVersion)?
          'The inference has no premises and no conclusions. Prove it with «Assume nothing. Conclude nothing.»':
          'The inference has one fresh output and no premise. If x is in use the editor chooses another name. The spelling «True» still has the same meaning as «true».'},''')
    html = once(html, '"keys": " Truth existence fresh"',
                "get keys(){return ['63','64','65'].includes(kernelVersion)?'Truth nothing empty':'Truth existence fresh'}")
    html = once(html, 'The root has zero or more values before a single colon and at least one after.',
                'A single colon separates premises from conclusions. The premises may be empty. '
                'From v63 the conclusions may also be empty, as in «[[P[a]]:]» and «[:]».')
    return once(html, 'Each marker governs a nonempty run of values.',
                'From v63 «!» and «:» can each mark an empty block. Other markers require a value.')


def kernel_picker(html):
    tools = Path(__file__).resolve().parent
    # Use the actual archived editor kernel, including its definition checks.
    # This remains the default for historical publications.
    tag = '<script id="ada-source" type="text/plain">'
    for version in KERNELS[1:]:
        path = tools.parent / f'src/editor/ada_v{version}.py'
        source = path.read_text(encoding='utf-8')
        compile(source, path.name, 'exec')
        if f'__version__ = "{version}"' not in source.splitlines() or any(
                marker in source.lower() for marker in ('<script', '</script')):
            raise ValueError(f'Expected an embeddable ada.py v{version} in {path.name}.')
        html = once(html, tag, f'<script id="ada-source-v{version}" type="text/plain">{source}</script>\n' + tag)

    # Keep a single copy of each kernel inside the 25 MiB website asset.
    # Only an explicit Python export compresses the selected offline runtime.
    start = html.index('// Only the editor\'s own two fixed runtime modules are bundled.')
    end = html.index('function pythonTheoryFile(){', start)
    html = html[:start] + """async function pythonRuntime(source){
 const stream=new Blob([source]).stream().pipeThrough(new CompressionStream('deflate'));
 const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
 let data='';
 for(let i=0;i<bytes.length;i+=16384)data+=String.fromCharCode(...bytes.subarray(i,i+16384));
 return btoa(data)
}
async """ + html[end:]
    html = once(html, 'pythonRuntime[name].match(', '(await pythonRuntime(kernelSource())).match(')
    html = once(html, 'function exportPython(){', 'async function exportPython(){')
    html = once(html, 'const file=pythonTheoryFile();', 'const file=await pythonTheoryFile();')
    html = once(html, "'# Bundled ADA runtime from the editor.'",
                "'# Bundled ada.py v'+kernelVersion+' from the editor.'")

    code = (tools / 'editor_kernels.js').read_text(encoding='utf-8')
    html = once(html, "const sources={'ada.py':$('#ada-source').textContent",
                code + "\nlet sources={'ada.py':kernelSource()")
    html = once(html, "'proofOptions','Proof',[", "'proofOptions','Proof',[kernelControl(),")
    html = once(html, " $('#searchEngine').disabled=flag;",
                " if($('#proofKernel'))$('#proofKernel').disabled=flag||!!publicationKernel;\n $('#searchEngine').disabled=flag;")
    html = once(html, 'includes ada.py version 53.', 'includes ada.py versions 53, 54, 55, 57, 58, 59, 60, 61, 62, 63, 64 and 65.')
    html = once(html, 'Editor version 133. ADA 53 by', "Editor version 133. ADA '+kernelVersion+' by")
    html = once(html, 'Open or download the source files used by this editor.',
                'The ada.py download uses the kernel selected in the Proof menu.')

    html = _kernel_help(index_history(html))

    # Reject a snapshot from a different replay format even if it has the
    # same import plan. Unmarked public snapshots are v53-compatible.
    html = once(html, "        cache.import_snapshot=data.get('snapshot')",
                """        family=ada.__version__ if getattr(ada, '__version__', None) in ('55','57','58','59','60','61','62','63','64','65') else '53'
        snapshot=data.get('snapshot')
        cache.import_snapshot=(snapshot if isinstance(snapshot, dict)
                               and snapshot.get('kernel', '53')==family else None)""")
    html = once(html, "            delta['verifiedPrefix']=cache.captured_imports",
                """            delta['verifiedPrefix']=cache.captured_imports
            if family!='53':
                delta['verifiedPrefix']['kernel']=family""")

    # Keep the source/import fingerprints that identify written proofs and
    # strategy certificates. Require fresh verification across replay formats.
    html = once(html, 'function packProofs(view){', 'function packProofs(view,version=kernelVersion){')
    html = once(html, ' return packStrategies(view,packOrigins(view,{context,keys,codes,edges,seal}))',
                """ const record={context,keys,codes,edges,seal};
 if(replayKernel(version)!=='53')record.checkContext=proofCheckContext(seal,version);
 return packStrategies(view,packOrigins(view,record))""")
    marker = ' readOrigins(view,record,fresh);readStrategies(view,record);'
    html = once(html, marker, marker + """
 if(record.checkContext!==proofCheckContext(seal)){
   view.states=states.map(s=>['confirmed','invalid','dependent'].includes(s)?'review':s);
   for(const set of children)set.clear()
 }""")

    # Historical, optional Python snippets can survive edits or undo. A
    # snippet generated by the other kernel must not replace a fresh result.
    html = once(html, '{start:i+1,end,through:end,', '{kernel:kernelVersion,start:i+1,end,through:end,')
    html = once(html, 'inserted.push({start,end:result,', 'inserted.push({kernel:kernelVersion,start,end:result,')
    html = once(html, 'for(const {end,value,code} of active.insertedPython||[]){',
                "for(const {end,value,code,kernel='53'} of active.insertedPython||[]){\n"
                "   if(kernel!==kernelVersion)continue;")
    return html


def index_history(html):
    # v55 indexes the literal spellings of enclosing declarations separately
    # from all reserved tokens. Rewind both indexes with the same source line.
    html = once(html, """def _proof_indexes(arg):
    return (arg._fixed_tokens, arg._reserved_tokens, arg._name_history.literals,
            arg._abbreviations, arg._display_names)""",
                """def _proof_indexes(arg):
    indexes = (arg._fixed_tokens, arg._reserved_tokens, arg._name_history.literals,
               arg._abbreviations, arg._display_names)
    fixed = getattr(arg._fixed_tokens, 'history', None)
    return indexes if fixed is None else indexes + (fixed.literals,)


def _limit_proof_indexes(arg, sizes):
    # A provisional assertion cannot reserve names inside its own proof.
    for names, size in zip(_proof_indexes(arg), sizes):
        names.limit = size
    fixed = getattr(arg._fixed_tokens, 'history', None)
    if fixed is not None:
        fixed.starts.clear()


def _proof_histories(fields):
    return (fields['_name_history'], fields['_transcript_history'],
            getattr(fields['_fixed_tokens'], 'history', None))""")
    html = once(html, 'for history in (a._name_history,a._transcript_history):',
                'for history in _proof_histories(props):')
    html = once(html, "for history in (value['_name_history'],value['_transcript_history']):",
                'for history in _proof_histories(value):')
    html = once(html, """for names, size in zip(_proof_indexes(frame.arg), sizes):
                                names.limit = size""", '_limit_proof_indexes(frame.arg, sizes)')

    return html
