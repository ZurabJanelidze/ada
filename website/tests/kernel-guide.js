// Async test body for tools/preview_test.py on public/kernel.html.
const one = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const check = (ok, message) => { if (!ok) throw Error(message + ' at ' + innerWidth + 'px'); };
const visible = el => !!el?.getClientRects().length;
const fits = () => check(document.documentElement.scrollWidth <= innerWidth, 'The page overflows horizontally');
const menu = one('#navLearn a[aria-current="page"]');
check(menu?.getAttribute('href') === 'kernel.html' && menu.textContent.trim() === 'The [ADA] kernel', 'Learn menu entry');
check(one('#kernel h1')?.textContent.trim() === 'The [ADA] kernel', 'Page title');
const chapters = all('#kernelLinks a');
const sections = all('#kernel section[id]');
const active = () => all('#kernelLinks a[aria-current="location"]');
check(chapters[0]?.hash === '#kernel', 'The index starts with the introduction');
check(['words','pins','inferences','theory'].every(id => sections.some(section => section.id === id)), 'Three parts and final example');
for (const a of all('a[href^="#"]')) {
  check(document.getElementById(a.hash.slice(1)), 'Missing anchor ' + a.hash);
}
for (const section of sections) {
  check(chapters.some(a => a.hash === '#' + section.id), 'Missing chapter link for ' + section.id);
}
fits();

const toggle = one('#indexToggle'), panel = one('#kernelLinks');
const compact = innerWidth <= 900;
check(visible(toggle) === compact && visible(panel) !== compact, 'Initial chapter index');
if (compact) {
  function expanded(open) {
    check(toggle.getAttribute('aria-expanded') === String(open) && visible(panel) === open,
          'Expected index to be ' + (open ? 'open' : 'closed'));
  }
  expanded(false);
  toggle.click();
  expanded(true);
  chapters[0].focus();
  chapters[0].dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', bubbles:true}));
  expanded(false);
  toggle.click();
  expanded(true);
  one('#kernelLinks a[href="#application"]').click();
  await until(() => location.hash === '#application' && active()[0]?.hash === '#application', 2200);
  expanded(false);
  check(one('#application').getBoundingClientRect().top >= toggle.offsetHeight - 1, 'The jump hides the heading');
}

const search = one('#termSearch');
if (compact) toggle.click();
search.value = 'Pin';
search.dispatchEvent(new Event('input'));
const pin = one('#termList a[href="#term-pin"]');
check(visible(pin) && !visible(one('#chapters')), 'Finding a definition by name');
pin.click();
await until(() => location.hash === '#term-pin' && !search.value && active()[0]?.hash === '#pins', 2200);
const position = one('#term-pin').getBoundingClientRect().top;
check(position > toggle.offsetHeight && position < innerHeight, 'The definition is visible after navigation');
check(visible(panel) !== compact && !one('#chapters').hidden, 'The index is restored after selecting a term');

const input = one('#testWord'), answer = one('#balanceAnswer'), trace = one('#depthTrace');
check(visible(one('#balanceLab')) && visible(input), 'The bracket experiment is available');
const words = [
  ['P[f[a]]', true, '0112210'],
  ['][', false, '-10'],
  ['P[[a]', false, '01221'],
  ['', true, '']
];
const explanations = new Set();
function inspect(word, valid, depths) {
  check(input.value === word, 'Wrong input for ' + JSON.stringify(word));
  const text = answer.textContent.trim();
  check(visible(answer) && text, 'Missing bracket explanation');
  if ('valid' in answer.dataset) {
    check(answer.dataset.valid === String(valid), 'Incorrect bracket decision for ' + JSON.stringify(word));
  }
  if (depths) {
    const counts = trace.textContent.replaceAll('−', '-').replace(/[^0-9-]/g, '');
    check(visible(trace) && counts === depths, 'Wrong sequence of depths for ' + word + ' (' + counts + ')');
  }
  fits();
  return text;
}
function typeWord(word) {
  input.value = word;
  input.dispatchEvent(new Event('input', {bubbles:true}));
}
for (const [word, valid, depths] of words) {
  const preset = all('#balanceLab [data-word]').find(button => button.dataset.word === word);
  check(preset, 'Missing preset ' + JSON.stringify(word));
  preset.click();
  const text = inspect(word, valid, depths);
  explanations.add(text);
  typeWord('[]');
  inspect('[]', true, '10');
  typeWord(word);
  check(inspect(word, valid, depths) === text, 'Typing and clicking disagree for ' + word);
}
check(explanations.size === words.length, 'The bracket answers must explain the different cases');
typeWord('x'.repeat(120));
fits();
typeWord('P[f[a]]');

