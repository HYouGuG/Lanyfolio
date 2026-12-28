'use strict';
const $=selector=>document.querySelector(selector);
const native=req=>chrome.runtime.sendNativeMessage('com.lanyfolio.desktop',req);
// Browser language works offline. The first native reply can override it.
// Track only UI labels so page titles, URLs and group names stay untouched.
const en={
  '收藏到览页':'Save to Lanyfolio',
  '正在获取当前网页…':'Reading the current page…',
  '在览页中保存':'Save to Lanyfolio',
  '粘贴 http 或 https 网址':'Paste an HTTP or HTTPS URL',
  '网址':'URL',
  '继续':'Continue',
  '常用分组':'Quick groups',
  '刷新':'Refresh',
  '正在连接览页…':'Connecting to Lanyfolio…',
  '这个网址过长，请先缩短网址。':'This URL is too long. Shorten it first.',
  '已发送，请在览页中确认保存。':'Sent. Confirm in Lanyfolio to save.',
  '改用系统链接打开览页':'Open Lanyfolio with a system link',
  '未连上本机助手，可点击上方按钮重试。':'Couldn’t connect to the local helper. Try the button above.',
  '当前页面无法直接收藏，可粘贴网址。':'This page can’t be saved directly. Paste a URL below.',
  '请输入有效的 HTTP 或 HTTPS 网址。':'Enter a valid HTTP or HTTPS URL.',
  '还没有常用分组，请在览页中创建。':'Create your first quick group in Lanyfolio.',
  '暂无可打开的网页':'No web pages in this group',
  '无法连接助手。请在览页的「软件设置 → 浏览器助手」中开启接入，再点刷新。':'Can’t connect. Enable browser integration in Lanyfolio under Settings → Browser integration → Manage, then click Refresh.'
};
let language='zh-CN';
const labels=new Map();
const tr=key=>language==='en'?en[key]??key:key;
function message(element,key){
  labels.set(element,key);
  element.textContent=tr(key);
}
function setLanguage(next){
  language=next==='en'?'en':'zh-CN';
  document.documentElement.lang=language;
  document.title=tr('收藏到览页');
  $('header b').textContent=language==='en'?'Lanyfolio':'览页';
  const input=$('#manual input');
  input.placeholder=tr('粘贴 http 或 https 网址');
  input.setAttribute('aria-label',tr('网址'));
  for(const [element,key] of labels)element.textContent=tr(key);
}
function web(raw){
  const url=new URL(raw);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();
  return url;
}
function prepare(raw,title){
  const url=web(raw);
  const name=Array.from(title||url.hostname).slice(0,500).join('');
  labels.delete($('#title'));
  $('#title').textContent=name;
  $('#title').title=url.href;
  const link='lanyfolio://add?url='+encodeURIComponent(url.href)+'&title='+encodeURIComponent(name);
  if(link.length>30000||url.href.length>16384){
    message($('#help'),'这个网址过长，请先缩短网址。');
    return;
  }
  const send=$('#send');
  send.href=link;
  send.hidden=false;

  send.onclick=async e=>{
    if(send.dataset.fallback)return;
    e.preventDefault();
    try{
      const reply=await native({op:'add',link});
      if(!reply.ok)throw Error();
      message($('#help'),'已发送，请在览页中确认保存。');
    }catch{
      send.dataset.fallback='true';
      message(send,'改用系统链接打开览页');
      message($('#help'),'未连上本机助手，可点击上方按钮重试。');
    }
  };
}
async function showPage(){
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    prepare(tab.url||tab.pendingUrl,tab.title);
  }catch{
    message($('#title'),'当前页面无法直接收藏，可粘贴网址。');
    const form=$('#manual');
    if(!form)return;
    form.hidden=false;
    form.onsubmit=e=>{
      e.preventDefault();
      message($('#help'),'');
      try{prepare(form.querySelector('input').value);form.hidden=!$('#send').hidden}
      catch{message($('#help'),'请输入有效的 HTTP 或 HTTPS 网址。')}
    };
  }
}
function label(tag,cls,text){
  const el=document.createElement(tag);
  el.className=cls;el.textContent=text;return el;
}
const colors=[['#087e6b','#e0f5ee'],['#476bbf','#e7efff'],['#8153b7','#f3eafc'],['#c06d22','#fff1e0'],['#b6506e','#fce9ef'],['#207e92','#e2f5fa']];
function color(s){let x=0;for(let c of s)x=(x*31+c.codePointAt(0))>>>0;const [fg,bg]=colors[x%colors.length];return `color:${fg};background:${bg}`}
function renderGroups(box,groups,icons={}){
  $('#count').textContent=groups.length;
  labels.delete(box);
  box.textContent=groups.length?'':tr('还没有常用分组，请在览页中创建。');
  for(const group of groups){
    const panel=document.createElement('details');
    panel.open=true;
    const head=document.createElement('summary');
    const symbol=label('span','symbol','');
    symbol.style.cssText=color(group.name);
    head.append(symbol,label('span','clip',group.name),label('small','',group.links.length));
    panel.append(head);
    const links=group.tiles&&group.links.length?label('div','tile-matrix',''):panel;
    if(links!==panel){
      symbol.className='symbol tiled';
      panel.append(links);
    }
    for(const item of group.links){
      let url;
      try{url=web(item.url)}catch{continue}
      const a=document.createElement('a');
      a.href=url.href;
      a.title=item.title||url.hostname;
      const host=url.hostname.replace(/\.$/,'');
      const badge=label('span','favicon',host.replace(/^www\./,'')[0]?.toUpperCase()||'↗');
      const src=icons[host];
      if(typeof src==='string'&&src.startsWith('data:image/png;base64,')){
        const img=document.createElement('img');img.alt='';img.src=src;
        badge.textContent='';badge.append(img);
      }
      const info=label('span','linktext','');
      info.append(label('span','name',a.title));
      a.style.setProperty('--tone',symbol.style.color);
      if(group.tiles){
        a.className=['small','large','wide'].includes(item.tileSize)?item.tileSize:'medium';
        if(Number.isInteger(item.cell)){
          a.style.gridColumnStart=String(item.cell%6+1);
          a.style.gridRowStart=String(Math.floor(item.cell/6)+1);
        }
        a.setAttribute('aria-label',a.title);
        a.append(badge);
      }else a.append(badge,info);
      a.target='_blank';a.rel='noopener noreferrer';
      links.append(a);
    }
    if(!group.links.length){
      const empty=document.createElement('small');
      empty.textContent=tr('暂无可打开的网页');panel.append(empty);
    }
    box.append(panel);
  }
}
async function loadGroups(){
  const box=$('#groups');
  $('#refresh').disabled=true;
  try{
    const parts=[];let icons={};
    for(let offset=0;;offset+=100000){
      const data=await native({op:'groups',offset});
      if(data.error||typeof data.part!=='string')throw Error();
      if(!offset){
        icons=data.icons||{};
        if(['en','zh-CN'].includes(data.language))setLanguage(data.language);
        if(typeof data.dark==='boolean')document.documentElement.classList.toggle('dark',data.dark);
      }
      parts.push(data.part);
      if(data.done)break;
    }
    renderGroups(box,JSON.parse(parts.join('')),icons);
  }catch{
    message(box,'无法连接助手。请在览页的「软件设置 → 浏览器助手」中开启接入，再点刷新。');
  }finally{$('#refresh').disabled=false}
}
if($('#refresh')){
  for(const selector of ['#title','#send','#manual button','#groupLabel','#refresh span','#groups']){
    const el=$(selector);
    labels.set(el,el.textContent);
  }
  setLanguage(/^zh(?:[-_]|$)/i.test(chrome.i18n.getUILanguage())?'zh-CN':'en');
  document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme:dark)').matches);
  $('#refresh').onclick=loadGroups;
  loadGroups();
}
showPage();
