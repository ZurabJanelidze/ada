// Keep the original checker addresses, citation scope and argument object.
// Only the list of displayed lines and the indentation base are local.
function leoFitchRange(group,row,ordinal){
 if(ordinal<0)return {from:0,to:group.steps.length,base:0};
 const mark=row.steps.filter(s=>s.argumentMarker==='open')[ordinal];
 if(!mark)return;
 const from=group.steps.indexOf(mark)+1;
 let to=from,depth=1;
 for(;to<group.steps.length;to++){
   const s=group.steps[to];
   if(s.argumentMarker==='open')depth++;
   if((s.argumentMarker==='close'||s.closesMarker)&&!--depth||s.cmd==='qed')break
 }
 return {from,to,base:mark.visibleIn.length}
}
function fitchSavedStep(step,r,verdict){
 return !r&&verdict?.state==='confirmed'&&!step.comment&&!step.waiting&&!step.malformed
}
function fitchLineStatus(box,step,r,verdict){
 const end=step.cmd==='qed'&&!step.argumentMarker;
 const bad=step.malformed||r?.status==='miss'||r?.status==='error'||end&&verdict?.state==='invalid';
 const note=step.comment||step.announcement||r?.status==='note';
 const saved=fitchSavedStep(step,r,verdict);
 const valid=!step.waiting&&verifiedResult(r)||saved;
 const state=bad?'invalid':note?'note':valid?'confirmed':'pending';
 let tag=box.querySelector('.fitchLineStatus');
 if(!tag){
   tag=el('span','fitchLineStatus');
   box.querySelector('summary').append(tag)
 }
 tag.dataset.state=state;
 tag.textContent={invalid:'Error',note:'Note',confirmed:'Confirmed',pending:'Unchecked'}[state];
 tag.title=bad?(step.malformed||r?.message||verdict?.message||'Open this line for details.'):
   note?step.cmd==='goal'?'Goal to prove. It supplies no evidence.':'Explanatory text':
   saved?'Confirmed by the saved proof certificate.':valid?'Verified by [ADA]':r?.provisional||r?.dependencies?.length?'Depends on an unproved result.':'Awaiting verification.';
 box.classList.toggle('invalid',!!bad);
 return state
}
// Only the reader can supply an implicit declaration. Never use the proof
// engine, badge or successful verdict as evidence that a line was hidden.
function fitchReading(rows,scope,step){
 if(!leoArgumentInput()||step.comment||step.argumentMarker||step.cmd==='qed')return {};
 const i=step.physical,unit=readerUnit(rows,i,step,scope);
 if(!unit)return {};
 const env=visualEnv(i),spans=readerSpans(unit.raw,unit.marks,env,false,unit);
 let visible=unit.raw;
 for(const s of [...spans].reverse())if(s.words!==undefined)
   visible=visible.slice(0,s.from)+s.words+visible.slice(s.to);
 return {visible,hidden:!visible.trim(),spans}
}
function fitchInferred(step,result,reading){
 if(!leoArgumentInput()||step.argumentContinuation||step.cmd!=='assume'||reading.hidden||!result?.value||result.status!=='ok')return [];
 const components=partsOf(result.value),facts=result.factParts;
 if(!facts?.length||facts[0]===1)return [];
 // Declarations precede the first fact. Match against the visible input
 // list, never against occurrences inside an application such as X(x).
 const text=(reading.visible??step.raw).replace(nbStepPrefix,'').trim()
   .replace(/^(?:Now\s+)?(?:Let|Assume|Suppose|Consider|Case)\b\s*(?:that\s+)?/i,'');
 const exact=partsOf(result.displayValue||'');
 let rest=text;
 const missing=[];
 for(const [i,token] of components.slice(0,facts[0]-1).entries()){
   const name=spelling(exact.length===components.length?exact[i]:token);
   const body=rest.trimStart();
   const match=[name,token,'['+token+']'].find(v=>body.startsWith(v)&&/^\s*(?:[,;.]|be\b|$)/.test(body.slice(v.length)));
   if(match)rest=body.slice(match.length).replace(/^\s*[,;]\s*/,'');
   else missing.push(name)
 }
 return missing
}
function fitchInterpretation(entry,r,verdict){
 const {box,step,reading}=entry;
 box.dataset.origin=reading.hidden?'ada':'user';
 leoFitchInk(entry,r);
 fitchLineStatus(box,entry.owner?.step||step,r,verdict);
 if(entry.owner)return;
 // A standalone instruction and its checked result share a single address.
 // Keep the instruction visible even if the worker could not derive a result.
 const conclusion=step.compound?.implicitConclusion&&!step.argumentContinuation&&
   !reading.hidden&&r?.status==='ok'&&!r.gap&&!!r.value;
 const conversion=!conclusion&&!reading.hidden&&r?.status==='ok'&&r.substitution?.definitionUse;
 const names=fitchInferred(step,r,reading);
 const words=conclusion?'Conclude '+(r.implicitConclusion||r.value)+'.':
   conversion?'Conclude '+conversion.result+'.':
   names.length?'Let '+names.join(', ')+' be arbitrary.':'';
 if(entry.implied?.dataset.words===words&&entry.impliedResult===r){
   fitchLineStatus(entry.implied,step,r,verdict);return
 }
 entry.impliedResult=r;
 entry.implied?.remove();entry.implied=null;
 if(!words)return;
 const extra=el('details','fitchStep fitchImplicit'),head=el('summary'),panel=el('div','fitchDetail');
 extra.dataset.origin='ada';extra.dataset.words=words;
 head.append(icon('chevron-right'),el('span','fitchSentence',words),el('span','fitchNumber','Implicit'));
 if(conclusion){
   extra.dataset.conclusion='true';
   panel.append(el('strong','fitchRule','Implicit conclusion'),
     el('div','fitchExplanation','The preceding instruction yields this statement. Both share one checker address.'),
     el('code','fitchDeclaration',r.value))
 }else if(conversion){
   const rule=(conversion.direction==='fold'?'Apply':'Expand')+' the definition of '+conversion.formulator;
   extra.dataset.reason=rule+' to '+conversion.source+'.';
   panel.append(el('strong','fitchRule',rule),
     el('div','fitchExplanation','From '+conversion.source+' we obtain '+conversion.result+'.'),
     el('code','fitchDeclaration',r.substitution.premise))
 }else{
   panel.append(el('strong','fitchRule','Implicit inputs'),
     el('div','fitchExplanation','These formulators are introduced by the following assumption. They share its checker address.'));
   const raw=partsOf(r.value),count=r.factParts[0]-1;
   const tokens=raw.slice(0,count).filter((t,i)=>names.includes(spelling(t))||names.includes(spelling(partsOf(r.displayValue||'')[i]||'')));
   if(tokens.length)panel.append(el('code','fitchDeclaration',tokens.map(t=>'['+t+']').join('')))
 }
 extra.append(head,panel);
 fitchLineStatus(extra,step,r,verdict);
 if(conclusion)box.after(extra);
 else box.before(extra);
 entry.implied=extra
}
function fitchLegend(){
 const key=el('div','fitchLegend');
 for(const [origin,label] of [['user','In the Notebook'],['ada','Supplied by [ADA]']]){
   const tag=el('span','',label);tag.dataset.origin=origin;key.append(tag)
 }
 for(const [cls,label] of [['leoExpression','Expression'],['leoInstruction','Instruction'],['leoIgnored','Ignored words']])
   key.append(el('span','leoKey '+cls,label));
 return key
}
async function openLeoFitch(i,ordinal){
 if(!leoArgumentInput()||document.querySelector('.leoFitchDialog[open]'))return;
 const doc=editor.state.doc,rows=structure(doc).rows,row=rows[i];
 if(!row)return;
 let group=row.paragraph||row.proofGroup||row.argumentBody;
 if(group?.unread){
   const request=leoRequest(doc);
   if(!await readRequestedProofs(rows,[group],request.current)||!request.current())return;
   if(document.querySelector('.leoFitchDialog[open]'))return
 }
 // Older numbered proofs use a physical source row for every step.
 if(!group&&row.cmd==='proof'&&ordinal<0){
   const end=row.end>i?row.end:i,steps=[];
   for(let k=i+1;k<=end;k++){
     const r=rows[k],raw=r.line.text;
     if(raw.trim())steps.push({...r,physical:k,index:k,raw,from:r.line.from,to:r.line.to,
       comment:isComment(raw),tags:r.tags||[],path:[],visibleIn:Array(Math.max(0,r.depth-1)).fill(0)})
   }
   group={start:i,end,claim:i-1,number:row.n,steps,numbered:true,attached:!!rows[i-1]&&proofClaim(rows[i-1]),closed:rows[end]?.cmd==='qed'}
 }
 if(!group)return;
 const range=leoFitchRange(group,row,ordinal);
 if(!range)return;
 const restore=leoRewriteCaret(),dlg=el('dialog','leoFitchDialog');
 const close=button('Close','x',()=>dlg.close(),'leoFitchClose');
 const holder=buildFitch(editor,group,'inspect-'+i+'-'+ordinal,range);
 const page=holder.querySelector('.fitchPage'),head=page.querySelector('.fitchHeading');
 page.id='leoFitchView';head.querySelector('strong').id='leoFitchTitle';
 dlg.setAttribute('aria-labelledby','leoFitchTitle');
 head.append(close);dlg.append(holder);
 dlg.addEventListener('close',()=>{
   dlg.remove();
   if(editor.state.doc===doc)restore()
 },{once:true});
 dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
 document.body.append(dlg);dlg.showModal();close.focus({preventScroll:true})
}

