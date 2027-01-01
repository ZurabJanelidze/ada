// The parser owns the markers. The editor never scans arbitrary prose or
// formula text for a slash, hyphen or mathematical symbol to replace.
function argumentDepths(row){
 if(!leoArgumentInput()||!row)return;
 if(row.argumentDepths)return row.argumentDepths;
 if(!row.paragraph&&!row.cluster&&row.line.text.trim()&&!isComment(row.line.text)){
   const depth=row.depth+Number(row.cmd==='proof');
   if(depth>0)return [depth]
 }
}
function argumentBoxes(depths){
 const strip=el('span','argumentDepths');
 strip.title='Proof depth '+depths.join(' → ');
 strip.setAttribute('aria-label',strip.title);
 for(const depth of depths)strip.append(el('span','argumentDepth',String(depth)));
 return strip
}
class ArgumentDepthMarker extends GutterMarker{
 constructor(line,depths){super();this.line=line;this.depths=depths}
 eq(other){
   return this.line===other.line&&this.depths.length===other.depths.length&&
     this.depths.every((n,i)=>n===other.depths[i])
 }
 toDOM(){
   const strip=argumentBoxes(this.depths);
   strip.dataset.line=this.line;
   return strip
 }
}
const argumentGutter=gutter({
 class:'argumentGutter',
 lineMarker(view,line){
   if(!leoArgumentInput())return null;
   const {doc}=view.state,n=doc.lineAt(line.from).number;
   const depths=argumentDepths(structure(doc).rows[n-1]);
   return depths?.length?new ArgumentDepthMarker(n,depths):null
 },
 lineMarkerChange:u=>u.docChanged||u.transactions.some(t=>t.effects.some(e=>e.is(visualRefresh)))
});

