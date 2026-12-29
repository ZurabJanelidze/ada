'use strict';
// Keep parsing and indexing away from the camera's event loop. The worker
// lives for one load and can be terminated when switching manuscripts.
importScripts('argument-parser.js?v=15','argument-model.js?v=11');
self.onmessage=({data})=>{
  try{self.postMessage({model:ADAArgumentModel.build(data)})}
  catch(error){self.postMessage({error:error.message||'Could not read this argument.'})}
};
