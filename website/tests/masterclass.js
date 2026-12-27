// Async body for tools/preview_test.py on public/masterclass.html. Run in a
// clean profile at e.g. 1366 × 900 and 390 × 844 with TIMEOUT=240000.
const find=s=>document.querySelector(s);
const check=(ok,message)=>{if(!ok)throw Error(location.hash+' '+message)};
const click=s=>{
  const el=find(s);
  check(el && !el.disabled,'Unavailable control '+s);
  el.click();
};
function type(text){
  const input=find('#answer');
  input.value=text;
  input.dispatchEvent(new Event('input',{bubbles:true}));
}
function fits(){
  check(document.documentElement.scrollWidth<=innerWidth,'Horizontal page overflow');
  const rect=find('#answer').getBoundingClientRect();
  check(rect.width>0 && rect.left>=0 && rect.right<=innerWidth,'Editor outside the viewport');
}
async function opened(l){
  await until(()=>location.hash==='#'+l.id && find('#lesson h1')?.innerText===l.title);
  check(find('#topicsList [aria-current="step"]')?.hash==='#'+l.id,'Lesson outline out of sync');
  fits();
}
async function go(l){
  if(location.hash!=='#'+l.id)location.hash=l.id;
  await opened(l);
}
let accepted=0,rejected=0;
async function submit(success,metrics){
  click('#check');
  await until(()=>!find('#check').disabled,30000);
  const message=find('#feedback').innerText;
  check(find(success?'#feedback .success':'#feedback .retry') && message,
        'Expected '+(success?'success':'feedback to retry')+' for '+find('#answer').value.slice(0,100)+' — '+message);
  check(!/Check interrupted/i.test(message),'Checker failed to run');
  if(metrics){
    for(const [name,value] of Object.entries(metrics)){
      check(find('#feedback [data-'+name+']')?.dataset[name]===String(value),'Expected '+name+' '+value+' — '+message);
    }
  }
  if(success){
    check(find('.success [data-depth]') && find('.success [data-deductions]'),'Missing score');
    accepted++;
  }else rejected++;
  fits();
}
async function download(expected){
  let saved;
  const original=HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click=function(){saved={name:this.download,url:this.href}};
  try{click('#download')}finally{HTMLAnchorElement.prototype.click=original}
  check(saved?.name.endsWith('.ada'),'Missing manuscript download');
  const contents=await (await fetch(saved.url)).text();
  check(contents===expected+'\n','Downloaded manuscript differs from the learner’s work');
  return saved.name;
}

const lessons=window.adaTutorialChapters.flatMap(c=>c.lessons);
const [first,second]=lessons,last=lessons.at(-1);
check(new Set(lessons.map(l=>l.id)).size===lessons.length,'Duplicate lesson IDs');
check(first.id==='shorter-crossing' && second.id==='shallow-crossing','Missing ferry challenges');
const rewriteIds=['select-results','keep-premise','deduce-replacements','repeat-input'];
check(typeof window.adaCheckPythonEditionV60==='function','Load the v60 kernel');
check(rewriteIds.every(id=>lessons.some(l=>l.id===id)),'Missing v60 practice');
check(last.kind==='extension','Expected an independent project at the end');
await go(first);
check(find('progress').value===0 && find('progress').max===lessons.length,'Initial progress');
if(find('#topics').offsetWidth){
  click('#topics');
  check(find('#topicsList').offsetWidth,'Mobile outline did not expand');
  fits();
  click('#topics');
  check(!find('#topicsList').offsetWidth,'Mobile outline did not close');
}
click('#source');
check(find('#rawGiven').innerText===first.before,'Original manuscript');
fits();
click('#source');
click('#allRules');
check(find('#given .assertion.secondaryRule').offsetWidth,'Earlier results hidden after expansion');
fits();
click('#allRules');
type('');
const cite=find('#cite');
check(!find('#cite option[value="Lemma 1.9"]'),'Target offered as its own citation');
cite.value='Lemma 1.5';
cite.dispatchEvent(new Event('change',{bubbles:true}));
check(find('#answer').value==='Conclude by Lemma 1.5','Insert citation at start of sentence');
type('x ? y');
find('#answer').setSelectionRange(2,3);
click('[data-symbol="≤"]');
check(find('#answer').value.replace(/\s/g,'')==='x≤y','Replace selection by ≤');
click('#undo');
check(find('#answer').value==='x ? y','Undo symbol insertion');
click('#reset');
check(find('#answer').value===first.starter,'Reset did not restore the proof');
click('#undo');
check(find('#answer').value==='x ? y','Undo reset');
click('#reset');

