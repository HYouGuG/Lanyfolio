'use strict';
const $=selector=>document.querySelector(selector);
const native=req=>chrome.runtime.sendNativeMessage('com.lanyfolio.desktop',req);
function web(raw){
  const url=new URL(raw);
  if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();
  return url;
}
function prepare(raw,title){
  const url=web(raw);
  const name=Array.from(title||url.hostname).slice(0,500).join('');
  $('#title').textContent=name;
  $('#title').title=url.href;
  const link='lanyfolio://add?url='+encodeURIComponent(url.href)+'&title='+encodeURIComponent(name);
  if(link.length>30000||url.href.length>16384){
    $('#help').textContent='这个网址过长，请先缩短网址。';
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
      $('#help').textContent='已发送，请在览页中确认保存。';
    }catch{
      send.dataset.fallback='true';
      send.textContent='改用系统链接打开览页';
      $('#help').textContent='未连上本机助手，可点击上方按钮重试。';
    }
  };
}
async function showPage(){
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    prepare(tab.url||tab.pendingUrl,tab.title);
  }catch{
    $('#title').textContent='当前页面无法直接收藏，可粘贴网址。';
    const form=$('#manual');
    if(!form)return;
    form.hidden=false;
    form.onsubmit=e=>{
      e.preventDefault();
      $('#help').textContent='';
      try{prepare(form.querySelector('input').value);form.hidden=!$('#send').hidden}
      catch{$('#help').textContent='请输入有效的 HTTP 或 HTTPS 网址。'}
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
  box.textContent=groups.length?'':'还没有常用分组，请在览页中创建。';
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
      empty.textContent='暂无可打开的网页';panel.append(empty);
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
        if(typeof data.dark==='boolean')document.documentElement.classList.toggle('dark',data.dark);
      }
      parts.push(data.part);
      if(data.done)break;
    }
    renderGroups(box,JSON.parse(parts.join('')),icons);
  }catch{
    box.textContent='无法连接助手。请在览页的「软件设置 → 浏览器助手」中开启接入，再点刷新。';
  }finally{$('#refresh').disabled=false}
}
if($('#refresh')){
  document.documentElement.classList.toggle('dark',matchMedia('(prefers-color-scheme:dark)').matches);
  $('#refresh').onclick=loadGroups;
  loadGroups();
}
showPage();
