// A fold changes only the projection. The original line-to-line references
// remain available even when both ends fall inside a single branch.
(() => {
  'use strict';
  class ArgumentGraph {
    // Only the fold tree changes direction. The hierarchy arrows always
    // run from the prerequisite to the theory that inherits it.
    static theoryBranch(documents,focus,direction){
      const inherits=direction==='inherits';
      const parents=new Map(documents.map(d=>[d.id,[]]));
      for(const doc of documents)for(const base of doc.directParents){
        if(parents.has(base))parents.get(inherits?base:doc.id).push(inherits?doc.id:base);
      }
      const nodes=documents.map(({id,title,version})=>{
        const label=title+(version?' · v'+String(version).replace(/^v/i,''):'');
        const kind=id===focus?'root':inherits?'import':'inheritor';
        const paths=parents.get(id);
        return {id,docId:id,kind,label,text:label,parent:paths[0]??null,
          parents:paths.length>1?paths:undefined};
      });
      const graph=new ArgumentGraph({nodes,edges:[]});
      graph.direction=direction;
      graph.selected.add(focus);
      return graph;
    }
    constructor({nodes,edges}) {
      this.nodes=new Map(nodes.map(n=>[n.id,{...n,children:[],components:[]}]));
      this.edges=edges;
      this.open=new Set();
      this.selected=new Set();
      this.shown=[];
      this.root=nodes.find(n=>n.parent==null)?.id;
      this.shared=[];
      for(const n of this.nodes.values()){
        if(n.parents)this.shared.push(n);
        for(const id of n.parents||[n.parent]){
          const parent=this.nodes.get(id);
          if(!parent)continue;
          parent.children.push(n.id);
          if(n.component)parent.components.push(n.id);
        }
      }
      this.index();
      this.overview();
    }
    // Every path through a shared edition leads to the same proof nodes.
    // Give it one layout parent, chosen from the expanded paths. All the
    // other open direct parents still receive hierarchy lines.
    index(){
      if(this.order&&!this.shared.length)return;
      let changed=!this.order;
      const paths=new Map(),visiting=new Set();
      const route=id=>{
        if(paths.has(id))return paths.get(id);
        if(visiting.has(id))throw Error('Circular theory inheritance in this manuscript.');
        visiting.add(id);
        const node=this.nodes.get(id);
        let depth=0,accessible=true;
        if(node.parent!=null){
          const candidates=(node.parents||[node.parent]).map(route);
          // Prefer the deepest visible parent. This places a join above
          // every open parent, including paths of unequal lengths.
          candidates.sort((a,b)=>Number(b.through)-Number(a.through)||
            b.reached-a.reached||a.depth-b.depth);
          const best=candidates[0];
          if(node.parent!==best.id){node.parent=best.id;changed=true}
          depth=best.depth+1;
          accessible=best.through;
        }
        const path={id,depth,through:accessible&&this.open.has(id),
          reached:accessible?depth:paths.get(node.parent).reached};
        paths.set(id,path);visiting.delete(id);
        return path;
      };
      for(const n of this.shared)route(n.id);
      if(!changed)return;
      // Preorder intervals index the actual displayed subtrees. Each
      // citation has exactly one projected pair even at a shared edition.
      this.order=[];
      const visit=(id,depth)=>{
        const node=this.nodes.get(id);
        node.depth=depth;
        node.start=this.order.push(node)-1;
        for(const child of node.children)if(this.nodes.get(child).parent===id)visit(child,depth+1);
        node.end=this.order.length;
      };
      visit(this.root,0);
      if(this.order.length!==this.nodes.size)throw Error('The theory hierarchy is disconnected or circular.');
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
    // Accept the displayed arrow (source → user) and return the written
    // citations (user cites source) when a user opens a combined arrow.
    trace(from,to,formulators=this.formulators){
      // Only the dependence layer can fold descendants into an arrow.
      // An expanded endpoint always identifies an exact citation.
      const folded=this.dependence&&!this.open.has(from)&&!this.open.has(to);
      return this.edges.filter(e=>(formulators||e.kind!=='formulator')&&
        (folded?this.contains(from,e.to)&&this.contains(to,e.from):from===e.to&&to===e.from));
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
    canExpand(){
      const seen=new Set();
      const available=id=>{
        if(seen.has(id))return false;
        seen.add(id);
        const n=this.nodes.get(id);
        return n.children.length>0&&(!this.open.has(id)||n.children.some(available));
      };
      return this.targets().some(available);
    }
    fold(expand,recursive,ids=this.selected){
      // Compute the whole change against one snapshot. If a shared child
      // is reached twice, a one-level action still changes just one level.
      const seen=new Set(),changes=[];
      const visit=id=>{
        if(seen.has(id))return;
        seen.add(id);
        const n=this.nodes.get(id);
        if(!n.children.length)return;
        if(expand){
          if(!this.open.has(id))changes.push(id);
          if(recursive||this.open.has(id))n.children.forEach(visit);
        }else if(this.open.has(id)){
          if(recursive){changes.push(id);return}
          const branches=n.children.filter(c=>this.open.has(c));
          if(branches.length)branches.forEach(visit);
          else changes.push(id);
        }
      };
      this.targets(ids).forEach(visit);
      for(const id of changes)expand?this.open.add(id):this.open.delete(id);
      if(!expand&&recursive){
        // Close a hidden subtree, preserving a shared theory's expansion
        // while it is still reachable through another open parent.
        const reachable=new Set();
        const keep=id=>{
          if(reachable.has(id)||!this.open.has(id))return;
          reachable.add(id);
          this.nodes.get(id).children.forEach(keep);
        };
        keep(this.root);
        for(const id of this.open)if(!reachable.has(id))this.open.delete(id);
      }
    }
    toggle(id){
      this.fold(!this.open.has(id),this.open.has(id),new Set([id]));
    }
    project({hierarchy=true,direct=false,dependence=true,formulators=true}={}){
      this.index();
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
        // A cites B in the manuscript. Draw B → A, including when
        // both ends stand for entire closed branches.
        const from=exact?e.to:dependence&&frontier.get(e.to);
        const to=exact?e.from:dependence&&frontier.get(e.from);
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
      this.extraLinks=[];
      for(const n of this.shared)if(visible.has(n.id)){
        for(const parent of n.parents)if(parent!==n.parent&&visible.has(parent)&&this.open.has(parent))
          this.extraLinks.push({id:n.id,parent});
      }
      this.shown=shown;
      // The fold tree grows out from the opened book in both directions.
      // An imported theory is reached from its user, but the hierarchy
      // arrow always points from the prerequisite to that user.
      const arrows=[];
      const connect=(parent,id)=>{
        if(this.nodes.get(id).kind==='import')arrows.push({from:id,to:parent});
        else arrows.push({from:parent,to:id});
      };
      for(const n of shown)if(n.parent!=null)connect(n.parent,n.id);
      for(const {parent,id} of this.extraLinks)connect(parent,id);
      this.hierarchy=arrows;
      this.allTree=hierarchy?arrows:[];
      this.dependence=dependence;
      this.formulators=formulators;
      this.allLinks=Array.from(pairs.values());
      this.tree=this.allTree;
      this.links=this.allLinks;
      return this;
    }
    // Filter the visible endpoints after folding. Hovering does not have
    // to revisit the citation records inside every closed branch.
    filterArrows({hierarchy='all',direct='all',dependence='all'}={},hover=null){
      const involved=id=>this.selected.size?this.selected.has(id):hover===id;
      const matches=(direction,from,to)=>direction==='all'||involved(direction==='outgoing'?from:to);
      this.tree=hierarchy==='all'?this.allTree:
        this.allTree.filter(e=>matches(hierarchy,e.from,e.to));
      this.links=direct==='all'&&dependence==='all'?this.allLinks:
        this.allLinks.filter(e=>matches(e.direct?direct:dependence,e.from,e.to));
      return this;
    }
  }

  // Rank by all visible hierarchy links, independent of the layer filters.
  // An inherited book sits below its users even when opened from above.
  function layout(graph,aspect=1.5){
    const {shown}=graph,levels=[],positions=new Map();
    const below=new Map(),ranks=new Map();
    for(const {from,to} of graph.hierarchy){
      if(!below.has(to))below.set(to,[]);
      below.get(to).push(from);
    }
    function rank(id){
      if(ranks.has(id))return ranks.get(id);
      let level=0;
      for(const parent of below.get(id)||[])level=Math.max(level,rank(parent)+1);
      ranks.set(id,level);
      return level;
    }
    for(const n of shown)(levels[rank(n.id)]??=[]).push(n);
    const width=Math.max(4,Math.ceil(Math.sqrt(shown.length*Math.max(.55,Math.min(2.2,aspect)))));
    const columns=levels.map(level=>Math.min(level.length,width));
    const maxCols=Math.max(...columns);
    const pitch=146,step=96;
    let y=0;
    for(const [depth,level] of levels.entries()){
      const rows=Math.ceil(level.length/width),cols=Math.ceil(level.length/rows);
      // Where only one branch opens, centre its children over it. A
      // complete level uses the full width, with space on both sides.
      let center=0;
      if(depth){
        for(const n of level){
          const parents=below.get(n.id);
          for(const id of parents)center+=positions.get(id).x/parents.length;
        }
        const slack=(maxCols-cols)*pitch/2;
        center=Math.max(-slack,Math.min(slack,center/level.length));
      }
      for(const [i,n] of level.entries()){
        if(!depth&&level.length===1){positions.set(n.id,{x:0,y:0,z:0});continue}
        const column=Math.floor(i/rows),row=i%rows;
        const stagger=rows>1?((row%2)-.5)*.42:0;
        const x=center+(column-(cols-1)/2+stagger)*pitch;
        const phase=n.start*2.39996323;
        const z=Math.cos(phase)*Math.min(230,55+shown.length*.03);
        // The depth variation adds parallax. The vertical gap between
        // bands is larger than its projection at the default camera angle.
        positions.set(n.id,{x,y:y-row*step+Math.sin(phase)*12,z});
      }
      y-=step*(rows-1)+(depth===0?155:136);
    }
    return positions;
  }
  globalThis.ADAArgumentGraph={ArgumentGraph,layout};
})();
