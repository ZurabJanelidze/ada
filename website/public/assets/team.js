/* Profiles stay readable in document order without JavaScript. */
(() => {
  'use strict';
  const root = document.querySelector('.team');
  const profiles = Array.from(root.querySelectorAll('.teamProfile'));
  const picker = root.querySelector('.teamPicker');
  const controls = root.querySelector('.teamControls');
  const previous = controls.querySelector('.teamPrev');
  const next = controls.querySelector('.teamNext');
  const status = root.querySelector('.teamAnnouncement');
  const writing = root.querySelector('#leo-writing');
  const topics = Array.from(writing.querySelectorAll('details'));
  const toggleAll = writing.querySelector('button[aria-controls="leo-topics"]');
  const expanded = () => topics.every(topic => topic.open);
  function updateTopics() {
    toggleAll.textContent = expanded() ? 'Collapse all' : 'Expand all';
  }
  toggleAll.addEventListener('click', () => {
    const open = !expanded();
    for (const topic of topics) topic.open = open;
    updateTopics();
  });
  for (const topic of topics) topic.addEventListener('toggle', updateTopics);
  updateTopics();
  toggleAll.hidden = false;
  const name = profile => profile.querySelector('h2 b').textContent;
  const pageTitle = document.title;
  const thumbnail = key => 'assets/portraits/' + key + '-sm.webp?v=2';
  const tabs = profiles.map(profile => {
    const key = profile.dataset.member;
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'choose-' + key;
    tab.dataset.member = key;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', profile.id);
    const image = new Image(84, 84);
    image.src = thumbnail(key);
    image.alt = '';
    tab.append(image, name(profile));
    picker.append(tab);
    profile.tabIndex = 0;
    profile.setAttribute('role', 'tabpanel');
    profile.setAttribute('aria-labelledby', tab.id);
    for (const link of profile.querySelectorAll('.teamStory a')) {
      link.insertAdjacentHTML('beforeend', icon('arrow', 17));
    }
    return tab;
  });
  previous.innerHTML = icon('back',21);
  next.innerHTML = icon('arrow',21);
  const count = profiles.length;
  let selected = -1;
  function show(index, announce = false) {
    index = (index + count) % count;
    if (index === selected) return;
    selected = index;
    const active = profiles[index];
    writing.hidden = active.dataset.member !== 'leo';
    profiles.forEach((profile,i) => {
      profile.toggleAttribute('inert', i !== index);
      tabs[i].setAttribute('aria-selected', String(i === index));
      tabs[i].tabIndex = i === index ? 0 : -1;
    });
    previous.title = 'Previous profile · ' + name(profiles[(index + count - 1) % count]);
    next.title = 'Next profile · ' + name(profiles[(index + 1) % count]);
    document.title = name(active) + ' · ' + pageTitle;
    if (announce) status.textContent = active.querySelector('h2').textContent;
  }
  function choose(index, focusTab) {
    show(index, !focusTab);
    const hash = '#' + profiles[selected].dataset.member;
    if (location.hash !== hash) {
      try { history.pushState(null, '', hash); }
      catch { location.hash = hash; }
    }
    if (focusTab) tabs[selected].focus({preventScroll:true});
  }
  function restore() {
    const key = location.hash.slice(1).toLowerCase();
    if (key === 'content' && selected !== -1) return;
    if (key === writing.id) {
      show(profiles.findIndex(p => p.dataset.member === 'leo'));
      writing.focus({preventScroll:true});
      writing.scrollIntoView({block:'start'});
      return;
    }
    const focusTab = picker.contains(document.activeElement);
    show(Math.max(0, profiles.findIndex(p => p.dataset.member === key)), !focusTab);
    if (focusTab) tabs[selected].focus({preventScroll:true});
  }
  tabs.forEach((tab,i) => tab.addEventListener('click', () => choose(i,true)));
  picker.addEventListener('keydown', event => {
    const target = {ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: count - 1};
    if (!Object.hasOwn(target, event.key) || event.metaKey || event.altKey || event.ctrlKey) return;
    event.preventDefault();
    choose(target[event.key],true);
  });
  previous.addEventListener('click', () => choose(selected - 1,false));
  next.addEventListener('click', () => choose(selected + 1,false));
  window.addEventListener('hashchange', restore);
  restore();
  picker.hidden = controls.hidden = false;

  for (const speaker of root.querySelectorAll('.teamExample dt')) {
    const key = speaker.textContent.toLowerCase();
    const image = new Image(36,36);
    image.alt = '';
    image.src = thumbnail(key);
    speaker.prepend(image);
  }
})();
