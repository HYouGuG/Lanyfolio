use crate::files::*;
use crate::groups::Groups;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    fs,
    os::windows::fs::MetadataExt,
    path::PathBuf,
};
use url::Url;

#[derive(Clone, Default, Serialize, Deserialize)]
#[serde(default)]
pub struct Mark {
    pub title: String,
    pub url: String,
    pub tags: Vec<String>,
    pub note: String,
    pub star: bool,
    pub added: u64,
    pub last: u64,
    pub visits: u64,
    // Assigned only when a bookmark is first added to a quick group.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) quick_id: Option<u64>,
    pub(crate) modified: u64,
    pub(crate) bytes: u64,
    #[serde(skip)]
    pub(crate) search: String,
    #[serde(skip)]
    pub(crate) domain: Option<String>,
}
impl Mark {
    // Sorting and highlighting share the same registrable domain.
    fn display_domain(&self) -> Option<String> {
        let url = Url::parse(&self.url).ok()?;
        if !matches!(url.scheme(), "http" | "https") {
            return None;
        }
        let host = url.host_str()?.trim_end_matches('.');
        let domain = if url.domain().is_some() {
            psl::domain_str(host).unwrap_or(host)
        } else {
            host
        };
        Some(domain.to_owned())
    }

    fn index(&mut self, key: &str) {
        self.domain = self.display_domain();
        self.search = format!(
            "{}\n{}\n{}\n{}\n{}",
            self.title,
            self.url,
            self.note,
            self.tags.join(" "),
            parent(key)
        )
        .to_lowercase();
    }
    fn stamp(&mut self, meta: &fs::Metadata) {
        self.modified = meta.last_write_time();
        self.bytes = meta.len();
    }
    pub fn tidy(&mut self) -> Result<()> {
        self.url = normalize(&self.url)?;
        self.tidy_fields()
    }
    fn tidy_stored(&mut self) -> Result<()> {
        self.url = stored_url(&self.url)?;
        self.tidy_fields()
    }
    fn tidy_fields(&mut self) -> Result<()> {
        self.title = self
            .title
            .split_whitespace()
            .collect::<Vec<_>>()
            .join(" ")
            .chars()
            .take(500)
            .collect();
        if self.title.is_empty() {
            self.title = Url::parse(&self.url)?
                .host_str()
                .unwrap_or("书签")
                .to_string()
        }
        self.tags = self
            .tags
            .iter()
            .map(|s| s.trim().chars().take(50).collect::<String>())
            .filter(|s| !s.is_empty())
            .collect::<BTreeSet<_>>()
            .into_iter()
            .take(40)
            .collect();
        self.note = self.note.trim().chars().take(4000).collect();
        Ok(())
    }
}

