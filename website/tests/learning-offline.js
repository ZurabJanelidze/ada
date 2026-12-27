// Run on manual.html from the learning ZIP in a clean offline profile.
const find=q=>document.querySelector(q);
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const chat=find('#adaChatToggle');
assert(chat && !find('.adaInbox'),'Local chat expected');
for(const id of ['tutorial','masterclass','structure','kernel','deduction']){
 const link=find('#nav a[href="'+id+'.html"]');
 assert(link && link.protocol==='file:',id+' must stay in the archive');
}
assert(find('#editor a[href="editor/index.html"]')?.protocol==='file:','Editor link must stay within the archive');
chat.click();
const input=find('#adaChat textarea');
async function ask(text){
 const count=document.querySelectorAll('#adaChat .bot').length;
 input.value=text;input.dispatchEvent(new Event('input',{bubbles:true}));
 find('#adaChat .adaCompose').requestSubmit();
 await until(()=>document.querySelectorAll('#adaChat .bot').length>count,30000);
 return [...document.querySelectorAll('#adaChat .bot')].at(-1).textContent;
}
const answer=await ask('Can one selection use a result from the same step?');
assert(/before|start of|earlier/i.test(answer),'Expected the shared context explanation. '+answer);
const badge=await ask('S3I0A');
assert(/saturated/i.test(badge) && /generation|generated/i.test(badge) && /3/.test(badge),'Expected a decoded badge. '+badge);
chat.click();
assert(document.documentElement.scrollWidth<=innerWidth+1,'Page overflow');
return {width:innerWidth,local:true,answer,badge};