// The saved verdict belongs to the whole argument. A language replay can
// restore line details, but it may neither change nor grant a verdict.
function fitchSavedReading(view,group,range,page,entries,refresh){
 const doc=view.state.doc;
 let pending=null,report;
 return (results,verdict)=>{
   if(verdict?.state!=='confirmed'||view.state.doc!==doc)return;
   // A check of a different theorem leaves placeholders for this proof.
   // Remove them only from this view's map so the line, its reason and
   // its expanded details all fall back to the same saved confirmation.
   for(const [n,row] of results){
     if(!row||row.status==='idle'||row.deferred&&row.status!=='error'&&row.status!=='miss')results.delete(n)
   }
   if(!entries.some(e=>(!e.step.comment||e.step.cmd==='goal')&&!e.step.argumentContinuation&&!results.has(e.step.n)))return;
   if(pending&&report===lastResult)return;
   if(report!==lastResult){pending=null;report=lastResult}
   const cached=languageTranslation(doc,group);
   if(cached&&cached.m&&cached.doc===doc){
     for(const {at,step} of leoFitchCommands(cached.plan,group,range).lines){
       const row=cached.m.rows[at];
       // Isolated translation cannot establish the preceding proofs.
       // Never replace a real check or attach a provisional result here.
       if(!results.has(step.n)&&row&&!row.gap&&!row.deferred&&(verifiedResult(row)||row.status==='note'))
         results.set(step.n,row)
     }
     return
   }
   page.setAttribute('aria-busy','true');
   const request=pending=cached;
   request.then(cache=>{
     if(pending!==request||!cache||cache!==languageCache||view.state.doc!==doc||!page.isConnected)return;
     pending=null;refresh()
   }).catch(()=>{
     if(page.isConnected&&pending===request)page.querySelector('.fitchTip').textContent=
       'Saved confirmation available. The details of this proof could not be read.'
   }).finally(()=>{if(!pending||pending===request)page.removeAttribute('aria-busy')})
 }
}
