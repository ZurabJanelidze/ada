// Exercise the interactive reference and per-view zoom with tools/preview_test.py.
const get=id=>document.getElementById(id),sel=s=>document.querySelector(s);
await until(()=>get('languageMode')&&get('stopCompute').disabled&&!get('editorSplash'),60000);
if(get('autoRecheck').getAttribute('aria-checked')==='true')get('autoRecheck').click();
const input=get('upload'),dt=new DataTransfer();
const sample=`Theory 1 (A star chart).
# Section (Observations):
Formulators 1.1. Bright(), Near(), Listed().
Axiom 1.2. For any x, if Bright(x), Near(x) then Listed(x).
Theorem 1.3. For any x, if Bright(x) then (Near(x) implies Listed(x)).
Let x be such that Bright(x). Assume Near(x). Conclude by Axiom 1.2 with x: Listed(x). We have shown that if Near(x) then Listed(x). We have shown that for any x, if Bright(x) then (Near(x) implies Listed(x)). QED.`;
dt.items.add(new File([sample],'Sky.ada',{type:'text/plain'}));
input.files=dt.files;await input.onchange({target:input});await until(()=>get('stopCompute').disabled);
const change=lang=>{get('languageMode').value=lang;get('languageMode').dispatchEvent(new Event('change'))};
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const pane=get('languageView'),toolbar=sel('#source .toolbar'),node=sel('.cm-content');
const view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const original=view.state.doc,status=get('checkStatus').textContent;
const ready=async()=>until(()=>sel('.explicitRow .explicitExpression')||sel('#languageView .pythonProofCode'),45000);
const all=s=>[...document.querySelectorAll(s)];
const ref=get('commandReference'),ql=get('commandQuery'),cat=get('commandCategory'),topic=get('commandTopic'),picker=get('nbZoom');
const items=()=>all('.crSection:not([hidden]) details:not([hidden]) summary');
const query=s=>{ql.value=s;ql.dispatchEvent(new Event('input'))};
const choose=(b,s)=>{b.value=s;b.dispatchEvent(new Event('change'))};
const zoom=s=>choose(picker,String(s));
const size=(s)=>parseFloat(getComputedStyle(sel(s)).fontSize);
const rect=n=>n.getBoundingClientRect();
const layout=()=>[sel('footer'),toolbar,ref,get('commandResults')].map(n=>[n.id,n.clientWidth,n.scrollWidth]);
get('showCommands').click();await wait(170);
const checkLayout=()=>{
 for(const [id,width,scroll] of layout())assert(width>0&&scroll<=width+1,'Overflow in '+id+' '+width+'/'+scroll);
 for(const id of ['zoomIn','zoomOut','nbZoom','showCommands','commandQuery','closeReference']){
   const b=get(id),r=rect(b);
   assert(r.width&&b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),'Cannot reach '+id)
 }
};
assert(!ref.hidden&&document.activeElement===ql,'No search field focus');
checkLayout();
const count=items().length;
assert(count>600&&cat.options.length===5,'Incomplete reference');
const categories='Sections|Expressions|Arguments|Legacy syntax';
assert([...cat.options].slice(1).map(o=>o.value).join('|')===categories,'Unexpected category options');
const groupsShown=()=>all('.crSection:not([hidden])').map(g=>g.querySelector('h3 span').textContent);
const legacy='Legacy syntax';
assert(cat.options[cat.length-1].textContent===legacy&&groupsShown().at(-1)===legacy,'Legacy category is out of order');
const historical=['Extension','Notation','_ · input place','Reserve:','Definition','Definition (Axiom)','Definition (Theorem)',
 'Introduce','Proof (…)','Compute …','Cluster','End Cluster','Subcluster','End Subcluster','@…(…)','@prefix.…','@…(…) as …','… -> …','… => …'];