// Reserved index keys never correspond to visible shortcuts. Persist them in
// the same atomic write as live marks, so an interrupted scan cannot split IDs.
const MISSING: &str = ".leafmark/missing/";
pub(crate) fn missing_path(key:&str)->Option<&str>{
    key.strip_prefix(MISSING)?.split_once('/').map(|(_,path)|path)
}
pub struct Library {
    missing: HashMap<String, Mark>,
    pub root: PathBuf,
    pub items: HashMap<String, Mark>,
    pub dirs: BTreeSet<String>,
    folder_order: Vec<String>,
    pub groups: Groups,
    freq: HashMap<String, usize>,
    pub skipped: usize,
    pub warning: String,
}
pub fn original(key: &str) -> &str {
    key.strip_prefix(TRASH)
        .and_then(|s| s.split_once('/'))
        .map_or(key, |p| p.1)
}
pub fn text<'a>(v: &'a Value, name: &str) -> &'a str {
    v[name].as_str().unwrap_or("")
}
fn under(dir: &str, key: &str) -> bool {
    dir.is_empty() || key.strip_prefix(dir).is_some_and(|s| s.starts_with('/'))
}
impl Library {
    pub fn load(root: PathBuf) -> Result<Self> {
        let data = checked(&root, DATA, true)?;
        let path = data.join("index.json");
        let mut warning = String::new();
        let mut cache: HashMap<String, Mark> = if path.try_exists()? {
            let m = fs::symlink_metadata(&path)?;
            if link(&m) || !m.is_file() {
                return Err("书签索引不是普通文件".into());
            }
            let bytes = fs::read(&path)?;
            match serde_json::from_slice(&bytes) {
                Ok(map) => map,
                Err(_) => {
                    atomic(&data.join(format!("damaged-{}.json", now())), &bytes, false)?;
                    warning = "索引无法读取，已备份原索引并从快捷方式重建".into();
                    HashMap::new()
                }
            }
        } else {
            HashMap::new()
        };
        let groups = Groups::load(&root);
        if let Some(error) = &groups.error {
            warning.push_str(error);
        }
        let mut lib = Self {
            folder_order: Vec::new(),
            missing: HashMap::new(),
            root,
            groups,
            items: HashMap::new(),
            dirs: BTreeSet::new(),
            freq: HashMap::new(),
            skipped: 0,
            warning,
        };
        let mut discovered = Vec::new();
        lib.scan("", &mut cache, &mut discovered)?;
        if data.join("trash").try_exists()? {
            checked(&lib.root, ".leafmark/trash", false)?;
            lib.scan(".leafmark/trash", &mut cache, &mut discovered)?;
        }
        lib.restore_group_sources(&mut cache);
        lib.reconcile_moves(cache, discovered);
        let order_file=data.join("folder-order.json");
        if order_file.try_exists()? {
            let meta=fs::symlink_metadata(&order_file)?;
            if link(&meta)||!meta.is_file(){return Err("分类顺序文件不是普通文件".into())}
            if let Ok(order)=serde_json::from_slice::<Vec<String>>(&fs::read(order_file)?) {
                let mut seen=BTreeSet::new();
                lib.folder_order=order.into_iter().filter(|k|!k.is_empty()&&lib.dirs.contains(k)&&seen.insert(k.clone())).collect();
            }else{
                lib.warning.push_str("分类顺序文件无法读取，已使用默认顺序。");
            }
        }
        lib.commit()?;
        Ok(lib)
    }

    fn restore_group_sources(&mut self, cache:&mut HashMap<String,Mark>) {
        let mut known:std::collections::HashSet<_>=self.items.values().chain(cache.values())
            .filter_map(|m|m.quick_id).collect();
        for (id,path,url) in self.groups.recovery_sources(){
            if !known.insert(id) {continue}
            // Do not reattach a trashed member to a live copy of its URL.
            if path.starts_with(TRASH){
                if let Some(mark)=self.items.get_mut(path) {
                    if mark.url==url && mark.quick_id.is_none(){mark.quick_id=Some(id);}
                }
                continue;
            }
            // A source without cached metadata carries identity only. The
            // file scan supplies its current title, dates and other fields.
            cache.insert(format!("{MISSING}{id}/{path}"),Mark {
                quick_id:Some(id),url:url.to_owned(),..Default::default()
            });
        }
    }

