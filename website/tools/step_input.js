// Older manuscripts also cite a step by its kind and stamp, or by its
// internal @ address. Use the original parser's scope for these references.
const numericStepSyntax=/(?:\b[A-Za-z-]+\s+\d+\.|@)\d+\.\d+|\b(?:Step|Assumption|Conclusion|Argument|Goal)\s+\d|\((?:Assumption|Conclusion|Argument|Goal|Step)\)/i;
function numericStepSites(rows,step){
 const text=step.raw??step.line?.text;
 if(!step.line||!numericStepSyntax.test(text))return [];
 if(!step.announcement?.hint&&(step.comment||!resultCommand.test(step.cmd)))return [];
 const group=stepGroup(rows,step),k=step.index??step.line?.number-1;
 if(!group&&!stepProof(rows,step))return [];
 const scope=group&&rows[k]!==step?stepContext(rows,group):rows;
 if(!scope[k]||scope[k]!==step)return [];
 const sites=[];
 function add(entry,from,to,margin=false){
   if(!entry||entry.prefix||step.announcement&&from<step.announcement.from+(step.next||0))return;
   const target=scope[entry.index],words=stepDisplay(rows,target);
   if(words&&stepDisplay(rows,step,target.stamp)===words)sites.push({target,from,to,words,margin})
 }
 const offset=step.offset||0;
 for(const hit of referenceSites(scope,k))if(hit.kind==='number'||
     hit.kind==='mark'&&!step.completes&&/^(?:Step|Assumption|Conclusion|Argument|Goal)\s+\d/i.test(hit.raw))
   {
   const shift=leoCitationOffset(step,hit,offset);
   add(hit.target,hit.from-shift,hit.to-shift)
 }
 if(text.includes('@'))for(const m of text.matchAll(/(?<![\p{L}\p{N}_@\\])@\d+(?:\.\d+)+(?![\p{L}\p{N}_]|\.[\p{L}\p{N}_])/gu)){
   const entry=citationOptions(scope,k,m[0]).find(e=>e.ref===m[0]);
   add(entry,m.index,m.index+m[0].length,true)
 }
 return sites
}
// Resolve uses in the original proof, before an edit can change the scope
// of a completion or make a short, partially typed name ambiguous.
function proofNameOrigin(doc,from,to){
 const line=doc.lineAt(from);
 if(!/\b(?:Step\s*:|We\s+prove\b)/i.test(line.text))return null;
 const rows=structure(doc).rows,row=rows[line.number-1];
 if(!row.paragraph)return null;
 const step=stepAt(row,from);
 if(!step||step.comment||step.malformed)return null;
 const {mark,namedProof}=step;
 const label=mark?.title&&to<=step.from+mark.to;
 const title=label?mark.title:namedProof;
 if(!title)return null;
 const start=step.from+step.raw.lastIndexOf(title,label?mark.to-title.length:step.raw.length);
 if(from<start||to>start+title.length)return null;
 const scope=stepContext(rows,row.paragraph),uses=[];
 for(const other of row.paragraph.steps){
   if(other.index<=step.index||other.comment&&!other.announcement?.hint)continue;
   if(label){
     for(const tag of other.tags||[]){
       if(!tag.title||tag.num!==step.stamp)continue;
       if(other.completes?other.completedIndex!==step.index:
          !markedSteps(scope,other.index).some(entry=>entry.index===step.index))continue;
       const end=other.from+tag.to;
       uses.push({from:end-tag.title.length,to:end})
     }
   }else for(const hit of referenceSites(scope,other.index)){
     if(hit.kind!=='name'||hit.target?.prefix||hit.target?.index!==step.index)continue;
     // "This completes the proof of" can retain an article inside the
     // resolved span. An article belonging to a title is part of the name.
     let raw=hit.raw;
     if(other.completes&&citationKey(raw)!==citationKey(title))raw=raw.replace(citationArticle,'');
     const parens=raw.startsWith('(')&&raw.endsWith(')');
     if(citationKey(parens?raw.slice(1,-1):raw)!==citationKey(title))continue;
     const end=other.line.from+hit.to;
     uses.push({from:end-raw.length,to:end,parens})
   }
 }
 return {from:start,to:start+title.length,label:!!label,uses}
}
function mapProofName(plan,changes){
 const map=site=>({...site,from:changes.mapPos(site.from,-1),to:changes.mapPos(site.to,1)});
 return {...map(plan),uses:plan.uses.map(map)}
}
const proofNameRenamed=StateEffect.define({map:(plans,changes)=>plans.map(p=>mapProofName(p,changes))});
const proofNameEdits=StateField.define({
 create:()=>[],
 update(plans,tr){
   const effect=tr.effects.find(e=>e.is(proofNameRenamed));
   if(effect)return effect.value;
   if(tr.docChanged)return [];
   return plans.filter(p=>tr.newSelection.ranges.some(r=>r.from>=p.from&&r.to<=p.to))
 }
});
function followProofNames(tr){
 if(!tr.docChanged||!tr.isUserEvent('input')&&!nbContinuation(tr)&&!tr.isUserEvent('delete')||
    tr.isUserEvent('input.compute'))return tr;
 const state=tr.startState,doc=state.doc,active=state.field(proofNameEdits);
 const plans=new Map(),parts=[];
 tr.changes.iterChanges((from,to,c,d,insert)=>{
   // A paste may replace the whole heading or physical paragraph. Keep
   // its common prefix and suffix so a surviving use still maps exactly.
   if(to<=doc.lineAt(from).to&&insert.lines===1){
     const old=doc.sliceString(from,to),text=insert.toString();
     let a=0,b=0;
     while(a<old.length&&a<text.length&&old[a]===text[a])a++;
     while(b<old.length-a&&b<text.length-a&&old.at(-1-b)===text.at(-1-b))b++;
     from+=a;to-=b;insert=text.slice(a,text.length-b);
     const plan=active.find(p=>from>=p.from&&to<=p.to)||proofNameOrigin(doc,from,to);
     if(plan)plans.set(plan.from,plan)
   }
   parts.push({from,to,insert})
 });
 if(!plans.size)return tr;
 const changes=state.changes(parts),edits=[],next=[];
 for(const plan of plans.values()){
   const current=mapProofName(plan,changes);
   const title=tr.newDoc.sliceString(current.from,current.to).trim();
   if(/[.\n]/.test(title))continue;
   // Do not overwrite a use explicitly changed in the same transaction.
   current.uses=current.uses.filter((site,i)=>!changes.touchesRange(plan.uses[i].from,plan.uses[i].to));
   next.push(current);
   if(!title)continue;
   for(const {from,to,parens} of current.uses){
     const insert=parens||!plan.label&&!plainTitle(title)?'('+title+')':title;
     if(tr.newDoc.sliceString(from,to)!==insert)edits.push({from,to,insert})
   }
 }
 if(!next.length)return tr;
 const linked=tr.changes.constructor.of(edits,tr.newDoc.length);
 const effects=proofNameRenamed.of(next.map(p=>mapProofName(p,linked)));
 return [tr,{changes:linked,effects,sequential:true}]
}
// A paragraph proof has private step addresses. If both parses agree on
// its boundaries and enclosing claim, only that proof can need new step
// numbers. Never carry this shortcut across a split, merge or changed claim.
function notebookNumberingScope(tr,rows){
 if(!nbInput(tr)||tr.newDoc.lines!==tr.startState.doc.lines)return;
 const before=structure(tr.startState.doc).rows,first=changedFrom(tr);
 const old=before[first],row=rows[first];
 if(!old||!row||old.n!==row.n||old.root!==row.root)return;
 let last=first;
 tr.changes.iterChangedRanges((a,b,c,d)=>{last=Math.max(
   tr.startState.doc.lineAt(b).number,tr.newDoc.lineAt(d).number)-1});
 const a=old.paragraph,b=row.paragraph;
 if(a?.attached&&b?.attached&&last<=a.end&&a.start===b.start&&a.end===b.end&&
    a.claim===b.claim&&a.number===b.number&&a.stamp===b.stamp&&
    a.closed===b.closed&&a.automatic===b.automatic)
   return {start:a.start,stop:a.end+1};
 // Plain comments outside a proof contain no declarations or step labels.
 if(!a&&!b&&first===last&&!old.depth&&!row.depth&&!old.cmd&&!row.cmd&&
    isComment(old.line.text)&&isComment(row.line.text)&&
    !clusterMarker(old.line.text)&&!clusterMarker(row.line.text))
   return {start:first,stop:first+1}
}
// Keep the author's starting number and gaps. A surviving label moves by
// the number of actual steps inserted before it in the same proof. Match
// source positions rather than digits: a freshly inserted label may have
// exactly the number of the old step which it displaces.
function followCustomNumbers(rows,tr,edits,stop){
 const old=structure(tr.startState.doc).rows;
 const ordinal=step=>Number(step.stamp.slice(step.stamp.lastIndexOf('.')+1));
 const unchanged=(from,to)=>{
   const a=tr.changes.mapPos(from,1),b=tr.changes.mapPos(to,-1);
   return b-a===to-from&&tr.startState.doc.sliceString(from,to)===tr.newDoc.sliceString(a,b)?a:-1
 };
 const start=changedFrom(tr),seen=new Set();
 for(let i=start;i<stop;i++){
   const g=old[i].paragraph;
   if(!g||seen.has(g))continue;
   seen.add(g);
   if(!g.labels?.size&&!g.steps.some(s=>s.raw.includes('Step:')))continue;
   const moved=new Map();
   for(const step of g.steps){
     if(!step.stamp||step.comment||!step.raw.includes('Step'))continue;
     // During typing, the incomplete new sentence and the original label
     // can temporarily be one sentence. Retain that surviving marker.
     // An unfinished expression can also hide several later sentences.
     // Do not count restoring them as newly inserted steps.
     let level=0;
     for(const m of step.raw.matchAll(/[()[\]{}]|Step\s*:\s*\(([1-9]\d*)\)\./gi)){
       if(!m[1]){
         level='([{'.includes(m[0])?level+1:Math.max(0,level-1);
         continue
       }
       if(level)continue;
       const from=step.from+m.index,at=unchanged(from,from+m[0].length);
       if(at<0){
         // A removed label must not redirect its old references to the
         // next step when that step moves into the vacant number.
         if(step.mark?.custom===m[1]&&tr.changes.mapPos(from+m[0].length,-1)<=tr.changes.mapPos(from,1))
           moved.set(m[1],'?'+m[1]);
         continue
       }
       const row=rows[tr.newDoc.lineAt(at).number-1];
       const now=row?.steps?.find(s=>s.mark?.custom&&s.from+s.mark.from===at);
       if(!now?.stamp||now.comment){
         if(step.mark?.custom===m[1]&&isComment(row?.line.text||''))moved.set(m[1],'?'+m[1]);
         continue
       }
       const delta=ordinal(now)-ordinal(step);
       if(!delta)continue;
       const value=BigInt(m[1])+BigInt(delta);
       if(value<1n)continue;
       const pos=at+m[0].indexOf('(')+1,insert=String(value);
       edits.push({from:pos,to:pos+m[1].length,insert});
       moved.set(m[1],insert)
     }
   }
   if(!moved.size)continue;
   for(const step of g.steps)for(const tag of step.tags||[]){
     if(!tag.custom||!moved.has(tag.custom))continue;
     const a=unchanged(step.from+tag.from,step.from+tag.to);
     if(a<0)continue;
     const pos=a+step.raw.slice(tag.from,tag.to).indexOf('(')+1;
     edits.push({from:pos,to:pos+tag.custom.length,insert:moved.get(tag.custom)})
   }
 }
}
// Track the original sentence's end through a split or insertion before it.
function followParagraphNumbers(rows,tr,edits,stop=tr.startState.doc.lines){
 followCustomNumbers(rows,tr,edits,stop);
 const before=structure(tr.startState.doc).rows;
 for(let i=changedFrom(tr);i<stop;i++){
   const row=before[i];
   if(!row.paragraph||!numericStepSyntax.test(row.line.text))continue;
   for(const step of row.steps)for(const site of numericStepSites(before,step)){
     const {target,margin}=site;
     const raw=step.raw.slice(site.from,site.to);
     const from=tr.changes.mapPos(step.from+site.from,1),to=tr.changes.mapPos(step.from+site.to,-1);
     if(to-from!==raw.length||tr.newDoc.sliceString(from,to)!==raw)continue;
     const end=tr.changes.mapPos(target.to,-1),start=tr.changes.mapPos(target.from,1);
     const next=end>start&&rows[tr.newDoc.lineAt(end).number-1].steps?.find(s=>s.from<end&&s.to>=end);
     const number=next&&!next.comment&&(margin?next.n:next.stamp);
     const insert=!number?'?'+raw:/^Step\s+\d/i.test(raw)?legacyStepDisplay(rows,next)||'?'+raw:
       /^(?:Assumption|Conclusion|Argument|Goal)\s+\d+$/i.test(raw)?stepSourceLabel(rows,next)||'?'+raw:
       raw.replace(/\d+(?:\.\d+)+$/,number);
     if(insert!==raw)edits.push({from,to,insert})
   }
 }
}
// A displayed number is meaningful only within its own proof. All positions
// below are UTF-16 offsets in the source until the final projection.
function stepLineEdits(doc,i){
 const rows=structure(doc).rows,row=rows[i],edits=[];
 if(!row.paragraph&&!row.depth||isComment(row.line.text))return edits;
 for(const step of row.steps||[row]){
   if(step.comment&&!step.announcement?.hint)continue;
   const start=(step.from??row.line.from)-row.line.from;
   for(const {from,to,words} of proofStepWords(rows,step)){
     // Literal labels remain editable, including their individual digits.
     // Keep a space typed before the full stop while renaming a step.
     if(step.mark?.title!=null&&from===step.mark.from)continue;
     if(row.line.text.slice(start+from,start+to)===words)continue;
     edits.push({from:start+from,to:start+to,value:words})
   }
 }
 return edits.sort((a,b)=>a.from-b.from)
}
function stepProjection(raw,edits){
 let start=0,text='';
 for(const {from,to,value} of edits){
   text+=raw.slice(start,from)+value;start=to
 }
 function offset(pos){
   let delta=0;
   for(const {from,to,value} of edits){
     if(pos<=from)break;
     if(pos<to)return from+delta+Math.min(pos-from,value.length);
     delta+=value.length-(to-from)
   }
   return pos+delta
 }
 return {text:text+raw.slice(start),offset}
}
function stepCitation(target,stamp){
 if(target?.mark?.custom)return 'Step ('+target.mark.custom+')';
 if(target?.mark?.title)return 'Step '+target.mark.title;
 return target&&!target.mark&&citationLabels[target.cmd]?resultLabel(target):'['+stamp+']'
}
// Keep a leading label out of command completion and hint lookup. The
// replacement range must still use the original manuscript coordinates.
function stepCommandFrom(step,pos){
 const start=step.from??step.line.from;
 if(step.mark?.from!==(step.next||0))return Math.min(pos,start+(step.next||0));
 const text=step.raw??step.line.text;
 return Math.min(pos,start+text.length-text.slice(step.mark.to).trimStart().length)
}
const beforeStepNumber=stepPattern(/(?:\b(?:by|as in|using|of|and|from|conclude|conclusion|STEP|apply|assume|let|suppose|shown|prove)|[:,])\s*$/i);
// A parenthesized phrase coins a label. Outside parentheses a bare
// role and number denotes an earlier step. Never consume a dotted public
// statement number or part of an older, fully qualified proof address.
const visibleStepSyntax=/\((?:Assumption|Conclusion|Argument|Goal|Step)(?:[ \t]+\d+)?\)|\b(?:Step|Assumption|Conclusion|Argument|Goal)[ \t]+\d/i;
const visibleStepTokens=/(?<![^\s:])(?:\(((?:Assumption|Conclusion|Argument|Goal|Step)(?:[ \t]+[1-9]\d*)?)\)|((?:Assumption|Conclusion|Argument|Goal)[ \t]+[1-9]\d*|Step[ \t]+[1-9]\d*(?:\.[1-9]\d*)*)(?![\p{L}\p{N}_]|\.\d))/giu;
// Parse all candidates together as temporary addresses to preserve the
// parser's scope and resolve links inside a copied block against its copy.
function stepInputEdits(doc,first,last,transaction){
 const candidates=[],back=transaction?.changes.invertedDesc;
 for(let i=first;i<=last;i++){
   const {text,from}=doc.line(i+1);
   if(!visibleStepSyntax.test(text)||isComment(text)||intuition.test(text))continue;
   for(const m of text.matchAll(visibleStepTokens)){
     const head=text.slice(0,m.index),rest=text.slice(m.index+m[0].length);
     if(/^Goal\b/i.test(m[1]||m[2])&&!leoArgumentInput())continue;
     const leading=/(?:^|\.\s+)\s*(?:Next\s*,\s*)?$/i.test(head);
     const legacy=!m[1]&&/^Step /i.test(m[2]);
     if(m[1]){
       const suffix=leoArgumentInput()?rest.replace(/\s+QED\.\s*$/,''):rest;
       if(leading?!/^[ \t]+\S/.test(suffix):!/^\s*(?:\.(?:\s|$)|$)/.test(suffix))continue;
     }else if(leading){
       if(!legacy||!/^(?:[.:])?[ \t]+\S/.test(rest))continue
     }else if(!beforeStepNumber.test(head)&&!(legacy&&/^\.\s*$/.test(rest)))continue;
     const at=from+m.index,to=at+m[0].length+(legacy&&leading&&/^[.:]/.test(rest)?1:0);
     // Untouched references must follow their targets through edits.
     if(!leading&&back&&!back.touchesRange(at,to))continue;
     candidates.push({from:at,to,label:(m[1]||m[2]).replace(/\s+/g,' '),
       marker:!!m[1],legacy,insert:'[0.0.'+(candidates.length+1)+']'})
   }
 }
 if(!candidates.length)return [];
 const changes=EditorState.create({doc}).changes(candidates);
 const previous=transaction?changedStructure(transaction):structure(doc);
 const draft=changes.apply(doc),rows=structure(draft,false,previous,first).rows;
 const sites=new Map();
 for(let i=first;i<=last;i++){
   const row=rows[i];
   if(!row.paragraph&&!row.depth)continue;
   for(const step of row.steps||[row]){
     if((step.comment||!step.stamp)&&!step.announcement?.hint)continue;
     for(const tag of [step.mark,...step.tags||[]]){
       if(tag)sites.set((step.from??row.line.from)+tag.from,{step,mark:tag===step.mark})
     }
   }
 }
 // A copied label may land after another instance of the same label.
 // References inside the copy belong to its own preceding mark.
 const edits=[],copied=new Map();
 // Temporary addresses hide the previous numbering convention. Resolve
 // unmarked targets in an old paste against the original words first.
 const oldRoles=candidates.some(c=>/^Argument /i.test(c.label));
 for(const {from,to,label,marker,legacy} of candidates){
   const site=sites.get(changes.mapPos(from,-1));
   if(!site||!legacy&&marker!==site.mark)continue;
   const {step,mark}=site,scope=stepGroup(rows,step)||stepProof(rows,step);
   if(!scope)continue;
   const key=label.toLowerCase();
   // A bare “(Goal 1) P(p).” relies on the marker for its role. A plain
   // private address alone could turn that same formula into a conclusion.
   if(/^goal\b/.test(key)&&mark&&step.cmd!=='goal')continue;
   // If a bare expression depends on its label for its role, keep
   // the label in the manuscript. An address has no such information.
   if(mark&&step.argumentInput&&/^(?:assumption|conclusion)\b/.test(key)){
     const body=step.raw.slice(0,step.mark.from)+step.raw.slice(step.mark.to);
     if(!leoStarter(body)&&!commandPattern.test(body.trimStart()))continue
   }
   // A private address loses the requested role. Wait until the command
   // agrees with it, or let the completed sentence determine the role.
   if(mark&&step.mark.from===(step.next||0)&&!(step.raw??step.line.text.trimEnd()).endsWith('.')&&
      (key.startsWith('assumption')&&step.cmd!=='assume'||key.startsWith('conclusion')&&!step.cmd))continue;
   if(mark){
     if(!copied.has(scope))copied.set(scope,new Map());
     copied.get(scope).set(key,step)
   }
   let target=copied.get(scope)?.get(key);
   if(!target&&oldRoles){
     const original=previous.rows[doc.lineAt(from).number-1];
     target=stepByLabel(previous.rows,original.steps?stepAt(original,from):original,label)
   }
   target??=stepByLabel(rows,step,label);
   if(target?.stamp)edits.push({from,to,insert:stepCitation(target,target.stamp)})
 }
 return edits
}
// In Notebook the whole editable line is submitted on each keystroke.
// Restore surviving labels *before* renumbering, so inserting an earlier
// sentence never retargets a reference that was already on the page.
function nbStoredSteps(doc,edit,text){
 const none={text,offset:p=>p};
 if(!visibleStepSyntax.test(text)){
   edit.savedSteps=null;
   return none
 }
 const i=edit.key,line=doc.line(i+1),prior=nbPartLine(doc,i);
 const old=edit.savedSteps||{text:prior.text,sites:stepLineEdits(doc,i).map(e=>({
   from:prior.offset(e.from),to:prior.offset(e.to),value:line.text.slice(e.from,e.to)
 }))};
 // A plain-text import may contain literal Step numbers alongside stored
 // addresses. Bind those numbers in the original paragraph too.
 if(!edit.savedSteps&&visibleStepSyntax.test(line.text)){
   const projected=new Set(old.sites.map(s=>s.from));
   for(const {from,to,insert} of stepInputEdits(doc,i,i)){
     const at=prior.offset(from-line.from);
     if(!projected.has(at))old.sites.push({from:at,to:prior.offset(to-line.from),value:insert})
   }
   old.sites.sort((a,b)=>a.from-b.from)
 }
 if(isComment(text)&&!text.includes('\n')){
   // Typing before the first Step can briefly produce “Proof. TStep 1.”
   // Preserve its original sites while the opening word is incomplete.
   edit.savedSteps=/^\tProof\./i.test(text)&&old.sites.length?old:null;
   return none
 }
 const before=old.text;
 let left=0,right=0;
 while(left<before.length&&before[left]===text[left])left++;
 // Typing '(' immediately before '(Conclusion 1)' shares its first
 // character. Give an intact suffix label priority over a partial prefix.
 for(const site of old.sites)if(site.from<left&&left<site.to){left=site.from;break}
 while(right<before.length-left&&right<text.length-left&&before.at(-1-right)===text.at(-1-right))right++;
 const keep=[];
 for(const {from,to,value} of old.sites){
   const at=to<=left?from:from>=before.length-right?from+text.length-before.length:-1;
   if(at<0)continue;
   const end=at+to-from,tail=text.slice(end);
   if(!/^(?:\d|\.\d)/.test(tail)){keep.push({from:at,to:end,value});continue}
   // In old “Step 1.2” input, “Step 1” may already have become
   // “Assumption 1” before the next digit was typed. Extend its original
   // path, just as Source does, without changing qualified file addresses.
   const suffix=tail.match(/^\.[1-9]\d*(?!\d|\.\d)/)?.[0];
   if(!suffix||!before.slice(to).startsWith('.')||text.length!==before.length+1)continue;
   const rows=structure(doc).rows,row=rows[i],step=row.steps?.[0]||row;
   const prefix=stepByLabel(rows,step,before.slice(from,to));
   const target=prefix&&stepByLabel(rows,step,legacyStepDisplay(rows,prefix)+suffix);
   if(target)keep.push({from:at,to:end+suffix.length,value:stepCitation(target,target.stamp)})
 }
 // Until the preceding sentence is complete the parser may not recognise
 // the next marker. Preserve its exact source identity during that interval.
 edit.savedSteps={text,sites:keep};
 const kept=stepProjection(text,keep);
 if(!visibleStepSyntax.test(kept.text))return kept;
 const draft=editor.state.changes({from:line.from,to:line.to,insert:kept.text}).apply(doc);
 nbDraftStructure(doc,draft,i);
 const edits=stepInputEdits(draft,i,i+kept.text.split('\n').length-1);
 const added=stepProjection(kept.text,edits.map(e=>({from:e.from-line.from,to:e.to-line.from,value:e.insert})));
 return {text:added.text,offset:p=>added.offset(kept.offset(p))}
}
function nbSyncSteps(doc,edit,entered){
 if(edit.composing||!edit.node.textContent.endsWith(entered)||!visibleStepSyntax.test(entered)&&!/(?:\b(?:Step|Assumption|Conclusion|Goal)\.|\[(?:[\d.]+)?\]|\[\?)/i.test(entered))return;
 const i=edit.key,line=doc.line(i+1),count=stepLineEdits(doc,i).length;
 // An incomplete sentence may temporarily mask a neighbouring marker.
 if(!line.text.includes('[?')&&(!count||count<(edit.savedSteps?.sites.length||0)))return;
 const reading=nbPartLine(doc,i);
 if(reading.text===entered){edit.savedSteps=null;return}
 const prefix=edit.node.textContent.slice(0,edit.node.textContent.length-entered.length);
 const at=editor.state.selection.main.head-line.from;
 const [a,b]=nbSelection(edit.node);
 if(a!==b||at<0||at>line.length)return;
 edit.node.textContent=prefix+reading.text;
 nbSelect(edit.node,prefix.length+reading.offset(at));
 edit.savedSteps=null
}
// Source typing is converted before the ordinary heading/label transaction.
// History, generated proofs and file loads already carry canonical addresses.
const visibleStepPaste=StateEffect.define();
const stepOpeningWord=/^(?:assume|suppose|let|now|we|this|conclude|deduce|then|so|therefore|thus|hence|similarly|introduce|next|apply|prove)\b/i;
// The shortcut's stop is consumed. The sentence keeps its own punctuation.
// Coin a label only if the proof parser agrees this is that step's marker.
function stepShortcut(tr){
 const doc=tr.newDoc,{head:pos,empty}=tr.newSelection.main;
 if(!empty||tr.newSelection.ranges.length!==1||pos<5||doc.sliceString(pos-1,pos)!=='.')return;
 const line=doc.lineAt(pos),i=line.number-1;
 const match=doc.sliceString(Math.max(line.from,pos-12),pos).match(/(?:^|\s|\.)(Step|Assumption|Conclusion|Goal)\.$/i);
 if(!match)return;
 const goal=/^goal$/i.test(match[1]);
 if(goal&&!leoArgumentInput())return;
 const from=pos-match[1].length-1,left=doc.sliceString(line.from,from),right=doc.sliceString(pos,line.to);
 const gap=left.endsWith('.')?' ':'';
 const leading=!!gap||/(?:^|\.\s+)\s*(?:Next\s*,\s*)?$/i.test(left);
 // The protected proof end is drawn on the same line, but is never
 // content of the new sentence. Keep a Goal marker as the role when
 // the expression itself contains no goal words.
 const suffix=leoArgumentInput()?right.replace(/\s*QED\.\s*$/,''):right;
 if(leading?/^\s*\[(?:[\d.]+)?\]/.test(right):!/^\s*(?:\.|$)/.test(suffix)||beforeStepNumber.test(left))return;
 const pending=leading&&!suffix.trim()&&match[1].toLowerCase()!=='step';
 const label=pending||goal&&!leoGoalLead(leading?suffix:left)?'('+match[1]+')':'[]';
 const space=leading&&!/^[ \t]/.test(right)?' ':'';
 const edits=[{from,to:pos,insert:gap+label+space}];
 const word=right.trimStart();
 if(!leoArgumentInput()&&leading&&/^[a-z]/.test(word)&&stepOpeningWord.test(word)){
   const at=pos+right.length-word.length;
   edits.push({from:at,to:at+1,insert:word[0].toUpperCase()})
 }
 const changes=tr.changes.constructor.of(edits,doc.length);
 const draft=changes.apply(doc),rows=structure(draft,false,structure(tr.startState.doc),changedFrom(tr)).rows;
 const at=from+gap.length;
 const row=rows[i],step=(row.steps||[row]).find(s=>s.mark&&(s.from??line.from)+s.mark.from===at);
 if(!step||!stepDisplay(rows,step))return;
 const anchor=at+label.length+(leading?1:0);
 return [tr,{changes,sequential:true,selection:{anchor}}]
}
// A shortcut after a full stop starts the next sentence. Enter before
// its command breaks the paragraph before the label, keeping them together.
const pendingRolePrefix=/(?:^|\.[ \t]+)(\((?:Assumption|Conclusion|Goal)(?: \d+)?\))[ \t]*$/i;
function breakBeforeStep(tr){
 const {doc,selection}=tr.startState,{head,empty}=selection.main;
 if(!empty||selection.ranges.length!==1||tr.newDoc.lines!==doc.lines+1)return;
 const line=doc.lineAt(head);
 if(head!==line.to||tr.newDoc.sliceString(head,tr.newSelection.main.head)!=='\n')return;
 const hit=line.text.match(pendingRolePrefix);
 if(!hit)return;
 const row=structure(doc).rows[line.number-1],step=row.steps&&leoSourceSteps(row).at(-1)||row;
 if(!step.mark?.role||step.mark.from!==0||(step.raw??line.text.trim())!==hit[1])return;
 if(hit.index===0)return []; // The label already starts its own line.
 const from=line.from+hit.index+1,insert='\n'+hit[1]+' ';
 return [tr,{changes:{from,to:head+1,insert},selection:{anchor:from+insert.length},sequential:true}]
}
// Preserve the capitalization of mathematical variables. Capitalize a
// recognized opening word after a leading label, including typed commands.
function capitalAfterStep(tr){
 // Case distinguishes Leo's starters from connective prose.
 if(leoArgumentInput())return;
 const {head,empty}=tr.newSelection.main;
 if(!empty||tr.newSelection.ranges.length!==1)return;
 const line=tr.newDoc.lineAt(head);
 const left=line.text.slice(0,head-line.from);
 const hit=left.match(/(?:^|\.\s+)(?:Next\s*,\s*)?(?:\[(?:\d+\.)+\d+\]|\((?:Assumption|Conclusion|Argument|Goal|Step)(?: \d+)?\))\s+([a-z][a-zA-Z]*)$/);
 if(!hit||!stepOpeningWord.test(hit[1]))return;
 const from=head-hit[1].length,rows=changedStructure(tr).rows,row=rows[line.number-1];
 const step=row.steps?stepAt(row,from):row;
 if(!step?.mark||step.mark.from!==(step.next||0)||!stepDisplay(rows,step))return;
 return [tr,{changes:{from,to:from+1,insert:hit[1][0].toUpperCase()},sequential:true}]
}
function stepQuery(left){
 const goal=leoArgumentInput()&&left.match(/\bProve\s+(Go(?:a(?:l(?:[ \t]+\d*)?)?)?)$/i);
 if(goal)return goal[1];
 const role=left.match(/\b(?:by(?:\s+using)?|from|as in|using|of|and)\s+((?:Assumption|Conclusion)[ \t]+\d*)$/i);
 if(role)return role[1];
 const custom=left.match(/\b(?:by|from|as in|using|of|and)\s+(Step[ \t]+(?:\(\d*|[\p{L}][^.,:()#\n]*))$/iu);
 if(custom)return custom[1];
 // Keep the existing completions for other citation phrases such as “as in”.
 return left.match(/\bby\s+(Step[ \t]+[\d.]*)$/i)?.[1]||
   left.match(/\b(?:from|as in|using|of|and)\s+(St(?:e(?:p(?:\s+[\d.]*)?)?)?)$/i)?.[1]
}
function typeStepReferences(tr){
 if(!tr.docChanged)return tr;
 const event=tr.annotation(Transaction.userEvent);
 if(tr.isUserEvent('input')&&!tr.isUserEvent('input.paste')&&!nbInput(tr)){
   const split=breakBeforeStep(tr);
   if(split)return split
 }
 if(event==='input.type'||event==='input'||event==='input.notebook'||nbContinuation(tr)){
   const label=stepShortcut(tr)||capitalAfterStep(tr);
   if(label)return label
 }
 if(!tr.isUserEvent('input.type')&&!tr.isUserEvent('input.paste')&&event!=='input')return tr;
 const doc=tr.newDoc;
 let first=doc.lines,last=-1;
 tr.changes.iterChanges((a,b,c,d)=>{
   if(c===d)return;
   first=Math.min(first,doc.lineAt(c).number-1);
   last=Math.max(last,doc.lineAt(d).number-1)
 });
 if(last<first)return tr;
 const edits=stepInputEdits(doc,first,last,tr);
 // The first digit may already have been resolved. When the user types
 // another digit (or ".4"), extend the visible number, never the stamp.
 tr.changes.iterChanges((a,b,c,d,insert)=>{
   if(a!==b||!/^(?:\.)?\d+$/.test(insert.toString()))return;
   const old=tr.startState.doc,line=old.lineAt(a),i=line.number-1;
   const dot=old.sliceString(Math.max(line.from,a-1),a)==='.';
   const end=a-Number(dot);
   if(end<=line.from||!/[\d\]]/.test(old.sliceString(end-1,end)))return;
   const rows=structure(old).rows,row=rows[i];
   for(const e of stepLineEdits(old,i)){
     if(line.from+e.to!==end||!/^(?:Step|Assumption|Conclusion|Goal) \d/.test(e.value))continue;
     // “Step 1.1.” at a sentence boundary labels the command still to
     // come. Its next digit must not extend a citation to an earlier step.
     if(/(?:^|\.\s+)\s*(?:Next\s*,\s*)?Step[ \t]+\d+(?:\.\d+)*$/i.test(line.text.slice(0,e.to)))continue;
     const step=row.steps?stepAt(row,end):row;
     const oldTarget=dot&&stepByLabel(rows,step,e.value);
     const prefix=oldTarget?legacyStepDisplay(rows,oldTarget)+'.':e.value;
     const label=prefix+insert.toString(),target=stepByLabel(rows,step,label);
     edits.push({from:tr.changes.mapPos(line.from+e.from,1),to:d,
       insert:target?stepCitation(target,target.stamp):label})
   }
 });
 if(!edits.length)return tr;
 edits.sort((a,b)=>a.from-b.from);
 const changes=tr.changes.constructor.of(edits,doc.length);
 const effects=tr.isUserEvent('input.paste')?[visibleStepPaste.of(true)]:[];
 return [tr,{changes,effects,sequential:true,selection:tr.newSelection.map(changes,1)}]
}
// The single widget represents the entire stored label. Arrow keys and
// Backspace must not enter or delete individual hidden address digits.
function stepAtomicRanges(view){
 const ranges=[],doc=view.state.doc;
 for(const {from,to} of view.visibleRanges){
   for(let n=doc.lineAt(from).number;n<=doc.lineAt(to).number;n++){
     const line=doc.line(n);
     if(!line.text.includes('[')&&!numericStepSyntax.test(line.text))continue;
     for(const e of stepLineEdits(doc,n-1)){
       if(line.from+e.from>=from&&line.from+e.to<=to)
         ranges.push(Decoration.mark({class:'stepNumber'}).range(line.from+e.from,line.from+e.to))
     }
   }
 }
 return Decoration.set(ranges,true)
}
function copyStepReferences(text,state){
 const {doc,selection}=state,range=selection.main;
 if(selection.ranges.length!==1||!text.includes('[')&&!numericStepSyntax.test(text))return text;
 const first=doc.lineAt(range.from),from=range.empty?first.from:range.from,to=from+text.length;
 if(to>doc.length||doc.sliceString(from,to)!==text)return text;
 const edits=[];
 for(let n=first.number;n<=doc.lineAt(to).number;n++){
   const line=doc.line(n),steps=stepLineEdits(doc,n-1);
   if(!steps.length)continue;
   for(const e of steps.concat(partNumberEdits(doc,n-1))){
     const a=line.from+e.from,b=line.from+e.to;
     if(a>=from&&b<=to)edits.push({from:a-from,to:b-from,value:e.value})
   }
 }
 return stepProjection(text,edits.sort((a,b)=>a.from-b.from)).text
}
function proofStepOptions(doc,pos,markedOnly=false){
 const rows=structure(doc).rows,i=doc.lineAt(pos).number-1,part=inProof(rows,i,pos);
 const scope=part?.rows||rows,k=part?.i??i;
 if(!part&&!rows[i].depth||scope[k].comment&&!scope[k].announcement)return [];
 // A completion may point into any still-open ancestor, including
 // a named header whose proof result is not yet available for citation.
 const here=scope[k];
 if(part&&here.completes){
   const targets=[];
   for(let j=k-1;j>here.owner;j--){
     const target=scope[j],path=target.close?target.visibleIn:target.path;
     if(!target.stamp||target.waiting||!path?.length||path.some((id,n)=>here.path[n]!==id))continue;
     if(markedOnly&&!target.mark)continue;
     const label=stepDisplay(scope,target);
     if(label)targets.push({label,detail:stepMenuText(scope,target),input:stepCitation(target,target.stamp)})
   }
   return targets
 }
 const entries=markedOnly?markedSteps(scope,k):citationOptions(scope,k);
 return entries.flatMap(c=>{
   if(c.prefix||c.index===scope[k].claim)return [];
   const target=scope[c.index],label=stepDisplay(scope,target);
   if(!label)return [];
   const detail=stepMenuText(scope,target);
   return [{label,detail,input:stepCitation(target,c.stamp)}]
 })
}
