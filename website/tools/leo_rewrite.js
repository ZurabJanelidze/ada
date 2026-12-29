// Generate only reversible proof sentences. A proposed spelling has to pass
// through the real manuscript parser and citation resolver before it is offered.
// No marker, stored wording or certificate can override that interpretation.
const leoReadings=[
 {id:'original',title:'As written',description:'Keep the words in the manuscript.'},
 {id:'leo',title:'Leo',description:'Use “Suppose that” and “Thus”, with the reason before the result.'},
 {id:'concise',title:'Concise',description:'Use short openings and keep deductions direct.'},
 {id:'explicit',title:'Explicit',description:'State the role of each deduction in full.'}
];
function leoWriteStep(step,style){
 const raw=step.raw;
 if(style==='original'||step.compound||step.comment||step.argumentMarker||step.argumentContinuation||
    step.waiting||step.malformed||step.next||step.easy||step.namedProof||step.choice||step.completes||
    step.sibling||step.fill)return raw;
 const first=step.mark&&step.mark.from===0?step.mark.to:0;
 const body=raw.slice(first).trimStart(),head=raw.slice(0,raw.length-body.length);
 const standard=style==='leo',brief=style==='concise';
 function replace(pattern,words){
   if(!pattern.test(body))return raw;
   return head+body.replace(pattern,()=>words)
 }
 if(step.close)return replace(/^(?:We have shown|This proves|This shows)(?: that)? /,
   brief?'This proves ':standard?'We have shown that ':'This proves that ');
 if(step.cmd==='assume'){
   const lead=/^(?:Suppose that|Consider that|Assume that|Consider|Case|Suppose|Assume)(?= |:|$)/;
   if(/^(?:Assume|Suppose) (?:further|moreover|furthermore)\b/.test(body))return raw;
   if(/^(?:Assume|Suppose|Consider) (?:the )?Law of Excluded Middle\.$/.test(body))
     return head+(brief?'Assume the ':standard?'Suppose the ':'Assume that the ')+'Law of Excluded Middle.';
   const word=brief?'Assume':standard?'Suppose that':'Assume that';
   return replace(lead,word)
 }
 if(step.cmd==='conclude'){
   const direct=/^(?:Conclude|Thus|We (?:therefore )?conclude(?: that)?|It follows directly that)\b/;
   const by=body.match(/^By (.+?), (?:we obtain|it follows that) (.+)$/);
   const command=by?'Conclude by '+by[1]+': '+by[2]:body;
   const cite=command.replace(direct,'Conclude').match(/^Conclude by (.+?): (.+)$/);
   if(cite)return head+(brief?'Conclude by '+cite[1]+': '+cite[2]:
     'By '+cite[1]+(standard?', we obtain ':', it follows that ')+cite[2]);
   if(/^(?:(?:Conclude|Thus|We conclude that) contradiction|This gives a contradiction)\.$/.test(body))
     return head+(standard?'This gives a contradiction.':brief?'Conclude contradiction.':'It follows directly that contradiction.');
   return replace(direct,standard?'Thus':brief?'Conclude':'We conclude that')
 }
 if(isProofStep(step.cmd)){
   return replace(/^(?:Notice(?: that)?|Then|Hence|Therefore|So|It follows that|We obtain|We have|This yields|This gives)\b,?/,
     standard?'Hence':brief?'Then':'It follows that')
 }
 return raw
}
function leoReadback(rows,group){
 if(!group?.closed||group.steps.some(s=>s.malformed||s.waiting&&!s.comment))return;
 const plan=proofPlan(rows),block=plan.blocks.find(b=>b.g===group);
 if(!block)return;
 const start=block.begin,end=1+(block.link??block.checks.at(-1)??start);
 const lines=plan.lines.slice(start,end);
 if(lines.some(line=>line.startsWith('!citation-error')))return;
 // Include paths and role labels in addition to the exact checker inputs.
 // Different prose can have the same conclusion but a different proof.
 return JSON.stringify([lines,plan.numbers.slice(start,end),group.steps.map(s=>[
   s.open,s.close,s.path,s.visibleIn,s.stamp,s.mark?.num,s.tags.map(t=>t.num)
 ])])
}
function leoCandidate(state,rows,group,style,expected){
 const changes=[];
 for(const step of group.steps){
   const insert=leoWriteStep(step,style);
   if(insert!==step.raw)changes.push({from:step.from,to:step.to,insert})
 }
 const doc=state.changes(changes).apply(state.doc);
 if(!changes.length)return {rows,doc,group,changes};
 const parsed=nbReparse(state.doc,doc,group.start,group.end)??structure(doc,false,{...structure(state.doc),rows},group.start);
 const next=parsed.rows[group.start]?.paragraph;
 if(!next||next.claim!==group.claim||next.start!==group.start||next.end!==group.end||
    !expected||leoReadback(parsed.rows,next)!==expected)return;
 return {rows:parsed.rows,doc,group:next,changes}
}
function leoReadingBlocks({rows,group,doc}){
 const scope=stepContext(rows,group);
 const blocks=[],first=group.attached?nbFirstProofRow(group):null;
 let opening=false;
 for(let i=group.start;i<=group.end;i++){
   const row=rows[i],text=row.line.text;
   if(!text.trim())continue;
   const runs=[],bullet=row.argumentMarkers?.find(m=>m.kind==='bullet');
   if(i===first)opening=true;
   const env=visualEnv(i,'',doc);
   let at=0;
   function literal(to){
     if(at<to)runs.push({text:text.slice(at,to)});
     at=to
   }
   for(const s of leoSourceSteps(row)){
     const start=s.from-row.line.from;
     literal(start);
     if(s.argumentMarker){
       if(s.argumentMarker!=='header')runs.push({leoShift:s.argumentMarker});
       at=start+s.raw.length;continue
     }
     if(s.cmd==='qed'&&!s.comment&&!s.waiting&&!s.malformed&&/^QED\b/i.test(s.raw)){
       const witness=s.raw.replace(/^QED(?:\s+|\.?$)/i,'');
       if(witness)runs.push({text:witness});
       runs.push({leoEnd:true});
       at=start+s.raw.length;continue
     }
     if(bullet&&s.from===bullet.from){runs.push({text:'• '});at+=bullet.level+1}
     if(s.comment||!env)continue;
     const marks=readerUnit(rows,i,s,scope)?.marks||[];
     for(const span of leoSeparatedSpans(s.raw,marks,env,leoLiteralSpans)){
       if(!span.tex||start+span.from<at)continue;
       literal(start+span.from);
       runs.push({tex:span.tex});at=start+span.to
     }
   }
   literal(text.length);
   if(!runs.length)continue;
   if(opening){runs.unshift({leoStart:true});opening=false}
   if(runs.length===1&&runs[0].leoEnd&&blocks.length)blocks.at(-1).runs.push(runs[0]);
   else blocks.push({kind:'proof',runs,indent:bullet?.level||0})
 }
 return blocks
}
function leoRewriteOptions(){
 if(!leoArgumentInput())return;
 const i=notebook?.edit?.key??editor.state.doc.lineAt(editor.state.selection.main.head).number-1;
 notebook?.finish(false);
 const state=editor.state,owner=active,{rows}=structure(state.doc);
 const group=rows[i]?.paragraph||rows[i]?.proofGroup;
 if(!group)return;
 const expected=leoReadback(rows,group);
 const candidates=new Map(),seen=new Set(),options=[];
 for(const style of leoReadings){
   if(style.id!=='original'&&!expected)continue;
   const candidate=leoCandidate(state,rows,group,style.id,expected);
   if(!candidate)continue;
   const text=candidate.doc.sliceString(rows[group.start].line.from,candidate.rows[group.end].line.to);
   if(seen.has(text))continue;
   seen.add(text);
   candidates.set(style.id,candidate);
   options.push({...style,blocks:leoReadingBlocks(candidate)})
 }
 if(options.length===1)options[0].description=expected?'Leo found no other wording that preserves every proof step.':
   'Finish the proof and resolve missing references to compare alternative wordings.';
 const claim=rows[group.claim];
 return {title:claim?resultLabel(citationRecord(claim,group.claim)):'Argument '+group.stamp,current:'original',options,apply(id){
   if(owner!==active||!leoArgumentInput()||editor.state.doc!==state.doc){
     blink('The proof changed. Open Rewrite with Leo again.');return
   }
   const choice=candidates.get(id);
   if(!choice||!choice.changes.length)return;
   const tr=editor.state.update({changes:choice.changes,userEvent:'input.leoRewrite',annotations:isolateHistory.of('full')});
   // Editor filters can renumber labels or move a citation. Check the
   // transaction that will actually be applied, not just the preview.
   const updated=structure(tr.newDoc).rows;
   if(!expected||leoReadback(updated,updated[group.start]?.paragraph)!==expected){
     blink('The final edit would change the formal argument. Your words are unchanged.');return
   }
   editor.dispatch(tr);
   refreshVisuals();
   notebook?.refresh();
   blink('Leo rewrote this proof. The formal argument is unchanged.')
 }}
}

