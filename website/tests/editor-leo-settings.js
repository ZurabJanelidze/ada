// Run with tools/preview_test.py in the interactive editor. Reader choices
// must survive a writer change, including one made after reopening the file.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#chooseWriter')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=[
 'Theory 1 (A reading).',
 'Theorem 1.1. For any x, y, F() if x = y, F(x) then F(y).',
 '[1.1.1] Let x, y, F() be such that x = y, F(x). Conclude by [1.1.1]#4 with F(): F(y). QED.'
].join('\n');
const displays={enabled:true,templateSyntax:'latex',entries:[],showPartNumbers:true,showSpecialisations:true,
 textStyles:{theorem:{colour:'#341487',style:'bold'}},implicitPremises:[{theory:'1',enabled:false,exceptTokens:['z']}]};
const unchanged=()=>assert(view.state.doc.toString()===source,'A writer change modified a declaration or proof');
const change=(node,value)=>{node.value=value;node.dispatchEvent(new Event('change',{bubbles:true}))};
async function upload(text,name){
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([text],name,{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);unchanged()
}
async function download(){
 const click=HTMLAnchorElement.prototype.click;
 let file;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.ada'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   q('#file').click();all('#pop button').find(b=>b.textContent.includes('Download source')).click();
   await until(()=>file);const text=await file;
   assert(text.endsWith(source),'The saved file lost the original proof');
   return {text,settings:JSON.parse(text.match(/^\/\/ @displays v1 (.+)$/m)[1])}
 }finally{HTMLAnchorElement.prototype.click=click}
}
async function closeDialog(button){
 const closed=new Promise(resolve=>q('#dialog').addEventListener('close',resolve,{once:true}));
 q(button).click();await closed;unchanged()
}
function toggle(id,checked,locked){
 const b=q('#dialog[open] #'+id);
 assert(b?.disabled===locked&&b.getAttribute('aria-checked')===String(checked),
   id+' expected checked='+checked+', disabled='+locked+', got '+b?.outerHTML)
}
function checkWriter(leo,subsections=false,specialisations=!leo,parts=!leo){
 assert(q('#dsLogicConvention')?.value===(leo?'leo':''),'Wrong writer in settings');
 toggle('dsIndentSubarguments',true,false);
 toggle('dsShowSpecialisations',specialisations,false);
 toggle('dsShowPartNumbers',parts,false);
 toggle('dsShowTheoryNumbers',!leo,leo);
 toggle('dsNumberSections',leo,leo);
 toggle('dsNumberSubsections',!leo&&subsections,leo);
 // Without numbered headings the nesting control is unavailable in either mode.
 toggle('dsNestItemNumbers',leo,leo||!subsections)
}
async function checkCatalogue(leo){
 q('#formulators').click();toggle('fcOmitInputs',leo,leo);await closeDialog('.fcDone')
}
const compact=s=>s.replace(/[\s\u200b]/g,'');
const editor=()=>compact(cm.innerText);
const paper=()=>compact(all('.nbPaper>svg').map(n=>n.textContent).join(''));
function checkInk(text,leo){
 if(leo){
   assert(text.includes('Ifx=yandF(x),thenF(y).')&&text.includes('Supposethatx=yandF(x).'),
     'Leo left explicit repeated declarations in the reading. '+text);
   assert(text.includes('ByAssumption1,weobtainF(y).')&&!/#\d|withF\(\)/.test(text),
     'Leo left citation details visible. '+text)
 }else{
   assert(text.includes('Foranyx,y,F()if')&&text.includes('Letx,y,F()besuchthat')&&
     text.includes('ConcludebyAssumption1#4withF():'),'The original reading was lost. '+text)
 }
 unchanged()
}
change(q('#languageMode'),'source');
await upload('// @displays v1 '+JSON.stringify(displays)+'\n'+source,'Detailed.ada');
await until(()=>editor().includes('ConcludebyAssumption1#4'));checkInk(editor(),false);
await checkCatalogue(false);

