// Run with tools/preview_test.py on public/publication.html.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const scripts=()=>document.querySelectorAll('script[src*="reader-display.js"]').length;
const verifier=window.adaReadingModel;
const displays=logicConvention=>({enabled:true,templateSyntax:'latex',entries:[],logicConvention});
const header=n=>'// @displays v1 '+JSON.stringify(displays(n))+'\n';
const mixed='For any x, if (for any h, b, P(h) iff (for any R(,), if (for any i, j, R(i,j)) then R(h,b))) then P(x).';
const source=['Theory 1 (Parent).','Formulators 1.1. P(), Q().','Theorem 1.2 (Parent result). '+mixed].join('\n');
const parent={title:'Parent',alias:'Parent',filename:'Parent.ada',publicationId:'parent',
 inherited:true,parents:[],source,displays:displays(3)};
const raw=['// @imports '+JSON.stringify([parent]),'Theory 2 (Child).',
 'Theorem 2.1. '+mixed,
 'Conclude as in Parent.Theorem 1.2. QED.'].join('\n');
const child=await adaPublicationView(raw,['parent']);
const before=JSON.stringify(child.verification);
assert(scripts()===1&&window.adaReadingModel===verifier,'Default notation should use the display reader and leave the verifier intact.');
const selected=header(1)+source;
const [book,second,third,withTeX]=await Promise.all([adaPublicationView(selected,[]),
 adaPublicationView(header(2)+source,[]),adaPublicationView(header(3)+source,[]),
 adaPublicationView(selected+'\n// @latex '+JSON.stringify('A note about $x$.'),[])]);
assert(scripts()===1&&window.adaReadingModel===verifier,'The reader must be shared without replacing the verifier.');
const legacy=await adaPublicationView(source,[]);
for(const edition of [book,second,third])
  assert(JSON.stringify(edition.verification)===JSON.stringify(legacy.verification),'Display changed the proof plan.');
const theorem=model=>model.blocks.find(b=>b.runs?.some(r=>r.heading&&r.text?.includes('Theorem')));
const shown=JSON.stringify(theorem(book));
const simple=await adaPublicationView(header(1)+'Theory 1.\nTheorem 1.1. For any x, if P(x) then (for any y, if Q(y) then P(y)).',[]);
const formula=theorem(simple).runs.find(r=>r.tex?.includes('\\forall'))?.tex;
assert(formula?.startsWith('\\forall')&&formula.includes('(Q(y)\\Rightarrow P(y))'),
  'Only the inner scope should be parenthesized. '+formula);
assert(shown&&shown!==JSON.stringify(theorem(legacy)),'The legacy edition picked up Convention 1.');
assert(shown===JSON.stringify(theorem(withTeX)),'LaTeX comment preview lost Convention 1.');
const notation=model=>theorem(model).runs.map(r=>r.tex??r.text??'').join('')
 .replace(/\\forall\b/g,'∀').replace(/\\,|[{}\s]/g,'');
assert(!notation(legacy).includes('∀')&&notation(legacy).includes('foranyR(,),if(foranyi,j'),
  'As written lost the original sentence. '+notation(legacy));
assert(/∀h,b.*∀R\(,\).*∀i,j/.test(notation(book)),
  'Convention 1 should keep all three nested quantifiers symbolic. '+notation(book));
assert(/∀h,b.*foranyR\(,\),if∀i,j.*thenR\(h,b\)/.test(notation(second)),
  'Convention 2 must use prose for the middle inference. '+notation(second));

assert(notation(third)===notation(second),'Convention 3 changed the logical notation.');
document.getElementById('content').innerHTML='<div class="wrap reading published-work">'+
 '<div id="chapter-label"></div><div id="theory-contents"></div>'+
 '<div id="reading-status"></div><div id="reading-tools"></div><section id="article"></section></div>';
history.replaceState(null,'','#item-2.1');
document.documentElement.style.scrollBehavior='auto';
showPublication({id:'child',raw},child);
const entry=document.getElementById('item-2.1');
entry.querySelector('[data-tool="proof"]').click();
// Let initial anchor navigation finish. Scrolling dismisses an open preview.
await document.fonts.ready;
await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
entry.querySelector('a.localref[href^="publication.html"]').click();
await until(()=>document.querySelector('#referencePreview')?.innerText.includes('Parent result'));
const popup=document.querySelector('#referencePreview .math');
assert(!/∀|\\forall/.test(entry.querySelector('.readingText').textContent),
  'The child should still use As written.');
assert(/∀|\\forall/.test(popup.textContent)&&popup.textContent.includes('for any'),
  'Citation lost the parent’s published Convention 3. '+popup.textContent);
assert(scripts()===1&&JSON.stringify(child.verification)===before,'Preview changed the verification data.');
return {legacy:true,convention1:true,convention2:true,convention3:true,concurrent:true,latex:true,inherited:true};
