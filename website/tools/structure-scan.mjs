// Use the shipped reader's own import handling, naming expansions and
// numbering. The ordinary publication checker and its digest stay unchanged.
import {readFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {createContext,runInContext} from 'node:vm';
import {fileURLToPath} from 'node:url';

function makeReader(){
  const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
  const template=JSON.parse(read('../public/assets/reader-model.js').match(/const template=(.*);/)[1]);
  const modules=template.split('<script>var ADAEditorModules=')[1].split('</script>')[0];
  const source=template.slice(template.indexOf('async function readPublication('));
  const end=source.indexOf('  const {blocks}=pdfModel();');
  if(end<=0) throw Error('Update the offline scan to match the reader.');
  // Only these local release scripts are compiled. Pass the manuscript as
  // data afterwards. No injected manuscript HTML, file access or network.
  const context=createContext({TextDecoder,TextEncoder,Response,DecompressionStream,atob,btoa,Blob});
  runInContext('var ADAEditorModules='+modules,context);
  runInContext(read('./structure-lines.js')+'\n'+source.slice(0,end)+`
    const plan=checkingPlan({meta:rows});
    const imports=importPayload.map(({alias,title,lines,numbers,names,labels,branch,python,useBoolean,replayLines})=>
      ({alias,title,lines,numbers,names,labels,branch,python,useBoolean,replayLines}));
    return {layout:structureLayout(rows,plan),
      input:{lines:plan.lines,numbers:plan.numbers,imports,boolean:!!active.boolean,replayLines:active.proofs?.replayLines}};
  }`,context);
  return context;
}
const reader=makeReader();

export async function inspectStructure(raw,python,folder,kernel='53',graded=['60','61','62','63','64','65'].includes(kernel),timeout=900000){
  const {input,layout}=await reader.readPublication({raw,ancestors:[],kernel},reader.ADAEditorModules);
  const output=await new Promise((resolve,reject)=>{
    const child=execFile(python,['-I','-B',fileURLToPath(new URL('./structure_scan.py',import.meta.url))],{
      encoding:'utf8', timeout, maxBuffer:64*1024*1024,
      env:{PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:folder,TMPDIR:folder}
    },(error,stdout)=>error?reject(Error('The offline structure scan failed.')):resolve(stdout));
    child.stdin.on('error',()=>reject(Error('Could not send the offline plan.')));
    child.stdin.end(JSON.stringify({...input,kernel}));
  });
  const rows=JSON.parse(output);
  return reader.structureReport(layout,rows??[],kernel,graded);
}
