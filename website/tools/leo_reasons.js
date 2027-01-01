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
// Older kernels read “by citation” as a search hint. The selected
// reader kernel controls this for imported manuscripts as well.
function leoExplicitRules(){
 return typeof kernelVersion==='undefined'||Number(kernelVersion)>=64
}
function leoReasonHint(text){
 const name=text.toLowerCase().replace(/\s+/g,' ').replace(/^(?:the|an?) /,'');
 if(/^(?:citation|reiteration|repetition|restatement|assumption|hypothesis|premise|direct (?:citation|reference)|repeating (?:the )?(?:hypothesis|assumption|premise))$/.test(name))return 'citation';
 if(/^(?:application of (?:an? )?(?:inference|rule)|inference|deduction|modus ponens|(?:implication|conditional) elimination|detachment|(?:direct |simultaneous |universal )?(?:substitution|instantiation|speciali[sz]ation)|universal elimination|application)$/.test(name))return 'application of inference';
 if(/^(?:closure of (?:the |an? )?(?:sub)?argument|(?:implication|conditional) introduction|conditional proof|(?:closing|discharging) (?:the )?(?:subproof|subargument|assumption|hypothesis|argument)|discharge of (?:the )?(?:assumption|hypothesis))$/.test(name))return 'closure of argument';
 if(/^(?:introduction (?:via|by) equality|equality introduction|introduction of (?:a )?(?:new |fresh )?name|naming)$/.test(name))return 'introduction via equality';
 return ''
}
// “Substitute x for the second y in F(y,y)” and “replace the
// second y with x in F(y,y)” specify the same directed operation.
// Retain the original order for ink. The checker sees old, new, position.
function leoDirectedSubstitution(original,body){
 const mask=leoReasonMask(original);
 const part=(from,to)=>({raw:original.slice(from,to),from,to});
 // The source can precede the instruction, follow it or sit between
 // the original term and its replacement. Only top-level words count.
 const before=/^((?:in|from|since)\s+)([^,;]+?)[,;]\s+/i.exec(mask);
 const support=!before&&/^((?:(?:now|next|then)[,:]?\s+)?(?:we\s+)?(?:by\s+)?(?:use|using)\s+)(.+?)(?:\s+to\s+|[,;]\s+)(?=(?:substitut|replac))/i.exec(mask);
 const cited=support&&part(support[1].length,support[1].length+support[2].length);
 const offset=before?.[0].length||support?.[0].length||0;
 const lead=/^(?:(?:now|next|then|finally)[,:]?\s+)?(?:(?:we|i|one)\s+(?:(?:can|now|then|next|may)\s+)?)?(?:(?:by|via|using)\s+)?(?:the\s+)?(substitut(?:e|ing|ion\s+of)|replac(?:e|ing|ement\s+of))\s+/i.exec(mask.slice(offset));
 if(!lead)return;
 const replace=/^replac/i.test(lead[1]);
 const swap=replace?/\s+(?:by|with)\s+/i:/\s+(?:for|in\s+(?:the\s+)?place\s+of)\s+/i;
 const left=offset+lead[0].length,tail=mask.slice(left);
 let join=swap.exec(tail);
 // Two occurrences of "in" give a pair of terms and a source.
 // The source and any stated target determine the direction. A single
 // "in" can still introduce the inputs of a named rule.
 const short=!join&&!replace&&/\s+in\s+/i.exec(tail);
 if(short)join=short;
 if(!join)return;
 const right=left+join.index+join[0].length;
 const where=/\s+in(?:to)?(?!\s+(?:the\s+)?place\s+of\b)\s+/i.exec(short?mask.slice(right):tail);
 if(short&&where)where.index+=right-left;
 let a=part(left,left+join.index),b=part(right,original.length),source;
 if(before){
   const start=before[1].length;
   source=part(start,start+before[2].length)
 }else if(where){
   const start=left+where.index,end=start+where[0].length;
   if(where.index<join.index){
     a=part(left,start);
     source=part(end,left+join.index)
   }else{
     b=part(right,start);
     source=part(end,original.length)
   }
 }else return;
 const label=s=>/^(?:(?:Assumption|Step|Conclusion)\s+\d+|@[\d.]+|\[[\d.]+\])(?:#\d+)?$/i.test(s);
 // A result title with inputs is handled as a rule application.
 if(!label(source.raw)&&!/[=()∈⊆≠<>→↔∧∨⇒⇔¬]/u.test(source.raw))return;
 const ordinal=/^(?:the\s+)?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(?:st|nd|rd|th))\s+(?:occurrence\s+of\s+)?/i;
 const oldFirst=replace||short&&!ordinal.test(b.raw);
 let old=oldFirst?a:b;
 const value=oldFirst?b:a;
 const index=ordinal.exec(old.raw);
 let occurrence=0;
 if(index){
   const name=index[1].toLowerCase();
   occurrence=parseInt(name,10)||'first second third fourth fifth sixth seventh eighth ninth tenth'.split(' ').indexOf(name)+1;
   if(!Number.isSafeInteger(occurrence)||occurrence<1)return {error:'Number occurrences from 1, reading from left to right.'};
   old=part(old.from+index[0].length,old.to)
 }
 if(!old.raw||!value.raw)return {error:'Give the term to replace and its replacement.'};
 const prefix=body?'Conclude that '+body+' from ':'Conclude from ';
 const operation=short&&!index?'exchanging':'of';
 let phrase=prefix+source.raw+' by substitution '+operation+' '+old.raw+' with '+value.raw+(occurrence?' at occurrence '+occurrence:'');
 const terms=[old,value],references=[];
 if(label(source.raw))references.push({...source,commandFrom:prefix.length,commandTo:prefix.length+source.raw.length});
 else terms.push(source);
 if(cited){
   phrase+=' using ';
   if(label(cited.raw))references.push({...cited,commandFrom:phrase.length,commandTo:phrase.length+cited.raw.length});
   else terms.push(cited);
   phrase+=cited.raw
 }
 return {kind:'substitution',phrase,reference:'',references,inputs:[],terms,source:source.raw,occurrence}
}
// A substitution in a stated fact is different from supplying inputs to
// a named rule. Keep both expressions and their original source spans.
// The worker must establish the fact and check the equality application.
function leoEqualityReason(original,body){
 const explicit=/\b(?:substitut(?:ion|ing|e)|replac(?:ement|ing|e))\b/i.test(original);
 if(!explicit&&!original.includes('='))return;
 const directed=leoDirectedSubstitution(original,body);
 if(directed)return directed;
 const text=original.trim().replace(/\.$/,'').trimEnd(),mask=leoReasonMask(text);
 const base=original.indexOf(text);
 const factLead=/^(?:since|because(?:\s+of)?|from|given|as|using)\s+(?:(?:the\s+fact\s+)?that\s+)?(?:we\s+(?:have|know)(?:\s+that)?\s+)?/i;
 const methodLead=/^(?:(?:by|via|using|through)\s+)?(?:(?:the\s+)?(?:rule|principle)\s+of\s+)?(?:the\s+)?(?:(?:direct|equality)\s+)?(?:substitution|replacement|substitut(?:ing|e)|replac(?:ing|e))\b/i;
 const piece=(a,b=text.length)=>{
   const raw=text.slice(a,b).trim().replace(/[,;]$/,'').trimEnd();
   const from=base+a+text.slice(a,b).indexOf(raw);
   return {raw,from,to:from+raw.length}
 };
 let fact,method,details;
 const intro=factLead.exec(mask);
 if(intro){
   const split=/[,;]?\s+(?=(?:by|using|via|through|substituting|replacing)\s+)/ig;
   split.lastIndex=intro[0].length;
   for(let m;(m=split.exec(mask));){
     // "Since P(y) is true, we obtain P(x) by x=y." The first
     // clause supplies the fact and the second reason fixes the equality.
     const tail=mask.slice(split.lastIndex);
     if(!explicit&&/^(?:by|using|via)\s+/i.test(tail)&&leoStatedEquality(tail)){
       const assertion=mask.slice(intro[0].length,m.index).replace(/\s+(?:is\s+true|holds)$/i,'');
       fact=piece(intro[0].length,intro[0].length+assertion.length);
       method='substitution';details=piece(split.lastIndex);break
     }
     const found=methodLead.exec(mask.slice(split.lastIndex));
     if(!found)continue;
     fact=piece(intro[0].length,m.index);method=found[0];
     details=piece(split.lastIndex+method.length);break
   }
 }
 if(!fact){
   method=methodLead.exec(mask)?.[0];
   if(!method)return;
   const tail=mask.slice(method.length);
   const split=/[,;]?\s+(?:since|because|from|in(?:to)?(?!\s+place\s+of))\s+(?:that\s+)?/i.exec(tail);
   if(!split)return;
   details=piece(method.length,method.length+split.index);
   fact=piece(method.length+split.index+split[0].length);
 }
 // “By substitution in Lemma 1.2” still applies a cited rule. A method
 // with no supplied fact is still a search hint.
 const label=s=>/^(?:(?:Assumption|Step|Conclusion)\s+\d+|@[\d.]+|\[[\d.]+\])(?:#\d+)?$/i.test(s);
 if(!fact.raw||!(label(fact.raw)||/[=()∈⊆≠<>→↔∧∨⇒⇔¬]/u.test(fact.raw))||
    /^(?:the\s+)?(?:Lemma|Theorem|Definition|Axiom|Proposition|Rule|Corollary)\b/i.test(fact.raw))return;
 const terms=[],references=[];
 let phrase='Conclude that '+body+' from ';
 function operand(part){
   if(label(part.raw))references.push({...part,commandFrom:phrase.length,commandTo:phrase.length+part.raw.length});
   else terms.push(part);
   phrase+=part.raw
 }
 operand(fact);
 phrase+=' by substitution';
 if(details.raw){
   const head=details.raw.match(/^(?:(?:of|with|using|via|from|by)\s+)?(?:the\s+)?(?:equality\s+)?/i)[0];
   const raw=details.raw.slice(head.length),at=details.from+head.length;
   if(!raw)return;
   const args=leoReasonInputs(raw,/replac/i.test(method)?'replace':'',at);
   if(label(raw)||/^(?:with|using|via|from|by)\s/i.test(head)&&raw.includes('=')){
     phrase+=' with ';operand({raw,from:at,to:at+raw.length})
   }else if(args?.length===1&&args[0].parameter){
     const {value,from,to,parameter,parameterFrom,parameterTo}=args[0];
     phrase+=' with ';
     operand({raw:parameter,from:parameterFrom,to:parameterTo});
     phrase+='=';operand({raw:value,from,to})
   }else if(args?.length===1&&/^of\s/i.test(head)){
     phrase+=' of ';operand({raw,from:at,to:at+raw.length})
   }else return
 }
 return {kind:'substitution',phrase,reference:'',references,inputs:[],terms,source:fact.raw}
}
// A local number can name a fact or an inference. Use the reader's own
// label table, including its treatment of unnumbered steps. This only
// chooses the operation to check. Scope and evidence belong to the kernel.
function leoLocalRule(group,ref,body){
 if(!group||!ref)return false;
 const local=ref.match(/^(Assumption|Conclusion|Step)\s+(\d+(?:\.\d+)*)$/i);
 if(!local)return false;
 const key=local[1].toLowerCase()==='step'?local[2]:
   local[1][0].toUpperCase()+local[1].slice(1).toLowerCase()+' '+local[2];
 const step=stepNumbers(group).byNumber.get(key);
 if(!step)return false;
 if(step.cmd==='proof'||step.close)return true;
 const line=step.line.text.trim().replace(/\.$/,'');
 const statement=line.replace(/^(?:assume|conclude|prove)\s+(?:that\s+)?/i,'');
 if(statement.replace(/\s+/g,'')===body.replace(/\s+/g,''))return false;
 // A citation with no printed conclusion may itself supply a rule.
 return /^(?:by\s+[^:]+$|(?:as in|speciali[sz]ing)\s+)|[∀⇒⇔]|\b(?:for (?:any|every|each|all)|if|implies|iff)\b/i.test(statement)
}
// Protect the longest matching declared title while separating its
// evidence and inputs. For example, the first "with" in "functions with
// a one-sided inverse with f, g" belongs to the name. The regular citation
// resolver still checks visibility, uniqueness and the requested direction.
const leoTitleIndexes=new WeakMap();
function leoReasonTitle(rows,text){
 if(!rows||!text)return '';
 const prefix=text.match(/^[A-Za-z_]\w*\.(?=\S)/)?.[0]||'';
 const value=text.slice(prefix.length),word=citationWord(value);
 let index=leoTitleIndexes.get(rows);
 if(!index)leoTitleIndexes.set(rows,index={end:0,names:new Map(),arguments:new Set()});
 for(;index.end<rows.length;index.end++){
   const row=rows[index.end];
   if(!row?.name||!citationLabels[row.cmd]||row.cmd==='notation')continue;
   if(row.cmd==='proof')index.arguments.add(citationKey(row.name));
   const key=citationWord(row.name);
   if(!index.names.has(key))index.names.set(key,new Set());
   index.names.get(key).add(row.name)
 }
 let longest='';
 function consider(name){
   if(!name||name.length<=longest.length||!plainTitle(name))return;
   if(citationKey(value.slice(0,name.length))===citationKey(name)&&
      /^(?:$|#\d+|,|\s)/.test(value.slice(name.length)))longest=name
 }
 if(!prefix)for(const name of index.names.get(word)||[])consider(name);
 for(const j of citationBuckets(publicCitations).get(word)||[]){
   const entry=publicCitations[j];
   if(!prefix||prefix===entry.prefix)consider(entry.name)
 }
 return longest?text.slice(0,prefix.length+longest.length):''
}
function leoStatedEquality(mask){
 return /(?<![=:<>])=(?!=|>)/.test(mask)&&
   !/[,;]|\b(?:with|where|since|substituting|replacing|setting|and|for)\b/i.test(mask)
}
function leoReasonCommand(reason,body,group,rows,implicit=false){
 const original=reason;
 let text=reason.trim().replace(/\.$/,'').trimEnd();
 const missing={error:'Name an earlier result or give the deduction that justifies this conclusion.'};
 const incomplete={error:'Give the substitution and the rule it applies to, for example “by substituting a for x in Theorem 1.2”.'};
 if(!implicit&&!body.trim())return {error:'Give the conclusion that this reason justifies.'};
 const unspecified={error:'This method needs a target. Give a conclusion, cite a specific rule or specify what to substitute and where.'};
 const from=implicit?'Conclude from ':'Conclude that '+body+' from ';
 const equality=implicit?leoDirectedSubstitution(original,body):leoEqualityReason(original,body);
 if(equality&&!(equality.kind==='substitution'&&leoLocalRule(group,equality.source,body)&&
    /\b(?:for|replacing|substituting|in place of)\b|:=/i.test(text)))return equality;
 // “By” alone does not decide whether this is a citation, an application
 // or a method. Read the complete phrase before selecting a command.
 const lead=text.match(/^(?:by\s+(?:means|virtue|way)\s+of|(?:with|through)\s+the\s+(?:help|aid)\s+of|in\s+(?:view|light|consequence)\s+of|(?:on\s+(?:account|the\s+basis)|as\s+a\s+consequence|as\s+a\s+result)\s+of|(?:according|due|owing|thanks)\s+to|(?:based|relying)\s+on|(?:as\s+)?(?:it\s+)?follows\s+from|as\s+in|(?:because|since|given|as)\s+(?:of\s+)?(?:the\s+fact\s+)?that|because\s+of|by|using|via|from|since|as|because|given|through)(?:\s+|$)/i)?.[0]||'';
 text=text.slice(lead.length).trim();
 const explicitHint=/^by\s/i.test(lead)&&/^using\s+/i.test(text);
 const repeated=/^as\s+in/i.test(lead)||/^(?:cite|repeat|restate|citing|repeating|reiterating|restating|(?:a\s+)?(?:citation|reiteration|restatement)\s+of)\s+/i.test(text);
 const apply=/^(?:apply|applying|(?:an?\s+)?application\s+of)\s+/i.test(text);
 // A bare equality can transport an earlier assertion in scope, in
 // either clause order. A literal repetition remains a citation. “Since
 // x=x” supplies the source to rewrite, not an instruction to replace x by x.
 const causal=/^(?:from|since|because(?:\s+of)?|given|as|(?:since|because|given|as)\s+(?:the\s+fact\s+)?that)\s+$/i.test(lead);
 if(!implicit&&!apply&&!repeated&&!explicitHint&&text.includes('=')&&
    (causal||/^(?:by|using|via)\s+$/i.test(lead))&&
    text.replace(/\s/g,'')!==body.replace(/\s/g,'')&&!leoReasonTitle(rows,text)){
   const mask=leoReasonMask(text);
   if(leoStatedEquality(mask)&&!/\b(?:by|using|via)\b/i.test(mask)){
     const from=original.indexOf(text,lead.length),at=mask.indexOf('=');
     const source=causal&&text.slice(0,at).replace(/\s/g,'')===text.slice(at+1).replace(/\s/g,'');
     const phrase='Conclude that '+body+(source?' from '+text+' by substitution':' by substitution with '+text);
     return {kind:'substitution',phrase,references:[],inputs:[],terms:[{raw:text,from,to:from+text.length}]}
   }
 }
 const direct=leoReasonHint(text);
 let evidence='',inputs=[],calling='',specialise=false;
 function result(kind,phrase,reference='',sources=[],restatement=''){
   const references=[];
   let cursor=kind==='hint'?'Prove '.length+body.length+' by using '.length:
     evidence||kind==='citation'?from.length:'Conclude by '.length;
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
   // A bare method label cannot supply a goal for proof search.
   if(implicit)return unspecified;
   const parts=refs?leoReasonList(refs).map(part=>part.raw):[];
   if(parts.some(part=>!part))return missing;
   const args=[method,...parts].filter(Boolean).join(', ');
   return result('hint','Prove '+body+' by using '+args,'',parts)
 }
 // A named rule on a deduction is mandatory. Keep explicit search
 // requests ("by using ...") and named references on their usual paths.
 if(leoExplicitRules()&&/^by\s+$/i.test(lead)&&/^(?:citation|closure)$/i.test(text)){
   const rule=text.toLowerCase();
   return implicit?unspecified:result(rule,'Conclude !'+rule+' '+body)
 }
 if(direct)return hints(direct);
 text=text.replace(/^(?:(?:making\s+)?use\s+of|use|invoke|apply|cite|repeat|restate|using|invoking|applying|employing|appealing\s+to|referring\s+to|citing|repeating|reiterating|restating|(?:the\s+|an?\s+)?(?:citation|reiteration|restatement|application)\s+of|we\s+have(?:\s+that)?|we\s+know(?:\s+that)?|it\s+is\s+known\s+that)\s+/i,'');
 if(!text)return missing;
 const title=leoReasonTitle(rows,text);
 // Honour a named citation first. Otherwise the checker can establish
 // a reflexive equality directly, just as it can inside a substitution.
 if(!title&&!apply&&!repeated&&!explicitHint&&/^reflexivity(?:\s+of\s+equality)?$/i.test(text)&&
    /^(?:by|using|via)\s+$/i.test(lead))
   return implicit?unspecified:result('reflexivity','Conclude that '+body+' by reflexivity');
 // Keep every character offset for the notebook and the Fitch panel.
 const syntax=()=>title&&text.startsWith(title)?
   '_'.repeat(title.length)+leoReasonMask(text.slice(title.length)):leoReasonMask(text);
 const hint=leoReasonHint(text);
 if(hint)return hints(hint);
 const method=/\s+(?:using|with|on|from|to|applied\s+to|based\s+on)\s+/i.exec(syntax());
 if(method){
   const name=leoReasonHint(text.slice(0,method.index));
   if(name)return hints(name,text.slice(method.index+method[0].length))
 }
 // A supplied fact is checked in the current scope. It never becomes a
 // fresh assumption just because the author used “because” or “since”.
 const since=/,?\s+(?:since|because|given\s+that|from|using)\s+(?:that\s+)?/i.exec(syntax());
 const by=/,?\s+by\s+(?:applying\s+)?/i.exec(syntax());
 if(by&&/^(?:from|since|because|as|given)\b/i.test(lead)&&!/\breplac(?:e|ed|ing)\b/i.test(text.slice(0,by.index))){
   evidence=text.slice(0,by.index);text=text.slice(by.index+by[0].length)
 }else if(since){
   evidence=text.slice(since.index+since[0].length);text=text.slice(0,since.index)
 }
 const keepWitness=/,?\s+calling\s+/i.exec(syntax());
 if(keepWitness){
   calling=' calling '+text.slice(keepWitness.index+keepWitness[0].length);
   text=text.slice(0,keepWitness.index)
 }
 const assignment=/^(?:(?:the\s+)?(?:simultaneous\s+)?substitution(?:\s+of)?|substitut(?:e|ing)|replac(?:e|ing)|setting|putting|taking|letting|instantiat(?:e|ing)|speciali[sz](?:e|ing)|(?:the\s+)?(?:instantiation|speciali[sz]ation)\s+of)\b\s*/i;
 const first=assignment.exec(syntax());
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
 const params=/,?\s+(?:with|where|at|under(?:\s+the)?\s+substitution|(?:by\s+)?(?:substituting|replacing|setting|putting|taking|letting))\s+/i.exec(syntax());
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
 const to=/(?:\s+applied\s+to|\s+to)\s+/i.exec(syntax());
 if(to&&(apply||/applied/i.test(to[0]))){
   if(evidence)return {error:'Give the premises for this application together, after “from”.'};
   evidence=text.slice(to.index+to[0].length);text=text.slice(0,to.index)
 }
 if(specialise&&(evidence||calling))return {error:'A specialisation retains its premises and witnesses. Use “applying” for an inference with evidence.'};
 const sources=title&&text===title?[text]:leoReasonList(text).map(p=>p.raw),facts=evidence?leoReasonList(evidence).map(p=>p.raw):[];
 const supplied=inputs.length||calling||specialise;
 if(!supplied&&!evidence){
   if(!implicit&&(explicitHint||sources.length>1&&!repeated&&!/^from\b/i.test(lead)))return hints('',text)
 }
 const ref=text;
 const restatement=from+ref;
 const fact=/^(?:(?:Assumption|Conclusion|Step)\s+\d|the\s+\S+\s+part\s+of\b)/i.test(ref);
 const literal=/[()∈⊆=→↔∧∨⊢<>]|\b(?:true|false|contradiction)\b/.test(ref)&&!ref.startsWith('(');
 // An argument heading names its exported statement. A bare citation can
 // repeat that statement or use it as a rule. “Applying” always means the latter.
 const localApplication=!supplied&&!evidence&&!apply&&!repeated&&/^(?:by|from|using|via|since|because)\b/i.test(lead)&&
   (/^Argument\s+(?:[A-Z]+\d*\.)?\d/i.test(ref)||leoTitleIndexes.get(rows)?.arguments.has(citationKey(ref.replace(/^\((.*)\)$/,'$1')))||
    fact&&leoLocalRule(group,ref,body));
 if(!supplied&&!evidence&&(repeated||!apply&&!localApplication&&(fact||literal||(implicit||/^from\b/i.test(lead))&&sources.length>1))){
   return result('citation',restatement,ref,sources,restatement)
 }
 const rule=(specialise?'specialising ':'')+ref+(inputs.length?' with '+inputs.map(({value,parameter})=>value+(parameter?' for '+parameter:'')).join(' and '):'')+calling;
 const phrase=evidence?from+evidence+' by '+rule:'Conclude by '+rule+(implicit?'':': '+body);
 const command=result('application',phrase,ref,[...facts,ref],!supplied&&!evidence?restatement:'');
 if(localApplication)command.localApplication=true;
 return command
}
