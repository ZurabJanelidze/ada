"""Create a single ADA Local HTML application. No site build or deployment."""
import argparse
from pathlib import Path
import os
import tempfile

from build_reader import once
from build_search_editor import render
import local_mapper
import local_documentation
import local_tex

HERE = Path(__file__).resolve().parent
DEFAULT = HERE.parents[1] / 'ADA_Local.html'


def read(name):
    return (HERE / name).read_text(encoding='utf-8')


def local_actions():
    archive = read('../worker/zip.mjs')
    records = archive[archive.index('async function compress('):archive.index('export async function makeZip(')]
    records = once(records, 'bytes.set(encoder.encode(name),start);', 'bytes.set(name,start);')
    records = once(records, 'view.setUint16(base,20,true);',
                   'view.setUint16(base,20,true);view.setUint16(base+2,0x800,true);')
    return once(read('local_workspace.js'), '/* ZIP_RECORDS */', records)


def extend_theory(html):
    """Use the existing extension compiler and preview with local inputs only."""
    compiler = once(read('../worker/extend.mjs'), 'export const ADAExtend', 'const ADAExtend')
    picker = read('editor_extend_ui.js')
    start = picker.index(" const picker=el(")
    end = picker.index(' async function load(p,selected)')
    picker = picker[:start] + """
 const picker=el('div','extendPicker'),warning=el('p','importError');
 const file=el('input');file.type='file';file.accept='.ada';file.hidden=true;
 const local=button('Open .ada file…','folder-open',()=>{file.value='';file.click()},'primary');
 const foot=el('div','importFoot');
 foot.append(button('Cancel',null,closeDialog),local);
 picker.append(el('p','','Turn a self-contained theory into Theorem '+number+
   '. Its formulators become variables and its axioms become assumptions. Review the theorem before inserting it.'),warning,file,foot);
 panel.append(picker);local.focus();
 let busy=false;
 function lock(value){busy=local.disabled=value}
 file.onchange=()=>{if(file.files.length)load(null,file.files[0])};
""" + picker[end:]
    picker = once(picker, "const entry=p?await edition(p):null;", "const entry=null;")
    picker = once(picker, 'search.focus()', 'local.focus()')
    picker = once(picker, "const title=entry?[entry.title,editionLabel(entry),entry.author].join(' · '):", 'const title=')
    start = picker.index('       if(entry&&(await edition(entry))')
    end = picker.index('       if(!present()||!page.isConnected)', start)
    picker = picker[:start] + picker[end:]
    css = read('editor_library.css')
    styles = css[css.index('.extendPanel{'):css.index('.extendPanel .editionList')]
    styles += css[css.index('.extendPanel .importFoot'):css.index('}',css.index('#body .extendPreview'))+1]
    html = once(html, '</head>', '<style data-editor-only>'+styles+'</style>\n</head>')
    anchor = "$('#file').onclick=()=>menu($('#file'),["
    html = once(html, anchor, compiler + '\n' + picker + '\n' + anchor)
    return once(html, " ['Inherit theory…','layers',openInherited,'.ada'],",
                """ ['Inherit theory…','layers',openInherited,'.ada'],
 ['Extend a theory…','file-plus',openExtendTheory],""")


