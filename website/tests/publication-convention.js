// Run with tools/preview_test.py on public/publication.html.
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const scripts=()=>document.querySelectorAll('script[src*="reader-display.js"]').length;
const verifier=window.adaReadingModel;
const displays={enabled:true,templateSyntax:'latex',entries:[],logicConvention:1};
const source=['Theory 1 (Parent).','Formulators 1.1. P(), Q().',
 'Theorem 1.2 (Parent result). For any x, if P(x) then (for any y, if Q(y) then P(y)).'].join('\n');
const parent={title:'Parent',alias:'Parent',filename:'Parent.ada',publicationId:'parent',
 inherited:true,parents:[],source,displays};
const raw=['// @imports '+JSON.stringify([parent]),'Theory 2 (Child).',
 'Theorem 2.1. For any x, if P(x) then (for any y, if Q(y) then P(y)).',
 'Conclude as in Parent.Theorem 1.2. QED.'].join('\n');
const child=await adaPublicationView(raw,['parent']);
const before=JSON.stringify(child.verification);
assert(!scripts(),'A cited parent should not change the child’s display or load the extra reader.');
const header='// @displays v1 '+JSON.stringify(displays)+'\n';
const selected=header+source;
const [book,withTeX]=await Promise.all([adaPublicationView(selected,[]),
 adaPublicationView(selected+'\n// @latex '+JSON.stringify('A note about $x$.'),[])]);
assert(scripts()===1&&window.adaReadingModel===verifier,'The reader must be shared without replacing the verifier.');
const legacy=await adaPublicationView(source,[]);
assert(JSON.stringify(book.verification)===JSON.stringify(legacy.verification),'Display changed the proof plan.');
const theorem=model=>model.blocks.find(b=>b.runs?.some(r=>r.heading&&r.text?.includes('Theorem')));
const shown=JSON.stringify(theorem(book));
const formula=theorem(book).runs.find(r=>r.tex?.includes('\\forall'))?.tex;
assert(formula?.startsWith('\\forall')&&formula.includes('(Q(y)\\Rightarrow P(y))'),
  'Only the inner scope should be parenthesized. '+formula);
assert(shown&&shown!==JSON.stringify(theorem(legacy)),'The legacy edition picked up Convention 1.');
assert(shown===JSON.stringify(theorem(withTeX)),'LaTeX comment preview lost Convention 1.');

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
assert(/∀|\\forall/.test(popup.textContent),'Citation lost the parent’s published convention.');
assert(scripts()===1&&JSON.stringify(child.verification)===before,'Preview changed the verification data.');
return {legacy:true,concurrent:true,latex:true,inherited:true};
