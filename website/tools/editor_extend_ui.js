// File → Extend a theory inserts ordinary manuscript text. All names and
// numbers in the new proof belong to its theorem, not the import catalogue.
function extensionDestination(doc){
 const rows=structure(doc).rows;
 let i=rows.length-1;
 while(i>=0&&(!rows[i].line.text.trim()||isComment(rows[i].line.text)))i--;
 const last=rows[i],closed=last?.cmd==='qed'&&!last.depth&&last.beforeRoot>=0;
 const end=closed?rows[i-1]:last;
 if(!end?.afterTheory||end.waiting||end.paragraph&&!end.paragraph.closed)
   throw Error('Start a theory and finish any open proof before extending it.');
 const {section,top}=end.cursor;
 const from=closed?last.line.from:doc.length;
 const tail=doc.sliceString(Math.max(0,from-2),from);
 const prefix=tail.endsWith('\n\n')?'':tail.endsWith('\n')?'\n':'\n\n';
 return {number:section+'.'+(top.step+1),from,prefix,closed}
}

function openExtendTheory(){
 showDialog('Extend a theory',true);
 const doc=editor.state.doc,owner=active,rev=revision,imports=importSet,kernel=sources;
 let destination;
 try{destination=extensionDestination(doc)}
 catch(error){
   body.append(el('p','importError',error.message),button('Close',null,closeDialog));
   return
 }
 const {number,from,prefix,closed}=destination;
 const aborter=new AbortController(),panel=el('div','extendPanel');
 body.append(panel);
 dialog.addEventListener('close',()=>{if(!dialog.open||!panel.isConnected)aborter.abort()},{once:true});
 const present=()=>dialog.open&&panel.isConnected&&!aborter.signal.aborted;
 function guard(){
   if(active!==owner||editor.state.doc!==doc||rev!==revision||imports!==importSet||kernel!==sources)
     throw Error('The draft or its proof settings changed. Reopen Extend a theory to start again.');
   if(editor.state.readOnly)throw Error('Open an editable draft first.')
 }
 const picker=el('div','extendPicker'),search=el('input','editionSearch'),history=el('input');
 search.type='search';search.placeholder='Search by title, author or version';
 search.setAttribute('aria-label','Search published theories');
 history.type='checkbox';
 const older=el('label','muted');older.append(history,' Include earlier editions');
 const list=el('div','editionList');
 list.setAttribute('role','radiogroup');list.setAttribute('aria-label','Published theories');
 const file=el('input');file.type='file';file.accept='.ada';file.hidden=true;
 const local=button('Open .ada file…','folder-open',()=>{file.value='';file.click()});
 const status=el('div','muted','Loading published theories…');status.setAttribute('role','status');
 const warning=el('div','importError');warning.setAttribute('role','alert');
 const foot=el('div','importFoot');
 const choose=button('Continue',null,()=>load(chosen),'primary');choose.disabled=true;
 foot.append(button('Cancel',null,closeDialog),local,choose);
 picker.append(el('p','','Bring a proof into this draft as Theorem '+number+'. Its formulators become variables you can specialise. Its axioms and defining equations become assumptions you must supply when applying the theorem.'),
   el('p','muted','Choose a single theory without imports. This adds editable text and leaves inherited theories unchanged.'),
   search,older,list,status,warning,file,foot);
 panel.append(picker);search.focus();
 let editions=[],chosen,busy=false;
 function render(){
   chosen=null;choose.disabled=true;list.replaceChildren();
   const query=search.value.trim().toLocaleLowerCase();
   for(const p of editions){
     if(!history.checked&&p.latestId&&p.latestId!==p.id)continue;
     const version=editionLabel(p);
     if(![p.title,p.author,version].join(' ').toLocaleLowerCase().includes(query))continue;
     const row=el('div','editionChoice'),label=el('label'),radio=el('input'),text=el('span','editionText');
     radio.type='radio';radio.name='extensionEdition';radio.value=p.id;radio.disabled=busy;
     radio.onchange=()=>{if(radio.checked&&!busy){chosen=p;choose.disabled=false;warning.textContent=''}};
     text.append(el('strong','',p.title),el('small','',p.author));
     label.append(radio,text,el('span','editionVersion',version));
     row.append(label);appendEditionBadge(row,p);list.append(row)
   }
   status.textContent=list.childElementCount?'':'No publications match this search.'
 }
 function lock(value){
   busy=value;search.disabled=history.disabled=local.disabled=value;
   choose.disabled=value||!chosen;
   choose.textContent=value?'Opening…':'Continue';
   for(const input of list.querySelectorAll('input'))input.disabled=value
 }
 file.onchange=()=>{if(file.files.length)load(null,file.files[0])};
 publishedEditions(aborter.signal,true).then(data=>{
   if(!present())return;
   editions=data;search.oninput=history.onchange=render;render()
 }).catch(()=>{
   if(present())status.textContent='The catalogue is unavailable. You can still choose a local .ada file.'
 });
 async function edition(p){
   const entry=await publishedEdition(p.id,aborter.signal);
   if(entry.title!==p.title||entry.version!==p.version||entry.author!==p.author)
     throw Error('This publication changed. Reopen Extend a theory to select an edition.');
   if(entry.parents.length||entry.ancestors?.length)
     throw Error('This edition has prerequisites. Choose a self-contained theory.');
   return entry
 }
 async function load(p,selected){
   if(busy||!present()||(!p&&!selected))return;
   lock(true);warning.textContent='';
   try{
     guard();
     if(selected&&!/\.ada$/i.test(selected.name))throw Error('Choose a file with the .ada extension.');
     const entry=p?await edition(p):null;
     const raw=entry?entry.raw:await selected.text();
     if(!present())return;
     const incoming=await decodeSource(raw);
     if(!present())return;
     guard();
     if(incoming.imports.length||incoming.boolean)
       throw Error('Choose a single theory without imports or Boolean extensions.');
     const {source}=incoming,title=entry?.title||incoming.title||selected.name.replace(/\.ada$/i,'');
     const info=ADAExtend.inspect(source);
     review({source,title,publicationId:entry?.id,version:entry?.version,number},info,entry)
   }catch(error){
     if(present())warning.textContent=error.message
   }finally{lock(false)}
 }
 function review(options,info,entry){
   const page=el('div','extendReview'),select=el('select'),name=el('input');
   const targetField=el('label','','Conclusion'),nameField=el('label','','Theorem name (optional)');
   for(const t of info.targets)select.add(new Option([t.number,t.title].filter(Boolean).join(' · '),t.number));
   select.add(new Option('Whole theory','all'));select.value=info.targets.at(-1)?.number||'all';
   targetField.append(select);nameField.append(name);
   const fields=el('div','extendFields');fields.append(targetField,nameField);
   const details=el('details'),summary=el('summary'),variables=el('code');details.append(summary,variables);
   const preview=el('pre','extendPreview');preview.tabIndex=0;preview.setAttribute('aria-label','Theorem source');
   const error=el('div','importError');error.setAttribute('role','alert');
   const actions=el('div','importFoot'),submit=button('Insert theorem','plus',insert,'primary');
   let timer,output;
   const back=button('Change source',null,()=>{
     clearTimeout(timer);panel.replaceChildren(picker);search.focus()
   });
   actions.append(back,submit);
   const title=entry?[entry.title,editionLabel(entry),entry.author].join(' · '):options.title+' · Local file';
   page.append(el('strong','',title),fields,details,
     el('p','muted','Preview of Theorem '+number+'. Use Recheck all to verify the proof after inserting it.'),preview,error,actions);
   panel.replaceChildren(page);body.scrollTop=0;select.focus();
   function refresh(){
     clearTimeout(timer);submit.disabled=true;output=null;error.textContent='';
     try{
       guard();
       output=ADAExtend.compile({...options,target:select.value,name:name.value.trim()});
       const {parameters,assumptions,text}=output;
       summary.textContent=parameters.length+' variable'+(parameters.length===1?'':'s')+' · '+assumptions+' assumption'+(assumptions===1?'':'s');
       variables.textContent=parameters.length?parameters.join(', '):'No free formulators.';
       preview.textContent=text;preview.scrollTop=0;submit.disabled=false
     }catch(problem){
       preview.textContent='';summary.textContent='';variables.textContent='';error.textContent=problem.message
     }
     details.hidden=preview.hidden=submit.disabled
   }
   select.onchange=refresh;
   name.oninput=()=>{clearTimeout(timer);submit.disabled=true;timer=setTimeout(refresh,160)};
   refresh();
   async function insert(){
     if(!present()||submit.disabled||!output)return;
     back.disabled=name.disabled=select.disabled=submit.disabled=true;
     try{
       guard();
       if(entry&&(await edition(entry)).raw!==entry.raw)
         throw Error('The source changed. Choose the edition and review it again.');
       if(!present()||!page.isConnected)return;
       guard();
       const insert=prefix+output.text+(closed?'\n\n':'\n');
       const changes=editor.state.changes({from,insert});
       const tr=editor.state.update({changes,selection:{anchor:from+prefix.length},
         scrollIntoView:true,annotations:isolateHistory.of('full'),userEvent:'input.extendTheory'});
       if(!tr.newDoc.eq(changes.apply(doc)))
         throw Error('The editor would change the preview. Finish editing and try again.');
       editor.dispatch(tr);closeDialog();editor.focus();
       blink('Inserted Theorem '+number+'. Recheck all to verify the proof.')
     }catch(problem){
       if(!present())return;
       error.textContent=problem.message;back.disabled=name.disabled=select.disabled=submit.disabled=false
     }
   }
 }
}
