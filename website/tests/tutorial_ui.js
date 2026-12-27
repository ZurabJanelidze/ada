// Run with the offline preview_test.py harness on tutorial.html or the portable file.
const find=s=>document.querySelector(s);
const click=s=>find(s).click();
const type=value=>{
  const field=find('#answer');
  field.value=value;
  field.dispatchEvent(new Event('input',{bubbles:true}));
};
const check=(ok,reason)=>{if(!ok)throw Error(location.hash+' '+reason)};
const go=async l=>{
  if(location.hash!=='#'+l.id){
    const changed=new Promise(resolve=>window.addEventListener('hashchange',resolve,{once:true}));
    location.hash=l.id;await changed;
  }
  await until(()=>find('#lesson h1')?.innerText===l.title);
};
const lessons=adaTutorialChapters.flatMap(c=>c.lessons);
const submit=async ok=>{
  click('#check');
  await until(()=>!find('#check').disabled,20000);
  check(!!find('#feedback '+(ok?'.success':'.retry')),find('#feedback').innerText);
};
if(document.body.dataset.lab){
  check(find('#adaChatToggle')&&!find('#adaChat .adaInbox'),'offline Ask Ada');
  click('#adaChatToggle');
  const question=find('#adaChat textarea');
  question.value='What is simultaneous rewriting in v60?';
  question.dispatchEvent(new Event('input',{bubbles:true}));
  find('#adaChat .adaCompose').requestSubmit();
  await until(()=>find('#adaChat .adaLog').children.length>=2,30000);
  check(find('#adaChat .adaLog').innerText.includes('and by'),'missing offline v60 guidance');
  click('#adaChatToggle');
}
const first=lessons[0];
await go(first);
click('[data-guide]');
check(find('#guide').open,'guide');
check(find('#guide').textContent.includes('Deduce by Axiom 1.2 with [x]%[a]'),'v60 quick guide');
check(typeof window.adaCheckPythonEditionV60==='function','v60 checker');
click('#guide button');
if(innerWidth<921){
  click('#topics');
  check(find('#topicsList').offsetWidth,'mobile outline');
  click('#topics');
}
click('#source');
check(find('#rawGiven').innerText===first.before,'full source');
click('#source');
click('[data-add="1"]');click('[data-add="2"]');
await submit(false);
check(find('#feedback').innerText.includes('Axiom 1.3'),'targeted feedback');
click('#reset');click('#undo');check(find('#answer').value.includes('Axiom 1.3'),'undo reset');
click('#reset');
click('#hint');click('#hint');click('#hint');
check(find('#hints pre').innerText===first.solution,'example');
click('#tryExample');click('#reset');
click('[data-add="0"]');click('[data-add="2"]');
await submit(true);
const original=find('#answer').value;
click('#feedback .after a');
await until(()=>find('#lesson h1').innerText===lessons[1].title);
await go(first);
check(find('#answer').value===original && !!find('.success'),'restore prior work');
let targetCount=0;
for(const l of lessons){
  await go(l);
  check(document.documentElement.scrollWidth<=innerWidth,'page overflow');
  check(find('#answer').getBoundingClientRect().right<=innerWidth,'input overflow');
  if(!l.kind){
    targetCount++;
    check(find('.target')?.textContent.includes(l.before.split('\n').at(-1).split('. ').at(-1)),'missing target');
    const proofs=(l.before.match(/QED\./g)||[]).length;
    check(document.querySelectorAll('#given .earlier').length===proofs,'earlier proof grouping');
  }
  if(l.id==='ferries-meet')check(find('.earlier pre').textContent.includes('reverse a trip'),'alternate proof was lost');
  if(l===first)continue;
  if(l.id==='ferries-return'){
    type(l.solution.replace('Axiom 1.2','reverse a trip').replaceAll('. ','.\n'));
  }else if(l.choices && l.kind!=='claim'){
    let rest=l.solution.slice(l.starter.length).trim();
    while(rest){
      const i=l.choices.findIndex(step=>rest.startsWith(step));
      check(i!==-1,'missing choice for '+rest);
      click('[data-add="'+i+'"]');
      rest=rest.slice(l.choices[i].length).trim();
    }
  }else type(l.solution);
  if(l.id==='nested-assumptions'){
    click('#trace');
    await until(()=>!!find('#steps .proofTree'));
    check(find('.proofTree div div p').textContent.includes('Near(x)'),'nested steps');
  }
  if(l.id==='forward'){
    click('#check');type('Bad step.');
    await wait(150);
    check(!find('#feedback').innerText,'stale verification');
    type(l.solution);
  }
  await submit(true);
  check(document.documentElement.scrollWidth<=innerWidth,'overflow after feedback');
}
check(find('progress').value===lessons.length,'completion count');
check(find('.success').innerText.includes('All '+lessons.length),'finish');
let saved;
const old=HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click=function(){saved={name:this.download,url:this.href}};
try{click('#keep')}finally{HTMLAnchorElement.prototype.click=old}
const data=await (await fetch(saved.url)).text();
check(saved.name==='Choir.ada' && data===lessons.at(-1).solution+'\n','download');
return {width:innerWidth,lessons:lessons.length,targets:targetCount,download:saved.name};
