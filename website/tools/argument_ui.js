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

class ArgumentGlyph extends WidgetType{
 constructor(kind,level){super();this.kind=kind;this.level=level}
 eq(other){return this.kind===other.kind&&this.level===other.level}
 toDOM(){
   const bullet=this.kind==='bullet',opening=this.kind==='open';
   const mark=el('span',bullet?'argumentBullet':'argumentShift',bullet?'•':opening?'∵':'∴');
   mark.title=bullet?'List level '+this.level+' · Backspace to edit the hyphens':
     opening?'Start a subargument (\\+)':'End a subargument (\\-)';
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
const argumentControls=[
 argumentGutter,EditorView.decorations.of(argumentDecorations),
 EditorView.atomicRanges.of(view=>argumentDecorations(view,true)),
 Prec.highest(keymap.of([{key:'Backspace',run:argumentBackspace}]))
];

const leoRewriteMac=/Mac|iPhone|iPad/.test(navigator.platform);
const leoRewriteKeys=leoRewriteMac?'⌘⌥L':'Ctrl+Alt+L';
function syncLeoRewrite(){
 const action=$('#rewriteWithLeo');
 if(action)action.hidden=!leoArgumentInput()||!['source','notebook'].includes(languageMode)
}

// Keep command help and completions in sync with the same starter table
// the reader uses. The examples are input, ready to copy into a proof.
function argumentHelp(){
 return {title:'Argument regulations',items:[
   ['Rewrite with Leo','Leo reads your proof as you type. To ask him to rewrite it, choose Rewrite with Leo under View or press '+leoRewriteKeys+'.'],
   ['Assumption starters','Start a sentence with '+leoArgumentRules.assume.join(', ')+
     '. Capitalize the starter. The assumption continues until a conclusion or a subargument begins.',
     'Suppose that P(a).'],
   ['Conclusion starters','Start a sentence with '+leoArgumentRules.conclude.join(', ')+
     '. Capitalize the starter. A full stop advances the proof step even when its role stays the same.',
     'Then P(a).'],
   ['\\+ ∵   \\- ∴','A proof starts at depth 1. Type \\+ to enter a subargument and \\- to leave it. Boxes in the margin follow the depth in reading order.',
     '\\+ Suppose that P(a). Then P(a). \\-','nested proof'],
   ['-   •   List items','Separate statements with a comma, a semicolon or a full stop. For a list, press Enter and type a hyphen and a space. Add a hyphen for each deeper level. Backspace at the bullet restores the hyphens.',
     'Suppose that\n- P(a),\n- Q(a).','bullet sublist separation rules']
 ]}
}

// Use the same typed runs as the publication. Let the preview reflow to
// the dialog width, keeping each displayed expression horizontally scrollable.
function leoRewriteReading(blocks){
 const reading=el('div','leoReading');
 for(const block of blocks){
   const row=el('div','leoReadingRow');
   if(block.kind==='proofHeading')row.classList.add('leoHeading');
   if(block.firstIndent)row.classList.add('leoIndented');
   if(block.indent)row.style.paddingLeft='min(25%,'+block.indent+'em)';
   for(const run of block.runs){
     if(run.leoEnd){row.append(el('span','leoEnd','□'));continue}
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