// Query the typed order, then return the original index expected by the
// checker and its per-step results. Do not reorder row.steps in place.
function leoDetachedAt(row,pos){
 return row.steps?.find(s=>s.compound?.detached&&s.from+s.compound.reasonFrom<=pos&&pos<=s.from+s.compound.reasonTo)
}
function leoStepIndexAt(row,pos,strict=false,first=false){
 if(!row.steps?.length)return -1;
 const steps=leoSourceSteps(row);
 const step=leoDetachedAt(row,pos)??steps.findLast(s=>strict?s.from<pos:s.from<=pos)??(first&&steps[0]);
 return row.steps.indexOf(step)
}
function leoShiftGlyph(direction){
 const open=direction==='open';
 const glyph=el('span','argumentShift',open?'▪':'▫');
 glyph.dataset.direction=direction;
 glyph.title=open?'Start a subargument (\\+ or \\subproof)':'End a subargument (\\- or \\qed)';
 glyph.setAttribute('aria-label',glyph.title);
 return glyph
}
class ArgumentGlyph extends WidgetType{
 constructor(kind,level){super();this.kind=kind;this.level=level}
 eq(other){return this.kind===other.kind&&this.level===other.level}
 toDOM(){
   if(this.kind!=='bullet')return leoShiftGlyph(this.kind);
   const mark=el('span','argumentBullet','•');
   mark.title='List level '+this.level+' · Backspace to edit the hyphens';
   mark.setAttribute('aria-label',mark.title);
   return mark
 }
 ignoreEvent(){return false}
}
function argumentDecorations(view,atomic=false){
 if(!leoArgumentInput())return Decoration.none;
 const {doc}=view.state,{rows}=structure(doc),ranges=[];
 for(const visible of view.visibleRanges){
   const end=doc.lineAt(visible.to).number;
   for(let n=doc.lineAt(visible.from).number;n<=end;n++){
     const row=rows[n-1];
     for(const {from,to,kind,level} of row.argumentMarkers||[]){
       if(from<visible.from||to>visible.to||from>=to)continue;
       if(!atomic&&kind==='bullet'&&row.line.from>=visible.from){
         const style='--bullet-level:'+Math.min(level,10);
         ranges.push(Decoration.line({class:'argumentList',attributes:{style}}).range(row.line.from))
       }
       const widget=new ArgumentGlyph(kind,level);
       ranges.push(Decoration.replace({widget}).range(from,to))
     }
   }
 }
 return Decoration.set(ranges,true)
}
// Reveal the hyphens by deleting only the separator. The next Backspace
// edits the raw text normally, and typing a space restores the bullet.
function argumentBackspace(view){
 if(!leoArgumentInput())return false;
 const {doc,selection}=view.state,{head,empty}=selection.main;
 if(!empty||selection.ranges.length!==1)return false;
 const row=structure(doc).rows[doc.lineAt(head).number-1];
 const marker=row.argumentMarkers?.find(m=>m.kind==='bullet'&&m.to===head);
 if(!marker)return false;
 view.dispatch({changes:{from:head-1,to:head},selection:{anchor:head-1},
   userEvent:'delete.backward',scrollIntoView:true});
 return true
}
// Plan one Source edit, shared by the macro keys and a typed final stop.
// A temporary, equal-width depth token lets the reader see past a typed
// QED to the existing proof trailer, with all source offsets unchanged.
function leoSourceProofEdit(state,raw,literal=false){
 const {doc,selection}=state,{head,empty}=selection.main;
 if(!empty||selection.ranges.length!==1)return;
 const line=doc.lineAt(head),i=line.number-1,from=head-raw.length;
 if(isComment(line.text)||intuition.test(line.text)||inHeading(doc,head))return;
 const left=doc.sliceString(line.from,from),right=doc.sliceString(head,line.to);
 const open=raw==='Proof'||raw==='\\proof';
 if(left.endsWith('\\'))return;
 const source=state.changes(open&&left.trim()?{from,to:line.to}:
   {from,to:head,insert:(open?'∵':'∴').padEnd(raw.length)}).apply(doc);
 const {rows}=structure(source),row=rows[i],group=row.paragraph;
 const first=nbFirstProofRow(group);
 const inside=group?first<i||first===i&&!!left.trim():row.depth>0;
 const changes=[];
 function edit(start,to,insert,tail=''){
   changes.unshift({from:start,to,insert:insert+tail});
   return {changes,selection:{anchor:start+insert.length},scrollIntoView:true,
     annotations:isolateHistory.of('full'),userEvent:'input.type'}
 }
 const prefix=left.trimEnd(),start=line.from+prefix.length;
 if(open){
   if(inside||prefix&&(!proofClaim(row)||!prefix.endsWith('.')))return;
   const body=right.trim().replace(/(?:^|\s+)QED\.$/,'');
   return edit(start,line.to,(prefix?'\n':'')+'Proof. ',(body?body+' ':'')+'QED.')
 }
 if(!inside||!leoArgumentFragments(row.line.text,true).some(s=>
   s.argumentMarker==='close'&&s.from===from-line.from))return;
 const depth=group?leoDepthAt(rows,i,left):row.depth;
 if(depth>1){
   if(literal)return edit(from,head,'\\qed',right&&!/^\s/.test(right)?' ':'');
   return
 }
 // Reuse an existing end, including a witness, even if the author ends
 // the proof several lines early. Preserve all intervening text.
 let end='QED.',tail=right;
 const old=group?.steps.find(s=>s.from>=head&&s.cmd==='qed'&&!s.argumentMarker&&!s.comment);
 if(old){
   end=old.raw;
   if(old.physical===i)tail=right.slice(0,old.from-head).trimEnd()+right.slice(old.to-head);
   else{
     const last=rows[old.physical].line,before=doc.sliceString(last.from,old.from).trimEnd();
     changes.push(before||doc.sliceString(old.to,last.to).trim()?
       {from:last.from+before.length,to:old.to}:{from:last.from-1,to:last.to})
   }
 }else tail=right.replace(/(?:^|\s+)QED\.\s*$/,'');
 return edit(start,line.to,(prefix?' ':'')+end+'\n',tail.trimStart())
}
function leoSourceProofMacro(view,raw){
 const edit=leoSourceProofEdit(view.state,raw);
 if(!edit)return false;
 view.dispatch(edit);closeCompletion(view);return true
}
const leoSourceProofTyping=EditorState.transactionFilter.of(tr=>{
 if(!tr.docChanged||languageMode!=='source'||!leoArgumentInput()||
   !tr.isUserEvent('input.type')&&!tr.isUserEvent('input.paste'))return tr;
 const state=tr.startState,{head,empty}=state.selection.main;
 if(!empty||state.selection.ranges.length!==1)return tr;
 const at=tr.newSelection.main.head,line=state.doc.lineAt(head);
 if(at<=head)return tr;
 if(tr.isUserEvent('input.type')&&at===head+1&&tr.newDoc.sliceString(head,at)==='.'){
   const raw=state.doc.sliceString(line.from,head).match(/(?:^|\s)(Proof|QED)$|(?<=\.)(QED)$/)?.[0]?.trim();
   if(raw)return leoSourceProofEdit(state,raw,true)||tr
 }
 // The empty template has one space. Insert a separator only when the
 // first character of the proof would otherwise run into its closing Q.
 if(head===line.to-4&&(line.text==='Proof. QED.'||line.text==='QED.'&&structure(state.doc).rows[line.number-1].paragraph)&&
   tr.newDoc.sliceString(at,at+4)==='QED.'&&
   !/\s/.test(tr.newDoc.sliceString(at-1,at)))
   return [tr,{sequential:true,changes:{from:at,insert:' '},selection:{anchor:at}}];
 return tr
});
const argumentControls=[
 leoSourceProofTyping,
 argumentGutter,EditorView.decorations.of(argumentDecorations),
 EditorView.atomicRanges.of(view=>argumentDecorations(view,true)),
 Prec.highest(keymap.of([{key:'Backspace',run:argumentBackspace}]))
];

