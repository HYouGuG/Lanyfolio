'use strict';
const groupPages=new Map();
let groupSearch='',sections=[];
function resetGroups(){
  groupPages.clear();groupSearch='';sections=[];
}
function groupQuery(){
  const search=input.value.trim();
  if(search!==groupSearch){
    groupSearch=search;groupPages.clear();
  }
  return {groupPages:Object.fromEntries(groupPages)};
}
function groupOptions(current){
  return lib.groups.map(name=>`<option value="${h(name)}" ${name===current?'selected':''}>${h(name)}</option>`).join('');
}
const tileSizes=new Map([['small','小 · 1×1'],['medium','中 · 2×2'],['wide','宽 · 4×2'],['large','大 · 4×4']]);
function tileMenu(row,anchor){
  if(!sections.some(g=>g.name===row.group&&g.tiles))return [];
  return [[tr('调整磁贴大小'),'grid',()=>popup([...tileSizes].map(([size,label])=>[
    tr(label),size===(row.tileSize||'medium')?'check':'grid',
    ()=>changeGroup('resize',{group:row.group,key:row.key,size})
  ]),anchor)]];
}
function bookmarkTile(row,i){
  const size=tileSizes.has(row.tileSize)?row.tileSize:'medium';
  const cell=Number.isInteger(row.cell)?' data-cell="'+row.cell+'"':'';
  const label=h(row.item.title||tr('未命名书签'));
  return `<article tabindex="0" role="button" aria-label="${label}" title="${label}" class="card bookmark-tile tile-${size}" data-index="${i}" draggable="true"${cell}${folderStyle(row.folder)}>${iconTile(row.iconHost)}</article>`;
}
function groupField(name='',tiles=false){
  return `<label>${tr('分组名称')}<input name="name" value="${h(name)}" maxlength="48" required autocomplete="off" placeholder="${tr('例如，每日必看、工作台、设计灵感')}"></label>
    <label class="group-type">${tr('分组类型')}<select name="type"><option value="list">${tr('列表')}</option><option value="tiles" ${tiles?'selected':''}>${tr('磁贴 · 仅图标')}</option></select></label>`;
}
function groupPanel(g){
  const pages=Math.ceil(g.count/g.size);
  const paging=pages>1?`<div class="group-pages">
    <button title="${tr('上一页')}" data-group-act="prev" ${g.page?'':'disabled'}>${ico('left')}</button>${g.page+1} / ${pages}
    <button title="${tr('下一页')}" data-group-act="next" ${g.page+1<pages?'':'disabled'}>${ico('right')}</button></div>`:'';
  const members=rows.slice(g.start,g.end).map((row,i)=>(g.tiles?bookmarkTile:card)(row,g.start+i)).join('');
  const prompt=`<button class="group-prompt" data-group-act="pick">${ico('plus')}${tr('从书签库添加')}</button>`;
  return `<section class="group-panel" data-group="${h(g.name)}">
    <div class="group-head">
      <div class="group-handle" title="${groupSearch?tr('清空搜索后可拖动分组'):tr('拖动分组到其他位置')}">
        <span class="grip-dots" aria-hidden="true"></span>
        <span class="group-symbol" style="${color(g.name)}">${ico(g.tiles?'grid':'layers')}</span>
        <span class="clip">${h(g.name)}</span><span class="group-count">${g.count}</span>
      </div>
      <button class="icon" data-group-act="pick" title="${tr('添加已有书签')}">${ico('plus')}</button>
      <button class="icon" data-group-act="menu" title="${tr('管理分组')}">${ico('dots')}</button>
    </div>
    <div id="members-${g.index}">
      <div class="group-list compact">${members&&g.tiles?'<div class="tile-matrix">'+members+'</div>':members||prompt}</div>${paging}
    </div>
  </section>`;
}
function renderGroups(groups){
  sections=groups;
  $('#batch').hidden=true;
  $('#total').textContent=sections.length;
  $('#pager').textContent=tr('{0} 个分组',sections.length)+' · '+tr('{0} 条书签',total);
  $('[data-group-act=create]').disabled=!!lib.groupError;
  if(sections.length){
    const offsets=new Map($$('.group-panel').map(el=>[el.dataset.group,el.querySelector('.group-list').scrollTop]));
    content.innerHTML='<div class="group-grid"></div>';
    const board=content.firstElementChild;
    board.innerHTML=sections.map(groupPanel).join('');
    for(const el of board.querySelectorAll('[data-cell]')){
      const p=Number(el.dataset.cell);
      el.style.gridColumnStart=String(p%6+1);
      el.style.gridRowStart=String(Math.floor(p/6)+1);
    }
    arrangeGroups(board);
    groupObserver=new ResizeObserver(()=>{if(board.isConnected&&!tileDrag)arrangeGroups(board)});
    groupObserver.observe(board);
    for(const el of $$('.group-panel')){
      el.querySelector('.group-list').scrollTop=offsets.get(el.dataset.group)||0;
    }
    return;
  }
  const title=lib.groupError?tr('暂时无法读取常用分组'):groupSearch?tr('没有匹配的常用分组或书签'):tr('把常用书签放在一起');
  const hint=lib.groupError|| (groupSearch?tr('请尝试其他关键词。'):tr('从不同文件夹挑选书签，拖动组标题调整位置。原书签会留在原处。'));
  const action=lib.groupError?'':groupSearch?button('clear',tr('清除搜索'),'x','primary'):
    `<button class="primary" data-group-act="create">${ico('plus')}${tr('新建常用分组')}</button>`;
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
    message=result.added?tr('已向「{1}」添加 {0} 条书签',result.added,name):
      action==='create'?tr('已创建「{0}」',name):tr('所选书签已在这个分组中');
  }
  if(['first','detach','rename','remove'].includes(action))groupPages.delete(params.group);
  sidebar();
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
  return changeGroup(action,{group:row.group,key:row.key},action==='first'?tr('已移至组顶'):tr('已移出分组，原书签已保留'));
}
function groupMenu(name,anchor){
  const items=[
    [tr('添加已有书签'),'plus',()=>pickBookmarks(name)],
    [tr('新建书签到本组'),'book',()=>editor(null,null,name)],
    [tr('编辑分组'),'edit',()=>renameGroup(name)]
  ];
  if(!groupSearch){
    if(sections.some(g=>g.name===name&&g.tiles)){
      items.push([tr('恢复紧凑排列'),'compact',()=>modal(tr('恢复紧凑排列'),`<p>${tr('清除本组的自定义空位，按照书签顺序重新排列。磁贴大小不变。')}</p>`,tr('重新排列'),()=>changeGroup('compactTiles',{group:name}))]);
    }
    const col=$$('.group-panel').find(p=>p.dataset.group===name)?.parentElement;
    const i=col?[...col.children].findIndex(p=>p.dataset.group===name):-1;
    if(i>0)items.push([tr('向上移动'),'up',()=>saveTile(name,col,i-1)]);
    if(col&&i>=0&&i<col.children.length-1)items.push([tr('向下移动'),'lower',()=>saveTile(name,col,i+1)]);
  }
  items.push([tr('删除分组'),'trash',()=>modal(tr('删除常用分组'),`<p>${tr('将删除「{0}」分组。组内的书签和其他分组都会保留。',h(name))}</p>`,
    tr('删除分组'),()=>changeGroup('remove',{group:name},tr('已删除分组，原书签已保留')),true)]);
  popup(items,anchor);
}
function renameGroup(group){
  modal(tr('编辑常用分组'),`<div class="form">${groupField(group,sections.find(g=>g.name===group)?.tiles)}</div>`,tr('保存'),f=>
    changeGroup('rename',{group,tiles:f.get('type')==='tiles',name:f.get('name').trim()}));
}
async function groupAction(el){
  const action=el.dataset.groupAct;
  const group=el.closest('[data-group]')?.dataset.group||'';
  const section=sections.find(g=>g.name===group);
  if(action==='create')return pickBookmarks();
  if(!section)return;
  if(action==='pick')return pickBookmarks(group);
  if(action==='menu')return groupMenu(group,el);
  if(action==='next'||action==='prev'){
    groupPages.set(group,section.page+(action==='next'?1:-1));
    el.closest('[data-group]').querySelector('.group-list').scrollTop=0;
    await query(true);
  }
}