// Leaving a preview restores the defaults. A manual subsection choice
// made before applying Leo should survive saving and reopening as well.
q('#displaySettings').click();checkWriter(false);
const select=q('#dsLogicConvention');
change(select,'leo');checkWriter(true);
change(select,'');checkWriter(false);
q('#dsNumberSubsections').click();checkWriter(false,true);
change(select,'leo');checkWriter(true);await closeDialog('#dsApply');
await until(()=>editor().includes('ByAssumption1'));checkInk(editor(),true);
await checkCatalogue(true);
const saved=await download();
assert(saved.settings.writer==='leo','Missing writer on disk');
assert(saved.settings.applyCitationSettings===true,'Leo citation preferences were not applied to hand-formatted proofs');
await upload(saved.text,'Reopened.ada');
await until(()=>editor().includes('ByAssumption1'));checkInk(editor(),true);
await checkCatalogue(true);
change(q('#languageMode'),'notebook');
await until(()=>q('.nbHit[data-line="3"]')||q('.nbNotice'),30000);
assert(!q('.nbNotice'),q('.nbNotice')?.innerText);checkInk(paper(),true);

q('#displaySettings').click();checkWriter(true);
q('#dsShowSpecialisations').click();checkWriter(true,false,true,false);
q('#dsShowPartNumbers').click();checkWriter(true,false,true,true);
q('#dsShowSpecialisations').click();checkWriter(true,false,false,true);
q('#dsShowSpecialisations').click();await closeDialog('#dsApply');
const detailed=await download();
assert(detailed.settings.writer==='leo'&&detailed.settings.showSpecialisations===true&&
 detailed.settings.showPartNumbers===true,'Leo lost detailed settings on save.');
change(q('#languageMode'),'source');
await upload(detailed.text,'Leo-detailed.ada');
await until(()=>editor().includes('ByAssumption1'));
assert(editor().includes('ByAssumption1#1withF()'),'Missing Leo details in source. '+editor());
change(q('#languageMode'),'notebook');
await until(()=>q('.nbHit[data-line="3"]'),20000);
assert(/By(?:Assumption|Assump\.|A\.)1#1withF\(\)/.test(paper()),'Missing Leo details on paper. '+paper());
q('#displaySettings').click();checkWriter(true,false,true,true);
q('#dsShowSpecialisations').click();await closeDialog('#dsApply');
await until(()=>!paper().includes('withF()'),20000);
assert(/By(?:Assumption|Assump\.|A\.)1#1/.test(paper()),'Hiding specialisations also hid part numbers.');
q('#displaySettings').click();checkWriter(true,false,false,true);
q('#dsShowPartNumbers').click();q('#dsShowSpecialisations').click();await closeDialog('#dsApply');
await until(()=>paper().includes('withF()'),20000);
assert(!/#\d+/.test(paper()),'Part numbers still visible. '+paper());
q('#displaySettings').click();checkWriter(true,false,true,false);
change(q('#dsLogicConvention'),'');checkWriter(false,true);await closeDialog('#dsApply');
await until(()=>paper().includes('ConcludebyAssumption1'),20000);checkInk(paper(),false);
change(q('#languageMode'),'source');
await until(()=>editor().includes('ConcludebyAssumption1'));checkInk(editor(),false);
await checkCatalogue(false);
const restored=(await download()).settings;
assert(!restored.writer&&restored.showPartNumbers!==false&&restored.showSpecialisations!==false,
 'Saved citation preferences changed');
assert(restored.showTheoryNumbers!==false&&!restored.numberSections&&restored.numberSubsections&&!restored.nestItemNumbers,
 'Custom numbering changed');
assert(restored.textStyles?.theorem?.colour==='#341487'&&
 restored.implicitPremises?.some(r=>r.theory==='1'&&!r.enabled&&r.exceptTokens?.includes('z')),
 'Custom styles or per-formulator exceptions were lost');
return {preview:true,source:true,notebook:true,restored:true,reopened:true}
