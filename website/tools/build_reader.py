#!/usr/bin/env python3
"""Extract ADA's manuscript layout and citation logic for the public web reader."""
import json
from pathlib import Path
import re

SITE = Path(__file__).resolve().parents[1]
EDITOR = SITE / "src" / "editor" / "ADA_Editor_v133.html"
ASSET = SITE / "public" / "assets" / "reader-model.js"

# Half-open ranges of top-level declarations in startADAEditor. Share the
# parser and print model directly with the release. Omit the editor view,
# settings, draft recovery, checker, Python, PDF renderer and font payloads.
RANGES = """
MathInput icon
excludedMiddle doubleNegation
stepWords proseClass
defaultLevels storeKey
localGraphChoices hadDraftAtStartup
displayKey saveDisplays
copyCover portable
headerJSON theoryFile
tabComment insertCommentTab
declarationSlots refreshNumbering
resultKind refreshImports
docMaps changedStructure
hasParent clusterItems
changingResultKind inProof
stepTags extractedStatement
displayApplications renameLink
renameToken renameApplies
renameNotation renameScope
renameSimpleUses renameOrigin
renameLiterals renameOccurrences
opensArgument proofNumbers
readingText refreshClusterItems
unfinishedLine completedText
sourceMarks rowMarks
vocabulary dollar
spelling receiveVocabulary
partsOf conclusionMenu
popupCitationKey citationChoices
firstChange metadataOnly
displayArgs displayBody
mapDisplay premiseLabel
proofDetailEdits syncMathMode
separateWitnesses DefinitionLabel
explanationFor explanationField
outputView sameSentence
localLayout localPairs
proofClaim proofState
preparedCommands completionResult
checkingPlan checkedMemory
terminatedSteps proofCommands
computedSteps writtenProofRows
coverParts openCover
graphIdentity openDependence
compactHeaders pickParent
checkLineage parentCopies
loadSnapshot extensionWorker
manuscriptSymbols pythonRuntime
pdfModel pdfFormulaImages
"""

# The Worker and reader must agree on the exact declarations of a manuscript,
# including abbreviations and proof paragraphs. Numbering here is canonical,
# independent of the cover or any display settings.
CLAIMS = r"""
  function publicationClaims(rows){
    const claims=[];
    let axioms=0;
    for(const [index,r] of rows.entries()){
      if(r.hidden||r.waiting||r.depth||r.paragraph||!r.stamp)continue;
      const kind=resultKind(r);
      if(kind==='axiom'||kind==='definition')axioms++;
      if(theoremWords.has(kind)||kind==='introduce'||kind==='conclusion'&&r.theory){
        claims.push({stamp:r.stamp,num:r.n,index});
      }
    }
    return {claims,counts:{axioms,theorems:claims.length}};
  }
"""