def workspace(html):
    html = once(html, '<title>[ADA] · Proof editor · Leo, Anna, Cole, Lisa, Jake, Iris and Tess</title>',
                '<title>ADA Local · Proof editor</title>')
    html = once(html, "document.title=(title||'Untitled')+' · ADA'",
                "document.title=(title||'Untitled')+' · ADA Local'")
    html = once(html, '</head>', '<style data-editor-only>\n' + read('local_workspace.css') + '</style>\n</head>')
    html = once(html, 'load(active,true);\n}</script>', local_actions() + '\nload(active,true);\n}</script>')
    html = once(html, '''   const records=workspaceRecords.get(active);
   if(records)void restoreWorkspaceProofs(active,records,kernelVersion).catch(()=>{});''', '')
    # A new statement has no previous verdict to invalidate.
    html = once(html, ' invalidateProofs(view,changed);\n projectDisplayStatus(base,view,diff);',
                """ invalidateProofs(view,changed);
 for(const u of layout.units)if(!matches.has(u.index))view.states[u.index]=proofState(layout.meta[u.claim]);
 projectDisplayStatus(base,view,diff);""")
    html = once(html, "verdict:layout.meta[j].proofBadge?{state:'unchecked',message:'Check the edited proof.'}:undefined",
                """verdict:layout.meta[j].proofBadge?{state:proofState(layout.meta[j]),message:'Check the edited proof.'}:undefined""")
    html = once(html, '<meta charset="utf-8">', """<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: data:; worker-src blob:; connect-src blob: data:; style-src 'unsafe-inline' data: blob:; img-src data: blob:; font-src data: blob:; frame-src 'self' file: blob:; media-src data: blob:; form-action 'none'; base-uri 'none'">""")
    html = once(html, 'const examples=[', r"""const examples=[
 {title:'Transitivity',desc:'Use Find proof to derive the last statement from the three axioms.',
 source:'Theory 1 (Transitivity).\nFormulators 1.1. R(,), a, b, c.\nAxiom 1.2 (Transitivity). For any x, y, z, if R(x,y) and R(y,z) then R(x,z).\nAxiom 1.3. R(a,b).\nAxiom 1.4. R(b,c).\nTheorem 1.5. R(a,c).'},""")
    # All other editor declarations remain synchronous after the initial read.
    html = once(html, '"use strict";function startADAEditor(', '"use strict";async function startADAEditor(')
    html = once(html, 'try{startADAEditor(ADAEditorModules)}catch(error){',
                'startADAEditor(ADAEditorModules).catch(error=>{')
    html = once(html, ' throw error\n}</script>', ' throw error\n})</script>')
    html = once(html, "const storeKey='ada-proof-editor-v1',historyKey=storeKey+'-revisions';",
                read('local_drafts.js'))
    html = once(html, 'function readDraftStore(){', '''function readDraftStore(){
 if(draftDB)return localCopy;''')
    html = once(html, 'const s=readDraftStore();if(s)store=s', 'const s=readDraftStore();if(s)store={...s,docs:s.docs.slice()}')
    # Only a new, blank Notebook gets the on-request proof controls.
    # Files opened from disk and drafts retain their saved writer settings.
    html = once(html, 'function newEditorDocument(){\n load({});',
                """function newEditorDocument(){
 load(languageMode==='notebook'?{displays:{enabled:true,entries:[],templateSyntax:'latex',
   groupedConjunction:true,writer:'leo'}}:{});""")
    html = once(html, 'active=existing?data:makeDoc(data);',
                'active=existing?(localCopy?.docs.includes(data)?structuredClone(data):data):makeDoc(data);')
    html = once(html, 'function storeDrafts(data){', '''function storeDrafts(data,removed){
 if(draftDB)return commitLocalDraft(data,removed);''')
    html = once(html, '    storeDrafts(data);', '    storeDrafts(data,removed);')
    html = once(html, 'function checkpoint(doc){', 'function checkpoint(doc){\n checkpointEpoch++;')
    html = once(html, 'try{window.sessionStorage.removeItem(checkpointKey)}',
                'if(!draftDB)try{window.sessionStorage.removeItem(checkpointKey)}')
    html = once(html, "pendingSave?'Editing…':target?", "pendingSave?'Editing…':draftWrites?'Saving draft…':target?")
    html = once(html, 'if(unsyncedDocs.size||savingFiles.size||pendingPolish())',
                'if(draftWrites||unsyncedDocs.size||savingFiles.size||pendingPolish())')
    html = once(html, "function openDrafts(){\n flushDraft();",
                "async function openDrafts(){\n flushDraft();\n await refreshDrafts();")
    html = once(html, 'These drafts are kept in this browser. Check the first and last lines if titles repeat. Use Download to keep a separate .ada file.',
                'Drafts are stored in this browser for this copy of ADA Local. Download a separate .ada file before moving the app or clearing browser data.')
    html = once(html, ' body.append(intro,search,results);', ''' const bar=el('div','localDraftTools');
 const backup=button('Back up all drafts','download',()=>downloadAllDrafts(current,backup));
 backup.id='backupDrafts';backup.title='Download a ZIP with one .ada file per current draft';
 bar.append(search,backup);
 body.append(intro,bar,results);''')
    html = once(html, '   wrap.append(btn,dl);', r'''   wrap.append(btn);
   if(!current&&!old&&/^\s*Theory\b/im.test(d.source)){
     const use=button('Inherit','layers',()=>inheritLocalDraft(d),'inheritDraft');
     use.title='Inherit a copy of '+d.title+' in the current manuscript';
     wrap.append(use)
   }
   wrap.append(dl);''')
    return html


