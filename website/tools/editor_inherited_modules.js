// Fetch only the already published replay for this exact ordered chain.
// No manuscript, spelling, private title or digest is sent to the server.
// Call only when a Python export is actually requested.
async function publishedPythonImports(items,kernel,signal,identities){
 if(!items?.length||signal?.aborted||!globalThis.crypto?.subtle)return null;
 const ids=items.map((item,i)=>item?.publicationId??identities?.[i]?.id);
 if(new Set(ids).size!==ids.length||items.some((item,i)=>
    !item?.inherited||item.python||item.branch!=null||item.useBoolean||item.boundAncestors!==undefined||
    typeof item.source!=='string'||!item.source||typeof ids[i]!=='string'||!/^[a-z0-9_-]{1,64}$/.test(ids[i])||
    identities&&(!identities[i]?.current||identities[i].id!==ids[i])))return null;
 const last=identities?.[ids.length-1];
 if(last&&(last.kernel!==kernel||last.ancestors?.length!==ids.length-1||
    last.ancestors.some((id,i)=>id!==ids[i])))return null;
 const controller=new AbortController(),cancel=()=>controller.abort();
 signal?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(cancel,30000);
 try{
   const response=await fetch('/api/publications/'+ids.at(-1)+'/python-imports',{
     signal:controller.signal,mode:'same-origin',credentials:'omit',redirect:'error',cache:'no-store',
     referrerPolicy:'no-referrer'
   });
   if(!response.ok)return null;
   const data=await response.json();
   if(data?.kernel!==kernel||data.version!==window.adaCheckerVersions?.[kernel]||
      !Array.isArray(data.chain)||!Array.isArray(data.pythonImports)||
      data.chain.length!==ids.length||data.pythonImports.length!==ids.length)return null;
   let parent=0;
   for(const [i,id] of ids.entries()){
     if(controller.signal.aborted||data.chain[i]?.id!==id||
        data.chain[i].manuscriptHash!==await inheritedDigest(items[i].source,items[i].displays)||
        typeof data.pythonImports[i]!=='string')return null;
     const body=data.pythonImports[i],header='imported_'+(i+1)+' = ada.argument(';
     if(body.startsWith(header))parent=i;
     else if(!(kernel==='65' && parent>0 && body.startsWith('proof_0_') &&
         body.split('\n',1)[0].endsWith(' = ada.argument(imported_'+i+')') &&
         body.includes('\n'+header+'imported_'+parent+', ')))return null
   }
   return controller.signal.aborted?null:data.pythonImports
 }catch{return null}
 finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
