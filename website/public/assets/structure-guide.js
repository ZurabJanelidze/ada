(() => {
  const demo=document.querySelector('.slotDemo');
  const inputs=[...demo.querySelectorAll('[data-slot]')],caption=demo.querySelector('figcaption');
  function render(){
    const [a,b]=inputs.map(button=>button.getAttribute('aria-pressed')==='true');
    const [label,explanation]=a&&b?
      ['Saturated','Both uses of P fill their only place. The inputs may differ.']:
      a===b?['Uniform but unsaturated','Both uses of P leave the same place open.']:
      ['Non-uniform','Only the '+(a?'first':'second')+' use of P fills its place. The two uses disagree.'];
    caption.querySelector('[data-structure]').hidden=!(a&&b);
    caption.querySelector('strong').textContent=label;
    caption.querySelector('p').textContent=explanation;
  }
  for(const button of inputs)button.addEventListener('click',()=>{
    const fill=button.getAttribute('aria-pressed')!=='true';
    button.setAttribute('aria-pressed',String(fill));
    button.textContent=fill?button.dataset.slot:'';
    render();
  });
})();

(() => {
  const demo=document.querySelector('.mappingDemo');
  if(!demo)return;
  const find=q=>demo.querySelector(q),badge=find('[data-structure]');
  let inputs='xz';
  function render(){
    const names=[...inputs],indices=names.map(x=>'xyz'.indexOf(x)+1);
    const repeated=new Set(names).size!==names.length;
    const ordered=indices.every((n,i)=>!i||n>indices[i-1]);
    const [grade,reason]=!inputs?['I0','The fixed d uses none of the inputs.']:
      inputs==='xyz'?['I0','Each input occurs once, in its original position.']:
      repeated?['','A repeated input rules out every I qualifier.']:
      ordered?['I1','The list omits an input and preserves the order of those it uses.']:
      ['I2','The order changes and each selected input occurs once.'];
    const label='S'+names.length+grade;
    const body=names.length?names:['d'],instance=indices.length?indices.map(i=>'abc'[i-1]):['d'];
    find('[data-formula]').textContent='R('+body.join(', ')+') → R('+instance.join(', ')+')';
    find('[data-explanation]').textContent='Input list ('+indices.join(', ')+'). Its length gives S'+names.length+'. '+reason;
    find('[data-instruction]').textContent='[x][y][z][F[x][y][z]]%[R['+body.join('][')+']]';
    badge.dataset.saturationBadge=label;
    badge.setAttribute('aria-label',label);
    for(const button of demo.querySelectorAll('[data-arg]'))button.disabled=inputs.length===4;
    for(const button of demo.querySelectorAll('[data-action]'))button.disabled=!inputs;
    for(const button of demo.querySelectorAll('[data-sample]'))button.setAttribute('aria-pressed',String(inputs===button.dataset.sample));
  }
  demo.addEventListener('click',event=>{
    const control=event.target.closest('button');
    if(!control)return;
    const {arg,action,sample}=control.dataset;
    inputs=arg?inputs+arg:action==='undo'?inputs.slice(0,-1):sample||'';
    render();
  });
  render();
  demo.hidden=false;
})();
