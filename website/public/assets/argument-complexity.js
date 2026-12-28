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
  globalThis.ADAArgumentComplexity={units,format,apply};
})();
