#!/usr/bin/env python3
"""Bundle the standalone editor's offline checker for the public reader."""
import json
from pathlib import Path
from check_editions import KERNELS
from core_runtime import core_runtime


SITE = Path(__file__).resolve().parents[1]
EDITOR = SITE / "src" / "editor" / "ADA_Editor_v133.html"
ASSET = SITE / "public" / "assets" / "publication-checker.js"


# The worker accepts only the reader's verification plan. Its two engine
# requests are constructed here so manuscript data cannot supply runtime
# files, Python extensions, remembered recipes or editor session handles.
VERIFY = r"""
self.onmessage=async ({data})=>{
  self.onmessage=null;
  try{
    const {plan,contexts,produceContext}=data;
    const {lines,numbers,boolean,imports=[],claims,unfinished,units=[],exportItem}=plan;
    if(!Array.isArray(claims)||!Array.isArray(imports)||
       !Array.isArray(lines)||!Array.isArray(numbers)||lines.length!==numbers.length)
      throw Error('Invalid publication plan.');
    if(boolean||imports.some(item=>item.useBoolean))throw Error('This edition requires a retired add-on.');
    if(imports.some(item=>item.python))
      throw Error('Python extensions cannot be checked in the public reader.');
    const owners=new Map(),groups=new Map();
    for(const group of units)if(group.stamp){
      groups.set(group.stamp,group);
      for(const k of group.at)owners.set(String(numbers[k]),group.stamp);
    }
    const proofGroups=claims.map(({stamp,at,paragraph:p})=>
      [groups.get(stamp)?.at||[at],!p||p.closed&&!p.unfinished]);
    const publicInput=({alias,title,lines,numbers,names,labels,branch})=>({alias,title,lines,numbers,names,labels,branch});
    const request={id:'publication',lines,numbers,boolean:!!boolean,seconds:0,expand:false,proofGroups,contexts,
      importProofs:imports.map(item=>item.proofs||[]),
      imports:imports.map(publicInput)};
    let response;
    const check=createADAEngine(message=>{
      if(message.kind==='proof-progress'||message.kind==='context-progress')self.postMessage(message);
      else response=message;
    });
    await check(/* ADA_RUNTIME */);
    if(response?.kind!=='ready')throw Error('The ADA proof checker could not start.');
    await check(request);
    const raw=response?.rows;
    if(response?.importError)throw Error('An inherited theory could not be verified.');
    if(response?.kind!=='result'||!Array.isArray(raw)||raw.length!==lines.length)
      throw Error('The publication could not be checked.');
    // Match projectResult's proof boundaries, including generated subproofs
    // and the final link between each paragraph and the theorem it proves.
    const stamps=[],verdicts={},prerequisites={};
    // Include direct citations and premises used by the strict checker,
    // even when a proof did not explicitly cite those premises.
    for(const [stamp,group] of groups){
      const parents=new Set();
      function add(n){
        const input=owners.get(String(n));
        if(input&&input!==stamp)parents.add(input);
      }
      group.refs.forEach(add);
      for(const k of group.at){
        const row=raw[k];
        row.uses?.forEach(add);
        row.dependencies?.forEach(add);
        if(row.proofOrigin)add(row.proofOrigin.slice(1));
        if(row.provedBy)add(row.provedBy.slice(1));
      }
      prerequisites[stamp]=[...parents];
    }
    function accepted(r){
      if(verifiedResult(r))return true;
      if(!r||r.pending||r.provisional||r.dependencies?.length)return false;
      return r.status==='idle'&&(r.kind==='blank'||r.kind==='comment')||
             r.status==='note'&&(r.kind==='conjecture'||r.kind==='goal');
    }
    for(const {stamp,at,paragraph:p} of claims){
      const parts=(groups.get(stamp)?.at||[at]).map(k=>raw[k]);
      const established=verifiedResult(raw[at])&&parts.every(accepted)&&(!p||
        (p.closed&&!p.unfinished&&verifiedResult(raw[p.begin])&&verifiedResult(raw[p.link])&&
         p.checks.every(i=>raw[i]?.status==='note'||verifiedResult(raw[i]))));
      if(established){
        stamps.push(stamp);
        verdicts[stamp]='confirmed';
      }else{
        // An unproved step inside this very proof makes it invalid. Only a
        // dependency on another claim warrants the editor's waiting badge.
        const dependent=parts.some(r=>r.dependencies?.some(n=>
          owners.has(String(n))&&owners.get(String(n))!==stamp));
        const missing=p&&!p.closed||p?.unfinished||parts.some(r=>r.status==='open'||r.status==='miss')||
          (!p&&raw[at]?.pending&&parts.length===1);
        verdicts[stamp]=missing?'missing':dependent?'dependent':'invalid';
      }
    }
    // A partial historical check still supplies individual results. For a
    // new publication also require all other commands to have succeeded.
    const complete=unfinished===false&&stamps.length===claims.length&&
      raw.some(r=>r.kind==='theory')&&raw.every(accepted);
    const reusedImports=response.reusedImports||0;
    const report={confirmed:stamps.length,stamps,complete,verdicts,prerequisites,reusedImports};
"""

