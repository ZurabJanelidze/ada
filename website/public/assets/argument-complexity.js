// Complexity uses integer hundredths throughout. A bracket opens exactly
// one child, including an empty argument slot. The initial frame is the root.
(() => {
  'use strict';
  // Mirrors ada._fixedSemanticToken. Only a *bare* child can contribute a
  // pin. Such a child's text is its token, so no tree of strings is needed.
  const reserved=/^(?:(?:\[\])*|(?:[!:@](?:\[\])+)+|(?:\[\])+:(?:\[\])+|(?:\[\])+%\[\])$/u;
  function units(text){
    if(typeof text!=='string')throw TypeError('Expected an ADA expression.');
    const stack=[{start:0,bare:true}];
    let count=1;
    for(let i=0;i<text.length;i++){
      if(text[i]==='['){
        stack.push({start:i+1,bare:true});
        count++;
      }else if(text[i]===']'){
        if(stack.length===1)throw Error('Unbalanced ADA brackets.');
        const child=stack.pop(),parent=stack[stack.length-1];
        if(i===child.start)continue;
        parent.bare=false;
        if(!child.bare)continue;
        const token=text.slice(child.start,i);
        if(reserved.test(token))continue;
        if(!parent.pins)parent.pins=new Set([token]);
        else if(!parent.pins.has(token)){parent.pins.add(token);count++}
      }
    }
    if(stack.length!==1)throw Error('Unbalanced ADA brackets.');
    return count;
  }
  const display=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:2});
  function format(n){return Number.isSafeInteger(n)?display.format(n/100):'Unavailable'}
  // Headings partition a manuscript. A declaration owns its statement and
  // proof once. Its satellites, the nested steps and linked books do not
  // contribute again to the heading total.
  function apply(graph,docId,{values,theoryUnits}){
    const headings=[];
    for(const n of graph.order){
      if(n.docId!==docId)continue;
      if(['root','inheritor','import'].includes(n.kind)){
        n.complexityUnits=theoryUnits;
        continue;
      }
      if(n.kind==='section'||n.kind==='subsection'){headings.push(n);continue}
      const row=values[n.address];
      if(!row){n.complexityUnits=null;continue}
      const [statement,proof,parts,pending]=row;
      if(n.component){
        n.complexityUnits=parts[n.part-1]??null;
      }else if(n.kind==='subargument'){
        n.complexityUnits=proof;
      }else if(n.declaration){
        n.statementUnits=statement;
        n.proofUnits=proof;
        n.proofPending=!!pending;
        n.complexityUnits=statement==null||pending?null:statement+(proof??0);
      }else n.complexityUnits=statement;
    }
    for(const n of headings.reverse()){
      let total=0;
      for(const id of n.children){
        const child=graph.nodes.get(id);
        if(child.docId!==docId)continue;
        if(child.complexityUnits==null){total=null;break}
        total+=child.complexityUnits;
      }
      n.complexityUnits=total;
    }
  }
  // The reader gives each occurrence in the namespace of its own book.
  // Store only numeric addresses and import positions in the score cache.
  // Slot zero is local. An unknown alias must never become a local citation.
  function scores(plan,{values,theoryUnits,citations={}}){
    const aliases=new Map((plan.imports||[]).map((p,i)=>[p.alias,i+1]));
    const uses={};
    for(const [n,refs] of Object.entries(citations)){
      uses[n]=refs.map(ref=>{
        const match=/^(?:([A-Za-z_]\w*)\.)?(\d+(?:\.\d+)*)$/.exec(ref);
        if(!match)return [-1,''];
        const [,alias,address]=match;
        return [alias===undefined?0:aliases.get(alias)??-1,address];
      });
    }
    return {values,theoryUnits,uses};
  }

  // Depth is the cost of expanding each theorem use, including repeated
  // uses of the same proof. Map arrows intentionally forget multiplicity.
  // Resolve each reachable proof once, from the leaves up, without growing
  // the call stack or rounding a possibly very large sum.
  function proofDepths(graph,ids){
    const waiting=new Set(ids),books=new Map(),needed=new Set();
    const declarations=graph.order.filter(n=>n.declaration);
    function receive(plan,result){
      const id=plan.id,keys=[id,...(plan.imports||[]).map(p=>p.id)];
      waiting.delete(id);
      const book=new Map();
      books.set(id,book);
      for(const [address,refs] of Object.entries(result?.uses||{})){
        const row=result.values[address],own=row?.[1];
        if(Number.isSafeInteger(own)&&!row[3])
          book.set(address,{own:BigInt(own),refs:refs.map(([slot,n])=>[keys[slot],n])});
      }
      needed.clear();
      const costs=new Map(),ready=[];
      function visit(proof){
        if(!costs.has(proof))costs.set(proof,{sum:proof.own,pending:false,left:0,users:[]});
        return costs.get(proof);
      }
      const entry=n=>books.get(n.docId)?.get(String(n.address));
      for(const n of declarations)if(entry(n))visit(entry(n));
      // Map iteration visits appended entries. The editor can thus request
      // just the ancestors needed by the current manuscript.
      for(const [proof,cost] of costs){
        for(const [target,address] of proof.refs){
          const dependency=books.get(target)?.get(address);
          if(dependency){
            visit(dependency).users.push(cost);
            cost.left++;
          }else{
            cost.sum=null;
            if(waiting.has(target)){cost.pending=true;needed.add(target)}
          }
        }
        if(!cost.left)ready.push(cost);
      }
      for(const cost of ready){
        for(const user of cost.users){
          user.pending||=cost.pending;
          if(cost.sum===null)user.sum=null;
          else if(user.sum!==null)user.sum+=cost.sum;
          if(!--user.left)ready.push(user);
        }
      }
      const changed=new Set();
      for(const n of declarations){
        if(waiting.has(n.docId))continue;
        const proof=entry(n),cost=costs.get(proof);
        // A cycle or missing proof has no finite known depth.
        const value=cost&&!cost.left?cost.sum:null,pending=!!cost?.pending;
        // Both factors are integer hundredths. Preserve the full product
        // in ten-thousandths, including when inherited proofs arrive later.
        const product=value===null?null:value*proof.own;
        if(value!==n.depthUnits||product!==n.substantialityUnits||pending!==n.depthPending)changed.add(n.docId);
        n.depthUnits=value;
        n.substantialityUnits=product;
        n.depthPending=pending;
      }
      return changed;
    }
    return {receive,needed};
  }
  globalThis.ADAArgumentComplexity={units,format,apply,scores,proofDepths};
})();
