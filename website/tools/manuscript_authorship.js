// Look at the changed characters, not just the command at the start of
// the step. Typing the last letter of "iff" counts, renaming x in ∀(x)
// does not. A single opening or closing delimiter is an explicit edit,
// even when it temporarily leaves the expression unbalanced.
function editedLogic(text,from=0,to=text.length){
 if(to<=from)return false;
 if(/[()[\]{}⟨⟩]/.test(text.slice(from,to)))return true;
 for(const token of text.matchAll(manuscriptLogicTokens)){
   if(token.index>=to)break;
   if(token.index+token[0].length>from&&/^[a-z∀∃¬∧∨⇒⇔⊤⊥]/i.test(token[0]))return true
 }
 return false
}

// Human input is read, never composed. Positions move with the manuscript,
// including when earlier steps change number. A matching source fingerprint
// prevents a replacement proof inheriting the old proof's presentation.
function rememberManuscriptEdit(tr){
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
     if(unit.comment||unit.argumentMarker||unit.cmd==='qed'||unit.cluster)return;
     const key=(rewrite?'writer:':notationOnly?'notation:':'')+leoWordingKey(unit);
     const edit=notebook?.writing&&notebook.edit;
     // Only an existing Notebook statement has a reversible visible
     // reading. Source input already contains the author's wording.
     if(!rewrite&&unit.line&&edit?.key===unit.line.number-1&&nbInput(tr)){
       const pending=nbRetainedWords(edit,doc);
       if(pending){
         const reading=retainWording(unit.line.text,pending.spans);
         if(reading.length){entries[unit.line.from]={key,reading};return}
       }
     }
     entries[unit.from??unit.line.from]=key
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
             if(previous.paragraph&&!editedLogic(text,from-start,to-start)&&!editedLogic(was,a-origin,b-origin))continue;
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