// Mark the first proof twice. Only the second, independently worded version
// should be carried into the next lemma and the saved manuscript.
const alternate=first.solution.replace('Lemma 1.5','shared destination');
check(alternate!==first.solution,'Missing test citation');
const extra='Theorem 1.10. For any x, y, if Route(x,y) then Route(x,x).\n'+window.adaProjectLessons[0].solution;
for(const [i,l] of lessons.entries()){
  await go(l);
  check(l.technique && l.hints.length>=2 && l.why,'Missing guidance');
  click('.technique summary');
  check(find('.technique p').offsetWidth,'Technique did not open');
  fits();
  click('.technique summary');
  check(find('#answer').value===l.starter,'Wrong starter');
  for(const symbol of ['≤','↦'])check(find('[data-symbol="'+symbol+'"]')?.offsetWidth,'Missing symbol '+symbol);
  // The later classical reasoning chapter resumes the same ferry manuscript.
  click('#source');
  check(find('#rawGiven').innerText===l.before.replace(first.solution,alternate),'Earlier proof was lost');
  fits();
  click('#source');
  const draft=l===first?{deductions:3,depth:3}:l===second?{deductions:2,depth:4}:null;
  await submit(false,draft);
  check(find('progress').value===i,'Draft earned completion');
  if(l===first){
    for(const invalid of [
      l.solution.replace('Lemma 1.5','Lemma 1.99'),
      l.solution.replace('with x, y, z: Route(x,y)','with y, x, z: Route(x,y)'),
      '// @use ADA_Boolean\n'+l.solution,
      l.solution+'\n'+extra,
      'Axiom 1.10. For any x, y, Route(x,y).\n'+l.solution
    ]){
      check(invalid!==l.solution,'Invalid test mutation');
      type(invalid);
      await submit(false);
    }
    check(!find('progress').value,'Invalid work earned completion');
    click('#reset');
    for(const hint of l.hints){
      click('#hint');
      check(find('#hints').innerText.includes(hint.replaceAll('`','')) && !find('#tryExample'),'Hint order');
    }
    click('#hint');
    check(find('#hints pre').textContent===l.solution,'Wrong worked example');
    fits();
    click('#tryExample');
    check(find('#answer').value===l.solution,'Example insertion');
    click('#check');
    type('Changed draft.');
    await wait(200);
    check(!find('#feedback').innerText && !find('progress').value,'Stale result after an edit');
  }
  if(l===last){
    for(const invalid of [
      l.solution.slice(l.solution.indexOf('\n')+1),
      l.solution.replace('Theorem','Conjecture'),
      'Axiom 1.13. For any x we have x ≤ F(x).\n'+l.solution.replace('1.13','1.14')
    ]){
      type(invalid);
      await submit(false);
    }
  }
  type(l.solution);
  if(l===second){
    click('#trace');
    await until(()=>find('#steps .proofTree div div p'));
    check(find('#steps .proofTree').innerText.includes('Route(x,w)'),'Missing inner proof');
    fits();
    click('#trace');
  }
  const solved=l===first?{deductions:2,depth:2}:l===second?{deductions:2,depth:3}:
    rewriteIds.includes(l.id)?{deductions:1,depth:1}:null;
  if(l.id==='deduce-replacements'){
    const swaps=l.solution.replace('[[t][G[t]]%[Seen[t]]][[u]%[a]]','[[u]%[a]][[t][G[t]]%[Seen[t]]]');
    check(swaps!==l.solution,'Missing replacement statement');
    type(swaps.replace('[[u]%[a]]','[[u]%[a]][[u]%[b]]'));
    await submit(false);
    type(swaps);
    await submit(true,solved);
    type(l.solution);
  }
  await submit(true,solved);
  check(find('progress').value===i+1,'Wrong completion count');
  if(l.limit){
    click('.comparison summary');
    const versions=document.querySelectorAll('.comparison pre');
    check(versions[0].innerText===l.starter && versions[1].innerText===l.solution,'Proof comparison');
    fits();
    click('.comparison summary');
  }
  if(l===first){
    type(alternate);
    await submit(true,solved);
    check(find('progress').value===1,'Rechecking earned extra credit');
    click('#feedback .after a');
    await opened(second);
    await go(first);
    check(find('#answer').value===alternate && find('#feedback .success'),'Completion not restored');
    click('#topicsList a[href="#'+second.id+'"]');
    await opened(second);
  }
  if(l===second)await download(second.before.replace(first.solution,alternate)+'\n'+l.solution);
}
check(find('progress').value===lessons.length,'Course incomplete');

// Prove a different result about the opposite composite without the example.
const dual=[
  'Theorem 1.13 (fixed images). For any x we have F(G(F(x))) = F(x).',
  'Let x be arbitrary.',
  'Conclude by counit with F(x): F(G(F(x))) ≤ F(x).',
  'Conclude by unit with x: x ≤ G(F(x)).',
  'Conclude by left monotonicity with x, G(F(x)): F(x) ≤ F(G(F(x))).',
  'Conclude by antisymmetry with F(G(F(x))), F(x): F(G(F(x))) = F(x).',
  'We have shown that for any x, we have F(G(F(x))) = F(x).',
  'QED.'
].join('\n');
type(dual);
await submit(true);
const saved=await download(last.before+'\n'+dual);
return {width:innerWidth,lessons:lessons.length,accepted,rejected,download:saved};
