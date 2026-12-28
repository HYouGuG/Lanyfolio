use crate::{
    exchange, icons, i18n::Language,
    files::*,
    library::{text, Library, Mark},
};
use rfd::FileDialog;
use serde_json::{json, Value};
use std::{
    env, fs,
    path::{Path, PathBuf},
    process::Command,
    ptr::null,
};
use windows_sys::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};
use winreg::{enums::HKEY_CURRENT_USER, RegKey};

const REG_PATH: &str = r"Software\Classes\lanyfolio";
fn registration() -> String {
    format!("\"{}\" \"%1\"", env::current_exe().unwrap().display())
}
pub(crate) fn registered() -> bool {
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(format!(r"{REG_PATH}\shell\open\command"))
        .and_then(|k| k.get_value::<String, _>(""))
        .is_ok_and(|s| s == registration())
}
fn register(enable: bool) -> Result<()> {
    let hk = RegKey::predef(HKEY_CURRENT_USER);
    if enable {
        if let Ok(k) = hk.open_subkey(REG_PATH) {
            if k.get_value::<String, _>("LanyfolioApp").unwrap_or_default() != "览页" {
                return Err("此协议已被其他应用使用，未覆盖".into());
            }
        }
        let key = hk.create_subkey(REG_PATH)?.0;
        key.set_value("", &"URL:Lanyfolio")?;
        key.set_value("LanyfolioApp", &"览页")?;
        key.set_value("URL Protocol", &"")?;
        key.create_subkey(r"shell\open\command")?
            .0
            .set_value("", &registration())?;
        crate::native::configure(true)?;
    } else if registered() {
        crate::native::configure(false)?;
        hk.delete_subkey_all(REG_PATH)?;
    }
    Ok(())
}
fn chrome_store(lang: Language) -> String {
    format!("https://chromewebstore.google.com/detail/khjbkmaijhdlgjnofhbblefoalambfdi?hl={}", lang.code())
}

fn open_url(raw: &str) -> Result<()> {
    let url = stored_url(raw)?;
    if url==EDGE_SPLIT {
        for key in ["ProgramFiles(x86)","ProgramFiles","LOCALAPPDATA"] {
            if let Some(base)=env::var_os(key) {
                let exe=PathBuf::from(base).join(r"Microsoft\Edge\Application\msedge.exe");
                if exe.is_file(){
                    Command::new(exe).arg(EDGE_SPLIT).spawn()?;
                    return Ok(())
                }
            }
        }
        return Err("此页需要 Microsoft Edge，请复制地址并在 Edge 中打开".into());
    }
    if url.starts_with("file:///") {
        let file=url::Url::parse(&url)?.to_file_path().map_err(|_|"本地路径无效")?;
        if !file.is_file() {return Err("原 HTML 文件不在此位置，请编辑书签更新文件地址".into())}
    }
    let result = unsafe {
        ShellExecuteW(
            std::ptr::null_mut(),
            windows_sys::w!("open"),
            wide(Path::new(&url)).as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        )
    };
    if result as isize <= 32 {
        return Err("打开网址失败，请检查系统默认浏览器".into());
    }
    Ok(())
}
fn reveal(path: &Path, select: bool) -> Result<()> {
    let mut cmd = Command::new("explorer.exe");
    if select {
        cmd.arg("/select,");
    }
    cmd.arg(path).spawn()?;
    Ok(())
}
fn view_mode(value: &str) -> &'static str {
    match value.trim() {
        "list" => "list",
        "compact" => "compact",
        _ => "grid",
    }
}