    fn reconcile_moves(&mut self, cache: HashMap<String, Mark>, discovered: Vec<String>) {
        if cache.is_empty() {return}
        let refs=self.groups.referenced_ids();
        let mut absent=Vec::new();
        for (key,mark) in cache {
            if let Some(rest)=key.strip_prefix(MISSING){
                let Some((_,path))=rest.split_once('/') else {continue};
                if self.groups.error.is_some() || mark.quick_id.is_some_and(|id|refs.contains(&id)){
                    absent.push((path.to_owned(),mark));
                }
            }else{
                absent.push((key,mark));
            }
        }
        // Both passes require one source and one destination. Path + URL
        // takes priority over the less specific Explorer move fingerprint.
        let mut fresh=discovered;
        for exact in [true,false] {
            let signature=|path:&str,m:&Mark| if exact {
                (path.to_lowercase(),m.url.clone(),0,0)
            }else{
                (String::new(),m.url.clone(),m.modified,m.bytes)
            };
            let mut sources=HashMap::new();
            for (i,(path,m)) in absent.iter().enumerate(){
                sources.entry(signature(path,m)).and_modify(|v|*v=None).or_insert(Some(i));
            }
            let mut targets=HashMap::new();
            // A rebuilt index can already contain the shortcut, but lack its
            // group ID. Include it in exact matching, never in stamp matching.
            let discovered:std::collections::HashSet<_>=fresh.iter().collect();
            for (key,mark) in &self.items {
                if mark.quick_id.is_some() || (!exact && !discovered.contains(key)){continue}
                let sig=signature(key,mark);
                if sources.contains_key(&sig){
                    targets.entry(sig).and_modify(|v|*v=None).or_insert(Some(key.clone()));
                }
            }
            let mut matched=std::collections::HashSet::new();
            for (sig,target) in targets {
                let (Some(key),Some(Some(i)))=(target,sources.remove(&sig)) else {continue};
                let (old_path,old)=&mut absent[i];
                if key.starts_with(TRASH)!=old_path.starts_with(TRASH){continue}
                let item=self.items.get_mut(&key).unwrap();
                let mut restored=std::mem::take(old);
                if restored.bytes==0 || !discovered.contains(&key) {
                    item.quick_id=restored.quick_id;
                    matched.insert(key);
                    continue;
                }
                if old_path.rsplit('/').next()!=key.rsplit('/').next(){
                    restored.title=item.title.clone();
                }
                restored.modified=item.modified;
                restored.bytes=item.bytes;
                restored.index(&key);
                *item=restored;
                matched.insert(key);
            }
            absent.retain(|(_,m)|!m.url.is_empty());
            fresh.retain(|key|!matched.contains(key));
            if fresh.is_empty() || absent.is_empty(){break}
        }
        // Copies can change both the path and the file stamp. Include previously
        // indexed destinations too: a prior scan may already have seen the copy.
        // Only restore the group ID, never overwrite current metadata by URL.
        if !refs.is_empty() && !absent.is_empty() {
            let mut sources = HashMap::new();
            for (i, (path, mark)) in absent.iter().enumerate() {
                if !path.starts_with(TRASH) && mark.quick_id.is_some_and(|id| refs.contains(&id)) {
                    sources.entry(mark.url.clone()).and_modify(|v| *v = None).or_insert(Some(i));
                }
            }
            if !sources.is_empty() {
                let mut targets = HashMap::new();
                let mut assigned = std::collections::HashSet::new();
                for (path, mark) in &self.items {
                    if let Some(id) = mark.quick_id { assigned.insert(id); }
                    if !path.starts_with(TRASH) && sources.contains_key(&mark.url) {
                        targets.entry(mark.url.clone()).and_modify(|v| *v = None).or_insert(Some(path.clone()));
                    }
                }
                for (url, target) in targets {
                    let (Some(key), Some(Some(i))) = (target, sources.remove(&url)) else { continue };
                    let old = &mut absent[i].1;
                    let item = self.items.get_mut(&key).unwrap();
                    if let Some(id) = old.quick_id {
                        if item.quick_id.is_none() && assigned.insert(id) {
                            item.quick_id = old.quick_id.take();
                        }
                    }
                }
            }
        }
        for (path,mark) in absent {
            if let Some(id)=mark.quick_id {
                if !path.starts_with(TRASH) && (refs.contains(&id)||self.groups.error.is_some()){
                    self.missing.insert(format!("{MISSING}{id}/{path}"),mark);
                }
            }
        }
    }
    fn scan(
        &mut self,
        dir: &str,
        cache: &mut HashMap<String, Mark>,
        discovered: &mut Vec<String>,
    ) -> Result<()> {
        let trash = dir.starts_with(".leafmark/");
        if !trash {
            self.dirs.insert(dir.to_string());
        }
        for entry in fs::read_dir(self.root.join(dir))? {
            let entry = entry?;
            let Some(filename) = entry.file_name().to_str().map(str::to_string) else {
                self.skipped += 1;
                continue;
            };
            if filename.eq_ignore_ascii_case(DATA) || component(&filename).is_err() {
                continue;
            }
            let meta = entry.metadata()?;
            if link(&meta) {
                self.skipped += 1;
                continue;
            }
            let key = join(dir, &filename);
            if meta.is_dir() {
                if key.matches('/').count() < 64 {
                    self.scan(&key, cache, discovered)?
                } else {
                    self.skipped += 1
                }
                continue;
            }
            if !filename.to_ascii_lowercase().ends_with(".url") || !meta.is_file() {
                continue;
            }
            let cached = cache.remove(&key);
            let mut new_file = cached.is_none();
            let mut item = cached.unwrap_or_default();
            if item.modified != meta.last_write_time()
                || item.bytes != meta.len()
                || stored_url(&item.url).is_err()
            {
                match read_shortcut(&entry.path()) {
                    Ok(url) => {
                        if item.url!=url && !trash {
                            // A different shortcut may temporarily occupy a missing
                            // member's path. Reconsider it when its URL changes.
                            new_file=true;
                            if item.quick_id.is_some(){
                                cache.insert(key.clone(),std::mem::take(&mut item));
                            }
                        }
                        item.url=url;
                    }
                    Err(_) => {
                        if item.quick_id.is_some(){cache.insert(key,item);}
                        self.skipped += 1;
                        continue;
                    }
                }
            }
            if item.title.is_empty() {
                item.title = filename[..filename.len() - 4].to_owned()
            }
            if item.added == 0 {
                item.added = meta.creation_time().saturating_sub(116444736000000000) / 10000
            }
            item.stamp(&meta);
            item.index(&key);
            if new_file {
                discovered.push(key.clone());
            }
            self.items.insert(key, item);
        }
        Ok(())
    }
    pub fn commit(&mut self) -> Result<()> {
        if self.groups.error.is_none() {
            let refs=self.groups.referenced_ids();
            self.missing.retain(|_,m|m.quick_id.is_some_and(|id|refs.contains(&id)));
            for m in self.items.values_mut(){
                if m.quick_id.is_some_and(|id|!refs.contains(&id)){m.quick_id=None;}
            }
        }
        self.write_index()?;
        self.groups.sync(&self.root,&self.items,&self.missing)
    }

