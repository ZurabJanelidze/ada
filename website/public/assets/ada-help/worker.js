'use strict';
importScripts('search.js?v=2','casual.js','platform.js?v=9','technical.js?v=2','explain.js?v=7');
const library = AdaHelpSearch.build(AdaSources);
self.onmessage = async ({data})=>{
  try {
    const engine=await library;
    self.postMessage({id:data.id,result:engine.nearest(data.text)});
  } catch { self.postMessage({id:data.id,error:true}); }
};
