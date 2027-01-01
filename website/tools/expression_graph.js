// Paths, rather than the value of a symbol, identify repeated occurrences.
function etAt(root,path){return path.reduce((n,i)=>n.children[i],root)}
function etAncestor(parent,path){return parent.every((n,i)=>path[i]===n)}
function etWalk(root,visit,path=[]){
 visit(root,path);
 root.children.forEach((n,i)=>etWalk(n,visit,path.concat(i)))
}
function etTint(node){
 return {logic:'logic',list:'list',call:'call',group:'list',raw:'logic',slot:'slot'}[node.kind]||'atom'
}
// Tidy layout. Compare the left and right contours at each shared level
// so a large subtree can use the empty space below a smaller neighbour.
function etLayout(root,folded){
 const measure=document.createElement('canvas').getContext('2d');

 function pack(node,path){
   const key=path.join('.'),closed=folded.has(key)&&node.children.length>0;
   const h=!path.length?74:node.children.length?59:51;
   const size=node.label.length>3?18:!path.length?32:node.kind==='logic'?31:24;
   measure.font=size+'px KaTeX_Main, Georgia, serif';
   const w=Math.max(h,Math.min(245,Math.ceil(measure.measureText(node.label).width*1.06)+28));
   const children=[],left=[],right=[];
   if(!closed)node.children.forEach((n,i)=>{
     const c=pack(n,path.concat(i));
     let x=0;
     for(let j=0;j<Math.min(c.left.length,right.length);j++)
       x=Math.max(x,right[j]+(j?30:33)-c.left[j]);
     c.x=x;
     for(let j=0;j<c.left.length;j++){
       left[j]??=c.left[j]+x;
       right[j]=c.right[j]+x
     }
     children.push(c)
   });
   const mid=(children.at(-1)?.x||0)/2;
   for(const child of children)child.x-=mid;
   return {node,path,key,h,w,closed,children,x:0,y:path.length*112,
     left:[-w/2,...left.map(x=>x-mid)],right:[w/2,...right.map(x=>x-mid)]}
 }
 const tree=pack(root,[]),nodes=new Map();
 function place(t,parent){
   t.x+=parent?.x||0;t.parent=parent;nodes.set(t.key,t);
   t.children.forEach(c=>place(c,t))
 }
 place(tree);
 return {nodes,min:Math.min(...tree.left),max:Math.max(...tree.right),height:(tree.left.length-1)*112}
}
function etSvg(tag,attrs){
 const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
 for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
 return node
}
class ExpressionGraph{
 constructor(host,actions){
   this.host=host;this.actions=actions;this.folded=new Set();
   this.stage=el('div','etStage');
   this.wires=etSvg('svg',{class:'etWires',width:1,height:1,'aria-hidden':true});
   host.append(this.stage);
   this.scale=1;this.tx=this.ty=0;
   this.resize=new ResizeObserver(()=>{if(this.layout&&this.auto)this.fit()});
   this.resize.observe(host);
   host.addEventListener('wheel',e=>{
     if(e.target.closest('.etFloat'))return;
     e.preventDefault();
     const r=host.getBoundingClientRect();
     this.zoom(Math.exp(-Math.max(-240,Math.min(240,e.deltaY))*.002),e.clientX-r.left,e.clientY-r.top)
   },{passive:false});
   const pointers=new Map();
   host.onpointerdown=e=>{
     if(e.button||e.target.closest('button,input,.etFloat'))return;
     pointers.set(e.pointerId,e);host.setPointerCapture(e.pointerId);
     host.classList.add('etPanning')
   };
   host.onpointermove=e=>{
     const old=pointers.get(e.pointerId);if(!old)return;
     this.auto=false;
     const other=[...pointers.values()].find(p=>p!==old);
     pointers.set(e.pointerId,e);
     if(other){
       const r=host.getBoundingClientRect(),dist=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY);
       this.zoom(dist(e)/Math.max(1,dist(old)),other.clientX-r.left,other.clientY-r.top)
     }else{
       this.tx+=e.clientX-old.clientX;this.ty+=e.clientY-old.clientY;this.move()
     }
   };
   host.onlostpointercapture=e=>{
     pointers.delete(e.pointerId);
     if(!pointers.size)host.classList.remove('etPanning')
   }
 }
 move(){
   const {host,scale:s,layout:l}=this;
   if(!l)return;
   // Always keep at least one edge of the tree within reach.
   this.tx=Math.min(host.clientWidth-48-l.min*s,Math.max(48-l.max*s,this.tx));
   this.ty=Math.min(host.clientHeight-56,Math.max(52-l.height*s,this.ty));
   this.stage.style.transform='translate('+this.tx+'px,'+this.ty+'px) scale('+s+')';
   host.style.backgroundPosition=this.tx+'px '+this.ty+'px, center';
   this.actions.scale(Math.round(s*100))
 }
 zoom(f,x=this.host.clientWidth/2,y=this.host.clientHeight/2){
   const next=Math.max(.08,Math.min(2.6,this.scale*f));
   this.tx=x+(this.tx-x)*next/this.scale;this.ty=y+(this.ty-y)*next/this.scale;
   this.auto=false;this.scale=next;this.move()
 }
 fit(){
   const l=this.layout,w=this.host.clientWidth,h=this.host.clientHeight;
   if(!l||!w||!h)return;
   this.auto=true;
   this.scale=Math.max(.04,Math.min(1.22,(w-60)/(l.max-l.min+28),(h-98)/(l.height+94)));
   this.tx=w/2-(l.min+l.max)*this.scale/2;
   this.ty=h/2-l.height*this.scale/2+3;
   this.move()
 }
 focus(path){
   const item=this.layout.nodes.get(path.join('.'));
   if(!item)return;
   if(this.scale<.53)this.zoom(1/this.scale);
   const x=this.tx+item.x*this.scale,y=this.ty+item.y*this.scale;
   const delta=(v,pad,space)=>Math.min(space-pad,Math.max(pad,v))-v;
   this.tx+=delta(x,item.w*this.scale/2+18,this.host.clientWidth);
   this.ty+=delta(y,item.h*this.scale/2+46,this.host.clientHeight);
   this.move()
 }
 select(path){
   this.selected=path;
   for(const item of this.layout.nodes.values()){
     const chosen=item.key===path.join('.'),along=etAncestor(item.path,path);
     item.el.setAttribute('aria-pressed',String(chosen));
     item.el.tabIndex=chosen?0:-1;
     item.el.classList.toggle('etTrail',along);
     item.edge?.classList.toggle('etLit',along)
   }
 }
 draw(root,path,reset=false){
   if(reset){
     this.auto=true;this.folded.clear();
     // Bound the initial drawing of unusually broad or deep expressions.
     let count=0;
     etWalk(root,(node,p)=>{
       count++;
       if(node.children.length&&(p.length>=7||count>140)&&!etAncestor(p,path))this.folded.add(p.join('.'))
     })
   }
   for(let i=0;i<path.length;i++)this.folded.delete(path.slice(0,i).join('.'));
   this.layout=etLayout(root,this.folded);
   const group=document.createDocumentFragment(),defs=etSvg('defs',{});
   this.wires.replaceChildren(defs);group.append(this.wires);
   let seq=0;
   for(const t of this.layout.nodes.values()){
     const {node:n,parent:p,x,y,w,h,key,path:where}=t;
     const tint=etTint(n);
     if(p){
       const id='etCable'+seq++;
       const grad=etSvg('linearGradient',{id,gradientUnits:'userSpaceOnUse',x1:p.x,y1:p.y,x2:x,y2:y});
       for(const [offset,color] of [[0,etTint(p.node)],[1,tint]]){
         const stop=etSvg('stop',{offset,'stop-color':'var(--et-'+color+')'});
         grad.append(stop)
       }
       defs.append(grad);
       const a=p.y+p.h*.37,b=y-h*.38,mid=(a+b)/2;
       const d='M '+p.x+' '+a+' C '+p.x+' '+(mid+10)+' '+x+' '+(mid-10)+' '+x+' '+b;
       const edge=etSvg('g',{class:'etEdge',stroke:'url(#'+id+')',fill:'none'});
       edge.append(etSvg('path',{d,class:'etGlow'}),etSvg('path',{d,class:'etStem'}));
       this.wires.append(edge);t.edge=edge
     }
     const b=t.el=el('button','etNode');b.type='button';b.dataset.path=key;b.dataset.tint=tint;
     b.style.cssText='left:'+x+'px;top:'+y+'px;width:'+w+'px;height:'+h+'px';
     if(!p)b.classList.add('etRoot');
     const label=el('span','etLabel',n.kind==='slot'?'+':n.label||'…');
     if(n.label.length>3)label.classList.add('etLong');
     b.append(label);
     b.title=n.kind==='slot'?'Fill this position':etDisplay(etText(n)).slice(0,350);
     b.setAttribute('aria-label',(p?'Input '+(where.at(-1)+1):'Root')+' · '+b.title);
     if(t.closed){
       b.append(el('span','etMore','+'+n.children.length));
       b.classList.add('etFolded')
     }
     b.onclick=()=>this.actions.pick(where,t.closed);
     b.ondblclick=()=>this.actions.edit(where);
     b.onkeydown=e=>{
       const {key:k}=e;
       let next;
       if(k==='ArrowUp')next=p;
       else if(k==='ArrowDown')next=t.children[0];
       else if(k==='ArrowLeft'||k==='ArrowRight')next=p?.children[where.at(-1)+(k==='ArrowLeft'?-1:1)];
       else if(k==='Home')next=this.layout.nodes.get('');
       else if(k==='Enter'||k==='F2'){e.preventDefault();this.actions.edit(where);return}
       else if(k==='Delete'||k==='Backspace'){e.preventDefault();this.actions.clear(where);return}
       else return;
       e.preventDefault();
       if(next){this.actions.pick(next.path,false);this.focus(next.path);next.el.focus({preventScroll:true})}
     };
     b.draggable=n.kind!=='slot';
     b.ondragstart=e=>this.actions.drag(e,where);
     b.ondragover=e=>{e.preventDefault();b.classList.add('etOver')};
     b.ondragleave=()=>b.classList.remove('etOver');
     b.ondrop=e=>{e.preventDefault();b.classList.remove('etOver');this.actions.drop(e,where)};
     group.append(b)
   }
   this.stage.replaceChildren(group);
   this.select(path);
   if(this.auto)this.fit();else this.focus(path)
 }
}
