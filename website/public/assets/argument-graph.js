// A fold changes only the projection. The original line-to-line references
// remain available even when both ends fall inside a single branch.
(() => {
  'use strict';
  class ArgumentGraph {
    constructor({nodes,edges}) {
      this.nodes=new Map(nodes.map(n=>[n.id,{...n,children:[],components:[]}]));
      this.edges=edges;
      this.open=new Set();
      this.selected=new Set();
      this.shown=[];
      this.root=nodes.find(n=>n.parent==null)?.id;
      for(const n of this.nodes.values()){
        const parent=this.nodes.get(n.parent);
        if(parent){
          parent.children.push(n.id);
          if(n.component) parent.components.push(n.id);
        }
      }
      // A preorder range indexes the descendants of any node, independent
      // of whether the model was produced in preorder.
      this.order=[];
      const visit=(id,depth)=>{
        const node=this.nodes.get(id);
        node.depth=depth;
        node.start=this.order.push(node)-1;
        for(const child of node.children) visit(child,depth+1);
        node.end=this.order.length;
      };
      visit(this.root,0);
      this.overview();
    }
    overview(){
      this.selected.clear();
      this.open.clear();
      // Stop at a complete level. A large book opens as sections, while
      // small examples can show the statements inside every heading.
      let room=36,level=[this.root];
      while(level.length){
        const needed=level.reduce((sum,id)=>sum+this.nodes.get(id).children.length,0);
        if(level[0]!==this.root&&needed>room)break;
        room-=needed;
        const next=[];
        for(const id of level){
          const n=this.nodes.get(id);
          if(!n.children.length)continue;
          this.open.add(id);
          for(const c of n.children){
            if(['section','subsection'].includes(this.nodes.get(c).kind))next.push(c);
          }
        }
        level=next;
      }
    }
    contains(a,b){
      const n=this.nodes.get(a),m=this.nodes.get(b);
      return !!(n&&m&&n.start<=m.start&&m.start<n.end);
    }
    path(id){
      const result=[];
      for(let n=this.nodes.get(id);n;n=this.nodes.get(n.parent)) result.unshift(n);
      return result;
    }
    reveal(...ids){
      for(const id of ids){
        for(const n of this.path(id).slice(0,-1))this.open.add(n.id);
      }
      this.selected=new Set(ids);
    }
    // Recover exact witnesses only when a user opens a combined arrow.
    trace(from,to,formulators=true){
      return this.edges.filter(e=>(formulators||e.kind!=='formulator')&&
        this.contains(from,e.from)&&this.contains(to,e.to));
    }
    // Discard nested targets so a lasso that includes ancestors never
    // expands or collapses one path multiple times in a single gesture.
    targets(ids=this.selected){
      if(!ids.size) return [this.root];
      let last=-1;
      const out=[];
      const sorted=[...ids].map(id=>this.nodes.get(id)).sort((a,b)=>a.start-b.start);
      for(const n of sorted){
        if(n.start>=last){out.push(n.id);last=n.end}
      }
      return out;
    }
    fold(expand,recursive,ids=this.selected){
      const scope=this.targets(ids);
      const change=id=>{
        const n=this.nodes.get(id);
        if(!n.children.length) return;
        if(recursive){
          for(let i=n.start;i<n.end;i++){
            const sub=this.order[i];
            if(sub.children.length) expand?this.open.add(sub.id):this.open.delete(sub.id);
          }
        }else if(expand){
          if(this.open.has(id)) n.children.forEach(change);
          else this.open.add(id);
        }else if(this.open.has(id)){
          const branches=n.children.filter(c=>this.open.has(c));
          if(branches.length) branches.forEach(change);
          else this.open.delete(id);
        }
      };
      scope.forEach(change);
    }
    toggle(id){
      this.fold(!this.open.has(id),this.open.has(id),new Set([id]));
    }
    project({direct=false,dependence=true,formulators=true}={}){
      const visible=new Set(), frontier=new Map(), shown=[];
      // Expanded nodes keep their own direct citations but never act as
      // stand-ins for their descendants in the dependence layer.
      for(let i=0;i<this.order.length;){
        const n=this.order[i];
        visible.add(n.id);
        shown.push(n);
        if(this.open.has(n.id)){i++;continue}
        for(;i<n.end;i++) frontier.set(this.order[i].id,n.id);
      }
      for(const id of this.selected) if(!visible.has(id)){
        this.selected.delete(id);
        if(frontier.has(id)) this.selected.add(frontier.get(id));
      }
      const pairs=new Map();
      if(direct||dependence) for(const e of this.edges){
        if(!formulators&&e.kind==='formulator') continue;
        const exact=direct&&visible.has(e.from)&&visible.has(e.to);
        const from=exact?e.from:dependence&&frontier.get(e.from);
        const to=exact?e.to:dependence&&frontier.get(e.to);
        if(!from||!to||from===to) continue;
        const key=this.nodes.get(from).start*this.nodes.size+this.nodes.get(to).start;
        let p=pairs.get(key);
        if(!p){
          p={from,to,direct:false,citations:0,formulators:0};
          pairs.set(key,p);
        }
        if(exact) p.direct=true;
        if(e.kind==='formulator') p.formulators++;
        else p.citations++;
      }
      this.shown=shown;
      this.links=Array.from(pairs.values());
      return this;
    }
  }

  // Allocate angular spans by visible subtree size, keeping proof lines in
  // source order. Each level occupies its own shell, with depth varying
  // both along a branch and across siblings.
  function layout(graph){
    const {shown,open,nodes}=graph;
    const weights=new Map(), totals=[];
    for(let i=shown.length-1;i>=0;i--){
      const n=shown[i];
      let w=1;
      if(open.has(n.id)){
        w=0;
        for(const id of n.children) w+=weights.get(id);
      }
      weights.set(n.id,w);
      totals[n.depth]=(totals[n.depth]||0)+1;
    }
    const positions=new Map();
    const tau=2*Math.PI;
    const phase=i=>Math.sin(i*2.3999632297);
    const radii=[0];
    for(let d=1;d<totals.length;d++){
      radii[d]=Math.max(radii[d-1]+(d===1?124:95),Math.sqrt(totals[d])*45);
    }
    function place(n,begin,end,z){
      const d=n.depth,i=n.start;
      const angle=(begin+end)*.5;
      const r=d?radii[d]+phase(i)*Math.min(21,radii[d]*.1):0;
      const point={
        x:r*Math.cos(angle)*1.25,
        y:r*Math.sin(angle),
        z:z+(d?(Math.cos(i*2.4)*.48+Math.sin(angle*2)*.35)*100:0)
      };
      positions.set(n.id,point);
      if(!open.has(n.id))return;
      let a=begin;
      for(const id of n.children){
        const b=a+(end-begin)*weights.get(id)/weights.get(n.id);
        place(nodes.get(id),a,b,point.z);
        a=b;
      }
    }
    place(nodes.get(graph.root),-Math.PI/2,1.5*Math.PI,0);
    // Resolve projected collisions with a spatial hash. Unlike a pairwise
    // force simulation this stays tractable when an entire book opens.
    const initial=shown.map(n=>positions.get(n.id));
    const large=shown.length>450;
    if(large){
      // Give dense regions area proportional to their population. Subdivide
      // contiguous ranges so nearby steps stay close even at high depth.
      const width=104*Math.sqrt(shown.length),height=width*.72;
      function split(start,end,x,y,w,h){
        if(end-start===1){
          const p=initial[start];
          const u=2*(x+w*(.5+phase(start)*.23))/width;
          const v=2*(y+h*(.5+phase(start*3)*.23))/height;
          // Bend the packed volumes into an ellipsoid.
          const a=u*Math.sqrt(1-v*v/2),b=v*Math.sqrt(1-u*u/2);
          p.x=width*a*.5;
          p.y=height*b*.5;
          p.z+=phase(start*7)*width*.18*Math.sqrt(Math.max(0,1-a*a-b*b));
          return;
        }
        const mid=Math.floor((start+end)/2),q=(mid-start)/(end-start);
        if(w>h){
          split(start,mid,x,y,w*q,h);
          split(mid,end,x+w*q,y,w*(1-q),h);
        }else{
          split(start,mid,x,y,w,h*q);
          split(mid,end,x,y+h*q,w,h*(1-q));
        }
      }
      split(0,shown.length,-width/2,-height/2,width,height);
      Object.assign(initial[0],{x:0,y:0,z:0});
    }else{
      for(let pass=0;pass<28;pass++){
        const bins=new Map();
        let overlap=false;
        for(let i=0;i<initial.length;i++){
          const p=initial[i],x=Math.floor(p.x/102),y=Math.floor(p.y/68);
          for(let a=x-1;a<=x+1;a++)for(let b=y-1;b<=y+1;b++){
            const bin=bins.get(a*100000+b);
            if(!bin) continue;
            for(const q of bin){
              const dx=p.x-q.x,dy=p.y-q.y;
              const dist=Math.hypot(dx/102,dy/68);
              if(dist>=.995)continue;
              overlap=true;
              const k=.52*(1-dist)/(dist||1);
              p.x+=dx*k;p.y+=dy*k;
              if(q!==initial[0]){q.x-=dx*k;q.y-=dy*k}
            }
          }
          const key=x*100000+y;
          if(!bins.has(key)) bins.set(key,[]);
          bins.get(key).push(p);
        }
        if(!overlap)break;
      }
    }
    return positions;
  }
  globalThis.ADAArgumentGraph={ArgumentGraph,layout};
})();
