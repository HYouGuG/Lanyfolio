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
  $('#url').textContent=$('#url').title=url.href;
  const link='lanyfolio://add?url='+encodeURIComponent(url.href)+'&title='+encodeURIComponent(name);
  if(link.length>30000||url.href.length>16384){
    $('#help').textContent='这个网址过长，请先缩短网址。';
    return;
  }
  const send=$('#send');
  send.href=link;
  send.hidden=false;
  send.focus();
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
function renderGroups(box,groups){
  box.textContent=groups.length?'':'还没有常用分组，请在览页中创建。';
  for(const group of groups){
    const panel=document.createElement('details');
    panel.open=true;
    const head=document.createElement('summary');
    head.textContent=group.name+' · '+group.links.length;
    panel.append(head);
    for(const item of group.links){
      let url;
      try{url=web(item.url)}catch{continue}
      const a=document.createElement('a');
      a.href=url.href;
      a.title=url.hostname;
      a.textContent=item.title||url.hostname;
      a.target='_blank';a.rel='noopener noreferrer';
      panel.append(a);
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
    const parts=[];
    for(let offset=0;;offset+=100000){
      const data=await native({op:'groups',offset});
      if(data.error||typeof data.part!=='string')throw Error();
      parts.push(data.part);
      if(data.done)break;
    }
    renderGroups(box,JSON.parse(parts.join('')));
  }catch{
    box.textContent='无法连接助手。请在览页 0.0.2 或更高版本的「软件设置 → 浏览器助手」中开启接入，再点刷新。';
  }finally{$('#refresh').disabled=false}
}
if($('#refresh')){
  $('#refresh').onclick=loadGroups;
  loadGroups();
}
showPage();
