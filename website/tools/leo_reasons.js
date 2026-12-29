// Translate a reason into the same commands as the Source editor. The
// checker still resolves each citation in scope, checks supplied inputs and
// compares the result with the author's claim. Hints only guide proof search.
function leoReasonMask(text){
 // Preserve offsets while protecting the punctuation and words in formulas,
 // titles in parentheses, native [ADA] terms and explicit math spans.
 const chars=text.split(''),closer={'(':')','[':']','{':'}','⟨':'⟩'},stack=[];
 for(let i=0;i<chars.length;i++){
   const ch=chars[i],end=stack.at(-1);
   if(end&&ch===end){stack.pop();if(stack.length)chars[i]='_';continue}
   if(end)chars[i]='_';
   if(end==='$')continue;
   if(ch==='$'&&chars[i-1]!=='\\'&&text.indexOf('$',i+1)>=0)stack.push('$');
   else if(closer[ch])stack.push(closer[ch])
 }
 return chars.join('')
}
function leoReasonList(text,offset=0){
 const parts=[];let start=0;
 function take(end){
   const part=text.slice(start,end),raw=part.trim(),from=offset+start+part.indexOf(raw);
   parts.push({raw,from,to:from+raw.length})
 }
 for(const m of leoReasonMask(text).matchAll(/[,;]\s*(?:and\s+)?|\s+and\s+/gi)){
   take(m.index);start=m.index+m[0].length
 }
 take(text.length);return parts
}
function leoReasonInputs(text,mode,offset){
 // In “a for x” and “replace x by a” the order is opposite. A positional
 // input such as (z) ↦ (P(z)) is an abstraction, never an assignment.
 text=text.replace(/,?\s+respectively$/i,'').trim();
 const masked=leoReasonMask(text);
 const markers=Array.from(masked.matchAll(/\s+(?:in\s+place\s+of|for|(?:is\s+)?replaced\s+(?:by|with)|(?:is\s+)?set\s+to|(?:is\s+)?mapped\s+to|maps\s+to|becomes|as|by|with|to)\s+|\s*(?::=|↦|\|->|=)\s*/gi))
   .filter(m=>!(/^(?:↦|\|->)$/.test(m[0].trim())&&/(?:^|[,;]|\band)\s*\(_*\)\s*$/i.test(masked.slice(0,m.index))));
 const inputs=[],seen=new Set();
 function add(entry,slot){
   const {raw:value,from,to}=entry,parameter=slot?.raw||'';
   if(!value||slot&&(!parameter||seen.has(parameter)))return false;
   if(parameter)seen.add(parameter);
   inputs.push({value,parameter,from:offset+from,to:offset+to,
     ...(slot?{parameterFrom:offset+slot.from,parameterTo:offset+slot.to}:{})});return true
 }
 function assign(before,after,marker){
   if(!before||!after)return false;
   return /^(for|in\s+place\s+of)$/i.test(marker.trim())?add(before,after):add(after,before)
 }
 if(markers.length===1){
   const m=markers[0],next=m.index+m[0].length,before=leoReasonList(text.slice(0,m.index)),after=leoReasonList(text.slice(next),next);
   if(before.length!==after.length||!before.every((a,i)=>assign(a,after[i],m[0])))return;
 }else{
   let next=0;
   for(const piece of leoReasonList(text)){
     const {from,to}=piece,marker=markers[next];
     if(marker&&marker.index<to){
       const begin=marker.index+marker[0].length;
       if(marker.index<from||begin>=to||markers[++next]?.index<to)return;
       if(!assign(leoReasonList(text.slice(from,marker.index),from)[0],leoReasonList(text.slice(begin,to),begin)[0],marker[0]))return
     }else if(mode==='replace'||markers.length||!add(piece))return
   }
 }
 return inputs
}
function leoReasonHint(text){
 const name=text.toLowerCase().replace(/\s+/g,' ').replace(/^(?:the|an?) /,'');
 if(/^(?:citation|reiteration|repetition|restatement|assumption|hypothesis|premise|direct (?:citation|reference)|repeating (?:the )?(?:hypothesis|assumption|premise))$/.test(name))return 'citation';
 if(/^(?:application of (?:an? )?(?:inference|rule)|inference|deduction|modus ponens|(?:implication|conditional) elimination|detachment|(?:direct |simultaneous |universal )?(?:substitution|instantiation|speciali[sz]ation)|universal elimination|application)$/.test(name))return 'application of inference';
 if(/^(?:closure of (?:the |an? )?(?:sub)?argument|(?:implication|conditional) introduction|conditional proof|(?:closing|discharging) (?:the )?(?:subproof|subargument|assumption|hypothesis|argument)|discharge of (?:the )?(?:assumption|hypothesis))$/.test(name))return 'closure of argument';
 if(/^(?:introduction (?:via|by) equality|equality introduction|introduction of (?:a )?(?:new |fresh )?name|naming)$/.test(name))return 'introduction via equality';
 return ''
}
function leoReasonCommand(reason,body){
 const original=reason;
 let text=reason.trim().replace(/\.$/,'').trimEnd();
 const missing={error:'Name an earlier result or give the deduction that justifies this conclusion.'};
 const incomplete={error:'Give the substitution and the rule it applies to, for example “by substituting a for x in Theorem 1.2”.'};
 if(!body.trim())return {error:'Give the conclusion that this reason justifies.'};
 // “By” alone does not decide whether this is a citation, an application
 // or a method. Read the complete phrase before selecting a command.
 const lead=text.match(/^(?:by\s+(?:means|virtue|way)\s+of|(?:with|through)\s+the\s+(?:help|aid)\s+of|in\s+(?:view|light|consequence)\s+of|(?:on\s+(?:account|the\s+basis)|as\s+a\s+consequence|as\s+a\s+result)\s+of|(?:according|due|owing|thanks)\s+to|(?:based|relying)\s+on|(?:as\s+)?(?:it\s+)?follows\s+from|as\s+in|(?:because|since|given|as)\s+(?:of\s+)?(?:the\s+fact\s+)?that|because\s+of|by|using|via|from|since|as|because|given|through)(?:\s+|$)/i)?.[0]||'';
 text=text.slice(lead.length).trim();
 const explicitHint=/^by\s/i.test(lead)&&/^using\s+/i.test(text);
 const repeated=/^as\s+in/i.test(lead)||/^(?:citing|repeating|reiterating|restating|(?:a\s+)?(?:citation|reiteration|restatement)\s+of)\s+/i.test(text);
 const apply=/^(?:applying|(?:an?\s+)?application\s+of)\s+/i.test(text);
 const direct=leoReasonHint(text);
 let evidence='',inputs=[],calling='',specialise=false;
 function result(kind,phrase,reference='',sources=[],restatement=''){
   const references=[];
   let cursor=kind==='hint'?'Prove '.length+body.length+' by using '.length:
     evidence||kind==='citation'?'Conclude that '.length+body.length+' from '.length:'Conclude by '.length;
   for(const raw of sources){
     const from=original.indexOf(raw),commandFrom=phrase.indexOf(raw,cursor);
     if(from<0||commandFrom<0)continue;
     references.push({raw,from,to:from+raw.length,commandFrom,commandTo:commandFrom+raw.length});
     cursor=commandFrom+raw.length
   }
   for(const input of inputs){
     input.commandFrom=cursor+(input===inputs[0]?' with ':' and ').length;
     input.commandTo=cursor=input.commandFrom+input.value.length;
     if(input.parameter){
       input.parameterCommandFrom=cursor+' for '.length;
       input.parameterCommandTo=cursor=input.parameterCommandFrom+input.parameter.length
     }
   }
   return {kind,phrase,reference,references,inputs,restatement}
 }
 function hints(method,refs=''){
   const parts=refs?leoReasonList(refs).map(part=>part.raw):[];
   if(parts.some(part=>!part))return missing;
   const args=[method,...parts].filter(Boolean).join(', ');
   return result('hint','Prove '+body+' by using '+args,'',parts)
 }
 if(direct)return hints(direct);
 text=text.replace(/^(?:(?:making\s+)?use\s+of|using|invoking|applying|employing|appealing\s+to|referring\s+to|citing|repeating|reiterating|restating|(?:the\s+|an?\s+)?(?:citation|reiteration|restatement|application)\s+of|we\s+have(?:\s+that)?|we\s+know(?:\s+that)?|it\s+is\s+known\s+that)\s+/i,'');
 if(!text)return missing;
 const hint=leoReasonHint(text);
 if(hint)return hints(hint);
 const method=/\s+(?:using|with|on|from|to|applied\s+to|based\s+on)\s+/i.exec(leoReasonMask(text));
 if(method){
   const name=leoReasonHint(text.slice(0,method.index));
   if(name)return hints(name,text.slice(method.index+method[0].length))
 }
 // A supplied fact is checked in the current scope. It never becomes a
 // fresh assumption just because the author used “because” or “since”.
 const since=/,?\s+(?:since|because|given\s+that|from|using)\s+(?:that\s+)?/i.exec(leoReasonMask(text));
 const by=/,?\s+by\s+(?:applying\s+)?/i.exec(leoReasonMask(text));
 if(by&&/^(?:from|since|because|as|given)\b/i.test(lead)&&!/\breplac(?:e|ed|ing)\b/i.test(text.slice(0,by.index))){
   evidence=text.slice(0,by.index);text=text.slice(by.index+by[0].length)
 }else if(since){
   evidence=text.slice(since.index+since[0].length);text=text.slice(0,since.index)
 }
 const keepWitness=/,?\s+calling\s+/i.exec(leoReasonMask(text));
 if(keepWitness){
   calling=' calling '+text.slice(keepWitness.index+keepWitness[0].length);
   text=text.slice(0,keepWitness.index)
 }
 const assignment=/^(?:(?:the\s+)?(?:simultaneous\s+)?substitution(?:\s+of)?|substitut(?:e|ing)|replac(?:e|ing)|setting|putting|taking|letting|instantiating|speciali[sz]ing|(?:the\s+)?(?:instantiation|speciali[sz]ation)\s+of)\b\s*/i;
 const first=assignment.exec(text);
 let inputText='',mode='',inputAt=0;
 if(first){
   const rest=text.slice(first[0].length);
   const inside=/^(?:in|into|on)\s+|,?\s+(?:in|into)\s+(?!place\s+of\b)/i.exec(leoReasonMask(rest));
   if(inside){
     inputAt=original.indexOf(text)+first[0].length;
     inputText=rest.slice(0,inside.index);text=rest.slice(inside.index+inside[0].length)
   }else if(/^(?:instantiat|speciali[sz]|(?:the\s+)?(?:instantiation|speciali[sz]ation))/i.test(first[0])){
     specialise=/speciali[sz]/i.test(first[0]);
     text=rest
   }else return incomplete;
   if(/^replac/i.test(first[0]))mode='replace'
 }
 const params=/,?\s+(?:with|where|at|under(?:\s+the)?\s+substitution|(?:by\s+)?(?:substituting|replacing|setting|putting|taking|letting))\s+/i.exec(leoReasonMask(text));
 if(params){
   if(inputText)return incomplete;
   inputText=text.slice(params.index+params[0].length);
   inputAt=original.indexOf(text)+text.length;
   text=text.slice(0,params.index).trimEnd();
   if(/\breplacing\b/i.test(params[0])||/^replacing\s+/i.test(inputText))mode='replace';
   inputText=inputText.replace(assignment,'');
   inputAt-=inputText.length
 }
 if(inputText){
   inputs=leoReasonInputs(inputText,mode,inputAt);
   if(!inputs?.length)return incomplete
 }else if(params||mode==='replace')return incomplete;
 if(!text||/^(?:using|with|applying|citing|substituting|replacing)$/i.test(text))return missing;
 const to=/(?:\s+applied\s+to|\s+to)\s+/i.exec(leoReasonMask(text));
 if(to&&(apply||/applied/i.test(to[0]))){
   if(evidence)return {error:'Give the premises for this application together, after “from”.'};
   evidence=text.slice(to.index+to[0].length);text=text.slice(0,to.index)
 }
 if(specialise&&(evidence||calling))return {error:'A specialisation retains its premises and witnesses. Use “applying” for an inference with evidence.'};
 const sources=leoReasonList(text).map(p=>p.raw),facts=evidence?leoReasonList(evidence).map(p=>p.raw):[];
 const supplied=inputs.length||calling||specialise;
 if(!supplied&&!evidence){
   if(explicitHint||sources.length>1&&!repeated&&!/^from\b/i.test(lead))return hints('',text)
 }
 const ref=text;
 const restatement='Conclude that '+body+' from '+ref;
 const fact=/^(?:(?:Assumption|Conclusion|Step)\s+\d|the\s+\S+\s+part\s+of\b)/i.test(ref);
 const literal=/[()∈⊆=→↔∧∨⊢<>]|\b(?:true|false|contradiction)\b/.test(ref)&&!ref.startsWith('(');
 if(!supplied&&!evidence&&(repeated||!apply&&(fact||literal||/^from\b/i.test(lead)&&sources.length>1))){
   return result('citation',restatement,ref,sources,restatement)
 }
 const rule=(specialise?'specialising ':'')+ref+(inputs.length?' with '+inputs.map(({value,parameter})=>value+(parameter?' for '+parameter:'')).join(' and '):'')+calling;
 const phrase=evidence?'Conclude that '+body+' from '+evidence+' by '+rule:'Conclude by '+rule+': '+body;
 return result('application',phrase,ref,[...facts,ref],!supplied&&!evidence?restatement:'')
}