// This dialog also works from the regular bookmark menu and multi-select bar.
function assignGroup(keys){
  if(lib.groupError)throw Error(lib.groupError);
  const existing=lib.groups.length>0;
  const select=existing?`<label>${tr('选择分组')}<select name="group">${groupOptions()}<option value="">${tr('＋ 新建常用分组')}</option></select></label>`:'';
  modal(existing?tr('加入常用分组'):tr('新建常用分组'),
    `<p>${tr('已选 {0} 条书签，加入分组后仍保留原分类。',keys.length)}</p><div class="form">${select}${groupField()}</div>`,
    tr('加入分组'),f=>{
      const group=f.get('group');
      return group?changeGroup('add',{group,keys}):changeGroup('create',{tiles:f.get('type')==='tiles',name:f.get('name').trim(),keys});
    });
  if(existing){
    const select=$('#dialog select'),name=$('#dialog [name=name]');
    select.onchange=()=>{
      name.disabled=name.parentElement.hidden=!!select.value;
      $('#dialog .group-type').hidden=!!select.value;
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
    <label>${creating?tr('选择书签（可稍后添加）'):tr('从书签库选择')}
      <input type="search" autocomplete="off" placeholder="${tr('搜索标题、域名、分类或标签')}" maxlength="500" id="pickSearch">
    </label>
    <div class="pick-results" id="pickResults"></div>
    <div class="pick-tools"><span id="pickCount">${tr('已选 {0} 条',0)}</span><div class="fill"></div>
      <button type="button" id="pickPrev" title="${tr('上一页')}">${ico('left')}</button>
      <span id="pickPage"></span><button type="button" id="pickNext" title="${tr('下一页')}">${ico('right')}</button>
    </div></div>`;
  modal(creating?tr('新建常用分组'):tr('添加到「{0}」',group),fields,creating?tr('创建分组'):tr('添加书签'),f=>{
    const keys=[...chosen];
    if(!creating&&!keys.length)throw Error(tr('请选择要添加的书签'));
    return creating?changeGroup('create',{tiles:f.get('type')==='tiles',name:f.get('name').trim(),keys}):changeGroup('add',{group,keys});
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
    }).join('')||`<p>${search.value?tr('没有匹配的书签'):group?tr('没有可添加的其他书签'):tr('书签库为空，可以先创建分组。')}</p>`;
    results.scrollTop=0;
    const pages=Math.max(1,Math.ceil(data.total/data.size));
    prev.disabled=!current;next.disabled=current+1>=pages;
    $('#pickPage').textContent=`${current+1} / ${pages}`;
  }
  results.onchange=e=>{
    const box=e.target;
    if(box.checked)chosen.add(box.value);else chosen.delete(box.value);
    $('#pickCount').textContent=tr('已选 {0} 条',chosen.size);
  };
  prev.onclick=()=>load(current-1).catch(fail);
  next.onclick=()=>load(current+1).catch(fail);
  search.oninput=()=>{serial++;clearTimeout(timer);timer=setTimeout(()=>load(0).catch(fail),120)};
  search.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};
  load(0).catch(fail);
}

// Each column stacks independently. A narrow window temporarily wraps saved
// column positions without writing a new layout.
let groupObserver=null,tileDrag=null;
function tileColumns(groups,count,filtered=false){
  const columns=Array.from({length:count},()=>[]),heights=Array(count).fill(0);
  for(const g of groups){
    const col=!filtered&&Number.isInteger(g.column)?g.column%count:heights.indexOf(Math.min(...heights));
    columns[col].push(g.name);
    heights[col]+=60+Math.min(9,Math.max(1,g.count))*49;
  }
  return columns;
}
function arrangeGroups(board){
  const n=Math.max(1,Math.floor((board.clientWidth+11)/276));
  if(+board.dataset.cols===n)return;
  board.dataset.cols=n;
  board.style.gridTemplateColumns=`repeat(${n},minmax(0,1fr))`;
  const panels=new Map([...board.querySelectorAll('.group-panel')].map(el=>[el.dataset.group,el]));
  const columns=tileColumns(sections,n,!!groupSearch).map(names=>{
    const col=document.createElement('div');
    col.className='tile-column';
    for(const name of names)col.append(panels.get(name));
    return col;
  });
  board.replaceChildren(...columns);
}
function tileLayout(columns,name,column,index){
  const next=columns.map(col=>col.filter(n=>n!==name));
  next[column].splice(index,0,name);
  const layout=[];
  for(let i=0;i<Math.max(...next.map(col=>col.length));i++){
    next.forEach((col,column)=>{if(i<col.length)layout.push({name:col[i],column})});
  }
  return layout;
}
function saveTile(name,col,index){
  const cols=[...col.parentElement.children];
  const columns=cols.map(c=>[...c.children].map(p=>p.dataset.group));
  const layout=tileLayout(columns,name,cols.indexOf(col),index);
  return changeGroup('layout',{layout});
}
function setupGroupBoard(){
  const marker=document.createElement('div'),ghost=document.createElement('div');
  marker.id='tile-marker';ghost.id='tile-ghost';
  marker.hidden=ghost.hidden=true;
  document.body.append(marker,ghost);
  let frame;
  function locate(s){
    const r=content.getBoundingClientRect();
    if(s.x<r.left||s.x>r.right||s.y<r.top||s.y>r.bottom)return null;
    const cols=[...s.board.children];
    const col=cols.find(c=>s.x<=c.getBoundingClientRect().right+5)||cols.at(-1);
    const tiles=[...col.children].filter(p=>p!==s.panel);
    let index=tiles.findIndex(p=>{const b=p.getBoundingClientRect();return s.y<b.top+b.height/2});
    if(index<0)index=tiles.length;
    const bounds=col.getBoundingClientRect();
    const y=tiles[index]?tiles[index].getBoundingClientRect().top-5:
      tiles.length?tiles.at(-1).getBoundingClientRect().bottom+5:bounds.top+2;
    return {col,index,bounds,y};
  }
  function preview(){
    const s=tileDrag;
    if(!s?.active)return;
    if(!s.board.isConnected)return finish(false);
    const r=content.getBoundingClientRect();
    if(s.y<r.top+30)content.scrollTop-=7;
    if(s.y>r.bottom-30)content.scrollTop+=7;
    const hit=locate(s);
    marker.hidden=!hit;
    if(hit)Object.assign(marker.style,{top:Math.max(r.top,Math.min(hit.y,r.bottom-4))+'px',left:hit.bounds.left+'px',width:hit.bounds.width+'px'});
    Object.assign(ghost.style,{top:Math.min(innerHeight-46,s.y+12)+'px',left:Math.min(innerWidth-ghost.offsetWidth-6,s.x+12)+'px'});
    frame=requestAnimationFrame(preview);
  }
  function finish(commit){
    const s=tileDrag;if(!s)return;
    tileDrag=null;cancelAnimationFrame(frame);
    const hit=commit&&s.active&&s.board.isConnected&&!busy&&!groupSearch?locate(s):null;
    s.panel.classList.remove('moving-tile');s.board.classList.remove('placing');
    ghost.hidden=marker.hidden=true;
    if(s.handle.hasPointerCapture(s.id))s.handle.releasePointerCapture(s.id);
    if(hit)saveTile(s.panel.dataset.group,hit.col,hit.index).catch(fail);
    else if(s.board.isConnected)arrangeGroups(s.board);
  }
  content.addEventListener('pointerdown',e=>{
    const handle=e.target.closest('.group-head');
    if(!handle||e.target.closest('button')||e.button!==0||!e.isPrimary||groupSearch||busy||tileDrag)return;
    hide();
    tileDrag={handle,id:e.pointerId,panel:handle.closest('.group-panel'),board:handle.closest('.group-grid'),x:e.clientX,y:e.clientY};
    handle.setPointerCapture(e.pointerId);
  });
  content.addEventListener('pointermove',e=>{
    const s=tileDrag;if(!s||s.id!==e.pointerId)return;
    if(!s.active){
      if(Math.hypot(s.x-e.clientX,s.y-e.clientY)<5)return;
      s.active=true;s.panel.classList.add('moving-tile');s.board.classList.add('placing');
      ghost.textContent=s.panel.dataset.group;ghost.hidden=false;
      frame=requestAnimationFrame(preview);
    }
    s.x=e.clientX;s.y=e.clientY;
  });
  content.addEventListener('pointerup',e=>{
    if(tileDrag?.id!==e.pointerId)return;
    tileDrag.x=e.clientX;tileDrag.y=e.clientY;finish(true);
  });
  for(const type of ['pointercancel','lostpointercapture'])content.addEventListener(type,e=>{
    if(tileDrag?.id===e.pointerId)finish(false);
  });
  window.addEventListener('blur',()=>finish(false));
  window.addEventListener('keydown',e=>{
    if(tileDrag&&e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(false)}
  },true);
}

let cellDrag=null;
function tileSpan(size){
  return ({small:[1,1],wide:[4,2],large:[4,4]})[size]||[2,2];
}
function startCellDrag(tile,e,row){
  if(groupSearch||!tile.hasAttribute('data-cell'))return;
  const grid=tile.closest('.tile-matrix'),r=tile.getBoundingClientRect();
  const [w,h]=tileSpan(row.tileSize);
  const marker=document.createElement('div');
  marker.className='cell-marker';marker.hidden=true;
  const last=Math.max(...[...grid.children].map(el=>Math.floor(+el.dataset.cell/6)+tileSpan(rows[el.dataset.index].tileSize)[1]));
  cellDrag={grid,marker,w,h,last,dx:(e.clientX-r.left)/r.width,dy:(e.clientY-r.top)/r.height};
  grid.append(marker);grid.classList.add('placing');
}
function endCellDrag(){
  if(!cellDrag)return;
  cellDrag.grid.classList.remove('placing');
  cellDrag.marker.remove();cellDrag=null;
}
function validCell(row,x,y,others){
  const [w,h]=tileSpan(row.tileSize);
  if(x<0||y<0||x+w>6||y>=512)return false;
  return others.every(b=>{
    if(row===b)return true;
    const [bw,bh]=tileSpan(b.tileSize),bx=b.cell%6,by=Math.floor(b.cell/6);
    return x+w<=bx||bx+bw<=x||y+h<=by||by+bh<=y||
      (x===bx&&y===by&&w===bw&&h===bh);
  });
}
function cellTarget(e){
  const {grid,marker,w,h,last,dx,dy}=cellDrag;
  marker.hidden=true;
  if(!grid.contains(e.target))return;
  const r=grid.getBoundingClientRect(),step=(r.width+4)/6;
  const x=Math.max(0,Math.min(6-w,Math.round((e.clientX-r.left-dx*(w*step-4))/step)));
  const y=Math.max(0,Math.min(last+4-h,Math.round((e.clientY-r.top-dy*(h*step-4))/step)));
  const ok=validCell(groupDrag,x,y,rows.filter(b=>b.group===groupDrag.group));
  Object.assign(marker.style,{left:x*step+'px',top:y*step+'px',width:w*step-4+'px',height:h*step-4+'px'});
  marker.classList.toggle('invalid',!ok);
  marker.hidden=false;
  return ok?y*6+x:null;
}
