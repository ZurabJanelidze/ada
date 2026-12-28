// Split previews use the same isolated, search-free checker and Python
// serializer as publication. A proposed edition cannot supply executable code.
(() => {
  'use strict';
  const base=new URL('.',document.currentScript.src);
  const loaded=new Map();
  const kernels=['53','54','55','57','58','59','60'];
  const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
    b=>b.toString(16).padStart(2,'0')).join('');

  async function runScript(url,signal){
    signal.throwIfAborted();
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      const finish=error=>{
        signal.removeEventListener('abort',cancel);
        script.onload=script.onerror=null;
        script.remove();
        if(error)reject(error);
        else resolve();
      };
      const cancel=()=>finish(signal.reason);
      signal.addEventListener('abort',cancel,{once:true});
      script.onload=()=>finish();
      script.onerror=()=>finish(Error('Could not load the split publication checker. Please try again.'));
      script.src=url;
      document.head.append(script);
    });
  }

  async function loadChecker(kernel,version,cancel){
    const signal=AbortSignal.any([cancel,AbortSignal.timeout(90000)]);
    const entry=kernel==='53'?'adaCheckPythonEdition':'adaCheckPythonEditionV'+kernel;
    const asset=kernel==='53'?'python-export':'python-export-v'+kernel;
    const url=name=>new URL(name+'.js?v='+version,base);
    if(base.protocol==='file:'){
      // Offline tests have no fetch access to file URLs.
      await runScript(url(asset),signal);
    }else{
      const bytes=async name=>{
        const res=await fetch(url(name),{mode:'same-origin',redirect:'error',credentials:'omit',signal});
        if(!res.ok)throw Error('Could not download the ada.py v'+kernel+' publication checker.');
        return res.arrayBuffer();
      };
      const pair=await Promise.all([bytes('reader-model'),bytes(asset)]);
      // As in tools/check_editions.py, the release ID covers reader + worker
      // in that order. The original v53 ID predates the Python serializer,
      // so pin its reader + exporter pair separately.
      const expected=kernel==='53'?'85a2688051033f76ce2a6100b81f3b987a69c9c42a605e9ee9f60996bd6b3970':version;
      const script=new Blob(pair,{type:'text/javascript'});
      if(await hash(await script.arrayBuffer())!==expected)
        throw Error('The ada.py v'+kernel+' checker changed. Reload the publication and review the split again.');
      const src=URL.createObjectURL(script);
      try{await runScript(src,signal)}finally{URL.revokeObjectURL(src)}
    }
    if(typeof window.adaReadingModel!=='function'||typeof window[entry]!=='function')
      throw Error('Could not start the ada.py v'+kernel+' publication checker.');
    return {read:window.adaReadingModel,check:window[entry]};
  }

  async function verify({raw,kernel,id,ancestors=[]},report,signal,produceContext){
    const version=window.adaCheckerVersions?.[kernel];
    if(!kernels.includes(kernel)||!/^[0-9a-f]{64}$/.test(version))
      throw Error('The publication kernel is unavailable. Reload the page to get the current checker.');
    signal.throwIfAborted();
    report('Preparing the ada.py v'+kernel+' checker…');
    if(!loaded.has(version))loaded.set(version,loadChecker(kernel,version,signal).catch(error=>{
      loaded.delete(version);
      throw error;
    }));
    const {read,check}=await loaded.get(version);
    signal.throwIfAborted();
    report('Reading the revised manuscript…');
    const [model,sourceHash]=await Promise.all([read(raw,ancestors,{signal}),hash(new TextEncoder().encode(raw))]);
    signal.throwIfAborted();
    const {counts,verification:plan,rows}=model;
    const {claims,imports}=plan;
    if(plan.boolean||imports.length!==ancestors.length||
       imports.some((item,i)=>!item.inherited||item.publicationId!==ancestors[i]||
         item.python||item.branch||item.useBoolean))
      throw Error('The revised imports do not match the planned editions.');
    if(plan.unfinished||claims.length!==counts.theorems)
      throw Error('The revised manuscript has an unfinished declaration or proof.');
    const invalid=plan.lines.find(line=>line.startsWith('!citation-error '));
    if(invalid)throw Error(invalid.slice(16));
    const options={signal,kernel,forPython:true};
    if(imports.length)report('Matching inherited statements…');
    const contexts=imports.length?await window.adaContexts?.resolve(imports,false,options):[];
    signal.throwIfAborted();
    const total=counts.theorems;
    const progress=({checked,inherited})=>{
      if(inherited)report('Checking inherited proofs · '+checked+' checked');
      else report(total?'Checking proofs with ada.py v'+kernel+' · '+checked+' of '+total:
        'Checking declarations with ada.py v'+kernel+'…');
    };
    progress({checked:0});
    const result=await check(model,{signal,contexts,produceContext:!!id&&produceContext,
      onProgress:progress,onPrepare:()=>report('Preparing the checked statements for the next edition…')});
    signal.throwIfAborted();
    const {confirmed,stamps,python,context}=result;
    const failed=claims.find(({stamp},i)=>result.verdicts?.[stamp]!=='confirmed'||stamps?.[i]!==stamp);
    if(failed){
      const row=rows[failed.index];
      const label=(row?.visible||failed.stamp)+(row?.name?' ('+row.name+')':'');
      const hint=imports.length?
        'Check for a missing premise or a local name that hides an inherited parameter. Try keeping the cited rule and this proof together.':
        'Keep this proof with the declarations it needs.';
      throw Error('Could not confirm '+label+' on manuscript line '+failed.num+'. '+hint);
    }
    if(result.complete!==true||confirmed!==total||stamps?.length!==total||(result.kernel??'53')!==kernel)
      throw Error('The revised declarations could not be confirmed with ada.py v'+kernel+'.');
    if(!python||python.boolean!==false||(python.kernel??'53')!==kernel||
       !Array.isArray(python.bodies)||python.bodies.length!==imports.length+1||
       python.bodies.some(body=>typeof body!=='string'||!body.trim()))
      throw Error(result.pythonError||'The checked Python modules could not be prepared.');
    if(context&&id&&window.adaContexts){
      // Only a completed strict check may supply an import context.
      // The checker also validates the expanded plan and exact kernel.
      await window.adaContexts.remember([...imports,{...plan.exportItem,publicationId:id}],false,context,{kernel});
    }
    signal.throwIfAborted();
    return {proofStats:{version,kernel,sourceHash,axioms:counts.axioms,theorems:total,
      confirmed,stamps,complete:true},python:{...python,kernel}};
  }
  window.checkSplitEdition=async (edition,onProgress=()=>{},{signal,produceContext=true}={})=>{
    const stop=new AbortController();
    const cancel=()=>stop.abort();
    window.addEventListener('pagehide',cancel,{once:true});
    try{
      return await verify(edition,onProgress,signal?AbortSignal.any([signal,stop.signal]):stop.signal,produceContext);
    }catch(error){
      if(signal?.aborted)throw signal.reason;
      if(stop.signal.aborted)throw stop.signal.reason;
      throw Error((edition.title||'Theory')+' · '+error.message);
    }finally{
      window.removeEventListener('pagehide',cancel);
      stop.abort();
    }
  };
})();
