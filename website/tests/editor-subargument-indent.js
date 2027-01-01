// Run with tools/preview_test.py against the editor. No proof search needed.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=[
 'Theory 1 (Depth layout).',
 'Formulators 1.1. P(), Q(), a.',
 'Theorem 1.2. If P(a) then P(a).',
 'Proof. \\+ Assume P(a).\u200a\\+ Assume Q(a).',
 'Conclude Q(a). '.repeat(12).trim(),
 '\\- Conclude P(a). \\- Conclude P(a).',
 'Conclude P(a). QED.'
];
const source=lines.join('\n');
const unchanged=()=>assert(view.state.doc.toString()===source,'Automatic breaks or indentation changed the manuscript');
async function open(text,name){
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([text],name,{type:'text/plain'}));
 upload.files=files.files;
 await upload.onchange({target:upload});await until(idle);
 const mode=q('#languageMode');
 if(mode.value!=='notebook'){mode.value='notebook';mode.dispatchEvent(new Event('change'))}
 await until(()=>q('.nbHit[data-line="7"]')&&q('.nbProofSquare')||q('.nbNotice'),30000);
 assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
 unchanged()
}
await open('// @displays v1 '+JSON.stringify({writer:'leo',enabled:true,renderAll:true,entries:[]})+'\n'+source,'Depth.ada');

const near=(a,b)=>Math.abs(a-b)<.03;
const x=n=>parseFloat(n.getAttribute('x'))-Number(n.getAttribute('stroke-width'))/2;
const y=n=>parseFloat(n.getAttribute('y'));
const baseline=mark=>y(mark.nextElementSibling);
const separate=(a,b)=>b-a>10&&b-a<23;
const shaped=enabled=>{
 const label=q('.nbProofLabel'),marks=all('.nbDepthOpen,.nbDepthClose');
 if(!label||marks.length!==4)return false;
 return enabled?separate(y(label),baseline(marks[0])):near(y(label),baseline(marks[0]))
};
async function check(enabled){
 await until(()=>shaped(enabled),15000);
 const [a,b,c,d]=all('.nbDepthOpen,.nbDepthClose');
 const start=q('.nbProofStart'),end=q('.nbProofSquare'),width=+start.getAttribute('width');
 assert([a,b].every(n=>n.matches('.nbDepthOpen'))&&[c,d].every(n=>n.matches('.nbDepthClose')),
   'Depth marks changed order');
 assert([a,b,c,d].every(n=>near(y(n)+n.height.baseVal.value/2+2.75,baseline(n))),
   'A square was separated from its following sentence');
 // The author already supplied Shift+Enter before the second opening.
 // Its baseline must appear exactly once even with automatic breaks.
 assert(separate(baseline(a),baseline(b)),'Explicit break lost or doubled at the second opening');
 if(enabled){
   assert(separate(baseline(c),baseline(d)),'Returning to the parent missed a line or left a blank one');
   assert(near(x(a),x(c))&&near(x(b)-x(a),width)&&near(x(c)-x(d),width),
     'Nested shifts should move by the main solid square width '+[a,b,c,d].map(x));
 }else{
   assert(near(x(a),x(b))&&near(baseline(c),baseline(d))&&x(d)>x(c)+20,
     'Disabling indentation should restore inline marks and keep the manual break')
 }
 // The next source line starts two levels down and wraps naturally.
 // Every continuation must get the same inset. The final source line is back at the root.
 const body=all('.nbPaper>svg>g').find(g=>g.textContent.startsWith('ConcludeQ(a)'));
 const leaders=[...body.querySelectorAll('text')].filter(n=>!n.previousElementSibling||y(n)-y(n.previousElementSibling)>8);
 const margin=x(end.parentElement.querySelector('text'));
 assert(leaders.length>=2&&leaders.every(n=>near(x(n),margin+(enabled?2*width:0))),
   'Lost depth on a physical or wrapped continuation '+leaders.map(x)+' vs '+margin);
 assert(all('.nbLeft[data-line="4"] .nbNumber').length===1&&all('.nbHit[data-line="4"]').length===1,
   'A generated break created a second editable line');
 unchanged()
}
async function toggle(enabled){
 q('#displaySettings').click();
 const option=q('#dialog[open] #dsIndentSubarguments');
 assert(option&&!option.disabled&&option.getAttribute('aria-checked')===String(!enabled),
   'Missing or stale subargument indentation setting');
 option.click();
 assert(option.getAttribute('aria-checked')===String(enabled),'Could not change indentation');
 q('#dsApply').click();
 await until(()=>!q('#dialog').open);
 await check(enabled)
}
async function save(){
 const click=HTMLAnchorElement.prototype.click;
 let pending;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))pending=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>pending);
   const text=await pending;
   assert(text.endsWith(source),'Saving changed proof commands or manual breaks');
   return {text,settings:JSON.parse(text.match(/^\/\/ @displays v1 (.+)$/m)[1])}
 }finally{HTMLAnchorElement.prototype.click=click}
}
await check(true);
await toggle(false);
const inline=await save();
assert(inline.settings.indentSubarguments===false,'Disabled indentation was not saved');
await toggle(true);
assert((await save()).settings.indentSubarguments!==false,'Restoring the default left the disabled flag');
await open(inline.text,'Inline.ada');
await check(false);
await toggle(true);
return {nested:true,continuations:true,manualBreak:true,restored:true,reopened:true}
