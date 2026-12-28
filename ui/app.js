'use strict';
const $ = s=>document.querySelector(s);
const $$ = s=>[...document.querySelectorAll(s)];
const h = s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
 eye:'M2 12Q12 -4 22 12Q12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',eyeOff:'M3 3l18 18M9 5Q16 3 22 12L19 16M6 7L2 12Q8 22 17 18M10 10a3 3 0 0 0 4 4',
 moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5 19 5',
 folderOpen:'M3 17V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v2M3 19l3-9h16l-3 9a2 2 0 0 1-2 1H5a2 2 0 0 1-2-1Z',
 fold:'M6 4l6 5 6-5M6 20l6-5 6 5',
 unfold:'M6 9l6-5 6 5M6 15l6 5 6-5',
 bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',
 layers:'m12 3 10 5-10 5L2 8ZM2 12l10 5 10-5M2 16l10 5 10-5',
 up:'M12 20V4m-6 6 6-6 6 6',
 lower:'M12 4v16m-6-6 6 6 6-6',
 globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3C7 7 7 17 12 21C17 17 17 7 12 3Z',
 folder:'M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 9h18',
 arrow:'M4 12h16m-6-6 6 6-6 6',lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2ZM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 book:'M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5-7 5Z',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
 inbox:'m3 12 3-8h12l3 8v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 12h5l2 3h4l2-3h5',
 copy:'M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM4 16Q3 16 3 14V5q0-2 2-2h9q2 0 2 2',
 trash:'M3 6h18M9 6V3h6v3m4 0-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6m5 4v7m4-7v7',
 plus:'M12 4v16M4 12h16',x:'m6 6 12 12M6 18 18 6',
 puzzle:'M4 4h5a3 3 0 1 1 6 0h4v5a3 3 0 1 1 0 6v5h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 0 0-6Z',
 gear:'M10 2h4l.8 2.3 2.5 1.4 2.3-.4 2 3.4-1.5 2.1v2.5l1.5 2.1-2 3.4-2.5-.4-2.3 1.3L14 22h-4l-.8-2.3-2.4-1.4-2.5.5-2-3.4 1.6-2.1v-2.6L2.4 8.6l2-3.4 2.4.5 2.4-1.4ZM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5',
 refresh:'M20 10a8 8 0 1 0-1 7M20 4v6h-6',
 check:'M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h10M8 11l4 4 9-11',
 tag:'M3 3h9l9 9a1.5 1.5 0 0 1 0 2l-7 7a1.5 1.5 0 0 1-2 0l-9-9ZM8 8h.1v.1H8Z',
 down:'m6 9 6 6 6-6',sort:'M7 4v16l-4-4m4 4 4-4m1-11h9m-9 5h7m-7 5h4',
 grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
 compact:'M2 3h8v4H2ZM14 3h8v4h-8ZM2 10h8v4H2ZM14 10h8v4h-8ZM2 17h8v4H2ZM14 17h8v4h-8Z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5',dots:'M5 12h.1M12 12h.1M19 12h.1',
 left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',
 edit:'M4 16 17 3a2 2 0 0 1 3 3L7 19l-4 1ZM14 6l3 3M12 20h9',
 open:'M14 3h7v7m0-7L11 13M10 4H5a2 2 0 0 0-2 2v13q0 2 2 2h13a2 2 0 0 0 2-2v-5',
 export:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',import:'M12 3v12m-5-5 5 5 5-5M4 14v6h16v-6',
 restore:'M4 5v6h6m-6 0a8 8 0 1 1 2 7'
};
const ico=(name,style='')=>`<svg aria-hidden="true" class="ic glyph-${name}" style="${style}" viewBox="0 0 24 24"><path d="${icons[name]||icons.book}" ${name==='dots'?'style="stroke-width:3.4"':''}/></svg>`;
$$('[data-icon]').forEach(i=>i.outerHTML=ico(i.dataset.icon));
$$('.brand-slot').forEach((b,i)=>b.innerHTML=$('#brand').innerHTML.replaceAll('leaf','leaf'+i));
const views=[['all','全部书签','book'],['recent','最近访问','clock'],['inbox','未分类','inbox'],['duplicates','重复网址','copy'],['trash','回收站','trash']];
views.push(['groups','常用分组','bolt']);
const sorts={new:'最新添加',old:'最早添加',title:'标题顺序',popular:'访问次数',last:'最近访问',domain:'按域名排序',deleted:'最近删除'};
const colors=[['#087e6b','#e0f5ee'],['#476bbf','#e7efff'],['#8153b7','#f3eafc'],['#c06d22','#fff1e0'],['#b6506e','#fce9ef'],['#207e92','#e2f5fa']];
function color(s){let x=0;for(let c of s)x=(x*31+c.codePointAt(0))>>>0;const [fg,bg]=colors[x%colors.length];return `color:${fg};background:${bg}`}
const dialog=$('#dialog'), menu=$('#menu'), input=$('#q'), content=$('#content');
let lib=null,registered=false,view='all',folder='',tag='',sort='new',page=0,mode='grid',multi=false,
    selected=new Set(),rows=[],total=0,seq=0,queryId=0,busy=0,toastTimer,debounce,dragged=[],menuActions=[],pending=[];
