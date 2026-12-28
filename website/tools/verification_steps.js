// The proof checker addresses sentences in a flat sequence under the claim.
// Readers count siblings instead. A completed subproof returns a new result
// in its parent. The physical path indexes include comments, the counts do not.
const stepNumberCache=new WeakMap();
function stepNumbers(group){
 const previous=stepNumberCache.get(group);
 if(previous&&previous.size===group.steps.length)return previous;
 const byStamp=new Map(),byNumber=new Map(),counts=new Map(),numbers=[];
 for(const [i,step] of group.steps.entries()){
   if(!step.stamp||step.comment||step.cmd==='qed')continue;
   const path=step.close&&step.visibleIn?step.visibleIn:step.path||[];
   const parent=path.at(-1)===i+1?path.at(-2):path.at(-1);
   const count=(counts.get(parent)||0)+1;
   counts.set(parent,count);
   const number=(numbers[parent]?numbers[parent]+'.':'')+count;
   numbers[i+1]=number;
   const display=step.mark?.custom?'('+step.mark.custom+')':step.mark?.title||number;
   byStamp.set(step.stamp,display);
   byNumber.set(display,step)
 }
 const result={byStamp,byNumber,size:group.steps.length};
 stepNumberCache.set(group,result);
 return result
}
function stepLabel(group,stamp){
 const number=group?.steps&&stepNumbers(group).byStamp.get(stamp);
 return number?'Step '+number:''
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
function stepDisplay(rows,step,stamp=step?.stamp){
 if(!stamp)return '';
 const group=stepGroup(rows,step);
 if(group)return stepLabel(group,stamp);
 const proof=stepProof(rows,step);
 if(!proof?.stamp||!stamp.startsWith(proof.stamp+'.'))return '';
 return 'Step '+stamp.slice(proof.stamp.length+1)
}
function stepTagLabel(rows,step,tag){
 if(!tag)return '';
 const mark=tag===step.mark;
 if(tag.custom||tag.title){
   const name=tag.custom?'('+tag.custom+')':tag.title;
   return mark?'Step: '+name+'.':'Step '+name
 }
 const label=stepDisplay(rows,step,mark?step.stamp:tag.num);
 const raw=step.raw??step.line.text;
 return label&&mark&&!raw.slice(step.next||0,tag.from).trim()&&raw.slice(tag.to).trim()!=='.'?label+'.':label
}
