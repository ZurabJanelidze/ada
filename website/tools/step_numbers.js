// Private stamps and proof scopes stay unchanged. Each kind of sentence
// has its own running count throughout the enclosing proof.
const stepNumberCache=new WeakMap();
function stepRole(step){
 if(!step.cmd&&step.mark)return step.mark.role||'Step';
 if(step.cmd==='assume')return 'Assumption';
 if(step.cmd==='proof'||step.close)return 'Argument';
 return 'Conclusion'
}
function stepNumbers(group){
 const previous=stepNumberCache.get(group);
 if(previous&&previous.size===group.steps.length)return previous;
 const byStamp=new Map(),byNumber=new Map(),counts=new Map();
 // Keep old "Step 1.2" imports addressable without displaying their paths.
 const legacy=new Map(),siblings=new Map(),paths=[];
 for(const [i,step] of group.steps.entries()){
   if(!step.stamp||step.comment||step.cmd==='qed')continue;
   const role=stepRole(step),count=role==='Step'?byStamp.size+1:(counts.get(role)||0)+1;
   counts.set(role,count);
   const path=step.close&&step.visibleIn?step.visibleIn:step.path||[];
   const parent=path.at(-1)===i+1?path.at(-2):path.at(-1);
   const ordinal=(siblings.get(parent)||0)+1;
   siblings.set(parent,ordinal);
   paths[i+1]=(paths[parent]?paths[parent]+'.':'')+ordinal;
   const number=group.prefix?step.stamp.slice(group.prefix.length):paths[i+1];
   const custom=step.mark?.custom?'('+step.mark.custom+')':step.mark?.title;
   const display=custom?'Step '+custom:role+' '+count;
   byStamp.set(step.stamp,display);
   legacy.set(step.stamp,'Step '+(custom||number));
   byNumber.set(custom||number,step);
   byNumber.set(display,step)
 }
 const result={byStamp,byNumber,legacy,size:group.steps.length};
 stepNumberCache.set(group,result);
 return result
}
function stepLabel(group,stamp){
 return group?.steps&&stepNumbers(group).byStamp.get(stamp)||''
}
function stepGroup(rows,step){
 if(step?.physical==null)return null;
 return rows[step.physical]?.paragraph||citationPrefixes.get(rows)?.rows[step.physical]?.paragraph
}
function stepProof(rows,row){
 if(!row?.depth||row.physical!=null)return null;
 let proof=rows[row.owner];
 while(proof?.depth&&proof.owner>=0)proof=rows[proof.owner];
 return proof?.cmd==='proof'?proof:null
}
// In an explicit Proof / QED block there is one command per physical
// row. Include nested blocks in the outer proof's three counters.
const explicitStepCache=new WeakMap();
function stepNumbering(rows,step){
 const group=stepGroup(rows,step);
 if(group)return stepNumbers(group);
 const proof=stepProof(rows,step);
 if(!proof?.stamp)return;
 let proofs=explicitStepCache.get(rows);
 if(!proofs)explicitStepCache.set(rows,proofs=new Map());
 const first=proof.line.number,end=proof.end<0?rows.length:proof.end+1;
 let block=proofs.get(proof);
 if(!block||block.end!==end){
   block={prefix:proof.stamp+'.',steps:rows.slice(first,end),end};
   proofs.set(proof,block)
 }
 return stepNumbers(block)
}
function stepDisplay(rows,step,stamp=step?.stamp){
 return stamp&&stepNumbering(rows,step)?.byStamp.get(stamp)||''
}
function legacyStepDisplay(rows,step){
 return step?.stamp&&stepNumbering(rows,step)?.legacy.get(step.stamp)||''
}
function stepByLabel(rows,step,label){
 const key=label.trim().replace(/\s+/g,' ').replace(/^Step /i,'')
   .replace(/^(Assumption|Conclusion|Argument) /i,s=>s[0].toUpperCase()+s.slice(1).toLowerCase());
 return stepNumbering(rows,step)?.byNumber.get(key)
}
function stepTagLabel(rows,step,tag){
 if(!tag)return '';
 const mark=tag===step.mark;
 if(tag.custom||tag.title){
   const name=tag.custom?'('+tag.custom+')':tag.title;
   return mark?'Step: '+name+'.':'Step '+name
 }
 const label=stepDisplay(rows,step,mark?step.stamp:tag.num);
 return label&&mark?'('+label+')':label
}