const replies=new Map();
function request(op,params={}){
  return new Promise((resolve,reject)=>{
    const id=++seq;
    replies.set(id,{resolve,reject});
    window.ipc.postMessage(JSON.stringify({...params,op,id}));
  });
}
window.reply=({id,data,error})=>{
  const cb=replies.get(id);
  if(!cb)return;
  replies.delete(id);
  error?cb.reject(new Error(error)):cb.resolve(data);
};
window.receive=items=>{pending.push(...items);drain()};
function drain(){if(lib&&!dialog.open&&!busy&&pending.length)editor(null,pending.shift())}
function toast(msg){
  const el=$('#toast');el.textContent=msg;el.hidden=false;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3400);
}
function fail(e){
  const msg=e.message||String(e);
  if(dialog.open)$('#dialog .error').textContent=msg;
  else if(!lib)$('#initError').textContent=msg;
  else toast(msg);
}
async function wait(label,fn){
  if(busy)return;
  busy++;$('#busy b').textContent=label;
  const timer=setTimeout(()=>$('#busy').hidden=false,160);
  try{return await fn()}catch(e){fail(e)}
  finally{busy--;clearTimeout(timer);$('#busy').hidden=true;drain()}
}
function searchUI(){
  const on=input.value.length>0;
  $('.search button').hidden=!on;$('.search kbd').hidden=on;
}
function searchHint(){
  const grouped=view==='groups';
  const full=grouped?tr('搜索常用分组或组内书签'):tr('搜索标题、网址、标签或备注');
  const width=input.clientWidth;
  const short=grouped?tr('搜索分组'):tr('搜索书签');
  input.placeholder=width<125?tr('搜索'):width<230?short:full;
  input.setAttribute('aria-label',full);
  input.title=full;
}
function reset(v='all',dir='',only=false){
  directOnly=v==='folder'&&only;
  resetGroups();
  page=0;view=v;tag='';folder=dir;input.value='';searchUI();multi=false;selected.clear();
  sort=({recent:'last',duplicates:'domain',trash:'deleted'})[view]||'new';
}
function sidebar(){
  const counts={all:0,recent:2,inbox:3,duplicates:4,trash:5};
  const nav=names=>names.map(v=>views.find(a=>a[0]===v)).map(([v,name,icon])=>`<button class="${v===view?'current':''}" data-view="${v}" ${v==='inbox'?'data-folder=""':''}>${ico(icon)}${tr(name)}<span class="num">${v==='groups'?lib.groups.length:lib.counts[counts[v]]}</span></button>`).join('');
  $('#nav').innerHTML=nav(['groups','recent','duplicates','trash']);
  $('#folderNav').innerHTML=nav(['all','inbox']);
  drawFolders();
  $('#connected').classList.toggle('on',registered);
  $('#path').innerHTML=ico('folder')+`<span class="clip">${h(lib.root)}</span>`;
  $('#path').title=tr('打开书签文件夹')+'\n'+lib.root;
}
function useState(data){
  if(!data)return;
  lib=data.library; registered=data.registered;mode=data.mode||'grid';autoIcons=!!data.autoIcons;
  $('#welcome').hidden=!!lib;$('#workspace').hidden=!lib;
  if(lib){
    setFolders(lib);
    if(folder&&!Object.hasOwn(lib.folders,folder))reset();
    if(tag&&!Object.hasOwn(lib.tags,tag))tag='';
    sidebar();
    if(lib.warning)toast(lib.warning);
  }
}
async function reload(keep=true){
  useState(await request('state'));
  await query(keep);
}
async function go(v,dir='',only=false){reset(v,dir,only);sidebar();await query()}
async function query(keep=false){
  if(!lib)return;
  const ticket=++queryId;
  const grouped=view==='groups';
  const data=await request('query',{view,folder,directOnly,tag,sort,page,q:input.value.trim(),...(grouped?groupQuery():{})});
  if(ticket!==queryId)return;
  rows=data.items;total=data.total;page=data.page;cachedIcons=data.icons||{};
  searchHint();
  $('#groupTools').hidden=!grouped;
  $('#browserDock').hidden=!grouped||!browserApps.length;
  $('#multi').hidden=$('[data-act=sort]').hidden=$('.switch').hidden=grouped;
  $('#total').textContent=total.toLocaleString(language);
  $('#tagTitle').textContent=tag||tr('标签');
  $('[data-act=filter]').classList.toggle('active',!!tag);
  $('[data-act=filter]').hidden=grouped||view==='trash';
  $('#sortTitle').textContent=tr(sorts[sort]);
  showHeading(folder||tr(views.find(v=>v[0]===view)[1]));
  const pages=Math.ceil(total/data.size);
  $('#pager').innerHTML=pages>1?`<button aria-label="${tr('上一页')}" data-act="prev" ${page?'':'disabled'}>${ico('left')}</button><input value="${page+1}" aria-label="${tr('跳转页码')}" id="goto" inputmode="numeric"> / ${pages}<button aria-label="${tr('下一页')}" data-act="next" ${page+1<pages?'':'disabled'}>${ico('right')}</button>`:tr('共 {0} 条书签',total);
  groupObserver?.disconnect();
  if(grouped)renderGroups(data.groups);
  else render();
  updateIconButton();
  if(autoIcons)refreshIcons(true).catch(fail);
  if(!keep)content.scrollTop=0;
}
let cachedIcons={},autoIcons=false,iconProgress=null;
const iconJobs=new Map(),attemptedIcons=new Set();
const iconKey=(root,host)=>JSON.stringify([root,host]);
function iconTargets(){
  if(view==='trash')return [];
  return [...new Map(rows.filter(r=>r.iconHost).map(r=>[r.iconHost,r])).values()];
}
function updateIconButton(){
  const btn=$('#pageIcons'),p=iconProgress;
  btn.disabled=!!p||!iconTargets().length;
  btn.setAttribute('aria-busy',String(!!p));
  btn.querySelector('span').textContent=p?tr('更新中 {0}/{1}',p.done,p.total):tr('更新网站图标');
  btn.title=p?tr('正在更新网站图标（{0}/{1}）',p.done,p.total):tr('联网更新本页网站图标');
  btn.setAttribute('aria-label',btn.title);
}
function iconImage(host){
  const src=host&&cachedIcons[host];
  return src?`<img draggable="false" alt="" src="${h(src)}">`:ico('globe');
}
function iconTile(host){
  return `<div class="logo">${iconImage(host)}</div>`;
}
content.addEventListener('error',e=>{
  if(e.target.matches('.logo img'))e.target.outerHTML=ico('globe');
},true);
function syncIcons(host){
  for(const card of content.querySelectorAll('.card')){
    if(rows[card.dataset.index]?.iconHost!==host)continue;
    const logo=card.querySelector('.logo');
    logo.innerHTML=iconImage(host);
  }
}
// Decode as an image only. Never insert markup from a website into the document.
async function iconPng(src){
  const img=new Image();
  img.src=src;
  await img.decode();
  const w=img.naturalWidth,h=img.naturalHeight;
  if(!w||!h||Math.max(w,h)>4096)throw Error(tr('图标尺寸无效'));
  const canvas=document.createElement('canvas');
  const size=src.startsWith('data:image/svg')?96:Math.max(16,Math.min(96,Math.max(w,h)));
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),scale=size/Math.max(w,h);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,(size-w*scale)/2,(size-h*scale)/2,w*scale,h*scale);
  if(!ctx.getImageData(0,0,size,size).data.some((v,i)=>i%4===3&&v))throw Error(tr('图标为空'));
  return canvas.toDataURL('image/png');
}
function fetchIcon(row,root){
  const host=row.iconHost,key=iconKey(root,host);
  if(iconJobs.has(key))return iconJobs.get(key);
  attemptedIcons.add(key);
  const params={root,host,key:row.key};
  const job=request('fetchIcon',params).then(iconPng).then(async png=>{
    await request('saveIcon',{...params,png});
    if(lib?.root===root&&Object.hasOwn(cachedIcons,host))cachedIcons[host]=png;
  }).finally(()=>{
    iconJobs.delete(key);
    if(lib?.root===root)syncIcons(host);
  });
  iconJobs.set(key,job);
  syncIcons(host);
  return job;
}
async function loadNewIcon(key,root){
  const iconHost=await request('newIcon',{key,root});
  if(iconHost&&root===lib?.root)await fetchIcon({key,iconHost},root);
}
async function updateIcon(row){
  const root=lib.root;
  if(iconJobs.has(iconKey(root,row.iconHost)))return;
  try{
    await fetchIcon(row,root);
    if(lib?.root===root)toast(tr('已更新网站图标')+' · '+row.iconHost);
  }catch{
    if(lib?.root===root)toast(tr('网站图标更新失败，已保留原图标'));
  }
}
async function refreshIcons(automatic=false){
  if(!lib||(!automatic&&iconProgress))return;
  const root=lib.root,ticket=queryId;
  const queue=iconTargets().filter(r=>!automatic||(!cachedIcons[r.iconHost]&&!attemptedIcons.has(iconKey(root,r.iconHost))));
  if(!queue.length)return;
  const progress={total:queue.length,done:0,failed:0};
  if(!automatic){iconProgress=progress;updateIconButton()}
  async function worker(){
    while(queue.length&&lib?.root===root){
      if(automatic&&(!autoIcons||ticket!==queryId||iconProgress))break;
      const row=queue.shift();
      try{await fetchIcon(row,root)}catch{progress.failed++}
      progress.done++;
      if(!automatic)updateIconButton();
    }
  }
  try{await Promise.all(Array.from({length:Math.min(4,queue.length)},worker))}
  finally{
    if(!automatic){
      iconProgress=null;updateIconButton();
      if(lib?.root===root)toast(tr('已更新 {0} 个网站图标',progress.done-progress.failed)+
        (progress.failed?tr('，{0} 个未能更新，已保留原图标',progress.failed):''));
    }
  }
}
function shortDate(t){
  if(!t)return tr('尚未访问');
  const d=new Date(t),now=new Date();
  if(d.toDateString()===now.toDateString())return tr('今天');
  if(language==='en')return d.toLocaleDateString('en-US',{month:'short',day:'numeric',year:d.getFullYear()===now.getFullYear()?undefined:'numeric'});
  return (d.getFullYear()!==now.getFullYear()?d.getFullYear()+'/':'')+(d.getMonth()+1)+'/'+d.getDate();
}
// Highlight the host suffix only. A matching path or query is still plain text.
function highlightDomain(text,domain){
  if(!domain)return h(text);
  const parts=/^(https?:\/\/)?(\[[^\]]+\]|[^:/?#]+)/i.exec(text);
  if(!parts)return h(text);
  const host=parts[2].replace(/\.$/,'');
  if(host!==domain&&!host.endsWith('.'+domain))return h(text);
  const end=(parts[1]||'').length+host.length;
  return h(text.slice(0,end-domain.length))+
    '<mark class="domain">'+h(domain)+'</mark>'+h(text.slice(end));
}
function card({key,folder:dir,domain,item:m,iconHost},i){
  let site;try{site=new URL(m.url).hostname.replace(/^www\./,'')}catch{site='?'}
  if(m.url.startsWith('file:///'))site=tr('本地网页');
  if(m.url.startsWith('edge://'))site=tr('Edge 内部页面');
  const trash=view==='trash',grouped=view==='groups',compact=grouped||mode==='compact';
  const primary=multi?`<div class="box">${selected.has(key)?'✓':''}</div>`:
    trash?`<button data-act="restore" class="icon" title="${tr('恢复')}">${ico('restore')}</button>`:
    '';
  const style=folderStyle(dir);
  const header=`<article tabindex="0" role="button" class="card ${selected.has(key)?'selected':''}${style?' filed':''}"${style} data-index="${i}" draggable="${!trash}">
    <div class="line">${grouped?`<span class="grip-dots" title="${tr('拖动调整组内顺序')}"></span>`:''}${iconTile(iconHost)}
    <div class="info"><div class="name clip">${h(m.title)}</div><div class="site clip">${highlightDomain(!grouped&&mode==='list'?m.url:site,domain)}</div></div>
    ${primary}</div>`;
  if(compact)return header+'</article>';
  const category=dir.split('/').at(-1);
  const profile=/^Edge · 用户配置 (\d+)\//.exec(dir)?.[1];
  const folderLabel=profile?tr('配置')+' '+profile+' · '+category:dir.replaceAll('/',' › ');
  const time=sort==='last'?m.last:trash?Number(key.split('/')[2]):m.added;
  const pills=m.tags.slice(0,3).map(t=>`<button class="pill" style="${color(t)}" data-tag="${h(t)}" title="${h(t)}"><span>${h(t)}</span></button>`).join('');
  return `${header}
    <div class="meta"${!pills&&!m.note&&mode!=='list'?' data-url-only':''}>${pills}${m.tags.length>3?`<span class="hint">+${m.tags.length-3}</span>`:''}${!pills?`<span class="note clip">${m.note?h(m.note):mode==='list'?(m.visits?tr('访问 {0} 次',m.visits):tr('尚未访问')):highlightDomain(m.url,domain)}</span>`:''}</div>
    <div class="card-bottom">${ico(dir?'folder':'inbox')}<span class="clip" >${h(folderLabel||tr('未分类'))}</span>
    <time >${sort==='popular'?tr('访问 {0} 次',m.visits):shortDate(time)}</time>
    </div></article>`;
}
function render(){
  for(const button of $$('.switch button')){
    const active=button.dataset.act===mode;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  }
  $('#multi').classList.toggle('active',multi);
  if(!rows.length){
    const filter=!!tag||input.value.trim();
    const info=filter?[tr('没有匹配的书签'),tr('试试更短的关键词，或清除当前筛选。'),'search']:({
      recent:[tr('还没有访问记录'),tr('从览页打开的网页会按访问时间排列在这里。'),'clock'],
      duplicates:[tr('没有重复网址'),tr('相同网址的书签会在这里并排显示。'),'copy'],
      trash:[tr('回收站是空的'),tr('删除的书签会保留在这里，直到你决定永久删除。'),'trash'],
      inbox:[tr('没有未分类的书签'),tr('放在书签库根目录的快捷方式会出现在这里。'),'inbox']
    })[view]||[tr('从第一条书签开始'),tr('添加一个网址，或导入浏览器导出的 HTML 书签文件。'),'book'];
    content.innerHTML=`<div class="empty"><div class="empty-mark">${ico(info[2])}</div><h3>${info[0]}</h3><p>${info[1]}</p><div class="line">${filter?`<button class="primary" data-act="reset">${tr('清除筛选')}</button>`:['folder','all','inbox'].includes(view)?`<button class="primary" data-act="new">${ico('plus')}${tr('添加书签')}</button><button class="outline" data-act="import">${ico('import')}${tr('导入书签')}</button>`:''}</div></div>`;
  }else{
    const layout=mode==='list'?'rows':mode==='compact'?'cards compact':'cards';
    content.innerHTML=`<div class="${layout}">${rows.map(card).join('')}</div>`;
  }
  batchUI();
}
function switchView(next){
  if(mode===next)return;
  const top=content.getBoundingClientRect().top;
  const first=$$('.card').find(card=>card.getBoundingClientRect().bottom>top)?.dataset.index;
  mode=next;
  render();
  if(first!==undefined)$$('.card')[first]?.scrollIntoView({block:'start'});
  return request('mode',{mode});
}
function batchUI(){
  const bar=$('#batch');bar.hidden=!multi;if(!multi)return;
  const actions=view==='trash'?[['restore',tr('恢复')],['purge',tr('永久删除')]]:[['group',tr('常用分组')],['move',tr('移动')],['tag',tr('加标签')],['trash',tr('删除')]];
  bar.innerHTML=`<button data-act="select">${tr('全选本页')}</button><span>${tr('已选 {0} 项',selected.size)}</span><div class="fill"></div>${actions.map(([a,n])=>`<button class="${['purge','trash'].includes(a)?'danger':''}" data-bulk="${a}" ${selected.size?'':'disabled'}>${n}</button>`).join('')}<button data-act="multi" title="${tr('退出批量管理')}">${ico('x')}</button>`;
}

function button(act,label,icon,cls='outline'){
  return `<button type="button" data-act="${act}" class="${cls}">${icon?ico(icon):''}${label}</button>`
}
function hide(){menu.hidden=true}
function popup(items,target){
  menuActions=items;
  menu.innerHTML=items.map(([name,icon,fn,cls],i)=>`<button class="${cls||''}" data-menu="${i}">${ico(icon)}<span class="clip">${h(name)}</span></button>`).join('')||`<div class="hint">${tr('暂无可用标签')}</div>`;
  menu.hidden=false;
  const box=target.getBoundingClientRect?target.getBoundingClientRect():target;
  menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-12,box.left))+'px';
  menu.style.top=Math.max(8,Math.min(innerHeight-menu.offsetHeight-12,box.bottom+5))+'px';
  menu.scrollTop=0;
}
function closeDialog(){dialog.close();setTimeout(drain,0)}
function modal(title,body,ok,onSave,danger=false){
  hide();$('#toast').hidden=true;
  dialog.innerHTML=`<div class="dialog-head"><h3>${h(title)}</h3>${button('close','','x','icon')}</div><form class="dialog-body">${body}<div class="error" role="alert"></div>${ok?`<div class="actions">${button('close',tr('取消'),null,'')}<button class="primary ${danger?'danger':''}" type="submit">${ok}</button></div>`:''}</form>`;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  dialog.querySelector('[data-act=close]').setAttribute('aria-label',tr('关闭'));
  const form=dialog.querySelector('form');
  form.onsubmit=async e=>{
    e.preventDefault();if(busy||!onSave)return;
    const submit=form.querySelector('[type=submit]');
    submit.disabled=true;
    try{await onSave(new FormData(form))}
    catch(err){fail(err)}
    finally{submit.disabled=false}
  };
  form.querySelector('input:not([type=checkbox]),select:not([data-language])')?.focus();
}
function folderLabel(dir,short=false){
  const text=dir?(short?dir.split('/').at(-1):dir.split('/').join(' › ')):tr('未分类（根目录）');
  return `<span class="dir-label"${folderStyle(dir)}>${ico(dir?'folder':'inbox')}<span class="clip">${h(text)}</span></span>`;
}
function choice(dir=''){
  return `<span class="dir-choice"><input type="hidden" name="folder" value="${h(dir)}"><button type="button" class="outline" data-act="chooseFolder" aria-haspopup="listbox">${folderLabel(dir)}${ico('down')}</button></span>`;
}
function setChoice(btn,dir){
  btn.previousElementSibling.value=dir;
  btn.innerHTML=folderLabel(dir)+ico('down');
}
function chooseFolder(btn){
  const current=btn.previousElementSibling.value;
  const pop=document.createElement('div');
  pop.id='folderPicker';pop.setAttribute('popover','auto');
  pop.innerHTML=`<div class="dir-search">${ico('search')}<input placeholder="${tr('搜索分类或路径')}" aria-label="${tr('搜索分类或路径')}"></div><div role="listbox"></div>`;
  dialog.append(pop);
  const input=pop.querySelector('input'),list=pop.lastElementChild,options=[{dir:'',level:0}];
  function collect(nodes,level){
    for(const node of nodes){options.push({dir:node.dir,level});collect(node.children,level+1)}
  }
  collect(tree.roots,0);
  if(current&&!tree.nodes.has(current))options.push({dir:current,level:0});
  let index=0,filtered=[];
  function mark(next){
    list.children[index]?.classList.remove('pointed');
    index=Math.max(0,Math.min(next,filtered.length-1));
    const active=list.children[index];
    if(!active)return;
    active.classList.add('pointed');active.scrollIntoView({block:'nearest'});
  }
  function paint(){
    const q=input.value.trim().toLowerCase();
    filtered=options.filter(o=>(o.dir||tr('未分类')).toLowerCase().includes(q));
    list.innerHTML=filtered.map(({dir,level},i)=>`<button type="button" tabindex="-1" role="option" aria-selected="${dir===current}" data-option="${i}" title="${h(dir)}" style="padding-left:${10+(q?0:Math.min(level,9)*16)}px">${folderLabel(dir,!q)}${dir===current?ico('check'):''}</button>`).join('')||`<div class="hint">${tr('没有匹配的分类')}</div>`;
    mark(q?0:filtered.findIndex(o=>o.dir===current));
  }
  function pick(i){
    if(!filtered[i])return;
    setChoice(btn,filtered[i].dir);pop.hidePopover();btn.focus();
  }
  list.onclick=e=>{
    const option=e.target.closest('[data-option]');
    if(option)pick(Number(option.dataset.option));
  };
  input.oninput=paint;
  input.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();pick(index)}
    if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();mark(index+(e.key==='ArrowDown'?1:-1))}
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();pop.hidePopover();btn.focus()}
  };
  function place(){
    const r=btn.getBoundingClientRect(),below=innerHeight-r.bottom-10,above=r.top-10;
    const up=below<240&&above>below;
    Object.assign(pop.style,{top:'auto',bottom:'auto',width:r.width+'px',left:r.left+'px',maxHeight:Math.min(320,up?above:below)+'px',
    [up?'bottom':'top']:(up?innerHeight-r.top+4:r.bottom+4)+'px'});
  }
  const events=new AbortController();
  window.addEventListener('resize',place,{signal:events.signal});
  dialog.addEventListener('scroll',place,{signal:events.signal});
  pop.ontoggle=e=>{if(e.newState==='closed'){events.abort();pop.remove()}};
  dialog.addEventListener('close',()=>events.abort(),{once:true,signal:events.signal});
  place();pop.showPopover();paint();input.focus({preventScroll:true});
}
function editor(row,capture,targetGroup=''){
  const m=row?.item||capture||{},key=row?.key||'';
  let forceUrl=null;
  modal(row?tr('编辑书签'):capture&&!capture.manual?tr('从浏览器添加'):tr('添加书签'),`<div class="form">
    <label>${tr('网址')}<input name="url" required maxlength="16384" placeholder="https://example.com" value="${h(m.url)}" autocomplete="off"></label>
    <label>${tr('标题')}<input name="title" maxlength="500" placeholder="${tr('留空时使用网站域名')}" value="${h(m.title)}"></label>
    <div class="line"><label>${tr('保存到')}${choice(row?.folder??(capture&&!capture.manual?'':folder))}</label>${button('inlineFolder','','plus')}</div>
    <div class="line" id="inlineNew" hidden><label>${tr('新建子分类')}<input name="newFolder" maxlength="78" placeholder="${tr('在上方位置新建文件夹')}"></label></div>
    ${!row&&lib.groups.length?`<label>${tr('同时加入常用分组')}<select name="quickGroup"><option value="">${tr('不加入')}</option>${groupOptions(targetGroup)}</select></label>`:''}
    <label>${tr('标签')}<input name="tags" placeholder="${tr('用逗号分隔多个标签')}" maxlength="2000" value="${h(m.tags?.join(', '))}"></label>
    <label>${tr('备注')}<textarea rows="2" name="note" maxlength="4000" placeholder="${tr('添加一段便于检索的描述')}">${h(m.note)}</textarea></label>
    </div>`,tr('保存书签'),async f=>{
      const item=Object.fromEntries(f);
      item.tags=item.tags.split(/[,，、;；]/).map(x=>x.trim()).filter(Boolean);
      const dir=item.folder,name=item.newFolder.trim();
      const quickGroup=item.quickGroup;
      delete item.folder;delete item.newFolder;delete item.quickGroup;
      item.url=item.url.trim();
      if(!item.url.includes('://')&&!/^[a-z]+:/i.test(item.url))item.url='https://'+item.url;
      if(!/^https?:\/\/./i.test(item.url)&&item.url!==m.url&&!/^file:\/\/\/[a-z]:\/.+\.html?$/i.test(item.url))throw Error(tr('请输入 HTTP 或 HTTPS 网址，或本地 HTML 文件地址'));
      let destination=dir;
      if(name){
        destination=await request('folder',{action:'create',folder:dir,name});
        setChoice($('#dialog [data-act=chooseFolder]'),destination);
        $('#inlineNew input').value='';$('#inlineNew').hidden=true;
      }
      let savedKey;
      try{savedKey=await request('save',{key,folder:destination,item,force:forceUrl===item.url})}
      catch(e){
        if(e.message==='DUPLICATE'){
          forceUrl=item.url;
          $('#dialog [type=submit]').textContent=tr('仍然保存');
          throw Error(tr('这个网址已在书签库中。如需保留另一份，请点击「仍然保存」。'))
        }throw e;
      }
      closeDialog();
      expandPath(destination);
      let message=row?tr('已更新书签'):tr('已保存到 {0}',destination||tr('未分类'));
      if(quickGroup){
        try{
          await request('group',{action:'add',group:quickGroup,keys:[savedKey]});
          message=tr('书签已保存并加入「{0}」',quickGroup);
        }catch(e){message=tr('书签已保存，加入分组失败。')+e.message}
      }
      if(!row){
        if(quickGroup&&view==='groups')reset('groups');
        else reset(destination?'folder':'all',destination,directOnly&&destination===folder);
      }
      const root=lib.root;
      await reload(!!row);toast(message);
      if(!row)loadNewIcon(savedKey,root).catch(()=>{});
    });
  $('[data-act=inlineFolder]').title=tr('在所选位置新建分类');
}
function folderDialog(action,dir=''){
  const name=dir.split('/').at(-1);
  const title={create:tr('新建分类'),rename:tr('重命名分类'),remove:tr('删除空分类')}[action];
  const remove=action==='remove';
  modal(title,remove?`<p>${tr('将删除空文件夹「{0}」。含有文件或子分类时无法删除。',h(dir))}</p>`:
    `<div class="form"><label>${tr('分类名称')}<input name="name" required maxlength="100" value="${action==='rename'?h(name):''}" placeholder="${tr('例如：学习资料')}"></label>${action==='create'?`<label>${tr('上级分类')}${choice(dir)}</label>`:`<p>${tr('文件夹及其中的文件将一起改名或移动到新路径。')}</p>`}</div>`,
    remove?tr('删除'):tr('确定'),async f=>{
      const dest=await request('folder',{action,folder:f.get('folder')??dir,name:f.get('name')||''});
      closeDialog();expandPath(dest);reset(dest?'folder':'all',dest);await reload(false);
      if(dest)$('#folders .current')?.scrollIntoView({block:'nearest'});
    },remove);
}
function folderMenu(dir,anchor){
  popup([[tr('新建子分类'),'plus',()=>folderDialog('create',dir)],[tr('重命名'),'edit',()=>folderDialog('rename',dir)],[tr('删除空分类'),'trash',()=>folderDialog('remove',dir),'danger']],anchor)
}
async function runBatch(action,keys,attrs={}){
  const labels={move:tr('已移动'),tag:tr('已加标签'),trash:tr('已移至回收站'),restore:tr('已恢复'),purge:tr('已永久删除')};
  if(!keys.length)return;
  hide();if(dialog.open)closeDialog();
  await wait(tr('正在处理书签…'),async()=>{
    try{
      const n=await request('bulk',{keys,action,...attrs});
      toast(labels[action]+' · '+tr('{0} 条书签',n));
    }finally{
      selected.clear();multi=false;await reload();
    }
  })
}
function batch(action,keys){
  if(!keys.length)return;
  if(action==='group')return assignGroup(keys);
  if(['trash','purge'].includes(action)){
    const purge=action==='purge';
    modal(purge?tr('永久删除书签'):tr('移到回收站'),`<p>${purge?tr('将永久删除这 {0} 条书签的快捷方式文件。此操作无法撤销。',keys.length):tr('将移动这 {0} 条书签的快捷方式文件。之后可以从览页的回收站恢复。',keys.length)}</p>`,purge?tr('永久删除'):tr('移到回收站'),()=>runBatch(action,keys),true);
  }else if(action==='move'||action==='tag'){
    const move=action==='move';
    modal(move?tr('移动书签'):tr('添加标签'),`<div class="form"><label>${move?tr('目标分类')+choice(folder):tr('标签名称')+'<input name="tag" required maxlength="50">'}</label></div>`,tr('确认'),f=>runBatch(action,keys,Object.fromEntries(f)));
  }
  else return runBatch(action,keys);
}
function copyText(text){
  const box=document.createElement('textarea');
  box.value=text;box.style='position:fixed;top:0;left:0;opacity:0';
  (dialog.open?dialog:document.body).append(box);
  box.focus();box.select();const ok=document.execCommand('copy');box.remove();
  if(!ok)throw Error(tr('复制失败，请手动选择文本'));
  if(dialog.open)$('#dialog .error').textContent=tr('已复制到剪贴板');else toast(tr('已复制到剪贴板'));
}
function more(row,anchor){
  const k=[row.key],m=row.item;
  const common=[[tr('复制网址'),'copy',()=>copyText(m.url)],[tr('在文件夹中显示'),'folder',()=>request('reveal',{key:row.key})]];
  if(row.iconHost&&view!=='trash')common.unshift([tr('更新网站图标'),'refresh',()=>updateIcon(row)]);
  if(view!=='trash')common.unshift([tr('加入常用分组…'),'bolt',()=>assignGroup(k)]);
  if(view!=='trash'&&browserApps.length)common.unshift([tr('选择浏览器…'),'globe',()=>popup(browserApps.filter(a=>!m.url.startsWith('edge://')||a.edge).map(a=>[a.name,'globe',()=>openRow(row,a.id)]),anchor)]);
  if(row.group)return popup([
    [tr('打开网页'),'open',()=>openRow(row)],...tileMenu(row,anchor),...(Number.isInteger(row.cell)?[]:[[tr('置于组顶'),'up',()=>groupItem('first',row)]]),
    [tr('编辑书签'),'edit',()=>editor(row)],...common,
    [tr('从本组移出'),'x',()=>groupItem('detach',row),'danger']
  ],anchor);
  popup(view==='trash'?[[tr('恢复书签'),'restore',()=>batch('restore',k)],...common,[tr('永久删除'),'trash',()=>batch('purge',k),'danger']]:
    [[tr('打开网页'),'open',()=>openRow(row)],[tr('编辑书签'),'edit',()=>editor(row)],...common,[tr('移动到…'),'folder',()=>batch('move',k)],[tr('移至回收站'),'trash',()=>batch('trash',k),'danger']],anchor)
}
async function openRow(row,browser){
  await request('open',{key:row.key,browser});await reload()
}
function guideSections(text){
  return text.split(/^【/m).slice(1).map(part=>{
    const i=part.indexOf('】');
    return {title:part.slice(0,i),body:part.slice(i+1).trim()};
  });
}
function showGuide(action){
  const changes=action==='changes';
  const source=(changes?'#changesText':'#manualText')+(language==='en'?'En':'');
  const parts=guideSections($(source).textContent);
  const entries=parts.map(({title,body},i)=>
    '<details '+(i===0?'open':'')+'><summary>'+h(title)+'</summary><div>'+h(body)+'</div></details>').join('');
  modal(changes?tr('更新日志'):tr('使用教程与功能介绍'),'<div class="guide">'+
    `<input type="search" placeholder="${tr('搜索章节内容…')}" aria-label="${tr('搜索章节内容')}">`+entries+
    `<p hidden>${tr('未找到相关章节，请更换关键词。')}</p></div>`+
    (lib?button('settings',tr('返回设置')):''));
  const field=$('.guide input');
  field.oninput=()=>{
    const q=field.value.trim().toLowerCase();
    let count=0;
    $$('.guide details').forEach((el,i)=>{
      el.hidden=!!q&&!el.textContent.toLowerCase().includes(q);
      el.open=!el.hidden&&(!!q||i===0);
      if(!el.hidden)count++;
    });
    $('.guide p').hidden=count>0;
    dialog.scrollTop=0;
  };
}
function settings(){
  const section=(icon,title,desc,actions)=>`<section class="pref">
    <div class="pref-icon">${ico(icon)}</div><div class="pref-copy"><strong>${title}</strong><div>${desc}</div></div>
    <div class="pref-actions">${actions}</div></section>`;
  modal(tr('软件设置'),`<div class="prefs">
    ${section('globe',tr('界面语言'),tr('已连接的扩展将跟随此设置。'),languagePicker())}
    ${section('folder',tr('书签文件夹'),`<span class="clip" title="${h(lib.root)}">${h(lib.root)}</span>${lib.skipped?tr('已跳过 {0} 个无效项。',lib.skipped):''}${tr('切换书签库会保留原文件。')}`,
      button('root',tr('打开'),'open')+button('choose',tr('切换'),'folder'))}
    ${section('import',tr('浏览器书签'),tr('支持 Chrome、Edge 和 Firefox 的 HTML 文件。导入时跳过重复网址，导出不含回收站。'),
      button('import',tr('导入 HTML'))+button('export',tr('导出 HTML')))}
    ${section('gear',tr('显示设置'),`<button class="domain-switch" role="switch" aria-checked="${highlightDomains}" data-act="highlightDomains">${tr('域名高亮')}<span></span></button> · ${tr('备份主题、侧栏和视图偏好')}`,
      button('importSettings',tr('导入设置'))+button('exportSettings',tr('导出设置')))}
    ${section('globe',tr('浏览器管理'),tr('调整本机浏览器及用户配置的显示顺序。'),button('manageBrowsers',tr('调整排序'),'sort'))}
    ${section('puzzle',tr('浏览器助手'),registered?tr('已开启接入 · 可从扩展收藏网页、访问常用分组'):tr('未开启接入 · 设置扩展或书签栏按钮'),button('connect',tr('管理接入'),'right'))}
    ${section('globe',tr('网站图标'),tr('新建书签时自动获取缺失图标。浏览时可额外联网补全当前页图标，仅访问网站首页和图标资源。'),
      button('autoIcons',autoIcons?tr('关闭自动补全'):tr('开启自动补全')))}
    <details><summary>${tr('本地备份与快捷键')}</summary>${tr('复制整个书签文件夹，包括 .leafmark 中的分组、标签、备注、图标和回收站。外部修改后按 F5 刷新。')}<br>${tr('Ctrl K 搜索　·　Ctrl N 添加　·　F2 编辑')}</details>
    <div class="pref-version"><b>${tr('览页 Lanyfolio')}</b><small>v__VERSION__ · GPL-3.0-only</small><div>${button('guide',tr('使用教程'))}${button('changes',tr('更新日志'))}</div></div>
    </div>`);
}
const bookmarklet="javascript:(()=>{if(!/^https?:$/.test(location.protocol)){alert('请在普通网页上使用览页');return}location.href='lanyfolio://add?url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title.slice(0,500))})()";
function connect(){
  modal(tr('浏览器助手'),`<section class="block"><h4>${ico('puzzle')}${registered?tr('已允许浏览器打开览页'):tr('从浏览器收藏当前网页')}</h4>
  <p>${tr('开启后，Chrome 和 Edge 扩展可读取常用分组中的网页标题和网址，并通过本机助手发送收藏请求。保存前需要你在览页确认。移动程序后请重新开启。')}</p>
  ${button('toggleProtocol',registered?tr('关闭浏览器接入'):tr('开启浏览器接入'),null,registered?'outline':'primary')} ${button('settings',tr('返回设置'))}</section>
  <section class="block"><h4>${tr('方法一　Chrome / Edge 扩展')}</h4>
  <div class="extension-stores">
    ${button('chromeStore',tr('Chrome 应用商店'),'open','primary')}
    ${button('copyStore',tr('复制安装链接'),'copy')}
    <button type="button" class="outline" disabled>Microsoft Edge · ${tr('待上架')}</button>
  </div>
  <p>${tr('在目标 Chrome 配置中打开安装链接。每个配置只启用一份扩展，Edge 可先手动加载。')}</p>
  <details><summary>${tr('手动加载随包扩展')}</summary>
    <ol><li>${tr('打开扩展管理页，启用开发人员模式。')}</li><li>${tr('点击「加载已解压的扩展程序」，选择与览页程序同目录的 extension 文件夹。')}</li></ol>
    ${button('extension',tr('打开扩展文件夹'),'folder')}
  </details>
  <p>${tr('在普通网页上点扩展图标即可收藏。新标签页也能查看常用分组。')}</p></section>
  <section class="block"><h4>${tr('方法二　书签栏按钮')}</h4><p>${tr('复制下方代码，在浏览器中新建名为「收藏到览页」的书签，把代码粘贴到网址栏并保存。浏览普通网页时点击此书签即可。')}</p>
  ${button('script',tr('复制书签代码'),'copy')}</section>`);
}
async function choose(){
  if(dialog.open)closeDialog();
  await wait(tr('请选择文件夹，随后将读取快捷方式…'),async()=>{
    const data=await request('choose');
    if(data){reset();useState(data);await query()}
  })
}
async function exchange(op){
  if(dialog.open)closeDialog();
  await wait(op==='import'?tr('正在导入书签，请稍候…'):tr('正在导出书签…'),async()=>{
    try{
      const result=await request(op);
      if(result)toast(op==='import'?tr('已导入 {0} 条，跳过 {1} 条重复网址、{2} 条无效网址',...result):result);
    }
    finally{if(op==='import'){reset();await reload(false)}}
  })
}
async function refresh(){
  await wait(tr('正在扫描书签文件夹…'),async()=>{
    await readBrowsers();
    useState(await request('refresh'));multi=false;selected.clear();await query(true);
    toast(lib.warning||(tr('已刷新 {0} 条书签',lib.counts[0])+(lib.skipped?tr('，跳过 {0} 项',lib.skipped):'')));
  })
}
function filter(value){tag=value;page=0;selected.clear();return query()}
function select(key){
  multi=true;
  if(selected.has(key))selected.delete(key);else selected.add(key);
  render();
}

