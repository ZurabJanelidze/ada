// Exercise the website's default Notebook at public/editor/index.html?new=1.
// Enter each heading normally, then use one sequence of edits for both bodies.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash')&&q('.nbHit[data-line="1"]'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const field=()=>q('.nbType'),stored=n=>view.state.doc.line(n).text;
const focused=n=>+field()?.dataset.line===n&&document.activeElement===field();
const place=at=>getSelection().collapse(field().firstChild,at);
const press=key=>field().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const paired=n=>['.nbProofStart','.nbProofSquare'].every(s=>all('.nbPaper '+s).length===n);
function type(text){
 for(const c of text)assert(document.execCommand('insertText',false,c),'Lost focus at '+c)
}
async function enter(n){
 assert(!press('Enter'),'Unhandled Enter');
 await until(()=>focused(n))
}
const jobs=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 if(packet?.type==='leo-clauses'||packet?.id==='structure'||packet?.id==='languages'||
    typeof packet?.id==='number'&&Array.isArray(packet.lines))jobs.push(packet.type||packet.id);
 return post.call(this,packet,...rest)
};
const formula='(P(x) ∨ Q(x))',lead='Proof. Suppose that ';
async function editBody(first,count){
 async function check(n,text,at){
   await until(()=>focused(n)&&field().textContent===text&&stored(n)===text);
   assert(getSelection().isCollapsed&&getSelection().focusOffset===at,'Caret moved in '+text);
   assert(field().dataset.kind==='proof'&&paired(count),'Lost proof boundaries in '+text)
 }
 await until(()=>focused(first)&&paired(count)&&q('.nbCaret'));
 await check(first,'Proof. QED.',7);
 assert(!press('Delete'),'Deleted the closing square');
 const incomplete=lead+formula.slice(1);
 type(incomplete.slice(7));
 await check(first,incomplete+' QED.',incomplete.length);
 place(lead.length);type('(');
 await check(first,lead+formula+' QED.',lead.length+1);
 // A synthetic keydown needs the native deletion when the editor lets it through.
 if(press('Backspace'))assert(document.execCommand('delete'),'Backspace failed');
 await check(first,incomplete+' QED.',lead.length);
 type('(');place(lead.length+formula.length);type('.');
 await enter(first+1);
 const middle='Then '+formula+'.',end='Conclude '+formula+'.';
 type(middle);await enter(first+2);
 type(end);await check(first+2,end+' QED.',end.length);

 // An unfinished middle sentence has no QED on its own line. It used to
 // acquire a comment prefix only when the heading was a theorem.
 const hit=()=>q('.nbHit[data-line="'+(first+1)+'"]');
 await until(hit);hit().click();await until(()=>focused(first+1));
 const node=field().firstChild;
 getSelection().setBaseAndExtent(node,0,node,middle.length);
 type('Th');await until(()=>stored(first+1).endsWith('Th'));
 const partial=[stored(first+1),field().dataset.kind,field().dataset.category,getSelection().focusOffset];
 type('en (P(');await check(first+1,'Then (P(',8);
 type(middle.slice(8));await check(first+1,middle,middle.length);
 q('.nbHit[data-line="'+(first+2)+'"]').click();await until(()=>focused(first+2));
 place(end.length);type(' QED.');
 await until(()=>focused(first+3)&&!field().textContent&&field().dataset.kind!=='proof');
 await wait(750);
 const body=[first,first+1,first+2].map(stored);
 assert(body.join('\n')===[lead+formula+'.',middle,end+' QED.'].join('\n'),'Changed body '+body);
 assert(paired(count)&&idle()&&!jobs.length,'Lost squares or invoked Leo '+jobs);
 return partial
}
try{
 q('#nbWrite').click();await until(()=>focused(2));
 type('Theorem. If '+formula+' then '+formula+'.');await enter(3);type('Proof.');
 const proof=await editBody(3,1);
 type('Argument (Parity).');await enter(7);
 const argument=await editBody(7,2);
 assert(JSON.stringify(argument)===JSON.stringify(proof),'Different intermediate edits '+JSON.stringify({proof,argument}));
 assert(proof.join('|')==='Th|proof|deductions|2','Lost the incomplete deduction '+proof);
 return {brackets:true,backspace:true,paragraphs:true,partial:true,paired:true,onDemand:true}
}finally{Worker.prototype.postMessage=post}
