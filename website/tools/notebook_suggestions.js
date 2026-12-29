// Suggestions are scoped to the paragraph under the printed caret. The
// reference and the completer share both the vocabulary and pin filter.
const nbSuggestKey='ada-notebook-suggestions';
function nbSuggestControl(){
 const b=nbButton('Suggestions','Suggest commands and pinned formulators while typing',null);
 b.id='nbSuggest';b.setAttribute('role','switch');
 b.setAttribute('aria-label','Notebook suggestions');
 b.prepend(icon('list'));b.append(el('span','switch'));
 b.onmousedown=e=>e.preventDefault();
 function apply(enabled){
   b.setAttribute('aria-checked',String(enabled));
   if(!enabled)notebook?.suggestions?.close()
 }
 let on=true;
 try{on=localStorage.getItem(nbSuggestKey)!=='false'}catch{}
 apply(on);
 b.onclick=()=>{
   const enabled=b.getAttribute('aria-checked')!=='true';
   apply(enabled);
   try{localStorage.setItem(nbSuggestKey,String(enabled))}catch{}
   if(enabled&&notebook?.edit)notebook.suggestions.update(notebook.edit)
 };
 window.addEventListener('storage',e=>{
   if(e.key===nbSuggestKey||e.key==null)apply(e.newValue!=='false')
 });
 return b
}
function nbPinEntries(edit,raw){
 const pins=edit.context.pins;
 if(edit.pinItems?.pins===pins&&edit.pinItems.raw===raw)return edit.pinItems.items;
 const items=[];
 for(const token of pins){
   const label=raw?token:spelling(token),arity=displayArgs(token);
   const head=token.replace(/^(?:\[\]\s*)+/,'').split('[]')[0].trim();
   if(!head)continue;
   const insert=label,slot=insert.indexOf(raw?'[':'(');
   const item={category:'expressions',pin:true,label,topic:'Pinned formulators',match:head,
     description:'Pinned formulator · '+arity+(arity===1?' input':' inputs'),insert};
   if(slot>=0)item.from=item.to=slot+1;
   if(token.startsWith('[]'))item.infix=true;
   items.push(item)
 }
 edit.pinItems={pins,raw,items};return items
}
// Resolve search hints in the same scope as Source, using stored addresses.
// The editable Notebook shows local step numbers instead of those addresses.
function nbSearchHints(at){
 const {doc,selection}=editor.state,pos=selection.main.head;
 const rows=structure(doc).rows,i=doc.lineAt(pos).number-1;
 const part=inProof(rows,i,pos),step=part?.step||rows[i];
 if(step.comment&&!step.announcement)return [];
 let prefix=normalizeSimilarly(doc.sliceString(stepCommandFrom(step,pos),pos));
 // Use the ordinary hint menu for an announced goal. The replacement
 // range below is measured back from the caret, leaving the opening intact.
 if(step.announcement)prefix=prefix.replace(goalLead,'Then');
 const group=rows[i].paragraph;
 const easy=group?.attached&&(prefix.match(restLead)||prefix.match(easyLead));
 if(easy)prefix='Then @'+group.targetNumber+prefix.slice(easy[0].length);
 const head=prefix.match(syntax.resultStart);
 if(!choiceLead.test(prefix)&&(!head||!isSearch(commandKey(head[1]))&&commandKey(head[1])!=='conclude'))return [];
 const hints=wordGuidance(prefix,part?.rows||rows,part?.i??i);
 if(!hints||!hints.hintRefs&&!hints.options.some(o=>o.label==='by'))return [];
 const from=at-(prefix.length-hints.from);
 return hints.options.filter(o=>o.citation||o.ruleHint||o.label==='by'||o.label==='and').map(o=>({
   item:{label:o.label,match:o.label,topic:'Proof search hints',description:o.detail,category:'deductions',continuation:o.continuation||!o.citation&&!o.ruleHint},
   from,insert:/^(?:Step\s+|(?:Assumption|Conclusion)\s+\d+$)/i.test(o.label)?o.label:o.apply
 }))
}
// The end of a subproof names an open argument. A later citation names
// its result, using exactly the scope and spelling checked in Source.
function nbProofNames(left,at){
 const closing=left.match(/\bThis\s+completes\s+the\s+proof\s+of\s+([^.\n]*)$/i);
 const match=closing||left.match(/\b(?:Conclude|Conclusion)\s+(?:as\s+in|by)\s+([^.\n]*)$/i);
 if(!match)return [];
 const {doc,selection}=editor.state,pos=selection.main.head;
 const part=inProof(structure(doc).rows,doc.lineAt(pos).number-1,pos);
 if(!part||part.step.comment)return [];
 const {rows,i}=part;
 const names=closing?openProofTargets(rows,i).map(s=>s.namedProof):
   citationOptions(rows,i).filter(o=>!o.prefix&&rows[o.index]?.namedProof&&!o.shared).map(o=>o.named||o.bracketed);
 const query=citationKey(match[1]);
 const choices=names.filter(name=>name&&citationKey(name).startsWith(query)&&name!==match[1]).map(name=>({
   item:{label:name,match:name,category:'deductions',topic:closing?'Open subproofs':'Completed subproofs',
     description:closing?'Close this subproof.':'Use the conclusion of this subproof.'},
   from:at-match[1].length,insert:name
 }))
 if(closing)for(const o of proofStepOptions(doc,pos)){
   if(!citationKey(o.label).startsWith(query))continue;
   choices.push({item:{label:o.label,match:o.label,category:'deductions',topic:'Proof steps',description:o.detail},
     from:at-match[1].length,insert:o.label})
 }
 return choices
}
function nbSuggestionsFor(edit,at){
 const text=edit.node.textContent,left=text.slice(0,at),after=text.slice(at);
 const proof=!edit.field&&!edit.context?.explicitComment&&edit.mode!=='latex'&&edit.mode!=='raw';
 const marker=proof&&(edit.context?.inside||nbOpener.test(left))&&stepMarkerChoice(left,after);
 if(marker)return [{
   item:{label:marker.label,match:marker.label,category:'deductions',topic:'Proof labels',
     description:'Number this line in the current proof.',marker:true},
   from:at-marker.token.length,insert:marker.insert
 }];
 const typed=proof&&
   (stepQuery(left)||left.match(/\b(?:by|from|as in|using|of|and)\s+(\[[\d.]*)$/i)?.[1]);
 if(typed){
   const options=proofStepOptions(editor.state.doc,editor.state.selection.main.head,typed.startsWith('['))
     .filter(o=>stepOptionMatches(o.label,typed))
     .map(o=>({item:{label:o.label,match:o.label,topic:'Proof steps',description:o.detail,category:'deductions'},
       from:at-typed.length,insert:o.label}));
   if(options.length)return options
 }
 if(proof&&edit.node.dataset.category==='deductions'){
   const names=nbProofNames(left,at);
   if(names.length)return names
 }
 if(proof&&/\s(?:b$|by(?:\s|$))/i.test(left)&&
    !/\bby\s+S(?:t(?:e(?:p)?)?)?$/i.test(left)){
   const hints=nbSearchHints(at);
   if(hints.length)return hints
 }
 if(!left||/\s$/.test(left))return [];
 const mode=edit.mode,inside=edit.context?.inside||nbOpener.test(left);
 const tex=left.match(/\\(?:[a-zA-Z]*|begin\{[A-Za-z*]*|end\{[A-Za-z*]*)$/)?.[0];
 const part=tex||left.match(/[\p{L}\p{N}_'′]+$/u)?.[0]||left.at(-1);
 const native=mode==='latex'||edit.node.dataset.category==='latex'||/(?:^|[^\\])\$(?:[^$\\]|\\.)*$/.test(left)&&
   (left.match(/(?<!\\)\$/g)?.length||0)%2===1;
 if(tex&&mode==='raw'||!tex&&(native||edit.field))return [];
 const line=left.slice(edit.inputFrom||0).replace(nbOpener,'').replace(nextLead,'').replace(nbStepPrefix,'');
 const opening=line.split(/\.\s+(?=[^\d]|$)/).at(-1).replace(nextLead,'').replace(nbStepPrefix,'');
 const atStart=opening===part||!opening.trim();
 const entry=edit.node.dataset.atCaret||edit.node.dataset.category;
 const command=entry==='sections'||entry==='deductions';
 const prose=entry==='comment'&&!atStart&&!inside&&mode==='auto';
 const candidates=[],taken=new Set();
 function add(item,needle,score){
   if(!needle)return;
   const from=at-needle.length;
   if(from<0)return;
   let insert=item.insert;
   if(item.infix&&from>0&&/\S/.test(left.slice(0,from))){
     // The left operand is already on the page.
     insert=insert.replace(/^(?:\(\)|\[\])\s*/,'');
     if(!raw)insert=insert.replace(/\s*\(\)$/,' ');
     const slot=insert.indexOf('[');
     item={...item,from:slot<0?insert.length:slot+1,to:slot<0?insert.length:slot+1}
   }
   if(insert.endsWith(' ')&&/^\s/.test(after))insert=insert.trimEnd();
   if(insert===needle&&!tex)return;
   const key=from+'|'+insert;
   if(taken.has(key))return;
   taken.add(key);
   candidates.push({item,from,insert,score,order:candidates.length})
 }
 const raw=mode==='raw',word=part.toLowerCase();
 const fixed=mode!=='auto'&&!edit.field;
 if(!tex&&mode!=='latex'&&!edit.field&&(mode!=='sections'||command&&!atStart)){
   for(const pin of nbPinEntries(edit,raw)){
     let needle=part;
     const head=pin.match.toLowerCase();
     if(head.includes(' ')){
       const chunk=left.slice(-head.length).toLowerCase();
       for(let k=chunk.length;k>part.length;k--){
         if(head.startsWith(chunk.slice(-k))&&!/[\p{L}\p{N}_]/u.test(left[at-k-1]||'')){needle=left.slice(-k);break}
       }
     }
     const prefix=needle.toLowerCase();
     if(!head.startsWith(prefix))continue;
     if(prose&&!pin.infix&&needle.length<2)continue;
     if(needle===pin.label&&pin.insert===needle)continue;
     add(pin,needle,(pin.match.startsWith(needle)?0:3)+(prefix===head?0:1))
   }
 }
 if(tex&&tex.length>1&&edit.context){
   for(const [name,def] of edit.context.macros)if(name.startsWith(tex)){
     const item={match:name,insert:name+'{}'.repeat(def.arity),label:name,category:'expressions',
       description:def.body,topic:'LaTeX macros in this manuscript'};
     if(def.arity)item.from=item.to=name.length+1;
     add(item,tex,-1)
   }
 }
 if(proof&&inside&&tex&&tex.length>1&&!native&&!edit.field&&leoArgumentInput()&&
    (mode==='auto'||mode==='deductions')&&left.at(-tex.length-1)!=='\\'){
   for(const label of ['\\subproof','\\qed']){
     if(!label.startsWith(tex))continue;
     add({label,match:label,insert:label==='\\qed'?label:label+' ',category:'deductions',topic:'Argument regulations',
       description:label==='\\subproof'?'Start a subargument.':'Return one level, or leave the proof at depth 1.'},tex,-1)
   }
 }
 if(proof&&inside&&atStart&&!tex&&leoArgumentInput()&&(mode==='deductions'||mode==='auto')){
   for(const role of ['assume','conclude','reason'])for(const starter of leoArgumentRules[role]){
     if(!starter.startsWith(part)||starter===part)continue;
     add({label:starter,match:starter,insert:starter+' ',category:'deductions',topic:'Argument regulations',
       description:role==='assume'?'Start an assumption.':role==='reason'?'Give a reason for a conclusion.':'Start a conclusion.'},part,2)
   }
 }
 if(!raw)for(const item of nbCompletionCatalogue()){
   const {category,match}=item;
   if(tex){
     if(/^(?:\\ar\[|\\ar@)/.test(match)&&!left.includes('\\xymatrix'))continue;
     const env=match.startsWith('\\begin{')?'\\'+match.slice(7,-1):'';
     const exact=match.startsWith(tex)||env.startsWith(tex);
     if(!exact&&!(match.toLowerCase().startsWith(word)||env.toLowerCase().startsWith(word)))continue;
     add(item,tex,match===tex?0:exact?2:6);continue
   }
   if(match.startsWith('\\'))continue;
   if(fixed&&mode!==category&&!(category==='expressions'&&command&&!atStart))continue;
   if(category==='deductions'&&!inside&&mode==='auto'&&!/^(?:Prove|The rest)/i.test(match))continue;
   if(inside&&mode==='auto'&&category==='sections'&&!/^(?:QED|Subsection|Section|End|#)/i.test(match))continue;
   let needle=part;
   const target=match.toLowerCase();
   // Prefer a multi-word continuation over replacing its final word alone.
   if(target.includes(' ')){
     const tail=left.slice(-target.length).toLowerCase();
     for(let k=tail.length;k>part.length;k--){
       if(target.startsWith(tail.slice(-k))&&!/[\p{L}\p{N}_]/u.test(left[at-k-1]||'')){needle=left.slice(-k);break}
     }
   }
   const prefix=needle.toLowerCase();
   if(!target.startsWith(prefix))continue;
   const first=opening===needle;
   if(!first&&category==='sections'&&needle===part&&part!=='#')continue;
   if(prose&&!first||!first&&category==='deductions'&&needle===part&&
      !/^(?:with|by|from|using|calling|as |for |and |or )/i.test(match))continue;
   const priority=inside?'deductions':'sections';
   let score=category===priority?3:5;
   if(!first&&category==='expressions')score=2;
   if(needle.length>part.length)score-=3;
   if(prefix===target)score-=2;
   if(!match.startsWith(needle))score++;
   if(/^Proof\.$/.test(match)&&!inside&&edit.context?.afterClaim)score-=3;
   if(/^Theorem$/i.test(match)&&edit.context?.theory)score--;
   add(item,needle,score)
 }
 return candidates.sort((a,b)=>a.score-b.score||a.order-b.order).slice(0,32)
}
class NotebookSuggestions{
 constructor(book,options){
   this.book=book;
   const box=this.box=el('div');box.id='nbSuggestions';box.hidden=true;
   const list=this.list=el('div');list.id='nbOptions';
   list.setAttribute('role','listbox');list.setAttribute('aria-label','Writing suggestions');
   this.hint=el('div','nbSuggestHelp');
   box.append(list,this.hint);document.body.append(box);
   box.onmousedown=e=>e.preventDefault();
   book.pane.addEventListener('scroll',()=>this.position(),options);
   window.addEventListener('resize',()=>this.position(),options);
   options.signal.addEventListener('abort',()=>{this.close();box.remove()})
 }
 // Avoid laying out a transient menu on top of every new glyph.
 // A keyboard command can request the current suggestions immediately.
 schedule(edit){
   this.close();
   this.waiting=edit;
   this.timer=setTimeout(()=>this.update(edit),85)
 }
 close(){
   clearTimeout(this.timer);
   this.waiting=null;
   const edit=this.active;
   if(!edit)return;
   edit.node.removeAttribute('aria-activedescendant');
   edit.node.setAttribute('aria-expanded','false');
   this.active=null;this.box.hidden=true;this.items=[]
 }
 current(){
   const edit=this.active;
   if(!edit||edit!==this.book.edit||edit.composing||document.activeElement!==edit.node||
      edit.node.textContent!==this.value||!nbSelection(edit.node).every(n=>n===this.at)){
     this.close();return false
   }
   return true
 }
 update(edit){
   this.close();
   if($('#nbSuggest').getAttribute('aria-checked')!=='true'||edit.composing||
      document.activeElement!==edit.node||edit!==this.book.edit)return;
   const [a,b]=nbSelection(edit.node);
   if(a!==b)return;
   const items=nbSuggestionsFor(edit,b);
   if(!items.length)return;
   this.items=items;this.active=edit;this.value=edit.node.textContent;this.at=b;
   this.list.replaceChildren();
   for(const [i,{item}] of items.entries()){
     const row=el('div','nbChoice');
     row.id='nbChoice'+i;row.setAttribute('role','option');
     const step=item.topic==='Proof steps'&&item.description;
     row.classList.toggle('nbStepChoice',!!step);
     const detail=step?item.description:item.pin?'Pinned':item.match.startsWith('\\')?'LaTeX':nbModes[item.category][2];
     const label=el('span','',item.label);
     row.append(label,el('small','',detail));row.title=item.description;
     row.onpointermove=e=>{if(e.pointerType==='mouse'&&(e.movementX||e.movementY))this.select(i,false)};
     row.onclick=()=>{this.select(i,false);this.accept()};
     this.list.append(row)
   }
   this.box.hidden=false;this.list.scrollTop=0;
   edit.node.setAttribute('aria-expanded','true');this.select(0);
   this.position()
 }
 select(i,scroll=true){
   if(!this.active)return;
   this.index=(i+this.items.length)%this.items.length;
   const row=this.list.children[this.index],item=this.items[this.index].item;
   for(const n of this.list.children)n.setAttribute('aria-selected',String(n===row));
   this.active.node.setAttribute('aria-activedescendant',row.id);
   this.hint.replaceChildren(el('span','',item.topic),el('kbd','','Tab'));
   if(scroll){
     if(row.offsetTop<this.list.scrollTop)this.list.scrollTop=row.offsetTop;
     if(row.offsetTop+row.offsetHeight>this.list.scrollTop+this.list.clientHeight)
       this.list.scrollTop=row.offsetTop+row.offsetHeight-this.list.clientHeight
   }
 }
 position(){
   if(!this.current())return;
   const caret=this.active.marks?.[0];if(!caret?.isConnected)return;
   const b=caret.getBoundingClientRect(),r=this.book.pane.getBoundingClientRect(),s=this.box.style;
   const top=Math.max(5,r.top),bottom=Math.min(innerHeight-5,r.bottom);
   if(b.top>bottom||b.bottom<top||b.right<r.left||b.left>r.right){this.box.hidden=true;return}
   this.box.hidden=false;
   const down=bottom-b.bottom,up=b.top-top;
   const below=down>=218||down>=up;
   this.list.style.maxHeight=Math.max(42,Math.min(181,(below?down:up)-47))+'px';
   const x=Math.min(b.left-6,r.right-this.box.offsetWidth-5,innerWidth-this.box.offsetWidth-5);
   s.left=Math.round(Math.max(5,r.left+3,x))+'px';
   s.top=Math.round(below?b.bottom+5:b.top-this.box.offsetHeight-5)+'px'
 }
 accept(){
   if(!this.current())return;
   const {item,from,insert}=this.items[this.index],edit=this.active,node=edit.node;
   let a=from+(item.from??insert.length),b=from+(item.to??insert.length);
   let right=this.at;
   if(item.pin&&/^[([]/.test(this.value.slice(right))){
     // Completing a head before existing arguments should retain them.
     const head=insert.split(/[([]/)[0];
     node.textContent=this.value.slice(0,from)+head+this.value.slice(right);a=b=from+head.length
   }else{
     const rest=this.value.slice(right);
     const suffix=insert.slice(this.at-from).trimEnd();
     if(item.marker&&rest.startsWith(')'))right++;
     else if(suffix&&rest.startsWith(suffix))right+=suffix.length;
     node.textContent=this.value.slice(0,from)+insert+this.value.slice(right)
   }
   this.close();nbSelect(node,a,b);
   if(item.match.startsWith('\\')&&item.from==null&&this.book.complete(edit))return;
   this.book.input(edit,true);
   if(item.continuation||completesLead.test(insert))this.update(edit)
 }
 keys(e){
   if(this.waiting&&['ArrowUp','ArrowDown','Tab','Escape'].includes(e.key))this.update(this.waiting);
   if(!this.current()||this.box.hidden||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return false;
   if(!['ArrowUp','ArrowDown','Escape','Tab'].includes(e.key))return false;
   e.preventDefault();e.stopPropagation();
   if(e.key==='Tab')this.accept();
   else if(e.key==='Escape')this.close();
   else this.select(this.index+(e.key==='ArrowDown'?1:-1));
   return true
 }
}