async function action(e){
  const el=e.target.closest('button'),article=e.target.closest('.card'),row=article&&rows[Number(article.dataset.index)];
  if(!e.target.closest('#menu'))hide();
  if(busy)return;
  if(!el){
    if(row){
      if(view!=='groups'&&(multi||e.ctrlKey))return select(row.key);
      if(view==='trash')return more(row,{left:e.clientX,bottom:e.clientY});
      return openRow(row)
    }
    return;
  }
  const d=el.dataset;
  if(d.dock!==undefined)return toast(tr('将组内书签拖到此图标即可打开'));
  if(d.browser!==undefined)return openRow(row,Number(d.browser));
  if(d.flip)return browseChoices(article,Number(d.flip));
  if(d.act==='urlVisibility'){
    hideUrls=!hideUrls;setAppearance();return saveAppearance();
  }
  if(d.act==='highlightDomains'){
    highlightDomains=!highlightDomains;
    el.setAttribute('aria-checked',String(highlightDomains));
    setAppearance();return saveAppearance();
  }
  if(d.act==='theme')return toggleTheme();
  if(d.groupAct)return groupAction(el);
  if(d.menu!==undefined){hide();return menuActions[d.menu][2]()}
  if(d.view)return go(d.view);
  if(d.crumb)return goFolder(d.crumb);
  if(d.direct)return goFolder(d.direct,true);
  if(d.folder){
    if(e.target.closest('.more'))return folderMenu(d.folder,el);
    if(e.target.closest('.tree-toggle:not(.blank)')){
      if(collapsed.has(d.folder))collapsed.delete(d.folder);else collapsed.add(d.folder);
      return drawFolders();
    }
    return goFolder(d.folder);
  }
  if(d.tag)return multi?select(row.key):view==='trash'?null:filter(d.tag);
  if(d.bulk)return batch(d.bulk,[...selected]);
  switch(d.act){
    case 'choose':return choose();
    case 'close':return closeDialog();
    case 'new':return editor();
    case 'newFolder':return folderDialog('create');
    case 'foldFolders':return foldFolders(d.close==='true');
    case 'pathMenu':return popup(pathParts(folder).slice(0,directOnly?undefined:-1).map(({path,name})=>[name,'folder',()=>goFolder(path)]),el);
    case 'chooseFolder':return chooseFolder(el);
    case 'inlineFolder':{
      const line=$('#inlineNew');line.hidden=!line.hidden;line.querySelector('input').value='';
      if(!line.hidden)line.querySelector('input').focus();break
    }
    case 'refresh':return refresh();
    case 'pageIcons':return refreshIcons();
    case 'autoIcons':
      autoIcons=await request('autoIcons',{enable:!autoIcons});
      settings();
      if(autoIcons)return refreshIcons(true);
      break;
    case 'clear': input.value='';searchUI();page=0;input.focus();return query();
    case 'reset':input.value='';searchUI();return filter('');
    case 'manageBrowsers':return manageBrowsers();
    case 'guide':case 'changes':return showGuide(d.act);
    case 'settings':return settings();
    case 'importSettings':case 'exportSettings':{
      const prefs=await request(d.act,{dark:darkMode});
      if(!prefs)return;
      if(d.act==='importSettings'){
        applyAppearance(prefs);renderBrowserDock();await reload();
      }
      closeDialog();return toast(d.act==='importSettings'?tr('已导入显示设置'):tr('已导出显示设置'));
    }
    case 'connect':return connect();
    case 'script':return copyText(bookmarklet.replace("'请在普通网页上使用览页'",JSON.stringify(tr('请在普通网页上使用览页'))));
    case 'chromeStore':return request('chromeStore');
    case 'copyStore':return copyText(await request('chromeStore',{copy:true}));
    case 'extension':return request('extension');
    case 'toggleProtocol':registered=await request('protocol',{enable:!registered});sidebar();return connect();
    case 'root':return request('reveal');
    case 'import':case 'export':return exchange(d.act);
    case 'restore':return batch('restore',[row.key]);
    case 'filter':{
      const list=Object.entries(lib.tags).map(([t,n])=>[t+'  ·  '+n,'tag',()=>filter(t),t===tag?'active':'']);
      if(list.length)list.unshift([tr('所有标签'),'tag',()=>filter(''),tag?'':'active']);
      return popup(list,el)
    }
    case 'sort':return popup(Object.entries(sorts).filter(([s])=>s!=='deleted'||view==='trash').map(([s,n])=>[tr(n),'sort',()=>{sort=s;page=0;return query()},s===sort?'active':'']),el);
    case 'list':case 'grid':case 'compact':return switchView(d.act);
    case 'multi':selected.clear();multi=!multi;render();break;
    case 'select':{
      const all=rows.every(r=>selected.has(r.key));
      for(const r of rows)if(all)selected.delete(r.key);else selected.add(r.key);
      render();break
    }
    case 'prev':page--;return query();
    case 'next':page++;return query();
  }
}
document.addEventListener('click',e=>action(e).catch(fail));
document.addEventListener('contextmenu',e=>{
  e.preventDefault();
  if(dialog.open||busy)return;
  const card=e.target.closest('.card'),dir=e.target.closest('#folders button[data-folder]'),pt={left:e.clientX,bottom:e.clientY};
  const panel=e.target.closest('.group-panel');
  if(card){card.querySelector('.launch')?.remove();more(rows[card.dataset.index],pt);}
  else if(panel)groupMenu(panel.dataset.group,pt);
  else if(dir)folderMenu(dir.dataset.folder,pt);
  else hide();
});
document.addEventListener('scroll',e=>{if(e.target!==menu)hide()},true);
window.addEventListener('resize',()=>{
  hide();
  if(view==='folder'&&folder)showHeading(folder);
});
document.addEventListener('paste',e=>{
  if(!lib||busy||dialog.open||e.target.closest('input,textarea,[contenteditable]'))return;
  const url=e.clipboardData?.getData('text/plain')?.trim();
  if(url&&/^https?:\/\/\S+$/i.test(url)){
    e.preventDefault();
    editor(null,{url,manual:true});
  }
});
dialog.addEventListener('cancel',()=>setTimeout(drain,0));
input.addEventListener('input',()=>{
  clearTimeout(debounce);page=0;selected.clear();searchUI();debounce=setTimeout(()=>query().catch(fail),130);
});
document.addEventListener('keydown',e=>{
  if(dialog.open||!lib||busy||e.isComposing)return;
  if(e.key==='Escape'){
    if(!menu.hidden)hide();
    else if(multi){selected.clear();multi=false;render()}
    else{input.value='';input.blur();searchUI();filter('').catch(fail)}
    return;
  }
  if(e.ctrlKey&&['k','f'].includes(e.key.toLowerCase())){e.preventDefault();input.focus();input.select();return}
  if(e.ctrlKey&&e.key.toLowerCase()==='n'){e.preventDefault();editor();return}
  if(e.key==='F5'){e.preventDefault();refresh();return}
  if(e.target.id==='goto'&&e.key==='Enter'){page=Math.max(0,Math.min(10000000,parseInt(e.target.value)||1)-1);query().catch(fail);return}
  if(e.target===input&&e.key==='Enter'){clearTimeout(debounce);query().then(()=>$('.card')?.focus()).catch(fail);return}
  if(e.target.matches('input,textarea,button'))return;
  const a=e.target.closest('.card'),i=Number(a?.dataset.index);
  if(a&&e.shiftKey&&e.key==='F10'){e.preventDefault();more(rows[i],a);return}
  if(view==='groups'&&e.key==='Delete'&&a){e.preventDefault();groupItem('detach',rows[i]).catch(fail);return}
  if(view!=='groups'&&e.ctrlKey&&e.key.toLowerCase()==='a'){e.preventDefault();multi=true;rows.forEach(r=>selected.add(r.key));render();return}
  if(e.key==='Delete'&&(a||selected.size)){batch(view==='trash'?'purge':'trash',selected.size?[...selected]:[rows[i].key]);return}
  if(!a)return;
  if(e.key==='Enter')a.click();
  if(e.key==='F2'&&view!=='trash')editor(rows[i]);
  if(e.key===' '){e.preventDefault();if(view==='groups')return a.click();select(rows[i].key);$$('.card')[i]?.focus()}
  const cols=view==='groups'||mode==='list'?1:getComputedStyle($('.cards')).gridTemplateColumns.split(' ').length;
  const delta={ArrowDown:cols,ArrowUp:-cols,ArrowRight:1,ArrowLeft:-1}[e.key];
  if(delta){e.preventDefault();$$('.card')[i+delta]?.focus()}
});
let groupDrag=null;
function clearDrop(){
  endCellDrag();
  $$('.drop,.insert-before,.insert-after,.dragging-member').forEach(el=>
    el.classList.remove('drop','insert-before','insert-after','dragging-member'));
  groupDrag=null;dragged=[];
}
document.addEventListener('dragstart',e=>{
  const a=e.target.closest('.card');if(!a||view==='trash')return;
  const row=rows[a.dataset.index];
  dragged=selected.has(row.key)?[...selected]:[row.key];
  if(view==='groups'){
    groupDrag=row;
    if(a.matches('.bookmark-tile'))startCellDrag(a,e,row);
    a.classList.add('dragging-member');
  }
  a.querySelector('.launch')?.remove();
  e.dataTransfer.effectAllowed=groupDrag?'linkMove':'move';e.dataTransfer.setData('text/plain',row.key);
});
function memberTarget(e){
  if(!groupDrag||Number.isInteger(groupDrag.cell)||e.target.closest('.tile-matrix'))return;
  const tile=e.target.closest('.group-list .card');
  if(!tile)return;
  const row=rows[tile.dataset.index];
  if(row.group!==groupDrag.group||row.key===groupDrag.key)return;
  const r=tile.getBoundingClientRect();
  return {tile,after:tile.matches('.bookmark-tile')?e.clientX>=r.left+r.width/2:e.clientY>=r.top+r.height/2,key:row.key};
}
document.addEventListener('dragover',e=>{
  if(!dragged.length)return;
  if(cellDrag){
    const p=cellTarget(e);
    if(p!==undefined){
      e.preventDefault();e.dataTransfer.dropEffect=p===null?'none':'move';return;
    }
  }
  const el=e.target.closest('[data-folder]'),dest=memberTarget(e);
  const dock=e.target.closest('[data-dock]');
  if(dockBrowser(dock,groupDrag)){
    e.preventDefault();e.dataTransfer.dropEffect='link';dock.classList.add('drop');return;
  }
  if(el||dest)e.preventDefault();
  if(el)el.classList.add('drop');
  if(dest){
    const {tile,after}=dest;
    tile.classList.toggle('insert-before',!after);
    tile.classList.toggle('insert-after',after);
  }
});
document.addEventListener('dragleave',e=>{
  const el=e.target.closest('.drop,.insert-before,.insert-after');
  if(el&&!el.contains(e.relatedTarget))el.classList.remove('drop','insert-before','insert-after');
});
document.addEventListener('dragend',clearDrop);
document.addEventListener('drop',e=>{
  if(cellDrag&&cellDrag.grid.contains(e.target)){
    e.preventDefault();
    const cell=cellTarget(e),{group,key,cell:old}=groupDrag;
    clearDrop();
    if(cell!=null&&cell!==old)changeGroup('place',{group,key,cell}).catch(fail);
    return;
  }
  const browser=dockBrowser(e.target.closest('[data-dock]'),groupDrag);
  if(browser){
    e.preventDefault();
    const row=groupDrag;
    clearDrop();
    openRow(row,browser.id).catch(fail);
    return;
  }
  const el=e.target.closest('[data-folder]'),dest=memberTarget(e);
  if(dest){
    e.preventDefault();
    const {group,key}=groupDrag;
    clearDrop();
    changeGroup('reorder',{group,key,target:dest.key,after:dest.after}).catch(fail);
  }else if(el&&dragged.length){
    e.preventDefault();const keys=dragged;clearDrop();
    runBatch('move',keys,{folder:el.dataset.folder});
  }
});

