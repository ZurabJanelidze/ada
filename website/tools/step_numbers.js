// Private stamps and proof scopes still include every sentence.
const stepNumberCache=new WeakMap();
function stepRole(step){
 const prefix=step.mark?.role;
 if(step.argumentInput&&step.cmd==='goal')return 'Goal';
 if(!step.cmd&&step.mark)return prefix==='Argument'?'Conclusion':prefix||'Step';
 // A partial command such as “Ass” parses as a bare conclusion.
 if(prefix==='Assumption'&&step.mark.from===(step.next||0)&&
    step.raw&&!step.raw.endsWith('.'))return prefix;
 // A subproof's result is a conclusion in its enclosing scope.
 return step.cmd==='assume'?'Assumption':'Conclusion'
}
// An older plain-text proof may use separate Argument and Conclusion
// counters. Read both in that system, but always show the merged sequence.
// Dotted public references such as “by Argument 1.2” are unrelated.
const oldArgumentLabel=/(?:\(|\b(?:in|by|from|using|of|and)\s+)Argument\s+[1-9]\d*(?![\p{L}\p{N}_]|\.\d)/iu;
function numberedStep(step){
 return step.mark&&!step.mark.custom&&!step.mark.title
}
function stepNumbers(group){
 const previous=stepNumberCache.get(group);
 if(previous&&previous.size===group.steps.length)return previous;
 const byStamp=new Map(),byNumber=new Map(),counts=new Map(),marked=new Map();
 // Fitch and citations in saved manuscripts can refer to unlabelled steps.
 // Once a role has markers, reserve its numbers for those alone.
 for(const step of group.steps){
   if(step.stamp&&!step.comment&&step.cmd!=='qed'&&step.mark)marked.set(stepRole(step),0)
 }
 const splitRoles=group.steps.some(s=>(!s.comment||s.announcement?.hint)&&
   (s.mark?.role==='Argument'||oldArgumentLabel.test(s.raw??s.line?.text??'')));
 const sourceLabels=new Map(),oldLabels=new Map();
 let oldArguments=0;
 // Keep old "Step 1.2" paths for imports and for unmarked targets.
 const legacy=new Map(),siblings=new Map(),paths=[];
 for(const [i,step] of group.steps.entries()){
   if(!step.stamp||step.comment||step.cmd==='qed')continue;
   const role=stepRole(step),count=role==='Step'?byStamp.size+1:(counts.get(role)||0)+1;
   counts.set(role,count);
   if(role==='Goal'&&marked.has(role)&&!step.mark)continue;
   const path=step.close&&step.visibleIn?step.visibleIn:step.path||[];
   const parent=path.at(-1)===i+1?path.at(-2):path.at(-1);
   // A former prose announcement must not move a legacy Step 2.3.
   const sideNote=role==='Goal'&&step.announcement&&!step.announcement.explicit;
   const ordinal=sideNote?'0.'+count:(siblings.get(parent)||0)+1;
   if(!sideNote)siblings.set(parent,ordinal);
   paths[i+1]=(paths[parent]?paths[parent]+'.':'')+ordinal;
   const number=group.prefix?step.stamp.slice(group.prefix.length):paths[i+1];
   const custom=step.mark?.custom?'('+step.mark.custom+')':step.mark?.title;
   const pathLabel='Step '+(custom||number);
   legacy.set(step.stamp,pathLabel);
   byNumber.set(custom||number,step);
   const dense=role+' '+count;
   let display=dense;
   if(role!=='Step'&&numberedStep(step)){
     const next=marked.get(role)+1;
     marked.set(role,next);
     display=role+' '+next
   }else if(custom||role!=='Step'&&marked.has(role))display=pathLabel;
   byStamp.set(step.stamp,display);
   let source=display;
   if(role!=='Goal'&&splitRoles){
     const argument=role==='Conclusion'&&(step.cmd==='proof'||step.close);
     if(argument)oldArguments++;
     if(!custom)source=argument?'Argument '+oldArguments:
       role==='Conclusion'?'Conclusion '+(count-oldArguments):dense
   }else if(role!=='Goal'&&!custom&&display!==dense){
     // A literal old marker may have the same number as a later compact
     // label. Resolve the manuscript's own citations before relabelling.
     const original=step.mark?.role&&step.raw?.slice(step.mark.from+1,step.mark.to-1);
     if(original&&original.replace(/\s+/g,' ').toLowerCase()===dense.toLowerCase())source=dense;
     else if(!step.mark)oldLabels.set(dense,step)
   }
   sourceLabels.set(step.stamp,source);
   byNumber.set(source,step)
 }
 // Read skipped ordinals in older manuscripts only when the spelling
 // isn't already taken by a compact label.
 for(const [label,step] of oldLabels)if(!byNumber.has(label)){
   byNumber.set(label,step);
   sourceLabels.set(step.stamp,label)
 }
 const result={byStamp,byNumber,sourceLabels,legacy,size:group.steps.length};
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
// row. Include nested blocks in the outer proof's two counters.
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
function stepSourceLabel(rows,step){
 return step?.stamp&&stepNumbering(rows,step)?.sourceLabels.get(step.stamp)||''
}
function legacyStepDisplay(rows,step){
 return step?.stamp&&stepNumbering(rows,step)?.legacy.get(step.stamp)||''
}
function stepByLabel(rows,step,label){
 const key=label.trim().replace(/\s+/g,' ').replace(/^Step /i,'')
   .replace(/^(Assumption|Conclusion|Argument|Goal) /i,s=>s[0].toUpperCase()+s.slice(1).toLowerCase());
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
