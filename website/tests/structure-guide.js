const find=q=>document.querySelector(q),assert=(ok,why)=>{if(!ok)throw Error(why)};
const badge=find('figcaption .structureBadge'),a=find('[data-slot=a]'),b=find('[data-slot=b]');
assert(badge.dataset.structure==='S','Expected both places filled');
for(const [button,value] of [[a,'N'],[b,'U'],[a,'N'],[b,'S']]){
 button.click();
 assert(badge.dataset.structure===value,'Expected '+value)
}
assert(find('a[href="structure.html"]')?.getAttribute('aria-current')==='page','Missing Learn link');
assert(find('a[href="#standard-specialisation"]')&&find('#standard-specialisation .standardBadge'),
 'Missing standard specialisation section or example badge');
assert(find('a[href="#free-slots"]')&&find('#free-slots .freeSlotsBadge'),
 'Missing free slots section or example badge');
find('#free-slots').scrollIntoView({block:'center',behavior:'instant'});
assert(document.documentElement.scrollWidth<=innerWidth,'Guide overflow');
await wait(800);
return {width:innerWidth,states:true};