# The publication model has its own blank document state. Do not construct
# an EditorView or start the proof engine, even for imported extensions.
MODEL = r"""
"use strict";
async function readPublication({raw, ancestors, kernel:kernelVersion}, {EditorState, StateEffect}) {
  const store={headingLevels:[],size:16}, legacyLayout=false, lastResult=null, readingLinks={};
  let editor, active;
  /* ADA_DECLARATIONS */
  active=await decodeSource(raw);
  active.title??='';
  active.cover=copyCover(active.cover);
  active.displays=copyDisplays(active.displays);
  const styles=active.displays.textStyles;
  if(!active.displays.definitionParagraphs&&styles?.introduce?.style==='regular'&&styles.theorem?.style==='bold')
    styles.introduce.style='bold';
  active.imports=upgradeDisplayImports(active.imports);
  const incomplete=items=>items.some(r=>!r.hidden&&(unfinishedLine(r)||r.paragraph&&!r.paragraph.closed));
  let unfinished=false;
  importPayload=active.imports.map(item=>{
    const info=importData(item), {rows,...data}=info;
    unfinished||=incomplete(rows);
    importedSource.set(item.alias+'.',rows);
    addPublicCitations(item,info);
    const {source,inherited,publicationId,useBoolean}=item;
    return {...data,source,inherited,publicationId,useBoolean:!!useBoolean};
  });
  const source=EditorState.create({doc:sectionHeadings(active.source)}).doc;
  const doc=numberHeadings(expandNamingProofs(source,active.displays,active),active.displays);
  if(hasNamingHeaders(doc.toString()))active.displays.definitionParagraphs=true;
  editor={state:EditorState.create({doc})};
  const rows=structure(doc).rows, nums=displayNumbering(rows);
  const {blocks}=pdfModel();

  // Count declarations in the author's manuscript alone. Imports are
  // available to the checker but do not contribute to this edition's totals.
  const plan=checkingPlan({meta:rows});
""" + CLAIMS + r"""
  const {claims,counts}=publicationClaims(rows);
  const paragraphs=new Map();
  for(const {g,begin,checks,link} of plan.blocks){
    if(!g.attached)continue;
    // These are the same raw worker positions inspected by projectResult.
    // Include generated QEDs, subproof boundaries and the proof-of link.
    paragraphs.set(g.claim,{begin,link,closed:!!g.closed,
      unfinished:g.steps.some(s=>s.waiting&&!s.comment),
      checks:checks.filter(i=>plan.lines[i]&&!isComment(plan.lines[i]))});
  }
  for(const claim of claims){
    claim.at=plan.map[claim.index].at;
    claim.paragraph=paragraphs.get(claim.index);
  }
  // An incomplete sentence can be blank in the checker input. Keep this
  // signal even when the document contains no numbered theorem at all.
  unfinished||=incomplete(rows);
  // Match the editor's grouping of paragraph steps, explicit proofs and
  // "Proof of ... by ..." links. Keep canonical addresses for invalidation.
  const units=localLayout(rows,plan).units.map(({claim,at})=>{
    const refs=new Set();
    for(const k of at)localReferences(plan.lines[k],n=>{refs.add(n);return '@'+n});
    return {stamp:rows[claim].stamp,at,refs:[...refs]};
  });
  // Use exactly the same public numbering and paragraph order as a child
  // importing this edition. The child's chosen alias is bound on restore.
  let alias='ADAExport';
  while(importPayload.some(item=>item.alias===alias))alias+='_';
  // The first publication prepares the recorded steps after reading this
  // plan. Its exported context must use the same order as a later import.
  const keepProofOrder=claims.some(c=>c.paragraph?.checks.some(i=>/^(?:Prove|Compute|Similarly)\b/i.test(plan.lines[i])));
  const {rows:exportRows,...exportItem}=importData({alias,title:active.title,source:active.source,
    displays:active.displays,replayLines:active.proofs?.replayLines,keepProofOrder});
  Object.assign(exportItem,{source:active.source,inherited:true,useBoolean:!!active.boolean});
  const verification={lines:plan.lines,numbers:plan.numbers,imports:importPayload,boolean:!!active.boolean,claims,unfinished,units,exportItem};
  if(active.proofs?.replayLines)verification.replayLines=active.proofs.replayLines;
  return {blocks,counts,verification,cover:active.cover,title:active.title,notes:active.displays.explanations||[],external:readingLinks,
    rows:rows.map(r=>({num:r.n,stamp:r.stamp,visible:nums.stamp(r),cmd:r.cmd,name:r.name,
      depth:r.depth,line:r.line.text,cluster:r.cluster?.kind,steps:r.steps?.map(s=>s.n),
      // A single full stop can finish several steps in a compound sentence.
      // Keep exact source excerpts indexed by the checker's step order.
      fragments:r.steps?.some(s=>s.compound)?r.steps.map(s=>s.raw):undefined,
      stepLabel:r.depth&&!r.steps?stepDisplay(rows,r):undefined,stepLabels:r.steps?.map(s=>stepDisplay(rows,s))}))};
}
window.addEventListener('message',async function accept(event){
  if(event.source!==parent||event.ports.length!==1||typeof event.data?.raw!=='string')return;
  window.removeEventListener('message',accept);
  const port=event.ports[0];
  port.postMessage({kind:'reader-ready'});
  try{port.postMessage({value:await readPublication(event.data,ADAEditorModules)})}
  catch(error){port.postMessage({error:String(error.message||error)})}
  finally{port.close()}
});
"""

# These are the same targets the print model assigns to hyperlinks. Never
# infer a published edition from an alias or a title shared by other books.
LINKS = r"""
 for(const {item,n} of inherited)if(item.publicationId)
   readingLinks[n]={id:item.publicationId,stamp:''};
 for(const {prefix,n,stamp} of external.values()){
   const id=bibliography.get(prefix)?.item.publicationId;
   if(id)readingLinks[n]={id,stamp};
 }
"""

