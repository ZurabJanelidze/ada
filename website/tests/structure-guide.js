const find=q=>document.querySelector(q),assert=(ok,why)=>{if(!ok)throw Error(why)};
const badge=find('figcaption .structureBadge'),a=find('[data-slot=a]'),b=find('[data-slot=b]');
assert(badge.dataset.structure==='S'&&!badge.hidden,'Expected both places filled');
for(const [button,value] of [[a,'Non-uniform'],[b,'Uniform but unsaturated'],[a,'Non-uniform'],[b,'Saturated']]){
 button.click();
 assert(find('figcaption strong').textContent===value,'Expected '+value);
 assert((badge.getBoundingClientRect().width>0)===(value==='Saturated'),'S applies only to a saturated expression');
}
assert(find('a[href="structure.html"]')?.getAttribute('aria-current')==='page','Missing Learn link');
assert(find('a[href="#saturation-badges"]')&&find('#saturation-badges'),'Missing v60 guide');
for (const label of ['S3I0','S0I0','S2I1','S2I2','S4']){
 const example=find('#saturation-badges [data-saturation-badge="'+label+'"]');
 assert(example?.getAttribute('aria-label')===label,'Missing v60 example '+label);
 assert(getComputedStyle(example,'::before').content.includes(label),'Unreadable v60 badge '+label);
}
assert(find('#saturation-badges').textContent.includes('I1A'),'Missing unsaturated badge example');
assert(!find('.standardBadge,.freeSlotsBadge,.adaProofBadge,[data-structure="U"],[data-structure="N"]'),
 'The guide should display only the current badges');
assert(find('#earlier-kernels').textContent.includes('SA'),'Missing explanation of partial records');
const demo=find('.mappingDemo');
assert(!demo.hidden,'Missing mapping exercise');
const select=(attr,value)=>demo.querySelector('[data-'+attr+'="'+value+'"]').click();
const expect=(name,body)=>{
 const mark=demo.querySelector('.structureBadge');
 assert(mark.dataset.saturationBadge===name && mark.getAttribute('aria-label')===name,'Expected '+name);
 assert(demo.querySelector('[data-instruction]').textContent==='[x][y][z][F[x][y][z]]%[R['+body+']]','Expected '+body);
};
expect('S2I1','x][z');
select('sample','xyz');expect('S3I0','x][y][z');
select('sample','zx');expect('S2I2','z][x');
select('sample','xyyz');expect('S4','x][y][y][z');
assert(demo.querySelector('[data-arg]').disabled,'Example limit missing');
select('action','empty');expect('S0I0','d');
select('arg','x');select('arg','x');expect('S2','x][x');
select('action','undo');expect('S1I1','x');
select('sample','xyyz');
demo.scrollIntoView({block:'center',behavior:'instant'});
assert(document.documentElement.scrollWidth<=innerWidth,'Guide overflow');
await wait(800);
return {width:innerWidth,states:true};