choose(cat,legacy);
const oldNames=items().map(n=>n.textContent);
assert(historical.every(n=>oldNames.includes(n)),'Missing historical command');
assert(!oldNames.includes('Proof.')&&!oldNames.includes('Prove …'),'Moved current proof syntax');
query('Extension');
assert(items().length===1&&items()[0].textContent==='Extension','Legacy search failed');
const ext=items()[0];ext.click();
await until(()=>ext.parentNode.querySelector('.crBody p'));
assert(ext.parentNode.innerText.includes('Theory: Arrows.')&&ext.parentNode.innerText.includes('Inherit Theory 1.'),'Missing replacement');
ext.click();
query('');choose(cat,'');
for(const name of oldNames)assert(items().filter(n=>n.textContent===name).length===1,'Duplicate entry '+name);
for(const s of ['proof','definition','introduce','cluster','@','#']){
 query(s);
 const list=groupsShown();
 assert(list.length>1&&list.at(-1)===legacy,'Legacy syntax should follow the current matches for '+s)
}
query('');assert(groupsShown().join('|')===categories,'Order changed on clearing search');
for(const [category,labels] of [
 ['Sections',['Theory','Argument','Theorem','Reserve: …','Formulators','Axiom-Definition','Section','Proof.','QED.']],
 ['Expressions',['Bright()','P(…)','If … then …','… and …','… ∧ …','\\frac{…}{…}','\\sqrt{…}']],
 ['Arguments',['Let … be arbitrary','Assume …','Conclude by …','Prove …','with …','@  ·  find a line']]
]){
 choose(cat,category);
 assert(!topic.hidden&&topic.options.length>6,'Missing topics for '+category);
 const names=items().map(s=>s.textContent);
 for(const label of labels)assert(names.includes(label),category+' missing '+label);
 assert(groupsShown().join('|')===category,'Other categories visible');
 checkLayout()
}
choose(cat,'');
for(const [text,first] of [['Theory.','Theory'],['ARGUMENT','Argument'],['Theorem','Theorem'],['if','If … then …'],
 ['let ... be arbitrary','Let … be arbitrary'],['QED','QED.'],['proof.','Proof.'],['\\alpha','\\alpha'],['#','# · comment']]){
 query(text);
 const n=items()[0];
 assert(n?.textContent.startsWith(first),'Search '+text+' returned '+n?.textContent);
 n.click();await until(()=>n.parentNode.querySelector('.crBody p'));
 assert(n.parentNode.querySelector('.crExample code')?.textContent.length,'Missing example for '+text);
 n.click();
}
query('bullet points');
const bullet=items().find(n=>n.textContent.includes('bullets within a statement'));
assert(bullet,'Missing Shift+Enter example');
bullet.click();await until(()=>bullet.parentNode.querySelector('.crExample code'));
const sampleLines=bullet.parentNode.querySelector('.crExample code').textContent.split('\n');
assert(sampleLines.length===6&&sampleLines[1]==='- P(a,b)'&&sampleLines[4]==='then',
 'Bullet list lost visual line breaks in the command reference');