const choices = all('#pinLab button[data-pin]'), result = one('#pinResult');
check(visible(one('#pinLab')) && choices.length >= 2, 'The pin experiment is available');
const explanationsByPin = new Map();
for (const choice of [...choices,choices[0]]) {
  choice.click();
  for (const button of choices) {
    check(button.getAttribute('aria-pressed') === String(button === choice), 'Incorrect pin selection');
  }
  const text = result.innerText.trim();
  check(visible(result) && text, 'The pin explanation must be visible');
  if (explanationsByPin.has(choice)) check(explanationsByPin.get(choice) === text, 'Returning to the first pin choice');
  explanationsByPin.set(choice,text);
  fits();
}
check(new Set(explanationsByPin.values()).size === choices.length, 'Each choice needs a distinct pin explanation');

const rewrites = all('#rewriteLab button[data-rewrite]');
check(visible(one('#rewriteLab')) && rewrites.length === 3, 'The rewrite experiment is available');
const lines = {together:'[Q[a]][[Q[a]]:[R[a]]]',later:'[Q[a]]\n[R[a]]',given:'[Q[a]][R[a]]'};
for (const choice of [...rewrites,rewrites[0]]) {
  choice.click();
  const mode = choice.dataset.rewrite;
  check(one('#rewriteLines').textContent === lines[mode], 'Result of ' + mode);
  check(one('#rewriteFacts').textContent === (mode === 'together' ? '[P[a]]' : '[P[a]][Q[a]]'), 'Earlier evidence for ' + mode);
  check(rewrites.every(button => button.getAttribute('aria-pressed') === String(button === choice)), 'Exactly one example selected');
  check(one('#rewriteResult').textContent.length > 0, 'Missing rewrite explanation');
  fits();
}
const ids = all('#kernel [id]').map(node => node.id);
check(ids.length === new Set(ids).size, 'Duplicate anchors');
const details = all('#kernel details');
check(details.length > 0, 'Expected worked answers');
for (const item of details) {
  const summary = item.querySelector('summary');
  check(summary?.textContent.trim(), 'Missing label for a worked answer');
  const before = item.open;
  summary.click();
  check(item.open !== before && item.textContent.trim() !== summary.textContent.trim(), 'Opening a worked answer');
  fits();
  summary.click();
  check(item.open === before, 'Restoring a worked answer');
}
details[0].open = true;
const beforePrint = details.map(item => item.open);
window.dispatchEvent(new Event('beforeprint'));
check(details.every(item => item.open), 'Printed copies include all the answers');
window.dispatchEvent(new Event('afterprint'));
check(details.every((item,i) => item.open === beforePrint[i]), 'Printing preserves the answers the reader had open');
details[0].open = false;
for (const a of chapters) {
  document.getElementById(a.hash.slice(1)).scrollIntoView({block:'start', behavior:'instant'});
  await until(() => active().length === 1 && active()[0] === a, 2200);
  check(active()[0] === a, 'Chapter tracking for ' + a.hash);
}
scrollTo(0,0);
await wait(150);
fits();
return {width:innerWidth, compact, chapters:chapters.length, words:words.length, pinChoices:choices.length, rewrites:rewrites.length, answers:details.length};