    pub(crate) fn write_index(&mut self) -> Result<()> {
        self.freq.clear();
        for (k, m) in &self.items {
            if !k.starts_with(TRASH) {
                *self.freq.entry(m.url.clone()).or_default() += 1
            }
        }
        let dest = checked(&self.root, DATA, false)?.join("index.json");
        let bytes=if self.missing.is_empty(){
            serde_json::to_vec(&self.items)?
        }else{
            let index:HashMap<_,_>=self.items.iter().chain(&self.missing).collect();
            serde_json::to_vec(&index)?
        };
        atomic(&dest,&bytes,true)?;
        Ok(())
    }
    fn duplicate(&self, m: &Mark) -> bool {
        self.freq.get(&m.url).copied().unwrap_or_default() > 1
    }
    pub fn summary(&self) -> Value {
        let mut counts = [0usize; 6];
        let mut folders: BTreeMap<&str, usize> =
            self.dirs.iter().map(|k| (k.as_str(), 0)).collect();
        let mut tags: BTreeMap<&str, usize> = BTreeMap::new();
        for (k, m) in &self.items {
            if k.starts_with(TRASH) {
                counts[5] += 1;
                continue;
            }
            counts[0] += 1;
            counts[2] += (m.last > 0) as usize;
            counts[3] += parent(k).is_empty() as usize;
            counts[4] += self.duplicate(m) as usize;
            let mut dir = parent(k);
            while !dir.is_empty() {
                *folders.entry(dir).or_default() += 1;
                dir = parent(dir);
            }
            for tag in &m.tags {
                *tags.entry(tag).or_default() += 1
            }
        }
        folders.remove("");
        json!({"root":self.root,"counts":counts,"folders":folders,"folderOrder":self.folder_order,"tags":tags,"skipped":self.skipped,
            "warning":self.warning,"groups":self.groups.names(),"groupError":self.groups.error})
    }
    pub fn query(&self, q: &Value) -> Value {
        let view = text(q, "view");
        if view == "groups" {
            return self.group_page(q);
        }
        let excluded = self.groups.members(text(q, "excludeGroup"));
        let tag = text(q, "tag");
        let search = text(q, "q").to_lowercase();
        let tokens: Vec<_> = search.split_whitespace().collect();
        let mut rows: Vec<_> = self
            .items
            .iter()
            .filter(|(k, m)| {
                k.starts_with(TRASH) == (view == "trash")
                    && !m.quick_id.is_some_and(|id| excluded.contains(&id))
                    && match view {
                        "recent" => m.last > 0,
                        "inbox" => parent(k).is_empty(),
                        "duplicates" => self.duplicate(m),
                        "folder" if q["directOnly"] == true => parent(k) == text(q, "folder"),
                        "folder" => under(text(q, "folder"), k),
                        _ => true,
                    }
                    && (tag.is_empty() || m.tags.iter().any(|t| t == tag))
                    && tokens.iter().all(|s| m.search.contains(s))
            })
            .collect();
        let sort = text(q, "sort");
        let cmp = |a: &(&String, &Mark), b: &(&String, &Mark)| {
            let (ka, a) = *a;
            let (kb, b) = *b;
            match sort {
                "title" => a.title.cmp(&b.title),
                "old" => a.added.cmp(&b.added),
                "popular" => b.visits.cmp(&a.visits),
                "last" => b.last.cmp(&a.last),
                "domain" => a.domain.is_none().cmp(&b.domain.is_none())
                    .then_with(|| a.domain.cmp(&b.domain))
                    .then_with(|| {
                        // In the duplicates view keep every copy of a URL together.
                        if view == "duplicates" {
                            a.url.cmp(&b.url)
                        } else {
                            a.title.cmp(&b.title)
                        }
                    }),
                "deleted" => kb.cmp(ka),
                _ => b.added.cmp(&a.added),
            }
            .then_with(|| ka.cmp(kb))
        };
        let total = rows.len();
        let size = 60;
        let page = (q["page"].as_u64().unwrap_or(0) as usize).min(total.saturating_sub(1) / size);
        let start = page * size;
        if start > 0 {
            rows.select_nth_unstable_by(start, cmp);
        }
        let mut top = &mut rows[start..];
        if top.len() > size {
            top.select_nth_unstable_by(size, cmp);
            top = &mut top[..size];
        }
        top.sort_unstable_by(cmp);
        let items: Vec<_> = top.iter().map(|(k,m)| json!({
            "key": k,
            "folder": parent(original(k)),
            "duplicate": self.duplicate(m),
            "domain": m.domain,
            "item": m
        })).collect();
        json!({"total":total,"page":page,"size":size,"items":items})
    }
    pub fn verify(&self, key: &str) -> Result<PathBuf> {
        let item = self.items.get(key).ok_or("书签不存在，请刷新")?;
        let path = checked(&self.root, parent(key), false)?.join(key.rsplit('/').next().unwrap());
        let meta = fs::symlink_metadata(&path)?;
        if link(&meta)
            || !meta.is_file()
            || meta.last_write_time() != item.modified
            || meta.len() != item.bytes
        {
            return Err("文件已在外部修改，请刷新后重试".into());
        }
        Ok(path)
    }
    fn free(&self, dir: &str, title: &str) -> Result<String> {
        let stem = clean_name(title);
        for n in 1..=100000 {
            let file = if n == 1 {
                format!("{stem}.url")
            } else {
                format!("{stem} ({n}).url")
            };
            let key = join(dir, &file);
            if !self.items.contains_key(&key) && !self.root.join(&key).try_exists()? {
                return Ok(key);
            }
        }
        Err("同名文件太多".into())
    }
    pub fn save(
        &mut self,
        key: &str,
        dir: &str,
        mut item: Mark,
        allow_duplicate: bool,
    ) -> Result<String> {
        if !self.dirs.contains(dir) || key.starts_with(TRASH) {
            return Err("请选择有效分类".into());
        }
        checked(&self.root, dir, false)?;
        item.tidy_stored()?;
        if !allow_duplicate
            && self
                .items
                .iter()
                .any(|(k, m)| k != key && !k.starts_with(TRASH) && m.url == item.url)
        {
            return Err("DUPLICATE".into());
        }
        let dest;
        if key.is_empty() {
            item.quick_id = None;
            dest = self.free(dir, &item.title)?;
            write_shortcut(&self.root.join(&dest), &item.url, false)?;
            if item.added == 0 {
                item.added = now()
            }
        } else {
            let old_path = self.verify(key)?;
            let old = &self.items[key];
            item.added = old.added;
            item.visits = old.visits;
            item.last = old.last;
            item.quick_id = old.quick_id;
            item.star = old.star;
            dest = if old.title == item.title && parent(key) == dir {
                key.to_string()
            } else {
                self.free(dir, &item.title)?
            };
            let new_path = self.root.join(&dest);
            if dest != key {
                move_file(&old_path, &new_path, false)?
            }
            if old.url != item.url {
                if let Err(e) = write_shortcut(&new_path, &item.url, true) {
                    if dest != key {
                        move_file(&new_path, &old_path, false)?
                    }
                    return Err(e);
                }
            }
            self.items.remove(key);
        }
        item.stamp(&fs::metadata(self.root.join(&dest))?);
        item.index(&dest);
        self.items.insert(dest.clone(), item);
        Ok(dest)
    }
    fn save_order(&self, order:&[String])->Result<()> {
        let file=checked(&self.root,DATA,false)?.join("folder-order.json");
        if let Ok(meta)=fs::symlink_metadata(&file){
            if link(&meta)||!meta.is_file(){return Err("分类顺序文件不可用".into())}
        }
        atomic(&file,&serde_json::to_vec(order)?,true)?;
        Ok(())
    }

