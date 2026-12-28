'use strict';

// One palette for every view. Build the complete tree before assigning colours
// so folding branches, filtering bookmarks and changing page do not change them.
const folderPalette=[
  '#008878','#3167db','#d07800','#893bd0','#d02a63','#0086bb',
  '#51901a','#5049bd','#da4822','#b731a2','#978006','#40697a'
];
const collapsed=new Set();
let tree={roots:[],nodes:new Map()},shownLibrary=null,directOnly=false;

function nameSeed(path){
  let n=0;
  for(const c of path)n=(n*31+c.codePointAt(0))>>>0;
  return n;
}
function folderTree(folders,order=[]){
  const nodes=new Map(),roots=[];
  for(const [dir,count] of Object.entries(folders)){
    const cut=dir.lastIndexOf('/');
    nodes.set(dir,{dir,count,name:dir.slice(cut+1),parent:cut===-1?'':dir.slice(0,cut),children:[]});
  }
  for(const node of nodes.values()){
    (nodes.get(node.parent)?.children||roots).push(node);
  }
  const ranks=new Map(order.map((path,i)=>[path,i]));
  function paint(siblings,parent=-1,grandparent=-1){

    const used=new Set();
    let previous=parent;
    for(const node of siblings){
      // Folder totals already include descendants. Subtract direct children once.
      node.direct=node.count-node.children.reduce((sum,c)=>sum+c.count,0);
      const profile=/^Edge · 用户配置 ([1-9]\d{0,5})$/.exec(node.dir);
      const seed=profile?Number(profile[1])-1:nameSeed(node.dir);
      const count=folderPalette.length;
      let index=seed%count;
      if(used.size>=count-(parent>=0?1:0)-(grandparent>=0?1:0))used.clear();
      // Space neighbouring rows and their parent apart in the palette.
      const gap=(i,j)=>{
        if(j<0)return 255;
        const rgb=x=>folderPalette[x].slice(1).match(/../g).map(v=>parseInt(v,16));
        const a=rgb(i),b=rgb(j);
        return Math.hypot(...a.map((v,k)=>v-b[k]));
      };
      let best=-1;
      for(let k=0;k<count;k++){
        const i=(seed+k)%count;
        if(used.has(i)||i===parent||i===grandparent)continue;
        const score=profile?1:Math.min(gap(i,parent),gap(i,previous),gap(i,grandparent)*1.25);
        if(score>best){best=score;index=i}
        if(profile||best>155)break;
      }
      previous=index;
      node.tone=folderPalette[index];
      used.add(index);
      paint(node.children,index,parent);
    }
    // Apply display order only after assigning colours.
    if(ranks.size)siblings.sort((a,b)=>(ranks.get(a.dir)??Infinity)-(ranks.get(b.dir)??Infinity));
  }
  paint(roots);
  return {roots,nodes};
}
function setFolders(library){
  tree=folderTree(library.folders,library.folderOrder);
  if(directOnly&&!tree.nodes.get(folder)?.children.length)directOnly=false;
  if(shownLibrary!==library.root){
    shownLibrary=library.root;
    collapsed.clear();
    for(const {dir} of tree.roots)if(dir.startsWith('Edge · '))collapsed.add(dir);
  }else{
    for(const dir of collapsed)if(!tree.nodes.has(dir))collapsed.delete(dir);
  }
}
function expandPath(dir){
  while(dir){
    collapsed.delete(dir);
    dir=dir.includes('/')?dir.slice(0,dir.lastIndexOf('/')):'';
  }
}
function folderStyle(dir){
  const tone=tree.nodes.get(dir)?.tone;
  return tone?` style="--folder-tone:${tone}"`:'';
}
function folderBranch(node,current){
  const {dir,name,count,children}=node;
  const branch=children.length>0,open=branch&&!collapsed.has(dir);
  const here=current===dir&&directOnly;
  const active=current===dir&&!directOnly,ancestor=here||current.startsWith(dir+'/');
  const direct=open?`<div class="tree-node">
    <button class="tree-row direct-row${here?' current':''}" data-direct="${h(dir)}"
      title="${tr('只看「{0}」中直接保存的书签，不含子文件夹',h(name))}" ${here?'aria-current="page"':''}>
      <span class="tree-toggle blank"></span>${ico('book')}<span class="clip">${tr('本级书签')}</span>
      <span class="num">${node.direct}</span>
    </button></div>`:'';
  const trigger=branch?`<span class="tree-toggle" title="${open?tr('折叠'):tr('展开')}">${ico(open?'down':'right')}</span>`:'';
  return `<div class="tree-node${ancestor?' ancestor':''}"${folderStyle(dir)}>
    <button class="tree-row${active?' current':''}" data-folder="${h(dir)}" title="${h(dir)} · ${tr('拖动排序或移入其他分类')}"
      ${branch?`aria-expanded="${open}"`:''} ${active?'aria-current="page"':''}>
      <span class="grip-dots" aria-hidden="true"></span>${ico(open?'folderOpen':'folder')}<span class="clip">${h(name)}</span>
      ${trigger}<span class="num">${count}</span><span class="more" title="${tr('管理分类')}">•••</span>
    </button>
    ${open?`<div class="tree-children" style="--branch-tone:${node.tone}">${direct}${children.map(c=>folderBranch(c,current)).join('')}</div>`:''}
  </div>`;
}
function drawFolders(){
  const box=$('#folders'),fold=$('#foldFolders');
  const y=box.scrollTop,x=box.scrollLeft;
  const parents=tree.roots.filter(n=>n.children.length);
  const close=parents.some(n=>!collapsed.has(n.dir));
  fold.hidden=!parents.length;
  fold.title=close?tr('折叠全部分类'):tr('展开全部分类');
  fold.innerHTML=ico(close?'fold':'unfold');
  fold.dataset.close=String(close);
  box.innerHTML=tree.roots.map(node=>folderBranch(node,view==='folder'?folder:'')).join('')||
    `<div class="hint">${tr('点 ＋ 创建第一个分类')}</div>`;
  box.scrollTop=y;box.scrollLeft=x;
}
function foldFolders(close){
  collapsed.clear();
  if(close)for(const node of tree.nodes.values())if(node.children.length)collapsed.add(node.dir);
  drawFolders();
  if(!close)$('#folders .current')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function goFolder(dir,only=false){
  expandPath(dir);
  const task=go('folder',dir,only);
  $('#folders .current')?.scrollIntoView({block:'nearest',inline:'nearest'});
  return task;
}
function pathParts(dir){
  let path='';
  return dir.split('/').map(name=>{
    path=path?path+'/'+name:name;
    return {name,path};
  });
}
function showHeading(title){
  const heading=$('#viewTitle');
  heading.title=directOnly?title+' / '+tr('本级书签'):title;
  heading.classList.toggle('folder-path',view==='folder');
  if(view!=='folder'){heading.textContent=title;return}
  const parts=pathParts(title);
  if(directOnly)parts.push({name:tr('本级书签'),path:title});
  const last=parts.length-1;
  const crumbs=parts.map(({name,path},i)=>{
    const label=i===0&&last>0?name.replace(/^Edge · 用户配置 /,tr('配置')+' '):name;
    const text=ico(directOnly&&i===last?'book':'folder')+`<span class="clip">${h(label)}</span>`;
    if(i===last)return `<span class="crumb leaf"${folderStyle(path)}>${text}</span>`;
    return `<button class="crumb" data-crumb="${h(path)}" title="${tr('转到 {0}',h(path))}"${folderStyle(path)}>${text}</button>`;
  });
  const divider=ico('right');
  heading.innerHTML=crumbs.join(divider);
  // Keep the leaf readable in a narrow window. The menu still exposes all
  // ancestors, including branches deeper than the available sidebar width.
  const clipped=()=>{
    const leaf=heading.querySelector('.leaf .clip');
    return heading.scrollWidth>heading.clientWidth+1||leaf.scrollWidth>leaf.clientWidth+1;
  };
  if(last>0&&clipped()){
    const menu=`<button class="crumb" data-act="pathMenu" title="${tr('上级分类')}">${ico('dots')}</button>`;
    if(last>1)heading.innerHTML=[menu,...crumbs.slice(-2)].join(divider);
    if(last===1||clipped())heading.innerHTML=menu+divider+crumbs[last];
  }
}

function folderPlan(source,target,fraction){
  const src=tree.nodes.get(source),dest=tree.nodes.get(target);
  if(!src||(!dest&&target)||source===target||target.startsWith(source+'/'))return null;
  const position=!target?'inside':fraction<.28?'before':fraction>.72?'after':'inside';
  const parent=position==='inside'?target:dest.parent;
  const moving=src.parent!==parent;
  if(!moving&&position==='inside')return null;
  if(!moving){
    const siblings=tree.nodes.get(parent)?.children||tree.roots;
    if(siblings.indexOf(src)===siblings.indexOf(dest)+(position==='before'?-1:1))return null;
  }
  return {source,target,position,parent,moving,path:(parent?parent+'/':'')+src.name};
}

function dropFolder(plan){
  const {source,target,position,parent,moving,path}=plan;
  const root=lib.root;
  const apply=()=>wait(moving?tr('正在移动文件夹及其内容…'):tr('正在保存分类顺序…'),async()=>{
    const dest=await request('placeFolder',{root,folder:source,target,position,confirmed:moving});
    if(moving){
      const remap=p=>p===source||p.startsWith(source+'/')?dest+p.slice(source.length):p;
      folder=remap(folder);
      for(const p of [...collapsed])if(remap(p)!==p){collapsed.delete(p);collapsed.add(remap(p))}
      expandPath(parent);
      selected.clear();multi=false;
    }
    await reload(true);
    const row=$$('#folders [data-folder]').find(el=>el.dataset.folder===dest);
    row?.scrollIntoView({block:'nearest',inline:'nearest'});
    toast(moving?tr('已移动到 {0}',dest):tr('已保存分类顺序'));
  });
  if(!moving)return apply();
  if(tree.nodes.has(path))return toast(tr('目标已有同名分类，未移动'));
  const count=tree.nodes.get(source).count;
  modal(tr('确认移动文件夹？'),`<section class="block folder-confirm">
    <small>${tr('当前位置')}</small><p>${h(source)}</p>
    <small>${tr('移动后的位置')}</small><p>${h(path)}</p>
    </section><p>${tr('将移动磁盘上的整个文件夹，包括 {0} 条书签、子文件夹及其他文件。内容较多时可能需要一些时间。',count)}</p>`,
    tr('确认移动'),()=>{closeDialog();return apply()});
  dialog.querySelector('.actions [data-act=close]').focus();
}

function setupFolderDrag(){
  const box=$('#folders');
  let drag=null,marker=null,frame=0,skipClick=false;
  const hint=document.createElement('div');
  hint.id='folder-drag-hint';hint.hidden=true;document.body.append(hint);
  function clearMarker(){
    if(marker)delete marker.dataset.place;
    marker=null;
  }
  function locate(){
    const {x,y,source}=drag;
    let row=document.elementFromPoint(x,y)?.closest('#folders [data-folder],#folderNav [data-view=all]');
    // Accept the narrow gap between adjacent cards, too.
    if(!row&&document.elementFromPoint(x,y)===box){
      for(const dy of [-5,5]){
        row=document.elementFromPoint(x,y+dy)?.closest('#folders [data-folder]');
        if(row)break;
      }
    }
    let plan=null;
    if(row){
      const rect=row.getBoundingClientRect();
      plan=folderPlan(source,row.dataset.folder||'',(y-rect.top)/rect.height);
    }
    if(row!==marker||!plan)clearMarker();
    if(plan){
      marker=row;marker.dataset.place=plan.position;
    }
    return plan;
  }
  function track(){
    if(!drag?.active)return;
    const {x,y}=drag,rect=box.getBoundingClientRect();
    if(x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom){
      const step=y<rect.top+26?-6:y>rect.bottom-26?6:0;
      if(step)box.scrollTop+=step;
    }
    const plan=locate();
    const label=!plan?tr('移到分类边缘排序或中间移入'):plan.moving?tr('移动至 {0} · 需确认',plan.parent||tr('顶层')):
      (plan.position==='before'?tr('排在前面'):tr('排在后面'));
    if(hint.textContent!==label)hint.textContent=label;
    hint.style.left=Math.min(x+16,innerWidth-hint.offsetWidth-6)+'px';
    hint.style.top=Math.min(y+14,innerHeight-hint.offsetHeight-6)+'px';
    frame=requestAnimationFrame(track);
  }
  function finish(commit){
    if(!drag)return;
    const plan=commit&&drag.active&&!busy&&!dialog.open&&drag.tree===tree?locate():null;
    const {row,id,active}=drag;drag=null;
    cancelAnimationFrame(frame);clearMarker();hint.hidden=true;
    row.classList.remove('drag-source');document.body.classList.remove('moving-folder');
    if(row.hasPointerCapture(id))row.releasePointerCapture(id);
    if(active){skipClick=true;setTimeout(()=>skipClick=false,0)}
    if(plan)dropFolder(plan);
  }
  box.addEventListener('pointerdown',e=>{
    const row=e.target.closest('[data-folder]');
    if(!row||drag||e.button!==0||!e.isPrimary||busy||dialog.open||e.target.closest('.more,.tree-toggle:not(.blank)'))return;
    drag={row,source:row.dataset.folder,id:e.pointerId,x:e.clientX,y:e.clientY,tree};
  });
  window.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(!(e.buttons&1)||drag.tree!==tree||!drag.row.isConnected)return finish(false);
    if(!drag.active){
      if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6)return;
      hide();drag.active=true;drag.row.setPointerCapture(drag.id);
      drag.row.classList.add('drag-source');document.body.classList.add('moving-folder');
      hint.hidden=false;frame=requestAnimationFrame(track);
    }
    drag.x=e.clientX;drag.y=e.clientY;
  });
  window.addEventListener('pointerup',e=>{
    if(drag?.id!==e.pointerId)return;
    drag.x=e.clientX;drag.y=e.clientY;finish(true);
  });
  window.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)finish(false)});
  window.addEventListener('blur',()=>finish(false));
  window.addEventListener('keydown',e=>{
    if(drag?.active&&e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(false)}
  },true);
  window.addEventListener('click',e=>{
    if(skipClick&&!dialog.contains(e.target)){e.preventDefault();e.stopPropagation()}
  },true);
}