# Every request gets an opaque origin and a fresh MessagePort. No listener
# on the host window accepts responses. The manuscript crosses the port
# boundary as data only, never interpolated into HTML or JavaScript.
WRAPPER = r"""// Generated by tools/build_reader.py from the standalone ADA editor.
(() => {
  'use strict';
  const template=/* ADA_SANDBOX */;
  window.adaReadingModel=(raw,ancestors,{signal,kernel}={})=>new Promise((resolve,reject)=>{
    signal?.throwIfAborted();
    if(typeof raw!=='string')throw new TypeError('Expected an ADA manuscript.');
    const ids=Array.isArray(ancestors)?ancestors.map(id=>typeof id==='string'?id:null):[];
    const frame=document.createElement('iframe');
    frame.hidden=true;
    frame.title='ADA publication layout';
    frame.setAttribute('sandbox','allow-scripts');
    const {port1,port2}=new MessageChannel();
    const cancel=()=>done(null,'Publication check cancelled.');
    signal?.addEventListener('abort',cancel,{once:true});
    // Wait for the sandbox to start, then allow large manuscripts to finish.
    const startup=setTimeout(()=>done(null,'The publication reader could not start.'),60000);
    function done(value,error){
      clearTimeout(startup);
      signal?.removeEventListener('abort',cancel);
      port1.close();
      frame.remove();
      if(value)resolve(value);
      else reject(new Error(error||'Could not prepare the publication.'));
    }
    port1.onmessage=({data})=>{
      if(data.kind==='reader-ready'){clearTimeout(startup);return}
      done(data.value,data.error);
    };
    port1.onmessageerror=()=>done();
    frame.onerror=()=>done();
    frame.addEventListener('load',()=>{
      // A sandboxed local document also has an opaque origin. Transfer to
      // this exact child window and receive only from its private port.
      frame.contentWindow.postMessage({raw,ancestors:ids,kernel},'*',[port2]);
    },{once:true});
    frame.srcdoc=template;
    document.body.append(frame);
  });
})();
"""


def script(html, marker):
    offset = html.index(marker)
    return html[offset:html.index("</script>", offset) + len("</script>")]


def once(source, old, new):
    if source.count(old) != 1:
        raise ValueError(f"Reader build expected one occurrence of {old!r}")
    return source.replace(old, new)


def editor_ranges(html, ranges):
    src = script(html, '<script id="editor-source">')
    offsets = {}
    for m in re.finditer(r"^(?:async )?(?:function\*?|const|let|class) (\w+)\b", src, re.M):
        offsets.setdefault(m[1], []).append(m.start())
    parts = []
    for line in ranges.strip().splitlines():
        start, end = line.split()
        a, = offsets[start]
        b, = offsets[end]
        if a >= b:
            raise ValueError(f"Unexpected order in reader source for {line}")
        parts.append(src[a:b])
    return "\n".join(parts)


def import_references(code):
    """Keep a paragraph's own citations valid when moving its proof before the claim."""
    marker = ' const layout=localLayout(rows,plan),order=lines.map((_,i)=>i);'
    code = once(code, marker, marker + '\n const proofNumbers=new Map();')
    marker = "   numbers[begin]=g.number+'.0.0';"
    code = once(code, marker, marker + '\n   proofNumbers.set(String(g.number),numbers[begin]);')
    marker = ' return {lines,numbers,proofs:proofGroups(layout,order)}'
    return once(code, marker, """ // The import gives attached proof headings private, dotted addresses.
 // References within this theory still denote those exact arguments, not
 // their possibly differently parameterised statements. Never export an alias.
 if(proofNumbers.size)for(const [i,line] of lines.entries()){
   if(!line.includes('@')||isComment(line))continue;
   lines[i]=localReferences(line,n=>'@'+(proofNumbers.get(n)??n))
 }
""" + marker)


