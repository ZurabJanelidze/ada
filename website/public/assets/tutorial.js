(() => {
'use strict';
const chapters=window.adaTutorialChapters;
const master=window.adaMasterclass;
const otherCourse=(document.body.dataset.lab||'')+(master?'tutorial':'masterclass')+'.html';
const lessons=chapters.flatMap((chapter,group)=>chapter.lessons.map((lesson,position)=>({...lesson,group,position})));
const key=master?'ada-masterclass-v1':'ada-tutorial-v1', state={work:{},passed:{},last:'',scores:{},carry:true};
const done=l=>typeof state.passed[l.id]==='string';
const count=list=>list.filter(done).length;
const number=i=>String(i).padStart(2,'0');
const inline=str=>esc(str).replace(/`([^`]+)`/g,'<code>$1</code>').replaceAll('[ADA]',wordmark);
const rawCode=value=>'<pre>'+esc(value)+'</pre>';
let persistent=true,active,index,input,history=[],helpLevel=0,checking,context;
try{
  const saved=JSON.parse(localStorage.getItem(key));
  if(saved){
    for(const l of lessons)for(const field of ['work','passed']){
      const s=saved[field]?.[l.id];
      if(typeof s==='string' && s.length<=16000)state[field][l.id]=s;
    }
    state.last=saved.last;
    state.carry=saved.carry!==false;
    for(const l of lessons){
      const depths=saved.scores?.[l.id]?.depths;
      if(Array.isArray(depths)&&depths.length<16000&&depths.every(n=>Number.isSafeInteger(n)&&n>=1))
        state.scores[l.id]={depths,count:depths.length,depth:depths.reduce((a,b)=>a+b,0)};
    }
  }
}catch{persistent=false}
function save(){
  state.last=active.id;
  try{localStorage.setItem(key,JSON.stringify(state))}
  catch{
    persistent=false;
    if($('#localNote'))$('#localNote').textContent='Progress lasts for this tab only.';
  }
}
const hasTutorialProofs=l=>master?.tutorialProofs.length&&l.before.startsWith(window.adaProjectLessons[0].before+'\n');
function manuscriptStart(l){
  let text=l.before;
  if(state.carry&&hasTutorialProofs(l)){
    for(const {original,proof} of master.tutorialProofs)text=text.replace(original,()=>proof);
  }
  if(chapters[l.group].sequence){
    // Prior results may use different valid proofs. Keep learner work in
    // the actual descendant manuscript and recheck the entire chain.
    const chapter=chapters[l.group];
    const previous=[...(chapter.previous||[]),...chapter.lessons.slice(0,l.position)];
    for(const prev of previous){
      if(done(prev))text=text.replace(prev.solution,()=>state.passed[prev.id]);
    }
  }
  return text;
}

function contents(open=false){
  const n=count(lessons);
  $('#outlineCourse').innerHTML=`
    <div class="courseT"><h2>${master?'Masterclass':'Learn '+wordmark}</h2>
    <button id="topics" aria-controls="topicsList" aria-expanded="${open}">Lessons ${icon('down',16)}</button></div>
    <div class="meter"><progress value="${n}" max="${lessons.length}" aria-label="Lessons completed"></progress>
      <span>${n} of ${lessons.length} complete</span></div>
    <div id="topicsList" class="${open?'expanded':''}">
    ${chapters.map(({title,lessons:list},i)=>`
      <details ${active.group===i?'open':''}>
        <summary><span class="chapterNo">${number(i+1)}</span><span>${esc(title)}</span>
        ${count(list)===list.length?icon('check',17):icon('down',16)}</summary>
        <ol>${list.map(l=>`<li><a href="#${l.id}" ${l.id===active.id?'aria-current="step"':''}>
          ${done(l)?'<span class="achieved" aria-label="Completed">'+icon('check',15)+'</span>':'<i class="stepDot"></i>'}
          <span>${esc(l.title)}</span></a></li>`).join('')}</ol>
      </details>`).join('')}
      <p id="localNote">${persistent?'Progress saved in this browser.':'Progress lasts for this tab only.'}</p>
      <a class="courseSwitch" href="${otherCourse}">${master?icon('back',16)+' Introductory tutorial':'Continue to Masterclass '+icon('arrow',16)}</a>
    </div>`;
  $('#topics').onclick=()=>$('#topics').setAttribute('aria-expanded',$('#topicsList').classList.toggle('expanded'));
  for(const topic of $$('#topicsList details'))topic.ontoggle=()=>{
    if(topic.open)for(const other of $$('#topicsList details'))if(other!==topic)other.open=false;
  };
  $('#topicsList').onclick=e=>{
    if(!e.target.closest('a'))return;
    $('#topicsList').classList.remove('expanded');
    $('#topics').setAttribute('aria-expanded','false');
  };
}

// Small mathematical sketches accompanying each family of exercises.
function diagram(group){
  const shapes=[
    `<path class="construction" d="M12 18h128M12 92h128M38 4v102M112 4v102"/>
    <path fill="#ffe1ed" stroke-width="1.8" d="M38 18h74v74H38z"/>
    <path d="M38 29h11V18m52 0v11h11M38 81h11v11m52 0V81h11"/>
    <path class="rose" stroke-width="2" d="M75 13v10m0 64v10M33 55h10m64 0h10"/>
    <text x="75" y="62">a</text>`,
    `<path d="M20 63h112l-7 27H27zM20 69h110M75 64V36"/>
    <path fill="#ffe1ed" d="M75 44Q49 46 44 21q27-3 31 23Zm1-9Q79 9 105 11Q103 35 76 35Z"/>
    <path class="rose" d="M52 28l23 16M96 17 76 35"/>
    <circle cx="40" cy="58" r="2"/><circle cx="112" cy="56" r="2"/>`,
    `<circle cx="58" cy="55" r="40"/><circle cx="96" cy="55" r="40"/>
    <path d="M77 20a40 40 0 0 0 0 70 40 40 0 0 0 0-70" fill="#ffd9e9"/>
    <text x="38" y="61">W</text><text x="116" y="61">D</text>
    <text x="77" y="61" class="rose">R</text>`,
    `<path class="construction" d="M17 76 50 38l28 24 27-43 30 62L78 62l-4 26"/>
    ${[[17,76],[50,38],[78,62],[105,19],[135,81],[74,88]].map(([x,y])=>`<path transform="translate(${x} ${y})" class="rose" fill="#ffe1ed" d="M0 -8Q1 -1 7 0 1 1 0 8 -1 1 -7 0 -1 -1 0 -8Z"/>`).join('')}`,
    `<path class="construction" d="M25 72 75 20 129 72Z"/>
    ${[[25,72,'x'],[129,72,'y'],[75,20,'z']].map(([x,y,n])=>`<circle cx="${x}" cy="${y}" r="15" fill="#ffe1ed"/><text x="${x}" y="${y+6}">${n}</text>`).join('')}
    <path class="rose" d="M50 83q6 6 12 0t12 0 12 0 12 0M50 93q6 6 12 0t12 0 12 0 12 0"/>`,
    `<path class="construction" d="M21 85h113M21 65h113M21 45h113M21 25h113"/>
    <path stroke-width="2" d="M48 76V26l59-12v48M48 34l59-12"/>
    <g class="rose" fill="#ffe1ed"><ellipse cx="39" cy="78" rx="9" ry="6"/><ellipse cx="98" cy="64" rx="9" ry="6"/></g>`
  ];
  return `<svg viewBox="0 0 154 110" aria-hidden="true" class="sketch" stroke="currentColor" stroke-width="1.5" fill="none">${master?master.pictures[group]:shapes[group]}</svg>`;
}

const declaration=/^(Axiom|Definition|Theorem-Definition|Theorem|Lemma|Proposition|Corollary) (?:\(([^)]*)\) )?(\d+\.\d+)(?: \(([^)]*)\))?\. (.*)$/;
function statements(text){
  if(active.kind==='write'||active.kind==='claim')return rawCode(text);
  const lines=text.split(/\n(?=(?:Theory|Formulators|Inherit|Axiom|Definition|Theorem|Lemma|Proposition|Corollary|#)\b)/);
  // Render labels and proof paragraphs separately without changing source.
  return lines.map((s,i)=>{
    if(/^Theory |^Formulators |^#/.test(s))return '';
    const [statement,...proof]=s.split('\n');
    const m=statement.match(declaration);
    if(!m){
      if(s.startsWith('Inherit'))return `<div class="inheritLine">${esc(lines[i-1])} · ${esc(s)}</div>`;
      return rawCode(s);
    }
    const [,kind,name,num,alt,body]=m;
    const expression=esc(body).replace(/\b([abstwxyz])\b/g,'<i>$1</i>');
    const target=i===lines.length-1&&active.kind!=='extension';
    const extra=!target&&active.focus&&!active.focus.includes(num);
    return `<div class="assertion ${target?'target':''}${extra?' secondaryRule':''}">
      <span class="label">${kind} ${num}</span>
      <span>${alt||name?`<b>${esc(alt||name)}.</b> `:''}${expression}</span></div>
      ${proof.length?`<details class="earlier${extra?' secondaryRule':''}"><summary>Read proof ${icon('down',14)}</summary>${rawCode(proof.join('\n'))}</details>`:''}`;
  }).join('');
}
function tools(){
  const lines=context.split('\n');
  if(active.kind!=='extension')lines.pop();
  const options=lines.map(line=>line.match(declaration)).filter(Boolean).map(([,kind,name,num,alt])=>{
    const label=kind+' '+num;
    const cite=kind==='Theorem-Definition'&&alt?alt+'#2':label;
    return `<option value="${esc(cite)}">${esc(label)}${alt||name?' · '+esc(alt||name):''}</option>`;
  });
  return `<div class="proofTools">
    <button data-symbol="↦" aria-label="Insert abstraction arrow" title="Insert abstraction arrow">↦</button>
    <button data-symbol="≤" aria-label="Insert less than or equal to" title="Insert less than or equal to">≤</button>
    ${options.length?`<select id="cite" aria-label="Insert a citation"><option value="">Insert citation</option>${options.join('')}</select>`:''}
    </div>`;
}
function exercise(){
  const title=context.split('\n')[0].match(/^Theory \d+ \((.*)\)\./)?.[1];
  const editing=active.kind;
  const showSource=context && (!editing||editing==='extension');
  const desc=editing==='free'?'Your theory':editing==='claim'||editing==='extension'?'Your theorem and proof':editing==='write'?'Your manuscript':'Your proof';
  const placeholder=editing?'Write here…':active.choices?.length?'Choose a step below or type your own proof…':'Type your proof here…';
  return `
    <section class="paper" aria-label="Practice area">
      ${context?`<div class="paperTop"><span>${icon('book',17)} ${esc(title||'Theory')}</span>
        ${showSource?`<div>${active.focus?'<button id="allRules" aria-expanded="false" aria-controls="given">All results</button>':''}<button id="source" aria-expanded="false" aria-controls="rawGiven">${icon('code',16)} Show source</button></div>`:''}</div>
        ${hasTutorialProofs(active)?`<label class="carry"><input type="checkbox" id="carry" ${state.carry?'checked':''}> Use my checked ferry proofs from the tutorial</label>`:''}
        <div id="given">${statements(context)}</div>
        ${showSource?`<div id="rawGiven" hidden>${rawCode(context)}</div>`:''}`:''}
      <div class="work">
        <div class="editTop"><label for="answer">${desc}</label><div>${showSource?'<button id="trace" aria-expanded="false" aria-controls="steps">See steps</button>':''}<button id="undo" disabled>Undo</button><button id="reset">Reset</button></div></div>
        <textarea id="answer" aria-describedby="task" maxlength="16000" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" rows="${editing==='free'?11:2}" placeholder="${placeholder}"></textarea>
        <div id="steps" hidden></div>
        ${active.choices?.length?`<div class="bank" role="group" aria-label="Add a sentence">
          ${active.choices.map((s,i)=>`<button data-add="${i}"><span aria-hidden="true">+</span>${esc(s)}</button>`).join('')}</div>`:''}
        <div class="checkBar">
          <button class="btn dark" id="check" aria-keyshortcuts="Control+Enter Meta+Enter">${icon('check',17)} <span>${editing==='write'?'Check entry':editing==='free'?'Check theory':'Check proof'}</span></button>
          <button id="hint">${icon('book',17)} <span>Get a hint</span></button>
          ${master?tools():`<span class="shortcut" aria-hidden="true">${/Mac/.test(navigator.platform)?'⌘':'Ctrl'} + Enter</span>`}
        </div>
        <div id="feedback" role="status" aria-live="polite" aria-atomic="true"></div>
        <div id="hints" hidden></div>
      </div>
    </section>`;
}

function showLesson(move=false){
  checking?.abort();
  checking=null;
  const hash=location.hash.slice(1);
  active=lessons.find(l=>l.id===(hash||state.last))||lessons[0];
  if(hash!==active.id){
    try{window.history.replaceState(null,'','#'+active.id)}catch{}
  }
  index=lessons.indexOf(active);
  context=manuscriptStart(active);
  history=[];helpLevel=0;
  save();contents();
  const earlier=lessons[index-1],next=lessons[index+1];
  document.title=active.title+(master?' · [ADA] Masterclass':' · Learn [ADA]');
  $('#lesson').innerHTML=`
    <div class="lessonBar">
      <span>Lesson ${number(index+1)} <i>/</i> ${esc(chapters[active.group].title)}</span>
      <button data-guide>${icon('book',16)} Quick guide</button>
    </div>
    <div class="lessonIntro"><div><h1>${esc(active.title)}</h1><p>${inline(active.intro)}</p></div>${diagram(active.group)}</div>
    <p id="task">${inline(active.task)}</p>
    ${active.technique?`<details class="technique"><summary>${icon('book',15)} Technique ${icon('down',14)}</summary><p>${inline(active.technique)}</p></details>`:''}
    ${exercise()}
    <div class="lessonLinks">
      ${earlier?`<a href="#${earlier.id}">${icon('back',17)} Previous</a>`:'<span></span>'}
      <button id="download">${icon('download',16)} Save .ada</button>
      ${next?`<a class="skipNext" href="#${next.id}">Next lesson ${icon('arrow',17)}</a>`:master?'<button data-guide="editor">Use the editor '+icon('out',16)+'</button>':`<a class="skipNext" href="${otherCourse}">Masterclass ${icon('arrow',17)}</a>`}
    </div>`;
  input=$('#answer');
  input.value=state.work[active.id]??active.starter;
  if($('#carry'))$('#carry').onchange=e=>{
    state.carry=e.target.checked;
    showLesson();$('#carry').focus({preventScroll:true});
  };
  if($('#allRules')){
    const toggle=$('#allRules');
    toggle.hidden=!$('.secondaryRule');
    toggle.onclick=()=>{
      const all=$('#given').classList.toggle('showAll');
      toggle.setAttribute('aria-expanded',all);
      toggle.textContent=all?'Key results':'All results';
    };
  }
  function insert(part){
    remember();input.setRangeText(part,input.selectionStart,input.selectionEnd,'end');
    edited();input.focus();
  }
  for(const button of $$('[data-symbol]'))button.onclick=()=>insert(button.dataset.symbol);
  if($('#cite'))$('#cite').onchange=e=>{
    const citation=e.target.value;
    if(!citation)return;
    const prefix=input.value.slice(0,input.selectionStart);
    insert((/(?:^|\n)\s*$/.test(prefix)?'Conclude by ':'')+citation);
    e.target.value='';
  };
  if($('#source'))$('#source').onclick=e=>{
    const button=e.currentTarget,expanded=$('#rawGiven').hidden;
    $('#rawGiven').hidden=!expanded;
    $('#given').hidden=expanded;
    button.setAttribute('aria-expanded',expanded);
    button.innerHTML=icon('code',16)+(expanded?' Show statements':' Show source');
  };
  for(const button of $$('[data-add]'))button.onclick=()=>{
    const step=active.choices[button.dataset.add];
    change(input.value.trimEnd()+(input.value.trim()?'\n':'')+step);
    input.scrollTop=input.scrollHeight;
  };
  input.onbeforeinput=()=>remember();
  input.oninput=edited;
  input.onkeydown=e=>{
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();verify()}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.shiftKey&&history.length){
      e.preventDefault();$('#undo').click()
    }
  };
  $('#undo').onclick=()=>{if(history.length){input.value=history.pop();edited()}};
  if($('#trace'))$('#trace').onclick=()=>{
    const open=$('#steps').hidden;
    $('#steps').hidden=!open;
    $('#trace').setAttribute('aria-expanded',open);
    $('#trace').textContent=open?'Hide steps':'See steps';
    if(open)outline();
  };
  $('#reset').onclick=()=>{
    change(active.starter);
    helpLevel=0;
    $('#hints').replaceChildren();$('#hints').hidden=true;
    $('#hint span').textContent='Get a hint';
  };
  $('#check').onclick=verify;
  $('#hint').onclick=hint;
  $('#download').onclick=download;
  refresh();
  if(done(active)&&input.value.trim()===state.passed[active.id])succeeded(true);
  if(move){$('#lesson').focus({preventScroll:true});window.scrollTo(0,0)}
}
function remember(){
  if(history.at(-1)!==input.value)history.push(input.value);
  if(history.length>100)history.shift();
}
function change(value){
  if(value===input.value)return;
  remember();input.value=value;edited();
}
function refresh(){
  if($('#trace'))$('#trace').disabled=!input.value.trim() && $('#steps').hidden;
  $('#reset').disabled=input.value===active.starter;
  $('#undo').disabled=!history.length;
  $('#download').disabled=!(context||input.value.trim());
  for(const btn of $$('[data-add]')){
    const used=input.value.includes(active.choices[btn.dataset.add]);
    btn.classList.toggle('used',used);
    btn.title=used?'Already in your draft. Click to add again.':'Add this sentence';
  }
  input.style.height='auto';
  input.style.height=Math.min(385,input.scrollHeight+3)+'px';
}
function edited(){
  checking?.abort();checking=null;
  busy(false);
  $('#feedback').replaceChildren();
  state.work[active.id]=input.value;
  save();refresh();
  if(!$('#steps').hidden)outline();
}
// Read open as well as finished paragraphs. Indentation is taken from the
// editor's actual Proof / QED boundaries. No verdict is inferred here.
let outlineTimer;
function outline(){
  clearTimeout(outlineTimer);
  const panel=$('#steps'),value=input.value;
  const raw=window.adaLessonCheck.source(context,value);
  const current=()=>panel.isConnected && !panel.hidden && input.value===value;
  panel.textContent='Reading the steps…';
  outlineTimer=setTimeout(async()=>{
    if(!current())return;
    try{
      if(!window.adaReadingModel){panel.textContent='The reader is loading. Reopen the steps in a moment.';return}
      const {verification,rows}=await window.adaReadingModel(raw,[]);
      if(!current())return;
      const claim=verification.claims.at(-1), p=claim?.paragraph;
      if(!p?.checks.length){
        panel.textContent='Write a complete sentence to see its role in the proof.';
        return;
      }
      const refs=new Map(rows.filter(r=>r.stamp).map(r=>[r.num,r.cmd.charAt(0).toUpperCase()+r.cmd.slice(1)+' '+r.stamp]));
      const tree=document.createElement('div'),stack=[tree];
      tree.className='proofTree';
      let step=0;
      for(const k of p.checks){
        let line=verification.lines[k];
        if(!line)continue;
        if(line==='Proof'){
          const scope=document.createElement('div');
          stack.at(-1).append(scope);stack.push(scope);continue;
        }
        if(/^QED !shown\b/.test(line)){
          if(stack.length>1)stack.pop();
          line=line.replace(/^QED !shown/,'We have shown');
        }
        refs.set(verification.numbers[k],'['+claim.stamp+'.'+(++step)+']');
        const item=document.createElement('p');
        const addr=line.replace(/@(\d+(?:\.\d+)*)/g,(match,id)=>refs.get(id)||match)
          .replace(/^conclude /,'Conclude ').replace(/^!citation-error /,'Citation — ');
        item.innerHTML='<b>'+step+'</b><span>'+esc(addr)+'</span>';
        stack.at(-1).append(item);
      }
      const depth=stack.length-1;
      let note=depth?depth+' open subproof'+(depth>1?'s':'')+'. Close the innermost one first.':
        p.closed?'The proof is closed.':'The proof is still open.';
      if(p.unfinished)note='Finish the current sentence to see the next step.';
      panel.innerHTML='<span>'+note+' Use Check proof to verify the argument.</span>';
      panel.prepend(tree);
    }catch{
      if(current())panel.textContent='Finish the current sentence and check your punctuation.';
    }
  },180);
}
function busy(value){
  const button=$('#check');
  button.disabled=value;
  button.setAttribute('aria-busy',value);
  button.querySelector('span').textContent=value?'Checking…':active.kind==='write'?'Check entry':active.kind==='free'?'Check theory':'Check proof';
}
function reveal(el){
  const rect=el.getBoundingClientRect();
  if(rect.bottom>innerHeight-12 || rect.top<0)el.scrollIntoView({block:'nearest'});
}
function hint(){
  const panel=$('#hints'), button=$('#hint');
  panel.hidden=false;
  if(helpLevel<active.hints.length){
    panel.insertAdjacentHTML('beforeend',`<p><b>Hint ${helpLevel+1}</b> ${inline(active.hints[helpLevel++])}</p>`);
    button.querySelector('span').textContent=helpLevel===active.hints.length?'Show example':'Another hint';
  }else if(helpLevel===active.hints.length){
    panel.insertAdjacentHTML('beforeend',`<div class="example"><b>One solution</b>${rawCode(active.solution)}<p>${inline(active.why)}</p>
      <button class="btn" id="tryExample">Try this version</button></div>`);
    $('#tryExample').onclick=()=>{
      change(active.solution);panel.hidden=true;
      button.querySelector('span').textContent='See hints';
      input.focus();
    };
    button.querySelector('span').textContent='Hide hints';helpLevel++;
  }else{
    panel.hidden=button.querySelector('span').textContent==='Hide hints';
    button.querySelector('span').textContent=panel.hidden?'See hints':'Hide hints';
  }
  if(!panel.hidden)reveal(panel);
}
function metrics(score){
  if(!score)return '';
  const {depths,count,depth}=score;
  return `<div class="metrics"><span data-deductions="${count}">${count} deduction${count===1?'':'s'}</span><span data-depth="${depth}">Depth sum ${depth}</span>
    ${count>1?`<span class="sum">${depths.join(' + ')} = ${depth}</span>`:''}</div>`;
}
function failed(title,message,score){
  $('#feedback').innerHTML=`<div class="retry"><b>${esc(title)}</b>${metrics(score)}<p>${inline(message)}</p></div>`;
  reveal($('#feedback'));
}
async function verify(){
  if(checking)return;
  const run=checking=new AbortController();
  busy(true);
  const work=input.value.trim();
  $('#feedback').innerHTML='<div class="loading">Checking this manuscript with v60 on your device…</div>';
  try{
    const ready=()=>window.adaReadingModel&&window.adaCheckPythonEditionV60;
    if(!ready()){
      if(document.readyState==='loading'||document.readyState==='interactive')
        await new Promise(resolve=>window.addEventListener('load',resolve,{once:true}));
      if(!ready())throw Error('Checker unavailable');
    }
    if(run.signal.aborted)return;
    const result=await window.adaLessonCheck.check(active,context,work,run.signal);
    if(run.signal.aborted)return;
    if(!result.ok){failed(result.title,result.text,result.score);return}
    state.passed[active.id]=work;
    state.scores[active.id]=result.score;
    state.work[active.id]=input.value;
    save();contents();succeeded(false,result.count);
    reveal($('#feedback'));
  }catch(error){
    if(run.signal.aborted)return;
    console.warn('Tutorial check',error);
    failed('Check interrupted','No result was recorded. Check the spelling and punctuation of your source and try again. If the checker did not load, reload this page in a recent browser.');
  }finally{
    if(checking===run){checking=null;busy(false)}
  }
}
function succeeded(saved,n){
  const remaining=lessons.find(l=>!done(l)),next=lessons[index+1];
  const project=active.id==='ferries-test';
  const transfer=project||active.kind==='free'||active.kind==='claim'||(master&&active.group!==next?.group);
  const label=saved?'Previously completed':active.kind==='write'?'Entry checked':n>1?n+' proofs confirmed'+(master?' in this theory':''):'Proof confirmed';
  const go=next||remaining;
  $('#feedback').innerHTML=`<div class="success">
    <b>${icon('check',18)} ${label}</b>${metrics(state.scores[active.id])}<p>${inline(active.why)}</p>
    ${active.baseline?`<details class="comparison"><summary>Compare with the draft ${icon('down',14)}</summary>
      <div><section><b>Draft</b><p>${esc(active.baseline)}</p>${rawCode(active.starter)}</section>
      <section><b>Your proof</b>${metrics(state.scores[active.id])}${rawCode(state.passed[active.id])}</section></div></details>`:''}
    ${!remaining?'<p><strong>All '+lessons.length+' lessons complete.</strong> Keep a copy of your theory and try extending it in the editor.</p>':''}
    <div class="after">
      ${go?`<a href="#${go.id}" class="btn dark">${next?'Continue':'Next unfinished lesson'} ${icon('arrow',17)}</a>`:''}
      ${!master&&!remaining?`<a class="btn dark" href="${otherCourse}">Start the Masterclass ${icon('arrow',17)}</a>`:''}
      ${transfer?`<button class="btn" id="keep">${icon('download',16)} Save .ada</button><button data-guide="editor">Continue in the editor ${icon('right',15)}</button>`:''}
    </div></div>`;
  if($('#keep'))$('#keep').onclick=download;
}
function download(){
  const text=window.adaLessonCheck.source(context,input.value);
  const url=URL.createObjectURL(new Blob([text+'\n'],{type:'application/octet-stream'}));
  const a=document.createElement('a');
  a.download=(text.match(/^Theory \d+ \(([^)]+)\)/)?.[1]||'Tutorial').replace(/[^\p{L}\p{N}_-]+/gu,'_')+'.ada';
  a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
const guide=$('#guide');
guide.innerHTML=`
  <div class="guideTop"><h2 id="guideTitle">Quick guide</h2><button class="square" aria-label="Close guide">${icon('x',21)}</button></div>
  <div class="guideBody">
    <details open><summary>How to practise</summary>
      <p>Both courses use the v60 kernel. To ask about a rule, open <b>Ask Ada</b> from the portrait and type a question such as “Can one selection use a result from the same step?” Include the step you want to discuss. Ada cannot read your draft.</p>
      ${master?`<p>Start with the ferry problem or choose any chapter. Edit the proof and select <b>Check proof</b>. The checker verifies the whole theory without proof search. Your last successful proof carries forward. Skipped exercises use the supplied proofs.</p>
      <p>Choose <b>All results</b> to see the earlier statements or <b>Show source</b> to read the manuscript. <b>Technique</b> explains a move you can try. Use <b>Insert citation</b> on a fresh line to start a deduction, or inside a sentence to insert only the reference.</p>
      <p><b>Proof economy.</b> The two measures apply to the new proof alone. A step applying one or more rules costs one deduction, including a simultaneous rewrite. A step that only cites facts is free. Its contribution to the depth sum equals the number of local arguments around it, with a minimum of one. Two such steps at depths 1 and 2 score two deductions and a depth sum of 3. Assumptions, restatements, naming and closing subproofs are free. Only the first two exercises set limits.</p>`:
      '<p>Start anywhere. Use the + buttons to append sentences or type directly. Some suggestions are deliberately wrong. Edit a word, use Undo or reset just this exercise. Check proof tests your work in [ADA] without proof search.</p>'}
      <p>Ask for hints one at a time, then a worked example if you need one. Try closing the example and reconstructing the argument. A tick beside a lesson means you completed it at least once.</p>
      <p>Practice stays in this browser. Save .ada downloads the whole current manuscript, including unfinished work. Keep a copy before clearing browser data.</p>
    </details>
    <details><summary>Build a theory</summary>
      <p>Put each declaration on a new line. The numbers identify the theory, then the item inside it. Here is a tiny complete manuscript.</p>
      ${rawCode(master?window.adaProjectLessons[0].before+'\n'+window.adaProjectLessons[0].solution:lessons[0].before+'\n'+lessons[0].solution)}
      <p>A formulator is a pattern. <code>a</code> is a name, <code>Warm()</code> takes one input and <code>Route(,)</code> takes two. Fill each slot to get an expression. Declaring a pattern fixes it for the rest of the theory.</p>
      <p><b>Axiom</b> states an assumption. <b>Definition</b> can introduce an equivalence with <code>iff</code>. <b>Conjecture</b> records an open question. A <b>Theorem</b>, <b>Lemma</b>, <b>Proposition</b> or <b>Corollary</b> carries a proof.</p>
      <p>In the v65 editor, use a named theory with <code>Section (Title).</code> and <code>Subsection (Title).</code> Each opens a scope for local assumptions. These practice exercises use the earlier numbered theory format.</p>
    </details>
    <details><summary>Write and cite a proof</summary>
      <p>Put the proof below its claim. Keep steps in one paragraph or write a sentence per line. Use a full stop at the end of each step.</p>
      <p>Choose <b>See steps</b> above the proof to see how [ADA] groups your sentences. Each indented line down the left marks the scope of an argument.</p>
      <p><code>Let x be such that P(x).</code> starts a local argument for an arbitrary x satisfying P. <code>Assume Q(x).</code> starts another inside it. Use <code>We have shown</code> with the conclusion of each subproof, closing the inner one first. End the entire proof with <code>QED.</code></p>
      <p><code>Conclude by Axiom 1.2 with a: Q(a).</code> applies a rule to a particular object. You may also cite a declaration by its name. In a definition choose the forward or reverse direction.</p>
      <p>In the full editor, type <code>Assumption.</code> before <code>Let x be such that P(x).</code> to label the line. With all inputs visible, cite <code>Assumption 1#2</code> for the second component, P(x). The course shows the stored address <code>[1.3.1]#2</code>. In the editor, <code>[]</code> is part of a raw ADA expression.</p>
    </details>
    <details><summary>Rewrite and deduce in v60</summary>
      <p>Use <code>and by</code> to combine independent selections. If a rule gives Q(x) from P(x) and you already have P(a) and P(b), you can apply it twice in a single step.</p>
      <pre>Conclude by Axiom 1.2 with a and by Axiom 1.2 with b: Q(a), Q(b).</pre>
      <p>Every selection sees the same starting facts. To use Q(a) in another application, begin a new step. A missing condition remains a premise. The result after the colon supplies no evidence.</p>
      <p><code>taking 2, 1</code> picks results from one application. <code>keeping 2</code> retains its second premise, counting parameter declarations too. Use <code>in order</code> at the end to arrange the combined results. Counting starts at 1.</p>
      <p>With <code>Deduce</code> you can name the formulator to replace. For the same rule declaring x, try the following.</p>
      <pre>Deduce by Axiom 1.2 with [x]%[a]: Q(a).</pre>
      <p>For a one-input formulator G, write <code>[t][G[t]]%[P[t]]</code>. For several replacements, put each in its own pair of brackets. Each target must be declared by the rule and may appear as a target only once. The instructions act simultaneously.</p>
    </details>
    <details id="transfer"><summary>Continue in the editor</summary>
      <p>Choose <b>Save .ada</b> in the lesson. Open a fresh editor tab and choose <b>File → Open file…</b>. Select your download, set <b>Proof → Proof kernel → v60</b> and use <b>Recheck all</b>. The editor can keep a local draft. Use <b>File → Save as…</b> for a separate copy.</p>
      <a class="btn dark" href="editor/index.html?new=1" target="_blank" rel="noopener">Open fresh editor ${icon('out',16)}</a>
      <p>Use <b>Fitch</b> to inspect the nested argument. In <b>Proof output</b>, find the first step that fails and check its premises. To explore proof search, increase <b>Proof search time</b> and try <code>The proof is easy.</code> below an unproved theorem. Insert any steps you want to keep and recheck with the limit at zero.</p>
      <p>Use <b>Proof → Assign badges</b> to inspect checked proofs. This leaves your steps intact. <b>Proof → Required badge</b> sets conditions for future searches. A saturated proof earns <b>S</b>. The following number counts the largest number of argument occurrences passed by any single replacement. Repeated inputs count each time. <b>A</b> records generation by [ADA].</p>
      <p>In <b>Formulators</b>, explore how expressions appear to a reader. For a relation <code>R(,)</code> try the display <code>$#1 \\sim #2$</code>. This changes how readers see the expression.</p>
    </details>
    <details><summary>Inherit, save and publish</summary>
      <p>In the Lab editor choose <b>Inherit theory</b>, find the published edition and select <b>Inherit</b>. Its public results become available to cite. To work within one file, begin a second theory and write <code>Inherit Theory 1.</code> under its heading.</p>
      <p>Sign in to <b>Workspace</b> to keep a private draft with <b>Save to workspace</b>. Before sharing, use <b>Edit cover</b> to supply a title, author, address, abstract, classification and acknowledgements. Check your references and credit any assistance.</p>
      <p><b>Publish</b> checks your manuscript and asks for confirmation. Confirming creates a public edition. You can delete it from your workspace unless another publication inherits it. Practice exercises can stay on your device.</p>
    </details>
  </div>`;
guide.querySelector('button').onclick=()=>guide.close();
guide.onclick=e=>{if(e.target===guide)guide.close()};
$('#lesson').addEventListener('click',e=>{
  const button=e.target.closest('[data-guide]');
  if(!button)return;
  const section=button.dataset.guide==='editor'?$('#transfer'):guide.querySelector('details');
  for(const item of guide.querySelectorAll('details'))item.open=item===section;
  guide.showModal();
  $('#guide .guideBody').scrollTop=0;
});
window.addEventListener('hashchange',()=>showLesson(true));
window.addEventListener('resize',()=>{if(input)refresh()});
showLesson();
})();
