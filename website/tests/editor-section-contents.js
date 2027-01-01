// Run with tools/preview_test.py against public/editor/index.html?new=1.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle()&&!q('#editorSplash'),30000);
for(const id of ['autoRecheck','insertSteps','nbSuggest'])
 if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const source=()=>view.state.doc.toString();
const lines=[
 'Theory (Maps).','Section (Sets).','Subsection (Types).','Axiom A1.1. [:].',
 ...Array(50).fill('# Another paragraph.'),
 'Subsection (Finite products).','Axiom A2.1. [:].','End Section.',
 'Section (Empty).','End Section.',
 'Section (Functions).','Subsection (Types).','Axiom C1.1. [:].','End Section.',
 'Theory (Other).','Section (Objects).','Subsection (Models).','Axiom A1.1. [:].'
];
const manuscript=lines.join('\n'),upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([manuscript],'Maps.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});
const mode=q('#languageMode'),show=value=>{mode.value=value;mode.dispatchEvent(new Event('change'))};
const hit=n=>q('.nbHit[data-line="'+n+'"]'),field=()=>q('.nbType');
const links=()=>all('.nbPaper > .nbLink.nbSubsectionLink');
const label=a=>a.getAttribute('aria-label');
const ink=n=>[...n.closest('.nbPaper').querySelectorAll(':scope > svg > text')];
// The printed folios start with the first theory, after the front matter.
const page=n=>Number(ink(n).find(t=>+t.getAttribute('y')>780&&/^\d+$/.test(t.textContent))?.textContent);
const box=n=>n.getBoundingClientRect();
const ready=()=>q('.nbNotice')||(idle()&&hit(lines.length));
show('notebook');await until(ready,30000);
assert(!q('.nbNotice'),q('.nbNotice')?.textContent);
const section=name=>lines.indexOf('Section ('+name+').')+1;
const target=lines.indexOf('Subsection (Finite products).')+1;
function check(title){
 const entries=links();
 const expected=[
   ['A1 Types',section('Sets')],['A2 '+title,section('Sets'),target],
   ['C1 Types',section('Functions')],['A1 Models',section('Objects')]
 ];
 assert(entries.length===expected.length,'Expected four contents links, found '+entries.length+' '+entries.map(label));
 for(const [i,[text,parent,line=parent+1]] of expected.entries()){
   const item=entries[i],heading=hit(parent),first=hit(parent+1);
   assert(item.getAttribute('role')==='link'&&item.tabIndex===0,'Inaccessible entry '+text);
   assert(label(item)===text+' · page '+page(hit(line)),'Wrong link or destination '+label(item));
   assert(page(item)===page(heading)&&box(item).top>=box(heading).bottom-1&&
     (page(item)<page(first)||box(item).bottom<=box(first).top+1),'Misplaced contents '+text);
   const printed=ink(item)
     .filter(t=>+t.getAttribute('y')>=item.offsetTop&&+t.getAttribute('y')<=item.offsetTop+item.offsetHeight)
     .map(t=>t.textContent).join('').replace(/\s/g,'');
   assert(printed===text.replace(/\s/g,'')+page(hit(line)),'Wrong printed entry for '+text+' in '+printed)
 }
 assert(all('.nbHit[data-line]').length===lines.length,'Contents created editable lines');
 assert(source()===manuscript.replace('Finite products',title),'Generated text entered the source')
}
check('Finite products');
const link=links()[1];
assert(page(link)<page(hit(target)),'The test needs a link to another page');
link.scrollIntoView({block:'center'});await new Promise(requestAnimationFrame);
const rect=box(link),clientX=rect.left+rect.width/2,clientY=rect.top+rect.height/2;
assert(document.elementFromPoint(clientX,clientY)===link,'Contents link covered by an editable region');
link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,detail:1,clientX,clientY}));
const pane=box(q('#languageView'));
await until(()=>box(hit(target)).top>=pane.top&&box(hit(target)).bottom<=pane.bottom);
assert(!field()&&source()===manuscript,'Following a contents link started an edit');
// Rename a real subsection through its Notebook heading, then force a fresh layout.
hit(target).click();
await until(()=>field()?.dataset.line===String(target)&&document.activeElement===field());
const node=field().firstChild,at=node.textContent.indexOf('products');
assert(at>=0,'Missing editable title '+field().textContent);
getSelection().setBaseAndExtent(node,at,node,at+'products'.length);
assert(document.execCommand('insertText',false,'sums'),'Could not edit subsection');
field().dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
await until(()=>links().some(a=>label(a).startsWith('A2 Finite sums ·')));
check('Finite sums');
show('source');await until(()=>!q('.nbPaper'));
show('notebook');await until(ready);
check('Finite sums');
return {entries:links().map(label),navigation:true,rename:true,sourcePreserved:true}
