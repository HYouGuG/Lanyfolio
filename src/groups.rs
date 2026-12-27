//! Quick groups reference existing shortcuts, including after a move or rename.
use crate::{
    files::{atomic, checked, link, now, parent, Result, DATA, TRASH},
    library::{text, Library, Mark},
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs, io,
    path::{Path, PathBuf},
};

#[derive(Clone, PartialEq, Serialize, Deserialize)]
struct Source {
    path: String,
    url: String,
}

#[derive(Clone, PartialEq, Serialize, Deserialize)]
struct Group {
    #[serde(default)]
    tiles: bool,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    sizes: BTreeMap<u64, String>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    cells: BTreeMap<u64, usize>,
    name: String,
    #[serde(default)]
    column: Option<usize>,
    members: Vec<u64>,
    // Keep the ordered IDs for older clients, but make groups recoverable
    // without index.json. Shared bookmarks have the same ID in every group.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    sources: BTreeMap<u64, Source>,
}

const SIZE:usize=30;
const COLS:usize=6;
const MAX_CELL:usize=COLS*512;

impl Group {
    fn span(&self,id:u64)->(usize,usize){
        match self.sizes.get(&id).map(String::as_str){
            Some("small")=>(1,1),Some("wide")=>(4,2),Some("large")=>(4,4),_=>(2,2)
        }
    }

    // Reserve saved rectangles before placing any new or resized tiles.
    fn layout(&self,ids:&[u64])->BTreeMap<u64,usize>{
        let mut used=HashSet::new();
        let mut cells=BTreeMap::new();
        for pinned in [true,false]{
            // New members follow the last saved tile, leaving intentional gaps intact.
            let start=cells.iter().map(|(&id,&p)|p+self.span(id).0).max().unwrap_or(0);
            for &id in ids{
                if cells.contains_key(&id){continue}
                let (w,h)=self.span(id);
                let fits=|p:usize|p%COLS+w<=COLS && (0..h).all(|y|
                    (0..w).all(|x|!used.contains(&(p+y*COLS+x))));
                let p=if pinned{
                    let Some(&p)=self.cells.get(&id) else {continue};
                    if p>=MAX_CELL || !fits(p){continue}
                    p
                }else{
                    (start..MAX_CELL).chain(0..start).find(|&p|fits(p)).unwrap()
                };
                for y in 0..h{for x in 0..w{used.insert(p+y*COLS+x);}}
                cells.insert(id,p);
            }
        }
        cells
    }
}

#[derive(Default)]
pub struct Groups {
    list: Vec<Group>,
    pub error: Option<String>,
}

fn group_path(root: &Path) -> Result<PathBuf> {
    let path = checked(root, DATA, false)?.join("groups.json");
    match fs::symlink_metadata(&path) {
        Ok(meta) if link(&meta) || !meta.is_file() => Err("分组配置不是普通文件".into()),
        Err(e) if e.kind() != io::ErrorKind::NotFound => Err(e.into()),
        _ => Ok(path),
    }
}

fn group_name(s: &str) -> Result<String> {
    let name = s.trim();
    if name.is_empty() || name.chars().count() > 48 || name.chars().any(char::is_control) {
        return Err("请输入 1 至 48 个字符的分组名称".into());
    }
    Ok(name.to_owned())
}

impl Groups {
    fn read(root: &Path) -> Result<Vec<Group>> {
        let path = group_path(root)?;
        if !path.try_exists()? {
            return Ok(Vec::new());
        }
        let list: Vec<Group> = serde_json::from_slice(&fs::read(path)?)?;
        let mut names = HashSet::new();
        for group in &list {
            if !names.insert(group_name(&group.name)?.to_lowercase()) {
                return Err("存在同名分组".into());
            }
        }
        Ok(list)
    }

    pub fn load(root: &Path) -> Self {
        match Self::read(root) {
            Ok(list) => Self { list, error: None },
            Err(e) => Self {
                list: Vec::new(),
                error: Some(format!("常用分组读取失败，原文件已保留。{e}")),
            },
        }
    }

    // Only supply hints for an ID that the index no longer knows about.
    // Never use a stored source path for filesystem access.
    pub fn recovery_sources(&self) -> impl Iterator<Item=(u64, &str, &str)> {
        self.list.iter().flat_map(|g| g.members.iter().filter_map(|id| {
            let source = g.sources.get(id)?;
            Some((*id, source.path.as_str(), source.url.as_str()))
        }))
    }

