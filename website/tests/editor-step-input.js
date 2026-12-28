const q=s=>document.querySelector(s),id=k=>document.getElementById(k),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>q('.cm-content')&&q('#stopCompute')?.disabled,30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
const node=q('.cm-content'),view=node.cmView?.view||node.cmView?.rootView?.view||node.cmTile?.root?.view;
const source=()=>view.state.doc.toString(),read=n=>view.state.doc.line(n).text;
const head='Theory 1 (Sample).\nFormulators 1.1. a.\nAxiom 1.2. a.\nTheorem 1.3. a.\n';
const change=(lang)=>{id('languageMode').value=lang;id('languageMode').dispatchEvent(new Event('change'))};
const initial=head+'Conclude a. Conclude a. [1.3.3] Assume a. Conclude a. Conclude a. Conclude a. [1.3.7] Conclude as in [1.3.3]. Conclude as in [1.3.7]. We have shown that if a then a. [1.3.10] Conclude a. QED.';
const open=async raw=>{const input=q('#upload'),dt=new DataTransfer();dt.items.add(new File([raw],'Steps.ada',{type:'text/plain'}));input.files=dt.files;await input.onchange({target:input});await until(()=>q('#stopCompute').disabled)};
const type=()=>q('.nbType'),sel=(a,b=a)=>getSelection().setBaseAndExtent(type().firstChild,a,type().firstChild,b);
const key=key=>type().dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
const write=text=>assert(document.execCommand('insertText',false,text),'No text focus');
const ink=()=>Array.from(document.querySelectorAll('.nbPaper>svg'),n=>n.textContent).join('').replace(/\s/g,'');
const hit=async n=>{const s='.nbHit[data-line="'+n+'"]';await until(()=>q(s));q(s).click()};
await open(initial);await wait(200);
assert(source()===initial,'Opening a proof changed the stored numbers');
change('notebook');await hit(5);
const text=type().textContent;
assert(text.includes('(Conclusion 6) Conclude as in Assumption 1. Conclude as in Conclusion 6.')&&
 text.includes('(Conclusion 9) Conclude a.')&&!text.includes('['),'Nested step projection '+text);
const at=text.indexOf('(Conclusion 6)'),add='Conclude a. ';
sel(at);
for(const c of add)write(c);
const moved=text.slice(0,at)+add+text.slice(at).replaceAll('Conclusion 6','Conclusion 7').replace('(Conclusion 9)','(Conclusion 10)');
assert(type().textContent===moved,'Inserting before a nested step '+type().textContent);
assert(getSelection().focusOffset===at+add.length,'The caret left the inserted text');
assert(read(5).includes('[1.3.8] Conclude as in [1.3.3]. Conclude as in [1.3.8].')&&
 read(5).includes('[1.3.11] Conclude a.'),'Wrong stored targets '+read(5));
await until(()=>ink().includes('ConcludeasinConclusion7.'));
sel(at,at+add.length);assert(document.execCommand('delete'),'Deletion failed');
assert(source()===initial&&type().textContent===text,'Deletion left stale references '+read(5));
const refer=text.lastIndexOf('Conclusion 6');
sel(refer,refer+'Conclusion 6'.length);
for(const c of 'Conclusion 6')write(c);
assert(source()===initial&&type().textContent===text,'Typing a nested reference '+read(5));
if(id('nbSuggest').getAttribute('aria-checked')!=='true')id('nbSuggest').click();
sel(refer,refer+'Conclusion 6'.length);write('St');
const items=()=>[...document.querySelectorAll('#nbOptions [role=option]')];
await until(()=>items().some(n=>n.firstChild.textContent==='Conclusion 6'));
assert(!items().some(n=>n.firstChild.textContent==='Conclusion 8'),'Offered a later step');
items().find(n=>n.firstChild.textContent==='Conclusion 6').click();
assert(source()===initial,'Selected the wrong suggestion '+read(5));
const opener=text.indexOf('(Assumption 1)');
sel(opener);write(add);
assert(type().textContent.includes('(Conclusion 7) Conclude as in Assumption 1. Conclude as in Conclusion 7.')&&
 type().textContent.includes('(Conclusion 10) Conclude a.'),'Insertion above opener '+type().textContent);
sel(opener,opener+add.length);document.execCommand('delete');
assert(source()===initial,'Removing an outer step changed a nested reference '+read(5));
const clipboardData=new DataTransfer();
clipboardData.setData('text/plain',text.slice(at,text.indexOf('We have shown')));
sel(text.indexOf('We have shown'));
type().dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
assert(type().textContent.includes('(Conclusion 8) Conclude as in Assumption 1. Conclude as in Conclusion 8.')&&
 read(5).includes('[1.3.9] Conclude as in [1.3.3]. Conclude as in [1.3.9].'),'Notebook copied the old target '+read(5));
