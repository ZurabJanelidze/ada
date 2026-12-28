// Run through preview_test.py with remote requests blocked.
await until(()=>document.querySelector('#openManual')&&!document.querySelector('#editorSplash'),30000);
const check=(ok,message)=>{if(!ok)throw Error(message)};
let url;
const open=window.open;
window.open=href=>{url=href};
try{document.querySelector('#openManual').click()}finally{window.open=open}
check(url?.startsWith('blob:'),'Documentation needs a local URL');
const badge=ADAStructure.badge('S3I0A');
check(badge.href===url+'#saturation-badges','Badge must link to the embedded manual');
const frame=document.createElement('iframe');
frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0;background:white;z-index:999999';
frame.src=badge.href;
document.body.append(frame);
const find=q=>frame.contentDocument?.querySelector(q);
await until(()=>find('#saturation-badges')&&find('.runPractice'));
check(!find('script[src],link[rel=stylesheet]'),'The manual needs embedded assets');
for(const link of frame.contentDocument.querySelectorAll('a[href]')){
 const path=link.getAttribute('href');
 if(path.startsWith('#'))check(frame.contentDocument.getElementById(path.slice(1)),path);
 else check(path.startsWith('https://ada-library.pages.dev/')&&link.textContent.includes('(online)'),path)
}
const query=find('#manualQuery');
query.value='saturation badges';query.dispatchEvent(new Event('input'));
check(find('#manualMatches a[href="#saturation-badges"]'),'Search must find the badge topic');
find('.mappingDemo [data-sample="xyz"]').click();
check(find('.mappingDemo [data-structure]').dataset.saturationBadge==='S3I0','Replacement example');
find('.slotDemo [data-slot]').click();
check(find('.slotDemo figcaption strong').textContent==='Non-uniform','Slot example');
find('.runPractice').click();
await until(()=>find('.practiceBox output').dataset.state,30000);
const result=find('.practiceBox output').textContent;
check(result==='1 proof confirmed with v60',result);
return {badge:badge.hash,example:result,chapters:frame.contentDocument.querySelectorAll('#manualContents a').length};
