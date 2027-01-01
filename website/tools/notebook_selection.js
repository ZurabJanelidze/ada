// A Notebook text field owns one editable paragraph. Keep the browser
// selection there and extend the painted selection over adjacent paragraphs
// using their own projections, without ever joining the underlying source
// just to select or copy it.
class NotebookSelection{
 constructor(book){
   this.book=book;
   this.parts=new Map()
 }
 get enabled(){
   return active.displays.writer==='leo'&&Number.isInteger(this.book.edit?.key)
 }
 clear(){
   this.head=null;
   for(const part of this.parts.values())for(const mark of part.marks||[])mark.remove();
   this.parts.clear()
 }
 part(key){
   const book=this.book,edit=book.edit;
   if(key===edit.key)return edit;
   const region=book.places.get(key)?.[0];
   if(!region||!Number.isInteger(key)||key>=book.doc.lines)return;
   const old=this.parts.get(key);
   if(old?.region===region)return old;
   const projection=nbPartLine(book.doc,key),context=nbContext(book.doc,key);
   const text=nbEditingText(projection.text,context);
   const part={key,region,context,original:projection.text,node:{textContent:text},navigating:true};
   part.map=book.paragraphMap(part,projection,region);
   this.parts.set(key,part);
   return part
 }
 extendClick(region,e){
   if(!this.enabled||!e.shiftKey||!Number.isInteger(region.key)||region.key===this.book.edit.key)return false;
   return this.drag(e,nbSelection(this.book.edit.node)[0],region.key)
 }
 drag(e,anchor,key){
   if(!this.enabled)return false;
   const {book}=this;
   if(key==null){
     // Use page coordinates, even in the gap between two hit targets.
     let distance=Infinity;
     for(const page of book.pages){
       const box=page.element.getBoundingClientRect();
       if(box.top-e.clientY>distance)break;
       if(e.clientY-box.bottom>distance)continue;
       const scale=box.width/595.28;
       for(const r of page.regions){
         if(!Number.isInteger(r.key))continue;
         const y=box.top+r.y*scale,x=box.left+r.x*scale;
         const gap=Math.max(y-e.clientY,e.clientY-y-r.h*scale,0)+
           Math.max(x-e.clientX,e.clientX-x-r.w*scale,0)*.01;
         if(gap<distance){distance=gap;key=r.key}
       }
     }
   }
   const part=this.part(key);
   if(!part||part===book.edit){this.clear();return false}
   this.extend(anchor,part,part.map.hit(e.clientX,e.clientY,true));
   return true
 }
 extend(anchor,part,at){
   const {book}=this,edit=book.edit;
   const limits=nbProofBounds(part);
   if(limits)at=Math.max(limits.from,Math.min(at,limits.to));
   if(part===edit){
     this.clear();nbSelect(edit.node,anchor,at);book.paint(true);return
   }
   book.suggestions.close();
   this.anchor=anchor;
   this.head={key:part.key,at};
   const edge=part.key>edit.key?edit.node.textContent.length:0;
   const [a,b]=nbSelection(edit.node);
   if(a!==anchor||b!==edge)nbSelect(edit.node,anchor,edge);
   book.paint(true)
 }
 bounds(){
   const start={key:this.book.edit.key,at:this.anchor};
   return this.head.key<start.key?[this.head,start]:[start,this.head]
 }
 *segments(){
   const [lo,hi]=this.bounds();
   for(let key=lo.key;key<=hi.key;key++){
     const part=this.part(key);
     if(part)yield [part,key===lo.key?lo.at:0,key===hi.key?hi.at:part.node.textContent.length]
   }
 }
 paint(scroll){
   const {book}=this;
   const [lo,hi]=this.bounds();
   for(const [key,part] of this.parts)if(key<lo.key||key>hi.key){
     for(const mark of part.marks||[])mark.remove();
     this.parts.delete(key)
   }
   let tip;
   for(const [part,a,b] of this.segments()){
     if(part.key===this.head.key||part===book.edit||!part.filled){
       nbPaintSelection(part,a,b,book.scale);
       if(a===b)part.marks[0]?.classList.replace('nbCaret','nbSelection');
       part.filled=a===0&&b===part.node.textContent.length
     }
     if(part.key===this.head.key)tip=this.head.key===hi.key?part.marks.at(-1):part.marks[0]
   }
   if(tip&&scroll)book.reveal(tip)
 }
 copy(e){
   e.preventDefault();
   const lines=[],source=[];
   for(const [part,a,b] of this.segments()){
     let text='',editable='',at=a;
     const append=until=>{
       text+=nbCopySelection(this.book.doc,part,at,until);
       editable+=nbTextSlice(part,at,until)
     };
     for(const fold of part.folds){
       if(fold.from>=b)break;
       if(fold.from>at)append(fold.from);
       at=Math.max(at,fold.to)
     }
     if(at<b)append(b);
     source.push(editable);
     // A separate QED command shares the last step's printed baseline.
     if(lines.length&&part.region.block?.kind==='proofEnd'&&text==='□')
       lines[lines.length-1]+=' □';
     else lines.push(text)
   }
   nbCopyLayout(e.clipboardData,this.book.rememberCopy(this.bounds()[0].key,lines.join('\n'),source.join('\n')));
   if(e.type==='cut')this.replace('')
 }
 beforeInput(e){
   if(!e.cancelable||e.isComposing)return false;
   const type=e.inputType;
   if(type.startsWith('delete')){e.preventDefault();this.replace('');return true}
   if(type==='insertText'||type==='insertReplacementText'||type==='insertParagraph'||type==='insertLineBreak'){
     e.preventDefault();this.replace(type==='insertLineBreak'?nbSoftBreak:e.data??'\n');return true
   }
   return false
 }
 input(event){
   // Some browser editing commands issue input without beforeinput.
   const edit=this.book.edit;
   if(edit.composing)return;
   const value=event?.data??edit.node.textContent.slice(Math.min(...edit.savedSelection),
     edit.node.textContent.length-edit.previous.length+Math.max(...edit.savedSelection));
   edit.node.textContent=edit.previous;
   this.replace(value)
 }
 replace(value,paste=false){
   const {book}=this,doc=book.doc,[lo,hi]=this.bounds();
   // Multi-paragraph copying may include a complete proof. Editing such
   // a range must not silently erase either boundary of that proof.
   for(const [part,from,to] of this.segments()){
     const limits=nbProofBounds(part);
     if(limits&&(from<limits.from||to>limits.to)){
       blink('Select the steps inside the proof or use Delete proof in the margin.');return
     }
   }
   const omitted=observationOmissions(structure(doc).rows);
   for(let i=lo.key;i<=hi.key;i++){
     if(omitted.has(i)||omitted.proofs.has(i)||(!book.places.has(i)&&doc.line(i+1).text.trim())){
       blink('The selection crosses hidden text. Show the omitted steps or edit in Source.');return
     }
   }
   const left=this.part(lo.key),right=this.part(hi.key);
   const before=nbTextSlice(left,0,lo.at),after=nbTextSlice(right,hi.at,right.node.textContent.length);
   const text=before+value.replace(/\r\n?/g,'\n')+after;
   const base=before||!after?left:right;
   const edit={key:lo.key,original:base.original,context:{...base.context},paragraphMode:'auto'};
   const parts=text.includes('\n')?nbPaste(text,edit):[nbEntry(text,edit.context,edit.original).line];
   const stored=nbStoredSteps(doc,edit,parts.join('\n'));
   const line=doc.line(lo.key+1),to=doc.line(hi.key+1).to;
   book.finish(false);
   book.writeParagraph({from:line.from,to,number:line.number},stored.text,stored.text.length-after.length,paste);
   const target=Math.min(book.doc.lines-1,lo.key+parts.length-1);
   const result=nbEditingText(nbPartLine(book.doc,target).text,nbContext(book.doc,target));
   book.start(target,Math.max(0,result.length-after.length));book.refresh()
 }
 keys(e){
   if(!this.enabled||e.metaKey||e.ctrlKey||e.altKey)return false;
   const {book}=this,edit=book.edit;
   const handled=()=>{e.preventDefault();return true};
   if(this.head&&['Delete','Backspace'].includes(e.key)){this.replace('');return handled()}
   if(!/^(Arrow(Up|Down|Left|Right)|Home|End)$/.test(e.key))return false;
   const prev=e.key==='ArrowUp'||e.key==='ArrowLeft'||e.key==='Home';
   const dy=e.key==='ArrowUp'||e.key==='ArrowDown',side=e.key==='Home'||e.key==='End';
   const dir=prev?-1:1;
   if(!e.shiftKey){
     if(!this.head)return false;
     const {key,at}=this.bounds()[prev?0:1];
     this.clear();
     if(key===edit.key){nbSelect(edit.node,at);book.paint(true)}
     else book.start(key,this.part(key)?.wording?.offset(at)??at,'navigate');
     return handled()
   }
   const [a,b]=nbSelection(edit.node);
   const current=this.head?this.part(this.head.key):edit;
   if(!current?.map)return false;
   const anchor=this.head?this.anchor:a,pos=this.head?.at??b;
   const {map}=current,p=map.point(pos);
   if(side||dy){
     const row=side?p.row:map.rows[map.rows.indexOf(p.row)+dir];
     if(row){
       if(!this.head)return false;
       this.extend(anchor,current,map.onRow(row,side?(prev?-1:596):p.x,null,true));
       return handled()
     }
   }else if(prev?pos>0:pos<current.node.textContent.length){
     if(!this.head)return false;
     const at=prev?map.offsets.findLast(k=>k<pos):map.offsets.find(k=>k>pos);
     if(at!=null){this.extend(anchor,current,at);return handled()}
   }
   let key=current.key+dir;
   while(key>=0&&key<book.doc.lines&&!book.places.has(key))key+=dir;
   const part=this.part(key);
   if(!part)return handled();
   const at=dy?part.map.onRow(part.map.rows.at(prev?-1:0),p.x,null,true):
     prev?part.node.textContent.length:0;
   this.extend(anchor,part,at);
   return handled()
 }
}
