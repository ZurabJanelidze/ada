// Run with tools/preview_test.py. Use a fresh iframe so the initial load
// and the first rendered frame can be observed before the portrait fades.
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
await until(()=>!document.querySelector('#editorSplash'),30000);
async function launch(view){
 const frame=document.createElement('iframe');
 frame.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;border:0;z-index:99999';
 const url=new URL(location.href);url.search=view==='source'?'?view=source':'?new=1';
 frame.src=url;
 const loaded=new Promise(resolve=>frame.onload=resolve);
 document.body.append(frame);
 try{
   await loaded;
   const w=frame.contentWindow,d=w.document,q=s=>d.querySelector(s);
   const splash=q('#editorSplash'),root=d.documentElement;
   const opacity=()=>Number(w.getComputedStyle(splash).opacity);
   const covered=()=>splash?.isConnected&&root.hasAttribute('data-editor-loading')&&opacity()===1;
   assert(covered(),'Editor exposed before window load in '+view);
   // Delay image decoding independently of the Notebook compositor.
   const image=d.createElement('img');image.hidden=true;
   let calls=0,release,gate;
   function hold(){gate=new Promise(resolve=>release=resolve)}
   hold();
   image.decode=()=>{calls++;return gate};
   d.body.append(image);
   await until(()=>calls>0,30000);
   assert(covered(),'An outstanding image did not hold the portrait');
   const ready=()=>view==='source'?q('#editor .cm-content')?.getBoundingClientRect().width>0:
     q('#languageView .nbPaper svg')?.getBoundingClientRect().width>0;
   assert(ready(),'Started revealing before the chosen view had a layout');
   if(view==='notebook'){
     // Reopen while waiting. The first image cannot release the next book.
     const old=q('.nbBook'),before=calls,first=release;
     hold();
     for(const mode of ['source','notebook']){
       q('#languageMode').value=mode;
       q('#languageMode').dispatchEvent(new w.Event('change'))
     }
     first();
     await until(()=>calls>before&&ready()&&q('.nbBook')!==old,30000);
     await wait(90);
     assert(covered(),'A stale Notebook revealed its replacement')
   }
   // Simulate a late workspace restore. It can replace the whole layout
   // after window.load even when the first images and fonts are ready.
   let restored;
   splash.track(new Promise(done=>restored=done));
   release();
   await wait(760);
   assert(covered(),'A pending manuscript restore let the editor fade early');
   restored();
   const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
   if(!reduced&&splash.animate){
     await until(()=>!splash.isConnected||opacity()<1);
     assert(splash.isConnected&&opacity()>0,'No gradual crossfade');
     assert(ready()&&d.readyState==='complete'&&d.fonts.status==='loaded','Incomplete page during fade')
   }
   await until(()=>!splash.isConnected,30000);
   assert(!root.hasAttribute('data-editor-loading')&&ready(),'Editor is covered or empty');
   if(view==='notebook'){
     q('#nbWrite').click();
     const input=q('.nbType');
     assert(input&&d.activeElement===input,'The first click was lost after the fade');
     assert(d.execCommand('insertText',false,'Z')&&input.textContent.includes('Z'),
       'The first keystroke was lost after the fade')
   }
 }finally{frame.remove()}
}
await launch('notebook');
await launch('source');
return {notebook:true,source:true,staleMount:true,assets:true,interactive:true}
