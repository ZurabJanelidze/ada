// Run with tools/preview_test.py. A saved margin preference and saved
// labels should survive reopening without starting an inspection.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
const assert=(condition,message)=>{if(!condition)throw Error(message)};
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const toggle=q('#showTheoryScores');
if(toggle.getAttribute('aria-checked')!=='true')toggle.click();
const source=[
 'Theory 1 (Equality).',
 'Theorem 1.1. For any x, x=x.',
 'Proof. Let x be arbitrary. Suppose F(x). Conclude F(x). So x=x. QED.',
 'Theorem 1.2. For any x, y, if x=y then y=x.',
 'Proof. Suppose x=y. By Theorem 1.1, x=x. Since x=y, we get y=x. QED.'
].join('\n');
function signature(text){
 let sum=5381;
 for(const c of text+'\n')sum=Math.imul(sum,33)^c.charCodeAt(0);
 return text.split('\n').length.toString(36)+'.'+(sum>>>0).toString(36)
}
const settings={writer:'leo',enabled:true,entries:[],depthClasses:{metric:'proofUnits',
 limits:['25','30','50'],classes:'01',source:signature(source),stamps:['1.1','1.2']},
 observationUses:{source:signature(source),steps:[['5.2','1.1']]}};
const margin=line=>q('.nbRight[data-line="'+line+'"] .nbTheoryScore');
async function open(raw,name){
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File([raw],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});await until(idle);
 const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
 await until(()=>margin(2)&&margin(4));
 q('.nbHit[data-line="3"]').click();
 await until(()=>q('.nbType')===document.activeElement);
 await wait(1200);
 assert(margin(2).textContent==='C– D–'&&margin(4).textContent==='C– D–','Stale score or unfinished measurement');
 const ink=[...document.querySelectorAll('.nbPaper>svg>g')].map(node=>node.textContent).join('');
 assert(ink.includes('Observation')&&ink.includes('Lemma'),'Saved classifications missing '+ink)
}
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 try{
   HTMLAnchorElement.prototype.click=function(){
     if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
     else click.call(this)
   };
   q('#file').click();
   [...document.querySelectorAll('#pop button')].find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);return await file
 }finally{HTMLAnchorElement.prototype.click=click}
}
const scans=[],post=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 // The explicit toggle above can still be measuring the startup example.
 if(packet?.id==='structure'&&packet.lines[0]?.includes('Equality'))scans.push('structure');
 if(packet?.plan?.stepUses&&packet.plan.lines[0]?.includes('Equality'))scans.push('scores');
 return post.call(this,packet,...rest)
};
try{
 await open('// @displays v1 '+JSON.stringify(settings)+'\n'+source,'Equality');
 assert(!scans.length,'Opening or focusing started a scan '+scans);
 const pos=source.indexOf('So x=x.');
 view.dispatch({changes:{from:pos,insert:'Conclude F(x). '},userEvent:'input.type'});
 await wait(1200);
 const file=await download(),labels=JSON.parse(file.match(/^\/\/ @displays v1 (.*)$/m)[1]).depthClasses;
 assert(labels.classes==='01'&&labels.source===signature(view.state.doc.toString()),'Labels no longer match the edit');
 assert(!scans.length,'Editing or saving started a scan '+scans);
 await open(file,'Reopened');
 assert(!scans.length,'Reopening started a scan '+scans);
 // This dialog explicitly needs a complete badge report. Cancel the
 // selection without changing a proof.
 q('#deleteProofs').click();await until(()=>q('#proofKeepList'),30000);
 q('#cancelDeleteProofs').click();
 assert(scans.join()==='structure','Expected a single on-demand badge assessment '+scans);
 return {classes:labels.classes,scans}
}finally{Worker.prototype.postMessage=post}
