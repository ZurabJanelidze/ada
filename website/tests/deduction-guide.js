// Local regression for tools/preview_test.py on public/deduction.html.
const one = q => document.querySelector(q), all = q => [...document.querySelectorAll(q)];
const check = (ok, message) => {if (!ok) throw Error(message)};
check(one('#navLearn a[aria-current=page]')?.getAttribute('href')==='deduction.html', 'Learn > Deduction rules');
check(all('#rules .schema .katex').length===2, 'The two v60 rule schemas should render');
check(one('#rewriting .schema .katex') && one('#introduction .schema .katex'), 'Rewriting and introduction by equality');
check(one('#rewriting pre').textContent.includes('taking 2, 1') && one('#replacements pre').textContent.includes('Deduce by'), 'Two editor examples');
check(!one('#rules .katex-error'), 'All mathematical formulas render');
check(all('#rules .witnessProof li').length===8, 'Eight steps of the witness proof');
for (const a of all('main a[href^="#"]')) check(document.getElementById(a.hash.slice(1)), a.hash);
const toggle = one('#ruleToggle');
if (toggle.offsetWidth) {
  check(!one('#ruleLinks').offsetWidth, 'Collapsed index');
  toggle.click();
  check(one('#ruleLinks').offsetWidth>0, 'Expanded index');
  one('.ruleIndex a[href="#application"]').click();
  await until(() => location.hash==='#application' && one('.ruleIndex a[aria-current]')?.hash==='#application', 1800);
  check(!one('#ruleLinks').offsetWidth && one('#application').getBoundingClientRect().top >= toggle.offsetHeight, 'Jump to application');
}
const buttons = all('.expression button');
check(buttons.length===4, 'Four roles');
for (const button of [...buttons,buttons[0]]) {
  button.click();
  check(one('.expression [aria-pressed=true]')===button, 'Selected role');
  check(one('.inference figcaption p:not([hidden])').id===button.getAttribute('aria-controls'), 'Role description');
  check(all('.inference figcaption p:not([hidden])').length===1, 'Exactly one visible explanation');
}
for (const el of all('#rules .formula,.inference,.expression, #rules pre')) {
  check(el.scrollWidth<=el.clientWidth + 1, 'Overflow at '+innerWidth+'px in '+el.tagName+' '+(el.dataset.tex||el.innerText));
}
check(document.documentElement.scrollWidth<=innerWidth,'Page overflow');
for (const a of all('.ruleIndex a')) {
  document.getElementById(a.hash.slice(1)).scrollIntoView();
  await until(() => a.getAttribute('aria-current')==='location', 1800);
  check(a.getAttribute('aria-current')==='location', 'Section tracking for '+a.hash);
}
scrollTo(0,0);
await wait(150);
return {width:innerWidth,sections:all('#rules section').length,rendered:all('#rules .katex').length};
