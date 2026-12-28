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
  function apply(graph,docId,result){
    const {values,theoryUnits}=result;
    const headings=[],depths=proofDepths(result);
    const root=graph.theories?.get(docId),cuts=root?.depthLimits?.map(BigInt);
    for(const n of graph.order){
      if(n.docId!==docId)continue;
      if(n.declaration){
        const cost=depths.get(String(n.address));
        n.depthUnits=cost?.depthUnits??null;
        n.substantialityUnits=cost?.substantialityUnits??null;
        if(cuts&&n.classifiable){
          const row=values[n.address];
          const score=root.classMetric==='proofUnits'?
            (!row?.[3]&&Number.isSafeInteger(row?.[1])?BigInt(row[1]):null):cost?.[root.classMetric||'depthUnits'];
          const name=['Observation','Lemma','Proposition','Theorem'][depthBand(score,cuts)];
          n.originalLabel??=n.label;
          n.label=name?n.originalLabel.replace(/^\S+/,name):n.originalLabel;
        }
      }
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
  // The reader resolves references before scoring. A qualified address
  // points outside this theory, even if its number also exists locally.
  // Keep repeated local uses, independently of the merged map arrows.
  function scores({values,theoryUnits,citations={}}){
    const uses={};
    for(const [n,refs] of Object.entries(citations)){
      uses[n]=refs.filter(ref=>!/^[A-Za-z_]\w*\./.test(ref));
    }
    return {values,theoryUnits,uses};
  }

  // Evaluate a chart entry or a candidate proof against the same local
  // depths. Integer hundredths give an exact product in ten-thousandths.
  function proofMetric(units,refs,depths){
    if(!Number.isSafeInteger(units)||!refs)return;
    const own=BigInt(units);
    let depthUnits=own;
    for(const address of refs){
      const dependency=depths.get(address);
      if(!dependency)return;
      depthUnits+=dependency.depthUnits;
    }
    return {depthUnits,substantialityUnits:depthUnits*own};
  }

  // Resolve local proofs from the leaves up without expanding the citation
  // tree. Missing proofs, cycles and their dependants have no known depth.
  function proofDepths({values,uses={}}){
    const costs=new Map(),ready=[],depths=new Map();
    for(const [n,refs] of Object.entries(uses)){
      const row=values[n];
      if(Number.isSafeInteger(row?.[1])&&!row[3])costs.set(n,{n,refs,left:0,users:[]});
    }
    for(const cost of costs.values()){
      for(const address of cost.refs){
        const prior=costs.get(address);
        if(prior){cost.left++;prior.users.push(cost)}
      }
      if(!cost.left)ready.push(cost);
    }
    for(const cost of ready){
      const score=proofMetric(values[cost.n][1],cost.refs,depths);
      if(score)depths.set(cost.n,score);
      for(const user of cost.users)if(!--user.left)ready.push(user);
    }
    return depths;
  }
  function depthBand(depth,cuts){
    if(depth==null)return -1;
    return depth<cuts[0]?0:depth<cuts[1]?1:depth<cuts[2]?2:3;
  }
  globalThis.ADAArgumentComplexity={units,format,apply,scores,proofDepths,proofMetric,depthBand};
})();