def inheritance(html):
    # Reuse the Lab's removal logic and keep the dialog open for multiple
    # removals. Replace only the server catalogue and edition picker.
    ui = read('editor_library.js')
    part = ui[ui.index('function inheritedRemoval('):ui.index('function clearEditionBadge(')]
    part = once(part, 'const owner=active,catalogue=offlineLibrary?null:publishedEditions(undefined,true);',
                'const owner=active;')
    part = once(part, "button('Change edition','layers'", "button('Reload','folder-open'")
    part = once(part, 'if(items.length)inheritedBadges(desk,items,catalogue);', '')
    part = once(part, 'Removing a theory also removes its prerequisites',
                'Saved files include a copy of each inherited theory. Removing a theory also removes its prerequisites')
    html = html[:html.index('function openInherited(){')] + part + html[html.index("$('#inheritFile').onchange="):]
    marker = '     item.parents=[...new Set(d.parents||[])];'
    html = once(html, marker, marker + """
     if(d.boundAncestors!==undefined){
       if(!Array.isArray(d.boundAncestors)||d.boundAncestors.length!==item.parents.length||
          !d.boundAncestors.every(id=>typeof id==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(id)))
         throw Error('Invalid published prerequisite list.');
       item.boundAncestors=d.boundAncestors.slice()
     }""")
    # Compare on-disk bytes (including the optional local analysis) for
    # external changes, and only manuscript bytes for the editor dirtiness.
    html = once(html, 'let expected=previous?.text;', 'let expected=previous?.written;')
    html = once(html, 'fileTargets.set(id,{handle,text,details:', 'fileTargets.set(id,{handle,text,written,details:')
    html = once(html, 'expected=text;copy=job.next;', 'expected=written;copy=job.next;')
    html = once(html, 'fileTargets.set(active.id,{handle,text:raw,details:', r'''const text=raw.replace(/^\/\/ @imports (.*)\n/,(line,json)=>{
      const header=JSON.parse(json);
      if(!header.analysis)return line;
      delete header.analysis;
      return '// @imports '+headerJSON(header)+'\n'
    });
    fileTargets.set(active.id,{handle,text,written:raw,details:''')
    return html


def build(output):
    page = extend_theory(workspace(render(local=True)))
    page = local_tex.install(inheritance(page))
    page = local_documentation.install(page)
    page = local_mapper.install(page)
    if output.suffix.lower() != '.html':
        raise ValueError('Choose a .html output.')
    if output.exists() and 'id="localManual"' not in output.read_text(encoding='utf-8'):
        raise ValueError('Use a new file or an existing ADA Local build.')
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=output.parent, delete=False) as out:
        out.write(page)
    os.replace(out.name, output)
    print(f'{output} · {output.stat().st_size:,} bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', nargs='?', type=Path, default=DEFAULT)
    build(parser.parse_args().output)