def declarations(html, verification=False):
    # The print formatter and the Fitch margin use the same local paths.
    # Install them only on the reader copy, leaving the checker source alone.
    from editor_step_print import step_print
    from step_numbers import install_step_numbers
    # A literal designation such as (Assumption 2) must reach the same
    # earlier statement in the editor, verification reader and public page.
    html = install_step_numbers(html, once)
    html = step_print(html, once, verification=verification)
    from argument_regulations import install as argument_regulations
    html = argument_regulations(html, once)
    if verification:
        # The checker reads the input grammar without loading any presentation rules.
        point = " const result={enabled:data.enabled,templateSyntax:'latex',entries};"
        html = once(html, point, point+"""
 if(data.writer==='leo'){
   result.writer='leo';
   if(Array.isArray(data.commandProofs))result.commandProofs=data.commandProofs
 }""")
    else:
        from argument_display import install as argument_display
        html = argument_display(html, once)
    from conjunction_plan import manuscript
    code = manuscript(import_references(editor_ranges(html, RANGES)))
    # The Library resolves every inherited snapshot in dependency order.
    # Its edition IDs supersede any ID in the uploaded file.
    code = once(code, "return checkLineage(data.map(d=>{", "return checkLineage(data.map((d,index)=>{")
    code = once(code, "const id=d.publicationId;", "const id=ancestors[index]??d.publicationId;")
    marker = "if(forPDF)return {lines,cover,title,pdfEquations,needed,generated,plates,localPlates,headingLabels};"
    code = once(code, marker, LINKS + marker)
    # Another publication can cite a statement even if nothing inside
    # this document links to it. Keep all corresponding web destinations.
    code = once(code, r"if(needed.has(id)||!/^[\d.]+$/.test(id))runs.push({dest:id})",
                "runs.push({dest:id})")
    if re.search(r"\b(?:localStorage|sessionStorage|indexedDB|fetch|eval|Worker|EditorView)\b", code):
        raise ValueError("Review dependencies of the reader before shipping this version")
    return code


def build_formulas(html, output_path):
    """Reuse the editor's bounded diagram renderer without changing checker inputs."""
    from editor_xy import apply_xy

    start = html.index("function diagramRead(s,i){")
    end = html.index("// A long conjunction of parenthesised clauses", start)
    formulas = apply_xy(html[start:end], once)
    notebook = Path(__file__).with_name("notebook_tex.js").read_text(encoding="utf-8")
    helpers = notebook[:notebook.index("function nbTeXLine(")] + notebook[notebook.index("function nbPreviewMacros("):]
    script = r"""// Generated by tools/build_reader.py. Share display code only with the editor.
'use strict';
(()=>{const el=(type,name,text)=>{let tag=document.createElement(type);if(name)tag.className=name;if(text!=null)tag.textContent=text;return tag};
const clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
""" + formulas + r"""function plainDisplayMath(tex,displayMode=false) {
  const span = document.createElement('span');
  window.katex.render(tex, span, {
    displayMode,throwOnError: true, strict: 'ignore', maxExpand: 500, maxSize: 6,
    trust: () => { throw Error('Links, images and HTML are unavailable in display templates.'); }
  });
  return span;
}

""" + helpers + r"""
window.adaFormula=displayMath;
window.adaPreviewManuscript=raw=>{
  const lines=raw.replace(/\r\n?/g,'\n').split('\n');
  const macros=nbPreviewMacros(lines.filter(text=>text.startsWith('// @latex ')).map(text=>({line:{text}})));
  // Even multiline content and expanded macro bodies become one comment.
  return lines.map(line=>{
    const source=nbTeXSource(line);
    if(source==null||source.length>16384)return line;
    const preview=nbTeXPreview(source,macros);
    return preview?'\t'+preview.replace(/[\r\n]+/g,' '):line
  }).join('\n')
};
})();
"""
    Path(output_path).write_text(script, encoding="utf-8")


def build(editor_path=EDITOR, output_path=ASSET):
    html = Path(editor_path).read_text(encoding="utf-8")
    if Path(output_path).resolve() == ASSET.resolve():
        build_formulas(html, ASSET.with_name("formulas.js"))
        # The verification reader is part of every published kernel's
        # fingerprint. Build the wiki display from the same code separately.
        from logic_convention import install
        write_reader(install(html, once), ASSET.with_name('reader-display.js'),
                     once(WRAPPER, 'window.adaReadingModel=', 'window.adaDisplayModel='))
    write_reader(html, output_path, WRAPPER)


def write_reader(html, output_path, wrapper):
    body = once(MODEL, "/* ADA_DECLARATIONS */", declarations(html, verification=wrapper == WRAPPER))
    sandbox = "\n".join([
        '<!doctype html><meta charset="utf-8">',
        '''<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">''',
        "<body>",
        script(html, '<script type="text/plain" id="katex-license">'),
        script(html, '<script id="licenses"').replace(' and ADA_Boolean.', '.'),
        script(html, '<script id="katex-js">'),
        script(html, '<script>var ADAEditorModules='),
        "<script>" + body + "</script>",
    ])
    data = json.dumps(sandbox, ensure_ascii=False).replace("<", r"\u003c")
    Path(output_path).write_text(once(wrapper, "/* ADA_SANDBOX */", data), encoding="utf-8")


if __name__ == "__main__":
    build()
