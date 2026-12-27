'use strict';
importScripts('search.js?v=11','casual.js?v=11','platform.js?v=13','technical.js?v=11','explain.js?v=11');
const library = AdaHelpSearch.build(AdaSources);
self.onmessage = async ({data})=>{
  try {
    const engine=await library;
    self.postMessage({id:data.id,result:engine.nearest(data.text)});
  } catch { self.postMessage({id:data.id,error:true}); }
};