const leoRewriteMac=/Mac|iPhone|iPad/.test(navigator.platform);
const leoRewriteKeys=leoRewriteMac?'⌘⌥L':'Ctrl+Alt+L';
function syncLeoRewrite(){
 const reveal=$('#showObservationSteps');
 if(reveal)reveal.hidden=leoArgumentInput();
 const ink=$('#leoNotebookInk');
 if(ink)ink.hidden=!leoArgumentInput()||languageMode!=='notebook';
 const action=$('#rewriteWithLeo');
 if(action)action.hidden=!leoArgumentInput()||!['source','notebook'].includes(languageMode)
}

// Keep command help and completions in sync with the same starter table
// the reader uses. The examples are input, ready to copy into a proof.
function argumentHelp(){
 return {title:'Argument regulations',items:[
   ['Rewrite with Leo','Choose Confirm to check your writing. To ask Leo to rewrite it, choose Rewrite with Leo under View or press '+leoRewriteKeys+'.'],
   ['Assumption starters','Start a sentence with '+leoArgumentRules.assume.join(', ')+
     '. Capitalize the starter. The assumption continues until a conclusion or a subargument begins.',
     'Suppose that P(a).'],
   ['Conclusion starters','Start a sentence with '+leoArgumentRules.conclude.join(', ')+
     '. Capitalize the starter. A full stop advances the proof step even when its role stays the same.',
     'Then P(a).'],
   ['Reason starters','Start a citation with '+leoArgumentRules.reason.join(' or ')+'. You can also put the citation after the claim. See Clause forms and Combination templates for more examples.',
     'From Theorem 1.1, y=y.'],
   ['Compound sentences','Combine an assumption with a conclusion or a goal. Leo keeps your words on the page and puts the assumption first in Fitch.',
     'Assuming that P(a), we get Q(a) by Axiom 1.2.'],
   ['Reversing the order','An assumption can follow the conclusion. A reason belongs to the conclusion, even when the assumption comes between them.',
     'We get Q(a) by assuming P(a) since Axiom 1.2.'],
   ['Reasons and substitutions','Give a rule and the expression to put in place of each input. Leo also understands “replacing x by a” and “with x = a”. A method alone guides proof search.',
     'We obtain Q(a) by substituting a for x in Axiom 1.2.'],
   ['A goal with an assumption','The goal can come first or last. Ask for its proof in a separate sentence.',
     '(Goal 1) Our goal is to prove Q(a) based on the assumption that P(a). Prove Goal 1.'],
   ['Proof. ■   QED. □','Type Proof. or \\proof to start a proof. Type QED. or \\qed at depth 1 to continue on a normal line. Leo marks the start with a filled square and the end with a hollow square.',
     'Proof. Assume P(a). Conclude P(a). QED.'],
   ['\\+ ▪   \\- ▫','A proof starts at depth 1. Type \\+ or \\subproof to enter a subargument and \\-, \\qed or QED. to leave it. The small squares mark these changes. Source also shows the depth beside each proof line.',
     '\\+ Suppose that P(a). Then P(a). \\-','nested proof'],
   ['-   •   List items','In Notebook, press Shift+Enter and type a hyphen and a space for the first item. Shift+Enter continues the list on the same numbered line. Backspace at a bullet restores the hyphen. For a proof list on separate numbered lines, use Enter and add a hyphen for each deeper level.',
     'Suppose that\n- P(a),\n- Q(a).','bullet sublist separation rules']
 ]}
}

