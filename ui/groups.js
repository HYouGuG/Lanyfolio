'use strict';
// Search expansion and pagination are temporary. Only explicit toggles in the
// unfiltered view change how a group opens the next time the library is used.
const groupPages=new Map(),searchOpen=new Map();
let groupSearch='',sections=[];
function resetGroups(){
  groupPages.clear();searchOpen.clear();groupSearch='';sections=[];
}
function groupQuery(){
  const search=input.value.trim();
  if(search!==groupSearch){
    groupSearch=search;groupPages.clear();searchOpen.clear();
  }
  return {groupPages:Object.fromEntries(groupPages),searchOpen:Object.fromEntries(searchOpen)};
}
function groupOptions(current){
  return lib.groups.map(name=>`<option value="${h(name)}" ${name===current?'selected':''}>${h(name)}</option>`).join('');
}
function groupField(name=''){
  return `<label>分组名称<input name="name" value="${h(name)}" maxlength="48" required autocomplete="off" placeholder="例如，每日必看、工作台、设计灵感"></label>`;
}
function groupPanel(g){
  const pages=Math.ceil(g.count/g.size);
  const paging=pages>1?`<div class="group-pages">
    <button title="上一页" data-group-act="prev" ${g.page?'':'disabled'}>${ico('left')}</button>${g.page+1} / ${pages}
    <button title="下一页" data-group-act="next" ${g.page+1<pages?'':'disabled'}>${ico('right')}</button></div>`:'';
  const members=rows.slice(g.start,g.end).map((row,i)=>card(row,g.start+i)).join('');
  const prompt=`<button class="group-prompt" data-group-act="pick">${ico('plus')}从书签库添加</button>`;
  return `<section class="group-panel" data-group="${h(g.name)}">
    <div class="group-head">
      <button class="group-toggle" data-group-act="toggle" aria-expanded="${g.expanded}" aria-controls="members-${g.index}" title="${h(g.name)}">
        <span class="group-symbol" style="${color(g.name)}">${ico('layers')}</span>
        <span class="clip">${h(g.name)}</span><span class="group-count">${g.count}</span>${ico(g.expanded?'down':'right')}
      </button>
      <button class="icon" data-group-act="pick" title="添加已有书签">${ico('plus')}</button>
      <button class="icon" data-group-act="menu" title="管理分组">${ico('dots')}</button>
    </div>
    <div id="members-${g.index}" ${g.expanded?'':'hidden'}>
      <div class="group-list compact">${g.expanded?(members||prompt):''}</div>${paging}
    </div>
  </section>`;
}
function renderGroups(groups){
  sections=groups;
  $('#batch').hidden=true;
  $('#total').textContent=sections.length;
  $('#pager').textContent=`${sections.length} 个分组 · ${total} 条书签`;
  const allOpen=sections.every(g=>g.expanded);
  const fold=$('#foldGroups');
  fold.hidden=!sections.length;
  fold.innerHTML=ico(allOpen?'up':'lower')+(allOpen?'全部收起':'全部展开');
  $('[data-group-act=create]').disabled=!!lib.groupError;
  if(sections.length){
    const offsets=new Map($$('.group-panel').map(el=>[el.dataset.group,el.querySelector('.group-list').scrollTop]));
    content.innerHTML=`<div class="group-grid">${sections.map(groupPanel).join('')}</div>`;
    for(const el of $$('.group-panel')){
      el.querySelector('.group-list').scrollTop=offsets.get(el.dataset.group)||0;
    }
    return;
  }
  const title=lib.groupError?'暂时无法读取常用分组':groupSearch?'没有匹配的常用分组或书签':'把常用书签放在一起';
  const hint=lib.groupError|| (groupSearch?'请尝试其他关键词。':'从不同文件夹挑选书签，点击分组即可展开。原书签会留在原处。');
  const action=lib.groupError?'':groupSearch?button('clear','清除搜索','x','primary'):
    `<button class="primary" data-group-act="create">${ico('plus')}新建常用分组</button>`;
  content.innerHTML=`<div class="empty"><div class="empty-mark">${ico(groupSearch?'search':'bolt')}</div>
    <h3>${title}</h3><p>${h(hint)}</p>${action}</div>`;
}