    pub(crate) fn sync(&mut self, root:&Path, items:&HashMap<String,Mark>,
                       missing:&HashMap<String,Mark>) -> Result<()> {
        if self.error.is_some() || self.list.is_empty() {return Ok(())}
        let mut by_id=HashMap::new();
        for (path,m) in items {
            if let Some(id)=m.quick_id {by_id.insert(id,(path.as_str(),&m.url));}
        }
        for (key,m) in missing {
            if let (Some(id),Some(path))=(m.quick_id,crate::library::missing_path(key)) {
                by_id.entry(id).or_insert((path,&m.url));
            }
        }
        let mut updated=self.list.clone();
        for g in &mut updated {
            let mut seen=HashSet::new();
            // Pending shortcuts and trash remain in by_id. Only truly
            // orphaned references and repeated entries are discarded.
            g.members.retain(|id|seen.insert(*id) && by_id.contains_key(id));
            g.cells.retain(|id,_|seen.contains(id) && by_id.contains_key(id));
            g.sizes.retain(|id,_|seen.contains(id) && by_id.contains_key(id));
            g.sources=g.members.iter().map(|id|{
                let (path,url)=by_id[id];
                (*id,Source{path:path.to_owned(),url:url.clone()})
            }).collect();
        }
        if updated!=self.list {
            atomic(&group_path(root)?, &serde_json::to_vec(&updated)?, true)?;
            self.list=updated;
        }
        Ok(())
    }

    pub fn referenced_ids(&self) -> HashSet<u64> {
        self.list.iter().flat_map(|g|g.members.iter().copied()).collect()
    }

    pub fn names(&self) -> Vec<&str> {
        self.list.iter().map(|g| g.name.as_str()).collect()
    }

    pub fn members(&self, name: &str) -> HashSet<u64> {
        self.list.iter().find(|g| g.name == name)
            .map(|g| g.members.iter().copied().collect()).unwrap_or_default()
    }
}

impl Library {
    // Resolve IDs rather than paths or URLs. Two shortcuts for the same URL
    // may be in different groups, and restoring a shortcut restores its links.
    pub fn group_page(&self, req: &Value) -> Value {

        let search = text(req, "q").to_lowercase();
        let tokens: Vec<_> = search.split_whitespace().collect();
        let marks: HashMap<_, _> = self.items.iter()
            .filter(|(key, _)| !key.starts_with(TRASH))
            .filter_map(|(key, m)| Some((m.quick_id?, (key, m))))
            .collect();
        let mut sections = Vec::new();
        let mut items = Vec::new();
        let mut total = 0;
        for (index, group) in self.groups.list.iter().enumerate() {
            let name = group.name.to_lowercase();
            let members: Vec<_> = group.members.iter()
                .filter_map(|id| marks.get(id))
                .filter(|(_, m)| tokens.iter().all(|t| name.contains(t) || m.search.contains(t)))
                .collect();
            if members.is_empty() && !tokens.iter().all(|t| name.contains(t)) {
                continue;
            }
            let page = (req["groupPages"][&group.name].as_u64().unwrap_or(0) as usize)
                .min(members.len().saturating_sub(1) / SIZE);
            let start = items.len();
            let cells=if group.tiles && tokens.is_empty(){
                let ids:Vec<_>=members.iter().skip(page*SIZE).take(SIZE).filter_map(|(_,m)|m.quick_id).collect();
                group.layout(&ids)
            }else{BTreeMap::new()};
            {
                for (key, mark) in members.iter().skip(page * SIZE).take(SIZE) {
                    items.push(json!({"key":key, "folder":parent(key), "domain":mark.domain,
                        "cell":mark.quick_id.and_then(|id|cells.get(&id)),
                        "tileSize":mark.quick_id.and_then(|id|group.sizes.get(&id)),
                        "item":mark, "group":group.name}));
                }
            }
            total += members.len();
            sections.push(json!({"name":group.name, "index":index, "column":group.column, "tiles":group.tiles,
                "page":page, "size":SIZE, "count":members.len(), "start":start, "end":items.len()}));
        }
        json!({"groups":sections, "items":items, "total":total, "page":0, "size":SIZE})
    }

