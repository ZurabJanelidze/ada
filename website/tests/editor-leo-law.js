// Run with tools/preview_test.py on the editor or public/publication.html.
// The assertion takes a verb, the object of "Suppose" does not.
const q=s=>document.querySelector(s),assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const law='Law of Excluded Middle',note='Compare Law of Excluded Middle iff Truth in this note.';
const source=['Theory 1 (Laws).',
 '# '+note,
 'Theorem 1.1. Law of Excluded Middle iff for any x, X(), we have (X(x) is false or X(x)).',
 'Assume Law of Excluded Middle. Conclude Truth. QED.',
 'Theorem 1.2. For any x, X(), if Law of Excluded Middle, (X(x) is false) is false then X(x).',
 'Theorem 1.3. The Law of Excluded Middle holds iff Truth.',
 'Theorem 1.4. Law of Excluded Middle.',
 'Assume Law of Excluded Middle, X(x). Conclude Law of Excluded Middle. QED.',
 'Theorem 1.5. If P then (Law of Excluded Middle or Q).',
 'Theorem 1.6. For any P(), we have Law of Excluded Middle iff P(x).',
 'Theorem (Law of Excluded Middle) 1.7. F(Law of Excluded Middle).',
 'Theorem 1.8. For any p, q, P(), Q(), if Law of Excluded Middle then (P(p) ⇔ Q(q)) ⇔ ((P(p) ∧ Q(q)) ∨ (¬P(p) ∧ ¬Q(q))).',
 'Theorem 1.9. For any p, q, P(), if Law of Excluded Middle then P(p).',
 'Theorem 1.10. For any p, P(), if Law of Excluded Middle then ∀(p)(P(p)).',
 'Theorem 1.11. For any p, q, we have ((p = q) iff (for any P(), we have (P(p) ⇔ P(q)))).',
 'Theorem 1.12. For any p, q, we have ((p = q) iff (for any P(), Q(), we have (P(p) iff P(q)))).'
].join('\n');
const wiki=location.pathname.endsWith('/publication.html');
async function reading(writer){
 const settings={enabled:true,writer,templateSyntax:'latex',entries:[],renderAll:true};
 const raw='// @displays v1 '+JSON.stringify(settings)+'\n'+source;
 if(wiki){
   const model=await adaPublicationView(raw,[]);
   return model.blocks.filter(b=>['comment','paragraph','proof'].includes(b.kind)).map(
     b=>b.runs.map(r=>r.text??r.tex??'').join(''))
 }
 const idle=()=>q('#stopCompute')?.disabled;
 await until(()=>q('#languageMode')&&idle()&&!q('#editorSplash'),30000);
 if(q('#autoRecheck').getAttribute('aria-checked')==='true')q('#autoRecheck').click();
 const input=q('#upload'),files=new DataTransfer();
 files.items.add(new File([raw],writer+'.ada',{type:'text/plain'}));
 input.files=files.files;await input.onchange({target:input});await until(idle);
 const click=HTMLAnchorElement.prototype.click;
 let file;
 HTMLAnchorElement.prototype.click=function(){
   if(this.download.endsWith('.tex'))file=fetch(this.href).then(r=>r.text());
   else click.call(this)
 };
 try{
   q('#exportLatex').click();await until(()=>file,30000);
   const latex=await file;
   const cm=q('.cm-content'),view=cm.cmView?.view||cm.cmView?.rootView?.view||cm.cmTile?.root?.view;
   assert(view.state.doc.toString()===source,'Changed the original spelling of the law');
   return latex.split('\n').filter(s=>/^\\ada(?:step|proofstep|comment)\{/.test(s))
 }finally{HTMLAnchorElement.prototype.click=click}
}
const leo=await reading('leo'),anna=await reading('anna');
for(const rows of [leo,anna]){
 assert(rows.length===15,'Unexpected paragraph count '+JSON.stringify(rows));
 assert(rows[0].includes(note),'Commentary changed '+rows[0]);
 assert(rows[4].includes(law+' holds iff Truth.')&&(rows[4].match(/\bholds\b/g)||[]).length===1,
   'Duplicated the verb '+rows[4])
}
assert(leo[1].includes('The '+law+' holds iff '),'Missing verb in first clause '+leo[1]);
assert(leo[2].includes('Suppose the '+law+'.'),'Treated a noun phrase as an assertion '+leo[2]);
assert(/\b[Ii]f the Law of Excluded Middle holds\b/.test(leo[3]),'Missing verb in compound premise '+leo[3]);
assert(leo[5].includes('The '+law+' holds.'),'Missing standalone verb '+leo[5]);
assert(leo[6].includes('Suppose that the '+law+' holds and ')&&leo[6].includes('Thus the '+law+' holds.'),
       'Wrong compound assumption or conclusion '+leo[6]);
assert(!leo[7].includes('holds')&&!leo[9].includes('holds'),'Rewrote nested expression, name or argument');
assert(leo[8].includes('the '+law+' holds iff ')&&!leo[8].includes('that the '+law),
       'Dangling conjunction after the universal opening '+leo[8]);
const always='Assuming the '+law+', the following always holds:';
assert(leo[10].includes(always)&&!leo[10].includes('for any')&&leo[10].includes('Q(q)'),'Missing universal qualification '+leo[10]);
for(const i of [11,12])assert(!leo[i].includes(always)&&leo[i].includes('for any'),'Omitted an unused or shadowed input '+leo[i]);
assert(!leo[13].includes('for any')&&leo[13].includes(' always holds')&&leo[13].includes('P(p)')&&leo[13].includes('P(q)'),
       'Missing inner universal '+leo[13]);
if(!wiki)assert(/\\adaexpr\{[^]*P\(p\)\\textrm\{ iff \}P\(q\)/.test(leo[13]),'Predicate in prose '+leo[13]);
assert(/\\forall|∀/.test(leo[14])&&leo[14].includes('Q()')&&!anna[13].includes('always holds'),'Lost unused binder or changed Anna');
assert(anna[1].includes(law+' iff ')&&anna[2].includes('Assume '+law+'.')&&
       anna[3].includes('if '+law+',')&&!anna.slice(1,4).some(line=>line.includes('holds')),
       'Leo’s wording leaked to another writer '+JSON.stringify(anna));
return {wiki,latex:!wiki,assertions:true,assumption:true,commentary:true,otherWriter:true}
