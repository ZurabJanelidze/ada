// One worker per open preview or export. Only these fixed, same-origin URLs
// can supply the TeX filesystem. The compiler has no host file or network API.
import { TexEngine, gunzip, unpackTarGz } from './v1/index.js';

const assets=new URL('./v1/',import.meta.url);
const fetchAsset=async name=>{
 const response=await fetch(new URL(name,assets),{credentials:'omit',mode:'same-origin',redirect:'error'});
 if(!response.ok)throw Error('Could not load '+name+' (HTTP '+response.status+'). Check the connection and retry.');
 return response
};
const progress=message=>self.postMessage({state:'progress',message});
async function prepare(){
 progress('Loading LaTeX…');
 const {files}=await (await fetchAsset('manifest.json')).json();
 const names=['compiler.bin','core.bin','packages.bin'];
 const total=names.reduce((n,name)=>n+files[name].size,0);
 let count=0,last=-1;
 async function load(name){
   const {size,sha256}=files[name];
   const response=await fetchAsset(name);
   const bytes=new Uint8Array(size);
   let at=0;
   const reader=response.body.getReader();
   for(;;){
     const chunk=await reader.read();
     if(chunk.done)break;
     bytes.set(chunk.value,at);at+=chunk.value.length;count+=chunk.value.length;
     const pct=Math.trunc(100*count/total);
     if(pct!==last){last=pct;progress('Loading LaTeX · '+pct+'%')}
   }
   const digest=await crypto.subtle.digest('SHA-256',bytes);
   const actual=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   if(at!==size||actual!==sha256)throw Error('Incomplete LaTeX download. Reload the page and try again.');
   return bytes
 }
 const [wasm,core,more]=await Promise.all(names.map(load));
 progress('Preparing fonts and packages…');
 const engine=await TexEngine.load(await gunzip(wasm));
 engine.addFiles(await unpackTarGz(core));
 engine.addFiles(await unpackTarGz(more));
 return engine
}

function describe(engine,result){
 const errors=result.diagnostics.filter(d=>d.severity==='error');
 const log=engine.log()||'';
 const msg=errors.map(d=>[d.file,d.line,d.message].filter(Boolean).join(' · ')).join('\n');
 const tex=log.match(/^! .*(?:\n.*){0,7}/m)?.[0];
 const parts=[...new Set([msg,tex,result.message].filter(Boolean))];
 return (parts.join('\n')||log.slice(-900)||'No PDF was produced. Check the TeX block.').slice(0,2400)
}

let ready;
self.onmessage=async({data:{tex,files}})=>{
 try{
   const engine=await (ready??=prepare());
   engine.clearOutputs();
   for(const file of files)engine.addFile(file.name,new Uint8Array(await file.arrayBuffer()));
   engine.addFile('main.tex',tex);
   self.postMessage({state:'compiling'});
   const result=engine.compile({entry:'main.tex',maxPasses:5,haltOnError:true,shellEscape:false});
   if(result.status==='failed'||result.status==='errors')throw Error(describe(engine,result));
   const pdf=engine.pdf();
   if(!pdf||String.fromCharCode(...pdf.subarray(0,5))!=='%PDF-')throw Error(describe(engine,result));
   const warnings=result.diagnostics.filter(d=>d.severity==='warning').map(d=>d.message);
   self.postMessage({state:'ready',pdf,warnings:[...new Set(warnings)].slice(0,10)},[pdf.buffer])
 }catch(error){
   self.postMessage({state:'error',message:String(error?.message||error).slice(0,2500)})
 }
};