bullet.click();
query('existential');assert(items().some(n=>n.textContent==='There exists …'),'Search by meaning');
query('');choose(cat,'Expressions');choose(topic,'Pinned formulators');
assert(items().length===3&&items().some(n=>n.textContent==='Bright()'),'Formulator catalogue');
query('unrecognised-command-for-test');assert(!items().length&&!sel('.crEmpty').hidden,'Empty results');
sel('.crEmpty button').click();assert(items().length===count&&ql.value===''&&cat.value==='','Bad reset');
for(const entry of items())entry.parentNode.open=true;
await until(()=>all('.crExample code').length===count);
assert(all('.crBody p').every(p=>p.textContent.trim().length>10),'Missing explanation');
for(const entry of items())entry.parentNode.open=false;
get('closeReference').click();
assert(ref.hidden,'Pane stayed open');
get('viewMenu').click();get('viewCommands').click();
assert(!ref.hidden&&get('showCommands').getAttribute('aria-expanded')==='true','View toggle failed');
ql.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
assert(ref.hidden,'Escape failed');
get('helpMenu').click();get('helpCommands').click();
query('let … be arbitrary');items()[0].click();
const desired={source:1.25,ada:1.5,python:1.75,notebook:1.1};
for(const mode of Object.keys(desired)){
 change(mode);
 const nb=mode==='notebook';
 if(nb)await until(()=>sel('.nbHit[data-line="3"]'),35000);
 if(mode==='ada'||mode==='python')await ready();
 const current=()=>nb?rect(sel('.nbPaper')).width:size(mode==='source'?'.cm-scroller':mode==='ada'?'.explicitExpression':'.pythonProofCode');
 const normal=current();
 if(nb){
   assert(picker.value==='auto','Notebook lost Auto');
   zoom('fit');await wait(140);
   assert(pane.scrollWidth<=pane.clientWidth+1,'Fit width scrolls horizontally');
   zoom(1)
 }
 const base=current();get('zoomIn').click();await wait(130);
 assert(current()>base,mode+' did not enlarge');
 get('zoomOut').click();get('zoomOut').click();await wait(130);
 assert(current()<base,mode+' did not shrink');
 zoom(.4);assert(get('zoomOut').disabled,'Minimum zoom not enforced');
 zoom(3);assert(get('zoomIn').disabled,'Maximum zoom not enforced');
 zoom(desired[mode]);await wait(180);
 assert(Math.abs(current()/base-desired[mode])<.01,mode+' wrong zoom from '+normal);
 assert(!ref.hidden&&ql.value==='let … be arbitrary','Lost pane on view switch');
 checkLayout()
}
for(const [mode,n] of Object.entries(desired)){
 change(mode);assert(Number(picker.value)===n,'Lost '+mode+' zoom');
}
await until(()=>sel('.nbHit[data-line="3"]'),35000);
sel('.nbHit[data-line="3"]').scrollIntoView({block:'center'});await wait(200);
// A manual writing preference narrows an open reference. It must not
// force the panel open or discard the search when already in that group.
get('closeReference').click();
// Notebook updates the reference category in the next animation frame.
const mode=async id=>{choose(get('nbMode'),id);await new Promise(requestAnimationFrame)};
await mode('deductions');
assert(ref.hidden,'Mode changed the visibility of the reference');
get('showCommands').click();
assert(cat.value==='Arguments','Opening the reference missed the selected mode');
query('let');await mode('deductions');
assert(ql.value==='let'&&items().length,'Lost the query in the same category');
await mode('expressions');
assert(cat.value==='Expressions'&&!ql.value,'Mode did not change to Expressions');
await mode('sections');assert(cat.value==='Sections','Mode did not change to Sections');
await mode('auto');assert(cat.value==='','Auto did not return to all categories');
assert(view.state.doc===original&&status===get('checkStatus').textContent,'Reading preferences changed the draft or proof status');
// Only the selected theory and its ancestors contribute pins. A reserved
// pattern, a proof parameter or an independent branch must not leak in.
change('source');query('');
const library={title:'External',alias:'External',filename:'External.ada',parents:[],inherited:true,
 source:'Theory 1 (External).\nFormulators 1.1. () is finite, Size().\n# Reserve: () is a field'};
const branches=[
 '// @imports '+JSON.stringify([library]),
 'Theory 1 (Parent).','Formulators 1.1. GroupLaws(), () connects ().','# Reserve: () is a ring',
 'Theory 2 (Child).','Inherit Theory 1.','Formulators 2.1. Child().','# Reserve: () is a group, () acts on ()',
 'Theory 3 (Other).','Formulators 3.1. Other().'
].join('\n');
const transfer=new DataTransfer();
transfer.items.add(new File([branches],'Guide.ada',{type:'text/plain'}));
input.files=transfer.files;
await input.onchange({target:input});
await until(()=>get('stopCompute').disabled&&view.state.doc.toString().includes('is a group'));
choose(cat,'Expressions');choose(topic,'Pinned formulators');
const pins=()=>items().map(n=>n.textContent).sort().join('|');
const external=['Size()','() is finite'],parent=[...external,'GroupLaws()','() connects ()'];
for(const [line,templates] of [[7,[...parent,'Child()']],[9,[...external,'Other()']],[3,parent]]){
 view.dispatch({selection:{anchor:view.state.doc.line(line).to}});
 await until(()=>pins()===templates.sort().join('|'))
}
const pin=items().find(n=>n.textContent==='Size()');
pin.click();await until(()=>pin.parentNode.querySelector('.crBody p'));
assert(pin.parentNode.innerText.includes('Inherited')&&pin.parentNode.innerText.includes('External'),'Missing origin');
return {width:innerWidth,count,categories:cat.options.length-1,zoom:JSON.parse(localStorage.getItem('ada-editor-view-zoom'))}
