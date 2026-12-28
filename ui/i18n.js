'use strict';
// The Chinese source is the fallback. Only pass application-owned labels,
// never a bookmark, path or any other user-provided value, as a key.
let language='zh-CN';
function tr(key,...args){
  let text=language==='en'&&Object.hasOwn(english,key)?english[key]:key;
  if(Array.isArray(text))text=text[args[0]===1?0:1];
  return text.replace(/\{(\d+)\}/g,(_,i)=>typeof args[i]==='number'?args[i].toLocaleString(language):String(args[i]));
}
function languagePicker(){
  return `<select class="language-picker" data-language aria-label="${tr('界面语言')}">
    <option lang="zh-CN" value="zh-CN" ${language==='zh-CN'?'selected':''}>简体中文</option>
    <option lang="en" value="en" ${language==='en'?'selected':''}>English</option>
  </select>`;
}

// Capture static labels once, before the first library is rendered. Dynamic
// lists, user input and hidden help documents are never scanned for translations.
const staticLabels=[];
function setupLanguage(){
  for(const root of $$('#caption, #welcome, #workspace, #busy')){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    while(walker.nextNode()){
      const node=walker.currentNode,key=node.data.trim();
      if(key&&!node.parentElement.closest('.brand')&&Object.hasOwn(english,key)){
        staticLabels.push(()=>{node.data=tr(key)});
      }
    }
    for(const el of root.querySelectorAll('[title],[aria-label],[placeholder]')){
      for(const attr of ['title','aria-label','placeholder']){
        const key=el.getAttribute(attr);
        if(key&&Object.hasOwn(english,key))staticLabels.push(()=>el.setAttribute(attr,tr(key)));
      }
    }
  }
  applyLanguage(language);
  $('#welcomeLanguage').onclick=()=>{
    const button=$('#welcomeLanguage button');
    changeLanguage(button).catch(fail);
  };
  document.addEventListener('change',e=>{
    if(e.target.matches('[data-language]'))changeLanguage(e.target).catch(fail);
  });
}
function applyLanguage(value){
  language=value==='en'?'en':'zh-CN';
  document.documentElement.lang=language;
  document.title=tr('览页');
  for(const update of staticLabels)update();
  const next=language==='en'?'zh-CN':'en';
  $('#welcomeLanguage').innerHTML=`<button type="button" class="language-picker" value="${next}" lang="${next}">${ico('globe')}${next==='en'?'English':'简体中文'}</button>`;
}
async function changeLanguage(select){
  if(select.value===language)return;
  select.disabled=true;
  const inSettings=!!select.closest('.prefs');
  try{
    const prefs=await saveAppearance(select.value);
    applyAppearance(prefs);
    if(lib){
      renderBrowserDock();
      await reload(true);
    }
    if(inSettings&&dialog.querySelector('.prefs'))settings();
    $(inSettings?'.prefs [data-language]':'#welcomeLanguage button')?.focus();
  }finally{
    if(inSettings)select.value=language;
    select.disabled=false;
  }
}