function hitsBox(a,b){
  return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
}
function setupMarquee(){
  let state=null,frame=0,ignoreClick=false;
  const rect=document.createElement('div');
  rect.id='marquee';rect.hidden=true;document.body.append(rect);
  function paint(){
    const s=state,r=content.getBoundingClientRect();
    if(s.rows!==rows||busy||dialog.open)return end(false);
    const delta=s.y<r.top+18?-7:s.y>r.bottom-18?7:0;
    if(delta)content.scrollTop+=delta;
    const x=Math.max(r.left,Math.min(r.right,s.x)),y=Math.max(r.top,Math.min(r.bottom,s.y));
    const start=s.top-content.scrollTop;
    const box={left:Math.min(s.left,x),right:Math.max(s.left,x),top:Math.min(start,y),bottom:Math.max(start,y)};
    const top=Math.max(box.top,r.top);
    Object.assign(rect.style,{left:box.left+'px',top:top+'px',width:(box.right-box.left)+'px',height:(Math.min(r.bottom,box.bottom)-top)+'px'});
    s.next=new Set(s.base);
    for(const tile of s.tiles){
      const key=rows[tile.dataset.index].key;
      if(hitsBox(box,tile.getBoundingClientRect()))s.next.add(key);
      tile.classList.toggle('select-preview',s.next.has(key));
      tile.classList.toggle('unselect-preview',!s.next.has(key));
    }
  }
  function tick(){
    paint();
    if(state)frame=requestAnimationFrame(tick);
  }
  function end(commit){
    const s=state;if(!s)return;
    state=null;cancelAnimationFrame(frame);rect.hidden=true;
    if(content.hasPointerCapture(s.id))content.releasePointerCapture(s.id);
    if(!s.active)return;
    document.body.classList.remove('selecting-cards');
    for(const tile of s.tiles)tile.classList.remove('select-preview','unselect-preview');
    ignoreClick=true;setTimeout(()=>ignoreClick=false,0);
    if(commit&&s.next&&s.rows===rows){
      selected=s.next;multi=selected.size>0;
      const scroll=content.scrollTop;render();content.scrollTop=scroll;
    }
  }
  content.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||e.pointerType==='touch'||view==='groups'||busy||!rows.length||
       e.target.closest('button,input,.card')||e.clientX>=content.getBoundingClientRect().left+content.clientWidth)return;
    state={rows,id:e.pointerId,base:e.ctrlKey||e.shiftKey?new Set(selected):new Set(),
      tiles:[...content.querySelectorAll('.card')],left:e.clientX,top:e.clientY+content.scrollTop,x:e.clientX,y:e.clientY};
    content.setPointerCapture(e.pointerId);
  });
  content.addEventListener('pointermove',e=>{
    if(!state||e.pointerId!==state.id)return;
    if(!state.active){
      if(Math.hypot(e.clientX-state.x,e.clientY-state.y)<5)return;
      state.active=true;hide();rect.hidden=false;document.body.classList.add('selecting-cards');
      $$('.launch').forEach(el=>el.remove());frame=requestAnimationFrame(tick);
    }
    state.x=e.clientX;state.y=e.clientY;
  });
  content.addEventListener('pointerup',e=>{
    if(state?.id!==e.pointerId)return;
    if(state.active){state.x=e.clientX;state.y=e.clientY;paint()}
    end(true);
  });
  content.addEventListener('lostpointercapture',e=>{if(state?.id===e.pointerId)end(false)});
  window.addEventListener('blur',()=>end(false));
  window.addEventListener('keydown',e=>{
    if(state&&e.key==='Escape'){e.preventDefault();e.stopPropagation();end(false)}
  },true);
  window.addEventListener('click',e=>{if(ignoreClick&&content.contains(e.target)){e.preventDefault();e.stopPropagation()}},true);
}
setupLanguage();
new ResizeObserver(searchHint).observe(input);
setupMarquee();
setupGroupBoard();
setupFolderDrag();
wait(tr('正在读取书签…'),async()=>{
  try{await setupDisplay();useState(await request('init'));await query();await readBrowsers()}
  catch(e){$('#welcome').hidden=false;throw new Error(tr('无法打开上次的书签库，请重新选择文件夹。')+e.message)}
});