    // Order is only meaningful among siblings. Never accept an arbitrary
    // destination path or a replacement order from the webview.
    pub fn place_folder(&mut self,dir:&str,target:&str,position:&str,confirmed:bool)->Result<String>{
        if dir.is_empty() || !self.dirs.contains(dir) || !self.dirs.contains(target)
            || dir==target || under(dir,target) {
            return Err("不能移动到自身或子分类，请检查分类是否仍然存在".into());
        }
        let to=match position{
            "inside"=>target,
            "before"|"after" if !target.is_empty()=>parent(target),
            _=>return Err("无效的放置位置".into())
        };
        let moving=parent(dir)!=to;
        if moving && !confirmed {return Err("跨层移动文件夹需要确认".into())}
        if !moving && position=="inside"{return Ok(dir.into())}
        let new=join(to,dir.rsplit('/').next().unwrap());
        let mut order=self.folder_order.clone();
        let known:BTreeSet<_>=self.folder_order.iter().collect();
        order.extend(self.dirs.iter().filter(|p|!p.is_empty()&&!known.contains(p)).cloned());
        order.retain(|p|p!=dir);
        let index=if position=="inside"{order.len()}else{
            order.iter().position(|p|p==target).ok_or("目标分类不存在")?+usize::from(position=="after")
        };
        order.insert(index,dir.to_owned());
        if moving{
            self.relocate(dir,&new,order)?;
        }else{
            self.save_order(&order)?;
            self.folder_order=order;
        }
        Ok(new)
    }

