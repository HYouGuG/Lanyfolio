// Only the neutral entry point redirects. Direct links to en.html always work,
// including when storage is blocked or the tour is opened from disk.
(()=>{
  const requested=new URLSearchParams(location.search).get('lang');
  let preference;
  try {
    if(requested==='en'||requested==='zh-CN')localStorage.setItem('lanyfolio.tour.lang',requested);
    preference=localStorage.getItem('lanyfolio.tour.lang');
  } catch { /* The language links also work without storage. */ }
  if(document.documentElement.lang==='en')return;
  const automatic=/^zh(?:[-_]|$)/i.test(navigator.language)?'zh-CN':'en';
  const lang=[requested,preference].find(code=>code==='zh-CN'||code==='en')||automatic;
  if(lang==='en'){
    const target=new URL('en.html',location.href);
    target.search=location.search;
    const topic=location.hash.slice(1);
    const sections={'04-folders':'manage','07-cleanup':'find','11-tiles':'groups','13-display':'local'};
    target.hash=Object.hasOwn(sections,topic)?sections[topic]:location.hash;
    location.replace(target.href);
  }
})();
