// Parse original manuscripts with the shipped reader. Only the mathematical
// editor's existing routines render a successful proof for insertion.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath} from 'node:url';
import {selectedStrategy} from './certify-strategy.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=file=>fs.readFileSync(file,'utf8');
const [input,winners]=process.argv.slice(2);
const html=read(path.join(root,'public/editor/index.html'));
const template=JSON.parse(read(path.join(root,'public/assets/reader-model.js')).match(/const template=(.*);/)[1]);
const modules=template.split('<script>var ADAEditorModules=')[1].split('</script>')[0];
const code=template.slice(template.indexOf('async function readPublication(')).split("window.addEventListener('message'")[0];
const env=vm.createContext({TextDecoder,TextEncoder,Response,DecompressionStream,CompressionStream,atob,btoa,Blob});
vm.runInContext('var ADAEditorModules='+modules,env);
function fn(name){
 if(code.includes('function '+name+'('))return '';
 const a=html.indexOf('function '+name+'('),b=html.indexOf('\n}',a);
 if(a<0||b<0)throw Error('Missing '+name);
 return html.slice(a,b+2)
}
const extra=['proofNumbers','terminatedSteps','writtenRewrite','embeddedReading','writtenProofRows','mapFormalAddresses','proofSeparator','paragraphText','retainProofNotes'].map(fn).join('\n');
env.proposals=winners?JSON.parse(read(winners)):[];
const adapter=`
  const plan=checkingPlan({meta:rows}),layout=localLayout(rows,plan);
  const blocks=[];
  for(const u of layout.units){
    const r=rows[u.claim],g=r.proofGroup;
    if(!g?.attached||!g.closed||g.naming||g.steps.some(s=>s.namedProof||s.next||s.completes))continue;
    const {begin,link}=plan.map[g.start].block;
    blocks.push({claim:u.claim,head:u.head,unit:u.index,stamp:r.stamp,title:r.name,first:g.start,last:g.end,number:r.n,
      label:g.number,begin,link,statement:r.line.text,
      oldProof:rows.slice(g.start,g.end+1).map(t=>t.line.text).join('\\n')});
  }
  if(!proposals.length)return {lines:plan.lines,numbers:plan.numbers,imports:importPayload,blocks,
    replayLines:active.proofs?.replayLines||{},source:doc.toString()};
  const claims=new Map();
  for(const [alias,items] of importedSource)for(const row of items){
    const group=row.paragraph;
    if(group?.attached&&group.closed)claims.set('@'+alias+group.number,'@'+alias+group.targetNumber);
  }
  return proposals.map(proposal=>{
    const {result,unit}=proposal;
    const block=blocks.find(b=>b.unit===unit);
    if(!block)return {unit,error:'Missing proof group'};
    const g=rows[block.claim].proofGroup,automatic=g.automatic;
    try{
      const steps=computedSteps(result)?.map(step=>mapFormalAddresses(step,token=>claims.get(token)||token));
      if(!steps)throw Error('No written steps');
      const s=g.steps.find(s=>!s.comment);
      const step={...s,easy:true,rest:false,n:g.number+'.1',index:g.start+1,stamp:g.stamp+'.1'};
      g.automatic=true;
      const parts=writtenProofRows(steps,result,g.start,step,rows);
      if(!parts.length||parts.some(p=>/^(?:Prove|Compute|Then)\\b|\\.{3}$/i.test(p.text)))throw Error('Incomplete proof');
      retainProofNotes(parts,rows,g);
      return {unit,newProof:paragraphText(parts)};
    }catch(e){return {unit,error:String(e),detail:e.stack.slice(0,420)}}
    finally{g.automatic=automatic}
  });
`;
vm.runInContext("const kernelVersion='60';\n"+code.split('  const {blocks}=pdfModel();')[0]+extra+'\n'+adapter+'\n}',env);
const out=await env.readPublication({raw:read(input),ancestors:[]},env.ADAEditorModules);
if(winners && Array.isArray(out)){
  for(const [i,item] of out.entries()){
    const {result}=env.proposals[i];
    item.strategy=selectedStrategy(result)
  }
}
process.stdout.write(JSON.stringify(out));
