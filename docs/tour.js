const el=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)];
const preview=el('#scene img'),tabs=all('.switches button');
tabs.forEach(tab=>tab.onclick=()=>{
  tabs.forEach(b=>b.setAttribute('aria-pressed',String(tab===b)));
  preview.src=tab.dataset.file;
  preview.alt=tab.dataset.desc;
  el('#caption').textContent=tab.dataset.desc;
});
const dlg=el('dialog'),canvas=el('.canvas'),size=el('#size');
function resize(full){
  canvas.classList.toggle('full',full);
  size.textContent=full?size.dataset.fit:size.dataset.original;
  canvas.scrollTo(0,0);
}
all('.zoom').forEach(button=>button.onclick=()=>{
  const img=button.querySelector('img');
  el('dialog strong').textContent=img.alt;
  el('dialog img').alt=img.alt;
  el('dialog img').src=img.src;
  dlg.showModal();
  resize(false);
});
size.onclick=()=>resize(!canvas.classList.contains('full'));
el('#close').onclick=()=>dlg.close();
dlg.addEventListener('click',e=>{if(e.target===dlg)dlg.close()});
const languageLink=el('.language');
languageLink.onclick=()=>{
  const target=new URL(languageLink.href);
  // Keep the matching topic when the two editions group examples differently.
  const section=all('.story').filter(s=>s.getBoundingClientRect().top<innerHeight*.42).pop();
  const linked=document.getElementById(location.hash.slice(1));
  // Activating a sticky header link can scroll the viewport before click fires.
  const bounds=linked?.getBoundingClientRect();
  const topic=bounds && bounds.top<innerHeight && bounds.bottom>0 ? linked.id : section?.id;
  const aliases={'04-folders':'manage','07-cleanup':'find','11-tiles':'groups','13-display':'local'};
  target.hash=Object.hasOwn(aliases,topic)?aliases[topic]:topic || '';
  languageLink.href=target.href;
};
const links=all('nav a');
function active(){
  const current=links.filter(a=>el(a.hash).getBoundingClientRect().top<innerHeight*.42).pop();
  for (const link of links) {
    if(link===current) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
addEventListener('scroll',active,{passive:true});
addEventListener('resize',active);
active();
