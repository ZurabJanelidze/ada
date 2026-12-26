// Run on public/team.html#jake using tools/preview_test.py.
const assert=(ok,message)=>{if(!ok)throw new Error(message)};
const one=selector=>document.querySelector(selector);
const all=selector=>Array.from(document.querySelectorAll(selector));
const tabs=all('.teamPicker [role=tab]'), keys=['ada','leo','anna','cole','lisa','jake','iris','milo'];
const previous=one('.teamPrev'), next=one('.teamNext');
const visible=el=>!!el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
const fits=el=>{const box=el.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth+.5};
const assertProfile=key=>{
  const tab=one('.teamPicker [aria-selected="true"]');
  const panels=all('.teamProfile').filter(visible);
  assert(panels.length===1&&panels[0].dataset.member===key,'Wrong panel for '+key);
  assert(tab.dataset.member===key&&tab.getAttribute('aria-controls')===panels[0].id,'Tab mismatch for '+key);
  assert(tab.tabIndex===0&&tabs.filter(t=>t.tabIndex===0).length===1,'Tab order');
  assert(panels[0].getAttribute('aria-labelledby')===tab.id,'Profile name');
  const portrait=panels[0].querySelector('[data-team-portrait]');
  const photo=portrait.querySelector('img');
  assert(photo.naturalWidth>=700&&photo.naturalWidth===photo.naturalHeight&&photo.alt,'Missing portrait for '+key);
  assert(visible(portrait)&&portrait.dataset.teamPortrait===key,'Wrong illustration');
  assert([previous,next,...tabs,portrait,panels[0].querySelector('h2')].every(fits),'Horizontal overflow');
  const bounds=portrait.getBoundingClientRect();
  assert(previous.getBoundingClientRect().right<=bounds.left&&next.getBoundingClientRect().left>=bounds.right,'Arrows obscure portrait');
  assert(document.documentElement.scrollWidth<=innerWidth+1,'Page too wide at '+innerWidth);
  return Math.floor(panels[0].getBoundingClientRect().bottom);
};
assert(tabs.map(t=>t.dataset.member).join()===keys.join(),'All eight characters in order');
assert(tabs.every(t=>t.querySelector('img').naturalWidth===(t.dataset.member==='iris'?768:256)),'Small avatars');
assert(one('#navLab [aria-current=page]').getAttribute('href')==='team.html','The Lab navigation');
assertProfile(location.hash.slice(1)||'ada');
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
assert(all('.teamExample dt').filter(visible).length===8,'Missing blackboard speakers');
assert(document.documentElement.scrollWidth<=innerWidth+1,'Example too wide');
return {width:innerWidth,characters:tabs.length,bottoms,example:one('.teamExample').open};