async function changeGroup(action,params={},message=''){
  const result=await request('group',{action,...params});
  lib.groups=result.names;
  if(dialog.open)closeDialog();
  if(action==='create'||action==='add'){
    if(view==='groups'){
      input.value='';searchUI();resetGroups();
    }else{
      multi=false;selected.clear();
    }
    const name=action==='create'?params.name:params.group;
    message=result.added?`已向「${name}」添加 ${result.added} 条书签`:
      action==='create'?'已创建「'+name+'」':'所选书签已在这个分组中';
  }
  if(['first','detach','rename','remove'].includes(action))groupPages.delete(params.group);
  if(action!=='expand')sidebar();
  await query(true);
  if(view==='groups'&&['create','add','rename','move','first'].includes(action)){
    const target=params.name||params.group;
    const panel=$$('.group-panel').find(el=>el.dataset.group===target);
    if(panel){
      const list=panel.querySelector('.group-list');
      if(action==='first')list.scrollTop=0;
      panel.querySelector('.group-head').scrollIntoView({block:'nearest'});
    }
  }
  if(message)toast(message);
}
function groupItem(action,row){
  return changeGroup(action,{group:row.group,key:row.key},action==='first'?'已移至组顶':'已移出分组，原书签已保留');
}
function groupMenu(name,anchor){
  const i=lib.groups.indexOf(name);
  const items=[
    ['添加已有书签','plus',()=>pickBookmarks(name)],
    ['新建书签到本组','book',()=>editor(null,null,name)],
    ['重命名分组','edit',()=>renameGroup(name)]
  ];
  if(i>0)items.push(['前移分组','up',()=>changeGroup('move',{group:name,to:i-1})]);
  if(i<lib.groups.length-1)items.push(['后移分组','lower',()=>changeGroup('move',{group:name,to:i+1})]);
  items.push(['删除分组','trash',()=>modal('删除常用分组',`<p>将删除「${h(name)}」分组。组内的书签和其他分组都会保留。</p>`,
    '删除分组',()=>changeGroup('remove',{group:name},'已删除分组，原书签已保留'),true)]);
  popup(items,anchor);
}
function renameGroup(group){
  modal('重命名常用分组',`<div class="form">${groupField(group)}</div>`,'保存',f=>
    changeGroup('rename',{group,name:f.get('name').trim()}));
}
async function groupAction(el){
  const action=el.dataset.groupAct;
  const group=el.closest('[data-group]')?.dataset.group||'';
  const section=sections.find(g=>g.name===group);
  if(action==='create')return pickBookmarks();
  if(!section&&action!=='fold')return;
  if(action==='pick')return pickBookmarks(group);
  if(action==='menu')return groupMenu(group,el);
  if(action==='next'||action==='prev'){
    groupPages.set(group,section.page+(action==='next'?1:-1));
    el.closest('[data-group]').querySelector('.group-list').scrollTop=0;
    await query(true);
  }else{
    const expanded=action==='fold'?!sections.every(g=>g.expanded):!section.expanded;
    if(groupSearch){
      for(const g of sections)if(!group||group===g.name)searchOpen.set(g.name,expanded);
      await query(true);
    }else await changeGroup('expand',{group,expanded});
  }
  const target=$$('.group-panel').find(el=>el.dataset.group===group);
  target?.querySelector('.group-toggle').focus({preventScroll:true});
}

// This dialog also works from the regular bookmark menu and multi-select bar.
function assignGroup(keys){
  if(lib.groupError)throw Error(lib.groupError);
  const existing=lib.groups.length>0;
  const select=existing?`<label>选择分组<select name="group">${groupOptions()}<option value="">＋ 新建常用分组</option></select></label>`:'';
  modal(existing?'加入常用分组':'新建常用分组',
    `<p>已选 ${keys.length} 条书签，加入分组后仍保留原分类。</p><div class="form">${select}${groupField()}</div>`,
    '加入分组',f=>{
      const group=f.get('group');
      return group?changeGroup('add',{group,keys}):changeGroup('create',{name:f.get('name').trim(),keys});
    });
  if(existing){
    const select=$('#dialog select'),name=$('#dialog [name=name]');
    select.onchange=()=>{
      name.disabled=name.parentElement.hidden=!!select.value;
      if(!select.value)name.focus();
    };
    select.onchange();
  }
}

function pickBookmarks(group=''){
  const chosen=new Set();
  const creating=!group;
  const fields=`<div class="form pick-form">
    ${creating?groupField():''}
    <label>${creating?'选择书签（可稍后添加）':'从书签库选择'}
      <input type="search" autocomplete="off" placeholder="搜索标题、域名、分类或标签" maxlength="500" id="pickSearch">
    </label>
    <div class="pick-results" id="pickResults"></div>
    <div class="pick-tools"><span id="pickCount">已选 0 条</span><div class="fill"></div>
      <button type="button" id="pickPrev" title="上一页">${ico('left')}</button>
      <span id="pickPage"></span><button type="button" id="pickNext" title="下一页">${ico('right')}</button>
    </div></div>`;
  modal(creating?'新建常用分组':'添加到「'+group+'」',fields,creating?'创建分组':'添加书签',f=>{
    const keys=[...chosen];
    if(!creating&&!keys.length)throw Error('请选择要添加的书签');
    return creating?changeGroup('create',{name:f.get('name').trim(),keys}):changeGroup('add',{group,keys});
  });
  const search=$('#pickSearch'),results=$('#pickResults'),prev=$('#pickPrev'),next=$('#pickNext');
  let current=0,serial=0,timer;
  async function load(page){
    const ticket=++serial;
    const data=await request('query',{view:'all',sort:'popular',q:search.value.trim(),page,excludeGroup:group});
    if(ticket!==serial||!results.isConnected)return;
    current=data.page;
    results.innerHTML=data.items.map(({key,folder,item,iconHost})=>{
      const src=data.icons[iconHost];
      const pic=src?`<img src="${h(src)}" alt="">`:ico('globe');
      return `<label class="pick-row" title="${h(item.title+'\n'+item.url+'\n'+folder)}">
        <input type="checkbox" value="${h(key)}" ${chosen.has(key)?'checked':''}>${pic}
        <span class="pick-label"><span class="clip">${h(item.title)}</span>
          <small class="clip">${h(iconHost||item.url)} · ${folderLabel(folder)}</small></span></label>`;
    }).join('')||`<p>${search.value?'没有匹配的书签':group?'没有可添加的其他书签':'书签库为空，可以先创建分组。'}</p>`;
    results.scrollTop=0;
    const pages=Math.max(1,Math.ceil(data.total/data.size));
    prev.disabled=!current;next.disabled=current+1>=pages;
    $('#pickPage').textContent=`${current+1} / ${pages}`;
  }
  results.onchange=e=>{
    const box=e.target;
    if(box.checked)chosen.add(box.value);else chosen.delete(box.value);
    $('#pickCount').textContent='已选 '+chosen.size+' 条';
  };
  prev.onclick=()=>load(current-1).catch(fail);
  next.onclick=()=>load(current+1).catch(fail);
  search.oninput=()=>{serial++;clearTimeout(timer);timer=setTimeout(()=>load(0).catch(fail),120)};
  search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
  load(0).catch(fail);
}
