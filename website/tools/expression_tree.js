// Drafts are private to the window. Only Apply writes to the manuscript.
const etShelves=new WeakMap();
function etIcon(name){
 const strokes={
   tree:'M9 5a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M2 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M16 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M12 8c0 4-7 2-7 7 M12 8c0 4 7 2 7 7',
   fit:'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M8 12h8m-4-4v8',
   undo:'M8 5 3 10l5 5M3 10h11a6 6 0 0 1 6 6v2',redo:'M16 5l5 5-5 5m5-5H10a6 6 0 0 0-6 6v2',
   swap:'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4',fold:'M4 4h16v16H4z M8 12h8',
   lift:'M9 4H4v16h5m6-16h5v16h-5M12 16V8m-3 3 3-3 3 3',
   clear:'M9 4h12v16H9L2 12z M12 9l6 6m0-6-6 6',save:'M5 3h14v18l-7-5-7 5z',
   minus:'M5 12h14'
 };
 if(!strokes[name])return icon(name);
 const svg=etSvg('svg',{width:18,height:18,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,
   'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'});
 svg.append(etSvg('path',{d:strokes[name]}));return svg
}
function etLibrary(target){
 const index=visualCatalogue(target.doc),g=index.at(target.line),entries=new Map();
 if(g){
   for(const [token,d] of g.all)if(d.group!==g||d.i<=target.line)
     entries.set(token,{token,category:d.group===g?'In this theory':'Inherited',
       description:[d.group.label,d.location,explanationFor(d)?.text].filter(Boolean).join(' · ')});
   for(const [token,d] of index.unpinned(g))if(d.i<=target.line&&!entries.has(token))
     entries.set(token,{token,category:'Local names',description:d.location})
 }
 return entries
}
function etNearest(root,at){
 const path=[];
 let n=root;
 for(;;){
   const i=n.children.findIndex(c=>c.from<=at&&at<c.to);
   if(i===-1)break;
   path.push(i);n=n.children[i]
 }
 return path
}
function etProblem(text,mode){
 if(!text.trim())return 'Choose a formulator or enter an expression.';
 if(text.includes('□'))return 'Fill the empty positions before applying.';
 if(/[\r\n]/.test(text))return 'Enter a single expression.';
 const stack=[],pairs={'[':']','(':')','{':'}','⟨':'⟩'};
 for(let i=0;i<text.length;i++){
   const c=text[i];
   if(mode==='latex'&&c==='\\'){i++;continue}
   if((mode==='raw'||stack.at(-1)===']')&&!/[[\]]/.test(c))continue;
   if(pairs[c])stack.push(pairs[c]);
   else if(')]}⟩'.includes(c)&&stack.pop()!==c)return 'Check the closing brackets.'
 }
 return stack.length?'Close the open brackets.':''
}
function etOpen(position){
 if(!editor||document.querySelector('#expressionTreeDialog[open]'))return;
 const book=notebook,edit=book?.edit;
 const point=Number.isInteger(position)?position:etNotebookPosition(book);
 if(book&&point==null){blink('Place the cursor in a sentence or a blank paragraph first.');return}
 if(!book&&languageMode!=='source'){blink('Choose a sentence in Notebook or Source.');return}
 const target=etTarget(point);
 if(target.readOnly&&!target.text){blink('Choose a statement, proof step or inline expression.');return}
 const saved=edit&&(document.activeElement===edit.node?nbSelection(edit.node):edit.savedSelection||nbSelection(edit.node));
 const entries=etLibrary(target),tokens=[...entries.keys()];
 if(target.leoProof&&/\p{L}{2,}/u.test(target.text)){
   // Reuse the recognised surface spelling for a slot, including optional
   // articles (“x is a group” can instantiate the pin “() is group”).
   const body=target.mask??target.text,aliases=new Set();
   leoProtectPins(body,leoReadingWords(body),nbPins(target.doc,target.line),aliases);
   tokens.push(...aliases)
 }
 const shelf=etShelves.get(active)||new Map();etShelves.set(active,shelf);
 const grouped=active.displays?.groupedConjunction===true&&target.mode!=='latex'&&!tokens.includes('[] ∧ []');
 const parse=text=>etParse(text,tokens,target.mode,grouped);
 let root=target.fresh?etSlot():target.mask&&target.mask!==target.text?
   etManuscript(parse(target.mask),target.text):parse(target.text);
 let selected=target.fresh?[]:etNearest(root,target.position);
 const undo=[],redo=[];
 let changed=false,dirty=false,drag=null,wrap=false;
 const dlg=el('dialog');dlg.id='expressionTreeDialog';dlg.setAttribute('aria-labelledby','etTitle');
 // Static controls only. All manuscript text is assigned through textContent.
 dlg.innerHTML=`
 <div class="etHeader">
  <span class="etLogo" data-icon="tree"></span><h2 id="etTitle">Expression tree</h2><span class="etContext"></span><div class="grow"></div>
  <button id="etUndo" title="Undo tree edit" data-icon="undo" disabled></button>
  <button id="etRedo" title="Redo tree edit" data-icon="redo" disabled></button><span class="etSep"></span>
  <button id="etNew" title="Start a new tree" data-icon="plus">New tree</button>
  <button id="etClose" title="Close without applying" data-icon="x"></button>
 </div>
 <div class="etMain">
  <aside class="etLibrary" aria-label="Formulator library">
   <div class="etRow"><h3>Formulators</h3><span class="grow"></span><button id="etCustom" title="Create a custom formulator" data-icon="plus">Custom</button></div>
   <label class="etFilter" data-icon="search"><input id="etSearch" type="search" aria-label="Search formulators" placeholder="Search formulators"></label>
   <div class="etCustomPanel" hidden>
    <input id="etPattern" aria-label="Formulator pattern" placeholder="Pair(,)  or  () ≤ ()">
    <div class="etHint">Use () for one input, (,) for two.</div>
    <button id="etCreate" data-icon="check">Add formulator</button>
   </div>
   <div class="etSegment"><button id="etReplace" title="Replace the selected branch">Replace</button><button id="etWrap" title="Wrap the selection in a formulator">Wrap</button></div>
   <div class="etList"></div>
  </aside>
  <div class="etSide">
   <div class="etBoard" aria-label="Expression graph">
    <div class="etLegend etFloat"><span data-tint="logic">Logic</span><span data-tint="call">Formulator</span><span data-tint="atom">Name</span></div>
    <span class="etStats etFloat"></span>
    <div class="etZoom etFloat">
     <button id="etMinus" title="Zoom out" data-icon="minus"></button>
     <button id="etScale" title="Actual size">100%</button>
     <button id="etPlus" title="Zoom in" data-icon="plus"></button><span class="etSep"></span>
     <button id="etFit" title="Fit tree to window" data-icon="fit"></button>
    </div>
    <button id="etExpand" class="etFloat" data-icon="tree" hidden>Expand all</button>
    <button id="etLibrary" class="etFloat" data-icon="book-open">Formulators</button>
   </div>
   <div class="etEdit">
    <label class="etNodeInfo" for="etValue"><span class="etType" id="etType">Selected node</span>
      <span class="etEntry"><input id="etValue" aria-label="Edit selected expression" placeholder="Enter a name or expression">
      <button id="etSet" data-icon="check" title="Update the selected branch"></button></span>
    </label>
    <div class="etActions">
     <button id="etSwap" title="Swap the two inputs" data-icon="swap"></button>
     <button id="etLift" title="Replace the parent with this branch" data-icon="lift"></button>
     <button id="etFold" title="Collapse this branch" data-icon="fold"></button>
     <button id="etSave" title="Keep this branch in the library for this session" data-icon="save"></button>
     <button id="etClear" title="Clear this position" data-icon="clear"></button>
    </div>
   </div>
  </div>
 </div>
 <div class="etFooter">
  <div class="etSummary"><div class="etRow"><span class="etType">Expression preview</span><span class="etStatus" role="status"></span></div>
   <div id="etPreview" aria-label="Expression preview"></div></div>
  <button id="etCancel">Cancel</button><button id="etApply" data-icon="check">Apply changes</button>
 </div>`;
 const q=s=>dlg.querySelector(s);
 for(const b of dlg.querySelectorAll('[data-icon]')){
   b.prepend(etIcon(b.dataset.icon));if(b.title)b.setAttribute('aria-label',b.title)
 }
 for(const input of dlg.querySelectorAll('input')){input.spellcheck=false;input.autocomplete='off'}
 q('.etContext').textContent=target.caption;
 const board=q('.etBoard'),value=q('#etValue'),list=q('.etList'),preview=q('#etPreview'),search=q('#etSearch');
 const status=q('.etStatus'),apply=q('#etApply'),custom=q('.etCustomPanel'),pattern=q('#etPattern');
 const has=path=>{
   let n=root;
   for(const k of path){if(!n.children[k])return false;n=n.children[k]}
   return true
 };
 const graph=new ExpressionGraph(board,{
   scale:number=>q('#etScale').textContent=number+'%',
   pick:(path,closed)=>{
     if(!commit()||!has(path))return;
     if(closed){graph.folded.delete(path.join('.'));draw()}
     pick(path)
   },
   edit:path=>{if(has(path)){pick(path);value.focus();value.select()}},
   clear:path=>replace(etSlot(),path,false),
   drag:(e,path)=>{drag={path};e.dataTransfer.setData('text/plain',etText(etAt(root,path)));e.dataTransfer.effectAllowed='copy'},
   drop:(e,path)=>{
     if(drag?.path&&has(drag.path))insert(etAt(root,drag.path),path,e.shiftKey);
     else if(drag?.node)insert(drag.node,path,e.shiftKey);
     else{
       const s=e.dataTransfer.getData('text/plain').trim();
       if(s&&!etProblem(s,target.mode))insert(parse(s),path,false)
     }
     drag=null
   }
 });
 dlg.ondragend=()=>{drag=null};
 function notice(message,error=false){
   status.textContent=message;status.title=message;status.classList.toggle('etError',error)
 }
 function showPreview(n,updated){
   const text=etText(root),part=updated??text.slice(n.from,n.to);
   const projected=text.slice(0,n.from)+part+text.slice(n.to);
   const printed=etBulletReading(projected)?.text??projected;
   const clean=s=>printed===projected?s:s.replace(/\s+/g,' ');
   const end=n.from+part.length;
   preview.replaceChildren(document.createTextNode(clean(printed.slice(0,n.from))),
     el('mark','',clean(printed.slice(n.from,end))),document.createTextNode(clean(printed.slice(end))));
   const count=(projected.match(/□/g)||[]).length;
   const error=etProblem(projected,target.mode);
   notice(target.readOnly?'Read only':count?count+(count===1?' empty position':' empty positions'):error,!!error&&!count);
   apply.disabled=!!error||target.readOnly||!dirty&&projected===target.text;
 }
 function pick(path){
   selected=path;graph.select(path);
   const n=etAt(root,path),empty=n.kind==='slot';
   const kind=empty?'Empty position':({logic:'Connective',atom:'Name',call:'Formulator',list:'List',raw:'[ADA] expression'})[n.kind]||'Expression';
   q('#etType').textContent=kind+(path.length?' · input '+(path.at(-1)+1):' · root');
   value.value=empty?'':etDisplay(etText(n));dirty=false;q('#etSet').disabled=true;
   q('#etSwap').disabled=n.children.length!==2||['∀','∃','Let','∄'].includes(n.label);
   q('#etLift').disabled=!path.length;q('#etClear').disabled=q('#etSave').disabled=empty;
   const fold=q('#etFold');fold.disabled=!n.children.length;
   fold.title=graph.folded.has(path.join('.'))?'Expand this branch':'Collapse this branch';
   fold.setAttribute('aria-label',fold.title);
   showPreview(n);
   for(const b of list.querySelectorAll('[data-token]'))
     b.classList.toggle('etMatch',b.dataset.token===(n.token||n.label))
 }
 function draw(reset=false){
   graph.draw(root,selected,reset);
   let count=0,levels=0;
   etWalk(root,(n,path)=>{count++;levels=Math.max(levels,path.length+1)});
   q('.etStats').textContent=count+(count===1?' node':' nodes')+' · '+levels+(levels===1?' level':' levels');
   q('#etExpand').hidden=graph.layout.nodes.size===count;
   q('#etUndo').disabled=!undo.length;q('#etRedo').disabled=!redo.length;
   pick(selected)
 }
 function state(){return {root,selected}}
 function change(tree,path,reset=false){
   let count=0,depth=0;
   etWalk(tree,(n,p)=>{count++;depth=Math.max(depth,p.length)});
   if(count>5000||depth>80){notice('This tree is too large to edit here.',true);return}
   undo.push(state());if(undo.length>80)undo.shift();redo.length=0;
   root=tree;selected=path;
   draw(reset)
 }
 function history(stack,other){
   if(!stack.length)return;
   other.push(state());({root,selected}=stack.pop());draw(true)
 }
 function replace(node,path,advance=true){
   const next=etInsert(root,path,node),offset=etAt(next,path).from;
   let first,following;
   etWalk(next,(n,p)=>{
     if(n.kind!=='slot')return;
     first??=p;
     if(n.from>=offset)following??=p
   });
   const cursor=advance?(following||first||path):path;
   change(next,cursor)
 }
 function commit(){
   if(!dirty)return true;
   const input=value.value.trim();
   if(input===etDisplay(etText(etAt(root,selected)))){pick(selected);return true}
   const issue=input&&etProblem(input.replaceAll('□','x'),target.mode);
   if(issue){notice(issue,true);value.focus();return false}
   replace(input?parse(input):etSlot(),selected,false);
   return !dirty
 }
 function insert(node,path,shift){
   if(!commit()||!has(path))return;
   const old=etAt(root,path);
   if((wrap||shift)&&old.kind!=='slot'){
     let first;
     etWalk(node,(n,p)=>{if(n.kind==='slot')first??=p});
     if(!first){notice('Choose a formulator with an empty position to wrap this branch.',true);return}
     node=etInsert(node,first,old)
   }
   replace(node,path);dlg.classList.remove('etDrawer');
   if(etAt(root,selected).kind==='slot')setMode(false)
 }
 function setMode(v){
   wrap=v;q('#etReplace').setAttribute('aria-pressed',String(!v));q('#etWrap').setAttribute('aria-pressed',String(v))
 }
 function addShelf(name,node){
   shelf.set(name,etPosition(node));search.value='';renderShelf();list.scrollTop=0
 }
 function toggleCustom(show){
   custom.hidden=!show;q('#etCustom').setAttribute('aria-expanded',String(show));
   if(show)pattern.focus()
 }
 function createForm(){
   const name=pattern.value.trim(),token=renameToken(name);
   if(!token||displayArgs(token)>48||name.length>180){pattern.setCustomValidity('Enter a formulator such as Pair(,) or () ≤ ().');pattern.reportValidity();return}
   if(!tokens.includes(token))tokens.push(token);
   addShelf(spelling(token),etForm(token));pattern.value='';toggleCustom(false);
   notice('Added to this session. Select it to insert.')
 }
 const logic=[
   ...(grouped?[['∧','Grouped conjunction','[] ∧ []'],['and','List components',null]]:[['∧','and','[] ∧ []']]),
   ['∨','or','[] ∨ []'],['¬','not','¬[]'],['⇒','implies','[] ⇒ []'],
   ['⇔','iff','[] ⇔ []'],['∀','for any','∀[][]'],['∃','there exists','∃[][]'],[',','list',null]
 ];
 const vocab=new Map();
 etWalk(root,n=>{
   if(!['call','atom'].includes(n.kind))return;
   const token=n.token||renameToken(n.label);
   if(token&&token!=='□')vocab.set(token,{...entries.get(token),token,category:'In this expression'})
 });
 const items=[...vocab.values(),...[...entries.values()].filter(d=>!vocab.has(d.token)&&
   !(d.category==='Local names'&&/^(?:citation|assume|conclude|that|arbitrary|keeping|taking)$/i.test(d.token)))];
 function renderShelf(){
   list.replaceChildren();
   const query=search.value.trim().toLowerCase(),matches=s=>s.toLowerCase().includes(query);
   function add(group,label,node,tip,token){
     const b=el('button','etForm');b.type='button';b.draggable=true;
     b.title=tip||label;b.setAttribute('aria-label','Insert '+label);
     if(token)b.dataset.token=token;
     b.dataset.tint=etTint(node);
     b.append(el('span','etName',label));
     if(!group.classList.contains('etLogic')){
       const count=node.children.length;
       b.append(el('span','etArity',count?count+(count===1?' input':' inputs'):'name'))
     }
     b.onclick=e=>insert(node,selected,e.shiftKey);
     b.ondragstart=e=>{drag={node};e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('text/plain',etText(node))};
     group.append(b)
   }
   function section(name,fill,cls=''){
     const group=el('div','etGroup '+cls);fill(group);
     if(group.childElementCount)list.append(el('h4','etType',name),group)
   }
   section('My branches',g=>{for(const [name,n] of shelf)if(matches(name))add(g,name,n,'Saved for this session')});
   section('Logic',g=>{
     for(const [glyph,name,token] of logic)if(matches(glyph+' '+name))
       add(g,glyph,token?etForm(token):parse(glyph==='and'?'□ and □':'□, □'),name,glyph)
   },'etLogic');
   for(const category of ['In this expression','In this theory','Inherited','Local names']){
     const found=items.filter(d=>d.category===category&&matches(spelling(d.token)+' '+(d.description||'')));
     section(category,g=>{
       let at=0;
       function more(){
         for(const {token,description} of found.slice(at,at+75))add(g,spelling(token),etForm(token),description,token);
         at+=75;
         if(at<found.length){
           const next=el('button','etMoreForms','Show more');next.onclick=()=>{next.remove();more()};g.append(next)
         }
       }
       more()
     })
   }
   if(!list.childElementCount)list.append(el('div','etHint','No matches. Use Custom to add a formulator.'))
 }
 q('#etUndo').onclick=()=>history(undo,redo);
 q('#etRedo').onclick=()=>history(redo,undo);
 q('#etNew').onclick=()=>{setMode(false);change(etSlot(),[],true);value.focus()};
 q('#etCancel').onclick=q('#etClose').onclick=()=>dlg.close();
 q('#etLibrary').onclick=()=>dlg.classList.toggle('etDrawer');
 q('#etMinus').onclick=()=>graph.zoom(.8);q('#etPlus').onclick=()=>graph.zoom(1.25);
 q('#etFit').onclick=()=>graph.fit();q('#etScale').onclick=()=>graph.zoom(1/graph.scale);
 q('#etExpand').onclick=()=>{graph.folded.clear();draw();graph.fit()};
 q('#etSet').onclick=commit;
 q('#etCustom').onclick=()=>toggleCustom(custom.hidden);
 q('#etCreate').onclick=createForm;
 pattern.oninput=()=>pattern.setCustomValidity('');
 pattern.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();createForm()}};
 q('#etWrap').onclick=()=>setMode(true);q('#etReplace').onclick=()=>setMode(false);
 search.oninput=renderShelf;
 search.onkeydown=e=>{if(e.key==='Enter')q('.etForm')?.click()};
 value.oninput=()=>{
   dirty=true;q('#etSet').disabled=false;showPreview(etAt(root,selected),value.value.trim()||'□')
 };
 value.onkeydown=e=>{
   if(e.key==='Enter'&&!e.isComposing){
     e.preventDefault();
     if(commit()){value.focus();value.select()}
   }
 };
 q('#etSwap').onclick=()=>{
   if(!commit())return;
   const n=etAt(root,selected);
   if(n.children.length===2)replace({...n,children:[n.children[1],n.children[0]]},selected,false)
 };
 q('#etLift').onclick=()=>{
   if(commit()&&selected.length)replace(etAt(root,selected),selected.slice(0,-1),false)
 };
 q('#etFold').onclick=()=>{
   if(!commit())return;
   const key=selected.join('.');
   if(graph.folded.has(key))graph.folded.delete(key);else graph.folded.add(key);
   draw()
 };
 q('#etSave').onclick=()=>{
   if(!commit())return;
   const n=etAt(root,selected);
   if(n.kind==='slot')return;
   addShelf(etDisplay(etText(n)),n);notice('Branch saved for this session.')
 };
 q('#etClear').onclick=()=>{replace(etSlot(),selected,false);value.focus()};
 apply.onclick=()=>{
   if(!commit())return;
   const text=etText(root),problem=etProblem(text,target.mode)||etApply(target,text);
   if(problem){notice(problem,true);return}
   changed=text!==target.text;dlg.close()
 };
 dlg.onkeydown=e=>{
   e.stopPropagation();
   if(e.key==='Escape'&&dlg.classList.contains('etDrawer')){e.preventDefault();dlg.classList.remove('etDrawer');return}
   if(!(e.metaKey||e.ctrlKey))return;
   if(e.key==='Enter'){e.preventDefault();apply.click()}
   if(e.key.toLowerCase()==='z'&&(!e.target.matches('input')||e.target===value&&!dirty)){
     e.preventDefault();q(e.shiftKey?'#etRedo':'#etUndo').click()
   }
 };
 dlg.onclose=()=>{
   graph.resize.disconnect();dlg.remove();
   if(book)book.inspecting=false;
   if(changed||target.owner!==active||notebook!==book||editor.state.doc!==target.doc)return;
   if(!book){editor.focus();return}
   if(book.edit!==edit||!edit.node.isConnected)return;
   edit.node.focus({preventScroll:true});nbSelect(edit.node,...saved);book.paint()
 };
 if(book){book.suggestions.close();book.inspecting=true}
 setMode(false);renderShelf();
 document.body.append(dlg);dlg.showModal();draw(true);
 if(target.fresh)value.focus();else graph.layout.nodes.get(selected.join('.'))?.el.focus({preventScroll:true})
}

