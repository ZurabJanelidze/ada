// Exercise automatic checking while typing in a long Notebook, with a checked proof already loaded.
const q=s=>document.querySelector(s),idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('.cm-content')&&idle(),30000);
for(const id of ['autoRecheck','insertSteps'])if(q('#'+id)?.getAttribute('aria-checked')==='true')q('#'+id).click();
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=['Theory 1 (Checking).','Formulators 1.1. a, P(), Q(), U().','Axiom 1.2. P(a).','Axiom 1.3 (Implication). For any x, if P(x) then Q(x).','Theorem 1.4. Q(a).','Conclude by Implication with a: Q(a). QED.'];
for(let n=5;n<70;n++)lines.push('Theorem 1.'+n+'. P(a).','Conclude P(a). QED.');
const upload=q('#upload'),files=new DataTransfer();
files.items.add(new File([lines.join('\n')],'Auto.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const mode=q('#languageMode'),field=()=>q('.nbType'),hit=q=>document.querySelector('.nbHit[data-line="'+q+'"]');
mode.value='notebook';mode.dispatchEvent(new Event('change'));
await until(()=>hit(6),30000);
const button=()=>q('.nbRight[data-line="5"] .nbVerdict'),state=()=>button()?.dataset.state;
button().click();await until(()=>idle()&&state()==='confirmed',30000);
if(q('#autoRecheck').getAttribute('aria-checked')!=='true')q('#autoRecheck').click();
await wait(500); await until(idle,30000);
hit(6).scrollIntoView({block:'center'});hit(6).click();await until(()=>field()===document.activeElement);
async function enter(text,wanted){
 const node=field(),start=node.textContent.indexOf('Conclude'),end=node.textContent.indexOf('. QED.');
 getSelection().setBaseAndExtent(node.firstChild,start,node.firstChild,end);
 if(!document.execCommand('insertText',false,text))throw Error('no input');
 await wait(500);
 try{await until(()=>idle()&&state()===wanted,14000)}
 catch{throw Error('Wanted '+wanted+' got '+state()+' '+button().title+' '+view.state.doc.line(6).text)}
 const raw=view.state.doc.line(6).text;
 if(raw!==text+'. QED.')throw Error(raw)
}
await enter('Conclude Q(a) by citation','confirmed');
await enter('Conclude U(a) by citation. Conclude Q(a) by application of inference','invalid');
await enter('Conclude Q(a) by application of inference','confirmed');
return {automatic:true, fallback:true,missingPremiseRejected:true, recovered:true};