sel(text.indexOf('We have shown'),type().textContent.indexOf('We have shown'));
document.execCommand('delete');
assert(source()===initial,'Removing a copied block changed the original '+read(5));
sel(at);key('Enter');
await until(()=>view.state.doc.lines===6);
assert(type().textContent.startsWith('(Conclusion 6)'),'Split reset the subproof '+type().textContent);
sel(0);write(add);
assert(read(6).includes('[1.3.8] Conclude as in [1.3.3]. Conclude as in [1.3.8].')&&
 type().textContent.includes('Conclude as in Conclusion 7.'),'Separate line '+read(6));
change('source');await open(initial);await wait(150);
const pos=source().lastIndexOf('[1.3.7]');
view.dispatch({selection:{anchor:pos,head:pos+7}});
for(const c of 'Conclusion 6')view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'});
assert(source()===initial,'Typing in Source targeted the opener '+read(5));
const paste=(from,to,insert)=>view.dispatch({changes:{from,to,insert},userEvent:'input.paste'});
paste(head.length,source().length,text.slice('Proof. '.length));
assert(source()===initial,'Pasting into Source changed the proof '+read(5));
// Relocate a pair of steps with an internal link. The old Conclusion 6
// still exists, so matching just the first occurrence would look valid.
const dest=initial.indexOf('We have shown');
paste(dest,dest,'(Conclusion 6) Conclude as in Assumption 1. Conclude as in Conclusion 6. ');
assert(read(5).includes('[1.3.9] Conclude as in [1.3.3]. Conclude as in [1.3.9].')&&
 read(5).includes('[1.3.7] Conclude as in [1.3.3]. Conclude as in [1.3.7].'),'Pasted step refers to the original '+read(5));
const settings={enabled:true,templateSyntax:'latex',entries:[],implicitPremises:[{theory:'1',enabled:true}]};
const raw=head+'[1.3.1] Let x, y, F() be such that x = y, F(x). ';
await open('// @displays v1 '+JSON.stringify(settings)+'\n'+raw+'QED.');
paste(raw.length,source().length,'Conclude by Assumption 1#1 with F(): F(y). QED.');
assert(source()===raw+'Conclude by [1.3.1]#4 with F(): F(y). QED.','Pasted selector '+read(5));
const legacy=head+'Assume a. Conclude as in Assumption 1.3.1. Conclude as in Conclusion 1.3.2. We have shown that if a then a. QED.';
await open(legacy);
const visible=()=>node.innerText.replace(/\s+/g,'');
assert(visible().includes('ConcludeasinAssumption1.ConcludeasinConclusion1.'),'Legacy citations in Source '+visible());
const place=legacy.indexOf('Conclude as in Assumption');
paste(place,place,'Then a. ');
assert(source()===legacy.replace('Conclusion 1.3.2','Conclusion 1.3.3').replace('Assume a.','Assume a. Then a.')&&
 visible().includes('ConcludeasinConclusion2.'),'Legacy insertion '+read(5));
q('#undo').click();
assert(source()===legacy,'Legacy undo '+read(5));
view.dispatch({selection:{anchor:legacy.indexOf('Conclusion 1.3.2'),head:legacy.indexOf('Conclusion 1.3.2')+'Conclusion 1.3.2'.length}});
for(const c of 'Conclusion 1')view.dispatch({...view.state.replaceSelection(c),userEvent:'input.type'});
assert(source()===legacy,'Legacy source retyping '+read(5));
change('notebook');await hit(5);
const edit=type().textContent;
assert(edit.includes('Conclude as in Assumption 1. Conclude as in Conclusion 1.'),'Legacy citations in Notebook '+edit);
sel(edit.lastIndexOf('Conclusion 1'),edit.lastIndexOf('Conclusion 1')+'Conclusion 1'.length);
for(const c of 'Conclusion 1')write(c);
assert(source()===legacy,'Legacy retyping '+read(5));
sel(edit.lastIndexOf('Conclusion 1'),edit.lastIndexOf('Conclusion 1')+'Conclusion 1'.length);
for(const c of 'Step 1.1')write(c);
assert(source()===legacy&&type().textContent===edit,'Legacy nested path retyping '+read(5));
return {legacy:true,source:true,notebook:true,nested:true,split:true,caret:true,paste:true,selectors:true}
