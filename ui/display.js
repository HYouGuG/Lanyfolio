'use strict';
let hideUrls=false,highlightDomains=true;
let browserApps=[],darkMode=false,panelWidth=0;
function browserImage(raw){
  if(!raw)return '';
  const bytes=atob(raw);
  if(bytes.length!==4096)return '';
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=32;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(32,32);
  for(let i=0;i<bytes.length;i+=4){
    const a=bytes.charCodeAt(i+3);
    if(!a)continue;
    for(let j=0;j<3;j++)image.data[i+j]=bytes.charCodeAt(i+2-j)*255/a;
    image.data[i+3]=a;
  }
  ctx.putImageData(image,0,0);
  return canvas.toDataURL();
}
async function readBrowsers(){
  const apps=await request('browsers');
  browserApps=apps.map(({name,icon,edge,badge},id)=>({id,name,edge,badge,src:browserImage(icon)}));
  renderBrowserDock();
}
function browserPage(width,total,page){
  const space=width-10;
  const size=Math.max(1,Math.floor((space<(total*38)?space-48:space)/38));
  const pages=Math.ceil(total/size);
  const start=Math.max(0,Math.min(page,pages-1))*size;
  return {start,end:start+size,pages};
}
function browseChoices(card,page=0){
  if(!card||card.matches('.bookmark-tile')||multi||view==='trash'||dragged.length||dialog.open||!menu.hidden)return;
  const row=rows[card.dataset.index];
  if(!row)return;
  const apps=row.item.url.startsWith('edge://')?browserApps.filter(a=>a.edge):browserApps;
  if(!apps.length)return;
  const {start,end,pages}=browserPage(card.clientWidth,apps.length,page);
  let layer=card.querySelector('.launch');
  if(!layer){
    layer=document.createElement('div');
    layer.className='launch';
    layer.setAttribute('role','group');
    layer.setAttribute('aria-label',tr('选择浏览器'));
    card.append(layer);
    card.addEventListener('pointerleave',()=>layer.remove(),{once:true});
  }
  const arrow=(delta,icon,label)=>`<button data-flip="${page+delta}" aria-label="${label}" ${page+delta<0||page+delta>=pages?'disabled':''}>${ico(icon)}</button>`;
  layer.innerHTML=(pages>1?arrow(-1,'left',tr('上一组浏览器')):'')+
    apps.slice(start,end).map(a=>`<button data-browser="${a.id}" aria-label="${tr('使用 {0} 打开',h(a.name))}" title="${h(a.name)}">
      ${a.src?`<img alt="" draggable="false" src="${a.src}">`:h(a.name.slice(0,2))}${a.badge?`<b>${a.badge}</b>`:''}</button>`).join('')+
    (pages>1?arrow(1,'right',tr('下一组浏览器')):'');
}
function setAppearance(){
  document.documentElement.classList.toggle('hide-urls',hideUrls);
  document.documentElement.classList.toggle('highlight-domains',highlightDomains);
  const visibility=$('#urlVisibility');
  visibility.innerHTML=ico(hideUrls?'eyeOff':'eye');
  visibility.title=hideUrls?tr('显示网址'):tr('隐藏网址');
  visibility.setAttribute('aria-label',visibility.title);
  visibility.setAttribute('aria-pressed',String(hideUrls));
  document.documentElement.classList.toggle('dark',darkMode);
  const btn=$('#theme');
  btn.innerHTML=ico(darkMode?'sun':'moon');
  btn.title=darkMode?tr('切换到浅色模式'):tr('切换到深色模式');
  btn.setAttribute('aria-pressed',String(darkMode));
}
function saveAppearance(nextLanguage=language){
  return request('appearance',{language:nextLanguage,dark:darkMode,width:panelWidth,hideUrls,highlightDomains});
}
function toggleTheme(){
  darkMode=!darkMode;setAppearance();return saveAppearance();
}
function panelMax(){return Math.max(205,Math.min(520,innerWidth-595))}
function sizePanel(width){
  panelWidth=width?Math.round(Math.min(panelMax(),Math.max(205,width))):0;
  const actual=panelWidth||Math.min(panelMax(),Math.max(210,Math.min(276,Math.round(innerWidth*.2))));
  $('#workspace').style.setProperty('--sidebar',actual+'px');
  const divider=$('#divider');
  divider.setAttribute('aria-valuemin','205');
  divider.setAttribute('aria-valuemax',String(panelMax()));
  divider.setAttribute('aria-valuenow',String(actual));
  if(view==='folder'&&folder)showHeading(folder);
}
function setupWindow(){
  const send=cmd=>window.ipc.postMessage('window:'+cmd);
  $('#caption').onclick=e=>{
    const b=e.target.closest('[data-win]');
    if(b)send(b.dataset.win);
  };
  for(const d of ['n','s','e','w','ne','nw','se','sw']){
    const grip=document.createElement('div');
    grip.className='grip '+d;
    grip.style.cursor=d+'-resize';
    grip.onmousedown=e=>{if(e.button===0)send(d)};
    document.body.append(grip);
  }
  const draggable=el=>el.closest('.brand,header,#welcome')&&!el.closest('button,input,label,a,select,.start');
  document.addEventListener('mousedown',e=>{
    if(e.button!==0||!draggable(e.target))return;
    if(e.detail===2){send('max');return}
    const move=ev=>{
      if(!(ev.buttons&1))return clear();
      if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<3)return;
      clear();send('drag');
    };
    const clear=()=>{
      window.removeEventListener('mousemove',move);
      window.removeEventListener('mouseup',clear);
    };
    window.addEventListener('mousemove',move);
    window.addEventListener('mouseup',clear);
  });
}
function applyAppearance(prefs){
  if(prefs.language)applyLanguage(prefs.language);
  hideUrls=prefs.hideUrls===true;
  highlightDomains=prefs.highlightDomains!==false;
  darkMode=prefs.dark??matchMedia('(prefers-color-scheme: dark)').matches;
  setAppearance();sizePanel(prefs.width);
}
async function setupDisplay(){
  setupWindow();
  const prefs=await request('appearance');
  applyAppearance(prefs);
  const divider=$('#divider');
  divider.onpointerdown=e=>{
    if(e.button!==0)return;
    divider.setPointerCapture(e.pointerId);
    document.body.classList.add('sizing');
    hide();
  };
  divider.onpointermove=e=>{
    if(divider.hasPointerCapture(e.pointerId))sizePanel(e.clientX);
  };
  divider.onlostpointercapture=()=>{
    document.body.classList.remove('sizing');
    saveAppearance().catch(fail);
  };
  divider.ondblclick=()=>{sizePanel(0);saveAppearance().catch(fail)};
  divider.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();sizePanel($('aside').offsetWidth+(e.key==='ArrowLeft'?-12:12));saveAppearance().catch(fail);
  };
  window.addEventListener('resize',()=>{sizePanel(panelWidth);$$('.launch').forEach(x=>browseChoices(x.parentElement))});
  content.addEventListener('pointerover',e=>{
    if(e.pointerType==='touch'||e.buttons)return;
    const tile=e.target.closest('.card');
    if(tile&&!tile.contains(e.relatedTarget))browseChoices(tile);
  });
  content.addEventListener('load',e=>{
    const img=e.target;
    if(img.matches('.logo img')){
      // Do not stretch 16px browser cache entries to a fractional multiple.
      const edge=Math.max(16,img.naturalWidth/devicePixelRatio);
      img.style.maxWidth=img.style.maxHeight=edge+'px';
    }
  },true);
}

