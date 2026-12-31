// Run with tools/preview_test.py on public/editor/index.html?new=1.
// An argument may mix explicit deductions with individual requests to Leo.
const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
const assert=(ok,why)=>{if(!ok)throw Error(why)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const mode=q('#languageMode');mode.value='notebook';mode.dispatchEvent(new Event('change'));
const limit=q('#limit');
function budget(seconds){
 limit.value=String(seconds);
 for(const event of ['input','change'])limit.dispatchEvent(new Event(event,{bubbles:true}))
}
const checks=[],send=Worker.prototype.postMessage;
Worker.prototype.postMessage=function(packet,...rest){
 if(typeof packet?.id==='number'&&Array.isArray(packet.lines))
   checks.push({seconds:packet.seconds,lines:packet.lines,numbers:packet.numbers,search:packet.searchLines});
 return send.call(this,packet,...rest)
};
const warnings=()=>all('.nbWarning,.nbVerdict').map(x=>x.title).join(' / ');
async function check(name,prelude,steps,seconds,expected){
 const doc=prelude+'\nProof. '+steps+' QED.';
 const line=prelude.split('\n').length;
 const verdict=()=>q('.nbRight[data-line="'+line+'"] .nbVerdict');
 const upload=q('#upload'),files=new DataTransfer();
 files.items.add(new File(['// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'+doc],name+'.ada',{type:'text/plain'}));
 upload.files=files.files;await upload.onchange({target:upload});
 await until(()=>source()===doc&&idle()&&verdict()?.textContent.trim()==='Confirm',20000);
 budget(seconds);
 checks.length=0;
 verdict().click();
 await until(()=>checks.length&&idle()&&['confirmed','invalid'].includes(verdict()?.dataset.state),30000);
 const task=checks.at(-1);
 assert(task.seconds===seconds,name+' wrong search budget '+JSON.stringify(checks)+' '+warnings());
 const requested=task.lines.flatMap((s,i)=>/^Prove\b/.test(s)?[String(task.numbers[i])]:[]).slice(-1);
 assert(requested.length===1&&JSON.stringify(task.search)===JSON.stringify(requested),
   name+' search escaped the chosen deduction '+JSON.stringify(checks));
 assert(verdict().dataset.state===expected,name+' '+warnings());
 assert(source()===doc,'Confirm changed '+source());
 return warnings()
}
try{
 const isolated='Argument 1 (Isolated).';
 const local='Theory 1 (Local).\nArgument 1.1 (Earlier).\nProof. Suppose [[b]]. Then [[b]]. QED.\nArgument 1.2 (Selected).';
 const explicit='Let a be arbitrary. Suppose [[a]]. Then [[a]].';
 await check('Standalone',isolated,explicit,3,'confirmed');
 await check('Inside theory',local,explicit,4,'confirmed');
 const inference='Assume P(x). Then Q(y).';
 const noRule=await check('No connecting rule',isolated,inference,3,'invalid');
 assert(!/search is off/i.test(noRule)&&/no proof/i.test(noRule),'Expected a real search miss '+noRule);
 const rule='Theory 1 (Rules).\nFormulators 1.1. P(), Q(), x, y.\nAxiom 1.2. If P(x) then Q(y).\nArgument 1.3.';
 await check('With connecting rule',rule,inference,3,'confirmed');
 const detail=await check('Empty slot',isolated,'Let a() be arbitrary. Suppose (a()). Then (a()).',2,'invalid');
 assert(!/search is off/i.test(detail),'An enabled slider was ignored '+detail);
 assert(detail.includes('[a[]] declares a formulator')&&detail.includes('[[a[]]]'),'Missing slot explanation '+detail);
 const name=await check('Nullary',isolated,'Let a be arbitrary. Suppose [a]. Then [a].',3,'invalid');
 assert(name.includes('[a] declares a formulator')&&name.includes('[[a]]'),'Missing name explanation '+name);
 await check('Raw slots',isolated,'Let a() be arbitrary. Suppose [[a[]]]. Then [[a[]]].',2,'confirmed');
 const off=await check('Disabled',isolated,'Suppose [[d]]. Then [[d]].',0,'invalid');
 assert(/search is off/i.test(off),'Disabled search was not explained '+off);
 return {standalone:true,local:true,scoped:true,slider:true,raw:true,rule:true,unprovable:true}
}finally{Worker.prototype.postMessage=send}
