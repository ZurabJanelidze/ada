"""Retain display verdicts and replay candidates for unchanged editor proofs."""
from pathlib import Path

from build_reader import once


# Extend the editor's strict dependency trace. Keep imported signatures in a
# shared lookup instead of copying a library of thousands of premises into
# every subargument. A duplicate is treated conservatively as a possible use.
_SUPPORT = '''
class _PublicDependencies(_Dependencies):
    class _Scope(_Dependencies._Scope):
        def __init__(self, parent, fixed):
            super().__init__(parent, fixed)
            self.inherited = parent.inherited if parent else {}

        def required(self, value):
            used = super().required(value)
            if self.inherited:
                for component in ada.components(value):
                    if component:
                        key = self.inherited.get(ada._proof_signature(component, self.fixed))
                        if key:
                            used.add(key)
            return used

        def visible(self):
            used = super().visible()
            if self.inherited:
                used.add('@?')
            return used


def _inherited_support(run, imported, arg):
    # A sibling's unconditional facts are private to the sibling. Its
    # extracted statements are registered by the section dependency trace.
    sibling = getattr(arg, '_section_source', None)
    if sibling is not None or not hasattr(run, '_support'):
        sources = {}
        base = sibling._parent if sibling is not None else run.base
        if base is not None:
            for key, value in imported.items():
                if isinstance(value, _Note) or (sibling is not None and key.startswith(sibling._section_alias + '.')):
                    continue
                for part in ada.components(value):
                    if part and not ada._isDeclarationToken(part):
                        signature = ada._proof_signature(part, base._fixed_tokens)
                        sources.setdefault(signature, '@' + key)
        if sibling is not None:
            return sources
        run._support = sources
    return run._support


'''


def install(html, *, standalone=False):
    marker = "def _public_support(run, numbers, rows):"
    html = once(html, marker, _SUPPORT + marker.replace('rows):', 'rows, imported):'))
    html = once(html, "            _public_support(run, numbers, rows)",
                "            _public_support(run, numbers, rows, options['imported'])")
    html = once(html, "    trace = _Dependencies()\n    claims, children = {}, {}",
                "    trace = _PublicDependencies()\n    claims, children = {}, {}")
    marker = '            trace.blocks[arg] = trace._Scope(trace.blocks.get(parent), fixed)'
    html = once(html, marker, marker + """
            if parent is None:
                trace.blocks[arg].inherited = _inherited_support(run, imported, arg)""")
    html = once(html, "            if cached is None and (scope.facts or scope.names):",
                "            if cached is None and (scope.facts or scope.names or scope.inherited):")
    html = once(html, """            cached = step.public_inputs = trace._order(used - producers)
        for j in (source, index, *targets):
            rows[j]['uses'] = cached[:]""",
                """            step.inherited_inputs = sorted(key[1:] for key in used if key.startswith('@'))
            cached = step.public_inputs = trace._order(key for key in used - producers if not key.startswith('@'))
        for j in (source, index, *targets):
            rows[j]['uses'] = cached[:]
            rows[j]['inheritedUses'] = step.inherited_inputs""")

    marker = 'function packProofs(view,version=kernelVersion){'
    js = Path(__file__).with_suffix('.js').read_text(encoding='utf-8')
    html = once(html, marker, js + '\n' + marker)
    html = once(html, ' return packStrategies(view,packOrigins(view,record))',
                ' return packDisplayStatus(view,packStrategies(view,packOrigins(view,record)))')
    html = once(html, ' return {layout,context:proofContext(),states:',
                ' return {layout,context:proofContext(),declarations:inheritedDeclarations(),independent:new Set(),states:')
    html = once(html, ' const view={layout,context:base.context,states:[],children:',
                ' const view={layout,context:base.context,declarations:base.declarations,independent:new Set(),states:[],children:')
    start = html.index(' if(context!==view.context||keys.length!==states.length){')
    end = html.index(' readOrigins(view,record,fresh);readStrategies(view,record);', start)
    html = html[:start] + """ const fresh=proofKeys(layout);
 restoreDisplayStatus(view,record,fresh);
""" + html[end:]
    html = once(html, '   for(const set of children)set.clear()\n }\n return view',
                '   view.independent.clear();view.suspended?.clear();\n   for(const set of children)set.clear()\n }\n return view')
    # A change to a statement invalidates its uses. A proof-only change
    # suspends those uses while the same statement awaits confirmation.
    html = once(html, 'const diff=compareLocal(base.layout,layout),{matches,statements,proofs,removed}=diff;',
                'const diff=draftComparison(base,layout),{matches,statements,proofs,removed}=diff;')
    html = once(html, 'const next=new Map(),changed=new Set([...statements,...proofs]);',
                'const next=new Map(),changed=new Set(statements);')
    html = once(html, '   if(proofBoundaryChanged(a,b))changed.add(i)',
                """   if(base.suspended?.has(prior))(view.suspended??=new Set()).add(i);
   if(proofBoundaryChanged(a,b))proofs.add(i)""")
    start = html.index(' // The seal includes physical command addresses.')
    end = html.index(' projectOrigins(base,view,diff);', start)
    html = html[:start] + """ invalidateProofs(view,changed);
 projectDisplayStatus(base,view,diff);
""" + html[end:]
    html = once(html, """     const view=newProofView(layout);
     view.states=view.states.map(s=>s?'review':'');
     if(proofRecord.doc===doc)inheritOrigins(proofRecord.view,view);
     setProofView(view)""",
                """     const prior=proofRecord.view,view=projectProofView(prior,layout);
     view.context=proofContext();view.declarations=inheritedDeclarations();
     if(prior.context!==view.context)reviewInheritedUses(view,prior.declarations);
     if(proofRecord.doc===doc)inheritOrigins(prior,view);
     setProofView(view)""")
    # An ordinary result may be a prefix. Only the selected proofs have new
    # observations. Keep the checked operations of deferred units separately.
    html = once(html, ' keepDeferredStatuses(base,view);',
                ' keepDeferredStatuses(base,view);\n recordDisplayStatus(base,view);')
    html = once(html, ' if(data&&active.proofs?.replayLines&&data.seal===active.proofs.seal&&',
                ' if(data&&!view.replayLines&&active.proofs?.replayLines&&data.seal===active.proofs.seal&&')
    html = once(html, ' if(data&&view.replayLines)data.replayLines=view.replayLines;',
                ''' if(data&&view.replayLines&&headerJSON({...data,replayLines:view.replayLines}).length<=2000000)
   data.replayLines=view.replayLines;''')
    if not standalone:
        marker = ' if(!stats.prerequisites)for(let i=1;i<layout.units.length;i++)view.children[i-1].add(i);'
        html = once(html, marker, marker + '\n preservePublicationStatus(view,stats);')
    return html
