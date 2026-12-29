// Run on public/team.html#jake using tools/preview_test.py.
const assert=(ok,message)=>{if(!ok)throw new Error(message)};
const one=selector=>document.querySelector(selector);
const all=selector=>Array.from(document.querySelectorAll(selector));
const tabs=all('.teamPicker [role=tab]'), keys=['ada','leo','anna','cole','lisa','jake','iris','tess','milo'];
const previous=one('.teamPrev'), next=one('.teamNext');
const guide=one('#leo-writing');
const visible=el=>!!el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
const fits=el=>{const box=el.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth+.5};
const assertProfile=key=>{
  const tab=one('.teamPicker [aria-selected="true"]');
  const panels=all('.teamProfile').filter(visible);
  assert(panels.length===1&&panels[0].dataset.member===key,'Wrong panel for '+key);
  assert(tab.dataset.member===key&&tab.getAttribute('aria-controls')===panels[0].id,'Tab mismatch for '+key);
  assert(tab.tabIndex===0&&tabs.filter(t=>t.tabIndex===0).length===1,'Tab order');
  assert(visible(guide)===(key==='leo'),'Writing guide visibility for '+key);
  assert(panels[0].getAttribute('aria-labelledby')===tab.id,'Profile name');
  const portrait=panels[0].querySelector('[data-team-portrait]');
  const photo=portrait.querySelector('img');
  assert(photo.naturalWidth===(key==='ada'?712:768)&&photo.naturalWidth===photo.naturalHeight&&photo.alt,
    'Missing portrait for '+key);
  const filename=new URL(photo.src).pathname.split('/').pop();
  assert([key+'.webp',key+'-closed.webp'].includes(filename),'Wrong full-size portrait for '+key);
  assert(visible(portrait)&&portrait.dataset.teamPortrait===key,'Wrong illustration');
  assert([previous,next,...tabs,portrait,panels[0].querySelector('h2')].every(fits),'Horizontal overflow');
  const bounds=portrait.getBoundingClientRect();
  assert(previous.getBoundingClientRect().right<=bounds.left&&next.getBoundingClientRect().left>=bounds.right,'Arrows obscure portrait');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'Page too wide at '+innerWidth);
  return Math.floor(panels[0].getBoundingClientRect().bottom);
};
assert(tabs.map(t=>t.dataset.member).join()===keys.join(),'All nine characters in order');
for(const tab of tabs){
  const img=tab.querySelector('img'),key=tab.dataset.member;
  assert(img.naturalWidth===256&&img.naturalHeight===256&&new URL(img.src).pathname.endsWith('/'+key+'-sm.webp'),
    'Wrong thumbnail for '+key);
}
assert(one('#navLab [aria-current=page]').getAttribute('href')==='team.html','The Lab navigation');
assertProfile(location.hash==='#leo-writing'?'leo':location.hash.slice(1)||'ada');
const bottoms=[];
for(const [i,tab] of tabs.entries()){
  tab.click();
  assert(location.hash==='#'+keys[i],'Shareable link');
  bottoms.push(assertProfile(keys[i]));
}
if(innerWidth>760)assert(new Set(bottoms).size===1,'Profile navigation moved');
next.click();assertProfile('ada');
previous.click();assertProfile('milo');
tabs[2].focus();tabs[2].click();
for(const [key,id] of [['Home','ada'],['ArrowLeft','milo'],['ArrowRight','ada'],['End','milo']]){
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  assertProfile(id);
  assert(document.activeElement.dataset.member===id,'Keyboard focus');
}
history.back();
await until(()=>location.hash==='#ada');assertProfile('ada');
history.forward();
await until(()=>location.hash==='#milo');assertProfile('milo');
location.hash='cole';
await until(()=>visible(one('#profile-cole')));assertProfile('cole');
one('.teamExample summary').click();
assert(all('.teamExample dt').filter(visible).length===keys.length,'Missing blackboard speakers');
for(const speaker of all('.teamExample dt')){
  const key=speaker.textContent.trim().toLowerCase();
  assert(speaker.querySelector('img')?.src===one('#choose-'+key+' img').src,'Wrong blackboard portrait for '+key);
}
assert(document.documentElement.scrollWidth<=innerWidth+1,'Example too wide');
tabs[1].click();
const link=one('#profile-leo a[href="#leo-writing"]');
assert(link&&fits(link)&&one('#profile-leo a[href="strategies/index.html"]'),'Missing Leo links');
link.click();
await until(()=>location.hash==='#leo-writing'&&document.activeElement===guide);
assertProfile('leo');
const topics=all('#leo-topics details'),toggle=one('[aria-controls="leo-topics"]');
assert(topics.length===9&&topics[0].open&&topics[0].textContent.includes('Rewrite with Leo'),
  'Missing argument regulations');
assert(topics.every(t=>t.querySelector('summary h3')),'Missing topic titles');
toggle.click();
assert(topics.every(t=>t.open)&&toggle.textContent==='Collapse all','Expand all topics');
assert(document.documentElement.scrollWidth<=innerWidth+1&&all('#leo-writing blockquote').every(fits),
  'Expanded writing examples too wide');
const heading=topics.at(-1).querySelector('summary');
heading.focus();
assert(document.activeElement===heading,'Topic is not keyboard accessible');
heading.click();
await until(()=>toggle.textContent==='Expand all');
toggle.click();toggle.click();
assert(topics.every(t=>!t.open),'Collapse all topics');
topics[0].querySelector('summary').click();
tabs[2].click();assertProfile('anna');
history.back();
await until(()=>location.hash==='#leo-writing'&&document.activeElement===guide);
assertProfile('leo');
assert(topics[0].open,'Navigating away lost the selected topic');
return {width:innerWidth,characters:tabs.length,bottoms,example:one('.teamExample').open,topics:topics.length};