    fn relocate(&mut self,dir:&str,new:&str,mut order:Vec<String>)->Result<()> {
        let path=checked(&self.root,dir,false)?;
        let dest=checked(&self.root,parent(new),false)?.join(new.rsplit('/').next().unwrap());
        if dest.try_exists()?{return Err("目标已有同名文件或分类，未移动".into())}
        let map=|key:String|{
            if key==dir||under(dir,&key){format!("{new}{}",&key[dir.len()..])}else{key}
        };
        if self.dirs.iter().any(|key|under(dir,key) && map(key.clone()).matches('/').count()>=64){
            return Err("移动后分类层级过深".into())
        }
        for p in &mut order{*p=map(std::mem::take(p));}
        move_file(&path,&dest,false)?;
        if order!=self.folder_order {
            if let Err(err)=self.save_order(&order){
                move_file(&dest,&path,false).map_err(|_|"保存顺序失败，且无法撤销移动，请按 F5 重新扫描")?;
                return Err(err)
            }
            self.folder_order=order;
        }
        self.dirs=std::mem::take(&mut self.dirs).into_iter().map(map).collect();
        self.items=self.items.drain().map(|(k,mut m)|{
            let key=map(k);
            m.index(&key);
            (key,m)
        }).collect();
        self.missing=self.missing.drain().map(|(key,m)|{
            let key=match key.strip_prefix(MISSING).and_then(|k|k.split_once('/')){
                Some((id,path))=>format!("{MISSING}{id}/{}",map(path.to_owned())),
                None=>key
            };
            (key,m)
        }).collect();
        Ok(())
    }
    pub fn folder(&mut self, op: &str, dir: &str, name: &str) -> Result<String> {
        if !self.dirs.contains(dir) {
            return Err("分类不存在".into());
        }
        let path = checked(&self.root, dir, false)?;
        if op != "create" && dir.is_empty() {
            return Err("不能修改书签库根目录".into());
        }
        if op == "remove" {
            if fs::read_dir(&path)?.next().is_some() {
                return Err("只能删除空文件夹，请先移走里面的文件和子分类".into());
            }
            fs::remove_dir(path)?;
            self.dirs.remove(dir);
            if self.folder_order.iter().any(|d|d==dir){
                self.folder_order.retain(|d|d!=dir);
                self.save_order(&self.folder_order)?;
            }
            return Ok(String::new());
        }
        let name = name.trim();
        component(name)?;
        if name.eq_ignore_ascii_case(DATA) {
            return Err("这是保留的文件夹名".into());
        }
        let new = join(if op == "create" { dir } else { parent(dir) }, name);
        let dest = self.root.join(&new);
        if dest.try_exists()? {
            return Err("已存在同名文件或分类".into());
        }
        match op {
            "create" => {
                fs::create_dir(dest)?;
                self.dirs.insert(new.clone());
            }
            "rename" => self.relocate(dir,&new,self.folder_order.clone())?,
            _ => return Err("未知分类操作".into()),
        }
        Ok(new)
    }
    pub fn bulk_one(&mut self, key: &str, op: &str, data: &Value) -> Result<()> {
        let src = self.verify(key)?;
        let trash = key.starts_with(TRASH);
        if trash != matches!(op, "restore" | "purge") {
            return Err("书签状态已变化".into());
        }
        let m = self.items.get_mut(key).unwrap();
        match op {
            "tag" => {
                m.tags.push(text(data, "tag").to_owned());
                m.tidy_stored()?;
                m.index(key);
                return Ok(());
            }
            "purge" => {
                fs::remove_file(src)?;
                self.items.remove(key);
                self.prune_trash(key);
                return Ok(());
            }
            _ => {}
        }
        let dest = match op {
            "trash" => {
                let mut id = now();
                while self.root.join(format!("{TRASH}{id}/{key}")).try_exists()? {
                    id += 1
                }
                let dest = format!("{TRASH}{id}/{key}");
                checked(&self.root, parent(&dest), true)?;
                dest
            }
            "restore" | "move" => {
                let folder = if trash {
                    parent(original(key))
                } else {
                    text(data, "folder")
                };
                if !trash && !self.dirs.contains(folder) {
                    return Err("分类不存在".into());
                }
                if !trash && parent(key) == folder {
                    return Ok(());
                }
                checked(&self.root, folder, trash)?;
                let mut d = folder;
                while !d.is_empty() {
                    self.dirs.insert(d.into());
                    d = parent(d);
                }
                let proposed = join(folder, key.rsplit('/').next().unwrap());
                if self.root.join(&proposed).try_exists()? {
                    self.free(folder, &self.items[key].title)?
                } else {
                    proposed
                }
            }
            _ => return Err("未知书签操作".into()),
        };
        move_file(&src, &self.root.join(&dest), false)?;
        let mut m = self.items.remove(key).unwrap();
        m.index(&dest);
        self.items.insert(dest, m);
        if trash {
            self.prune_trash(key)
        }
        Ok(())
    }
    fn prune_trash(&self, key: &str) {
        let mut dir = parent(key);
        while dir.starts_with(TRASH) {
            if fs::remove_dir(self.root.join(dir)).is_err() {
                break;
            }
            dir = parent(dir);
        }
    }
}