    fn add_members(&mut self, group: &mut Group, keys: &[String]) -> Result<usize> {
        if keys.is_empty() {
            return Ok(0);
        }
        for key in keys {
            if key.starts_with(TRASH) {
                return Err("请先恢复已删除的书签".into());
            }
            self.verify(key)?;
        }
        let mut next = self.items.values().filter_map(|m| m.quick_id)
            .chain(self.groups.list.iter().flat_map(|g| g.members.iter().copied()))
            .max().unwrap_or(0).max(now());
        let mut seen: HashSet<_> = group.members.iter().copied().collect();
        let mut changed = false;
        let before = group.members.len();
        for key in keys {
            let mark = self.items.get_mut(key).unwrap();
            let id = match mark.quick_id {
                Some(id) => id,
                None => {
                    next = next.checked_add(1).ok_or("无法分配书签编号")?;
                    mark.quick_id = Some(next);
                    changed = true;
                    next
                }
            };
            if seen.insert(id) {
                group.members.push(id);
                group.sources.insert(id,Source{path:key.clone(),url:mark.url.clone()});
            }
        }
        // IDs must be durable before any group can reference them.
        if changed {
            self.write_index()?;
        }
        Ok(group.members.len() - before)
    }

    pub fn change_group(&mut self, req: &Value) -> Result<Value> {
        if let Some(error) = &self.groups.error {
            return Err(error.clone().into());
        }
        let mut groups = self.groups.list.clone();
        let action = text(req, "action");
        let name = text(req, "group");
        let mut added = 0;
        let pos = groups.iter().position(|g| g.name == name);
        if matches!(action, "create" | "rename") {
            let new = group_name(text(req, "name"))?;
            if groups.iter().enumerate().any(|(i,g)| {
                !(action == "rename" && Some(i) == pos) && g.name.to_lowercase() == new.to_lowercase()
            }) {
                return Err("已有同名常用分组".into());
            }
            if action == "create" {
                groups.push(Group { tiles:req["tiles"]==true, sizes:BTreeMap::new(), cells:BTreeMap::new(), name: new, column: None, members: Vec::new(), sources: BTreeMap::new() });
            } else {
                let group=&mut groups[pos.ok_or("分组不存在")?];
                group.name = new;
                if let Some(tiles)=req["tiles"].as_bool(){group.tiles=tiles;}
            }
        }
        match action {
            "create" | "add" => {
                let index = if action == "create" { groups.len()-1 } else { pos.ok_or("分组不存在")? };
                let keys: Vec<String> = serde_json::from_value(req["keys"].clone())?;
                added = self.add_members(&mut groups[index], &keys)?;
            }
            "rename" => {}
            "remove" => { groups.remove(pos.ok_or("分组不存在")?); }
            "move" => {
                let from = pos.ok_or("分组不存在")?;
                let to = (req["to"].as_u64().ok_or("请选择位置")? as usize).min(groups.len()-1);
                let group = groups.remove(from);
                groups.insert(to, group);
            }
            "layout" => {
                // Only accept a complete permutation, never drop a filtered or stale group.
                let layout = req["layout"].as_array().ok_or("缺少分组布局")?;
                let mut available: HashMap<_,_> = groups.into_iter()
                    .map(|g| (g.name.clone(),g)).collect();
                groups = Vec::new();
                for slot in layout {
                    let mut group=available.remove(text(slot,"name")).ok_or("分组已变化，请刷新")?;
                    let column=slot["column"].as_u64().filter(|c|*c<128).ok_or("无效的列位置")?;
                    group.column=Some(column as usize);
                    groups.push(group);
                }
                if !available.is_empty(){return Err("分组布局不完整，请刷新".into())}
            }
            "compactTiles" => {
                groups[pos.ok_or("分组不存在")?].cells.clear();
            }
            "place" => {
                let group=&mut groups[pos.ok_or("分组不存在")?];
                let id=self.items.get(text(req,"key")).and_then(|m|m.quick_id)
                    .filter(|_|group.tiles).ok_or("找不到该磁贴")?;
                let to=req["cell"].as_u64().filter(|&n|n<MAX_CELL as u64).ok_or("超出磁贴范围")? as usize;
                let active:HashSet<_>=self.items.iter().filter(|(k,_)|!k.starts_with(TRASH))
                    .filter_map(|(_,m)|m.quick_id).collect();
                let ids:Vec<_>=group.members.iter().copied().filter(|k|active.contains(k)).collect();
                let page=ids.chunks(SIZE).find(|chunk|chunk.contains(&id)).ok_or("找不到该磁贴")?;
                let mut layout=group.layout(page);
                let old=layout[&id];
                if let Some((&other,_))=layout.iter().find(|(_,p)|**p==to){
                    if group.span(other)==group.span(id){layout.insert(other,old);}
                }
                layout.insert(id,to);
                group.cells.extend(&layout);
                if group.layout(page)!=layout{return Err("空间不足，请拖到空白区域".into())}
            }
            "resize" => {
                let group=&mut groups[pos.ok_or("分组不存在")?];
                let id=self.items.get(text(req,"key")).and_then(|m|m.quick_id)
                    .filter(|id|group.tiles && group.members.contains(id)).ok_or("找不到该磁贴")?;
                let old=group.cells.remove(&id);
                match text(req,"size") {
                    "medium" => {group.sizes.remove(&id);}
                    size @ ("small"|"wide"|"large") => {group.sizes.insert(id,size.to_owned());}
                    _ => return Err("无效的磁贴大小".into()),
                }
                if let Some(p)=old {
                    // Keep the original anchor when possible. Never push neighbours
                    // out of the way just because this member precedes them.
                    let active:HashSet<_>=self.items.iter().filter(|(k,_)|!k.starts_with(TRASH))
                        .filter_map(|(_,m)|m.quick_id).collect();
                    let ids:Vec<_>=group.members.iter().copied().filter(|k|active.contains(k)).collect();
                    if let Some(page)=ids.chunks(SIZE).find(|page|page.contains(&id)){
                        let mut order=page.to_vec();
                        order.retain(|&other|other!=id);
                        order.push(id);
                        group.cells.insert(id,p);
                        group.cells.extend(group.layout(&order));
                    }
                }
            }
            "detach" | "first" | "reorder" => {
                let group = &mut groups[pos.ok_or("分组不存在")?];
                let members = &mut group.members;
                let id = self.items.get(text(req, "key")).and_then(|m| m.quick_id)
                    .ok_or("书签不存在")?;
                let index = members.iter().position(|v| *v == id).ok_or("书签未加入此分组")?;
                members.remove(index);
                match action {
                    "first" => members.insert(0,id),
                    "reorder" => {
                        let target=self.items.get(text(req,"target")).and_then(|m|m.quick_id)
                            .ok_or("目标书签不存在")?;
                        let at=members.iter().position(|v|*v==target).ok_or("请在同一个分组内排序")?;
                        members.insert(at+usize::from(req["after"]==true),id);
                    }
                    _ => {group.cells.remove(&id);group.sources.remove(&id);group.sizes.remove(&id);}
                }
            }
            _ => return Err("无效的分组操作".into()),
        }
        atomic(&group_path(&self.root)?, &serde_json::to_vec(&groups)?, true)?;
        self.groups.list = groups;
        if matches!(action,"remove"|"detach"){self.commit()?;}
        Ok(json!({"added":added, "names":self.groups.names()}))
    }
}

