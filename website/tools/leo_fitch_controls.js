// A Fitch view owns its filters and its translation cache. None of these
// controls dispatch an edit, change language tabs or start proof search.
function fitchControls(page,proof,view,group,scope,entries,range){
 const doc=view.state.doc,toolbar=el('div','fitchControls');
 const state={filter:'searched',language:'notebook',reason:false};
 const info=el('div','fitchTip fitchNotice');
 info.setAttribute('role','status');info.hidden=true;
 const cache=new Map();
 let generation=0,results,verdict;
 function options(key,title,choices){
   const strip=el('div','fitchChoices');
   strip.setAttribute('role','group');strip.setAttribute('aria-label',title);
   for(const [value,label,hint] of choices){
     const btn=el('button','',label);
     btn.type='button';btn.dataset[key]=value;btn.title=hint;
     btn.setAttribute('aria-pressed',String(value===state[key]));
     btn.onclick=()=>{
       if(value===state[key])return;
       state[key]=value;
       for(const b of strip.children)b.setAttribute('aria-pressed',String(b===btn));
       paint()
     };
     strip.append(btn)
   }
   toolbar.append(strip)
 }
 options('filter','Proof steps',[
   ['hidden','Hidden','Only implicit steps supplied while reading the Notebook'],
   ['searched','Searched','All steps, including the proofs found by the engines'],
   ['visible','Visible','Only steps visible in the Notebook']
 ]);
 const reason=el('button','fitchReasonToggle','Reason');
 reason.type='button';reason.title='Show how each conclusion follows';
 reason.setAttribute('aria-pressed','false');
 reason.onclick=()=>{state.reason=!state.reason;reason.setAttribute('aria-pressed',String(state.reason));paint()};
 toolbar.append(reason);
 options('language','Proof language',[
   ['notebook','Notebook','Read the argument in words'],
   ['ada','[ADA]','Read the native [ADA] argument'],
   ['python','Python','Read the Python proof commands']
 ]);
 page.insertBefore(toolbar,page.querySelector('.fitchLegend'));
 page.insertBefore(info,proof);
 function show(box,code,why){
   let wrap=box.querySelector('.fitchContent');
   const sentence=box.querySelector('.fitchSentence');
   if(!wrap){
     wrap=el('span','fitchContent');sentence.before(wrap);
     wrap.append(sentence,el('code','fitchCode'),el('span','fitchReasonText'))
   }
   const source=wrap.querySelector('.fitchCode'),note=wrap.querySelector('.fitchReasonText');
   sentence.hidden=code!=null;source.hidden=!sentence.hidden;
   if(source.textContent!==(code||''))source.textContent=code||'';
   note.hidden=!why;
   if(note.textContent!==(why||''))note.textContent=why||'';
   box.hidden=false
 }
 function justification(e){
   const {step,at}=e,r=results.get(step.n);
   if(step.comment||step.cmd==='goal'||step.cmd==='qed'||step.cmd==='assume'||r?.kind==='assume')return '';
   if(!r&&verdict?.state==='confirmed')return 'Confirmed by the saved proof certificate.';
   const tmp=el('div');
   const explicitSource=fitchReason(tmp,group,scope,step,at,results,verdict,true);
   const rule=tmp.querySelector('.fitchRule')?.textContent;
   const explanation=tmp.querySelector('.fitchExplanation')?.textContent;
   // An identical local fact must not change the author's stated source.
   if(r?.argumentClosure||r?.emptyConclusion||rule==='Citation'&&explicitSource)return explanation||rule;
   if(rule==='Citation'&&r?.value){
     const value=partsOf(r.value);
     // An input and a premise often share an address. A citation of just
     // the premise should still identify the relevant assumption.
     if(value.length===1){
       const prior=group.steps.slice(0,at).reverse().find(t=>{
         const row=results.get(t.n);
         return t.stamp&&verifiedResult(row)&&row.value&&t.visibleIn.every((n,j)=>step.path[j]===n)&&
           partsOf(row.value).some((v,i)=>v===value[0]&&(!row.factParts||row.factParts.includes(i+1)))
       });
       const label=prior&&stepLabel(group,prior.stamp);
       if(label)return 'By '+label+'.'
     }
   }
   const address=r?.economy?.observationNumber;
   if(address){
     const prefix=address.match(/^[A-Za-z_]\w*\./)?.[0]||'';
     const source=prefix?importedSource.get(prefix):structure(doc).rows;
     const origin=source?.find(s=>!s.depth&&prefix+s.n===address);
     if(origin){
       const labels=displayNumbering(source);
       if(labels.kind(origin)==='Observation')
         return 'By '+prefix+'Observation '+labels.stamp(origin)+(origin.name?' ('+origin.name+')':'')+'.'
     }
   }
   if(rule==='Computed proof'&&e.search.length){
     const refs=[...new Set(e.search.flatMap(({row})=>
       [...row.text.matchAll(/\b(?:by|as in)\s+((?:Axiom|Definition|Lemma|Theorem|Proposition|Observation|Assumption|Conclusion|Corollary)\s+\d+(?:\.\d+)*)/g)].map(m=>m[1])))];
     if(refs.length)return 'By '+refs.join(' and ')+'.';
     return e.search.at(-1).row.reason||explanation
   }
   if(!explanation&&r?.rule)return 'Apply '+r.rule+(r.inputs?.length?' with '+r.inputs.join(', '):'')+'.';
   return explanation||rule||''
 }
 function addSearch(entry,r){
   if(entry.searchResult===r&&entry.search)return;
   entry.searchBlock?.remove();entry.searchBlock=null;entry.search=[];entry.searchResult=r;
   const rows=entry.step.argumentContinuation?[]:fitchSearchedSteps(entry.step,r);
   if(!rows.length)return;
   const block=el('div','fitchScope fitchSearch'),stack=[block];
   entry.searchBlock=block;entry.box.after(block);
   for(const row of rows){
     const depth=Math.max(0,row.depth||0);
     stack.length=Math.min(stack.length,depth+1);
     while(stack.length<=depth){
       const level=el('div','fitchScope');
       stack.at(-1).append(level);stack.push(level)
     }
     const box=el('details','fitchStep'),head=el('summary'),panel=el('div','fitchDetail');
     box.dataset.origin='search';
     head.append(icon('chevron-right'),el('span','fitchSentence',row.text),el('span','fitchNumber','Searched'));
     panel.append(el('strong','fitchRule',row.reason||'Proof search'));
     if(row.ada||row.displayAda)panel.append(el('code','fitchDeclaration',row.ada||row.displayAda));
     box.append(head,panel);stack.at(-1).append(box);
     fitchLineStatus(box,{},r,verdict);
     entry.search.push({box,row})
   }
 }
 // A successful check may discover subarguments between the author's
 // lines. Keep those lines, their labels and the open detail panels intact.
 // Only the additional boxes and scope bars belong to the inferred proof.
 const baseIndent=proof.style.getPropertyValue('--indent');
 let boundaries=[];
 function fitBoundaries(){
   const changed=entries.some(e=>!e.step.argumentContinuation&&e.inferred!==results.get(e.step.n)?.leoBoundaries);
   if(!changed)return;
   for(const {box} of boundaries)box.remove();
   boundaries=[];
   for(const scope of [...proof.querySelectorAll('.fitchInferredScope')].reverse())
     scope.replaceWith(...scope.childNodes);
   const owners=new Map(),parents=new Set();
   for(const e of entries){
     if(e.step.argumentContinuation)continue;
     e.inferred=results.get(e.step.n)?.leoBoundaries;
     if(!e.inferred?.length)continue;
     // The scope starts at the first row of the pair. Inferred inputs
     // precede their premise, inferred conclusions follow their instruction.
     const first=e.implied&&!e.implied.dataset.conclusion?e.implied:e.box;
     owners.set(first,e);parents.add(first.parentNode)
   }
   let maxDepth=0;
   for(const parent of parents){
     const stack=[parent];
     for(const node of [...parent.children]){
       const owner=owners.get(node);
       for(const row of owner?.inferred||[]){
         const open=row.kind==='proof';
         if(!open&&row.kind!=='qed')continue;
         if(!open&&stack.length>1)stack.pop();
         const box=el('details','fitchStep fitchBoundary'),head=el('summary'),panel=el('div','fitchDetail');
         box.dataset.origin='ada';box.dataset.boundary=row.kind;
         const label=open?'Proof':'QED',reason=open?'Start a subproof.':'Discharge the local assumptions.';
         const native='@'+row.number+'  '+label+(row.value?'  '+row.value:'');
         head.append(icon('chevron-right'),el('span','fitchSentence',label+'.'),el('span','fitchNumber','Implicit'));
         panel.append(el('strong','fitchRule',open?'Inferred subproof':'Subproof conclusion'),
           el('div','fitchExplanation',row.message||reason),el('code','fitchDeclaration',native));
         box.append(head,panel);
         fitchLineStatus(box,{},row,verdict);
         boundaries.push({box,row,native,reason,owner});
         if(stack.length===1)node.before(box);
         else stack.at(-1).append(box);
         if(open){
           const nested=el('div','fitchScope fitchInferredScope');
           if(stack.length===1)node.before(nested);
           else stack.at(-1).append(nested);
           stack.push(nested);
           maxDepth=Math.max(maxDepth,stack.length-1+(owner.step.visibleIn?.length||0))
         }
       }
       if(stack.length>1)stack.at(-1).append(node)
     }
   }
   proof.style.setProperty('--indent',maxDepth?'min(26px,'+(32/maxDepth).toFixed(3)+'cqw)':baseIndent)
 }
 function render(map){
   const {filter,language,reason}=state,python=language==='python';
   for(const b of boundaries){
     b.box.hidden=filter==='visible';
     if(b.box.hidden)continue;
     let code=null;
     if(map){
       code=python?map.boundaries.get(String(b.row.number))||'# '+b.reason:b.native;
       const prefix=filter==='searched'&&b.owner.inferred[0]===b.row&&map.before.get(b.owner.step);
       if(prefix)code=prefix+'\n'+code
     }
     show(b.box,code,reason?b.reason:'')
   }
   for(const e of entries){
     const {box,implied,step,search,searchBlock}=e;
     const visible=box.dataset.origin==='user';
     box.hidden=!!(map&&step.argumentContinuation)||(filter==='visible'?!visible:filter==='hidden'&&visible);
     const expanded=filter==='searched'&&searchBlock;
     const impliedConclusion=implied?.dataset.conclusion&&filter!=='visible';
     if(!box.hidden){
       let code=map&&((expanded?map.prefix.get(step):filter==='visible'&&map.requests.get(step))||map.get(step)||
         (python?'# ':'')+(step.comment?step.raw:'No translation available for this line.'));
       const prefix=filter==='visible'&&map?.before.get(step);
       if(prefix)code=prefix+'\n'+code;
       show(box,code,reason&&!impliedConclusion?justification(e.owner||e):'')
     }
     if(implied){
       implied.hidden=filter==='visible';
       // Only the authored row owns the executable kernel instruction.
       const native=implied.querySelector('.fitchDeclaration')?.textContent;
       const code=map&&(python?'# '+implied.dataset.words:native||implied.dataset.words);
       if(!implied.hidden)show(implied,code,reason?(impliedConclusion?justification(e):implied.dataset.reason||''):'')
     }
     if(!searchBlock)continue;
     searchBlock.hidden=!expanded;
     if(searchBlock.hidden)continue;
     const script=python?map?.searched?.get(step):undefined;
     const commands=script?.split('\n');
     const separate=commands&&commands.length>=search.length&&search.every(({row})=>row.python&&!row.python.includes('\n'));
     for(const [i,{box:child,row}] of search.entries()){
       let code=null;
       if(python&&commands){
         // A replay can contain extra setup and final result selection.
         // Preserve the exact sequence, even if it cannot be split safely.
         if(!separate&&i){child.hidden=true;continue}
         code=!separate?script:i===search.length-1?commands.slice(i).join('\n'):commands[i]
       }else if(map)code=python?row.python||'# '+row.text:row.ada||row.displayAda||row.reason;
       const last=commands&&!separate?i===0:i===search.length-1;
       if(last&&map?.suffix.has(step))code+='\n'+map.suffix.get(step);
       show(child,code,reason?row.reason:'')
     }
   }
   for(const scope of [...proof.querySelectorAll('.fitchScope:not(.fitchSearch,.fitchSearch *)')].reverse())
     scope.hidden=![...scope.children].some(n=>!n.hidden);
   const empty=!boundaries.some(b=>!b.box.hidden)&&!entries.some(e=>!e.box.hidden||e.implied&&!e.implied.hidden||e.searchBlock&&!e.searchBlock.hidden);
   info.hidden=!empty||!entries.length;
   info.textContent=empty?(filter==='hidden'?'No hidden steps in this argument.':'No visible steps in this argument.'):'';
   view.requestMeasure()
 }
 async function paint(){
   const version=++generation,mode=state.language;
   if(mode==='notebook'){render(null);return}
   info.textContent='Preparing '+(mode==='ada'?'[ADA]':'Python')+'…';info.hidden=false;
   if(!cache.has(mode))cache.set(mode,leoFitchLanguages(doc,group,mode,range,boundaries));
   try{
     const map=await cache.get(mode);
     if(version===generation&&view.state.doc===doc)render(map)
   }catch(err){
     if(version!==generation||view.state.doc!==doc)return;
     cache.delete(mode);render(null);info.hidden=false;
     info.textContent='Could not translate this argument. '+(err.message||String(err))
   }
 }
 return (checked,grade)=>{
   results=checked;verdict=grade;
   for(const entry of entries)addSearch(entry,results.get(entry.step.n));
   fitBoundaries();
   cache.clear();paint()
 }
}
