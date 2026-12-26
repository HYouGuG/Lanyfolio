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
function folderTree(folders){
  const nodes=new Map(),roots=[];
  for(const [dir,count] of Object.entries(folders)){
    const cut=dir.lastIndexOf('/');
    nodes.set(dir,{dir,count,name:dir.slice(cut+1),parent:cut===-1?'':dir.slice(0,cut),children:[]});
  }
  for(const node of nodes.values()){
    (nodes.get(node.parent)?.children||roots).push(node);
  }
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
  }
  paint(roots);
  return {roots,nodes};
}
function setFolders(library){
  tree=folderTree(library.folders);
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
      title="只看「${h(name)}」中直接保存的书签，不含子文件夹" ${here?'aria-current="page"':''}>
      <span class="tree-toggle blank"></span>${ico('book')}<span class="clip">本级书签</span>
      <span class="num">${node.direct}</span>
    </button></div>`:'';
  const trigger=branch?`<span class="tree-toggle" title="${open?'折叠':'展开'}">${ico(open?'down':'right')}</span>`:'<span class="tree-toggle blank"></span>';
  return `<div class="tree-node${ancestor?' ancestor':''}"${folderStyle(dir)}>
    <button class="tree-row${active?' current':''}" data-folder="${h(dir)}" title="${h(dir)}"
      ${branch?`aria-expanded="${open}"`:''} ${active?'aria-current="page"':''}>
      ${trigger}${ico(open?'folderOpen':'folder')}<span class="clip">${h(name)}</span>
      <span class="num">${count}</span><span class="more" title="管理分类">•••</span>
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
  fold.title=close?'折叠全部分类':'展开全部分类';
  fold.innerHTML=ico(close?'fold':'unfold');
  fold.dataset.close=String(close);
  box.innerHTML=tree.roots.map(node=>folderBranch(node,view==='folder'?folder:'')).join('')||
    '<div class="hint">点 ＋ 创建第一个分类</div>';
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
  heading.title=directOnly?title+' / 本级书签':title;
  heading.classList.toggle('folder-path',view==='folder');
  if(view!=='folder'){heading.textContent=title;return}
  const parts=pathParts(title);
  if(directOnly)parts.push({name:'本级书签',path:title});
  const last=parts.length-1;
  const crumbs=parts.map(({name,path},i)=>{
    const label=i===0&&last>0?name.replace(/^Edge · 用户配置 /,'配置 '):name;
    const text=ico(directOnly&&i===last?'book':'folder')+`<span class="clip">${h(label)}</span>`;
    if(i===last)return `<span class="crumb leaf"${folderStyle(path)}>${text}</span>`;
    return `<button class="crumb" data-crumb="${h(path)}" title="转到 ${h(path)}"${folderStyle(path)}>${text}</button>`;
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
    const menu=`<button class="crumb" data-act="pathMenu" title="上级分类">${ico('dots')}</button>`;
    if(last>1)heading.innerHTML=[menu,...crumbs.slice(-2)].join(divider);
    if(last===1||clipped())heading.innerHTML=menu+divider+crumbs[last];
  }
}
