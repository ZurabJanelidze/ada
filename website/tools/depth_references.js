// Completion already inserts the canonical citation. For a printed label
// typed by hand, resolve the candidate through the same scoped reference
// parser before accepting it. A name in prose or a formula is not a link.
const printedRanks=new WeakMap();
function rankReferences(nums){
 if(printedRanks.has(nums))return printedRanks.get(nums);
 const names=new Map();
 if(nums.depthLabels?.size)for(const r of nums.rows){
   if(!depthClassifiable(r))continue;
   const name=nums.kind(r);
   if(!name)continue;
   const key=citationKey(name+' '+nums.stamp(r));
   names.set(key,names.has(key)?null:r)
 }
 printedRanks.set(nums,names);
 return names
}
function typeRankReference(tr){
 if(!tr.docChanged||!tr.isUserEvent('input')&&!nbInput(tr)||
    !active.displays.depthClasses&&!importedSource.size)return tr;
 const doc=tr.newDoc,edits=[],seen=new Set();
 function resolve(prefix,key){
   if(prefix)return importedSource.has(prefix)&&rankReferences(currentNums(prefix)).get(key);
   const local=rankReferences(currentNums()).get(key);
   if(local!==undefined)return local;
   let match;
   for(const rows of importedSource.values()){
     if(!inheritedDepthLabels.has(rows))continue;
     const row=rankReferences(displayNumbering(rows)).get(key);
     if(row===undefined)continue;
     if(!row||match)return null;
     match=row
   }
   return match
 }
 tr.changes.iterChanges((a,b,start,end)=>{
   if(start===end)return;
   for(let i=doc.lineAt(start).number,last=doc.lineAt(end).number;i<=last;i++){
     const line=doc.line(i);
     for(const hit of line.text.matchAll(/\b([A-Za-z_]\w*\.)?((?:Observation|Lemma|Proposition|Theorem)\s+\d+(?:\.\d+)*)(?![\w]|\.\d)/gi)){
       const from=line.from+hit.index,to=from+hit[0].length;
       if(to<start||from>=end||seen.has(from))continue;
       // Wait for a delimiter before converting a partially typed number.
       if(to===line.to&&to===end&&!tr.isUserEvent('input.paste')&&!tr.isUserEvent('input.notebook.paste'))continue;
       seen.add(from);
       const prefix=hit[1]||'',row=resolve(prefix,citationKey(hit[2]));
       if(!row)continue;
       const insert=prefix+resultLabel(row);
       if(citationKey(insert)===citationKey(hit[0])||referenceAt(doc,from))continue;
       edits.push({from,to,insert,row,prefix})
     }
   }
 });
 if(!edits.length)return tr;
 const test=tr.changes.constructor.of(edits,doc.length),draft=test.apply(doc);
 const accepted=edits.filter(({from,row,prefix})=>{
   const target=referenceAt(draft,test.mapPos(from,-1))?.target;
   if(!target||prefix&&target.prefix!==prefix)return false;
   return target.prefix?importedSource.get(target.prefix)?.[target.index]===row:
     row.stamp===target.stamp&&row.cmd===target.cmd
 });
 if(!accepted.length)return tr;
 const changes=tr.changes.constructor.of(accepted,doc.length);
 return [tr,{changes,sequential:true,selection:tr.newSelection.map(changes,1)}]
}
