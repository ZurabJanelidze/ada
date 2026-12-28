// The frame receives plain source via a direct call. Nothing is interpolated
// into HTML, broadcast to other tabs, or sent to a publication service.
function argumentMapperButton(){
 const action=button('Argument mapper','dependence',()=>{
   let snapshot;
   try{
     commitInput();
     const copy=fileCopy(active);
     snapshot={text:theoryFile(copy),title:copy.title.trim(),editor:true}
   }catch{
     blink('Finish editing the line and reopen the argument mapper.');return
   }
   const modal=el('dialog'),frame=el('iframe');
   modal.id='localMapper';
   frame.title='Argument mapper';
   modal.setAttribute('aria-label',frame.title);
   const kernel={packed,version:kernelVersion,sources:{
     'ada.py':sources['ada.py'],'ada_editor_engine.py':sources['ada_editor_engine.py'],
     'argument_measure.py':$('#complexity-source').textContent
   }};
   let reader;
   function createReader(){
     if(!modal.open)throw Error('The mapper was closed.');
     reader?.terminate();
     return reader=complexityReader()
   }
   modal.onclose=()=>{
     reader?.terminate();
     modal.remove();editor.focus()
   };
   frame.onload=()=>{
     if(!modal.open)return;
     try{
       frame.contentWindow.openLocalMap(snapshot,kernel,createReader,()=>modal.close());
       frame.focus()
     }catch{
       modal.close();blink('The local argument mapper could not open.')
     }
   };
   frame.srcdoc=/* MAPPER_PAGE */;
   document.body.append(modal);modal.showModal();modal.append(frame)
 });
 action.id='argumentMapper';
 action.title='Explore the current manuscript and its prerequisites in 3D';
 return action
}