// The examples come directly from the grammar. Keep fragments distinct
// from complete, copyable sentences, especially for a reason or label.
function leoCatalogueHelp(){
 const description={
   assume:'Introduces a premise or an arbitrary input.',
   goal:'Announces a target. Cite its label with “Prove Goal 1.” to request a proof.',
   conclude:'States a result. A cited reason must justify the stated expression.',
   reason:'Explains a conclusion or guides a goal. Combine this phrase with a statement.'
 };
 const forms=leoClauseForms.map(([role,name,sample])=>[
   leoRoleNames[role]+' · '+name,description[role],sample,'clause forms '+role
 ]);
 forms.push(['Conclusion · Bare expression','A leading citation and comma or a trailing citation supplies the reason. You can omit “we have”.','y=y from Theorem 1.1.'],
   ['Assumption · Hypothetical premise','With a proposed inference, “from” can introduce a premise. A reference to a theorem or a numbered step always cites evidence.','From F(x) we can conclude F(x).']);
 const labels=leoLabelForms.flatMap(([role,name])=>{
   const statement={assume:'Suppose P(a)',conclude:'We have Q(a)',goal:'Our goal is to prove Q(a)'}[role];
   return ['before','after'].map(place=>['Label · '+name+' '+place+' the statement',
     'A label belongs to the step it names and takes no separate line in Fitch. The three kinds are numbered independently.',
     (place==='before'?'('+name+' 1) '+statement:statement+' ('+name+' 1)')+'.'])
 });
 const title=key=>key.split(' ').map(role=>leoRoleNames[role]).join(' → ');
 const combinations=Object.entries(leoSentenceTemplates).map(([key,sample])=>[
   title(key),[
     key.includes('assume')?'Fitch puts the assumption first.':'',
     !key.includes('conclude')&&!key.includes('goal')?'The instruction alone gives a hidden, checked conclusion. Supply any inputs the rule needs.':
     key.includes('goal')?'The goal is a note. A reason guides a later proof request.':
       key.includes('reason')?'The reason belongs to the conclusion.':'The conclusion follows the assumption.'
   ].filter(Boolean).join(' '),sample,'combination template'
 ]);
 for(const [key,...examples] of leoBareTemplates)for(const sample of examples)
   combinations.push([title(key)+' · '+leoCitationWords.find(word=>sample.toLowerCase().split(' ').includes(word.toLowerCase()))+' without “we have”',
     'A direct citation gives this expression the role of a conclusion, even after an assumption.',sample]);
 combinations.push(['Local theorem-definition','Introduce a new formulator in this argument. Empty slots stand for distinct inputs.','Let F() be x=().'],
   ['Local theorem-definition · named input','The same input can occur several times on the right.','Define F(t) = (x=t).'],
   ['Local theorem-definition · Consider','Enclose the defining expression in parentheses.','Consider F(t) = (t=z).'],
   ['Substitution from a definition','Check the premise by the local definition, then use the cited equality.','Since F(y) is true, we obtain F(x) by x=y.'],
   ['Expand a local definition','Check the two expressions against the definition.','But F(x) is the same as x=z.']);
 combinations.push(['Reason · substitution','The computed conclusion appears in gray in Fitch. Count matching terms from left to right.','Substitute y in the place of the first x in x=x.'],
   ['Reason · replacement','The statement after the second “in” and the stated result determine which term changes.','Use y=z to substitute y in z in x=y to obtain x=z.'],
   ['Reason · citation','Repeat the cited line as a hidden conclusion.','Citing Assumption 1.']);
 for(const [name,sample] of leoMethodTemplates)
   combinations.push([name,'Count occurrences of the term from left to right, starting at 1. The equality and the selected replacement must produce exactly the written result.',sample]);
 return [{title:'Clause forms',items:[...forms,...labels]},{title:'Combination templates',items:combinations}]
}