// The first press can reflow rendered mathematics and replace the hit
// element. Keep its physical position until the second press is released.
function etGestures(){
 let first,pending;
 // Record the opening before a first click can reveal the Source command
 // or move a paragraph. Only filled squares open an argument.
 function proofAt(e){
   if(!leoArgumentInput())return;
   if(notebook){
     const hit=e.target.closest('.nbHit[data-line]');
     if(!hit)return;
     const i=Number(hit.dataset.line)-1;
     let ordinal=0;
     // A long physical paragraph can continue on another sheet. Count
     // openings across all its fragments, excluding the outer proof.
     for(const region of notebook.places.get(i)||[]){
       for(const mark of region.element.querySelectorAll('.nbProofStart,.nbDepthOpen')){
         const n=mark.classList.contains('nbProofStart')?-1:ordinal++;
         if(region.hit!==hit)continue;
         const box=mark.getBoundingClientRect();
         if(e.clientX>=box.left-1&&e.clientX<=box.right+1&&
            e.clientY>=box.top-1&&e.clientY<=box.bottom+1)return [i,n]
       }
     }
   }else if(languageMode==='source'){
     const mark=e.target.closest('#editor .leoSourceStart,#editor .argumentShift[data-direction="open"]');
     if(!mark)return;
     const doc=editor.state.doc,pos=editor.posAtDOM(mark),i=doc.lineAt(pos).number-1;
     if(mark.classList.contains('leoSourceStart'))return [i,-1];
     const opens=structure(doc).rows[i].argumentMarkers?.filter(m=>m.kind==='open');
     const ordinal=opens?.findIndex(m=>m.from<=pos&&pos<m.to);
     if(ordinal>=0)return [i,ordinal]
   }
 }
 function inspect(target){
   if(target.proof)openLeoFitch(...target.proof);
   else etOpen(target.pos)
 }
 function place(e){
   if(!editor||dialog.open||e.button||e.shiftKey||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('#expressionTreeDialog[open]'))return;
   if(notebook){
     const hit=e.target.closest('.nbHit[data-line]');
     if(!hit)return;
     const key=Number(hit.dataset.line)-1;
     if(notebook.edit?.key!==key||e.type==='dblclick'){
       const r=notebook.places.get(key)?.find(region=>region.hit===hit)||notebook.places.get(key)?.[0];
       if(!r)return;
       notebook.point(r,{clientX:e.clientX,clientY:e.clientY,detail:1})
     }
     return etNotebookPosition(notebook)
   }
   if(languageMode==='source'&&e.target.closest('#editor .cm-content')){
     const point=displayPoint(e);
     if(point?.pos!=null){
       const added=point.glyph?.at??0;
       return point.pos+Math.min(point.length,Math.max(0,added))
     }
     return editor.posAtCoords({x:e.clientX,y:e.clientY})
   }
 }
 window.addEventListener('pointerdown',e=>{
   const last=first;first=null;
   if(e.button||e.altKey||e.shiftKey||e.ctrlKey||e.metaKey||!editor||e.target.closest('dialog,input,textarea')||!e.target.closest('.nbHit[data-line],#editor .cm-content'))return;
   if(last&&last.doc===editor.state.doc&&last.book===notebook&&performance.now()-last.time<440&&
      Math.hypot(last.x-e.clientX,last.y-e.clientY)<5){
     e.preventDefault();e.stopImmediatePropagation();
     const release=ev=>{
       window.removeEventListener('pointerup',release,true);window.removeEventListener('pointercancel',release,true);
       if(ev.type==='pointerup'&&editor.state.doc===last.doc&&Math.hypot(last.x-ev.clientX,last.y-ev.clientY)<8){
         // A native dblclick can follow the paired pointer events. Open
         // just once, even if the first click replaced the hit element.
         pending=last;
         setTimeout(()=>{
           if(pending!==last)return;
           pending=null;
           if(editor.state.doc===last.doc&&notebook===last.book)inspect(last)
         },0)
       }
     };
     window.addEventListener('pointerup',release,true);window.addEventListener('pointercancel',release,true);
     return
   }
   const init={time:performance.now(),doc:editor.state.doc,book:notebook,x:e.clientX,y:e.clientY,proof:proofAt(e)};
   if(init.proof){first=init;return}
   // Notebook.point sets the exact selection on pointerdown.
   if(notebook)window.addEventListener('pointerdown',event=>{
     if(event===e&&notebook===init.book&&notebook.edit&&!notebook.edit.field)
       first={...init,pos:etNotebookPosition(notebook)}
   },{once:true});
   else{
     const pos=place(e);
     if(Number.isInteger(pos))first={...init,pos}
   }
 },true);
 window.addEventListener('dblclick',e=>{
   if(!editor||dialog.open||e.button||e.shiftKey||e.metaKey||e.ctrlKey||e.altKey||e.target.closest('dialog'))return;
   const target=pending||{proof:proofAt(e)};
   if(!target.proof&&!Number.isInteger(target.pos))target.pos=place(e);
   if(!target.proof&&!Number.isInteger(target.pos))return;
   e.preventDefault();e.stopImmediatePropagation();first=pending=null;inspect(target)
 },true)
}
etGestures();
