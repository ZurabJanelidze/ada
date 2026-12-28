'use strict';
// This worker receives the already open publication. Only the resulting
// nodes and edges outlive it. It has no publication or save operations.
importScripts('argument-loader.js?v=8','argument-parser.js?v=14','argument-model.js?v=13','split-graph.js?v=1');
self.onmessage=async({data:{raw,ancestors}})=>{
  try{
    const {source:body,imports,boolean,displays}=await ADAArgumentLoader.readFile(raw);
    if(boolean||imports.length!==ancestors.length||imports.some((item,i)=>
      !item.inherited||item.publicationId&&item.publicationId!==ancestors[i]))
      throw Error('The inheritance differs from this publication. Reload the current edition.');
    self.postMessage({graph:ADASplitGraph.splitGraph({body,imports,displays})});
  }catch(error){
    self.postMessage({error:error.message||'Could not read this manuscript.'});
  }
};
