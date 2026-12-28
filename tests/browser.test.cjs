const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const english = require('../ui/en.json');
const i18n = 'const english='+JSON.stringify(english)+';\n'+fs.readFileSync(path.join(__dirname,'../ui/i18n.js'),'utf8')+'\n';
const popup = fs.readFileSync(path.join(__dirname, '../extension/popup.js'), 'utf8');
test('Tour chooses a language before rendering, remembers explicit choices and works without storage',()=>{
  const code=fs.readFileSync(path.join(__dirname,'../docs/locale.js'),'utf8');
  const visit=(language,search='',pref,lang='zh-CN',hash='#groups')=>{
    let next;
    const localStorage={getItem(){if(pref===false)throw Error('disabled');return pref},setItem(k,v){if(pref===false)throw Error('disabled');pref=v}};
    vm.runInNewContext(code,{URL,URLSearchParams,document:{documentElement:{lang}},navigator:{language},localStorage,
      location:{search,href:'https://example.org/Project/',hash,replace:url=>next=String(url)}});
    return [next,pref];
  };
  const en='https://example.org/Project/en.html';
  assert.deepEqual(visit('en-US'),[en+'#groups',undefined]);
  assert.deepEqual(visit('fr', '',false),[en+'#groups',false]);
  assert.deepEqual(visit('zh-Hant'),[undefined,undefined]);
  assert.deepEqual(visit('zh-CN','','en'),[en+'#groups','en']);
  assert.deepEqual(visit('en','?lang=zh-CN','en'),[undefined,'zh-CN']);
  assert.deepEqual(visit('zh-CN','?lang=en',undefined,'en'),[undefined,'en']);
  assert.deepEqual(visit('en','','en','zh-CN','#11-tiles'),[en+'#groups','en']);
});

test('Both tour pages ship their previews, section links and published Chrome listing',()=>{
  const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
  const version=read('Cargo.toml').match(/^version = "([^"]+)"/m)[1];
  const store=read('src/desktop.rs').match(/https:\/\/chromewebstore\.google\.com\/detail\/([a-p]{32})/);
  assert.ok(read('src/native.rs').includes('chrome-extension://'+store[1]+'/'));
  for(const file of ['index.html','en.html']){
    const html=read('docs/'+file);
    assert.ok(html.includes('v'+version));
    assert.ok(html.includes(store[0]));
    assert.equal([...html.matchAll(/data-file=/g)].length,5);
    for(const [,src] of html.matchAll(/(?:src|href|data-file)="([^"]+)"/g)){
      if(src.startsWith('#'))assert.ok(html.includes('id="'+src.slice(1)+'"'),src);
      else if(!src.startsWith('https://'))assert.ok(fs.existsSync(path.join(__dirname,'../docs',src.split('?')[0])),src);
    }
  }
});

