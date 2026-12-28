// The local editor uses the Notebook's in-browser path even over file:.
function nbOnlineTeX(){return true}
const nbModules=new Map();
function nbLocalModule(name){
 if(!nbModules.has(name)){
   const code=document.getElementById('nbLocal-'+name).textContent;
   nbModules.set(name,URL.createObjectURL(new Blob([code],{type:'text/javascript'})))
 }
 return nbModules.get(name)
}
function nbLocalFile(name){
 const text=document.getElementById('nbLocal-'+name).textContent;
 if(Uint8Array.fromBase64)return new Blob([Uint8Array.fromBase64(text)]);
 const chunks=[];
 for(let at=0;at<text.length;at+=65536){
   const chunk=atob(text.slice(at,at+65536));
   const bytes=new Uint8Array(chunk.length);
   for(let i=0;i<bytes.length;i++)bytes[i]=chunk.charCodeAt(i);
   chunks.push(bytes)
 }
 return new Blob(chunks)
}
// Blobs are immutable and can be shared across consecutive worker sessions.
// Delay decoding them until the user requests an actual compilation.
let nbBundle;
function nbLocalBundle(){
 return nbBundle??=Object.fromEntries(['compiler.bin','core.bin','packages.bin'].map(name=>[name,nbLocalFile(name)]))
}
