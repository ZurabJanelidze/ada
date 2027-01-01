// Browsing the vocabulary and zooming are local reading preferences.
// Neither operation changes a CodeMirror document, its display settings or the PDF.
let manuscriptZoom,commandReference;
function manuscriptAids(){
 const footer=$('footer');
 manuscriptZoom=createManuscriptZoom(footer);
 commandReference=createCommandReference(footer);
 return commandReference
}

function createManuscriptZoom(footer){
 const stops=[.4,.5,.6,.7,.8,.9,1,1.1,1.25,1.4,1.5,1.75,2,2.25,2.5,2.75,3];
 const views={source:'Source',ada:'[ADA]',python:'Python',notebook:'Notebook',latex:'LaTeX'};
 const sizes={source:'1',ada:'1',python:'1',notebook:'auto',latex:'1'};
 const key='ada-editor-view-zoom';
 try{
   const previous=JSON.parse(localStorage.getItem(key));
   for(const k of Object.keys(sizes)){
     const v=previous?.[k]??(k==='notebook'?previous?.notebood:null);
     if(stops.includes(Number(v)))sizes[k]=String(Number(v));
     else if(k==='notebook'&&v==='fit')sizes[k]=v
   }
 }catch{}
 const controls=el('div');controls.id='viewZoom';
 controls.setAttribute('role','group');controls.setAttribute('aria-label','Zoom');
 function control(id,sign,desc,direction){
   const b=button(null,sign,()=>step(direction));
   b.id=id;b.title=desc;b.setAttribute('aria-label',desc);
   // Keep the Notebook paragraph and its caret live during button clicks.
   b.onmousedown=e=>e.preventDefault();
   return b
 }
 const minus=control('zoomOut','minus','Zoom out',-1),plus=control('zoomIn','plus','Zoom in',1);
 const picker=el('select');picker.id='nbZoom';
 picker.onchange=()=>change(picker.value);
 const current=()=>languageMode==='notebook'?notebook?.scale||1:Number(sizes[languageMode]);
 controls.append(minus,picker,plus);footer.append(controls);
 function step(dir){
   const value=current();
   const next=dir>0?stops.find(x=>x>value+1e-6):stops.findLast(x=>x<value-1e-6);
   if(next)change(String(next))
 }
 function limits(scale){
   minus.disabled=scale<=stops[0]+1e-6;plus.disabled=scale>=stops.at(-1)-1e-6;
   picker.title=views[languageMode]+' zoom · '+Math.round(scale*100)+'%'
 }
 function apply(){
   const n=Number(sizes[languageMode]);
   $('#source').style.setProperty('--view-zoom',String(n||1));
   if(languageMode==='notebook')notebook?.resize();
   else if(languageMode==='latex')latexView?.code.requestMeasure();
   else if(languageMode==='source')editor?.requestMeasure();
   limits(current())
 }
 function sync(){
   picker.replaceChildren();
   if(languageMode==='notebook'){
     picker.add(new Option('Auto','auto'));
     picker.add(new Option('Fit width','fit'))
   }
   for(const n of stops)picker.add(new Option(Math.round(n*100)+'%',String(n)));
   picker.value=sizes[languageMode];picker.setAttribute('aria-label',views[languageMode]+' zoom');
   apply()
 }
 function change(value){
   if(value===sizes[languageMode])return;
   const pane=$('#languageView');
   const within=languageMode==='ada'||languageMode==='python';
   const top=within?pane.scrollTop/Math.max(1,pane.scrollHeight):0;
   sizes[languageMode]=value;picker.value=value;
   try{localStorage.setItem(key,JSON.stringify(sizes))}catch{}
   apply();
   if(within)pane.scrollTop=top*pane.scrollHeight
 }
 sync();
 return {sync,limits}
}

