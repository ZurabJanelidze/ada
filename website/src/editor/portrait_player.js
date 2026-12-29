// Ship the landing page's actual renderer and layer factories inside the
// local HTML. The worker owns its canvas, caches and clock for this opening.
function portraitWorker(createRenderer,makeLayers){
  'use strict';
  const makeCanvas=()=>new OffscreenCanvas(1,1);
  const art={};
  makeLayers(art,makeCanvas);
  let renderer;
  self.onmessage=({data})=>{
    if(data.canvas)renderer=createRenderer(data.canvas,art,makeCanvas,true);
    else if('point' in data)renderer.locate(data.point);
    else renderer.play(data.playing);
  };
}

function createPlayer(canvas,createRenderer){
  let worker,local,playing=false,point=null,stopped=false;
  function disconnect(){
    if(!worker)return;
    worker.onerror=worker.onmessageerror=null;
    worker.terminate();
    worker=null;
  }
  function fallback(event){
    event?.preventDefault();
    if(stopped||local)return;
    disconnect();
    // A transferred canvas cannot be reclaimed by the document.
    const fresh=canvas.cloneNode(false);
    canvas.replaceWith(fresh);
    const art={},makeCanvas=()=>document.createElement('canvas');
    makeLayers(art,makeCanvas);
    local=createRenderer(fresh,art,makeCanvas,true);
    local.locate(point);
    local.play(playing);
  }
  if(typeof Worker==='function'&&typeof OffscreenCanvas==='function'&&canvas.transferControlToOffscreen){
    let url;
    try{
      const program=new Blob(['(',portraitWorker.toString(),')(',createRenderer.toString(),
        ',',makeLayers.toString(),');'],{type:'text/javascript'});
      url=URL.createObjectURL(program);
      worker=new Worker(url,{name:'ADA portrait'});
      worker.onerror=worker.onmessageerror=fallback;
      const surface=canvas.transferControlToOffscreen();
      worker.postMessage({canvas:surface},[surface]);
    }catch{fallback()}
    finally{if(url)URL.revokeObjectURL(url)}
  }else fallback();
  return {
    locate(next){
      point=next;
      if(local)local.locate(point);
      else worker?.postMessage({point});
    },
    play(next){
      if(next===playing)return;
      playing=next;
      if(local)local.play(playing);
      else worker?.postMessage({playing});
    },
    stop(){
      stopped=true;
      disconnect();
      local?.stop();
    }
  };
}