// The native host reads the last saved index without scanning or modifying the library.
pub fn for_extension(root:&Path)->Result<Value>{
    let groups=Groups::read(root)?;
    if groups.is_empty(){return Ok(json!([]))}
    let index=checked(root,DATA,false)?.join("index.json");
    if link(&fs::symlink_metadata(&index)?){return Err("索引无效".into())}
    let items:HashMap<String,crate::library::Mark>=serde_json::from_slice(&fs::read(index)?)?;
    let by_id:HashMap<_,_>=items.iter().filter(|(k,_)|!k.starts_with(".leafmark/"))
        .filter_map(|(_,m)|Some((m.quick_id?,m))).collect();
    Ok(Value::Array(groups.iter().map(|g|{
        let ids:Vec<_>=g.members.iter().copied().filter(|id|by_id.contains_key(id)).collect();
        let mut cells=BTreeMap::new();
        if g.tiles {
            let mut base=0;
            for chunk in ids.chunks(SIZE){
                let mut height=0;
                for (id,p) in g.layout(chunk){
                    cells.insert(id,base+p);
                    height=height.max(p/COLS+g.span(id).1);
                }
                base+=height*COLS;
            }
        }
        let links:Vec<_>=ids.iter().filter_map(|id|{
            let mark=by_id.get(id)?;
            let url=crate::files::normalize(&mark.url).ok()?;
            let mut link=json!({"title":mark.title,"url":url});
            if g.tiles {link["cell"]=json!(cells.get(id));link["tileSize"]=json!(g.sizes.get(id));}
            Some(link)
        }).collect();
        json!({"name":g.name,"tiles":g.tiles,"links":links})
    }).collect()))
}
