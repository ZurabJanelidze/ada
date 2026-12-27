// Shared by the editor, wiki, catalogue, workspace and both theory maps.
(() => {
  'use strict';
  const page = new URL('../structure.html', document.currentScript.src);
  const labels = {
    S: 'Saturated · In v60 the expression and every replacement have order zero. Saturation implies uniformity.',
    U: 'Uniform but unsaturated · Within each expression the filled places agree, but some places remain open.',
    N: 'Non-uniform · Within an expression, two uses of the same binding fill different places.',
    '?': 'Undetermined · ADA could not inspect every required expression or deduction.'
  };
  const whole=/^(theory|draft|manuscript)$/i;
  function title(value,scope='Line'){
    let detail=labels[value];
    if (whole.test(scope) && value==='S')
      detail='Saturated · Every local line, including all proofs, subproofs and their replacements, is saturated and therefore uniform.';
    if (whole.test(scope) && value==='U')
      detail='Uniform but unsaturated · Every local line, including every proof and subproof, is uniform. At least one line is unsaturated.';
    if (/proof|theorem/i.test(scope) && value==='S')
      detail='Saturated · All included statements, deductions and their replacements are saturated and therefore uniform.';
    if (/proof|theorem/i.test(scope) && value==='U')
      detail='Uniform but unsaturated · Every included statement and deduction is uniform. At least one is unsaturated.';
    return scope+' · '+detail+' Learn about saturation and uniformity.';
  }
  function guideLink(className,label,href=page.href){
    const link=document.createElement('a');
    link.className=className;
    link.title=label;
    link.setAttribute('aria-label',label);
    link.href=href;
    link.target='_blank';
    link.rel='noopener';
    link.draggable=false;
    return link;
  }
  function badge(value, scope='Line'){
    if (!Object.hasOwn(labels,value)) return null;
    if (whole.test(scope) && !['S','U'].includes(value)) return null;
    const link=guideLink('structureBadge',title(value,scope));
    link.dataset.structure=value;
    return link;
  }
  function standardBadge(standard,scope='Theory'){
    if (standard!==true || !whole.test(scope)) return null;
    return guideLink('standardBadge',scope+' · Standard specialisation · Each specialisation in local proofs and subproofs keeps formal inputs in order without repetition. Learn more.',
      page.href+'#standard-specialisation');
  }
  function freeSlotsBadge(freeSlots,scope='Theory'){
    if (freeSlots!==true || !(whole.test(scope) || scope==='Proof')) return null;
    return guideLink('freeSlotsBadge',scope+' · Free slots only · All specialisations use free slots in reading order. No named abstractions or explicit position lists occur. Learn more.',
      page.href+'#free-slots');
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
  window.ADAStructure=Object.freeze({badge,standardBadge,freeSlotsBadge,combine,title});
})();
