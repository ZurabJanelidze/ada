// Project the names of results at the display boundary. Source commands,
// proof obligations, citation targets and insertion text keep their roles.
function projectedResultLabels(rows,depthLabels){
 const byStamp=new Map();
 function kind(row){
   if(!row||row.depth||row.paragraph||row.physical!=null||row.waiting||!row.stamp)return;
   const cmd=row.cmd||row.kind;
   if(cmd==='introduce'&&(row.theory||row.root===-1||row.prefix))return 'Definition';
   if(row.prefix||!depthLabels||!(theoremWords.has(cmd)||row.theory&&['conclude','conclusion'].includes(cmd)))return;
   return depthLabels.get(String(row.stamp))
 }
 for(const row of rows){
   const label=kind(row);
   if(label||row.cmd==='definition'&&!row.depth&&!row.waiting&&row.stamp)
     byStamp.set(String(row.stamp),{kind:resultKind(row),cmd:row.cmd,theory:row.theory,
       label:label||citationLabels.definition})
 }
 // Only substitute a result keyword that actually denotes this entry.
 // In particular, an imported label can have the same stamp as a local one.
 function keyword(id,word,qualified){
   const entry=byStamp.get(id);
   if(!entry||qualified&&entry.cmd!=='introduce'&&entry.cmd!=='definition')return;
   if(labelMatches(entry,word))return entry.label
 }
 function headingEdit(row){
   if(!row||row.waiting||row.physical!=null)return;
   const value=kind(row)||(['introduce','definition'].includes(row.cmd)&&citationLabels[row.cmd]);
   if(!value)return;
   const raw=row.line.text,head=stepHead.exec(raw);
   if(!head)return;
   const from=head[1].length,to=definitionPrefix(raw)?.end||head[0].replace(/:$/,'').length;
   if(raw.slice(from,to)!==value)return {from,to,value}
 }
 return {kind,keyword,headingEdit,hasLabels:byStamp.size>0||importedSource.size>0}
}
