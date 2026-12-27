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
