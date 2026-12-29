// A written proof must contain its own subargument boundaries. A change
// of indentation in the preview, or a recap, does not open or close one.
function searchParagraph(parts,group){
 if(!parts.length||parts.some(p=>/^(?:Prove|Compute|Then|Similarly)\b/i.test(p.text)))return;
 const plain=()=>parts.some(p=>/\.{3}$/.test(p.text))?undefined:paragraphText(parts);
 if(!group?.leo||!group.automatic||parts.at(-1).text!=='QED.'||
    parts.slice(0,-1).some(p=>/^(?:Proof|Argument|QED)\b/i.test(p.text)))return plain();
 const body=parts.slice(0,-1),recap=p=>/^We have shown\b/.test(p.text);
 // A single outer inference can use the paragraph's own proof box.
 // The last recap is exactly the statement selected when the box closes.
 let depth=0;
 if(body.length>1&&body.at(-1).depth===0&&recap(body.at(-1))&&body.slice(0,-1).every(p=>p.depth>0)){
   depth=1;body.pop()
 }
 const base=depth,output=[],labels=new Map();
 let seq=0;
 for(const p of body){
   const closing=p.depth<depth;
   if(p.depth<base)return plain();
   while(depth<p.depth){depth++;output.push('\\subproof')}
   while(depth>p.depth){depth--;output.push('\\qed')}
   // A labelled conclusion may be referenced later and must remain.
   if(closing&&recap(p))continue;
   if(/\.{3}$/.test(p.text))return;
   const stamp=p.rows[p.at].stamp;
   labels.set(stamp,group.stamp+'.'+(++seq));
   output.push(p.text.replace(/\[([\d.]+)\]/g,(tag,n)=>labels.has(n)?'['+labels.get(n)+']':tag))
 }
 if(!output.length||depth!==base)return plain();
 if(output[0]==='\\subproof')output.unshift('Proof.');
 return output.join(' ')+' QED.'
}

// If the reader cannot verify the fluent version, keep the actual command
// tree, including intermediate restatements. The outer search wrapper and
// final self-reference are private to "Prove @target". Nested argument
// headers become explicit depth changes at flat paragraph addresses.
function structuredSearchParagraph(result,step,meta){
 const steps=computedSteps(result),g=meta[step.physical]?.paragraph;
 if(!steps?.length||!g?.leo||!g.automatic)return;
 const numbers=result.proofNumbersByStep||proofNumbers(step.n,steps);
 let end=steps.length;
 const self='Conclude @'+meta[g.claim].n+'.';
 if(steps[end-1]===self)end--;
 if(!end)return;
 let start=0,depth=0;
 if(opensArgument(steps[0])&&steps[end-1]==='QED.'){
   let k=0;
   for(;k<end;k++){
     if(opensArgument(steps[k]))depth++;
     else if(/^QED\b/i.test(steps[k])&&--depth===0)break
   }
   if(k===end-1){start++;end--}
 }
 depth=0;
 const words=[],addresses=new Map();
 for(let j=0;j<g.start;j++){
   const prior=meta[j]?.paragraph;
   if(prior?.attached&&prior.start===j&&prior.closed)addresses.set(String(prior.number),'@'+prior.targetNumber)
 }
 for(let k=start;k<end;k++){
   const line=steps[k];
   if(!line||isComment(line)||line===self||/^(?:Then|Similarly|Compute|Prove)\b|\.{3}$/i.test(line))return;
   const address='@'+g.number+'.'+(words.length+1);
   if(opensArgument(line)){
     depth++;words.push('\\subproof')
   }else if(/^QED\b/i.test(line)){
     if(!depth||line!=='QED.')return;
     depth--;words.push('\\qed')
   }else{
     const text=line.replace(/^Theorem-Definition\s+/i,'Introduce ').replace(/^Theorem\s+/i,'Conclude ');
     words.push(mapFormalAddresses(text,(token,alias,n)=>!alias&&addresses.get(n)||token))
   }
   addresses.set(String(numbers[k]),address)
 }
 if(!depth&&words.length)return 'Proof. '+words.join(' ')+' QED.'
}

function writeFoundProof(done,m,exact=false){
 const {original,i}=done.proposal;
 const step=done.meta[i]?.proofGroup?.steps.find(s=>s.easy&&!s.rest);
 const row=step&&m.rows[step.physical],result=row?.steps?.find(s=>s.step.easy)?.result;
 if(!result)return false;
 const text=exact?structuredSearchParagraph(result,step,done.meta):
   batchParagraph(result,step.physical,step,done.meta);
 if(!text||text===done.proposal.text)return false;
 // Automatic insertion can be deferred by preference. An alternative
 // after a failed check must always get its own independent verification.
 if(!exact&&!store.checkAfterSearch)return deferParagraph(done,i,text,compactStrategy(row));
 return checkProposal(original,i,text,{done,m,exact})
}
function failedTranscription(){
 failedOneProof('A proof was found, but the written steps could not be verified. The manuscript is unchanged.')
}

// An existing search instruction is the only text Find proof may replace.
function existingProofRequest(meta,i){
 const g=meta[i]?.proofGroup;
 if(!g?.automatic||!g.closed)return;
 const steps=g.steps.filter(s=>!s.comment);
 if(steps.length===1&&steps[0].easy&&!steps[0].rest)return steps[0]
}
