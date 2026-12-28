// The map is usable while its own theory and the surrounding books are
// measured. Reuse only numeric results for an identical command plan.
(() => {
  'use strict';
  let bundle;
  function load(){
    if(!bundle)bundle=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src='assets/argument-runtime.js?v=2';
      s.onload=resolve;
      s.onerror=()=>{bundle=null;reject(Error('Could not load the ADA expression reader.'))};
      document.head.append(s);
    });
    return bundle;
  }
  // No manuscript, raw expression, publication title, or proof recipe is
  // written to this cache. Failure of optional storage leaves scoring intact.
  async function key(plan){
    if(!globalThis.crypto?.subtle)return;
    const data=new TextEncoder().encode('argument-v3\n'+JSON.stringify(plan));
    const digest=await crypto.subtle.digest('SHA-256',data);
    return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
  }
  function cache(hash,result){
    if(!hash||!globalThis.indexedDB)return;
    return new Promise(resolve=>{
      const request=indexedDB.open('ada-argument-measures',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('scores');
      request.onblocked=request.onerror=()=>resolve();
      request.onsuccess=()=>{
        const db=request.result;
        try{
          const scores=db.transaction('scores',result?'readwrite':'readonly').objectStore('scores');
          const get=result?scores.put(result,hash):scores.get(hash);
          get.onsuccess=()=>resolve(get.result);
          get.onerror=()=>resolve();
        }catch{resolve()}
        finally{db.close()}
      };
    }).catch(()=>null);
  }
  function start(graph,plans,onchange,status){
    const pending=graph.measuring=new Set(plans.map(p=>p.id));
    const queue=new Map(plans.map(p=>[p.id,p]));
    const depths=ADAArgumentComplexity.proofDepths(graph,pending);
    const titles=new Map(graph.order.filter(n=>['root','inheritor','import'].includes(n.kind)).map(n=>[n.docId,n.label]));
    let active,preferred=graph.nodes.get(graph.root).docId,stopped=false;
    const missing=new Set();
    function run(plan){
      return new Promise((resolve,reject)=>{
        const runtime=active??=ADAArgumentRuntime();
        runtime.onerror=e=>{e.preventDefault();runtime.terminate();active=null;reject(Error('Expression reader stopped.'))};
        runtime.onmessage=({data})=>{
          if(data.error)reject(Error('Unable to read this argument.'));
          else if(data.result)resolve(data.result);
          else if(Number.isInteger(data.done))status('Measuring '+titles.get(plan.id)+' · '+Math.round(100*data.done/plan.lines.length)+'%');
        };
        runtime.postMessage(plan);
      });
    }
    function finish(id,result){
      if(stopped)return;
      if(result?.values)ADAArgumentComplexity.apply(graph,id,result);
      if(result?.theoryUnits==null)missing.add(id);
      const changed=depths.receive(queue.get(id),result);
      pending.delete(id);
      queue.delete(id);
      onchange(id,changed);
    }
    async function process(){
      const keys=new Map();
      try{
        await Promise.all(plans.map(async plan=>{
          const hash=await key(plan).catch(()=>null);
          keys.set(plan.id,hash);
          const saved=await cache(hash);
          if(saved?.uses&&saved.values&&Number.isSafeInteger(saved.theoryUnits))finish(plan.id,saved);
        }));
        if(stopped||!pending.size)return;
        status('Loading the ADA expression reader…');
        await load();
        while(!stopped&&pending.size){
          const plan=queue.get(preferred)||queue.values().next().value;
          status('Measuring '+titles.get(plan.id)+'…');
          let result;
          try{result=ADAArgumentComplexity.scores(plan,await run(plan))}catch{}
          if(stopped)return;
          if(result?.theoryUnits!=null)cache(keys.get(plan.id),result);
          finish(plan.id,result);
        }
      }catch{
        if(!stopped)for(const id of pending)finish(id);
      }finally{
        active?.terminate();
        if(!stopped)status(missing.size?'Incomplete complexity · '+[...missing].map(id=>titles.get(id)).join(', '):'');
      }
    }
    process();
    return {prioritize(id){preferred=id},cancel(){stopped=true;active?.terminate()}};
  }
  globalThis.ADAArgumentMeasure={start};
})();