// Source and the rewrite preview share one opening, including for proofs
// whose first step was written without an explicit Proof. command.
function leoProofOpening(markClass){
 const opening=el('span','leoProofOpening'),square=el('span',markClass,'■');
 square.setAttribute('aria-hidden','true');
 opening.append(el('i','','Proof.'),' ',square);
 return opening
}

// Use the same typed runs as the publication. Let the preview reflow to
// the dialog width, keeping each displayed expression horizontally scrollable.
function leoRewriteReading(blocks){
 const reading=el('div','leoReading');
 for(const block of blocks){
   const row=el('div','leoReadingRow');
   if(block.kind==='proofHeading')row.classList.add('leoHeading');
   if(block.firstIndent)row.classList.add('leoIndented');
   if(block.indent)row.style.paddingLeft='calc(1.5em + min(25%,'+block.indent+'em))';
   for(const run of block.runs){
     if(run.leoStart){row.append(leoProofOpening('leoStart'));continue}
     if(run.leoEnd){
       const mark=el('span','leoEnd','□');
       mark.setAttribute('aria-label','End of proof');
       row.append(mark);continue
     }
     if(run.leoShift){row.append(leoShiftGlyph(run.leoShift));continue}
     if(run.break){row.append(el('br'));continue}
     if(run.quad){row.append('\u2003');continue}
     if(run.tex===undefined&&!run.text)continue;
     const span=el('span');
     if(run.bold)span.style.fontWeight='bold';
     if(run.italic)span.style.fontStyle='italic';
     if(run.stepMark)span.className='leoStepMark';
     if(run.tex!==undefined){
       try{span.append(run.block?plainDisplayMath(run.tex,true):displayMath(run.tex))}
       catch{span.textContent=run.tex}
       span.classList.add(run.block?'leoFormula':'leoInline')
     }else{
       // A full stop stays attached to its formula on a narrow screen.
       const suffix=row.lastElementChild?.classList.contains('leoInline')&&run.text.match(/^[.,;:!?]+/)?.[0];
       if(suffix)row.lastElementChild.append(suffix);
       span.textContent=suffix?run.text.slice(suffix.length):run.text
     }
     row.append(span)
   }
   if(row.childNodes.length)reading.append(row)
 }
 return reading
}
function leoRewriteCaret(){
 const book=notebook,edit=book?.edit;
 if(!edit)return ()=>book?book.pane.focus({preventScroll:true}):editor.focus();
 const caret=document.activeElement===edit.node?nbSelection(edit.node):edit.savedSelection??nbSelection(edit.node);
 const {head,anchor}=book.selection;
 return ()=>{
   if(notebook!==book||dialog.open)return;
   book.start(edit.key);
   if(book.edit?.key!==edit.key)return;
   nbSelect(book.edit.node,...caret);
   const part=head&&book.selection.part(head.key);
   if(part)book.selection.extend(anchor,part,head.at);
   else book.paint(true)
 }
}
function rewriteWithLeo(){
 if(!leoArgumentInput()||dialog.open)return;
 const restore=leoRewriteCaret();
 const draft=leoRewriteOptions();
 if(!draft?.options.length){
   restore();
   blink('Place the cursor in a proof or its theorem, then choose Rewrite with Leo.');
   return
 }
 const {options,current}=draft;
 showDialog('Rewrite with Leo',true);
 dialog.classList.add('leoRewrite');
 const chooser=el('div','leoChooser'),tabs=el('div','leoTabs'),panel=el('section','leoPreview');
 tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','Wording');
 panel.setAttribute('role','tabpanel');panel.id='leoRewritePreview';
 const name=el('h3','leoPreviewTitle',draft.title||'Proof');
 const detail=el('div','leoPreviewDetail');
 const preview=el('div','leoPreviewBody scroll');
 preview.tabIndex=0;preview.setAttribute('aria-label','Proof preview');
 panel.append(name,detail,preview);
 const actions=el('div','leoActions');
 let selected,applied=false;
 const cache=new Map();
 function pick(i){
   const option=options[i];
   selected=i;
   for(const [j,b] of buttons.entries()){
     b.setAttribute('aria-selected',String(i===j));b.tabIndex=i===j?0:-1
   }
   panel.setAttribute('aria-labelledby',buttons[i].id);
   detail.textContent=option.description;
   apply.firstChild.textContent=option.id===current?'Keep wording':'Apply';
   if(!cache.has(i))cache.set(i,leoRewriteReading(option.blocks));
   preview.replaceChildren(cache.get(i));preview.scrollTop=0
 }
 const buttons=options.map((option,i)=>{
   const tab=button(option.title,null,()=>pick(i),'leoRewriteOption');
   tab.type='button';tab.id='leoChoice-'+option.id;tab.dataset.id=option.id;
   tab.setAttribute('role','tab');tab.setAttribute('aria-controls',panel.id);
   if(option.id===current)tab.append(el('small','','Current'));
   tabs.append(tab);
   return tab
 });
 const cancel=button('Cancel',null,closeDialog),apply=button('Apply',null,()=>{
   if(applied)return;
   const {id}=options[selected];
   if(id===current){closeDialog();return}
   applied=true;
   closeDialog();draft.apply(id)
 },'primary');
 cancel.id='cancelLeoRewrite';apply.id='applyLeoRewrite';
 actions.append(cancel,apply);
 chooser.append(tabs,panel,actions);
 body.append(chooser);
 tabs.onkeydown=e=>{
   const n=options.length;
   const i={ArrowRight:(selected+1)%n,ArrowDown:(selected+1)%n,
     ArrowLeft:(selected+n-1)%n,ArrowUp:(selected+n-1)%n,Home:0,End:n-1}[e.key];
   if(Number.isInteger(i)){
     e.preventDefault();pick(i);buttons[i].focus({preventScroll:true})
   }else if(e.key==='Enter'){e.preventDefault();apply.click()}
 };
 dialog.addEventListener('close',()=>{
   dialog.classList.remove('leoRewrite');
   if(chooser.isConnected)chooser.remove();
   if(!applied)restore()
 },{once:true});
 const initial=current==='original'&&options.some(o=>o.id==='leo')?'leo':current;
 pick(Math.max(0,options.findIndex(o=>o.id===initial)));
 buttons[selected].focus({preventScroll:true})
}

// Restore authorship with the same undo event as the corresponding text.
const leoRestoreWords=StateEffect.define();
// In a burst CodeMirror can ask for an inverse while building the next
// word's state, before dispatch, or after the whole batch is committed.
// Share one snapshot per transaction and fill it in commit order. Never
// retain the transaction or the document in the undo history.
const leoWordSnapshots=new WeakMap();
function leoBeforeEdit(tr){
 let snapshot=leoWordSnapshots.get(tr);
 if(!snapshot){
   snapshot={owner:active.id,words:active.displays.leoAuthored};
   leoWordSnapshots.set(tr,snapshot)
 }
 return snapshot
}
const leoWordHistory=invertedEffects.of(tr=>{
 if(!tr.docChanged||!active?.displays)return [];
 return [leoRestoreWords.of(leoBeforeEdit(tr))]
});
