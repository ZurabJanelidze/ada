(() => {
 'use strict';
 const one=s=>document.querySelector(s),many=s=>Array.from(document.querySelectorAll(s));
 function element(tag,cls,text){
   const node=document.createElement(tag);
   if(cls)node.className=cls;
   if(text)node.textContent=text;
   return node
 }
 const offline=document.body.dataset.lab;
 if(offline)for(const a of many('a[href]')){
   const path=a.getAttribute('href');
   if(path.startsWith('#'))continue;
   if(path==='manual.html'){a.href='#start';continue}
   a.href=new URL(path,offline).href;a.target='_blank';a.rel='noopener noreferrer'
 }
 const rail=one('#manualRail'),toggle=one('#manualToggle'),query=one('#manualQuery');
 const contents=one('#manualContents'),matches=one('#manualMatches');
 const links=many('#manualContents a'),chapters=links.map(a=>document.getElementById(a.hash.slice(1)));
 function closeMenu(){toggle.setAttribute('aria-expanded','false');rail.classList.remove('expanded')}
 toggle.onclick=()=>toggle.setAttribute('aria-expanded',String(rail.classList.toggle('expanded')));
 rail.addEventListener('click',e=>{if(e.target.closest('a'))closeMenu()});
 rail.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu();toggle.focus()}});
 let previous;
 function track(){
   const current=chapters.findLastIndex(s=>s.getBoundingClientRect().top<innerHeight*.26);
   const link=links[Math.max(0,current)];
   if(previous===link)return;
   previous?.removeAttribute('aria-current');link.setAttribute('aria-current','location');previous=link;
   if(!query.value&&!rail.classList.contains('expanded')&&toggle.offsetWidth===0){
     const nav=one('#manualNav');
     if(link.offsetTop<nav.scrollTop||link.offsetTop+link.offsetHeight>nav.scrollTop+nav.clientHeight)
       nav.scrollTop=link.offsetTop-nav.clientHeight*.45
   }
 }
 window.addEventListener('scroll',track,{passive:true});track();
 const index=[];
 for(const section of chapters){
   let entry;
   for(const node of section.children){
     if(/^H[23]$/.test(node.tagName)){
       entry={id:node.id||section.id,title:node.textContent.replace(/^\d\d(?=\D)/,''),text:''};
       index.push(entry)
     }else entry.text+=' '+node.textContent
   }
 }
 const norm=s=>s.toLowerCase().replace(/\s+/g,' ').trim();
 query.oninput=()=>{
   const q=norm(query.value),words=q.split(' ');
   contents.hidden=!!q;matches.hidden=!q;matches.replaceChildren();
   if(!q)return;
   const found=index.filter(t=>words.every(w=>norm(t.title+' '+t.text).includes(w)))
     .sort((a,b)=>Number(norm(b.title).includes(q))-Number(norm(a.title).includes(q)));
   const count=element('p','',found.length?found.length+' matching topic'+(found.length===1?'':'s'):'No matching topics');
   count.setAttribute('role','status');matches.append(count);
   for(const item of found){
     const a=element('a','',item.title);a.href='#'+item.id;
     const text=item.text.replace(/\s+/g,' ').trim(),pos=norm(text).indexOf(words[0]);
     const start=Math.max(0,pos-36);
     a.append(element('small','',(start?'…':'')+text.slice(start,start+110)+(text.length>start+110?'…':'')));
     matches.append(a)
   }
 };
 query.onkeydown=e=>{if(e.key==='Enter')matches.querySelector('a')?.click()};
 let closed=[];
 window.addEventListener('beforeprint',()=>{
   closed=many('#manual details:not([open])');closed.forEach(d=>d.open=true)
 });
 window.addEventListener('afterprint',()=>closed.forEach(d=>d.open=false));
 one('#manualPrint').onclick=()=>window.print();
 let engine;
 function ready(){
   if(window.adaReadingModel&&window.adaCheckPythonEditionV60)return Promise.resolve();
   return engine??=Promise.all(['reader-model','python-export-v60'].map(name=>new Promise((resolve,reject)=>{
     const script=document.createElement('script');script.src='assets/'+name+'.js?v=60';
     script.onload=resolve;script.onerror=()=>reject(Error('The checker could not load. Please try again.'));
     document.head.append(script)
   }))).catch(error=>{engine=null;throw error})
 }
 async function check(text,signal){
   if(!text.trim())throw Error('Write a theory and a proof first.');
   if(/^\s*\/\/\s*@/m.test(text))throw Error('Use plain manuscript text. File headers belong in the editor.');
   await ready();
   if(signal.aborted)return;
   const model=await window.adaReadingModel(text,[]),plan=model.verification;
   if(signal.aborted)return;
   if(plan.imports.length||plan.boolean)throw Error('Use the full editor for external dependencies.');
   const broken=plan.lines.find(s=>s.startsWith('!citation-error '));
   if(broken)throw Error(broken.slice(16));
   if(plan.unfinished)throw Error('A sentence is unfinished. Check full stops, brackets and QED.');
   if(!plan.claims.length)throw Error('No theorem to check. An axiom or conjecture does not require a proof.');
   const report=await window.adaCheckPythonEditionV60(model,{signal});
   if(report.kernel!=='60')throw Error('The v60 checker is unavailable. Reload this page to try again.');
   if(!report.complete){
     const claim=plan.claims.find(c=>report.verdicts[c.stamp]!=='confirmed');
     if(!claim)throw Error('Check the declarations and the scope of each step. Use Proof output in the editor for details.');
     const state=report.verdicts[claim.stamp];
     throw Error('Result '+claim.stamp+' · '+(state==='missing'?'Supply the missing steps and finish with QED.':
       state==='dependent'?'Check the earlier results it needs.':'Proof not confirmed. Check the rule, its inputs and the available premises.'))
   }
   return report.confirmed+' proof'+(report.confirmed===1?'':'s')+' confirmed with v'+report.kernel
 }
 async function copy(text,button){
   try{await navigator.clipboard.writeText(text)}
   catch{
     const area=element('textarea');area.value=text;area.style.cssText='position:fixed;left:-1000px;top:0';
     document.body.append(area);area.select();
     let ok=false;try{ok=document.execCommand('copy')}catch{}
     area.remove();button.focus({preventScroll:true});
     if(!ok){button.textContent='Select text to copy';return}
   }
   button.textContent='Copied';setTimeout(()=>button.textContent='Copy',1500)
 }
 function action(label,handler,cls=''){
   const b=element('button',cls,label);b.type='button';b.onclick=handler;return b
 }
 const local=location.protocol==='file:';
 for(const [i,pre] of many('#manual pre[data-example]').entries()){
   const original=pre.textContent;
   const title=original.match(/^Theory \d+ \(([^)]+)\)/)?.[1]||'Practice '+(i+1);
   const box=element('div','practiceBox'),bar=element('div','practiceActions');
   const area=element('textarea'),status=element('output');
   area.value=original;area.spellcheck=false;area.setAttribute('aria-label',title+' · editable manuscript');
   area.autocapitalize='off';area.setAttribute('autocorrect','off');
   area.rows=Math.max(5,Math.min(14,original.split('\n').length+1));
   status.setAttribute('aria-live','polite');
   const head=element('div','practiceHead');
   head.append(element('span','','Example '+String(i+1).padStart(2,'0')+'   /   Edit and check · v60'),action('Copy',e=>copy(area.value,e.currentTarget)));
   let job,channel,timer;
   function feedback(message,state=''){status.textContent=message;status.dataset.state=state}
   function cancel(){
     job?.abort();job=null;run.textContent='Check';feedback('')
   }
   function edited(){cancel();pre.textContent=area.value}
   const run=action('Check',async()=>{
     if(job){cancel();return}
     const task=job=new AbortController();run.textContent='Stop';feedback('Checking the written steps…');
     try{
       const result=await check(area.value,task.signal);
       if(task===job)feedback(result,'ok')
     }catch(err){if(task===job)feedback(err.message,'error')}
     finally{if(task===job){job=null;run.textContent='Check'}}
   },'runPractice');
   area.oninput=edited;
   area.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run.click()}};
   function save(){
     const url=URL.createObjectURL(new Blob([area.value.trimEnd()+'\n'],{type:'application/octet-stream'}));
     const a=element('a');a.download=title.replace(/[^\p{L}\p{N}_-]+/gu,'_')+'.ada';
     a.href=url;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
   }
   bar.append(run,action('Reset',()=>{area.value=original;edited();area.focus()}),action('Save .ada',save));
   // Transfer only the selected plain-text example to a new, isolated draft.
   // Keep manuscript text out of URLs and shared persistent storage.
   if(!local&&'BroadcastChannel' in window)bar.append(action('Open in editor ↗',()=>{
     const source=area.value;
     if(!source.trim()||/^\s*\/\/\s*@/m.test(source)){feedback('Use plain manuscript lines without file headers.','error');return}
     clearTimeout(timer);channel?.close();
     const key=crypto.randomUUID(),link=channel=new BroadcastChannel('ada-manual-'+key);
     link.onmessage=e=>{
       if(e.data==='ready')link.postMessage({source,title});
       if(e.data==='received'){clearTimeout(timer);link.close();feedback('Opened a new local draft.')}
     };
     timer=setTimeout(()=>{link.close();feedback('If the tab did not open, save the .ada file and open it from File in the editor.')},30000);
     window.open('editor/index.html?new=1&example='+key,'_blank','noopener')
   },'openPractice'));
   pre.replaceWith(box);box.append(head,area,bar,status,pre)
 }
 for(const pre of many('#manual pre:not([data-example])')){
   const wrapper=element('div','listing');
   pre.replaceWith(wrapper);wrapper.append(pre,action('Copy',e=>copy(pre.textContent,e.currentTarget)))
 }
 if(local){
   const note=element('p','offlineTip','In this offline copy, use Save .ada, then File → Open file in the editor to explore all four views.');
   one('#start .practiceBox').after(note)
 }
})();
