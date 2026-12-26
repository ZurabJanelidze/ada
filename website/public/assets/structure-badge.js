// Shared by the editor, wiki, catalogue, workspace and both theory maps.
(() => {
  'use strict';
  const page = new URL('../structure.html', document.currentScript.src);
  const labels = {
    S: 'Saturated · Every required place is filled. This also implies uniformity.',
    U: 'Uniform but unsaturated · Within each expression the filled places agree, but some places remain open.',
    N: 'Non-uniform · Within an expression, two uses of the same binding fill different places.',
    '?': 'Undetermined · ADA could not inspect every required expression or deduction.'
  };
  const whole=/^(theory|draft|manuscript)$/i;
  function title(value,scope='Line'){
    let detail=labels[value];
    if (whole.test(scope) && value==='S')
      detail='Saturated · Every local line, including every proof and subproof, is saturated and therefore uniform.';
    if (whole.test(scope) && value==='U')
      detail='Uniform but unsaturated · Every local line, including every proof and subproof, is uniform. At least one line is unsaturated.';
    if (/proof|theorem/i.test(scope) && value==='S')
      detail='Saturated · All included statements and deductions are saturated and therefore uniform.';
    if (/proof|theorem/i.test(scope) && value==='U')
      detail='Uniform but unsaturated · Every included statement and deduction is uniform. At least one is unsaturated.';
    return scope+' · '+detail+' Learn about saturation and uniformity.';
  }
  function badge(value, scope='Line'){
    if (!Object.hasOwn(labels,value)) return null;
    if (whole.test(scope) && !['S','U'].includes(value)) return null;
    const link=document.createElement('a');
    link.className='structureBadge';
    link.dataset.structure=value;
    link.title=title(value,scope);
    link.setAttribute('aria-label',link.title);
    link.href=page.href;
    link.target='_blank';
    link.rel='noopener';
    link.draggable=false;
    return link;
  }
  function combine(values){
    let result;
    for (const v of values){
      if (v==null) continue;
      if (v==='N') return v;
      if (v!=='S' && v!=='U') result='?';
      else if (!result || result==='S') result=v;
    }
    return result||'?';
  }
  window.ADAStructure=Object.freeze({badge,combine,title});
})();
