'use strict';
async function showPage(){
  const title=document.querySelector('#title');
  const target=document.querySelector('#url');
  const send=document.querySelector('#send');
  try{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    const url=new URL(tab.url);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();
    const name=(tab.title||url.hostname).slice(0,500);
    title.textContent=name;
    target.textContent=url.href;
    target.title=url.href;
    const link='lanyfolio://add?url='+encodeURIComponent(url.href)+'&title='+encodeURIComponent(name);
    if(link.length>30000||url.href.length>16384){
      document.querySelector('#help').textContent='这个网址过长，请先缩短网址。';
      return;
    }
    send.href=link;
    send.hidden=false;
    send.focus();
  }catch{
    title.textContent='请打开普通 HTTP 或 HTTPS 网页后再试。';
  }
}
showPage();
