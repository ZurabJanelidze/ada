// The CodeMirror document and the project's cover are the only editable data.
// The book is a layout of those data. Only the paragraph under the caret needs
// a browser editing surface. No mathematical text is reconstructed from SVG.
let notebook=null;
const nbFields={title:'Title',author:'Author',address:'Address',abstract:'Abstract',msc:'MSC',acknowledgements:'Acknowledgements'};
const nbLimit={title:140,author:500,address:2000,abstract:12000,msc:1000,acknowledgements:12000};
function nbButton(label,title,click,cls=''){
 const b=button(label,null,click,cls);
 b.type='button';b.title=title;b.setAttribute('aria-label',title);
 return b
}
const nbModes={
 auto:['Auto','Recognise the writing at the caret. Resume prose after an inline expression.',''],
 sections:['Sections','Write a heading, statement, declaration or comment. Start or end a proof.','Sections'],
 expressions:['Expressions','Insert an expression here using the formulators of this theory and its ancestors.','Expressions'],
 raw:['Raw [ADA]','Type bracket expressions in a fixed-width font. Symbols and backslashes stay literal. Leo adds no automatic pins to raw assumptions.','Expressions'],
 latex:['LaTeX','Insert inline LaTeX here or start a native LaTeX block on an empty line.','Expressions'],
 deductions:['Deductions','Write steps in an argument or an open proof. See Arguments in Commands.','Arguments']
};
function notebookTools(){
 const tools=el('div');tools.id='nbTools';
 const cover=nbButton('Cover','Go to title and cover fields',()=>notebook?.goCover());
 const body=nbButton('Manuscript','Go to the first editable page',()=>notebookGo(0));
 const add=nbButton('+ Paragraph','Write at the end of the manuscript',()=>notebook?.append());add.id='nbWrite';
 const modes=el('div');modes.id='nbModes';
 modes.setAttribute('role','group');modes.setAttribute('aria-label','Interpret typing as');
 const compact=el('select');compact.id='nbMode';compact.setAttribute('aria-label','Interpret typing as');
 for(const [id,[name,detail]] of Object.entries(nbModes)){
   const b=nbButton(name,detail,()=>notebook?.setMode(id));
   b.dataset.mode=id;b.setAttribute('aria-label',name);b.setAttribute('aria-pressed',String(id==='auto'));
   b.onmousedown=e=>e.preventDefault();
   modes.append(b);compact.add(new Option(name,id))
 }
 compact.onchange=()=>notebook?.setMode(compact.value);
 const info=el('span');info.id='nbProgress';info.setAttribute('role','status');
 tools.append(cover,body,add,modes,compact,nbSuggestControl(),info);
 if(typeof nbOnlineTeX==='function'&&nbOnlineTeX())info.before(nbLiveButton());
 return tools
}
function openNotebook(pane){
 notebook=new Notebook(pane);
 $('#nbSentenceAda').hidden=false;
 notebook.refresh()
}
function closeNotebook(){
 nbDismissActivity();
 notebook?.flushTyping();
 const book=notebook;notebook=null;
 $('#nbSentenceAda').hidden=true;
 book?.dispose()
}
function notebookGo(i){
 if(notebook)notebook.go(i)
}
// Keep the text selection when inspecting the reading halo. The proof
// lens owns the portrait during checks and searches, and chat owns it
// when idle. No timers or extra proof requests are needed for this view.
let nbActivity;
function nbDismissActivity(){
 if(!nbActivity)return;
 nbActivity.remove();nbActivity=null
}
function nbDescribeActivity(book){
 if(!nbActivity)return;
 const title=book.workerReading?'Reading manuscript structure':
   book.paperReading?'Updating notebook layout':'Notebook ready';
 nbActivity.firstChild.textContent=title;
 nbActivity.lastChild.textContent=leoArgumentInput()?
   'Leo checks proofs on request. Choose Confirm to check a written proof.':
   'Reading the manuscript does not confirm proofs.'
}
document.addEventListener('pointerdown',e=>{
 if(nbActivity&&!nbActivity.contains(e.target)&&!e.target.closest('#adaChatToggle'))nbDismissActivity()
},true);
document.addEventListener('keydown',e=>{
 if(nbActivity){
   nbDismissActivity();
   if(e.key==='Escape'){e.stopPropagation();e.preventDefault()}
 }
},true);
document.addEventListener('ada:search-display',nbDismissActivity,true);
document.addEventListener('mousedown',e=>{
 if(e.target.closest('#adaChatToggle[data-reading]:not([data-search])'))e.preventDefault()
},true);
document.addEventListener('click',e=>{
 const badge=e.target.closest('#adaChatToggle:not([data-search])');
 if(!badge||!notebook||(!notebook.readingNow&&!nbActivity))return;
 e.preventDefault();e.stopPropagation();
 if(nbActivity){nbDismissActivity();return}
 nbActivity=el('div','nbActivity');
 nbActivity.setAttribute('role','status');
 nbActivity.append(el('strong'),el('span'));
 nbActivity.style.top=badge.getBoundingClientRect().bottom+10+'px';
 document.body.append(nbActivity);
 nbDescribeActivity(notebook)
},true);
function notebookUpdate(update){
 if(!notebook)return;
 if(update.docChanged)notebook.changed(update);
 else if(update.startState.field(theoremBadges)!==update.state.field(theoremBadges)||
    update.startState.field(structureState)!==update.state.field(structureState)||
    update.startState.field(statuses)!==update.state.field(statuses)||
    update.startState.field(verification)!==update.state.field(verification))notebook.updateMargins()
}
function nbPosition(node,r){
 Object.assign(node.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'})
}
function nbSelection(node){
 const sel=getSelection();
 if(!sel.rangeCount||!node.contains(sel.anchorNode)||!node.contains(sel.focusNode))return [node.textContent.length,node.textContent.length];
 // Plaintext input normally has one text node. Its UTF-16 offsets
 // already match the notebook's, including a caret inside a long proof.
 function offset(n,pos){
   if(n===node.firstChild&&n.nodeType===Node.TEXT_NODE)return pos;
   const r=document.createRange();r.selectNodeContents(node);r.setEnd(n,pos);
   return r.toString().length
 }
 const a=offset(sel.anchorNode,sel.anchorOffset);
 return [a,sel.isCollapsed?a:offset(sel.focusNode,sel.focusOffset)]
}
function nbSelect(node,a,b=a){
 function place(pos){
   const first=node.firstChild;
   if(first?.nodeType===Node.TEXT_NODE&&pos<=first.length)return [first,Math.max(0,pos)];
   const tree=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
   for(let p=tree.nextNode();p;p=tree.nextNode()){
     if(pos<=p.length)return [p,Math.max(0,pos)];
     pos-=p.length
   }
   return [node,node.childNodes.length]
 }
 const anchor=place(a);
 getSelection().setBaseAndExtent(...anchor,...(a===b?anchor:place(b)))
}
// The editable paragraph and the printed ink use the same part numbers.
// Keep selection positions aligned when a selector gains or loses digits.
function nbPartLine(doc,i,inverse=false){
 const raw=doc.line(i+1).text;
 const edits=/#\d/.test(raw)?partNumberEdits(doc,i,inverse):[];
 if(!inverse&&(raw.includes('[')||numericStepSyntax.test(raw)))edits.push(...stepLineEdits(doc,i));
 const flush=inverse?-1:nbFlushOffset(raw);
 if(flush>=0)edits.push({from:flush,to:flush+nbFlushLeft.length,value:''});
 // Project the first step's source indentation away before supplying
 // "Proof. ". Keep the original positions for selections and citations.
 if(!inverse&&(/^[ ]+\S/.test(raw)||nbExtraProofSpace.test(raw))){
   const context=nbContext(doc,i);
   if(context.opening)edits.push({from:0,to:raw.length-raw.trimStart().length,value:''});
   else if(context.explicitOpener||nbProofDraft(raw)){
     const gap=raw.match(nbExtraProofSpace);
     if(gap)edits.push({from:gap[1].length,to:gap[0].length,value:' '})
   }
 }
 return stepProjection(raw,edits.sort((a,b)=>a.from-b.from))
}
// A pasted .ada citation already counts hidden declarations. Project
// just its selector into Notebook coordinates before the usual write
// converts visible numbers back. At this point a printed “Assumption 1”
// is still distinguishable from a stored address such as [1.11.1].
function nbPastedParts(doc,first,before,pasted,after){
 const sites=new Set();
 for(const m of pasted.matchAll(/\[\d+(?:\.\d+)+\](?=#\d)/g))sites.add(m.index+m[0].length);
 if(!sites.size)return pasted;
 const line=doc.line(first+1),full=before+pasted+after;
 const text=leoArgumentInput()&&leoProofHeading(line.text)?full:full.replace(nbOpener,'');
 const start=line.from+text.length-after.length-pasted.length;
 const draft=editor.state.changes({from:line.from,to:line.to,insert:text}).apply(doc);
 nbDraftStructure(doc,draft,first);
 const edits=[];
 for(let i=first;i<=first+draft.lines-doc.lines;i++){
   const base=draft.line(i+1).from-start;
   for(const {from,to,value} of partNumberEdits(draft,i)){
     if(sites.has(base+from)&&base+to<=pasted.length)
       edits.push({from:base+from,to:base+to,value})
   }
 }
 return stepProjection(pasted,edits).text
}
// Keep the editable paragraph in sync with names and numbers changed by
// the editor, so the next keystroke cannot restore stale references.
function nbSyncCustomLabels(doc,edit,input,renamed){
 if(edit.composing||edit.context.explicitComment)return;
 if(!renamed&&!/\bStep(?:\s*:\s*|\s+)\(\d+\)/i.test(input))return;
 const node=edit.node,current=node.textContent;
 if(!current.endsWith(input)||isComment(input))return;
 const line=doc.line(edit.key+1);
 if(line.text===input)return;
 const projected=nbPartLine(doc,edit.key);
 const mask=s=>s.replace(/\b(Step(?:\s*:\s*|\s+)\()\d+\)/gi,'$1)');
 if(input===projected.text||!renamed&&mask(input)!==mask(projected.text))return;
 const pos=editor.state.selection.main.head-line.from,[a,b]=nbSelection(node);
 if(a!==b||pos<0||pos>line.length)return;
 const prefix=current.slice(0,current.length-input.length);
 node.textContent=prefix+projected.text;
 nbSelect(node,prefix.length+projected.offset(pos));
 edit.savedSteps=null
}
// The caret map already relates the printed letters, shortened labels
// and squares to the selection. Spaces are positioned by the compositor,
// so take them (including deliberate line breaks) from the reading.
function nbPrintedSlice(edit,from,to){
 const {map,node}=edit,text=node.textContent;
 const ink=map?.rows.flatMap(row=>row.glyphs)||[];
 const start=ink[0]?.proofMark==='start',end=ink.at(-1)?.proofMark==='end';
 const first=start?text.match(nbOpener)?.[0].length||0:0;
 const last=end?text.match(/(?<![^\s.])QED\.\s*$/i)?.index??text.length:text.length;
 // Home and End stop just inside the protected proof boundaries.
 // Include the marks for a whole paragraph, never for a single word.
 const whole=from<=first&&to>=text.slice(0,last).trimEnd().length;
 const opening=start&&(whole||from===0&&to>=first);
 const closing=end&&(whole||to===text.length&&from<=last);
 const a=Math.max(first,from),b=Math.min(last,to);
 const current=map?.source===text;
 const marks=current&&ink.length?map.marks:nbExpressionMarks(text,null,edit);
 let selected=text.slice(a,b);
 if(current&&ink.length&&a<b){
   let at=a,result='';
   const gaps=until=>text.slice(at,until).replace(/\S/gu,'');
   // A generated phrase may map several words onto a single source
   // position. Keep the compositor's word spaces in those runs too.
   function append(g){
     if(g.spaceBefore&&result&&!/\s$/u.test(result))result+=' ';
     result+=g.s
   }
   for(const g of ink){
     if(g.proofMark==='start'||g.proofMark==='end'||g.from==null)continue;
     if(g.from===g.to){
       if(g.from>=a&&(g.from<b||g.from===b&&b===last))append(g);
       continue
     }
     if(g.to<=a||g.from>=b)continue;
     if(g.from>at)result+=gaps(g.from);
     // The text of a partially selected substitution still belongs to
     // the selection. Several printed letters can share one input span.
     if(g.from>=a&&g.to<=b)append(g);
     else if(g.to>at){
       for(let i=Math.max(at,g.from);i<Math.min(b,g.to);i++)
         if(!marks?.has(i))result+=text[i]
     }
     at=Math.max(at,g.to)
   }
   selected=result+gaps(b)
 }else if(a<b){
   // Typing can precede the next layout. Do not apply stale offsets.
   const edits=[];
   function replace(left,right,value){
     if(left>=a&&right<=b)edits.push({from:left-a,to:right-a,value})
   }
   for(const pos of marks?.keys()||[])replace(pos,pos+1,'');
   let offset=0;
   for(const marker of leoSoftBullets(text)){
     if(marker){
       const dash=offset+marker[0].indexOf('-');
       replace(dash,dash+marker[1].length,'•')
     }
     offset=text.indexOf(nbSoftBreak,offset)+1
   }
   if(ink.some(g=>g.proofMark==='open'||g.proofMark==='close')){
     for(const p of leoArgumentFragments(text,true))
       if(p.argumentMarker==='open'||p.argumentMarker==='close')
         replace(p.from,p.to,p.argumentMarker==='open'?'▪':'▫')
   }
   selected=stepProjection(selected,edits.sort((x,y)=>x.from-y.from)).text
 }
 if(opening)selected='Proof. ■'+(selected?' ':'')+selected;
 if(closing)selected=selected.replace(/[ \t]+$/,'')+(selected.trimEnd()?' ':'')+'□';
 return selected
}
function nbCopySelection(doc,edit,from,to){
 const text=edit.node.textContent;
 if(!edit.field&&(active.displays.writer==='leo'||edit.context?.explicitComment||
    text.includes(nbSoftBreak)||!active.displays.implicitPremises?.length))
   return nbPrintedSlice(edit,from,to);
 // Older readings can abbreviate the premises without changing the
 // editable buffer. Project complete abbreviations into the selection.
 let selected=text.slice(from,to);
 if(edit.field||!active.displays.implicitPremises?.length||!/\b(?:Let|Assume|For\s+(?:any|all))\s/i.test(selected))return selected;
 const i=edit.key,{rows}=structure(doc),row=rows[i];
 if(row.cluster||row.cmd==='notation'||isComment(row.line.text))return selected;
 const reading=nbPartLine(doc,i),prefix=text.lastIndexOf(reading.text);
 if(prefix<0)return selected;
 const env=visualEnv(i,'',doc),ctx=row.paragraph&&stepContext(rows,row.paragraph);
 // Use the same protected spans and premise wording as the page, including
 // nested conditions, parallel subproofs and both directions of an iff.
 for(const step of row.steps?leoSourceSteps(row).slice().reverse():[null]){
   if(leoKeepsWords(row.paragraph,step))continue;
   const unit=readerUnit(rows,i,step,ctx);
   if(!unit)continue;
   const offset=pos=>prefix+reading.offset(unit.base-row.line.from+pos);
   for(const e of premiseEdits(unit.raw,unit.marks,env).reverse()){
     const a=offset(e.from),b=offset(e.to);
     if(a>=from&&b<=to)selected=selected.slice(0,a-from)+e.words+selected.slice(b-from)
   }
 }
 return selected
}
// When printed text comes from another application there is no saved
// spelling. Recover omitted inputs only in a formal sentence. Verification
// still checks the resulting source in its own scope.
function nbIffInputs(clause,pins){
 let depth=0,split;
 for(const m of clause.matchAll(/[()[\]{}⟨⟩]|\biff\b/gi)){
   if('([{⟨'.includes(m[0]))depth++;
   else if(')]}⟩'.includes(m[0]))depth--;
   else if(!split||depth<split.depth)split={depth,at:m.index}
 }
 if(!split)return [];
 function free(text){
   const names=[],bound=renameBinders(text);
   readFormulatorPatterns(text,pins,new Set(),{discover:(token,at)=>{
     if(!pins.has(token)&&renameHead(token)&&!bound.some(d=>d.token===token&&d.lead<=at&&at<d.limit))
       names.push({token,at})
   }});
   return new Set(names.sort((a,b)=>a.at-b.at).map(d=>d.token))
 }
 const left=free(clause.slice(0,split.at)),right=free(clause.slice(split.at+3));
 return [...left].filter(t=>right.has(t)).sort((a,b)=>displayArgs(a)-displayArgs(b))
}
function nbPastedSource(doc,first,text,range){
 // Leo infers undeclared inputs while reading. Do not insert the inferred
 // declarations into the author's text as part of a clipboard operation.
 if(!range||leoArgumentInput())return text;
 // Only interpret the pasted part, even if the editor replaced a whole
 // paragraph containing other, already checked, proof steps.
 const start=text.startsWith(range.before)?range.before.length:0;
 const end=text.length-(text.endsWith(range.after)?range.after.length:0);
 if(!/\b(?:we\s+are\s+given\b|we\s+(?:always\s+have|define)\s*:|(?:for|and)\s+arbitrary\b|for\s+(?:any|all)\b.*?\biff\b)/i.test(text.slice(start,end)))return text;
 const line=doc.line(first+1);
 const draft=editor.state.changes({from:line.from,to:line.to,insert:text}).apply(doc);
 const {rows}=structure(draft,false,structure(doc),first),lines=text.split('\n');
 const differentDisplay=new Map();
 function declarations(claim){
   const s=claim-first;
   const title=(s>=0?lines[s]:rows[claim].line.text);
   const body=title.slice(notebookPrefix(title).length).trimStart();
   return renameBinders(body).filter(d=>d.lead===0).map(d=>spelling(d.token))
 }
 function printed(full,env){
   for(const e of premiseEdits(full,[],env).reverse())
     full=full.slice(0,e.from)+e.words+full.slice(e.to);
   return full
 }
 function recover(raw,row,step,i){
   const at=(step?.from??row.line.from)-line.from;
   if(at>=end||at+raw.length<=start)return raw;
   if(step?.comment||isComment(raw)||intuition.test(raw))return raw;
   const lead=step?raw.match(nbStepPrefix)[0]:notebookPrefix(raw);
   let body=raw.slice(lead.length);
   // A theorem can declare x, F() even though F(x) mentions F first.
   // Use its order only if the expansion displays exactly as pasted.
   if(step?.open&&step.path.length===1&&step.claim>=0&&/\bwe\s+are\s+given\b/i.test(body)){
     const m=/^\s*(Now\s+)?(?:assume|let\s+(.+?)\s+be\s+(?:such\s+that|arbitrary\s+and\s+assume))\s+we\s+are\s+given\s+(.+)$/i.exec(body);
     const names=m&&declarations(step.claim);
     if(names?.length){
       const full=lead+(m[1]?'Now let ':'Let ')+names.join(', ')+' be such that '+m[3];
       if(printed(full,visualEnv(i,'',draft))===raw)return full;
       // The receiving theory may show more inputs than the original.
       // Check the same wording using only the names explicit on paste.
       const exceptTokens=m[2]?renameNotation(m[2]).map(d=>d.token):[];
       if(printed(full,{pins:nbPins(draft,i),implicit:{enabled:true,exceptTokens}})===raw){
         differentDisplay.set(step.stamp,{total:names.length,shown:exceptTokens.length});
         return full
       }
     }
   }
   if(/\b(?:for|and)\s+arbitrary\b/i.test(body)&&/\bfor\s+(?:arbitrary|any|all)\b/i.test(body))
     body=body.replace(/\b(for)\s+arbitrary\b/gi,'$1 any').replace(/\s+and\s+(?:arbitrary|any)\s+/gi,', ');
   const iff=/^\s*We\s+(always\s+have|define)\s*:\s*(.+\biff\b.+)$/i.exec(body);
   // A qualification such as “For arbitrary u” can survive when the
   // shared inputs of an equivalence have all been left implicit.
   const kept=!step&&!iff&&/^\s*for\s+(?:any|all)\b.*\biff\b/i.test(body)
     ?renameBinders(body.trimStart()).filter(d=>d.lead===0):[];
   if(iff||kept.length){
     const pins=nbPins(draft,i);
     if(step)for(const token of renameScope(rows,{row,i,step}).before)pins.add(token);
     for(const d of kept)pins.add(d.token);
     const clause=iff?iff[2]:body.trimStart().slice(kept.at(-1).to).replace(/^\s*,\s*(?:we\s+have\s+)?/i,'');
     const inputs=nbIffInputs(clause,pins);
     if(inputs.length){
       if(iff){
         const cmd=step?(/^define$/i.test(iff[1])?'Assume for':'Conclude for'):'For';
         body=(step?'':' ')+cmd+' any '+inputs.map(spelling).join(', ')+', '+clause
       }else{
         const pos=body.length-body.trimStart().length+kept.at(-1).to;
         const full=lead+body.slice(0,pos)+', '+inputs.map(spelling).join(', ')+body.slice(pos);
         if(printed(full,visualEnv(i,'',draft))===raw)return full
       }
     }
   }
   return lead+body
 }
 for(let j=0;j<lines.length;j++){
   const i=first+j,row=rows[i];
   if(!row.cmd||row.cluster||row.cmd==='notation'||isRoot(row.cmd)||isComment(lines[j]))continue;
   if(row.steps){
     for(const step of leoSourceSteps(row).slice().reverse()){
       if(step.compound)continue;
       const a=step.from-row.line.from;
       lines[j]=lines[j].slice(0,a)+recover(step.raw,row,step,i)+lines[j].slice(a+step.raw.length)
     }
   }else lines[j]=recover(lines[j],row,null,i)
 }
 // Convert a pasted part through its original position to the receiving
 // theory's numbering. Other citations in the paragraph are untouched.
 if(differentDisplay.size&&/#\d/.test(text)){
   const expanded=editor.state.changes({from:line.from,to:line.to,insert:lines.join('\n')}).apply(doc);
   structure(expanded,false,structure(doc),first);
   for(let j=0;j<lines.length;j++){
     const i=first+j;
     for(const {from,to,target} of linePartSites(expanded,i).reverse()){
       const counts=differentDisplay.get(target?.stamp);
       if(!counts)continue;
       const n=Number(lines[j].slice(from+1,to));
       if(n<=counts.shown)continue;
       const part=displayedPart(target,'#'+(n+counts.total-counts.shown),expanded,'',i);
       lines[j]=lines[j].slice(0,from)+part+lines[j].slice(to)
     }
   }
 }
 return lines.join('\n')
}
// A word is one undo event, even if typing pauses between letters.
// Give its first edit the normal (isolated) Notebook event. For subsequent
// edits use CodeMirror's joinable changes, with the same history time and
// a marker so the Notebook filters still handle references and labels.
const nbWordPart=StateEffect.define();
// Intermediate history states are never drawn. Only the final state
// needs a projection of the saved dependency graph.
const nbHistoryStates=new WeakSet();
function nbContinuation(tr){return tr.effects?.some(e=>e.is(nbWordPart))}
function nbInput(tr){return tr.isUserEvent?.('input.notebook')||nbContinuation(tr)}
function joinManuscriptHistory(tr,adjacent){
 if(nbContinuation(tr))return true;
 // Source uses CodeMirror's native typing groups. Break an otherwise
 // adjacent burst at the start of a word, leaving trailing spaces attached.
 if(!adjacent||tr.annotation(Transaction.userEvent)!=='input.type')return adjacent;
 const before=tr.startState.selection.main;
 if(!before.empty||!before.head)return false;
 const pos=tr.changes.mapPos(before.head,-1);
 return !/\s/.test(tr.startState.sliceDoc(before.head-1,before.head))||
   /\s/.test(tr.newDoc.sliceString(pos,pos+1))
}
function nbWordInput(edit,doc,event){
 const old=edit.previous,text=edit.node.textContent;
 const [a,end]=nbSelection(edit.node),prior=edit.word;
 const start=end-(text.length-old.length);
 const inserted=start>=0&&start<end&&a===end&&
   old.slice(0,start)===text.slice(0,start)&&old.slice(start)===text.slice(end);
 const letters=inserted?text.slice(start,end):event?.data;
 if(!letters||/[\r\n]/.test(letters))return null;
 const space=/^\s+$/.test(letters);
 const contiguous=inserted&&prior?.doc===doc&&prior.end===start;
 const join=contiguous&&!(prior.space&&prior.hasWord&&!space);
 return {contiguous,join,time:join?prior.time:Date.now(),hasWord:!space||!!(join&&prior.hasWord),
   space:/\s$/.test(letters),end}
}
function nbHistoryControl(redoing){
 if(latexView){
   (redoing?redo:undo)(latexView.code);latexView.code.focus();return
 }
 if(notebook&&!notebook.edit?.field)return notebook.history(redoing);
 (redoing?redo:undo)(editor);editor.focus()
}
// Printed editions omit whitespace-only source lines. Restore them only
// on the editable paper, without synthesizing comments or proof commands.
// Merge by source position so even large runs of empty lines stay linear.
function nbKeepEmptyLines(model,doc,rows,hidden,edit){
 const blocks=model.blocks,leo=active.displays.writer==='leo';
 const end=blocks.findLastIndex(b=>b.nbFrom!=null)+1;
 let merged,at=0,last=-2,inside=false;
 for(const [i,row] of rows.entries()){
   if(row.line.text.trim()||hidden.has(row))continue;
   merged??=[];
   while(at<end&&!(blocks[at].nbFrom>=i))merged.push(blocks[at++]);
   if(blocks[at]?.nbFrom===i)continue;
   if(i!==last+1)inside=nbContext(doc,i).inside;
   last=i;
   const proof=edit?.key===i?edit.context.inside:inside;
   const prior=blocks[at-1];
   const indent=proof?Math.min(10,1.5*(row.depth||1))+(leo||row.paragraph?.leo?proofLabelIndent:0):0;
   const firstIndent=proof?prior?.kind==='proof'&&rows[prior.nbFrom]?.cmd!=='proof'&&
     (!leo||i>0&&!rows[i-1].line.text.trim()):
     !leo||prior?.kind==='comment';
   const block={kind:proof?'proof':'comment',nbBlank:true,nbFrom:i,nbTo:i,indent,firstIndent,runs:[{break:true}]};
   if(proof&&active.displays.indentSubarguments!==false&&row.paragraph?.manualDepth)
     block.proofDepth=leoDepthAt(rows,i,'')-1;
   // A separate QED shares the last printed baseline. With a gap before
   // it, that baseline belongs to the last blank, not the last deduction.
   if(prior?.proofEndSource===i+1&&prior.runs.at(-1)?.leoEnd){
     block.proofEndSource=prior.proofEndSource;
     block.runs.push(prior.runs.pop());
     delete prior.proofEndSource
   }
   merged.push(nbManualRuns(block,edit?.key===i&&edit.context.flushLeft?nbFlushLeft+row.line.text:row.line.text))
 }
 if(merged)model.blocks=merged.concat(blocks.slice(at))
}
class Notebook{
 constructor(pane){
   this.pane=pane;
   const shortcut=$('#shortcut');
   this.hints=Array.from(shortcut.childNodes);
   shortcut.textContent='Shift+Enter keeps the line number  ·  Dash + space adds a bullet  ·  Tab indents or centers  ·  Esc hides suggestions';
   this.mode=$('#nbMode').value;
   this.book=el('div','nbBook');
   this.pages=[];this.places=new Map();this.version=0;this.scale=1;
   this.owner=active;this.writing=false;
   this.inputBuffer=new NotebookInput(batch=>this.commitTyping(batch));
   pane.replaceChildren(this.book);
   pane.setAttribute('aria-label','Notebook · editable manuscript');
   pane.focus({preventScroll:true});
   this.observer=new ResizeObserver(()=>this.resize());
   this.observer.observe(pane);
   // Refresh the sheet above and below the viewport ahead of scrolling.
   // The active paragraph also stays current during a jump between pages.
   this.nearby=new Set();
   if(typeof IntersectionObserver==='function'){
     this.visibility=new IntersectionObserver(entries=>{
       let arrived=false;
       for(const entry of entries){
         const page=this.sheets.get(entry.target);
         if(!page)continue;
         if(entry.isIntersecting){
           this.nearby.add(page);
           if(page.kind!=='cover'&&page.kind!=='contents')arrived=true
         }
         else this.nearby.delete(page)
       }
       if(arrived)this.updateMargins()
     },{root:pane,rootMargin:'100% 0px'})
   }
   this.listeners=new AbortController();
   const options={signal:this.listeners.signal};
   // A command may inspect the source before the browser blurs the input.
   const commit=()=>this.flushTyping();
   const capture={...options,capture:true};
   for(const name of ['pointerdown','copy','cut','paste','compositionstart','drop'])
     document.addEventListener(name,commit,capture);
   document.addEventListener('keydown',e=>{
     if(e.metaKey||e.ctrlKey||e.key.length!==1&&!['Shift','Alt','CapsLock'].includes(e.key))commit()
   },capture);
   window.addEventListener('pagehide',commit,capture);
   this.suggestions=new NotebookSuggestions(this,options);
   this.selection=new NotebookSelection(this);
   // After a drag between two paragraphs the browser sends a click to
   // their common page. Its gap handler would move the caret or add a
   // paragraph. A fresh press always starts a new gesture, even if no
   // click followed the preceding release.
   pane.addEventListener('pointerdown',()=>{this.dragClick=false},capture);
   pane.addEventListener('click',e=>{
     if(!this.dragClick||!e.detail&&!e.clientX&&!e.clientY)return;
     this.dragClick=false;
     e.preventDefault();e.stopPropagation()
   },capture);
   dialog.addEventListener('close',()=>{if(!this.inspecting)this.refresh()},options);
   pane.addEventListener('keydown',event=>this.keys(event),options);
   // A delayed line measurement or pagination must respect scrolling
   // since the last keystroke. Only the next user edit resumes following.
   pane.addEventListener('scroll',()=>{if(this.edit)this.edit.scrolled=true},options);
   document.addEventListener('selectionchange',()=>{
     if(this.edit&&document.activeElement===this.edit.node&&!this.moving&&!this.draftTick)this.paint()
   },options);
   this.info=$('#nbProgress');
   this.info.textContent='Preparing pages…'
 }
 get doc(){return editor.state.doc}
 showSentence(){
   const edit=this.edit;
   if(!edit||edit.field){
     blink('Place the cursor in a statement or proof step to see its [ADA] transcript.');
     return
   }
   const {node,key}=edit,line=this.doc.line(key+1),reading=nbPartLine(this.doc,key);
   const [a,b]=document.activeElement===node?nbSelection(node):edit.savedSelection||nbSelection(node);
   // The Notebook supplies “Proof.” and hides comment markers. A heading
   // also loses its trailing colon. Locate the caret in the visible reading
   // before reversing the variable-length step labels and part selectors.
   const cluster=structure(this.doc).rows[key].cluster,text=edit.wording?.source??node.textContent;
   const at=cluster?b+cluster.titleFrom-Math.max(0,text.indexOf(cluster.title)):
     (edit.wording?.offset(b)??b)+reading.text.length-text.length;
   let lo=0,hi=line.length;
   while(lo<hi){
     const mid=(lo+hi)>>1;
     if(reading.offset(mid)<at)lo=mid+1;else hi=mid
   }
   this.suggestions.close();
   this.inspecting=true;
   dialog.addEventListener('close',()=>{
     this.inspecting=false;
     if(notebook!==this||this.edit!==edit||!node.isConnected||dialog.open)return;
     node.focus({preventScroll:true});nbSelect(node,a,b);this.paint()
   },{once:true});
   showExpression(line.from+lo,reading)
 }
 // Keep the reversible spelling in this Notebook only. Plain text on
 // the system clipboard always belongs to the person reading the page.
 rememberCopy(key,plain,editable){
   this.lastCopy=plain===editable?null:{manuscript:active,key,plain,editable};
   return plain
 }
 dispose(){
   this.live?.close();
   this.version++;
   this.observer.disconnect();this.visibility?.disconnect();this.listeners.abort();
   this.workerReading=false;this.reading(false);
   cancelAnimationFrame(this.categoryFrame);
   clearTimeout(this.timer);cancelAnimationFrame(this.marginTick);cancelAnimationFrame(this.draftTick);
   this.finish(false);this.info.textContent='';
   $('#shortcut').replaceChildren(...this.hints)
 }
 scalePage(page){
   page.host.style.width=595.28*this.scale+'px';page.host.style.height=841.89*this.scale+'px';
   page.element.style.transform='scale('+this.scale+')'
 }
 resize(){
   if(this!==notebook)return;
   this.paneWidth=this.pane.clientWidth;
   const zoom=$('#nbZoom').value,fit=Math.max(.4,(this.paneWidth-12)/595.28);
   const scale=zoom==='auto'?Math.min(fit,1.42):zoom==='fit'?fit:Number(zoom);
   // Keep the same point on the sheet under the centre while zooming.
   // The gaps between pages have a fixed height in screen pixels.
   const pane=this.pane,mid=pane.clientHeight/2,old=this.scale;
   const at=Math.max(0,pane.scrollTop+mid-22),page=Math.floor(at/(841.89*old+20));
   const y=(at-page*20)/old;
   const x=(pane.scrollLeft+pane.clientWidth/2-Math.max(0,(pane.clientWidth-595.28*old)/2))/old;
   this.scale=scale;
   manuscriptZoom?.limits(scale);
   for(const p of this.pages)this.scalePage(p);
   if(old!==scale&&this.pages.length){
     if(pane.scrollTop>0)pane.scrollTop=y*scale+page*20+22-mid;
     pane.scrollLeft=Math.max(0,x*scale-pane.clientWidth/2);
     if(this.edit&&!this.moving)this.paint(!this.edit.scrolled)
   }
 }
 reading(busy,worker=false){
   if(worker)this.workerReading=busy;
   else{
     this.paperReading=busy;
     if(busy)this.lastInput=this.doc
   }
   busy=!!(this.workerReading||this.paperReading);
   if(nbActivity)nbDescribeActivity(this);
   const badge=document.getElementById('adaChatToggle');
   if(!badge||busy===this.readingNow)return;
   this.readingNow=busy;
   badge.toggleAttribute('data-reading',busy);
   if(busy)badge.setAttribute('aria-description','Show notebook activity');
   else badge.removeAttribute('aria-description')
 }
 // Coalesce a burst of input into at most one local paint per frame.
 // Version, owner, document and region must still agree after awaiting
 // cached formula metrics. No late paint may overwrite a later edit.
 draft(edit){
   if(!this.localTyping||edit.field||this!==notebook||this.edit!==edit)return false;
   this.reading(true);
   const r=edit.region;
   if(this.places.get(edit.key)?.length!==1||r.draftOffset||this.doc.lines!==(this.draftLines??this.mapped?.lines))return false;
   const block=nbDraftBlock(edit);
   if(!block)return false;
   this.refresh(this.doc.lines>100?640:310,true);
   const v=this.version,text=edit.node.textContent;
   // Enter already placed the empty proof baseline and its caret.
   // There is no new ink to compose until the first character arrives.
   if(!text&&r.block.kind==='proof'&&!r.block.runs.length&&r.lines.length===1&&!r.lines[0].ink.length)return true;
   const current=()=>this===notebook&&active===this.owner&&this.edit===edit&&edit.region===r&&
     edit.node.textContent===text&&this.version===v;
   this.draftTick=requestAnimationFrame(async()=>{
     this.draftTick=0;
     if(!current())return;
     try{
       const pages=await notebookPaper({blocks:[block],nbLine:r,leoSpacing:true,acknowledgements:[]});
       if(!current())return;
       const next=pages[0]?.regions[0];
       if(!next||pages.length!==1)return this.refresh();
       this.updateLine(r,next,true)
     }catch{if(current())this.refresh()}
   });
   return true
 }
 refresh(delay=0,paragraph=false){
   if(this!==notebook)return;
   this.coverOutline=null;
   document.getElementById('editorSplash')?.waitForNotebook();
   if(!this.typingBatch)this.live?.schedule();
   clearTimeout(this.timer);cancelAnimationFrame(this.draftTick);this.draftTick=0;
   const v=++this.version;
   this.timer=setTimeout(()=>{this.timer=null;this.render(v,paragraph)},delay)
 }
 refreshCover(){
   if(this!==notebook)return;
   // Never cancel a pending body reflow or reuse its stale page numbers.
   if(!this.coverOutline||this.mapped!==this.doc)return this.refresh();
   this.live?.schedule();
   cancelAnimationFrame(this.draftTick);
   const v=++this.version;
   this.draftTick=requestAnimationFrame(()=>{
     this.draftTick=0;
     this.render(v,false,true)
   })
 }
 async render(v,paragraph,coverOnly=false){
   if(this!==notebook||v!==this.version||active!==this.owner)return;
   this.flushTyping();
   const doc=this.doc;
   const current=()=>this===notebook&&v===this.version&&doc===this.doc&&active===this.owner;
   let last=performance.now();
   const tick=async()=>{
     if(!current())throw Error('Newer layout requested');
     if(performance.now()-last>(this.edit?12:40)){
       await new Promise(resolve=>setTimeout(resolve,0));
       last=performance.now()
     }
   };
   try{
     if(coverOnly){
       const model=pdfModel(()=>{},{coverOnly:true});
       model.nbFront=true;
       model.blocks=this.coverOutline;
       this.reserveCoverField(model);
       const front=await notebookPaper(model,tick);
       if(current())this.mount(front,true);
       return
     }
     const region=paragraph&&this.edit?.region;
     const blankEnd=Number.isInteger(this.edit?.key)&&active.displays.writer==='leo'&&
       /^\s*QED\.?\s*$/i.test(this.edit.node.textContent);
     // A separately written QED shares the last line's baseline. Compose
     // both together when the preceding paragraph grows or shrinks.
     const single=region&&!blankEnd&&
       Number.isInteger(region.key)&&region.hit&&region.block?.proofEndSource==null&&
       this.places.get(region.key)?.length===1&&this.mapped?.lines===doc.lines&&
       !region.block?.nbBlank&&!!doc.line(region.key+1).text.trim()&&
       ['comment','proof','paragraph'].includes(region.block?.kind);
     const references=new Map();
     // Crossing a paragraph with the keyboard keeps the printed reading.
     // Only an intentional edit needs the complete underlying paragraph.
     const {rows}=structure(doc),omissions=observationOmissions(rows);
     const i=this.edit?.key;
     if(definitionProofRow(rows[i])||this.edit?.navigating&&omissions.hidden.has(rows[i])){
       this.start(i,null,'navigate');return this.refresh()
     }
     const model=pdfModel(()=>{},{references,caretRuns:new Map(),line:single?region.key:null,
       omissions,pending:nbPendingWords(this.edit,doc),editing:this.edit?.navigating?undefined:i});
     model.nbReferences=references;
     if(!single)nbKeepEmptyLines(model,doc,rows,omissions.hidden,this.edit);
     // A lone # has a margin mark but no ink. Give it a real line for
     // hit testing and the caret, even after leaving the paragraph.
     for(const block of model.blocks){
       if(!block.runs.length&&block.nbFrom!=null&&nbEmptyComment.test(doc.line(block.nbFrom+1).text))
         block.runs.push({break:true})
     }
     this.reserveCoverField(model);
     // While writing before a standalone QED, let the blank paragraph
     // own the closing square. Reading still uses the last printed step's
     // baseline, including when the author enters by clicking that square.
     let endMark;
     if(blankEnd){
       const prior=model.blocks.find(b=>b.proofEndSource===i);
       if(prior?.runs.at(-1)?.leoEnd){
         endMark=prior.runs.pop();
         delete prior.proofEndSource
       }
     }
     if(Number.isInteger(i)&&!model.blocks.some(b=>b.nbFrom===i||b.proofEndSource===i)){
       const after=model.blocks.findIndex(b=>b.nbFrom>i);
       let at=after;
       if(at<0)at=model.blocks.findLastIndex(b=>b.nbFrom!=null)+1;
       const text=this.edit.node.textContent;
       const leo=active.displays.writer==='leo',context=this.edit.context;
       const proof=!!endMark||context.inside&&!context.explicitComment;
       let firstIndent=!leo||model.blocks[at-1]?.kind==='comment';
       if(proof){
         // Enter creates an empty line before it has a printable step.
         // Preserve the proof margin and count paragraphs across part titles.
         let j=at-1;
         while(model.blocks[j]?.kind==='proofHeading')j--;
         const prior=model.blocks[j];
         firstIndent=prior?.kind==='proof'&&rows[prior.nbFrom]?.cmd!=='proof'&&
           (!leo||i>0&&!rows[i-1].line.text.trim())
       }
       const indent=proof?Math.min(10,1.5*(rows[i]?.depth||1))+(nbSquareInput(context)?proofLabelIndent:0):0;
       const runs=endMark?[{break:true},endMark]:[{text:text||'·'}];
       const block={kind:proof?'proof':'comment',temporary:!text,editingEnd:!!endMark,nbFrom:i,nbTo:i,indent,firstIndent,runs};
       if(proof&&active.displays.indentSubarguments!==false&&rows[i]?.paragraph?.manualDepth)
         block.proofDepth=leoDepthAt(rows,i,'')-1;
       model.blocks.splice(at,0,nbManualRuns(block,context.flushLeft?nbFlushLeft+text:text))
     }
     if(single){
       const block=model.blocks.find(b=>b.nbFrom===region.key);
       if(!block||block.kind!==region.block.kind)return this.refresh();
       // A single-row layout cannot see the paragraph or heading above it.
       block.firstIndent=region.block.nbFirstIndent??region.block.firstIndent;
       model.blocks=[block];model.nbLine=region
     }
     // A new line after a result starts at the text margin, including
     // after its notes or hidden proof. Leave the choice of paragraph
     // style open until the author actually starts writing a paragraph.
     if(Number.isInteger(i)&&!this.edit.context.inside&&!this.edit.context.explicitComment&&
         'proof'.startsWith(this.edit.node.textContent.trimStart().toLowerCase())&&nbFollowsResult(rows,i,omissions.hidden)){
       const block=model.blocks.find(b=>b.nbFrom===i);
       if(block?.kind==='comment'){
         block.nbFirstIndent=block.firstIndent;
         block.firstIndent=false
       }
     }
     const pages=await notebookPaper(model,tick);
     if(!current())return;
     if(single){
       if(pages.length!==1||!pages[0].regions.length||this.edit?.region!==region)return this.refresh();
     }
     this.omissions=omissions;
     if(single){
       this.updateLine(region,pages[0].regions[0]);
       // Page breaks and reference links still need a complete layout.
       // Allow longer pauses between words on an unchanged sheet.
       this.refresh(this.pages.length>4&&region.h===region.baseHeight?1250:480)
     }else{
       this.coverOutline=model.nbOutline;this.bodyUsesTitle=model.nbUsesTitle;
       this.mount(pages);this.reading(false)
     }
     this.info.textContent=''
   }catch(err){
     if(!current())return;
     if(paragraph||coverOnly)return this.refresh();
     this.reading(false);this.info.textContent='Layout unavailable';
     this.pane.querySelector('.nbNotice')?.remove();
     const error=el('div','nbNotice','Could not lay out this draft. '+err.message+' ');
     error.append(nbButton('Edit source','Return to source',()=>setLanguage('source')));
     this.pane.prepend(error);
     document.getElementById('editorSplash')?.notebookReady?.();
     console.error('Notebook layout',err)
   }
 }
 updateLine(r,next,draft=false){
   if(next.block.temporary){
     next.element.replaceChildren();
     for(const line of next.lines)line.ink=[]
   }
   // Preserve the rest of the page and move its following lines only when
   // the paragraph grows or shrinks. Repaginate after the typing pause.
   r.baseHeight??=r.h;
   r.element.replaceWith(next.element);
   Object.assign(r,next);
   nbPosition(r.hit,r);
   const dy=r.h-r.baseHeight;
   if(dy!==(r.displacement||0)){
     r.displacement=dy;
     for(const item of r.page.regions){
       if(item===r||item.y<=r.y)continue;
       for(const el of [item.element,item.hit,item.left,item.right])
         if(el)el.style.translate=dy?'0 '+dy+'px':''
     }
     for(const el of r.page.element.querySelectorAll('.nbAdd,.nbLink')){
       if(parseFloat(el.style.top)>r.y)el.style.translate=dy?'0 '+dy+'px':''
     }
   }
   if(draft){
     // Keep the native reading and its mapping back to source intact.
     // An interim paint must never project the preceding source over it.
     const edit=this.edit;
     edit.map=nbCaretMap([r],edit.node.textContent);
     // Read the page geometry together with glyph positions. Reading
     // the new caret after inserting it would force another layout.
     this.paint(!edit.scrolled,{page:r.page.element.getBoundingClientRect(),pane:this.pane.getBoundingClientRect()})
   }else{
     this.attach(this.edit,undefined,!this.edit.scrolled);
     this.updateMargins()
   }
 }
 reserveCoverField(model){
   // Keep an editable baseline even for an empty optional field.
   const key=this.edit?.field;
   if(!key||key==='title'||model[key]?.length)return;
   if(key==='author')model.author='·';
   else model[key]=[{text:'·'}]
 }
 mount(pages,coverOnly=false){
   const edit=this.edit,scroll=this.pane.scrollTop;
   this.moving=true;
   if(coverOnly){
     for(const key of Object.keys(nbFields))this.places.delete(key);
     const previous=this.pages.splice(0,this.frontCount,...pages);
     for(const page of previous){
       this.visibility?.unobserve(page.host);
       this.nearby.delete(page);this.sheets.delete(page.host);page.host.remove()
     }
     if(this.frontCount!==pages.length){
       for(let i=pages.length;i<this.pages.length;i++)this.pages[i].host.setAttribute('aria-label','Page '+(i+1))
     }
     this.frontCount=pages.length
   }else{
     this.draftLines=null;this.pages=pages;this.mapped=this.doc;this.places=new Map();
     this.frontCount=pages.findIndex(p=>p.kind!=='cover'&&p.kind!=='contents');
     this.visibility?.disconnect();this.nearby.clear();this.sheets=new Map()
   }
   const fragment=document.createDocumentFragment();
   for(const [index,page] of pages.entries()){
     const host=page.host=el('div','nbPageHost');
     this.sheets.set(host,page);
     host.setAttribute('aria-label','Page '+(index+1));
     host.append(page.element);fragment.append(host);
     for(const r of page.regions){
       const key=r.field??r.block?.nbFrom;
       if(key==null)continue;
       r.page=page;r.key=key;
       if(r.block?.temporary||r.field&&r.field!=='title'&&!active.cover?.[r.field]?.trim()){
         r.temporary=true;r.element.replaceChildren();for(const line of r.lines)line.ink=[]
       }
       if(!this.places.has(key))this.places.set(key,[]);
       this.places.get(key).push(r);
       this.hit(r)
     }
     for(const link of page.links){
       // The cover may grow or shrink. Body sheets stay in the book even
       // when their absolute page numbers change. The imprint goes home.
       const destination=this.pages[link.page];
       const a=el('div','nbLink');nbPosition(a,link);
       a.title=link.subsection||'Go to page '+(link.page+1);a.setAttribute('role','link');a.setAttribute('aria-label',a.title);
       a.tabIndex=0;
       // A citation is editable like the surrounding text. Keep navigation
       // on a modified click, leaving the contents and index as normal links.
       const owner=!link.subsection&&page.regions.find(r=>r.hit&&link.y>=r.y-.5&&link.y<r.y+r.h-.5);
       if(link.subsection){
         a.classList.add('nbSubsectionLink');
         a.onpointerdown=e=>e.preventDefault()
       }
       // A result's own heading is linked in the printed book. On the
       // editable page it belongs to the text, like the rest of its line.
       const self=owner&&link.reference&&!link.reference.target.prefix&&
         String(link.reference.target.n)===String(owner.key+1);
       if(self)continue;
       if(link.reference){
         a.dataset.reference=link.reference.target.n;
         a.title='Preview reference'+(link.page!=null?' · Ctrl or ⌘ + click to follow':'');
         a.setAttribute('aria-label',a.title);
         if(owner)a.style.cursor='text';
         a.onpointerdown=e=>{
           if(owner&&!e.ctrlKey&&!e.metaKey)owner.hit.onpointerdown(e);
           else if(plainReferenceClick(e))e.preventDefault()
         }
       }else if(owner){
         a.style.cursor='text';a.title='Ctrl or ⌘ + click to follow the reference';
         a.onpointerdown=e=>{if(!e.ctrlKey&&!e.metaKey)owner.hit.onpointerdown(e)}
       }
       a.onclick=e=>{
         if(link.reference&&plainReferenceClick(e)&&this.mapped===this.doc){
           if(owner&&e.pointerType==='touch')this.point(owner,e);
           if(!owner||this.edit?.key!==owner.key||getSelection().isCollapsed)showReferencePreview(e,link.reference)
         }
         else if(owner&&e.detail&&!e.ctrlKey&&!e.metaKey)owner.hit.onclick(e);
         else this.scroll(link.page===0?this.pages[0]:destination,link.top)
       };
       a.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();a.click()}};
       page.element.append(a)
     }
     page.element.onclick=e=>{
       if(e.target!==page.element)return;
       const entries=page.regions.filter(r=>typeof r.key==='number');
       const y=(e.clientY-page.element.getBoundingClientRect().top)/this.scale;
       if(entries.length&&y>entries.at(-1).y+entries.at(-1).h&&y<795)this.insertAfter(entries.at(-1).key);
       else if(entries.length&&y>=entries[0].y){
         // The space between paragraphs has no glyph overlay. Continue
         // editing at the closer printed line without creating a new one.
         const distance=r=>Math.max(0,r.y-y,y-r.y-r.h);
         const nearest=entries.reduce((a,b)=>distance(a)<=distance(b)?a:b);
         if(distance(nearest)<=12)this.point(nearest,e)
       }else if(page.kind==='normal'&&!page.regions.length&&!this.doc.toString().trim())this.start(0)
     }
   }
   const fields=el('div','nbCoverTools');
   let fieldTop=94;
   for(const [key,name] of Object.entries(nbFields)){
     const b=nbButton(key==='acknowledgements'?'Credits':name,'Edit '+name,()=>this.start(key));
     const r=this.places.get(key)?.[0];
     if(r&&r.page===pages[0])fieldTop=Math.max(fieldTop,r.y+2);
     b.style.top=Math.min(780,fieldTop)+'px';
     fieldTop+=19;
     b.dataset.field=key;fields.append(b)
   }
   pages[0].element.append(fields);
   if(coverOnly){
     for(const p of pages)this.scalePage(p);
     this.book.prepend(fragment);
     for(const p of pages)this.visibility?.observe(p.host);
     this.pane.scrollTop=scroll;
     if(edit)this.attach(edit,undefined,!edit.scrolled);
     this.moving=false;
     return
   }
   this.bodyPage=pages.find(p=>p.regions.some(r=>Number.isInteger(r.key)))||pages.find(p=>p.kind==='normal')||pages.at(-1);
   const end=pages.flatMap(p=>p.regions).findLast(r=>Number.isInteger(r.key));
   const add=nbButton('+ Write','Continue writing here',()=>this.append(),'nbAdd');
   add.style.top=(end?Math.min(780,end.y+end.h+6):87)+'px';
   (end?.page||this.bodyPage).element.append(add);
   this.pane.querySelector('.nbNotice')?.remove();
   this.resize();
   this.book.replaceChildren(fragment);
   if(this.visibility)for(const host of this.sheets.keys())this.visibility.observe(host);
   this.pane.scrollTop=scroll;
   if(edit)this.attach(edit,undefined,!edit.scrolled);
   this.moving=false;
   this.margins(true);
   if(this.pending){const action=this.pending;this.pending=null;action()}
   document.getElementById('editorSplash')?.notebookReady?.(()=>this===notebook&&
     this.mapped===this.doc&&!this.timer&&!this.pending&&!this.moving&&!this.marginTick&&
     this.book.querySelector('.nbAdd,.nbHit')?.isConnected&&this.pane.clientWidth>0)
 }
 hit(r){
   const hit=r.hit=el('div','nbHit');
   nbPosition(hit,r);
   const label=r.field?'Edit '+nbFields[r.field]:'Edit line '+(r.key+1);
   hit.setAttribute('aria-label',label);hit.setAttribute('role','button');hit.tabIndex=0;
   if(r.field)hit.dataset.field=r.field;
   else hit.dataset.line=r.key+1;
   // A single manuscript line can wrap over several printed lines. Keep
   // the proof action with the first one, including under page zoom.
   const proofHover=e=>{
     if(!r.right||e.pointerType==='touch')return;
     const next=r.lines?.[1];
     const first=!next||e.clientY<hit.getBoundingClientRect().top+(next.y-r.y)*this.scale;
     r.right.toggleAttribute('data-hover',first)
   };
   hit.onpointerenter=e=>{r.left?.setAttribute('data-hover','');proofHover(e)};
   if(r.lines?.length>1)hit.onpointermove=proofHover;
   hit.onpointerleave=()=>{
     r.left?.removeAttribute('data-hover');
     r.right?.removeAttribute('data-hover')
   };
   hit.onpointerdown=e=>{
     if(e.button!==0||e.pointerType==='touch')return;
     e.preventDefault();
     if(!this.selection.extendClick(r,e))this.point(r,e);
     const edit=this.edit;if(!edit)return;
     const anchor=nbSelection(edit.node)[0];
     let dragged=false;
     const drag=ev=>{
       if(ev.pointerId!==e.pointerId)return;
       if(!ev.buttons||this.edit!==edit)return release();
       if(!dragged&&Math.abs(ev.clientX-e.clientX)+Math.abs(ev.clientY-e.clientY)<3)return;
       dragged=true;
       if(this.selection.drag(ev,anchor))return;
       const pos=edit.map.hit(ev.clientX,ev.clientY,true);
       nbSelect(edit.node,anchor,pos);this.paint(true)
     };
     const release=ev=>{
       if(ev&&ev.pointerId!==e.pointerId)return;
       this.dragClick=dragged&&ev?.type==='pointerup';
       document.removeEventListener('pointermove',drag);
       document.removeEventListener('pointerup',release);
       document.removeEventListener('pointercancel',release);
       if(this.edit===edit)this.paint()
     };
     for(const name of ['pointerup','pointercancel'])document.addEventListener(name,release);
     document.addEventListener('pointermove',drag)
   };
   hit.onclick=e=>{
     if(this.selection.head)return;
     if(!e.detail&&!e.clientX&&!e.clientY)this.start(r.key);
     else{
       if(e.pointerType==='touch'||this.edit?.key!==r.key||e.detail>1)this.point(r,e);
       if(this.edit?.key===r.key)notebookReference(e,this.doc,this.edit)
     }
   };
   hit.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();this.start(r.key)}};
   r.page.element.append(hit)
 }
 scroll(page,top=0){
   if(!page)return;
   const delta=page.host.getBoundingClientRect().top-this.pane.getBoundingClientRect().top;
   this.pane.scrollTop+=delta+top*this.scale-24
 }
 goCover(){
   this.finish();this.pane.scrollTop=0;this.pane.scrollLeft=0
 }
 go(i){
   if(!this.pages.length){this.pending=()=>this.go(i);return}
   const r=this.places.get(i)?.[0];
   if(r)this.scroll(r.page,Math.max(0,r.y-55));
   this.start(i,null,'navigate')
 }
 append(){
   if(!this.pages.length){this.pending=()=>this.append();return}
   const doc=this.doc;
   if(!doc.line(doc.lines).text.trim())this.start(doc.lines-1);
   else this.insertAfter(doc.lines-1)
 }
 insertAfter(i){
   if(i>=this.doc.lines)return;
   this.finish(false);
   // A hidden proof still belongs immediately after its assertion.
   i=this.nextVisibleLine(i,1)-1;
   const line=this.doc.line(i+1);
   this.change(line.to,line.to,'\n',line.to+1);
   this.start(i+1,0);
   this.refresh()
 }
 deleteProof(r){
   const doc=this.doc,i=r.key,imports=importSet;
   const current=()=>notebook===this&&active===this.owner&&this.doc===doc&&importSet===imports;
   if(!current()||this.edit?.composing||this.places.get(i)?.[0]!==r||
      this.mapped?.lines!==doc.lines||!batchAvailable())return;
   const rows=structure(doc).rows,row=rows[i];
   if(!proofClaim(row))return;
   const {changes,claims}=allProofDeletions(doc,new Set([i]));
   if(!changes.length||claims.size!==1||!claims.has(i)){
     blink('No separate proof could be removed safely.');return
   }
   const label=displayNumbering(rows).citation(row,resultLabel(row));
   showDialog('Delete the proof of '+label+'?');
   const actions=el('div','headingActions proofActions');
   const cancel=button('Cancel',null,closeDialog);
   const remove=button('Delete proof','trash-2',()=>{
     closeDialog();
     if(!current()){blink('The manuscript changed. Select the proof again.');return}
     if(!batchAvailable())return;
     this.finish(false);
     // Use the same history, reference updates and verification as the
     // proof menu. Leave the selection on the surviving statement.
     editor.dispatch({selection:{anchor:row.line.from},annotations:Transaction.addToHistory.of(false)});
     if(removeProofSelection(changes))blink('Proof deleted. Undo restores it.')
   },'batchDanger');
   actions.append(el('span','grow'),cancel,remove);
   body.append(el('p','','The statement and its comments will stay in the manuscript. Undo restores the proof.'),actions);
   cancel.focus()
 }
 deleteParagraph(r){
   const i=r.key;
   // Page layout can lag a line insertion, a deletion or an undo.
   // Never act on the paragraph that happened to take the old position.
   if(notebook!==this||active!==this.owner||this.edit?.composing||
      this.places.get(i)?.[0]!==r||this.mapped?.lines!==this.doc.lines)return;
   const doc=this.doc,line=doc.line(i+1),rows=structure(doc).rows;
   const omitted=observationOmissions(rows);
   if(omitted.hidden.has(rows[i]))return;
   const naming=rows[i].proofGroup?.naming;
   const attached=omitted.proofs.has(i)||naming?
     allProofDeletions(doc,new Set([i])).changes.filter(c=>c.from>=line.to||c.to<=line.from):[];
   const remove=(includeProof=false)=>{
     if(notebook!==this||active!==this.owner||this.doc!==doc){
       blink('The manuscript changed. Select the paragraph again.');return
     }
     this.finish(false);
     // Each range takes one separator. If the first line and its proof
     // go together, consume the separator after the whole block instead.
     const changes=includeProof?attached.slice():[];
     let from=Math.max(0,line.from-1),to=line.to;
     const next=changes.find(c=>c.from===to&&!c.insert);
     if(next){to=next.to;changes.splice(changes.indexOf(next),1)}
     if(!line.from&&to<doc.length)to++;
     if(from===to){this.start(0,0);return}
     changes.push({from,to,insert:''});
     changes.sort((a,b)=>a.from-b.from);
     this.writing=true;
     try{
       // Undo should return to this line even when it was only hovered.
       if(doc.lineAt(editor.state.selection.main.head).number!==i+1)
         editor.dispatch({selection:{anchor:line.from},annotations:Transaction.addToHistory.of(false)});
       editor.dispatch({changes,userEvent:'input.notebook.delete',annotations:isolateHistory.of('full')})
     }finally{this.writing=false}
     const at=this.doc.lineAt(editor.state.selection.main.head).number-1;
     const target=Math.min(this.doc.lines-1,at+(line.from?1:0));
     this.start(target,target===at&&line.from?null:0,'navigate');
     this.refresh();
     blink('Paragraph deleted. Undo restores it.')
   };
   if(!attached.length&&!omitted.has(i))return remove();
   // A single printed line can stand for an entire omitted derivation.
   // Acknowledge hidden text before including any of it in a deletion.
   showDialog('Delete line '+(i+1)+'?');
   const actions=el('div','headingActions proofActions');
   const cancel=button('Cancel',null,closeDialog);
   const choice=(label,include)=>button(label,'trash-2',()=>{closeDialog();remove(include)},'batchDanger');
   actions.append(el('span','grow'),cancel);
   if(naming&&attached.length){
     actions.append(choice('Delete definition',true));
     body.append(el('p','','This definition spans several source lines. Delete the entire definition?'),actions);
     cancel.focus();return
   }
   if(attached.length)actions.append(choice('Delete line only',false),choice('Delete with proof',true));
   else actions.append(choice('Delete line',false));
   body.append(el('p','',attached.length?
     'This statement has a hidden proof on separate lines. Deleting only the statement leaves the proof in the manuscript.':
     'This line includes hidden proof text. Deleting it removes the entire line, including that text.'),actions);
   cancel.focus()
 }
 // The saved # prefix alone cannot say whether the author typed it.
 // Remember only automatic conversions witnessed in this Notebook. Do
 // this before the next frame so a quick Enter cannot swallow a warning.
 trackProofComment(){
   const edit=this.edit;
   if(!edit?.dirty||!edit.context?.inside||edit.composing||!leoArgumentInput())return;
   const {key,context,original,raw,paragraphMode}=edit;
   if(context.explicitComment||paragraphMode!=='auto'||!raw.startsWith('# ')||!raw.trimEnd().endsWith('.')){
     this.proofComments?.delete(key);return
   }
   if(this.proofComments?.get(key)===raw)return;
   const formerStep=original.trim()&&!isComment(original)&&!/^\s*QED\.\s*$/.test(original);
   // Remember the edit without asking a proof reader about it.
   const text=nbCommentBody(raw),body=text.match(/^\p{L}+[,:]?\s+(.+)$/u)?.[1];
   const missed=formerStep||leoStarter(text)||body&&nbIsExpression(body,context);
   if(missed)(this.proofComments??=new Map()).set(key,raw);
   else this.proofComments?.delete(key)
 }
 proofReadingWarning(row,i){
   if(!leoArgumentInput()||row.paragraph?.unread)return '';
   const raw=row.line.text;
   if(this.proofComments?.has(i)){
     if(this.proofComments.get(i)===raw&&(row.depth||this.edit?.key===i&&this.edit.context?.inside))
       return 'Leo read this as a comment. Click to edit it as a proof step. Try starting with “Assume” or “Then”.';
     this.proofComments.delete(i)
   }
   const broken=row.steps?.find(s=>s.malformed&&!s.waiting&&!s.comment&&(s.argumentMarker||s.raw.endsWith('.')));
   if(broken)return 'Leo could not read this step. '+broken.malformed;
   // In a paired proof the reader can fall back to an implicit conclusion.
   // Flag an unknown starter before a known expression, never the closing
   // sentinel, an expression on its own, or a partial first sentence.
   const first=row.steps?.[0]?.argumentMarker==='header'&&leoSourceSteps(row)[1];
   const body=first?.cmd==='conclude'&&!first.comment&&!first.compound&&!leoStarter(first.raw)&&
     first.raw.match(/^\p{L}+[,:]?\s+(.+\.)$/u)?.[1];
   const context=body&&(this.edit?.key===i?this.edit.context:nbContext(this.doc,i));
   if(body&&nbIsExpression(body,context)&&!nbIsExpression(first.raw,context)||
      nbProofDraft(raw)&&leoArgumentFragments(raw.replace(nbOpener,'').replace(/\s*QED\.$/,''),false)
       .some(s=>s.complete&&!s.comment&&!s.argumentMarker))
     return 'Leo could not read the first proof step. After “Proof.”, try “Assume P(a).” or “Then P(a).”';
   return ''
 }
 updateMargins(all=false){
   this.trackProofComment();
   // A completed check publishes all verdicts together, even when its
   // notification shares a frame with a local typing or scrolling update.
   this.allMargins||=all;
   if(this.marginTick)return;
   this.marginTick=requestAnimationFrame(()=>{
     const full=this.allMargins;
     this.marginTick=0;this.allMargins=false;
     if(notebook===this)this.margins(full)
   })
 }
 margins(all=false){
   const state=editor.state;
   // An end-of-line Enter already has a provisional baseline with
   // rebased targets. For any other change to the line count, wait
   // for matching pages before attaching the new controls.
   if(this.mapped?.lines!==state.doc.lines&&this.draftLines!==state.doc.lines)return;
   const rows=structure(state.doc).rows;
   const view=proofRecord?.doc===state.doc?proofRecord.view:null;
   if(this.marginLayout!==view?.layout||!this.marginUnits){
     this.marginLayout=view?.layout;
     this.marginUnits=new Map(view?.layout.units.map(u=>[u.claim,u]))
   }
   const units=this.marginUnits;
   const endings=generatedEndings(state.doc);
   const verdicts=state.field(theoremBadges).verdicts,checks=state.field(statuses);
   const reading=liveStructure(state),report=reading?.report,activity=state.field(verification);
   // Some lines (e.g. Reserve directives) generate no printed paragraph.
   // Attach their diagnostics to the nearest margin without changing layout.
   if(this.pages.length&&this.mapped===state.doc&&(all||checks!==this.marginChecks)){
     this.marginChecks=checks;
     let previous=null;
     for(let i=0;i<rows.length;i++){
       // The definition already carries the verdict. A second margin
       // here would put a line button over the following paragraph.
       if(definitionProofRow(rows[i]))continue;
       const pos=this.places.get(i)?.at(-1);
       if(pos){previous=pos;continue}
       const c=checks[i];
       if(nbTeXSource(rows[i].line.text)===null&&!rows[i].reserveWarning&&!c?.warning&&!visibleStructureIssue(c?.uniformity)&&!/^(?:error|miss|open|preview|dependent)/.test(c?.status||c||''))continue;
       const page=previous?.page||this.bodyPage;
       const r={key:i,page,x:71,y:previous?previous.y+previous.h:75,w:453.28,h:0,
         element:el('span'),temporary:true};
       page.regions.push(r);
       page.regions.sort((a,b)=>a.y-b.y);
       this.places.set(i,[r]);previous=r
     }
   }
   const visible=new Set(this.nearby);
   if(this.edit?.region?.page)visible.add(this.edit.region.page);
   nbPaintLeoReading(this,rows,this.visibility?visible:this.pages);
   for(const page of all||!this.visibility||!visible.size?this.pages:visible){
     let bottom=0;
     for(const r of page.regions){
       const i=r.key;
       if(!Number.isInteger(i)||!rows[i]||this.places.get(i)?.[0]!==r)continue;
       const row=rows[i],unit=units.get(i);
       const definition=!row.depth&&!row.paragraph&&(row.cmd==='introduce'||row.cmd==='definition');
       const claim=!definition&&proofClaim(row);
       const check=checks[i]||'',status=check.status||check;
       const phase=!definition&&activity?.index===i?activity.phase:null;
       const body=row.argumentBody,argument=!!body||row.argumentHeading&&row.end<=i;
       const pending=body&&this.typingBatch&&this.edit?.key>=i&&this.edit.key<=body.end;
       const verdict=argument?(body&&!pending?checkedArgument(body,view,rows):null):verdicts[i];
       const step=report?.structureLines[i],structureValue=claim?
         qualifiedBadge(reading?.theorems.get(i),view?.generated?.has(unit?.index)):gutterCode(step);
       const code=argument?(verdict?.state||'unchecked'):claim?(verdict?.state||view?.states[unit?.index]||'missing'):'';
       const raw=row.line.text;
       const drafting=leoArgumentInput()&&this.edit?.key===i&&
         (row.paragraph||this.edit.context?.inside||nbProofDraft(raw));
       const stateHeading=!!emptyTheoremHeading(row);
       const missingStop=!stateHeading&&!drafting&&unfinishedLine(row);
       const unfinishedProof=!drafting&&/^\s*Proof\.\s*$/i.test(raw)&&tabComment.test(raw);
       const problem=/^(?:error|miss|open|preview|dependent)/.test(status)||code==='invalid'||code==='dependent'||
         definition&&verdict?.state==='invalid';
       const issue=visibleStructureIssue(check.uniformity);
       const result=outputView.steps[i]?.data;
       const failed=result?.steps?.find(s=>s.result?.status==='error');
       const detail=proofStepMessage(rows,failed?.result?.message||result?.message||verdict?.message);
       const prefix=failed&&result.steps.length>1?'Sentence '+(result.steps.indexOf(failed)+1)+' · ':'';
       const message=/^Available provisionally\./.test(detail||'')&&problem?
         (code==='invalid'?'The proof does not establish this claim. Inspect the flagged deduction.':
          'This step needs a justification. Check the available premises and the cited result.'):detail;
       const unread=problem||check.warning?'':this.proofReadingWarning(row,i);
       const pendingProof=claim&&problem&&!issue&&!check.warning&&!row.reserveWarning&&!missingStop&&
         (status.includes('proofPending')||status.includes('unproved')||code==='dependent');
       const reason=[
         unread,
         missingStop?'Unfinished sentence. Check the final full stop and closing brackets.':'',
         unfinishedProof?'Write the first step after Proof. and end the proof with QED.':'',
         row.reserveWarning||'',
         check.warning,
         problem?prefix+(message||'Check the justification of this line.'):'',
         issue?((issue.uniformity!=null?'Non-uniform':'Unsaturated')+' expression. '+issue.text):''
       ].filter(Boolean).join('\n');
       const cert=definition?null:endings?.get(i)?.index,proofSeal=cert!=null?proofCode(reading,view,cert):'';
       if(!r.left){
         r.left=el('div','nbSide nbLeft');r.right=el('div','nbSide nbRight');
         r.page.element.append(r.left,r.right)
       }
       const score=theoryMarginScore(state.doc,i);
       const top=Math.max(bottom,r.y+1);
       if(r.marginTop!==top){r.marginTop=top;r.left.style.top=r.right.style.top=top+'px'}
       // Leave the proof controls on their own line. The metrics stay
       // outside the typeset paragraph and its editable glyph map.
       bottom=top+(score&&(stateHeading||code||phase||proofSeal)?21:13);
       r.left.toggleAttribute('data-current',i===this.edit?.key);
       r.right.toggleAttribute('data-current',i===this.edit?.key&&!!this.edit.firstPrintedLine);
       const tex=nbTeXSource(raw)!==null;
       const comment=nbMarginMark(row);
       // Hidden observations and inline citations have no proof region
       // on paper. Resolve the control from the underlying claim instead.
       const written=claim&&(!!row.proofGroup?.attached||!!(unit?.body.length&&!wholeRequest(view.layout,unit))||
         !!inlineProofSpans(rows,i)?.length);
       const searchOnly=!!(unit&&wholeRequest(view.layout,unit));
       const removeLabel=written?displayNumbering(rows).citation(row,resultLabel(row)):'';
       const sig=JSON.stringify([i,row.n,tex,comment,stateHeading,removeLabel,searchOnly,structureValue,code,verdict?.message,reason,pendingProof,phase,cert,proofSeal,score?.key]);
       if(r.signature===sig)continue;
       r.signature=sig;
       r.left.replaceChildren();r.right.replaceChildren();
       // The notebook counts manuscript lines. Dotted proof addresses
       // belong to citations and the checker, including inside arguments.
       const n=nbButton(String(i+1),'Edit manuscript line '+(i+1),()=>this.start(r.key),'nbNumber');
       if(r.hit){
         const del=nbButton(null,'Delete paragraph on line '+(i+1),()=>this.deleteParagraph(r),'nbDelete');
         del.append(icon('trash-2'));
         del.onmousedown=e=>e.preventDefault();
         r.left.append(del)
       }
       r.left.append(nbButton('+','Insert a paragraph after this line',()=>this.insertAfter(r.key),'nbInsert'),n);
       if(comment){
         const mark=el('span','nbCommentMark','#');
         mark.title='Comment';mark.setAttribute('aria-label','Comment');
         r.left.insertBefore(mark,n)
       }
       r.left.dataset.line=r.right.dataset.line=i+1;
       const badge=structureValue&&editorStructureBadge(structureValue,claim?'Theorem':'Line');
       if(badge)r.left.prepend(badge);
       if(reason){
         const warn=nbButton(null,'Line '+(i+1)+' · '+reason,()=>{
           if(unread){
             this.start(r.key);
             // A reopened automatic # looks like an intentional comment.
             // Retry Auto on the next keystroke without editing the file.
             if(this.edit?.key===i&&this.proofComments?.get(i)===raw){
               this.edit.context.explicitComment=false;
               this.edit.original='';
               nbSelect(this.edit.node,0);this.paint(true)
             }
           }else if(issue&&!problem)showUniformity([issue],null,check.warning);
           else if(missingStop||unfinishedProof||row.reserveWarning)this.start(r.key);
           else inspectCheck(r.key+1)
         },'nbWarning');
         warn.append(icon(pendingProof?'circle-help':'triangle-alert'));
         warn.dataset.severity=problem&&!pendingProof&&!status.includes('unproved')?'error':'warning';
         r.left.prepend(warn)
       }
       if(tex)r.right.append(nbButton('TeX','Edit LaTeX block on line '+(i+1),()=>nbEditTeXBlock(this,r.key),'nbEditTex'));
       if(stateHeading){
         const b=nbButton('State','State a theorem from an earlier argument',()=>stateTheorem(this,r.key,b),'nbVerdict nbState');
         b.dataset.state='state';
         b.setAttribute('aria-haspopup','true');
         b.onmousedown=e=>e.preventDefault();
         r.right.append(b)
       }else if(phase&&phase!=='confirmed'){
         const label=phase==='searching'?'Searching':'Checking';
         r.right.append(el('span','nbPhase',label+'…'))
       }else if(code){
         const short={confirmed:'✓',dependent:'Pending'}[code]||(argument||written&&!searchOnly?'Confirm':'Find proof');
         const title=[short,proofBadgeLabels[code],verdict?.message].filter(Boolean).join(' · ');
         const b=nbButton(short,title,()=>{
           if(code==='confirmed'&&!draftNeedsCheck(r.key))inspectCheck(r.key+1);
           else if(argument){
             this.flushTyping();
             if(!row.argumentBody){this.start(i);blink('Press Enter after the heading to begin the argument.');return}
             requestArgumentCheck(i)
           }else requestOneProof(r.key)
         },'nbVerdict');
         b.dataset.state=code;r.right.append(b)
       }else if(phase==='confirmed'){
         const mark=el('span','nbVerified','✓');mark.title='Verified line '+(i+1);r.right.append(mark)
       }
       if(removeLabel){
         const remove=nbButton(null,'Delete proof of '+removeLabel,()=>this.deleteProof(r),'nbRemoveProof');
         const crossed=document.createElementNS('http://www.w3.org/2000/svg','svg');
         crossed.setAttribute('viewBox','0 0 20 20');crossed.setAttribute('aria-hidden','true');
         crossed.innerHTML='<rect x="3.5" y="3.5" width="13" height="13" rx="1" fill="none" stroke="currentColor" stroke-width="1.6"/>'+
           '<path d="M2 2L18 18M18 2L2 18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>';
         remove.append(crossed);
         remove.onmousedown=e=>e.preventDefault();
         r.right.append(remove)
       }
       if(cert!=null&&proofSeal)r.right.append(proofUnitBadge(cert,proofSeal));
       if(score){
         const pair=el('span','theoryScore nbTheoryScore');
         pair.title=score.title;pair.setAttribute('aria-label',score.title);
         pair.append(el('span','','C'+score.c),' ',el('span','','D'+score.d));
         r.right.append(pair)
       }
     }
   }
 }
 changed(update){
   if(this.writing)return;
   // Proof search, undo, and edits made via the menu can move a paragraph.
   // Rebase on the editor transaction, never replay stale input over its result.
   const edit=this.edit,point=this.resumeCaret,before=update.startState.doc;
   if(!edit&&point?.doc===before){
     const prior=before.line(point.key+1),doc=update.state.doc;
     const line=doc.lineAt(update.changes.mapPos(prior.from,1));
     this.resumeCaret=line.text===prior.text?{...point,doc,key:line.number-1}:null
   }
   if(edit&&!edit.field){
     if(edit.key>=before.lines)this.finish(false);
     else{
       const pos=update.changes.mapPos(before.line(edit.key+1).from,1);
       const line=update.state.doc.lineAt(pos);
       if(line.text===edit.raw){
         edit.key=line.number-1;
         edit.node.dataset.line=line.number
       }else this.finish(false)
     }
   }
   this.refresh()
 }
 change(from,to,insert,anchor,paste=false,transactions=null){
   this.writing=true;
   try{
     let state=transactions?.at(-1)?.state||editor.state;
     const prior=state.doc.sliceString(from,to);
     let left=0,end=insert.length;
     // Repeated letters and identical labels can have several equivalent
     // diffs. Use the actual insertion point for undo and linked references.
     const caret=anchor-from,added=end-prior.length,at=caret-added;
     if(added>0&&at>=0&&caret<=end&&
        prior.slice(0,at)===insert.slice(0,at)&&prior.slice(at)===insert.slice(caret)){
       left=at;to=from+at;end=caret
     }else{
       while(left<prior.length&&left<end&&prior[left]===insert[left])left++;
       while(to>from+left&&end>left&&prior[to-from-1]===insert[end-1]){to--;end--}
     }
     if(to>from+left||end>left){
       const word=!paste&&this.edit?.typing&&this.edit.pendingWord;
       const join=word?.join;
       // A click in the middle of a paragraph moves the native caret.
       // Record that position in the shared history before the first edit.
       if(word&&!join&&state.selection.main.head!==from+left){
         const move=state.update({selection:{anchor:from+left},annotations:Transaction.addToHistory.of(false)});
         if(transactions)transactions.push(move);
         else editor.dispatch(move);
         state=move.state
       }
       const tr=state.update({changes:{from:from+left,to,insert:insert.slice(left,end)},
         selection:{anchor},userEvent:paste?'input.notebook.paste':join?undefined:'input.notebook',
         annotations:word?Transaction.time.of(word.time):undefined,
         effects:join?nbWordPart.of(true):undefined});
       const renamed=tr.effects.some(e=>e.is(proofNameRenamed));
       // A composition owns the editable text until it commits. Apply the
       // final spelling and its references together on compositionend.
       if(renamed&&this.edit?.composing)return;
       if(transactions){transactions.push(tr);return renamed}
       editor.dispatch(tr);
       if(word&&this.edit&&tr.docChanged&&tr.newDoc===this.doc)this.edit.word={...word,doc:this.doc};
       return renamed
     }
   }finally{this.writing=false}
 }
 // Resolve visible references against the draft itself. Its assumption
 // and citation may have been entered together, even across an Enter.
 writeParagraph(line,text,pos,paste=false){
   if(/#\d/.test(text)){
     const first=line.number-1,lines=text.split('\n');
     const draft=editor.state.changes({from:line.from,to:line.to,insert:text}).apply(this.doc);
     nbDraftStructure(this.doc,draft,first);
     for(let j=0;j<lines.length;j++){
       const part=nbPartLine(draft,first+j,true);
       if(lines.length===1)pos=part.offset(pos);
       lines[j]=part.text
     }
     text=lines.join('\n');
     if(lines.length>1)pos=text.length
   }
   return this.change(line.from,line.to,text,line.from+Math.max(0,Math.min(text.length,pos)),paste)
 }
 locate(key){
   const known=this.places.get(key)?.[0];if(known)return known;
   if(typeof key==='string'){
     const title=this.places.get('title')?.[0];
     const y=title?title.y+title.h+12:158;
     return {page:this.pages[0],x:71,y,w:453.28,h:0,field:key}
   }
   for(let i=key-1;i>=0;i--){
     const prev=this.places.get(i)?.at(-1);
     if(prev)return {page:prev.page,x:71,y:prev.y+prev.h+6,w:453.28,h:0}
   }
   return {page:this.bodyPage,x:71,y:87,w:453.28,h:0}
 }
 reveal(node,box=node.getBoundingClientRect(),outer=this.pane.getBoundingClientRect()){
   if(box.top<outer.top+8||box.top>outer.bottom-32)
     this.pane.scrollTop+=box.top-outer.top-Math.min(120,outer.height*.24);
   else if(box.bottom>outer.bottom-16&&box.height<outer.height-32)
     this.pane.scrollTop+=box.bottom-outer.bottom+24;
   else return false;
   return true
 }
 get referenceCategory(){
   const mode=this.mode==='auto'?this.edit?.node.dataset.atCaret:this.mode;
   return nbModes[mode]?.[2]||''
 }
 showMode(mode,detected='',name='',filter=true){
   const modes=$('#nbModes'),compact=$('#nbMode');
   const prior=this.mode;
   this.mode=mode;
   if(compact.value!==mode)compact.value=mode;
   if(mode!==prior)for(const b of modes.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
   const hint=name?'Auto · '+name:'Auto';
   if(modes.dataset.detected!==detected||mode!==prior){
     modes.dataset.detected=detected;
     compact.options[0].text=this.paneWidth<330?'Auto':hint;
     modes.firstChild.title=hint+' — '+nbModes.auto[1];
     if(filter&&!this.categoryFrame)this.categoryFrame=requestAnimationFrame(()=>{
       this.categoryFrame=0;
       if(this===notebook)commandReference?.filterCategory(this.referenceCategory)
     })
   }
 }
 writingPlace(edit,a,b){
   const {node}=edit,text=node.textContent;
   if(edit.local&&(Math.min(a,b)<edit.local.from||Math.max(a,b)>edit.local.to))edit.local=null;
   const place=nbWritingPlace(edit,text,b);
   const manual=edit.local?.mode||edit.paragraphMode;
   const nested=place.marked||place.mode==='raw'||place.mode==='latex';
   const selected=!edit.local&&nested&&place.mode!==manual?'auto':manual;
   const detected=edit.local?.mode||place.mode;
   edit.mode=selected==='auto'&&['latex','raw'].includes(detected)?detected:selected;
   edit.inputFrom=edit.local?.from??place.from??0;
   node.dataset.atCaret=detected;
   const name=edit.field?nbFields[edit.field]:!text?'':nbModes[detected]?.[0]||'Comment';
   this.showMode(selected,name?detected:'',name)
 }
 setMode(mode){
   this.suggestions.close();
   const edit=this.edit;
   if(!edit||edit.field){this.showMode(mode);return}
   if(edit.local?.mode===mode&&document.activeElement===edit.node&&
     nbSelection(edit.node).every(at=>at>=edit.local.from&&at<=edit.local.to))return;
   const {node}=edit;
   if(document.activeElement!==node){
     node.focus({preventScroll:true});
     if(edit.savedSelection)nbSelect(node,...edit.savedSelection)
   }
   if(edit.local&&edit.local.mode!==mode)nbLeaveFragment(edit);
   const text=node.textContent,[a,b]=nbSelection(node),from=Math.min(a,b),to=Math.max(a,b);
   // A selection may include a formula's hidden delimiters, or just
   // the visible characters. Change only that fragment in either case.
   if(from<to&&(mode==='raw'||mode==='expressions')&&nbInProse(edit,from)){
     for(const part of headingPieces(text)){
       if(part.ada===undefined)continue;
       const width=part.rawAda?3:2;
       if(!(part.from===from&&part.to===to||part.from+width===from&&part.to-width===to))continue;
       const [left,right]=nbAdaDelimiters(part.ada,mode==='raw');
       const start=part.from+left.length,end=start+part.ada.length;
       node.textContent=text.slice(0,part.from)+left+part.ada+right+text.slice(part.to);
       nbSelect(node,start,end);
       edit.local={mode,from:start,to:end,close:right};
       edit.previous=node.textContent;
       this.input(edit,true);
       this.paint();return
     }
   }
   const all=from===0&&to===text.length;
   const standalone=!edit.original&&edit.dirty&&a===b&&b===text.length&&
     (mode==='expressions'||mode==='sections'||mode==='raw')&&nbIsExpression(text,edit.context);
   if(mode==='auto'||mode==='sections'||!text.trim()||all||standalone){
     edit.local=null;
     edit.paragraphMode=mode;
     // A whole selection, an empty line or a standalone display is its
     // own writing context. Never reclassify a mixed paragraph on a click.
     if(text.trim()&&(all||standalone||mode==='auto'&&edit.dirty&&edit.wholeMode)){
       edit.wholeMode=mode!=='auto';
       this.input(edit,true)
     }else this.describe(edit)
   }else{
     const place=nbWritingPlace(edit,text,b);
     const marked=place.marked||place.mode==='raw'||place.mode==='latex';
     const wrap=mode!=='deductions'&&!marked&&nbInProse(edit,from);
     edit.local={mode,from,to,wrap};
     if(wrap&&from!==to){
       nbWrapFragment(edit,from,to);
       edit.previous=node.textContent;
       this.input(edit,true)
     }
   }
   this.paint()
 }
 describe(edit){
   const text=edit.node.textContent;
   // A bare assertion directly after “Proof.” can be the first step.
   // Preserve that decision after moving on to the following sentence.
   if(edit.local&&['deductions','raw'].includes(edit.local.mode)&&
       /^\s*Proof\.\s*$/i.test(text.slice(0,edit.local.from))&&text.slice(edit.local.from).trim())
     edit.bareProof=true;
   if(!nbOpener.test(text))edit.bareProof=false;
   const role=edit.bareProof?'deductions':edit.paragraphMode;
   const entry=edit.field?null:nbEntry(text,edit.context,edit.original,role,true);
   edit.node.dataset.kind=entry?.kind||edit.field;
   edit.node.dataset.category=entry?.category||'comment';
   edit.prefixLength=entry?.prefix?.length||0;
   this.writingPlace(edit,...nbSelection(edit.node));
   return entry
 }
 point(r,event){
   this.selection.clear();
   const old=this.edit?.key===r.key?this.edit:null;
   const anchor=old&&nbSelection(old.node)[0];
   this.start(r.key,null,'point');
   const edit=this.edit;
   if(!edit||edit.field==='title'&&/^Untitled (document|theory)$/i.test(edit.original))return;
   const at=edit.map.hit(event.clientX,event.clientY,true);
   const text=edit.node.textContent;
   if(event.detail>=3)nbSelect(edit.node,0,text.length);
   else if(event.detail===2){
     const word=Array.from(text.matchAll(/[\p{L}\p{M}\p{N}_'′]+/gu)).find(m=>m.index<=at&&at<=m.index+m[0].length);
     if(word)nbSelect(edit.node,word.index,word.index+word[0].length)
   }else nbSelect(edit.node,event.shiftKey&&old?anchor:at,at);
   if(edit.pendingMode){this.setMode(edit.pendingMode);edit.pendingMode=null}
   this.paint()
 }
 attach(edit,projection,scroll=true){
   const r=this.locate(edit.key);
   edit.region=r;
   if(edit.field)for(const b of this.pages[0].element.querySelectorAll('.nbCoverTools button'))
     b.toggleAttribute('data-current',b.dataset.field===edit.field);
   const previous=edit.map;
   edit.map=this.paragraphMap(edit,projection,r);
   if(previous?.source===edit.map.source)edit.map.restore(previous.anchor());
   this.paint(scroll)
 }
 paragraphMap(edit,projection,r){
   let value=edit.node.textContent;
   // The first click still lands on the abridged page. Mask omitted text
   // at its true offsets so repeated words hit the visible sentence. Once
   // the edited paragraph is laid out in full, use its normal caret map.
   const spans=edit.navigating?observationOmissions(structure(this.doc).rows).get(edit.key):
     projection&&this.mapped===this.doc&&this.omissions?.get(edit.key);
   edit.folds=[];
   if(spans){
     projection=projection||nbPartLine(this.doc,edit.key);
     const prefix=value.length-projection.text.length;
     for(const range of spans){
       const a=prefix+projection.offset(range.from),b=prefix+projection.offset(range.to);
       if(edit.navigating)edit.folds.push({from:a,to:b});
       value=value.slice(0,a)+' '.repeat(b-a)+value.slice(b)
     }
     value=value.trimEnd()
   }
   // The paper can contain a longer paraphrase, a shorter citation or
   // a complete native transcript in place of an editable instruction.
   // Translate its recorded boundaries through the same step labels.
   let replacements,cursor,source=edit.wording?.source??edit.node.textContent;
   if((r.block?.nbWords?.length||edit.wording)&&!edit.field){
     projection||=nbPartLine(this.doc,edit.key);
     if(edit.wording&&edit.dirty&&!source.endsWith(projection.text)&&!edit.composing){
       // Numbering or a renamed step can change the manuscript as part
       // of the edit. Follow its actual selection and updated labels.
       source=nbEditingText(projection.text,edit.context);
       const line=this.doc.line(edit.key+1),pos=editor.state.selection.main.head-line.from;
       if(pos>=0&&pos<=line.length)cursor=source.length-projection.text.length+projection.offset(pos);
       edit.beforePhrase=null
     }
     const prefix=source.lastIndexOf(projection.text);
     if(prefix>=0)replacements=r.block?.nbWords?.map(({from,to,words})=>({
       from:prefix+projection.offset(from),to:prefix+projection.offset(to),words
     }))
   }
   if(!spans&&active.displays.writer==='leo'&&!edit.field&&(replacements||edit.wording)){
     // Repeated navigation must never recompose a sentence. The input
     // owns the printed reading, and the SVG stays exactly where it was.
     const prior=edit.wording;
     const next=nbVisibleReading(source,replacements);
     if(!edit.composing){
       edit.wording=next;
       const text=next?.text??source;
       if(value!==text){
         const focused=document.activeElement===edit.node;
         const sel=focused?nbSelection(edit.node):edit.savedSelection;
         value=edit.previous=edit.node.textContent=text;
         if(sel){
           edit.savedSelection=sel.map(p=>{
             const at=cursor??prior?.offset(p)??p;
             return next?.project(at)??at
           });
           if(focused)nbSelect(edit.node,...edit.savedSelection)
         }
       }
     }
     replacements=null
   }
   return nbCaretMap(this.places.get(edit.key)||[r],value,edit.node.textContent,replacements)
 }
 paint(scroll=false,geometry){
   const edit=this.edit;
   if(!edit?.map||document.activeElement!==edit.node)return;
   nbProofSelection(edit);
   // A standalone QED borrows a baseline only when reading. Wait for
   // its writing line instead of flashing a caret at the right margin.
   if(edit.region.block?.kind==='proofEnd')return;
   let [a,b]=nbSelection(edit.node);
   if(!edit.composing){
     const [left,right]=nbWordmarkSelection(edit,a,b);
     if(a!==left||b!==right){a=left;b=right;nbSelect(edit.node,a,b)}
   }
   if(!scroll&&edit.paintedMap===edit.map&&edit.savedSelection?.[0]===a&&edit.savedSelection?.[1]===b&&
      !this.selection.head&&edit.marks?.length===1&&edit.marks[0].classList.contains('nbCaret')&&
      edit.marks[0].isConnected&&a===b)return;
   edit.paintedMap=edit.map;
   edit.savedSelection=[a,b];
   edit.map.releaseUnless(b,edit.node.textContent);
   const row=edit.map.point(b).row;
   // A caret on a new row already has exact paper coordinates. Measure
   // before changing the margin or inserting the new caret to avoid a
   // second layout on every arrow, click or split.
   if(!geometry&&a===b&&!this.selection.head)geometry={
     page:row.page.element.getBoundingClientRect(),pane:this.pane.getBoundingClientRect()
   };
   edit.firstPrintedLine=row===edit.map.rows[0];
   edit.region.right?.toggleAttribute('data-current',edit.firstPrintedLine);
   this.writingPlace(edit,a,b);
   if(this.selection.head)return this.selection.paint(scroll);
   const mark=nbPaintSelection(edit,a,b,this.scale);
   if(!mark)return;
   let box;
   if(geometry&&a===b){
     const {page,pane}=geometry;
     const top=page.top+parseFloat(mark.style.top)*this.scale;
     const left=page.left+parseFloat(mark.style.left)*this.scale;
     const height=parseFloat(mark.style.height)*this.scale;
     box={left,top,height,bottom:top+height};
     if(scroll&&this.reveal(mark,box,pane))box=null
   }else if(scroll)this.reveal(mark);
   box??=mark.getBoundingClientRect();
   // Keep the native IME/keyboard anchor at the visible insertion point.
   edit.node.style.left=Math.max(0,Math.min(innerWidth-2,box.left))+'px';
   edit.node.style.top=Math.max(0,Math.min(innerHeight-2,box.top))+'px';
   this.suggestions.position()
 }
 start(key,offset=null,action='edit',tail=null){
   if(!this.pages.length){this.pending=()=>this.start(key,offset,action,tail);return}
   // Undo, search and a late classification update can all supply a
   // physical position inside an elided proof. Land on its visible edge.
   if(Number.isInteger(key)&&this.nextVisibleLine(key-1,1)!==key){
     const prior=this.nextVisibleLine(key,-1);
     key=prior>=0?prior:this.nextVisibleLine(key,1);
     offset=prior>=0?null:0;tail=null;
     action='navigate'
   }
   const fromPoint=action==='point',navigating=action==='navigate';
   if(this.edit?.key===key){
     const edit=this.edit;
     if(edit.navigating&&!navigating){
       edit.navigating=false;edit.folds=[];
       if(this.omissions?.has(key))this.refresh()
     }
     edit.node.focus({preventScroll:true});if(!fromPoint)this.paint(true);return
   }
   this.finish();
   this.resumeCaret=null;
   const field=typeof key==='string'?key:null;
   if(!field&&(key<0||key>=this.doc.lines))return;
   const line=field?null:this.doc.line(key+1);
   const projection=line&&nbPartLine(this.doc,key);
   const original=line?projection.text:(field==='title'?active.title:active.cover?.[field]||'');
   const context=line?nbContext(this.doc,key):null;
   const value=line?nbEditingText(original,context):original;
   if(tail!==null)offset=Math.max(0,value.length-tail);
   const node=el('div','nbType',value);
   try{node.contentEditable='plaintext-only'}catch{node.contentEditable='true'}
   node.setAttribute('role','combobox');node.setAttribute('aria-autocomplete','list');
   node.setAttribute('aria-controls','nbOptions');node.setAttribute('aria-expanded','false');
   node.setAttribute('aria-multiline',String(!['title','author','msc'].includes(field)));
   node.setAttribute('aria-label',field?nbFields[field]:'Manuscript line '+(key+1));
   node.spellcheck=false;node.setAttribute('autocorrect','off');node.setAttribute('autocapitalize','off');
   if(field)node.dataset.field=field;else node.dataset.line=key+1;
   const pending=this.mode;
   const local=line&&value.trim()&&pending!=='sections'&&pending!=='auto';
   const paragraphMode=local?'auto':pending;
   const edit=this.edit={key,field,original,context,raw:line?.text??original,node,mode:paragraphMode,
     paragraphMode,previous:value,initial:value,navigating};
   this.pane.append(node);
   // Enter has usually just moved the source selection to this position.
   // Avoid notifying all of the editor listeners a second time.
   if(line&&!this.restoring&&!(editor.state.selection.ranges.length===1&&
      editor.state.selection.main.empty&&editor.state.selection.main.head===line.to))
     editor.dispatch({selection:{anchor:line.to}});
   node.addEventListener('compositionstart',()=>{edit.composing=true;this.suggestions.close()});
   node.oninput=event=>{
     if(this.selection.head)return this.selection.input(event);
     edit.typing=!edit.composing&&(!event?.inputType||event.inputType==='insertText'||event.inputType==='insertCompositionText');
     // Keyboards can supply the closing bracket ahead of the final A.
     // Move past the entire logo before the next input, even when the
     // browser has yet to dispatch selectionchange or the paper redraws.
     if(edit.typing&&node.textContent.includes('[ADA]')){
       const [a,b]=nbSelection(node);
       const logo=a===b&&nbWordmarks(edit).find(m=>m.from<b&&b<m.to);
       if(logo)nbSelect(node,logo.to)
     }
     edit.pendingWord=edit.typing&&!field?nbWordInput(edit,this.doc,event):null;
     if(!edit.pendingWord?.contiguous)this.flushTyping();
     edit.word=null;
     try{this.input(edit)}finally{edit.typing=false;edit.pendingWord=null}
     if(this.edit===edit){
       if(this.typingBatch)this.suggestions.schedule(edit);
       else this.suggestions.update(edit)
     }
   };
   node.addEventListener('compositionend',()=>{edit.composing=false;node.oninput()});
   node.onblur=e=>{
     this.flushTyping();
     if(this.inspecting)return;
     if(e.relatedTarget===$('#nbMode')||$('#nbModes').contains(e.relatedTarget)||
        e.relatedTarget?.closest('#viewMenu,#viewMenuPanel')){
       // The compact selector takes focus before a queued selectionchange
       // can paint the new caret. Snapshot both ends while still available.
       const sel=getSelection();
       if(node.contains(sel.anchorNode)&&node.contains(sel.focusNode))edit.savedSelection=nbSelection(node);
       return
     }
     if(!this.moving&&this.edit===edit)this.finish()
   };
   node.oncopy=node.oncut=e=>{
     if(!e.clipboardData||edit.composing)return;
     if(this.selection.head)return this.selection.copy(e);
     if(e.type==='cut')nbProofSelection(edit);
     const [a,b]=nbSelection(node);
     if(a===b)return;
     // The browser's default selection is in the hidden editing buffer.
     // Never let it supply the raw markup as another clipboard format.
     e.preventDefault();
     const from=Math.min(a,b),to=Math.max(a,b);
     const plain=nbCopySelection(this.doc,edit,from,to);
     const editable=edit.wording?.text===node.textContent?nbTextSlice(edit,from,to):node.textContent.slice(from,to);
     nbCopyLayout(e.clipboardData,this.rememberCopy(key,plain,editable));
     if(e.type==='cut')this.insertText(edit,'')
   };
   node.onpaste=e=>{
     nbProofSelection(edit);
     e.preventDefault();this.insertText(edit,nbPasteLayout(e.clipboardData),true)
   };
   node.ondrop=e=>{e.preventDefault();nbProofSelection(edit);this.insertText(edit,e.dataTransfer.getData('text/plain'),true)};
   node.onbeforeinput=e=>{
     if(e.inputType!=='insertText')this.flushTyping();
     if(edit.composing)return;
     if(this.selection.head&&this.selection.beforeInput(e))return;
     const limits=nbProofSelection(edit);
     if(e.inputType==='deleteContentBackward'&&this.backspacePrefix(edit)){
       e.preventDefault();return
     }
     if(limits&&e.inputType.startsWith('delete')){
       const [a,b]=nbSelection(node);
       if(a===b&&(/Backward$/.test(e.inputType)&&limits.from&&a===limits.from||
           /Forward$/.test(e.inputType)&&a===limits.to&&a<node.textContent.length)){
         e.preventDefault();
         if(e.inputType==='deleteContentBackward')this.eraseEmptyProof(edit);
         return
       }
     }
     if(!field&&(e.inputType==='historyUndo'||e.inputType==='historyRedo')){
       e.preventDefault();this.history(e.inputType==='historyRedo')
     }else if(e.inputType==='insertParagraph'||e.inputType==='insertLineBreak'){
       e.preventDefault();this.enter(edit,e.inputType==='insertLineBreak')
     }else if(/^deleteContent(Backward|Forward)$/.test(e.inputType)&&
         this.deleteAcrossMarks(edit,e.inputType==='deleteContentBackward'?-1:1)){
       e.preventDefault()
     }else if(e.inputType==='deleteContentBackward'&&nbSelection(node).every(n=>n===0)&&!field){
       e.preventDefault();this.join(edit,-1)
     }
   };
   this.describe(edit);
   this.attach(edit,(fromPoint||navigating)&&projection);
   if(edit.region.block?.kind==='proofEnd'){
     offset=0;this.refresh()
   }
   node.focus({preventScroll:true});
   if(field==='title'&&/^Untitled (document|theory)$/i.test(value))nbSelect(node,0,value.length);
   else{
     const at=offset==null?node.textContent.length:edit.wording?.project(offset)??offset;
     nbSelect(node,edit.folds.find(s=>s.from<at&&at<s.to)?.from??at)
   }
   if(local){
     if(fromPoint)edit.pendingMode=pending;
     else this.setMode(pending)
   }
   this.paint(!fromPoint);
   this.updateMargins();
   if(!this.places.has(key)||edit.region.temporary||!navigating&&this.omissions?.has(key)){
     if(field)this.refreshCover();else this.refresh()
   }
 }
 finish(print=true){
   this.flushTyping();
   const edit=this.edit;if(!edit)return;
   this.selection.clear();
   this.suggestions.close();
   if(print&&edit.dirty)this.complete(edit);
   // The source selection can still be at the end of the paragraph.
   // Remember the actual insertion point in the editable reading when
   // focus moves to the page, including Escape and clicks in the gutter.
   if(print&&!edit.field){
     const sel=getSelection(),at=edit.node.contains(sel.focusNode)?
       nbSelection(edit.node)[1]:edit.savedSelection?.[1];
     if(at!=null)this.resumeCaret={doc:this.doc,key:edit.key,offset:edit.wording?.offset(at)??at}
   }
   // Enter can commit a draft and move on before the next margin
   // refresh. Keep the distinction between typed and inferred comments.
   this.trackProofComment();
   this.edit=null;
   scheduleProofExit();
   if(edit.field&&edit.dirty&&active===this.owner){
     this.writing=true;
     try{
       active.title=active.title.trim()||'Untitled document';
       if($('#title').value!==active.title)setTitle(active.title);
       active.cover=copyCover(active.cover);
       save()
     }finally{this.writing=false}
   }
   for(const mark of edit.marks||[])mark.remove();
   // The Commands search field can receive focus here. Leave its
   // current category and search intact while clearing the old caret.
   this.showMode(this.mode==='sections'?'sections':'auto','','',false);
   edit.node.remove();
   edit.region?.left?.removeAttribute('data-current');
   edit.region?.right?.removeAttribute('data-current');
   if(edit.field)for(const b of this.pages[0].element.querySelectorAll('.nbCoverTools [data-current]'))
     b.removeAttribute('data-current');
   if(print&&(edit.dirty||edit.region.temporary||edit.region.block?.editingEnd||!this.places.has(edit.key)||!edit.navigating&&this.omissions?.has(edit.key))){
     // Only a manuscript without chapter names uses its title in body headers.
     if(edit.field&&(edit.field!=='title'||!this.bodyUsesTitle))this.refreshCover();else this.refresh()
   }
 }
 convert(edit,text,final){
   const {field,context,original,mode,key}=edit;
   if(!field&&(mode==='raw'||mode==='latex'||nbTeXSource(original)!==null||nbTeXBlock(text)))return text;
   if(edit.local&&text.length>=edit.local.from){
     const start=edit.local.from;
     return text.slice(0,start)+nbLatex(text.slice(start),final,false,key)
   }
   const category=field?'comment':nbClassify(text,context,original,edit.paragraphMode);
   const heading=!field&&notebookHeading(text);
   const prose=field?['title','abstract','acknowledgements'].includes(field):
     !!heading||category==='comment'||category==='expressions'&&/^\s*(?:\$|\\[([])/.test(text);
   const proof=!field&&nbSquareInput(context)&&(prose||context.inside||nbOpener.test(text));
   return nbLatex(text,final,prose,field?-1:key,edit.initial,proof)
 }
 complete(edit){
   const value=edit.node.textContent;
   if(!value.includes('\\'))return false;
   const [a,b]=nbSelection(edit.node);
   if(a!==b)return false;
   const prefix=value.slice(0,b),converted=this.convert(edit,prefix,true);
   if(prefix===converted)return false;
   edit.node.textContent=converted+value.slice(b);
   nbSelect(edit.node,converted.length);
   this.input(edit,true);return true
 }
 touchesFold(edit,from,to){
   if(!edit.folds.some(s=>from<s.to&&to>s.from))return false;
   blink('Click the paragraph to edit its omitted proof text.');
   return true
 }
 // A separate heading and a Proof. typed directly in a paragraph open
 // the same editable pair, with the caret just after the opening square.
 openProof(edit,heading,tail='',emptyLine=null){
   const opening='Proof. ';
   const body=tail.trimStart().replace(/(?:^|\s)QED\.\s*$/,'').trimEnd();
   const pair=opening+(body?body+' ':'')+'QED.';
   if(heading!=null){
     const line=this.doc.line(edit.key+1);
     this.finish(false);
     if(emptyLine)this.writeParagraph(emptyLine,pair,opening.length);
     else this.writeParagraph(line,heading+'\n'+pair,heading.length+1+opening.length);
     this.start(emptyLine?emptyLine.number-1:edit.key+1,opening.length);this.refresh();return true
   }
   edit.context.explicitOpener=edit.context.inside=true;
   edit.context.opening=false;
   edit.node.textContent=pair;nbSelect(edit.node,opening.length)
 }
 // Proof delimiters are real manuscript commands, even while the body
 // is empty. Only a live command can create or leave a pair. Reading a
 // file, moving the caret and pasting a finished proof have no such effect.
 proofCommand(edit,paste){
   const {node,key,context,previous}=edit;
   if(!nbSquareInput(context)||edit.field||edit.composing||context.explicitComment||
      edit.local||['raw','latex','expressions'].includes(edit.paragraphMode))return;
   let text=node.textContent;
   const [at,end]=nbSelection(node);
   if(at!==end||text===previous)return;
   const left=text.slice(0,at),tail=text.slice(at);
   const opener=left.match(/(?:^|(?<=\s))(?:\\proof|Proof\.)$/);
   const closer=left.match(/\\qed$|(?<![^\s.])QED\.$/);
   const inside=context.inside||context.opening||context.explicitOpener||nbOpener.test(previous);
   const line=this.doc.line(key+1);
   if(!inside&&opener&&!isComment(text)&&(!paste||!opener.index)){
     const head=left.slice(0,opener.index).trimEnd();
     if(head&&!head.endsWith('.'))return;
     if(!head)return this.openProof(edit,null,tail);
     const prefix=nbTextChange(edit.wording,head,head.length)?.source??head;
     const raw=nbStoredSteps(this.doc,edit,nbEntry(prefix,context,edit.original,edit.paragraphMode).line).text;
     return this.openProof(edit,raw,tail)
   }
   if(!inside)return;
   const paired=/(?<![^\s.])QED\.\s*$/.test(previous)&&/QED\.\s*$/.test(tail);
   if(paired){
     // Enter before the closing square puts it on its own line. A
     // theorem heading or raw assertion starts after the square. Ordinary
     // deductions and nested subarguments still continue the proof.
     if(left.endsWith('.')&&/^\s*QED\.\s*$/.test(tail)&&/^\s*QED\.\s*$/.test(edit.original)){
       const claim=sourceHeading(left);
       const heading=claim?.end===left.length&&/^theorem$/i.test(claim.command.trim());
       if(heading||/^\s*Theorem\s+\[.*\]\.$/i.test(left)){
         this.flushTyping();
         const {rows}=structure(this.doc);
         if(leoDepthAt(rows,key,'')===1){
           this.leaveProof(edit,rows[key].line,'',left,rows[key].paragraph,null);
           return true
         }
       }
     }
     // A hash or // consumes the rest of its source line. Give the
     // protected end its own line before turning the body into a comment.
     const body=text.replace(/QED\.\s*$/,'').trimEnd();
     const heading=body.match(nbOpener)?.[0]||'',comment=body.slice(heading.length);
     if(/^\s*(?:#|\/\/)/.test(comment)){
       const prefix=heading?'Proof.\n':'',raw=prefix+comment+'\nQED.';
       const caret=Math.min(at-heading.length,comment.length);
       this.finish(false);
       this.writeParagraph(line,raw,prefix.length+caret,paste);
       this.start(key+Number(!!heading),Math.max(0,caret-(comment.length-nbCommentBody(comment).length)));
       this.refresh();return true
     }
   }
   if(closer&&(!paste||!closer.index)&&!previous.slice(0,at).endsWith(closer[0])){
     const before=left.slice(0,closer.index);
     const marker=leoArgumentFragments(before+'\\qed',true).at(-1);
     // An incomplete parenthesis can hide the typed command from the
     // expression scanner. At the protected right boundary the command
     // still belongs to the proof. Leave quoted or escaped input alone.
     const atBoundary=paired&&/^\s*QED\.\s*$/.test(tail)&&!before.endsWith('\\');
     if(atBoundary||marker?.argumentMarker==='close'&&marker.from===before.length){
       const {rows}=structure(this.doc),group=rows[key]?.paragraph;
       if(leoDepthAt(rows,key,before)===1){
         this.leaveProof(edit,line,before,paired?tail.replace(/QED\.\s*$/,''):tail,group);
         return true
       }
       if(closer[0]==='QED.'){
         const head=before+'\\qed';
         node.textContent=head+(paired&&tail.startsWith('QED.')?' ':'')+tail;
         nbSelect(node,head.length);
         return
       }
     }
   }
   // Keep the sentinel separate from the first letter and from unfinished
   // words. A typed space takes the place of this separator.
   if(paired){
     const base=text.replace(/QED\.\s*$/,'');
     // An empty continuation or a line indent is a separator in its
     // own right. Do not consume it while maintaining the closing box.
     const stem=base.replace(/[^\S\u200a\u2003]+$/,'');
     const next=stem+(stem&&!/\s$/.test(stem)?' ':'')+'QED.';
     if(next!==text){
       node.textContent=next;
       nbSelect(node,Math.min(at,next.length-4))
     }
   }
 }
 leaveProof(edit,line,before,after,group,offset=0){
   const {key,context}=edit;
   const head=before.trimEnd(),end=(head?head+' ':'')+'QED.';
   const raw=nbTextChange(edit.wording,end,head.length)?.source??end;
   const entry=nbEntry(raw,context,edit.original,'deductions');
   const closed=nbStoredSteps(this.doc,edit,entry.line).text;
   // Interpret the moved suffix in its new outside context. In particular
   // “Assume” in ordinary prose cannot start a second implicit proof.
   const following=nbEntry(after.trim(),{inside:false,get pins(){return context.pins}},'').line;
   let insert=closed+'\n'+following,to=line.to;
   // Closing early must not leave a second end marker further down. Keep
   // subsequent manuscript text, including any comments, byte for byte.
   const later=group?.steps.find(s=>s.physical>key&&s.cmd==='qed'&&!s.argumentMarker&&/^QED\.?$/i.test(s.raw));
   if(later){
     const last=this.doc.line(later.physical+1);
     insert+=this.doc.sliceString(to,later.from).replace(/[ \t]+$/,'').replace(/\n$/,'');
     to=last.to
   }
   this.finish(false);
   this.change(line.from,to,insert,line.from+closed.length+1);
   this.start(key+1,offset);
   this.refresh()
 }
 get localTyping(){return nbSquareInput(this.edit?.context,this.owner)}
 get typingBatch(){return this.inputBuffer.pending}
 flushTyping(){this.inputBuffer.flush()}
 commitTyping(batch){
   const {edit,word}=batch;
   if(this.edit!==edit||active!==this.owner||edit.key>=this.doc.lines)return;
   const line=this.doc.line(edit.key+1);
   if(line.text!==edit.raw)return;
   const {typing,pendingWord}=edit;
   const transactions=[];
   edit.typing=true;
   try{
     // Linked references and structural edits bypass queueTyping. All
     // these snapshots are of the same line at the same source offset.
     for(const part of [...batch.words,batch]){
       edit.pendingWord=part.word;
       if(transactions.length)nbHistoryStates.add(transactions.at(-1));
       const doc=transactions.at(-1)?.newDoc||this.doc;
       const current=doc.line(edit.key+1);
       const at=Math.max(0,Math.min(part.visible.length,part.pos));
       this.change(current.from,current.to,part.visible,current.from+at,false,transactions)
     }
     this.writing=true;
     // Use the same pre-paint authorship hook as a single edit. Bypassing
     // dispatch here loses the author's notation after a typing burst.
     if(transactions.length)editor.dispatch(transactions);
     if(!pendingWord)edit.word={...word,doc:this.doc};
     edit.raw=this.doc.line(edit.key+1).text;
     this.lastInput=this.doc
   }finally{
     this.writing=false;
     edit.typing=typing;edit.pendingWord=pendingWord
   }
   this.live?.schedule()
 }
 queueTyping(edit,visible,pos){
   this.inputBuffer.push(edit,visible,pos);
   clearTimeout(saveTimer);pendingSave=true;
   edit.word={...edit.pendingWord,doc:this.doc};
   edit.dirty=true;edit.previous=edit.node.textContent;
   if(this.draft(edit))return true;
   this.flushTyping();
   return false
 }
 input(edit,converted=false,paste=false,range=null){
   if(this.edit!==edit||active!==this.owner)return;
   edit.scrolled=false;
   const {node,field}=edit;
   // Even a short manuscript can have a complicated proof. Use local
   // drafts for its body too, leaving the first insertion between the
   // protected squares as an immediate change to an empty proof.
   const local=this.doc.lines>40||this.doc.length>8192||
     (edit.context?.inside||edit.context?.opening||node.dataset.kind==='proof')&&
     !/^\s*(?:Proof\.\s+)?QED\.\s*$/i.test(edit.previous);
   const defer=local&&edit.typing&&edit.pendingWord&&!field&&!paste&&
     !converted&&this.localTyping&&!edit.folds.length&&
     !/[\n\r\\{}\[\]$]/.test(node.textContent.slice(Math.max(0,edit.pendingWord.end-1),edit.pendingWord.end))&&
     !/#\d|\b(?:Step|Assumption|Conclusion|Goal)\s*(?:\d|\.)|\b(?:Proof|QED)\.$/i.test(node.textContent.slice(0,edit.pendingWord.end));
   if(!defer||this.typingBatch?.words.length>=32)this.flushTyping();
   // Native word deletion, IME and replacement can span a gap even when
   // both ends of the selection are visible. Keep unseen text intact.
   if(edit.folds.length){
     const old=edit.previous,next=node.textContent;
     let from=0,to=old.length,end=next.length;
     while(from<to&&from<end&&old[from]===next[from])from++;
     while(to>from&&end>from&&old[to-1]===next[end-1]){to--;end--}
     if(this.touchesFold(edit,from,to)){
       node.textContent=old;nbSelect(node,from);this.paint();return
     }
   }
   edit.navigating=false;edit.folds=[];
   if(this.proofCommand(edit,paste))return;
   nbRemoveEmptyExpression(edit);
   nbTrackFragment(edit);
   nbCommentInput(edit);
   let text=node.textContent;
   if(!field&&!edit.composing&&!edit.context.explicitComment&&edit.paragraphMode!=='latex'){
     const gap=text.match(nbExtraProofSpace);
     if(gap){
       const [a,b]=nbSelection(node),start=gap[1].length+1;
       const offset=pos=>pos<=start?pos:start+Math.max(0,pos-gap[0].length);
       node.textContent=text=gap[1]+' '+text.slice(gap[0].length);
       nbSelect(node,offset(a),offset(b))
     }
   }
   if(!converted&&!edit.composing&&/[\\^_$]/.test(text)){
     const [a,b]=nbSelection(node);
     if(a===b){
       const prefix=text.slice(0,b),replacement=this.convert(edit,prefix,false);
       if(prefix!==replacement){
         if(edit.local)edit.local.to+=replacement.length-b;
         text=replacement+text.slice(b);node.textContent=text;nbSelect(node,replacement.length)
       }
     }
   }
   let entry=this.describe(edit);
   if(!edit.composing&&text.includes('"')&&(field?['title','abstract','acknowledgements'].includes(field):nbQuoteEntry(entry))){
     const quoted=nbProseQuotes(text);
     if(quoted!==text){
       const selection=nbSelection(node);
       node.textContent=text=quoted;nbSelect(node,...selection);
       entry=this.describe(edit)
     }
   }
   if(field){
     if(['title','author','msc'].includes(field))text=text.replace(/[\r\n]+/g,' ');
     if(text.length>nbLimit[field]){
       text=text.slice(0,nbLimit[field]);blink(nbFields[field]+' is limited to '+nbLimit[field]+' characters.')
     }
     if(text!==node.textContent){node.textContent=text;nbSelect(node,text.length)}
     this.writing=true;
     try{
       active.cover??=copyCover({});
       if(field==='title'){active.title=text;setTitle(text)}else active.cover[field]=text;
       checkpoint(this.doc);later()
     }finally{this.writing=false}
   }else{
     const line=this.doc.line(edit.key+1);
     if(line.text!==edit.raw){this.finish(false);this.refresh();return}
     edit.restoredPhrase=false;
     if(edit.wording||edit.beforePhrase){
       edit.wording=nbTextChange(edit.wording,text,nbSelection(node)[1],edit);
       // While the opening verb is only partly written, this remains
       // a proof. Never save the implicit “Proof.” heading as new text.
       const mode=edit.context.opening&&edit.paragraphMode==='auto'?'deductions':edit.paragraphMode;
       if(edit.wording)entry=nbEntry(edit.wording.source,edit.context,edit.original,mode)
     }
     const entered=entry.line,storage=nbStoredSteps(this.doc,edit,entered);
     let visible=storage.text;
     if(range&&text.endsWith(entered)){
       const restored=nbPastedSource(this.doc,edit.key,visible,range);
       if(restored!==visible){
         const tail=text.length-nbSelection(node)[1];
         text=node.textContent=text.slice(0,text.length-entered.length)+restored;
         visible=restored;nbSelect(node,text.length-tail);this.describe(edit)
       }
     }
     const input=visible===storage.text?entered:visible;
     const source=edit.wording?.source??text,at=nbSelection(node)[1];
     let pos=(edit.wording?.offset(at)??at)+(edit.context.explicitComment?input.length-source.length:
       Math.max(0,input.indexOf(source))-Math.max(0,source.indexOf(input)));
     if(visible===storage.text)pos=storage.offset(pos);
     if(defer&&!edit.savedSteps&&!visibleStepSyntax.test(input)&&!/#\d|[\r\n]/.test(visible)&&visible!==line.text){
       if(this.queueTyping(edit,visible,pos))return;
       this.updateMargins();this.refresh(0,true);return
     }
     this.flushTyping();
     const renamed=this.writeParagraph(this.doc.line(edit.key+1),visible,pos,paste);
     edit.raw=this.doc.line(edit.key+1).text;
     nbSyncSteps(this.doc,edit,input);
     nbSyncCustomLabels(this.doc,edit,input,renamed);
     if(edit.wording&&edit.wording.text!==node.textContent)edit.wording=null;
   }
   edit.previous=node.textContent;
   edit.dirty=true;
   if(field)return this.refreshCover();
   if(!paste&&this.draft(edit))return;
   this.updateMargins();
   this.refresh(0,this.doc.lines>40)
 }
 insertText(edit,s,paste=false){
   this.flushTyping();
   if(this.edit!==edit)return;
   if(this.selection.head)return this.selection.replace(s,paste);
   const {node,field,key}=edit,caret=nbSelection(node);
   if(this.touchesFold(edit,Math.min(...caret),Math.max(...caret)))return;
   const before=node.textContent.slice(0,Math.min(...caret)),after=node.textContent.slice(Math.max(...caret));
   let pasted=s.replace(/\r\n?/g,'\n');
   const copy=this.lastCopy,original=pasted;
   if(paste&&!field&&copy?.manuscript===active&&copy.key===key&&
      (copy.plain===pasted||nbPlainLayout(copy.plain)===pasted))pasted=copy.editable;
   else if(paste&&!field&&(!before.trim()||nbOpener.test(before)||edit.context.inside||['proof','statement'].includes(edit.node.dataset.kind))){
     if(caret[0]!==caret[1]&&pasted===nbCopySelection(this.doc,edit,Math.min(...caret),Math.max(...caret)))
       pasted=node.textContent.slice(Math.min(...caret),Math.max(...caret))
   }
   const range=paste&&!field&&pasted===original?{before:edit.context.explicitOpener?before:before.replace(nbOpener,''),after}:null;
   if(paste&&!field&&nbSquareInput(edit.context)&&/^\s*QED\.\s*$/.test(after)&&
      (edit.context.inside||nbOpener.test(before)))pasted=pasted.replace(/(?:^|\s+)QED\.\s*$/,'');
   // A copied proof can replace the steps after an existing Proof. opener.
   if(paste&&!field&&/^\s*Proof\.\s*$/i.test(before)&&nbOpener.test(pasted))pasted=pasted.replace(nbOpener,'');
   if(paste&&!field&&(edit.paragraphMode==='latex'&&(!edit.original.trim()||isComment(edit.original))||nbTeXSource(edit.original)!==null||
       nbTeXOpen(before)||/^\s*(?:%[^\n]*\n\s*)*\\documentclass\b/.test(pasted)||
       pasted.includes('\n')&&nbTeXParagraphs(before+pasted+after).length===1)){
     node.textContent=before+pasted+after;nbSelect(node,before.length+pasted.length);
     this.input(edit,true);return
   }
   if(paste&&/[\\^_$]/.test(pasted)){
     const lines=nbTeXParagraphs(pasted);
     pasted=lines.map((line,i)=>{
       const lead=i?'':before;
       const replaced=this.convert(i?{...edit,initial:'',original:''}:edit,lead+line,true);
       return replaced.startsWith(lead)?replaced.slice(lead.length):line
     }).join('\n')
   }
   if(range&&!edit.context.explicitComment)pasted=nbPastedParts(this.doc,key,before,pasted,after);
   if(field||!pasted.includes('\n')){
     node.textContent=before+pasted+after;nbSelect(node,before.length+pasted.length);
     this.input(edit,false,paste,range);return
   }
   const splitProof=!paste&&pasted==='\n'&&edit.node.dataset.kind==='proof'&&
     (edit.context.inside||nbOpener.test(before));
   const combined=before+pasted+after;
   const boundary=before.length+pasted.length,reading=nbTextChange(edit.wording,combined,boundary);
   const manuscript=reading?.source??combined,tail=manuscript.length-(reading?.offset(boundary)??boundary);
   const parts=nbPaste(manuscript,edit,splitProof);
   const stored=nbStoredSteps(this.doc,edit,parts.join('\n'));
   const line=this.doc.line(key+1),insert=nbPastedSource(this.doc,key,stored.text,range);
   const at=key+parts.length-1;
   this.finish(false);
   this.writeParagraph(line,insert,insert.length,paste);
   const placed=splitProof&&at===key+1&&nbSplitBaseline(this,edit,before,after);
   this.start(at,null,'edit',tail);
   // The first deduction may follow several comments. There is no
   // parsed proof yet to restore this writing context from on Enter.
   if(this.edit?.key===at&&edit.context.inside&&parts.slice(0,-1).every(s=>!s.trim()||isComment(s)))
     this.edit.context.inside=true;
   if(placed&&this.edit?.key===at&&this.draft(this.edit))return;
   this.refresh()
 }
 indentAt(edit,b){
   const {node}=edit,text=node.textContent;
   // Wrapping adapts to page width. A deliberate break or the start of
   // the paragraph fixes the line being aligned, even after repagination.
   const opener=edit.context.opening||edit.context.explicitOpener||node.dataset.kind==='proof';
   const start=text.slice(0,b).lastIndexOf(nbSoftBreak)+1||
     (opener&&text.match(nbOpener)?.[0].length)||0;
   const old=text.startsWith(nbLineIndent.repeat(2),start)?2:Number(text[start]===nbLineIndent);
   return {start,old}
 }
 removeMargin(edit){
   this.flushTyping();
   const row=structure(this.doc).rows[edit.key];
   if(!nbMarginMark(row))return false;
   // Remove only the stored prefix. Sending the remaining words through
   // ordinary input would immediately turn them back into a comment.
   const {from,to}=row.line;
   this.suggestions.close();
   this.change(from,to,nbWithoutMargin(row),from);
   edit.unmarkedDoc=this.doc;
   edit.raw=this.doc.line(edit.key+1).text;
   edit.original=nbPartLine(this.doc,edit.key).text;
   edit.context=nbContext(this.doc,edit.key);
   edit.word=null;
   edit.dirty=true;
   edit.navigating=false;
   this.describe(edit);
   nbSelect(edit.node,0);
   this.updateMargins();
   this.refresh();
   return true
 }
 backspacePrefix(edit){
   if(edit.field||this.selection.head||edit.node.dataset.category==='latex')return false;
   const [a,b]=nbSelection(edit.node);
   if(a!==b)return false;
   const text=edit.node.textContent;
   if(b&&text[b-1]!==nbLineIndent&&text[b]!==nbLineIndent)return false;
   if(!b&&text[0]!==nbLineIndent){
     // A rapid second Backspace must not act on the previous comment's
     // inset while the new layout is still pending.
     if(edit.unmarkedDoc===this.doc)return false;
     if(this.removeMargin(edit))return true
   }
   const {start,old}=this.indentAt(edit,b);
   // Home, a click at the left edge and a freshly inserted Tab can put
   // the selection on opposite sides of the same invisible whitespace.
   if(b<start||b>start+old)return false;
   return this.lineIndent(edit,true)
 }
 lineIndent(edit,backward){
   if(this.selection.head)return false;
   const {node}=edit,text=node.textContent,[a,b]=nbSelection(node);
   const {start,old}=this.indentAt(edit,b);
   const level=backward?Math.max(0,old-1):(old+1)%3;
   // The structural inset of the proof belongs to its scope. Only the
   // optional first-line indentation of the paragraph can be removed.
   const flush=!start&&!level&&!!edit.region.block?.firstIndent;
   if(old===level&&(!flush||edit.context.flushLeft))return false;
   if(this.touchesFold(edit,start,start+old))return false;
   this.flushTyping();
   this.suggestions.close();
   if(!start)edit.context.flushLeft=flush;
   const move=p=>p<start?p:Math.max(p,start+old)+level-old;
   node.textContent=text.slice(0,start)+nbLineIndent.repeat(level)+text.slice(start+old);
   nbSelect(node,move(a),move(b));
   this.input(edit,true);return true
 }
 enter(edit,soft=false){
   const value=edit.node.textContent;
   // Inline TeX belongs to the enclosing paragraph. Only a separate
   // TeX block stores a literal newline inside its source record.
   const formal=['statement','proof'].includes(edit.node.dataset.kind);
   if(!edit.field&&!(soft&&formal)&&(nbTeXOpen(value)||soft&&(edit.mode==='latex'||nbTeXBlock(value)||nbTeXSource(edit.original)!==null))){
     const sel=nbSelection(edit.node),a=Math.min(...sel);
     edit.node.textContent=value.slice(0,a)+'\n'+value.slice(Math.max(...sel));
     nbSelect(edit.node,a+1);this.input(edit,true);return
   }
   this.complete(edit);
   if(edit.field){
     if(['abstract','address','acknowledgements'].includes(edit.field))this.insertText(edit,'\n');
     else this.nextField(edit,1);
     return
   }
   if(soft){
     this.suggestions.close();
     const marker=this.selection.head?'':nbContinuedBullet(edit,Math.min(...nbSelection(edit.node)));
     this.insertText(edit,nbSoftBreak+marker);return
   }
   // The heading names the argument. Reuse the proof editor, including
   // its protected opening and closing marks, on the following line.
   // The parsed heading owns Enter even if the caret is before trailing
   // spaces or the user has selected a mode for their next insertion.
   const [anchor,head]=nbSelection(edit.node);
   if(!edit.context.explicitComment&&anchor===head&&/^\s*Argument\b.*\.\s*$/i.test(value)&&
      head>=value.trimEnd().length){
     this.flushTyping();
     const key=edit.key,line=this.doc.line(key+1);
     if(nbArgumentDraft(line.text)){
       const heading=value.trimEnd();
       if(sourceHeading(heading)?.end===heading.length)return this.openProof(edit,heading)
     }
     const row=structure(this.doc).rows[key];
     if(row.argumentHeading){
       // A saved empty body may have just one of its boundary commands.
       // Reuse that line, leaving any actual deductions untouched.
       if(row.end>key&&!row.argumentBody?.closed){
         const last=this.doc.line(row.end+1);
         if(/^\s*(?:Proof|QED)\.\s*$/i.test(last.text)&&!this.doc.sliceString(line.to,last.from).trim())
           return this.openProof(edit,line.text,'',last)
       }
       if(row.argumentBody){
         const start=nbFirstProofRow(row.argumentBody)??row.argumentBody.start;
         this.start(start,0);
         return
       }
       // An open heading's provisional end can be the last line of
       // the whole book. A fresh heading must not absorb later text.
       const inserted=!/^\s*Argument\b/i.test(edit.original);
       if(inserted||row.end<=key||!this.doc.line(key+2).text.trim())return this.openProof(edit,line.text)
     }
   }
   if(edit.node.dataset.kind==='proof'&&!edit.context.explicitComment){
     const text=edit.node.textContent,role=text.match(pendingRolePrefix);
     if(role&&nbSelection(edit.node).every(at=>at===text.length)){
       if(!role.index||/^Proof\.$/i.test(text.slice(0,role.index+1).trim()))return;
       nbSelect(edit.node,role.index+1,text.length);
       this.insertText(edit,'\n'+role[1]+' ');return
     }
   }
   if((nbTeXSource(edit.raw)!==null||this.nextVisibleLine(edit.key,1)!==edit.key+1)&&
       nbSelection(edit.node).every(at=>at===value.length)){
     this.insertAfter(edit.key);return
   }
   if(!edit.context.explicitComment&&/^\s*Proof\.\s*$/i.test(edit.node.textContent)){
     // Enter after the heading leaves the caret ready for the first step.
     edit.node.textContent='Proof. ';nbSelect(edit.node,7);this.input(edit);return
   }
   if(edit.node.dataset.kind==='proof'&&!edit.context.explicitComment){
     const [a,b]=nbSelection(edit.node),text=edit.node.textContent;
     const label=a===b&&text.slice(0,a).match(nbPendingCustom);
     if(label){
       const start=label.index+label[0].indexOf(label[1]);
       if(!text.slice(a).trim()){
         // Enter after a fresh label leaves the command slot ready.
         edit.node.textContent=text.trimEnd()+' ';nbSelect(edit.node,edit.node.textContent.length);this.input(edit);return
       }
       // When splitting at the label's stop, carry the label with its body.
       nbSelect(edit.node,start)
     }
   }
   if(edit.node.dataset.kind==='proof'&&/(?:^|\.\s+)Next\s*,\s*(?:Step\.|\((?:Step|Assumption|Conclusion) \d+\))\s*$/i.test(value)&&
      nbSelection(edit.node).every(at=>at===value.length)){
     // Keep the new label with the command that is about to receive it.
     edit.node.textContent=value.trimEnd()+' ';nbSelect(edit.node,edit.node.textContent.length);this.input(edit);return
   }
   this.insertText(edit,'\n')
 }
 nextField(edit,direction){
   const fields=Object.keys(nbFields),next=fields[fields.indexOf(edit.field)+direction];
   if(next)this.start(next);
   else if(direction===1)this.go(0)
 }
 // Always use the current document. A recent edit can move the hidden
 // proof before the next page layout has replaced the old hit targets.
 nextVisibleLine(key,direction){
   const {rows}=structure(this.doc);
   const hidden=leoArgumentInput()||active.displays.writer==='ada'?null:observationOmissions(rows).hidden;
   let i=key+direction;
   while(rows[i]&&(definitionProofRow(rows[i])||hidden?.has(rows[i])))i+=direction;
   return i
 }
 // Backspace at the opening square can undo an empty proof as a unit.
 // Check the manuscript too. A blank opening line may have steps or
 // comments below it, even when the page layout has not caught up yet.
 eraseEmptyProof(edit){
   const {key,node,raw}=edit,doc=this.doc;
   const first=doc.line(key+1);
   if(first.text!==raw||!leoProofHeading(raw)||!/^\s*Proof\.\s*(?:QED\.\s*)?$/.test(node.textContent))return;
   let last=first,body=raw.replace(nbOpener,'');
   while(!body.trim()&&last.number<doc.lines){
     last=doc.line(last.number+1);body=last.text
   }
   if(body.trim()!=='QED.')return;
   const from=Math.max(0,first.from-1),to=last.to+(!key&&last.to<doc.length?1:0);
   this.finish(false);
   this.change(from,to,'',from);
   this.start(key?key-1:0,key?null:0,'navigate');
   this.refresh()
 }
 join(edit,direction){
   const first=edit.key+(direction<0?-1:0);
   if(first<0||first+1>=this.doc.lines)return;
   const target=this.nextVisibleLine(edit.key,direction);
   if(target<0||target>=this.doc.lines)return;
   const omitted=observationOmissions(structure(this.doc).rows);
   if(target!==edit.key+direction||omitted.has(target)||omitted.has(edit.key)||
      omitted.proofs.has(target)||omitted.proofs.has(edit.key)){
     // Never combine visible text across an invisible proof. Remove only
     // a blank line, keeping the proof's attachment and both claims intact.
     const current=this.doc.line(edit.key+1),other=this.doc.line(target+1);
     const blank=!current.text.trim()?current:!other.text.trim()?other:null;
     let at=target,offset=direction<0?null:0;
     if(blank){
       if(blank===other){at=edit.key;offset=direction<0?0:null}
       const from=blank.from?blank.from-1:0,to=blank.from?blank.to:blank.to+1;
       this.finish(false);this.change(from,to,'',from);
       if(at>=blank.number)at--;
       this.refresh()
     }
     this.start(at,offset,'navigate');return
   }
   const a=this.doc.line(first+1),b=this.doc.line(first+2);
   const context=nbContext(this.doc,first);
   const next=nbContext(this.doc,first+1);
   const x=nbEditingText(a.text,context),y=nbEditingText(b.text,next);
   const tail=next.flushLeft?y.replace(nbFlushLeft,''):y;
   // Joining two steps is fine. Do not join a claim to its opening or
   // pull ordinary text from below the closing square into a proof.
   if(nbProofBounds({context,node:{textContent:x}})?.to<x.length||
      nbProofBounds({context:next,node:{textContent:y}})?.from)return;
   if(x&&y&&(nbTeXSource(a.text)!==null||nbTeXSource(b.text)!==null)){
     this.start(direction<0?first:first+1,direction<0?x.length:0);return
   }
   const boundary=nbEditingText(nbPartLine(this.doc,first).text,context).length;
   const raw=x&&tail?nbEntry(x+tail,context,a.text).line:x?a.text:b.text;
   this.finish(false);this.change(a.from,b.to,raw,a.from+Math.min(a.length,raw.length));
   this.start(first,boundary);this.refresh()
 }
 history(redoing){
   this.flushTyping();
   if(!(redoing?redoDepth:undoDepth)(editor.state))return;
   this.finish(false);
   if(!(redoing?redo:undo)(editor))return;
   const pos=editor.state.selection.main.head,line=this.doc.lineAt(pos);
   const i=line.number-1,part=nbPartLine(this.doc,i);
   const prefix=nbEditingText(part.text,nbContext(this.doc,i)).length-part.text.length;
   this.restoring=true;
   try{this.start(i,Math.max(0,part.offset(pos-line.from)+prefix),'navigate')}
   finally{this.restoring=false}
   this.refresh()
 }
 // A caret outside the closing (or opening) braces is visually next to
 // the expression. Cross the hidden delimiters before deleting one glyph.
 deleteAcrossMarks(edit,dir){
   const {node,map}=edit,text=node.textContent;
   if(text.includes('[ADA]')){
     const [a,b]=nbWordmarkSelection(edit,...nbSelection(node));
     const logo=nbWordmarks(edit).find(m=>a===b?(dir<0?m.to:m.from)===b:
       m.from===Math.min(a,b)&&m.to===Math.max(a,b));
     if(logo){
       let {from,to}=logo;
       // Join the surrounding words with one existing separator. Keep
       // punctuation attached and avoid a stray space at a paragraph edge.
       if(text[from-1]===' '&&(to===text.length||/[ ,.;:!?)]/.test(text[to])))from--;
       else if(!from&&text[to]===' ')to++;
       nbSelect(node,from,to);this.insertText(edit,'');return true
     }
   }
   if(edit.field)return false;
   if(/[\u200a\u2003]/.test(text)){
     const [a,b]=nbSelection(node),at=dir<0?a-1:a;
     if(a===b&&(text[at]===nbSoftBreak||text[at]===nbLineIndent)){
       nbSelect(node,at,at+1);this.insertText(edit,'');return true
     }
   }
   // A click on the right edge of a bullet can land on either side of
   // its separator. Keep the hyphens editable in both cases, including
   // with a mobile keyboard that sends beforeinput without a keydown.
   if(dir<0&&text.includes('-')&&node.dataset.category!=='latex'){
     const [a,b]=nbSelection(node),gap=text[b-1]==='-'?b:b-1;
     if(a===b&&text[gap-1]==='-'&&text[gap]===' '){
       const prefix=text.slice(0,gap+1),start=prefix.lastIndexOf(nbSoftBreak)+1;
       const bullet=start?leoSoftBullets(prefix).at(-1)?.[0].length===prefix.length-start:
         nbSquareInput(edit.context)&&node.dataset.kind==='proof'&&!edit.context.explicitComment&&
         /^(?:Proof\. )? *-+ $/.test(prefix);
       // The space before QED is protected. After the first Backspace
       // puts the caret before it, let the next one remove the dash.
       if(bullet&&!(b===gap&&/^QED\.$/i.test(text.slice(gap+1))&&nbProofBounds(edit))){
         nbSelect(node,gap,gap+1);this.insertText(edit,'');return true
       }
     }
   }
   if(!text.includes('{{')||node.dataset.category==='latex')return false;
   const [a,b]=nbSelection(node);
   if(a!==b)return false;
   const marks=map?.source===text?map.marks:nbExpressionMarks(text,null,edit);
   const at=nbSkipMarks(marks,b,dir);
   if(at===b)return false;
   if(at===0&&dir<0||at===text.length&&dir>0){
     this.join(edit,dir);return true
   }
   const glyph=map?.source===text&&map.point(at).row.glyphs.find(g=>(dir<0?g.to:g.from)===at&&g.to-g.from>1);
   if(glyph&&/^\\[A-Za-z]+$/.test(text.slice(glyph.from,glyph.to)))nbSelect(node,glyph.from,glyph.to);
   else{
     nbSelect(node,at);
     getSelection().modify('extend',dir<0?'backward':'forward','character')
   }
   this.insertText(edit,'');
   return true
 }
 keys(e){
   if(e.defaultPrevented||e.isComposing||this.edit?.composing)return;
   const limits=nbProofSelection(this.edit);
   if(this.selection.keys(e))return;
   if(this.suggestions.keys(e))return;
   const edit=this.edit,mod=e.ctrlKey||e.metaKey;
   if(mod&&e.key==='Enter'){e.preventDefault();requestCheck(true,e.shiftKey);return}
   if(mod&&(!edit||!edit.field)&&['z','y'].includes(e.key.toLowerCase())){
     e.preventDefault();this.history(e.shiftKey||e.key.toLowerCase()==='y');return
   }
   if(!edit){
     if(e.target===this.pane&&!mod&&!e.altKey&&(e.key==='Enter'||e.key.length===1)){
       e.preventDefault();
       const key=e.key,point=this.resumeCaret;
       const write=()=>{
         if(point?.doc===this.doc)this.start(point.key,point.offset);
         else if(!this.doc.length)this.start(0,0);
         else return;
         if(!this.edit||this.edit.key!==(point?.key??0))return;
         if(key==='Enter'){
           if(point)this.enter(this.edit,e.shiftKey)
         }else this.insertText(this.edit,key)
       };
       if(this.pages.length)write();else this.pending=write
     }
     return
   }
   if(e.key.length===1&&!mod&&!e.altKey)return;
   const {key,field,node}=edit;
   if(e.key==='Backspace'&&!mod&&!e.altKey&&this.backspacePrefix(edit)){
     e.preventDefault();return
   }
   if(limits){
     const [a,b]=nbSelection(node);
     const left=limits.from&&b===limits.from&&(e.key==='Backspace'||e.key==='ArrowLeft');
     const right=limits.to<node.textContent.length&&b===limits.to&&(e.key==='Delete'||e.key==='ArrowRight');
     if((left||right)&&(a===b||e.shiftKey)&&!e.isComposing){
       e.preventDefault();
       if(a===b&&e.key==='Backspace'&&!mod&&!e.altKey)this.eraseEmptyProof(edit);
       if(e.key.startsWith('Arrow')&&!e.shiftKey){
         const i=this.nextVisibleLine(key,left?-1:1);
         if(i>=0&&i<this.doc.lines)this.start(i,left?null:0,'navigate')
       }
       return
     }
   }
   if(e.key==='Escape'){e.preventDefault();this.finish();this.pane.focus({preventScroll:true});return}
   if(e.key==='Enter'){
     e.preventDefault();this.enter(edit,e.shiftKey);return
   }
   if(e.key==='Tab'){
     e.preventDefault();
     if(!e.shiftKey&&this.complete(edit))return;
     if(!e.shiftKey&&edit.local?.close){this.setMode('auto');return}
     const direction=e.shiftKey?-1:1;
     if(field)this.nextField(edit,direction);
     else if(['statement','proof'].includes(node.dataset.kind)||
             edit.mode!=='latex'&&nbTeXSource(edit.original)===null&&!nbTeXOpen(node.textContent)){
       this.lineIndent(edit,e.shiftKey)
     }else{
       const i=this.nextVisibleLine(key,direction);
       if(i<0)this.start('title');
       else if(i<this.doc.lines)this.start(i,null,'navigate');
       else this.append()
     }
     return
   }
   if(mod||e.altKey)return;
   const [a,b]=nbSelection(node),text=node.textContent,end=text.length;
   if(!field&&a===b&&((e.key==='Backspace'&&a===0)||(e.key==='Delete'&&a===end))){
     e.preventDefault();this.join(edit,e.key==='Delete'?1:-1);return
   }
   if((e.key==='Backspace'||e.key==='Delete')&&
       this.deleteAcrossMarks(edit,e.key==='Backspace'?-1:1)){
     e.preventDefault();return
   }
   const up=e.key==='ArrowUp',down=e.key==='ArrowDown';
   const {map}=edit;
   if(!map)return;
   // Cross a rendered control sequence as one symbol, so deleting α in a
   // printed $…$ fragment cannot leave a half-spelled LaTeX command.
   const left=e.key==='ArrowLeft'||e.key==='Backspace',right=e.key==='ArrowRight'||e.key==='Delete';
   const dir=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
   if(dir&&(a===b||e.shiftKey)){
     const logo=nbWordmarks(edit).find(m=>(dir<0?m.to:m.from)===b);
     if(logo){
       const to=dir<0?logo.from:logo.to;
       e.preventDefault();nbSelect(node,e.shiftKey?a:to,to);this.paint(true);return
     }
   }
   const marks=dir&&(a===b||e.shiftKey)&&node.dataset.category!=='latex'&&
     (map.source===text?map.marks:nbExpressionMarks(text,null,edit));
   const pos=nbSkipMarks(marks,b,dir),p=map.point(pos);
   if((left||right)&&(a===b||e.shiftKey)){
     const move=target=>{
       e.preventDefault();
       const at=nbSkipMarks(marks,target,dir,e.shiftKey?a:null);
       nbSelect(node,e.shiftKey?a:at,at);this.paint(true)
     };
     const fold=edit.folds.find(s=>left?s.from<pos&&pos<=s.to:s.from<=pos&&pos<s.to);
     if(fold){
       move(left?fold.from:fold.to);return
     }
     const glyph=p.row.glyphs.find(g=>(left?g.to:g.from)===pos&&g.to-g.from>1);
     if(glyph&&(/^\\[A-Za-z]+$/.test(text.slice(glyph.from,glyph.to))||
         !field&&nbSquareInput(edit.context)&&node.dataset.kind==='proof'&&
           /^\\[+-]$/.test(text.slice(glyph.from,glyph.to)))){
       if(dir)move(left?glyph.from:glyph.to);
       else{e.preventDefault();nbSelect(node,glyph.from,glyph.to);this.insertText(edit,'')}
       return
     }
     // A click, a direction change or newly typed text can leave the
     // caret on either side of a zero-width pair. Cross one real character
     // between those boundaries using the browser's grapheme navigation.
     if(marks&&(pos!==b||marks.has(left?pos-2:pos+1))){
       if(left?pos>0:pos<end){
         nbSelect(node,pos);
         getSelection().modify('move',left?'backward':'forward','character');
         move(nbSelection(node)[1]);return
       }
       e.preventDefault();
       if(!e.shiftKey)move(pos)
     }
   }
   if(up||down||e.key==='Home'||e.key==='End'){
     const row=map.rows[map.rows.indexOf(p.row)+(up?-1:down?1:0)];
     if(row){
       e.preventDefault();
       const at=map.onRow(row,up||down?p.x:e.key==='Home'?-1:596,null,true);
       nbSelect(node,e.shiftKey?a:at,at);this.paint(true);return
     }
   }
   if(e.shiftKey||field||a!==b)return;
   const prev=up||e.key==='ArrowLeft'&&!pos,next=down||e.key==='ArrowRight'&&pos===end;
   if(prev&&key>0||next&&key+1<this.doc.lines){
     const i=this.nextVisibleLine(key,prev?-1:1);
     if(i>=0&&i<this.doc.lines){e.preventDefault();this.start(i,up||down?a:prev?null:0,'navigate')}
   }
 }
}
