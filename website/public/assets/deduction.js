(() => {
  'use strict';
  const roles = [...document.querySelectorAll('.expression button')];
  function selectRole(chosen) {
    for (const button of roles) {
      button.setAttribute('aria-pressed', String(button === chosen));
      document.getElementById(button.getAttribute('aria-controls')).hidden = button !== chosen;
    }
  }
  for (const button of roles) button.addEventListener('click', () => selectRole(button));
  selectRole(roles[0]);

  const print = document.getElementById('printRules');
  print.hidden = false;
  print.addEventListener('click', () => window.print());

  if (window.katex) {
    for (const node of document.querySelectorAll('#rules [data-tex]')) {
      katex.render(node.dataset.tex, node, {displayMode:node.classList.contains('formula')});
    }
  }
  const links = [...document.querySelectorAll('.ruleIndex a')];
  const sections = links.map(link => document.getElementById(link.hash.slice(1)));
  const toggle = document.getElementById('ruleToggle');
  toggle.hidden = false;
  const closeIndex = () => toggle.setAttribute('aria-expanded', 'false');
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true')));
  document.addEventListener('click', event => {
    if (!toggle.contains(event.target)) closeIndex();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      closeIndex();
      toggle.focus();
    }
  });
  let current;
  function trackSection() {
    const index = sections.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * 0.25);
    const next = links[Math.max(index, 0)];
    if (current === next) return;
    current?.removeAttribute('aria-current');
    next.setAttribute('aria-current', 'location');
    toggle.querySelector('span').textContent = next.lastChild.textContent;
    current = next;
  }
  addEventListener('scroll', trackSection, {passive:true});
  addEventListener('resize', trackSection);
  trackSection();
})();
