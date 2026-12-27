// Shared by the editor, wiki, catalogue, workspace and both theory maps.
(() => {
  'use strict';
  const page = new URL('../structure.html', document.currentScript.src);
  const whole=/^(theory|draft|manuscript)$/i;
  const graded=/^(?:S(0|[1-9]\d{0,14})?)?(?:I([012]))?(A?)$/;
  // The largest domain and the weakest restriction can occur in different
  // deductions. Authorship is assigned separately for the enclosing work.
  function combineBadges(values){
    let n=0,i=0,seen=false,saturated=true,known=true;
    for(const value of values){
      const m=typeof value==='string'&&graded.exec(value);
      if(!m)return null;
      seen=true;
      if(!value.startsWith('S'))saturated=false;
      else if(!m[1])known=false;
      else n=Math.max(n,Number(m[1]));
      i=Math.max(i,Number(m[2]??3))
    }
    return seen?(saturated?'S'+(known?n:''):'')+(i===3?'':'I'+i):null
  }
  function title(value,scope='Line'){
    if(value==='A')return scope+' · '+(whole.test(scope)||/section/i.test(scope)?
      '[ADA] generated every local proof.':'[ADA] generated this proof.')+' Learn about proof generation.';
    const m=value&&graded.exec(value);
    if(m&&value!=='S'){
      const bound=m[1]==null?'':m[1]==='0'?' No replacement passes on any arguments.':
        ' The largest domain of a replacement mapping has '+m[1]+' element'+(m[1]==='1'?'':'s')+'.';
      const restrictions=[
        ' Every replacement mapping is the identity or empty.',
        ' Every replacement mapping is strictly increasing. At least one nonempty mapping is not the identity.',
        ' Every replacement mapping is injective. At least one is not strictly increasing.',
        ' Some replacement mapping passes on the same argument more than once.'
      ];
      const credit=m[3]?(whole.test(scope)||/section/i.test(scope)?
        ' [ADA] generated every local proof.':' [ADA] generated this proof.'):'';
      return scope+' ·'+(value.startsWith('S')?' Saturated.':'')+bound+
        (m[1]||m[2]?restrictions[m[2]??3]:'')+credit+' Learn about saturation badges.'
    }
    return scope+' · Saturated. Learn about saturation badges.';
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
    if(!value||!graded.test(value))return null;
    const link=guideLink('structureBadge',title(value,scope),page.href+'#saturation-badges');
    link.dataset.structure=value[0];
    link.dataset.saturationBadge=value;
    return link
  }
  function editionBadge(record,scope='Theory'){
    if(!record)return null;
    const mark=record.saturationVersion===60?(record.saturationBadge??''):record.structure==='S'?'S':'';
    return badge(mark+(record.adaGenerated===true?'A':''),scope)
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
  window.ADAStructure=Object.freeze({badge,editionBadge,combine,combineBadges,title});
})();