WORKER = VERIFY + r"""    let context=null;
    if(complete&&produceContext&&exportItem&&!exportItem.python&&!imports.some(i=>i.branch)){
      self.postMessage({kind:'preparing-context',report});
      await check({imports:request.imports,boolean:!!boolean,
        exportItem:{...publicInput(exportItem),proofs:exportItem.proofs||[]}});
      if(response?.kind==='context')context=response.context;
    }
    self.postMessage({...report,context});
  }catch(error){
    self.postMessage({error:error.message||'The publication could not be checked.'});
  }
};
"""

WRAPPER = r"""// Generated by tools/build_checker.py from the standalone ADA editor.
(() => {
  'use strict';
  const script=new Blob([/* ADA_WORKER */],{type:'text/javascript'});
  window.adaCheckEdition=(plan,{signal,onProgress,onPrepare,produceContext=false,deferContext=false,contexts=[]}={})=>new Promise((resolve,reject)=>{
    const url=URL.createObjectURL(script);
    let worker,timer,finishContext;
    // A large theory can take several minutes while still making progress.
    // Keep the timeout for a stalled worker, including during finalization.
    function resetTimer(){
      clearTimeout(timer);
      timer=setTimeout(()=>done(null,'The proof check timed out.'),180000);
    }
    const cancel=()=>done(null,'Publication check cancelled.');
    function done(result,error){
      signal?.removeEventListener('abort',cancel);
      clearTimeout(timer);
      worker?.terminate();
      URL.revokeObjectURL(url);
      if(finishContext)finishContext(result?.context||null);
      else if(error)reject(new Error(error));
      else resolve(result);
    }
    resetTimer();
    try{
      if(signal?.aborted)return cancel();
      signal?.addEventListener('abort',cancel,{once:true});
      worker=new Worker(url);
      worker.onmessage=({data})=>{
        if(data.kind==='preparing-context'){
          resetTimer();
          onPrepare?.();
          // Publication needs only the final strict verdict. Make the
          // reusable import representation in this isolated worker while
          // the browser saves that verdict. Offline certification waits
          // for both before writing anything to the shared Lab database.
          if(deferContext){
            signal?.removeEventListener('abort',cancel);
            const contextReady=new Promise(finish=>{finishContext=finish});
            resolve({...data.report,contextReady});
          }
          return;
        }
        if(data.kind==='context-progress'){resetTimer();return}
        if(data.kind==='proof-progress'){
          if(signal?.aborted)return;
          resetTimer();
          onProgress?.(data);
          return;
        }
        done(data,data.error);
      };
      worker.onmessageerror=()=>done(null,'Could not read the proof check result.');
      worker.onerror=event=>{
        event.preventDefault();
        done(null,'The browser could not run the ADA proof checker.');
      };
      worker.postMessage({plan,contexts,produceContext});
    }catch(error){done(null,error.message||'The proof checker is unavailable.')}
  });
})();
"""


def engine_parts(editor_path, kernel="53"):
    html = Path(editor_path).read_text(encoding="utf-8")
    if '<script id="search-source"' in html or 'from ada_search import' in html:
        raise ValueError("Build verification from the standalone source, never the interactive search bundle.")

    html = core_runtime(html)
    if kernel not in KERNELS:
        raise ValueError("Unsupported publication kernel")
    if kernel in ('55', '57'):
        # Share only parsing and binding support with the interactive editor.
        # Never import its search module, caches, or draft verdicts.
        from editor_fresh_names import apply
        from editor_kernels import index_history
        html = index_history(apply(html, include_v57=kernel == '57'))

    def script(name):
        marker = f'<script id="{name}"'
        if html.count(marker) != 1:
            raise ValueError(f"Expected one {name!r} script in the standalone editor")
        start = html.index(">", html.index(marker)) + 1
        return html[start:html.index("</script>", start)]

    engine = script("worker")
    if "function createADAEngine(emit)" not in engine:
        raise ValueError("Check the editor's worker entry point")
    start = html.index("function verifiedResult(r){")
    verified = html[start:html.index("\n}", start) + 2]
    runtime = {"packed": script("packed"), "sources": {
        "ada.py": script("ada-source"),
        "ada_editor_engine.py": script("language-source"),
    }}
    if kernel != '53':
        path = SITE / 'src/editor' / f'ada_v{kernel}.py'
        source = path.read_text(encoding='utf-8')
        if f'__version__ = "{kernel}"' not in source.splitlines():
            raise ValueError(f'Unexpected kernel in {path.name}')
        compile(source, path.name, 'exec')
        runtime['sources']['ada.py'] = source
    return engine + "\n" + verified, runtime, script("licenses")


def write_asset(output_path, asset, licenses):
    asset += "\n/*\n" + licenses.replace("*/", "* /") + "\n*/\n"
    if len(asset.encode("utf-8")) > 25_000_000:
        raise ValueError("The public proof checker exceeds the single-asset size limit")
    Path(output_path).write_text(asset, encoding="utf-8")


def build(editor_path, output_path):
    engine, runtime, licenses = engine_parts(editor_path)
    worker = engine + WORKER.replace("/* ADA_RUNTIME */", json.dumps(runtime))
    asset = WRAPPER.replace("/* ADA_WORKER */", json.dumps(worker))
    write_asset(output_path, asset, licenses)


if __name__ == "__main__":
    build(EDITOR, ASSET)