// Enumerate the very same names as the symbol completer. Backslash commands
// are case-sensitive even though searching this index is case-insensitive.
function mathReference(){
 const categories=new Map();
 for(const [group,glyphs] of Object.entries(groups))
   for(const glyph of glyphs.split(' '))categories.set(glyph,(categories.get(glyph)||'')+' '+group);
 const entries=[];
 for(const [name,glyph] of symEntries){
   const code='\\'+name;
   const meaning=name==='qed'?'This inserts the mark alone. Write QED. to finish a proof.':
     'In Notebook finish the command with a space. In Source press Space or Tab. Upper and lower case can produce different symbols.';
   entries.push([code+'   '+glyph,'Expands to '+glyph+'. '+meaning,code,'symbol unicode latex '+(categories.get(glyph)||'')])
 }
 entries.sort(([a],[b])=>a.localeCompare(b,'en'));
 const describe={mathbb:'double-struck',mathcal:'script',mathfrak:'Fraktur',mathbf:'bold',mathit:'italic',
   mathsf:'sans serif',mathtt:'monospace',subscript:'subscript',superscript:'superscript'};
 const styles=[];
 for(const name of [...Object.keys(math.styles),...Object.keys(math.accents)]){
   const accent=Object.hasOwn(math.accents,name),sub=['sub','subscript','_'].includes(name),sup=['sup','superscript','^'].includes(name);
   const sample=accent?'v':sub?'12':sup?'2':'AB',code='\\'+name+'{'+sample+'}';
   const kind=accent?'accent':describe[name]||(sub?'subscript':'superscript');
   const hint=accent?'Use a single character between the braces.':'Each character in the braces needs a corresponding Unicode form.';
   styles.push(['\\'+name+'{…}   '+math.expand(code),(accent?'In Source, place an accent on a letter. ':'In Source, type '+kind+' characters. ')+hint+' Press Space or Tab after the closing brace.',code,'latex style unicode '+kind])
 }
 return [{title:'Letter styles and accents',items:styles},{title:'Symbol shortcuts',items:entries}]
}

// Follow the selected theory. The catalogue resolves repeated spellings,
// inheritance and reservations before we make the searchable examples.
function formulatorReference(index,scope){
 const items=[];
 for(const d of referencePins(index,scope).values()){
   const token=d.token,meaning=explanationFor(d),arity=displayArgs(token);
   const use=meaning?.samples?.length===arity?meaning.samples:displaySamples(token);
   const sample=displayExample(token,use);
   const where=(scope===d.group?'':'Inherited · ')+d.group.label+' · '+d.location;
   const what=arity?'Takes '+arity+(arity===1?' input.':' inputs.'):'Takes no inputs.';
   items.push([spelling(token),[where,meaning?.text,what].filter(Boolean).join('\n'),sample,'formulator '+displayName(token)])
 }
 return items
}