const app = fs.readFileSync(path.join(__dirname, '../ui/app.js'), 'utf8');
const groups = fs.readFileSync(path.join(__dirname, '../ui/groups.js'), 'utf8');
const folders = fs.readFileSync(path.join(__dirname, '../ui/folders.js'), 'utf8');
const display = fs.readFileSync(path.join(__dirname, '../ui/display.js'), 'utf8');
test('Browser picker pages show each installed browser once without dropping the last item',()=>{
  const page=vm.runInNewContext(display+'\nbrowserPage');
  assert.equal(page(204,4,0).pages,1);
  assert.equal(page(204,5,0).pages,1);
  for(const width of [175,190,225,320,800]){
    for(const total of [1,2,3,7,23]){
      const seen=[];
      const pages=page(width,total,0).pages;
      for(let i=0;i<pages;i++){
        const {start,end}=page(width,total,i);
        for(let n=start;n<Math.min(end,total);n++)seen.push(n);
      }
      assert.deepEqual(seen,Array.from({length:total},(_,i)=>i));
    }
  }
});
const url = 'https://example.org/a?x=1&b=%E4%BD%A0#test';
const title = '学习资料 & Test "a"';
function bookmarkHarness(lang="zh-CN"){
  const row={
    key:'资料/A.url',folder:'资料',domain:'example.org',iconHost:'www.example.org',
    item:{title:'A <示例>',url:'https://www.example.org/path',tags:['设计'],visits:1}
  };
  const state={
    URL,view:'all',mode:'compact',multi:false,selected:new Set(),sort:'new',
    rows:[row],iconTile:host=>'[icon '+host+']',ico:s=>'['+s+']',color:()=>'',input:{value:''}
  };
  const escape=app.slice(app.indexOf('const h ='),app.indexOf('const icons='));
  const cards=app.slice(app.indexOf('function shortDate('),app.indexOf('function render('));
  return {state,row,...vm.runInNewContext(i18n+'language='+JSON.stringify(lang)+';\n'+escape+cards+groups+folders+'\n({card,groupPanel,groupQuery,tileColumns,tileLayout,groupPages,setFolders,folderPlan,dropFolder,folderTree,folderBranch,folderStyle,pathParts,collapsed,expandPath,getTree:()=>tree})',state)};
}
test('The folder tree keeps nested branches and distinct sibling/ancestor colours, even when initially collapsed',()=>{
  const api=bookmarkHarness();
  const root='Edge · 用户配置 1', child=root+'/收藏夹栏', game=child+'/Game', deep=game+'/MCmod/教程';
  const dirs={[deep]:1,[game+'/MCmod']:2,[game]:4,[child+'/Work']:3,[child]:7,[root]:7,'Edge · 用户配置 2':0};
  api.setFolders({root:'demo',folders:dirs});
  const {roots,nodes}=api.getTree();
  const node=nodes.get(root);
  assert.equal(roots.length,2);
  assert.equal(node.children[0].dir,child);
  assert.notEqual(nodes.get(child).tone,node.tone);
  assert.notEqual(nodes.get(game).tone,nodes.get(child+'/Work').tone);
  assert.notEqual(nodes.get(game).tone,node.tone);
  const before=api.folderStyle(deep);
  assert.ok(before.includes(nodes.get(deep).tone));
  assert.doesNotMatch(api.folderBranch(node,deep),/MCmod/);
  api.expandPath(deep);
  const html=api.folderBranch(node,deep);
  assert.equal((html.match(/tree-children/g)||[]).length,4);
  assert.equal((html.match(/tree-node ancestor/g)||[]).length,4);
  assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
  assert.equal(api.pathParts(deep).at(-2).path,game+'/MCmod');
  assert.equal(api.folderStyle(deep),before);
  api.collapsed.add(game);
  assert.doesNotMatch(api.folderBranch(node,deep),/MCmod/);
  assert.equal(api.folderStyle(deep),before);
});
test('Direct bookmarks precede real children and do not double-subtract grandchildren',()=>{
  const api=bookmarkHarness();
  api.setFolders({root:'demo',folders:{A:319,'A/Game':25,'A/Game/MCmod':2,'A/Work':256}});
  const {nodes}=api.getTree();
  assert.equal(nodes.get('A').direct,38);
  assert.equal(nodes.get('A/Game').direct,23);
  const html=api.folderBranch(nodes.get('A'),'A');
  assert.ok(html.indexOf('data-direct="A"')<html.indexOf('data-folder="A/Game"'));
  assert.match(html,/本级书签<\/span>\s*<span class="num">38</);
  assert.doesNotMatch(html,/data-direct="A\/Work"/);
  assert.equal(nodes.size,4);
});
test('Direct folder tint follows cards across search, regular views and quick groups',()=>{
  const {state,row,card,setFolders,folderStyle}=bookmarkHarness();
  setFolders({root:'demo',folders:{'资料':1,'资料/示例':1,'其他':1}});
  const style=folderStyle('资料/示例');
  assert.match(style,/--folder-tone:#[0-9a-f]{6}/);
  assert.notEqual(style,folderStyle('资料'));
  for(const view of ['all','folder','recent','groups','trash']){
    state.view=view;
    for(const mode of ['list','compact','grid']){
      state.mode=mode;
      assert.ok(card({...row,folder:'资料/示例'},0).includes(style));
      assert.ok(!card({...row,folder:'其他'},1).includes(style));
      assert.doesNotMatch(card({...row,folder:''},2),/--folder-tone/);
    }
  }
});
test('Many siblings reuse the palette safely, nested names are escaped and matched by exact path',()=>{
  const {folderTree,folderBranch}=bookmarkHarness();
  const dirs={'Foo':1,'Foobar':2,'Foo/甲&乙':1};
  for(let i=0;i<80;i++)dirs['Foo/'+i]=1;
  const {nodes}=folderTree(dirs);
  assert.equal(nodes.get('Foo').children.length,81);
  assert.match(folderBranch(nodes.get('Foo'),''),/甲&amp;乙/);
  assert.doesNotMatch(folderBranch(nodes.get('Foo'),'Foobar'),/tree-node ancestor/);
  assert.ok([...nodes.values()].every(node=>/^#[0-9a-f]{6}$/.test(node.tone)));
});
test('Compact view retains icons, safe titles, highlighted domains and contextual actions',()=>{
  const {state,row,card}=bookmarkHarness();
  const compact=card(row,0);
  assert.match(compact,/\[icon www\.example\.org\]/);
  assert.match(compact,/A &lt;示例&gt;/);
  assert.match(compact,/<mark class="domain">example.org<\/mark>/);
  assert.doesNotMatch(compact,/data-act="star"|<article[^>]*title=/);
  assert.doesNotMatch(compact,/data-act="more"|data-act="updateIcon"/);
  assert.doesNotMatch(compact,/class="meta"|card-bottom/);
  state.multi=true;state.selected.add(row.key);
  assert.match(card(row,0),/class="box">✓/);
  state.multi=false;state.view='trash';
  assert.match(card(row,0),/data-act="restore"/);
  state.view='all';
  for(const mode of ['grid','list']){
    state.mode=mode;
    const other=card(row,0);
    assert.match(other,/class="meta"/);
    assert.match(other,/class="card-bottom"/);
    assert.match(other,/data-tag="设计"/);
  }
});
test('Quick panels escape custom names and keep group actions distinct from bookmark actions',()=>{
  const {state,groupPanel}=bookmarkHarness();
  state.mode='list';state.view='groups';
  const section={name:'<工作> "01"',index:2,expanded:true,count:31,size:30,start:0,end:1,page:0};
  const html=groupPanel(section);
  assert.match(html,/&lt;工作&gt; &quot;01&quot;/);
  assert.doesNotMatch(html,/aria-expanded|data-group-act="toggle"/);
  assert.match(html,/data-group-act="next"/);
  assert.match(html,/A &lt;示例&gt;/);
  assert.doesNotMatch(html,/card-bottom|data-act="star"/);
  assert.match(html,/group-handle/);
});
test('Search resets group pagination',()=>{
  const {state,groupQuery,groupPages}=bookmarkHarness();
  state.input.value='test';groupQuery();
  groupPages.set('常用',2);
  assert.equal(groupQuery().groupPages['常用'],2);
  state.input.value='';
  assert.equal(Object.keys(groupQuery().groupPages).length,0);
});
test('Independent tile stacks fill gaps, reorder and reflow without losing layout',()=>{
  const {tileLayout,tileColumns}=bookmarkHarness();
  const groups=[2,8,1,1].map((count,i)=>({name:String(i),count}));
  const cols=tileColumns(groups,3);
  assert.equal(JSON.stringify(cols),'[["0"],["1"],["2","3"]]');
  const slots=tileLayout(cols,'3',0,1);
  assert.equal(JSON.stringify(tileColumns(slots,3)),'[["0","3"],["1"],["2"]]');
  assert.equal(tileColumns(slots,1)[0].length,4);
  assert.equal(tileColumns(slots,3)[0].join(','),'0,3');
  assert.equal(tileColumns(tileLayout(tileColumns(slots,3),'3',0,0),3)[0].join(','),'3,0');
});
function iconHarness() {
  const calls = [], messages = [];
  const rows = ['one.org','one.org','two.org',null].map((iconHost,key)=>({key,iconHost}));
  const context = {
    rows,lib:{root:'test'},view:'all',queryId:0,
    content:{addEventListener(){},querySelectorAll(){return []}},
    $:()=>({setAttribute(){},querySelector(){return {}}}),
    toast:text=>messages.push(text),
    request:async (op,p)=>{
      calls.push([op,p.host]);
      if(p.host==='two.org')throw Error('offline');
      return 'updated';
    }
  };
  const block = app.slice(app.indexOf('let cachedIcons='),app.indexOf('function shortDate('));
  const api = vm.runInNewContext(i18n+block+
    "iconPng=async raw=>raw;autoIcons=true;cachedIcons={'one.org':null,'two.org':'old'};"+
    '({refreshIcons,loadNewIcon,updateIcon,cachedIcons})', context);
  return {calls,messages,context,...api};
}
test('One icon request per host, preserve previous icons after errors, skip trash',async()=>{
  const {calls,context,refreshIcons,cachedIcons,messages}=iconHarness();
  await refreshIcons();
  assert.deepEqual(calls,[['fetchIcon','one.org'],['fetchIcon','two.org'],['saveIcon','one.org']]);
  assert.equal(cachedIcons['one.org'],'updated');
  assert.equal(cachedIcons['two.org'],'old');
  assert.match(messages[0],/1 个未能更新/);
  context.view='trash';
  await refreshIcons();
  assert.equal(calls.length,3);
});
test('Automatic icon updates skip cached sites and share in-flight requests',async()=>{
  const {calls,context,refreshIcons,updateIcon}=iconHarness();
  await Promise.all([refreshIcons(true),updateIcon(context.rows[1])]);
  await refreshIcons(true);
  assert.deepEqual(calls,[['fetchIcon','one.org'],['saveIcon','one.org']]);
});
test('A late result cannot replace icons displayed in another library',async()=>{
  const {context,updateIcon,cachedIcons}=iconHarness();
  const job=updateIcon(context.rows[0]);
  context.lib.root='another';
  await job;
  assert.equal(cachedIcons['one.org'],null);
});
test('List and card highlight only the domain part of an address',()=>{
  const escape = app.slice(app.indexOf('const h ='),app.indexOf('const icons='));
  const formatter = app.slice(app.indexOf('function highlightDomain'),app.indexOf('function card('));
  const render = vm.runInNewContext(escape+formatter+'\nhighlightDomain');
  const mark = '<mark class="domain">bilibili.com</mark>';
  assert.equal(render('https://www.bilibili.com/', 'bilibili.com'), 'https://www.'+mark+'/');
  assert.equal(render('bilibili.com','bilibili.com'),mark);
  assert.equal(render('space.bilibili.com','bilibili.com'),'space.'+mark);
  assert.equal(render('https://space.bilibili.com:8443/bilibili.com?x=<a>&n=1','bilibili.com'),
    'https://space.'+mark+':8443/bilibili.com?x=&lt;a&gt;&amp;n=1');
  assert.equal(render('http://[::1]:8080/', '[::1]'),'http://<mark class="domain">[::1]</mark>:8080/');
  assert.equal(render('https://notbilibili.com/','bilibili.com'),'https://notbilibili.com/');
  assert.equal(render('本地网页',null),'本地网页');
});
async function extension(url) {
  const controls = { '#send': {hidden:true,focus(){}}, '#title':{}, '#url':{}, '#help':{} };
  await vm.runInNewContext(popup, {
    URL,encodeURIComponent,
    document:{querySelector: s=>controls[s]},
    chrome:{tabs:{query:async options=>{
      assert.ok(options.active && options.currentWindow);
      return [{url,title}];
    }}}
  });
  return controls;
}
function valid(target){
  const link=new URL(target);
  assert.equal(link.protocol,'lanyfolio:');
  assert.equal(link.host,'add');
  assert.equal(link.searchParams.get('url'),url);
  assert.equal(link.searchParams.get('title'),title);
}
test('Extension passes full active page URL and title',async()=>{
  const controls=await extension(url);
  assert.equal(controls['#send'].hidden,false);
  valid(controls['#send'].href);
});
test('Extension declines browser, non-HTTP and credential-bearing URLs',async()=>{
  for(const s of ['chrome://extensions/','file:///D:/a','https://name@example.com/','javascript:alert(1)']){
    assert.equal((await extension(s))['#send'].hidden,true);
  }
});
test('Bookmarklet preserves escaping and fragments',()=>{
  const code=JSON.parse(app.match(/const bookmarklet=(".+");/)[1]);
  const location={href:url,protocol:'https:'};
  vm.runInNewContext(code.slice(11),{location,document:{title},encodeURIComponent});
  valid(location.href);
});
test('Manifest names packaged assets, uses activeTab and nativeMessaging',()=>{
  const manifest=require('../extension/manifest.json');
  assert.deepEqual(manifest.permissions,['activeTab','nativeMessaging']);
  for(const name of [...Object.values(manifest.icons),manifest.action.default_popup]){
    assert.ok(fs.existsSync(path.join(__dirname,'../extension',name)));
  }
});

test('Native host matches the packaged extension identity',()=>{
  const key=Buffer.from(require('../extension/manifest.json').key,'base64');
  const id=require('node:crypto').createHash('sha256').update(key).digest('hex').slice(0,32)
    .replace(/./g,x=>'abcdefghijklmnop'[parseInt(x,16)]);
  assert.ok(fs.readFileSync(path.join(__dirname,'../src/native.rs'),'utf8').includes('chrome-extension://'+id+'/'));
});
test('Group links preserve titles as text and open only web URLs in new tabs',()=>{
  const element=()=>({setAttribute(k,v){this[k]=v},style:{setProperty(){}},children:[],append(...x){this.children.push(...x)}});
  const box=element();
  const render=vm.runInNewContext(popup.slice(0,popup.indexOf("if($('#refresh')"))+'\nrenderGroups',
    {URL,document:{createElement:element,querySelector:element}});
  render(box,[{name:'<b>Work</b>',links:[{title:'<test>',url},{url:'file:///C:/private'}]}]);
  const [head,link]=box.children[0].children;
  assert.equal(head.children[1].textContent,'<b>Work</b>');
  assert.equal(box.children[0].children.length,2);
  assert.equal(link.children[1].children[0].textContent,'<test>');
  assert.equal(link.children[1].children.length,1);
  assert.equal(link.target,'_blank');
  const tiles=element();
  render(tiles,[{name:'q',tiles:true,links:[{url,title:'测试',tileSize:'wide'}]}]);
  const tile=tiles.children[0].children[1].children[0];
  assert.equal(tile.className,'wide');
  assert.equal(tile.children.length,1);
  assert.equal(tile['aria-label'],'测试');
});

test('Folder drops distinguish sibling insertion, nesting and return to root',()=>{
  const api=bookmarkHarness();
  api.setFolders({root:'demo',folders:{A:4,B:2,C:0,'A/sub':2,'A/next':1},
    folderOrder:['C','A/next','A/sub','B','A']});
  assert.equal(api.getTree().roots.map(n=>n.name).join(','),'C,B,A');
  assert.equal(api.getTree().nodes.get('A').children[0].name,'next');
  assert.equal(api.folderPlan('A','C',.1).moving,false);
  assert.equal(api.folderPlan('C','A',.9).position,'after');
  assert.equal(api.folderPlan('A','A/sub',.5),null);
  assert.equal(api.folderPlan('A','A',.1),null);
  assert.equal(api.folderPlan('A/sub','A',.5),null);
  assert.equal(api.folderPlan('A/sub','',.5).path,'sub');
  assert.equal(api.folderPlan('A/sub','C',.1).moving,true);
  assert.equal(api.folderPlan('C','A/sub',.5).path,'A/sub/C');
});
test('A cross-parent drop sends no operation until explicit confirmation',async()=>{
  const api=bookmarkHarness(),lib={root:'demo',folders:{A:4,B:2}};
  api.setFolders(lib);
  const calls=[];
  let confirm;
  Object.assign(api.state,{lib,folder:'A',dialog:{querySelector:()=>({focus(){}})},closeDialog(){},
    modal:(title,body,label,save)=>{assert.match(body,/B\/A/);confirm=save},
    request:async(op,data)=>{calls.push({op,data});return 'B/A'},wait:(_,fn)=>fn(),reload:async()=>{},$$:()=>[],toast(){}});
  api.dropFolder(api.folderPlan('A','B',.5));
  assert.equal(calls.length,0);
  await confirm();
  assert.equal(calls.length,1);
  assert.equal(calls[0].op,'placeFolder');
  assert.equal(calls[0].data.confirmed,true);
  assert.equal(api.state.folder,'B/A');
});

test('Folder identity keeps its tone across custom sibling order',()=>{
  const {folderTree}=bookmarkHarness();
  const folders={AI:3,Work:1,Games:2,Design:4,'Design/Assets':2,'Design/Books':2};
  const a=folderTree(folders),b=folderTree(folders,Object.keys(folders).reverse());
  assert.equal(b.roots[0].name,'Design');
  for(const [path,node] of a.nodes)assert.equal(node.tone,b.nodes.get(path).tone);
});
test('New bookmarks fetch a missing icon even when their page is not displayed',async()=>{
  const {context,loadNewIcon}=iconHarness();
  const ops=[];
  context.request=async(op,p)=>{ops.push(op);return op==='newIcon'?(p.key==='cached'?null:'other.org'):'png'};
  await loadNewIcon('cached','test');
  await loadNewIcon('uncached','test');
  assert.deepEqual(ops,['newIcon','newIcon','fetchIcon','saveIcon']);
});
test('Marquee intersects partial cards but ignores adjacent edges',()=>{
  const hit=vm.runInNewContext(app.slice(app.indexOf('function hitsBox('),app.indexOf('function setupMarquee('))+'hitsBox');
  const box={left:0,right:130,top:30,bottom:110};
  assert.equal(hit(box,{left:120,right:260,top:100,bottom:160}),true);
  assert.equal(hit(box,{left:130,right:260,top:50,bottom:90}),false);
  assert.equal(hit(box,{left:5,right:60,top:5,bottom:29}),false);
});

test('URL visibility and domain emphasis persist independently with legacy defaults',()=>{
  const classes=new Set(),controls={};
  const state={
    document:{documentElement:{classList:{toggle:(k,on)=>on?classes.add(k):classes.delete(k)}}},
    $:id=>controls[id]??={setAttribute(k,v){this[k]=v}},
    ico:k=>k, request:(op,prefs)=>prefs, busy:false, hide:()=>{}
  };
  const action=app.slice(app.indexOf('async function action(e)'),app.indexOf("  if(d.act==='theme')"))+'}';
  const api=vm.runInNewContext(i18n+display+'\n'+action+'\nsizePanel=w=>panelWidth=w;({applyAppearance,saveAppearance,action})',state);
  const press=act=>api.action({target:{closest:s=>s==='button'?{dataset:{act},setAttribute(){}}:null}});
  api.applyAppearance({dark:true,width:245});
  assert.ok(classes.has('highlight-domains'));
  assert.ok(!classes.has('hide-urls'));
  press('urlVisibility');
  assert.equal(controls['#urlVisibility'].title,'显示网址');
  assert.equal(api.saveAppearance().highlightDomains,true);
  press('highlightDomains');
  const saved=api.saveAppearance();
  assert.equal(saved.highlightDomains,false);
  assert.equal(saved.hideUrls,true);
  api.applyAppearance(saved);
  press('urlVisibility');
  assert.ok(!classes.has('hide-urls')&&!classes.has('highlight-domains'));
  assert.equal(api.saveAppearance().width,245);
});
test('Only fallback URL metadata hides, preserving tags, notes and visit counts',()=>{
  const {row,state,card}=bookmarkHarness();
  state.mode='grid';
  assert.doesNotMatch(card(row,0),/data-url-only/);
  row.item.tags=[];
  assert.match(card(row,0),/data-url-only/);
  row.item.note='memo';
  assert.doesNotMatch(card(row,0),/data-url-only/);
  row.item.note='';
  state.mode='list';
  assert.doesNotMatch(card(row,0),/data-url-only/);
});

test('Tile groups render icons with accessible titles, independent sizes and no URL text',()=>{
  const {row,state,groupPanel}=bookmarkHarness();
  state.view='groups';
  const group={name:'工作',tiles:true,count:4,size:30,start:0,end:4,page:0,index:0};
  state.rows=['small',null,'wide','large'].map(tileSize=>({...row,tileSize}));
  const html=groupPanel(group);
  for(const size of ['small','medium','wide','large'])assert.ok(html.includes('tile-'+size));
  assert.match(html,/aria-label="A &lt;示例&gt;"/);
  assert.doesNotMatch(html,/class="site|class="info|https:/);
  assert.equal((html.match(/data-index=/g)||[]).length,4);
  assert.doesNotMatch(groupPanel({...group,tiles:false}),/tile-matrix/);
});

test('Browser drops use the original profile id and honor Edge-only links',()=>{
  const lookup=vm.runInNewContext(display+'\nbrowserApps=[{id:2,edge:false},{id:0,edge:true}];dockBrowser');
  const edge={item:{url:'edge://newtab'}},normal={item:{url}};
  assert.equal(lookup({dataset:{dock:'2'}},normal).id,2);
  assert.equal(lookup({dataset:{dock:'2'}},edge),undefined);
  assert.equal(lookup({dataset:{dock:'0'}},edge).id,0);
  assert.equal(lookup({dataset:{dock:'0'}},null),undefined);
});

test('Manual tile targets allow empty cells and same-size swaps, reject overlap and overflow',()=>{
  const valid=vm.runInNewContext(groups+'\nvalidCell');
  const tile={cell:0},other={cell:2},wide={cell:12,tileSize:'wide'};
  const all=[tile,other,wide];
  assert.ok(valid(tile,4,6,all));
  assert.ok(valid(tile,2,0,all));
  assert.ok(!valid(tile,1,0,all));
  assert.ok(!valid(tile,0,2,all));
  assert.ok(!valid(wide,3,5,all));
  assert.ok(!valid(wide,0,512,all));
});

test('Group menu locates the clicked panel, including empty groups and tile options',async()=>{
  const panels=['常用','111'].map(group=>({dataset:{group}}));
  for(const p of panels)p.parentElement={children:panels};
  let labels;
  const api=vm.runInNewContext(i18n+groups+"\nsections=[{name:'常用',tiles:true},{name:'111'}];({groupMenu,groupAction})",{
    $:()=>panels[0],$$:()=>panels,popup:items=>{labels=items.map(x=>x[0])}
  });
  await api.groupAction({dataset:{groupAct:'menu'},closest:()=>panels[1]});
  assert.ok(labels.includes('编辑分组')&&labels.includes('向上移动'));
  assert.ok(!labels.includes('恢复紧凑排列'));
  api.groupMenu('常用',{left:100,bottom:80});
  assert.ok(labels.includes('恢复紧凑排列')&&labels.includes('向下移动'));
});

test('Public version, license and offline chapters agree across desktop and extension',()=>{
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const version=read('Cargo.toml').match(/^version = "([^"]+)"/m)[1];
  const manifest=JSON.parse(read('extension/manifest.json'));
  assert.equal(manifest.version,version);
  assert.equal(manifest.version_name,version);
  assert.ok(read('LICENSE').includes('Version 3, 29 June 2007'));
  assert.ok(read('使用说明.txt').includes('v'+version));
  const parse=vm.runInNewContext(app.slice(app.indexOf('function guideSections'),app.indexOf('function showGuide'))+'\nguideSections');
  const sections=parse(read('使用说明.txt'));
  assert.equal(sections.length,13);
  assert.ok(sections.every(s=>s.title&&s.body));
  assert.ok(parse(read('更新日志.txt'))[0].title.startsWith('v'+version+'　'));
  assert.ok(!app.includes('测试版'));
});
test('Single-element queries do not use array-only methods',()=>{
  for(const file of [app,groups,folders,display,popup]){
    assert.doesNotMatch(file,/(?<!\$)\$\([^)]*\)\.(find|some|every|map|filter|forEach)\(/);
  }
});

test('English covers the interface, plural forms, native errors and offline chapters',()=>{
  const source=[app,folders,display,groups].join('\n');
  const html=fs.readFileSync(path.join(__dirname,'../ui/index.html'),'utf8');
  const check=key=>assert.ok(Object.hasOwn(english,key),'Missing English translation: '+key);
  for(const [,key] of source.matchAll(/\btr\('([^']+)'/g))check(key);
  for(const [,key] of html.matchAll(/(?:>|(?:aria-label|title|placeholder)=")([^<>"\n]*[\u4e00-\u9fff][^<>"\n]*)(?=<|")/g))check(key.trim());
  for(const [,key] of source.matchAll(/'([^'\n]*[\u4e00-\u9fff][^'\n]*)'/g)){
    if(Object.hasOwn(english,key)||key.includes('用户配置')||key.includes('://'))continue;
    if(/^[\u4e00-\u9fff]/.test(key))check(key);
  }
  for(const file of fs.readdirSync(path.join(__dirname,'../src')).filter(f=>f.endsWith('.rs')&&f!=='tests.rs')){
    const rust=fs.readFileSync(path.join(__dirname,'../src',file),'utf8');
    for(const [,key] of rust.matchAll(/(?:Err\(|ok_or\(|set_title\(lang.tr\()"(.*?[\u4e00-\u9fff][^"\n]*)"/g)){
      if(!key.includes('"'))check(key);
    }
  }
  for(const [key,value] of Object.entries(english)){
    const placeholders=s=>s.match(/\{\d+\}/g)?.sort()??[];
    for(const form of [value].flat()){
      assert.ok(form.length>0);
      assert.deepEqual(placeholders(form),placeholders(key),key);
      assert.doesNotMatch(form,/[<>"\u4e00-\u9fff]/);
    }
  }
  const t=vm.runInNewContext(i18n+"language='en';tr");
  assert.equal(t('共 {0} 条书签',1),'1 bookmark');
  assert.equal(t('共 {0} 条书签',1134),'1,134 bookmarks');
  assert.equal(t('已向「{1}」添加 {0} 条书签',2,'{0} 回收站'),'Added 2 bookmarks to “{0} 回收站”');
  assert.equal(t('Not translated'),'Not translated');
  const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
  const chapters=s=>[...s.matchAll(/^【([^ 　】]+)/gm)].map(m=>m[1]);
  assert.deepEqual(chapters(read('docs/guide.en.txt')),chapters(read('使用说明.txt')));
  assert.deepEqual(chapters(read('docs/changes.en.txt')),chapters(read('更新日志.txt')));
});

test('English translates controls, never bookmark, tag, group or folder names',()=>{
  const {state,row,card,groupPanel,folderTree,folderBranch}=bookmarkHarness('en');
  row.item.title='软件设置';
  row.item.tags=['回收站'];
  row.folder='添加书签';
  state.mode='grid';
  const html=card(row,0);
  assert.match(html,/>软件设置</);
  assert.match(html,/data-tag="回收站"/);
  assert.match(html,/>添加书签</);
  state.view='groups';
  const panel=groupPanel({name:'删除',start:0,end:1,count:1,size:30,page:0});
  assert.match(panel,/>删除</);
  assert.match(panel,/Manage group/);
  assert.match(panel,/Drag to reorder in this group/);
  const tree=folderTree({'回收站':2,'回收站/工作':1});
  const branch=folderBranch(tree.nodes.get('回收站'),'');
  assert.match(branch,/This level/);
  assert.match(branch,/data-folder="回收站"/);
});

test('A language change saves before rendering and preserves other display preferences',async()=>{
  const calls=[];
  const doc={documentElement:{classList:{toggle(){}}}};
  const control={setAttribute(){},focus(){}};
  const state={document:doc,$:()=>control,ico:()=>'',lib:null,dialog:{},
    request:async(op,p)=>{calls.push([op,p]);return p}};
  const api=vm.runInNewContext(i18n+display+'\nsizePanel=w=>panelWidth=w;({applyAppearance,changeLanguage})',state);
  api.applyAppearance({language:'zh-CN',dark:true,width:283,hideUrls:true,highlightDomains:false});
  const change=value=>api.changeLanguage({closest:()=>false,value});
  await change('en');
  assert.equal(doc.documentElement.lang,'en');
  assert.equal(doc.title,'Lanyfolio');
  assert.equal(control.title,'Switch to light mode');
  assert.deepEqual({...calls[0][1]},{language:'en',dark:true,width:283,hideUrls:true,highlightDomains:false});
  await change('zh-CN');
  assert.equal(doc.title,'览页');
  state.request=async()=>{throw Error('read only')};
  await assert.rejects(change('en'),/read only/);
  assert.equal(doc.documentElement.lang,'zh-CN');
});

test('Extension popup starts with browser language, then follows the desktop without translating the tab title',async()=>{
  const manifest=require('../extension/manifest.json');
  assert.equal(manifest.default_locale,'zh_CN');
  for(const lang of ['zh_CN','en']){
    const entries=require('../extension/_locales/'+lang+'/messages.json');
    for(const key of [manifest.name,manifest.description,manifest.action.default_title]){
      assert.ok(entries[key.match(/^__MSG_(\w+)__$/)[1]].message);
    }
  }
  const elements={};
  const element=s=>elements[s]??={textContent:'',setAttribute(k,v){this[k]=v}};
  for(const [id,value] of Object.entries({'#send':'在览页中保存','#groupLabel':'常用分组','#refresh span':'刷新'})){
    element(id).textContent=value;
  }
  let desktopLanguage;
  const context={
    URL,document:{querySelector:element,documentElement:{classList:{toggle(){}}}},
    matchMedia:()=>({matches:false}),
    chrome:{i18n:{getUILanguage:()=>'en-US'},tabs:{query:async()=>[{url,title:'常用分组'}]},
      runtime:{sendNativeMessage:async()=>({language:desktopLanguage,part:'[]',done:true})}}
  };
  await vm.runInNewContext(popup,context);
  assert.equal(element('#groupLabel').textContent,'Quick groups');
  assert.equal(element('#send').textContent,'Save to Lanyfolio');
  desktopLanguage='zh-CN';
  await element('#refresh').onclick();
  assert.equal(element('#send').textContent,'在览页中保存');
  desktopLanguage='en';
  await element('#refresh').onclick();
  assert.equal(element('#title').textContent,'常用分组');
  assert.equal(element('#refresh span').textContent,'Refresh');
  assert.match(element('#groups').textContent,/first quick group/);
});
