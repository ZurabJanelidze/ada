// Run with tools/preview_test.py. A preview never commits a reading.
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const idle=()=>q('#stopCompute')?.disabled;
await until(()=>q('#rewriteWithLeo')&&idle()&&!q('#editorSplash'),30000);
if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
q('#languageMode').value='source';q('#languageMode').dispatchEvent(new Event('change'));
const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
const lines=[
 'Theory 1 (Rewriting).',
 'Formulators 1.1. a, P().',
 '# An untouched comment.',
 'Theorem 1.2. If P(a) then P(a).',
 'Assume P(a). Conclude P(a). QED.'
];
const settings={enabled:true,writer:'leo',templateSyntax:'latex',entries:[]};
const files=new DataTransfer(),upload=q('#upload');
files.items.add(new File(['// @displays v1 '+JSON.stringify(settings)+'\n'+lines.join('\n')],'Rewriting.ada',{type:'text/plain'}));
upload.files=files.files;await upload.onchange({target:upload});await until(idle);
const menu=q('#rewriteWithLeo');
const selected=()=>q('.leoRewriteOption[aria-selected="true"]');
const choice=id=>q('.leoRewriteOption[data-id="'+id+'"]');
const current=()=>q('.leoRewriteOption:has(small)')?.dataset.id;
const reading=()=>q('#leoRewritePreview .leoReading')?.textContent;
const press=(node,key,extra={})=>node.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,key,...extra}));
const select=()=>{const p=view.state.doc.line(5).from;view.focus();view.dispatch({selection:{anchor:p+1,head:p+4}})};
async function open(){
 q('#viewMenu').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
 assert(menu.getClientRects().length,'Leo action missing under View');
 menu.click();
 await until(()=>q('#dialog').open&&selected());
 assert(q('#body').scrollWidth<=q('#body').clientWidth+1,'Horizontal dialog overflow')
}
async function close(button){
 const done=new Promise(resolve=>q('#dialog').addEventListener('close',resolve,{once:true}));
 q(button).click();await done
}
const doc=()=>view.state.doc.toString();
select();const initial=view.state.selection.main;
await open();
const choices=all('.leoRewriteOption').map(n=>n.dataset.id);
assert(choices.includes('original')&&choices.length>1,'No wording alternatives '+choices);
const alternative=choices.find(id=>id==='leo')||choices.find(id=>id!=='original');
assert(current()==='original','Initial reading should preserve the wording typed');
choice('original').click();
const original=reading();
assert(original.startsWith('Proof. ■')&&original.endsWith('□')&&original.match(/Proof\./g)?.length===1,'Missing or duplicated preview boundaries '+original);
assert(original.includes('Assume')&&q('#applyLeoRewrite').textContent==='Keep wording','Missing original wording '+original);
press(choice('original'),'ArrowRight');
assert(selected().dataset.id!=='original','Arrow keys did not change the reading');
choice(alternative).click();
const other=reading();
assert(other.startsWith('Proof. ■')&&other.endsWith('□'),'Alternative lost proof markers');
assert(other&&other!==original,'Duplicate or empty preview '+other);
await close('#cancelLeoRewrite');
assert(doc()===lines.join('\n')&&initial.eq(view.state.selection.main),'Cancel changed the text or selection');
select();await open();choice(alternative).click();await close('#applyLeoRewrite');
const applied=doc();
assert(applied!==lines.join('\n')&&applied.startsWith(lines.slice(0,-1).join('\n')+'\n'),'Rewrite touched other lines or did not apply');
select();await open();
choice('original').click();
assert(reading()===other,'Chosen wording was not retained');
assert(!choice(alternative),'Rewriting again would offer the same text twice');
await close('#applyLeoRewrite');
assert(doc()===applied,'Reapplying the current wording changed the source');
view.focus();
press(cm,'z',{code:'KeyZ',metaKey:/Mac|iPhone|iPad/.test(navigator.platform),ctrlKey:!/Mac|iPhone|iPad/.test(navigator.platform)});
assert(doc()===lines.join('\n'),'Undo did not restore the original wording '+doc());
const mode=q('#languageMode');
mode.value='notebook';mode.dispatchEvent(new Event('change',{bubbles:true}));
const hit='.nbHit[data-line="5"]';
await until(()=>q(hit),30000);q(hit).click();
await until(()=>q('.nbType')?.dataset.line==='5');
const before=q('.nbType').textContent;
getSelection().setBaseAndExtent(q('.nbType').firstChild,8,q('.nbType').firstChild,11);
const mac=menu.getAttribute('aria-keyshortcuts').startsWith('Meta');
press(q('.nbType'),'l',{code:'KeyL',metaKey:mac,ctrlKey:!mac,altKey:true});
await until(()=>q('#dialog').open&&selected());
assert(current()==='original'&&reading()===other,'Notebook preview differs');
await close('#cancelLeoRewrite');
await until(()=>document.activeElement===q('.nbType'));
assert(q('.nbType').textContent===before&&getSelection().toString()===before.slice(8,11),'Lost the notebook selection');
// An explicit heading and nested argument use different marks. The
// transcript retains the raw delimiters even after inspecting a preview.
mode.value='source';mode.dispatchEvent(new Event('change',{bubbles:true}));
const nested='Proof. Assume P(a). \\+ Suppose P(a). Then P(a). \\- Conclude P(a). QED.';
const {from,to}=view.state.doc.line(5);
view.dispatch({changes:{from,to,insert:nested},selection:{anchor:from+8}});
await open();choice('original').click();
assert(reading().match(/Proof\./g)?.length===1&&reading().match(/[■▪▫□]/g)?.join('')==='■▪▫□','Wrong nested proof markers '+reading());
await close('#cancelLeoRewrite');
assert(view.state.doc.line(5).text===nested,'Preview changed proof markers');
return {choices,preview:true,source:true,notebook:true,idempotent:true,restore:true,nesting:true}