function browserBadge(a){
  const icon=a.src?'<img alt="" draggable="false" src="'+a.src+'">':h(a.name.slice(0,2));
  return '<span class="browser-badge">'+icon+(a.badge?'<b>'+a.badge+'</b>':'')+'</span>';
}
function renderBrowserDock(){
  const dock=$('#browserDock');
  dock.hidden=view!=='groups'||!browserApps.length;
  dock.innerHTML=browserApps.map(a=>'<button type="button" data-dock="'+a.id+'" title="'+h(a.name)+' · '+tr('拖入书签打开')+'">'+browserBadge(a)+'</button>').join('');
}
function dockBrowser(el,row){
  if(!row||!el)return;
  const app=browserApps.find(a=>a.id===Number(el.dataset.dock));
  if(app&&(app.edge||!row.item.url.startsWith('edge://')))return app;
}
function manageBrowsers(){
  const draft=browserApps.slice();
  modal(tr('浏览器管理'),`<p>${tr('拖动或使用箭头排序。此顺序同时用于常用分组、悬停选择和右键菜单。')}</p><div id="browserOrder"></div>`,
    draft.length?tr('保存'):'',async()=>{
      await request('browserOrder',{ids:draft.map(a=>a.id)});
      browserApps=draft;
      renderBrowserDock();
      $$('.launch').forEach(el=>el.remove());
      closeDialog();toast(tr('已保存浏览器顺序'));
    });
  const list=$('#browserOrder');
  if(!draft.length){list.textContent=tr('未检测到浏览器。安装后按 F5 刷新。');return}
  function draw(){
    list.innerHTML=draft.map((a,i)=>'<div class="browser-row" draggable="true" data-rank="'+i+'"><span class="grip-dots"></span>'+
      browserBadge(a)+'<span class="clip" title="'+h(a.name)+'">'+h(a.name)+'</span>'+
      '<button type="button" class="icon" data-step="-1" title="'+tr('上移')+'" '+(!i?'disabled':'')+'>'+ico('up')+'</button>'+
      '<button type="button" class="icon" data-step="1" title="'+tr('下移')+'" '+(i===draft.length-1?'disabled':'')+'>'+ico('lower')+'</button></div>').join('');
  }
  function move(from,to){
    if(from===to||to<0||to>=draft.length)return;
    draft.splice(to,0,draft.splice(from,1)[0]);
    draw();list.children[to].scrollIntoView({block:'nearest'});
  }
  draw();
  list.onclick=e=>{
    const btn=e.target.closest('[data-step]');
    if(btn)move(Number(btn.parentElement.dataset.rank),Number(btn.parentElement.dataset.rank)+Number(btn.dataset.step));
  };
  let from=null;
  list.ondragstart=e=>{
    const el=e.target.closest('[data-rank]');
    if(!el)return;
    from=Number(el.dataset.rank);e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(from));
  };
  const clear=()=>list.querySelectorAll('.above,.below').forEach(el=>el.classList.remove('above','below'));
  list.ondragover=e=>{
    const el=e.target.closest('[data-rank]');
    if(from===null||!el)return;
    e.preventDefault();clear();
    if(from!==Number(el.dataset.rank))el.classList.add(from<Number(el.dataset.rank)?'below':'above');
  };
  list.ondrop=e=>{
    const el=e.target.closest('[data-rank]');
    if(from===null||!el)return;
    e.preventDefault();clear();move(from,Number(el.dataset.rank));from=null;
  };
  list.ondragend=()=>{clear();from=null};
}