function createCommandReference(footer){
 const pane=el('aside','pane'),head=el('div','crHead'),title=el('h2','','Command reference');
 pane.id='commandReference';pane.hidden=true;title.id='crTitle';pane.setAttribute('aria-labelledby',title.id);
 const close=button(null,'x',()=>setOpen(false),'ic');
 close.id='closeReference';close.title='Close command reference';close.setAttribute('aria-label',close.title);
 head.append(icon('book-open'),title,close);
 const filters=el('div','crFilters'),search=el('input'),field=el('div','crSearch');
 search.type='search';search.placeholder='Search a phrase, symbol or meaning';search.id='commandQuery';
 search.spellcheck=false;search.autocomplete='off';search.setAttribute('aria-label','Search commands');
 const clear=button(null,'x',()=>{search.value='';filter();search.focus()},'ic');
 clear.id='clearCommandQuery';clear.title='Clear search';clear.setAttribute('aria-label',clear.title);clear.hidden=true;
 field.append(icon('search'),search,clear);
 const type=el('select');type.id='commandCategory';type.setAttribute('aria-label','Command category');
 const topic=el('select');topic.id='commandTopic';topic.setAttribute('aria-label','Command topic');topic.hidden=true;
 const count=el('span','crCount');count.setAttribute('role','status');count.setAttribute('aria-atomic','true');
 const row=el('div','crSelection');row.append(type,count);filters.append(field,row,topic);
 const results=el('div','scroll');results.id='commandResults';
 const empty=el('div','crEmpty'),emptyTitle=el('strong'),emptyHint=el('p');
 const reset=button('Show all commands',null,()=>{search.value='';type.value='';syncTopics();filter();search.focus()});
 empty.append(emptyTitle,emptyHint,reset);
 pane.append(head,filters,results);$('#workspace').append(pane);

 function trigger(id,label){
   const b=button(label,'book-open',()=>setOpen(pane.hidden));
   b.id=id;b.setAttribute('aria-controls',pane.id);b.setAttribute('aria-expanded','false');
   b.title='Search commands, proof phrases and symbols';
   return b
 }
 const toggle=trigger('showCommands','Commands'),view=trigger('viewCommands','Command reference'),help=trigger('helpCommands','Command reference');
 footer.append(toggle);
 let sections=[],dynamic,legacy,timer,leo;
 function setOpen(open,category=notebook?.referenceCategory||null){
   pane.hidden=!open;
   for(const b of [toggle,view,help])b.setAttribute('aria-expanded',String(open));
   if(open){
     if(!sections.length)build();
     if(category!==null)filterCategory(category);
     refreshFormulators();
     search.focus({preventScroll:true});search.select()
   }else toggle.focus({preventScroll:true});
   editor?.requestMeasure()
 }
 pane.onkeydown=e=>{
   if(e.key==='Escape'){
     e.preventDefault();e.stopPropagation();
     if(search.value){search.value='';filter();search.focus()}
     else setOpen(false)
   }else if(e.target===search&&(e.key==='ArrowDown'||e.key==='Enter')){
     const first=results.querySelector('section:not([hidden]) details:not([hidden]) summary');
     if(first){e.preventDefault();first.focus();if(e.key==='Enter')first.parentElement.open=true}
   }
 };
 search.oninput=topic.onchange=()=>filter();
 type.onchange=()=>{syncTopics();filter()};
 function syncTopics(){
   const section=sections.find(s=>s.title===type.value);
   topic.replaceChildren(new Option('All topics',''));
   topic.hidden=!section||section===legacy;
   if(topic.hidden)return;
   for(const group of section.groups)topic.add(new Option(group.title,group.title))
 }
 function filterCategory(title){
   if(pane.hidden||type.value===title)return;
   type.value=title;search.value='';syncTopics();filter()
 }
 function chooseCategory(title){setOpen(true,title)}
 pane.addEventListener('focusin',()=>refreshFormulators());
 function terms(text){
   return text.toLowerCase().replace(/(?:…|\.{3})/g,' ').trim().replace(/\s+/g,' ')
 }
 function entry([label,explanation,sample,extra=''],section){
   const node=el('details','crEntry'),summary=el('summary'),name=el('span','',label);
   summary.append(name,icon('chevron-down'));node.append(summary);
   const plain=terms(label).replace(/([a-z])\.$/,'$1');
   const literal=label.toLowerCase();
   // Index each expansion by its command name and glyph. Repeated directions
   // about pressing Space must not swamp searches for manuscript wording.
   const words=terms([label,extra,section.title,section.title==='Symbol shortcuts'?'':explanation,sample].join(' '));
   // Defer building hundreds of examples and copy controls until requested.
   node.ontoggle=()=>{
     if(!node.open||node.childElementCount>1)return;
     const body=el('div','crBody');
     body.append(el('p','',explanation));
     if(sample){
       const example=el('div','crExample'),copy=button(null,'copy',()=>copySourceProof(sample,'Copy example'),'ic');
       copy.title='Copy example';copy.setAttribute('aria-label','Copy example for '+label);
       // Show the manual baselines while copying the single numbered row.
       example.append(el('code','',sample.replaceAll('\u200a','\n')),copy);body.append(example)
     }
     node.append(body)
   };
   return {node,plain,words,literal}
 }
 function addSection(title,topics){
   const node=el('section','crSection'),heading=el('h3'),total=el('span','crTotal');
   heading.append(el('span','',title),total);node.append(heading);
   const groups=topics.map(data=>{
     const box=el('div','crTopic'),group={node:box,title:data.title};
     if(title!==data.title)box.append(el('h4','',data.title));
     group.rows=data.items.map(item=>entry(item,group));
     for(const r of group.rows)box.append(r.node);
     node.append(box);
     return group
   });
   type.add(new Option(title,title));
   return {node,title,total,groups}
 }
 function build(){
   leo=leoArgumentInput();
   type.replaceChildren(new Option('All categories',''));
   const manuscript=addSection('Sections',commandManuscript);
   const math=addSection('Expressions',[{title:'Pinned formulators',items:[]},...commandMath,...mathReference()]);
   dynamic=math.groups[0];
   const argumentsGroup=addSection('Arguments',leo?[argumentHelp(),...leoCatalogueHelp(),...commandProof]:commandProof);
   legacy=addSection(commandLegacy.title,[commandLegacy]);
   sections=[manuscript,math,argumentsGroup,legacy];
   results.replaceChildren(...sections.map(g=>g.node),empty);
   filter()
 }
 function refreshFormulators(){
   if(pane.hidden||!editor||!dynamic)return;
   if(leo!==leoArgumentInput()){
     const previous=type.value;
     build();type.value=previous;syncTopics();filter()
   }
   const {doc,selection}=editor.state,index=visualCatalogue(doc);
   const line=doc.lineAt(selection.main.head).number-1;
   const scope=index.at(line)||index.list[0],verdicts=editor.state.field(theoremBadges).verdicts;
   if(dynamic.scope===scope&&dynamic.verdicts===verdicts)return;
   dynamic.scope=scope;dynamic.verdicts=verdicts;
   const data=formulatorReference(index,scope),signature=JSON.stringify(data);
   if(dynamic.signature===signature)return;
   dynamic.signature=signature;
   for(const r of dynamic.rows)r.node.remove();
   dynamic.rows=data.map(item=>entry(item,dynamic));
   for(const r of dynamic.rows)dynamic.node.append(r.node);
   filter(true)
 }
 function changed(update){
   if(pane.hidden)return;
   if(update&&!update.docChanged&&!update.selectionSet&&
      update.startState.field(theoremBadges)===update.state.field(theoremBadges)&&
      !update.transactions.some(t=>t.effects.some(e=>e.is(visualRefresh))))return;
   clearTimeout(timer);
   timer=setTimeout(refreshFormulators,update?.docChanged?500:100)
 }
 function filter(keep=false){
   const raw=search.value.trim().toLowerCase();
   const query=(terms(raw)||raw).replace(/([a-z])\.$/,'$1'),parts=query.split(' ');
   clear.hidden=!raw;
   results.classList.toggle('crFiltered',!!type.value);
   results.classList.toggle('crFocused',!!topic.value);
   // An exact phrase, a short word such as “if”, or an address mark such as
   // @ should find its own entries before appearing in another example.
   const eligible=sections.filter(s=>!type.value||s.title===type.value)
     .flatMap(s=>s.groups).filter(g=>!topic.value||g.title===topic.value);
   const shortWord=/^[a-z]{1,2}$/.test(query);
   const labelOnly=query&&eligible.some(g=>g.rows.some(r=>r.plain===query||
     (shortWord?r.plain.split(/[^a-z]+/).includes(query):query.length<=2&&r.literal.includes(query))));
   function rank(r){
     if(!query||r.plain===query)return 0;
     if(r.plain.startsWith(query)||r.literal.startsWith(query))return 1;
     if(shortWord&&labelOnly)return r.plain.split(/[^a-z]+/).includes(query)?2:4;
     if(r.plain.includes(query)||r.literal.includes(query))return 2;
     if(!labelOnly&&parts.every(p=>r.words.includes(p)))return 3;
     return 4
   }
   // Keep keyboard navigation and the visual order identical. Only move
   // visible entries whose order actually changes.
   function order(parent,children,after=null){
     let prev=after;
     for(const item of children.sort((a,b)=>a.score-b.score)){
       const next=prev?prev.nextElementSibling:parent.firstElementChild;
       if(next!==item.node)parent.insertBefore(item.node,next);
       prev=item.node
     }
   }
   let matches=0;
   const visible=[];
   for(const section of sections){
     const groups=[];
     let subtotal=0;
     section.score=4;
     for(const group of section.groups){
       const selected=eligible.includes(group),rows=[];
       group.score=4;
       for(const r of group.rows){
         r.score=selected?rank(r):4;
         const show=r.score<4;
         if(r.node.hidden===show)r.node.hidden=!show;
         if(show){rows.push(r);group.score=Math.min(group.score,r.score)}
       }
       group.node.hidden=!rows.length;
       if(!rows.length)continue;
       order(group.node,rows,group.node.querySelector('h4'));
       groups.push(group);
       section.score=Math.min(section.score,group.score);
       subtotal+=rows.length
     }
     section.node.hidden=!subtotal;
     if(!subtotal)continue;
     order(section.node,groups,section.node.firstElementChild);
     section.total.textContent=String(subtotal);matches+=subtotal;
     // Keep compatibility spellings last, including in a search.
     if(section===legacy)section.score=Infinity;
     visible.push(section)
   }
   order(results,visible);
   if(!matches){
     const noPins=!query&&topic.value===dynamic.title;
     emptyTitle.textContent=noPins?'No pinned formulators here':'No matching entries';
     emptyHint.textContent=noPins?'Declare a formulator or inherit a theory to see its patterns here.':
       'Try a shorter phrase or choose another topic or category.'
   }
   empty.hidden=matches!==0;count.textContent=matches+' '+(matches===1?'entry':'entries');
   if(!keep)results.scrollTop=0
 }
 return {view,help,changed,chooseCategory,filterCategory}
}