// Look at the changed characters, not just the command at the start of
// the step. Typing the last letter of "iff" counts, renaming x in ∀(x)
// does not. Delimiters and punctuation belong to the layout, not to the
// choice between a word and a symbol.
function editedLogic(text,from=0,to=text.length){
 if(to<=from)return false;
 for(const token of text.matchAll(manuscriptLogicTokens)){
   if(token.index>=to)break;
   if(token.index+token[0].length>from&&/^[a-z∀∃¬∧∨⇒⇔⊤⊥]/i.test(token[0]))return true
 }
 return false
}

// Human input is read, never composed. Positions move with the manuscript,
// including when earlier steps change number. A matching source fingerprint
// prevents a replacement proof inheriting the old proof's presentation.
function leoRememberInput(tr){
 const settings=active.displays,prior=settings.leoAuthored;
 leoBeforeEdit(tr).words=prior;
 const restore=tr.effects.findLast(e=>e.is(leoRestoreWords)&&e.value.owner===active.id);
 if(restore){
   if(restore.value.words)settings.leoAuthored=restore.value.words;
   else delete settings.leoAuthored;
   return
 }
 // Match actual input events, never engine insertions such as
 // input.compute or input.proof. The rewrite chooser commits the precise
 // reading that was previewed, including any author-supplied notation.
 const written=nbInput(tr)||tr.annotation(Transaction.userEvent)==='input'||
   ['input.type','input.complete','input.paste','input.drop','input.replace','input.leoRewrite','input.expressionTree','delete']
     .some(event=>tr.isUserEvent(event));
 if(!written&&!prior)return;
 const entries={},changes=tr.changes,doc=tr.newDoc,before=tr.startState.doc;
 for(const [pos,key] of Object.entries(prior||{})){
   if(+pos>=before.length)continue;
   const start=changes.mapPos(+pos,1);
   if(start<doc.length&&changes.mapPos(+pos+1,-1)>start)entries[start]=key
 }
 if(written){
   const {rows}=changedStructure(tr),old=structure(before).rows;
   const rewrite=tr.isUserEvent('input.leoRewrite');
   const remember=(unit,notationOnly=false)=>{
     if(!unit.comment&&!unit.argumentMarker&&unit.cmd!=='qed'&&!unit.cluster)
       entries[unit.from??unit.line.from]=(rewrite?'writer:':notationOnly?'notation:':'')+leoWordingKey(unit)
   };
   changes.iterChangedRanges((a,b,from,to)=>{
     const last=doc.lineAt(to).number;
     for(let i=doc.lineAt(from).number-1;i<last;i++){
       const row=rows[i],group=row?.paragraph;
       if(rewrite&&group){
         for(const step of group.steps)remember(step);
         i=group.end;continue
       }
       const previous=old[before.lineAt(a).number-1];
       for(const unit of row.steps||[row]){
         const start=unit.from??row.line.from,end=unit.to??row.line.to;
         if(start>to||end<from||end===start)continue;
         // Erasing the just-typed letter in a generated phrase restores
         // the previous projection as well as the hidden formal command.
         if(notebook?.writing&&notebook.edit?.restoredPhrase&&notebook.edit.key===i){
           delete entries[start];continue
         }
         const past=previous.steps?.find(s=>s.from<=a&&s.to>=a)??(!previous.paragraph&&previous);
         const text=unit.raw??row.line.text;
         let notationOnly=false;
         if(past){
           const was=past.raw??previous.line.text;
           // A newline next to a generated sentence is not a rewrite.
           if(was===text&&a===b)continue;
           const origin=past.from??previous.line.from,owner=manuscriptAuthorship(past,prior);
           if(!owner&&!leoKeepsWords(previous.paragraph,past)&&past.cmd===unit.cmd&&
              a>origin&&b<(past.to??previous.line.to)&&
              was.split(/\s/,1)[0]===text.split(/\s/,1)[0]){
             // Preserve a generated introduction on a formula edit. If
             // the author chose a connective or binder, pin the notation
             // independently of the introduction (e.g. "Thus ...").
             if(!editedLogic(text,from-start,to-start)&&!editedLogic(was,a-origin,b-origin))continue;
             notationOnly=true
           }else if(owner==='notation'&&a>origin&&past.cmd===unit.cmd)notationOnly=true
         }
         // Track notation even when the author is using an older writer
         // or selects Leo only after entering a formula.
         if(!leoArgumentInput()&&!editedLogic(text))continue;
         remember(unit,notationOnly)
       }
     }
   })
 }
 if(Object.keys(entries).length)settings.leoAuthored=entries;
 else delete settings.leoAuthored
}
