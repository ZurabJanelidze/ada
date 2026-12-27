// The article and all its definitions remain readable without these enhancements.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const toggle = byId('indexToggle');
  const links = byId('kernelLinks');
  const chapters = byId('chapters');
  const entries = [...chapters.querySelectorAll('a')];
  const targets = entries.map(a => byId(a.hash.slice(1)));
  const search = byId('termSearch');
  const termList = byId('termList');
  const termCount = byId('termCount');
  const terms = [...document.querySelectorAll('#kernel dfn[id]')].sort((a,b) => a.title.localeCompare(b.title));
  function filterTerms() {
    const query = search.value.trim().toLowerCase();
    termList.replaceChildren();
    chapters.hidden = !!query;
    termCount.textContent = '';
    if (!query) return;
    const matches = terms.filter(term => term.title.includes(query) || term.textContent.toLowerCase().includes(query));
    termCount.textContent = matches.length === 0 ? 'No definition matches. Try a shorter word.'
      : matches.length === 1 ? '1 definition matches.' : matches.length + ' definitions match.';
    for (const term of matches) {
      const link = document.createElement('a');
      link.href = '#' + term.id;
      link.textContent = term.title;
      termList.append(link);
    }
  }
  function resetTerms() {
    if (!search.value) return;
    search.value = '';
    filterTerms();
  }
  search.addEventListener('input', filterTerms);
  search.addEventListener('keydown', event => {
    const first = termList.querySelector('a');
    if (!first) return;
    if (event.key === 'ArrowDown' || event.key === 'Enter') {
      event.preventDefault();
      if (event.key === 'Enter') first.click();
      else first.focus();
    }
  });
  byId('lookUp').hidden = false;
  const close = () => toggle.setAttribute('aria-expanded','false');
  toggle.hidden = false;
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded') !== 'true')));
  links.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const destination = byId(link.hash.slice(1));
    // Move keyboard focus to the text before hiding the small-screen index.
    destination.tabIndex = -1;
    destination.focus({preventScroll:true});
    close();
    if (termList.contains(link)) requestAnimationFrame(resetTerms);
  });
  document.addEventListener('click', event => {
    if (!toggle.contains(event.target) && !links.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (links.contains(event.target) && search.value) {
      resetTerms();
      search.focus();
    } else if (toggle.getAttribute('aria-expanded') === 'true') {
      close();
      toggle.focus();
    }
  });
  let active;
  function track() {
    const cutoff = Math.max(56, innerHeight * 0.22);
    const pos = targets.findLastIndex(target => target.getBoundingClientRect().top <= cutoff);
    const next = entries[Math.max(0,pos)];
    if (active === next) return;
    active?.removeAttribute('aria-current');
    active = next;
    active.setAttribute('aria-current','location');
    toggle.querySelector('span').textContent = active.textContent;
    if (toggle.offsetWidth || chapters.hidden || links.contains(document.activeElement)) return;
    // Only scroll the index, never the reader's document.
    const bounds = links.getBoundingClientRect();
    const rect = active.getBoundingClientRect();
    if (rect.top < bounds.top + byId('lookUp').offsetHeight || rect.bottom > bounds.bottom) {
      links.scrollTop += rect.top - bounds.top - bounds.height / 2;
    }
  }

  const word = byId('testWord');
  const trace = byId('depthTrace');
  const answer = byId('balanceAnswer');
  function checkBrackets() {
    let depth = 0, position = 0, firstError = 0;
    const cells = document.createDocumentFragment();
    for (const letter of word.value) {
      position++;
      if (letter === '[') depth++;
      if (letter === ']') depth--;
      const cell = document.createElement('span');
      const symbol = document.createElement('b');
      symbol.textContent = letter === ' ' ? '·' : letter;
      cell.append(symbol,String(depth));
      if (depth < 0 && !firstError) {
        firstError = position;
        cell.className = 'firstError';
      } else if (letter === '[' || letter === ']') cell.className = 'bracket';
      cells.append(cell);
    }
    trace.replaceChildren(cells);
    answer.dataset.valid = String(!firstError && depth === 0);
    if (firstError) answer.textContent = 'This word fails the bracket test. Character ' + firstError +
      ' closes a bracket before there is an opening bracket to match it. The count first falls below zero here.';
    else if (depth) answer.textContent = 'This word fails the bracket test. The count ends at ' + depth +
      (depth === 1 ? ', so one opening bracket still needs its partner.' : ', so ' + depth + ' opening brackets still need partners.');
    else if (!position) answer.textContent = 'The empty word is an expression. There are no characters to change the starting count of zero.';
    else answer.textContent = 'This word is an expression. The count never falls below zero and finishes at zero.';
  }
  word.addEventListener('input',checkBrackets);
  for (const button of document.querySelectorAll('#balanceLab [data-word]')) {
    button.addEventListener('click', () => { word.value = button.dataset.word; checkBrackets(); });
  }
  checkBrackets();
  byId('balanceLab').hidden = false;

  const explanations = {
    local: 'The first child declares x at the root. The paths to both later occurrences pass through that root, so we stop there. All three occurrences share one local binding.',
    fixed: 'All three occurrences refer to the x that was fixed before we read the word. The first child uses that existing name. It introduces no new binding inside the word.',
    split: 'The first two occurrences of x share the pin at the root. The root has no bare child y. The last letter is therefore controlled by the node Q[y], which has y as its own bare child. There are two local bindings.'
  };
  const pinChoices = [...document.querySelectorAll('#pinLab [data-pin]')];
  function choosePin(choice) {
    for (const button of pinChoices) button.setAttribute('aria-pressed',String(button === choice));
    const mode = choice.dataset.pin;
    const display = byId('pinWord');
    display.dataset.mode = mode;
    function point(name) {
      const mark = document.createElement('mark');
      mark.textContent = name;
      return mark;
    }
    display.replaceChildren('[',point('x'),'][P[',point('x'),']]:[Q[',point(mode === 'split' ? 'y' : 'x'),']]');
    byId('pinResult').textContent = explanations[mode];
  }
  for (const button of pinChoices) button.addEventListener('click',() => choosePin(button));
  choosePin(pinChoices[0]);
  byId('pinLab').hidden = false;

  const rewriteChoices = [...document.querySelectorAll('#rewriteLab [data-rewrite]')];
  function showRewrite(choice) {
    for (const button of rewriteChoices) button.setAttribute('aria-pressed',String(button === choice));
    const mode = choice.dataset.rewrite;
    byId('rewriteFacts').textContent = mode === 'together' ? '[P[a]]' : '[P[a]][Q[a]]';
    byId('rewriteLines').textContent = mode === 'together' ? '[Q[a]][[Q[a]]:[R[a]]]'
      : mode === 'later' ? '[Q[a]]\n[R[a]]' : '[Q[a]][R[a]]';
    byId('rewriteResult').textContent = {
      together: 'Both selections see only P[a]. The second result is an inference. Its premise still asks for Q[a].',
      later: 'The first line makes Q[a] available. The second line can therefore deliver R[a].',
      given: 'The opening context already supplies Q[a]. Both applications can finish on the same line.'
    }[mode];
  }
  for (const button of rewriteChoices) button.addEventListener('click',() => showRewrite(button));
  showRewrite(rewriteChoices[0]);
  byId('rewriteLab').hidden = false;

  byId('kernelPrint').hidden = false;
  byId('kernelPrint').addEventListener('click',() => window.print());
  const closed = new Set();
  window.addEventListener('beforeprint', () => {
    for (const item of document.querySelectorAll('#kernel details:not([open])')) {
      closed.add(item);
      item.open = true;
    }
  });
  window.addEventListener('afterprint', () => {
    for (const item of closed) item.open = false;
    closed.clear();
  });
  window.addEventListener('scroll',track,{passive:true});
  window.addEventListener('resize',track);
  track();
})();
