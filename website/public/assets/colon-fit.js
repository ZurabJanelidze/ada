// A wiki column, proof drawer and citation preview can all have different
// widths. Re-measure the actual inline run when the available space changes.
if(!customElements.get('ada-colon'))customElements.define('ada-colon',class extends HTMLElement{
  connectedCallback(){
    // CodeMirror owns the attributes of its rendered marks. Custom
    // states let the browser style them without changing the editable DOM.
    const line=this.closest('.cm-line');
    if(line)this.internals??=this.attachInternals();
    const parent=line||this.parentElement,preceding=this.previousSibling;
    if(!parent||!preceding)return;
    // Leo measures word spacing together with the following expression.
    if(!line&&parent.firstElementChild?.localName==='ada-leo-fit')return;
    const range=document.createRange();
    range.selectNodeContents(preceding);
    if(preceding.nodeType===Node.TEXT_NODE)range.setEnd(preceding,preceding.length-preceding.data.match(/\s*$/)[0].length);
    const fit=()=>{
      if(!this.isConnected||!this.getClientRects().length)return;
      const edge=[...range.getClientRects()].at(-1);
      if(!edge)return;
      const style=getComputedStyle(parent),column=parent.getBoundingClientRect();
      const right=column.left+parent.clientLeft+parent.clientWidth-parseFloat(style.paddingRight);
      const full=parent.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      const width=this.getBoundingClientRect().width;
      const layout=width>=full-.5?'wrap':edge.right+parseFloat(style.fontSize)*.25+width>right?'display':'inline';
      if(line){
        if(this.layout===layout)return;
        const states=this.internals.states;
        if(states){
          if(this.layout)states.delete(this.layout);
          states.add(layout);this.layout=layout
        }
      }else if(this.dataset.layout!==layout)this.dataset.layout=layout
    };
    const schedule=()=>{
      cancelAnimationFrame(this.frame);
      this.frame=requestAnimationFrame(fit)
    };
    this.resize=new ResizeObserver(schedule);
    this.resize.observe(parent);this.resize.observe(this);
    document.fonts.ready.then(fit)
  }
  disconnectedCallback(){cancelAnimationFrame(this.frame);this.resize?.disconnect()}
});