pub struct App {
    pub(crate) language: Language,
    browsers: Vec<crate::browsers::Browser>,
    appearance: PathBuf,
    config: PathBuf,
    view: PathBuf,
    auto_icons: PathBuf,
    lib: Option<Library>,
}
impl App {
    pub fn new(home: &Path) -> Self {
        Self {
            browsers: Vec::new(),
            language: Language::read(home),
            appearance: home.join("appearance.json"),
            config: home.join("library.json"),
            view: home.join("view.txt"),
            auto_icons: home.join("auto-icons.txt"),
            lib: None,
        }
    }
    fn state(&self) -> Value {
        let library = self.lib.as_ref().map(|lib| {
            let mut data = lib.summary();
            data["warning"] = json!(self.language.warning(&lib.warning));
            if let Some(err) = &lib.groups.error {
                data["groupError"] = json!(self.language.message(err));
            }
            data
        });
        json!({"library":library,"registered":registered(),
            "autoIcons":fs::read_to_string(&self.auto_icons).is_ok_and(|v|v=="on"),
            "mode":view_mode(&fs::read_to_string(&self.view).unwrap_or_default())})
    }
    pub fn icon_source(&self,req:&Value)->Result<url::Url>{
        let lib=self.lib.as_ref().ok_or("请先选择书签文件夹")?;
        let key=text(req,"key");
        if lib.root != Path::new(text(req,"root")) || key.starts_with(TRASH) {
            return Err("书签库已切换或书签已删除".into())
        }
        let url=lib.items.get(key).and_then(|m|icons::origin(&m.url)).ok_or("此书签不支持网站图标")?;
        if icons::host(&url)!=text(req,"host"){return Err("书签地址已更新".into())}
        Ok(url)
    }
    pub fn dispatch(&mut self, req: &Value) -> Result<Value> {
        let lang = self.language;
        let op = text(req, "op");
        match op {
            "chromeStore" => {
                let link = chrome_store(lang);
                if req["copy"] == true {
                    return Ok(json!(link));
                }
                open_url(&link)?;
                return Ok(Value::Null);
            }
            "browsers" => {
                self.browsers=crate::browsers::installed();
                if let Some(order)=fs::read(self.appearance.with_file_name("browser-order.json")).ok()
                    .and_then(|data|serde_json::from_slice::<Vec<String>>(&data).ok()){
                    crate::browsers::restore_order(&mut self.browsers,&order);
                }
                return Ok(Value::Array(self.browsers.iter().map(|b|b.display()).collect()));
            }
            "browserOrder" => {
                let ids:Vec<usize>=serde_json::from_value(req["ids"].clone())?;
                let order=crate::browsers::ordered_keys(&self.browsers,&ids)?;
                atomic(&self.appearance.with_file_name("browser-order.json"),&serde_json::to_vec(&order)?,true)?;
                return Ok(Value::Null);
            }
            "exportSettings" => {
                let Some(path)=FileDialog::new().set_title(lang.tr("导出显示设置")).add_filter("JSON",&["json"])
                    .set_file_name("Lanyfolio-settings.json").save_file() else{return Ok(Value::Null)};
                if !path.extension().is_some_and(|s|s.eq_ignore_ascii_case("json")){return Err("请选择 JSON 文件".into())}
                let prefs=self.dispatch(&json!({"op":"appearance"}))?;
                let mode=view_mode(&fs::read_to_string(&self.view).unwrap_or_default());
                let data=json!({"format":"lanyfolio-settings-1","width":prefs["width"].as_u64().unwrap_or(0),
                    "dark":req["dark"]==true,"mode":mode,"language":lang.code(),
                    "hideUrls":prefs["hideUrls"]==true,"highlightDomains":prefs["highlightDomains"]!=false});
                atomic(&path,&serde_json::to_vec_pretty(&data)?,true)?;
                return Ok(json!(true));
            }
            "importSettings" => {
                let Some(path)=FileDialog::new().set_title(lang.tr("导入显示设置")).add_filter("JSON",&["json"])
                    .pick_file() else{return Ok(Value::Null)};
                if path.metadata()?.len()>8192 {return Err("设置文件过大".into())}
                let mut prefs:Value=serde_json::from_slice(&fs::read(path)?)?;
                // Earlier backups omit language. Unknown locales keep the current choice.
                if !prefs.is_object() { return Err("无法识别显示设置".into()) }
                prefs["language"] = json!(Language::parse(&prefs["language"]).unwrap_or(lang).code());
                let mode=text(&prefs,"mode");
                if prefs["format"]!="lanyfolio-settings-1" || !prefs["dark"].is_boolean()
                    || !prefs["width"].as_u64().is_some_and(|n|n==0||(205..=520).contains(&n))
                    || ["hideUrls","highlightDomains"].iter().any(|k|prefs.get(*k).is_some_and(|v|!v.is_boolean()))
                    || view_mode(mode)!=mode {return Err("无法识别显示设置".into())}
                self.dispatch(&json!({"op":"appearance","language":prefs["language"],"width":prefs["width"],"dark":prefs["dark"],
                    "hideUrls":prefs["hideUrls"],"highlightDomains":prefs["highlightDomains"]}))?;
                atomic(&self.view,mode.as_bytes(),true)?;
                return Ok(prefs);
            }
            "appearance" => {
                if let Some(width)=req["width"].as_u64(){
                    let language = Language::parse(&req["language"]).unwrap_or(lang);
                    let prefs=json!({"language":language.code(),"width":width.min(520),"dark":req["dark"]==true,
                        "hideUrls":req["hideUrls"]==true,"highlightDomains":req["highlightDomains"]!=false});
                    atomic(&self.appearance,&serde_json::to_vec(&prefs)?,true)?;
                    self.language = language;
                    return Ok(prefs);
                }
                let mut prefs = fs::read(&self.appearance).ok()
                    .and_then(|v| serde_json::from_slice::<Value>(&v).ok())
                    .filter(Value::is_object).unwrap_or(json!({}));
                prefs["language"] = json!(lang.code());
                return Ok(prefs);
            }
            "init" => {
                if self.lib.is_none() && self.config.try_exists()? {
                    let root: PathBuf = serde_json::from_slice(&fs::read(&self.config)?)?;
                    self.lib = Some(Library::load(root)?);
                }
                return Ok(self.state());
            }
            "choose" => {
                let mut dialog = FileDialog::new().set_title(lang.tr("选择一个本地文件夹作为书签库"));
                if let Some(lib) = self.lib.as_ref() {
                    dialog = dialog.set_directory(&lib.root)
                }
                let Some(root) = dialog.pick_folder() else {
                    return Ok(Value::Null);
                };
                if root.parent().is_none() || root.to_string_lossy().starts_with(r"\\") {
                    return Err("请选择磁盘上的普通子文件夹".into());
                }
                let lib = Library::load(root)?;
                atomic(&self.config, &serde_json::to_vec(&lib.root)?, true)?;
                self.lib = Some(lib);
                return Ok(self.state());
            }
            "state" => return Ok(self.state()),
            "autoIcons" => {
                let enabled = req["enable"]==true;
                atomic(&self.auto_icons,if enabled {b"on"}else{b"off"},true)?;
                return Ok(json!(enabled));
            }
            "saveIcon" => {
                let site=self.icon_source(req)?;
                let lib=self.lib.as_ref().ok_or("请先选择书签文件夹")?;
                icons::save(&lib.root,&site,text(req,"png"))?;
                return Ok(Value::Null)
            }
            "mode" => {
                let mode = view_mode(text(req, "mode"));
                atomic(&self.view, mode.as_bytes(), true)?;
                return Ok(Value::Null);
            }
            "protocol" => {
                register(req["enable"] == true)?;
                return Ok(json!(registered()));
            }
            "extension" => {
                let folder = env::current_exe()?.parent().unwrap().join("extension");
                if !folder.is_dir() {
                    return Err("请将安装包中的 extension 文件夹放在程序旁边".into());
                }
                reveal(&folder, false)?;
                return Ok(json!(folder));
            }
            _ => {}
        }
        let lib = self.lib.as_mut().ok_or("请先选择书签文件夹")?;
        let key = text(req, "key");
        let folder = text(req, "folder");
        match op {
            "placeFolder" => {
                if lib.root!=Path::new(text(req,"root")){return Err("书签库已切换，请重新拖动".into())}
                let dest=lib.place_folder(folder,text(req,"target"),text(req,"position"),req["confirmed"]==true)?;
                if dest!=folder {lib.commit()?}
                return Ok(json!(dest))
            }
            "newIcon" => {
                if lib.root!=Path::new(text(req,"root")) || key.starts_with(TRASH){return Ok(Value::Null)}
                if let Some(url)=lib.items.get(key).and_then(|m|icons::origin(&m.url)){
                    let dir=checked(&lib.root,&format!("{DATA}/icons"),false).ok();
                    if dir.as_deref().and_then(|p|icons::cached(p,&url)).is_none(){
                        return Ok(json!(icons::host(&url)))
                    }
                }
                return Ok(Value::Null)
            }
            "group" => return lib.change_group(req),
            "refresh" => {
                *lib = Library::load(lib.root.clone())?;
                return Ok(self.state());
            }
            "query" => {
                let mut data=lib.query(req);
                icons::decorate(&lib.root,&mut data);
                return Ok(data)
            },
            "reveal" => {
                if key.is_empty() {
                    reveal(&lib.root, false)?
                } else {
                    reveal(&lib.verify(key)?, true)?
                }
                return Ok(Value::Null);
            }
            "export" => {
                if let Some(path) = FileDialog::new()
                    .set_title(lang.tr("导出浏览器书签"))
                    .add_filter("HTML", &["html"])
                    .set_file_name(lang.tr("览页书签.html"))
                    .save_file()
                {
                    if !path.extension().is_some_and(|e| {
                        e.eq_ignore_ascii_case("html") || e.eq_ignore_ascii_case("htm")
                    }) {
                        return Err("导出文件需要使用 .html 扩展名".into());
                    }
                    atomic(&path, exchange::export(lib, lang).as_bytes(), true)?;
                    return Ok(json!(lang.tr("已导出 HTML 书签")));
                }
                return Ok(Value::Null);
            }
            _ => {}
        }
        // Commit successful work even if a later file in a batch fails.
        let result: Result<Value> = (|| match op {
            "save" => {
                let mut m: Mark = serde_json::from_value(req["item"].clone())?;
                m.added = 0;
                m.visits = 0;
                m.last = 0;
                let dest = lib.save(key, folder, m, req["force"] == true)?;
                Ok(json!(dest))
            }
            "open" => {
                if key.starts_with(TRASH) {
                    return Err("请先恢复书签".into());
                }
                lib.verify(key)?;
                let m = lib.items.get_mut(key).unwrap();
                if let Some(i)=req["browser"].as_u64(){
                    self.browsers.get(i as usize).ok_or("浏览器不可用，请按 F5 刷新")?.open(&m.url)?;
                }else{
                    open_url(&m.url)?;
                }
                m.last = now();
                m.visits = m.visits.saturating_add(1);
                Ok(Value::Null)
            }
            "bulk" => {
                let keys: Vec<String> = serde_json::from_value(req["keys"].clone())?;
                let mut done = 0;
                for k in &keys {
                    if let Err(e) = lib.bulk_one(k, text(req, "action"), req) {
                        let message = match lang {
                            Language::English => format!("Completed {done} before stopping. {}", lang.tr(&e.to_string())),
                            Language::Chinese => format!("已完成 {done} 项，后续操作停止。{e}"),
                        };
                        return Err(message.into());
                    }
                    done += 1;
                }
                Ok(json!(done))
            }
            "folder" => Ok(json!(lib.folder(
                text(req, "action"),
                folder,
                text(req, "name")
            )?)),
            "import" => {
                let Some(path) = FileDialog::new()
                    .set_title(lang.tr("导入浏览器书签"))
                    .add_filter("HTML", &["html", "htm"])
                    .pick_file()
                else {
                    return Ok(Value::Null);
                };
                if fs::metadata(&path)?.len() > 256 * 1024 * 1024 {
                    return Err("文件超过 256 MB，请分批导入".into());
                }
                Ok(json!(exchange::import(lib, &decode(&fs::read(path)?))?))
            }
            _ => Err("无法识别此操作".into()),
        })();
        lib.commit()?;
        result
    }
}
