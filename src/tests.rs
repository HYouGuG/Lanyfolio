use crate::{
    exchange,
    files::*,
    library::{Library, Mark},
};
use serde_json::json;
use std::{
    fs,
    path::PathBuf,
    sync::atomic::{AtomicU64, Ordering},
    time::Instant,
};
struct Temp(PathBuf);
impl Temp {
    fn new() -> Self {
        static N: AtomicU64 = AtomicU64::new(0);
        let path = std::env::temp_dir().join(format!(
            "lanyfolio-测试-{}-{}-{}",
            std::process::id(),
            now(),
            N.fetch_add(1, Ordering::Relaxed)
        ));
        fs::create_dir(&path).unwrap();
        Temp(path)
    }
    fn lib(&self) -> Library {
        Library::load(self.0.clone()).unwrap()
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        if self.0.parent() == Some(std::env::temp_dir().as_path())
            && self
                .0
                .file_name()
                .unwrap()
                .to_string_lossy()
                .starts_with("lanyfolio-测试-")
        {
            fs::remove_dir_all(&self.0).unwrap();
        }
    }
}
fn sample() -> Mark {
    Mark {
        title: "中文/示例 *".into(),
        url: "https://example.org/a?x=1&y=2".into(),
        star: true,
        tags: vec!["资料".into(), "Rust".into()],
        note: "中文笔记 <>\"&".into(),
        ..Default::default()
    }
}
#[test]
fn internet_shortcut_and_cache() {
    let p = Temp::new();
    let mut lib = p.lib();
    let key = lib.save("", "", sample(), false).unwrap();
    lib.commit().unwrap();
    assert!(key.ends_with(".url"));
    let path = p.0.join(&key);
    assert_eq!(
        fs::read_to_string(&path).unwrap(),
        "[InternetShortcut]\r\nURL=https://example.org/a?x=1&y=2\r\n"
    );
    assert!(p.lib().items[&key].star);
    let utf: Vec<u8> = "\u{feff}[InternetShortcut]\r\nUrl=https://example.org/新页面\r\n"
        .encode_utf16()
        .flat_map(u16::to_le_bytes)
        .collect();
    fs::write(&path, utf).unwrap();
    assert!(lib.verify(&key).is_err());
    assert!(p.lib().items[&key].url.contains("%E6%96%B0"));
    fs::remove_file(path).unwrap();
    assert!(p.lib().items.is_empty());
}
#[test]
fn explorer_moves_and_renames() {
    let p = Temp::new();
    let mut l = p.lib();
    let before = l.save("", "", sample(), false).unwrap();
    l.commit().unwrap();
    fs::create_dir(p.0.join("外部移动")).unwrap();
    let after = "外部移动/更新标题.url";
    fs::rename(p.0.join(before), p.0.join(after)).unwrap();
    let moved = p.lib();
    let m = &moved.items[after];
    assert_eq!(m.title, "更新标题");
    assert_eq!(m.note, sample().note);
    assert!(m.star);
    assert_eq!(moved.query(&json!({"q":"更新标题 笔记"}))["total"], 1);
}
#[test]
fn system_language_and_chrome_store_follow_the_desktop_locale() {
    use crate::{desktop::App, Language};
    let home = Temp::new();
    let mut app = App::new(&home.0);
    for (id, expected) in [(0x0804,"zh-CN"), (0x0404,"zh-CN"), (0x0409,"en"), (0x0407,"en")] {
        app.language = Language::from_windows_id(id);
        let link = app.dispatch(&json!({"op":"chromeStore","copy":true,"url":"https://example.org/"})).unwrap();
        assert_eq!(link, format!("https://chromewebstore.google.com/detail/khjbkmaijhdlgjnofhbblefoalambfdi?hl={expected}"));
    }
    assert!(!home.0.join("library.json").exists());
}

#[test]
fn language_persists_across_restarts_and_legacy_settings() {
    use crate::{desktop::App, Language};
    let home = Temp::new();
    let path = home.0.join("appearance.json");
    fs::write(&path, br#"{"width":240,"dark":true}"#).unwrap();
    let mut app = App::new(&home.0);
    let read = json!({"op":"appearance"});
    assert_eq!(app.dispatch(&read).unwrap()["language"], Language::default().code());
    let mut prefs = json!({"op":"appearance","language":"en","width":240,"dark":true,
        "hideUrls":true,"highlightDomains":false});
    let saved = app.dispatch(&prefs).unwrap();
    assert_eq!(saved["language"], "en");
    let mut app = App::new(&home.0);
    assert_eq!(app.dispatch(&read).unwrap(), saved);
    assert_eq!(app.language.title(), "Lanyfolio · Local bookmark manager");
    assert_eq!(app.language.tr("书签不存在，请刷新"), "Bookmark not found. Refresh to continue.");
    prefs.as_object_mut().unwrap().remove("language");
    assert_eq!(app.dispatch(&prefs).unwrap(), saved);
    prefs["language"] = json!("not-a-locale");
    assert_eq!(app.dispatch(&prefs).unwrap(), saved);
    prefs["language"] = json!("zh-CN");
    app.dispatch(&prefs).unwrap();
    assert_eq!(Language::read(&home.0), Language::Chinese);
    assert!(!home.0.join("library.json").exists());
}

#[test]
fn translated_messages_and_exports_preserve_user_text() {
    let lang = crate::Language::English;
    let dir = Temp::new();
    let mut lib = dir.lib();
    let mut item = sample();
    item.title = "览页书签".into();
    item.note = "软件设置".into();
    lib.save("", "", item, false).unwrap();
    let html = exchange::export(&lib, lang);
    assert!(html.contains("<TITLE>Lanyfolio bookmarks</TITLE>"));
    assert!(html.contains(">览页书签</A>") && html.contains("DATA-NOTE=\"软件设置\""));
    assert_eq!(lang.message("常用分组读取失败，原文件已保留。存在同名分组"),
        "Couldn’t read quick groups. The original file was kept. Duplicate group name.");
    let page = crate::embedded_html();
    assert!(page.contains("01  Your first library"));
    for token in ["__GUIDE_EN__", "__CHANGES_EN__", "/*ENGLISH*/", "/*I18N*/"] {
        assert!(!page.contains(token));
    }
}

#[test]
fn desktop_commands() {
    let p = Temp::new();
    let home = Temp::new();
    fs::write(
        home.0.join("library.json"),
        serde_json::to_vec(&p.0).unwrap(),
    )
    .unwrap();
    let mut app = crate::desktop::App::new(&home.0);
    app.dispatch(&json!({"op":"init"})).unwrap();
    app.dispatch(&json!({"op":"mode","mode":"list"})).unwrap();
    let key = app.dispatch(&json!({"op":"save","item":sample()})).unwrap();
    app.dispatch(&json!({"op":"bulk","keys":[key],"action":"tag","tag":"已读"}))
        .unwrap();
    let mut app = crate::desktop::App::new(&home.0);
    let state = app.dispatch(&json!({"op":"init"})).unwrap();
    assert_eq!(state["mode"], "list");
    assert_eq!(state["library"]["tags"]["已读"], 1);
    assert_eq!(
        app.dispatch(&json!({"op":"query","tag":"已读"})).unwrap()["total"],
        1
    );
}
#[test]
fn direct_folder_excludes_children_before_search_and_paging() {
    let dir = Temp::new();
    let mut lib = dir.lib();
    lib.folder("create", "", "收藏夹栏").unwrap();
    lib.folder("create", "收藏夹栏", "Game").unwrap();
    lib.folder("create", "收藏夹栏/Game", "攻略").unwrap();
    for (folder,title) in [("收藏夹栏","直属"),("收藏夹栏/Game","游戏"),("收藏夹栏/Game/攻略","教程")] {
        lib.save("",folder,Mark { title:title.into(), ..sample() },true).unwrap();
    }
    let mut q=json!({"view":"folder","folder":"收藏夹栏"});
    assert_eq!(lib.query(&q)["total"],3);
    q["directOnly"]=json!(true);
    let data=lib.query(&q);
    assert_eq!(data["total"],1);
    assert_eq!(data["items"][0]["item"]["title"], "直属");
    q["q"]=json!("游戏");
    assert_eq!(lib.query(&q)["total"],0);
    q["folder"]=json!("收藏夹栏/Game");
    assert_eq!(lib.query(&q)["total"],1);
    assert!(!dir.0.join("收藏夹栏/本级书签").exists());
}
#[test]
fn bookmark_view_persists_across_restarts() {
    let home = Temp::new();
    let mut app = crate::desktop::App::new(&home.0);
    assert_eq!(app.dispatch(&json!({"op":"init"})).unwrap()["mode"], "grid");
    for mode in ["compact", "list", "grid", "compact"] {
        app.dispatch(&json!({"op":"mode", "mode":mode})).unwrap();
        app = crate::desktop::App::new(&home.0);
        assert_eq!(app.dispatch(&json!({"op":"init"})).unwrap()["mode"], mode);
    }
    fs::write(home.0.join("view.txt"), "unknown").unwrap();
    assert_eq!(app.dispatch(&json!({"op":"state"})).unwrap()["mode"], "grid");
}
#[test]
fn quick_groups_follow_individual_shortcuts_and_reopen() {
    let dir = Temp::new();
    let mut lib = dir.lib();
    let first = lib.save("", "", sample(), false).unwrap();
    let other = lib.save("", "", sample(), true).unwrap();
    lib.commit().unwrap();
    let original_file = fs::read(dir.0.join(&first)).unwrap();
    let create = json!({"action":"create","name":" 工作 ","keys":[first,first]});
    assert_eq!(lib.change_group(&create).unwrap()["added"], 1);
    assert!(lib.change_group(&create).is_err());
    assert!(lib.change_group(&json!({"action":"create","name":"  ","keys":[]})).is_err());
    assert!(lib.change_group(&json!({"action":"add","group":"工作","keys":[other,"不存在"]})).is_err());
    assert_eq!(lib.query(&json!({"excludeGroup":"工作"}))["items"][0]["key"], other);
    assert_eq!(fs::read(dir.0.join(&first)).unwrap(), original_file);
    lib.change_group(&json!({"action":"create","name":"阅读","keys":[other,first]})).unwrap();
    lib.change_group(&json!({"action":"first","group":"阅读","key":first})).unwrap();
    lib.change_group(&json!({"action":"move","group":"阅读","to":0})).unwrap();
    lib.change_group(&json!({"action":"rename","group":"工作","name":"每日工作"})).unwrap();
    let all = json!({"view":"groups"});
    let mut lib = dir.lib();
    assert_eq!(lib.groups.names(), ["阅读","每日工作"]);
    let ext=crate::groups::for_extension(&dir.0).unwrap();
    assert_eq!(ext[0]["name"],"阅读");
    assert_eq!(ext[0]["links"].as_array().unwrap().len(),2);
    assert_eq!(ext[1]["links"][0],json!({"title":sample().title,"url":sample().url}));
    assert_eq!(lib.query(&all)["items"][0]["key"], first);
    assert_eq!(lib.query(&all)["total"],3);
    assert_eq!(lib.query(&json!({"view":"groups","q":"每日 笔记"}))["total"],1);
    lib.folder("create","","资料").unwrap();
    let changed = Mark { title:"改名".into(), ..sample() };
    let moved = lib.save(&first,"资料",changed,true).unwrap();
    lib.folder("rename","资料","新分类").unwrap();
    let moved = moved.replacen("资料/", "新分类/", 1);
    assert_eq!(lib.query(&all)["items"][2]["key"],moved);
    lib.bulk_one(&moved,"trash",&json!({})).unwrap();
    lib.commit().unwrap();
    let mut lib = dir.lib();
    assert_eq!(lib.query(&all)["total"],1);
    let trash = lib.items.keys().find(|k| k.starts_with(TRASH)).unwrap().clone();
    lib.bulk_one(&trash,"restore",&json!({})).unwrap();
    lib.commit().unwrap();
    assert_eq!(lib.query(&all)["total"],3);
    lib.change_group(&json!({"action":"detach","group":"阅读","key":moved})).unwrap();
    lib.change_group(&json!({"action":"remove","group":"阅读"})).unwrap();
    let lib = dir.lib();
    assert_eq!(lib.query(&all)["items"][0]["key"],moved);
    assert_eq!(lib.query(&all)["total"],1);
    assert_eq!(lib.items.len(),2);
    assert!(lib.verify(&other).is_ok() && lib.verify(&moved).is_ok());
}

#[test]
fn quick_group_paging_and_layout() {
    let dir = Temp::new();
    let mut lib = dir.lib();
    let keys: Vec<_> = (0..33).map(|i| lib.save("", "", Mark {
        title:format!("资料 {i}"),..sample()
    },true).unwrap()).collect();
    lib.change_group(&json!({"action":"create","name":"常用","keys":keys})).unwrap();
    let page = lib.query(&json!({"view":"groups","groupPages":{"常用":1}}));
    assert_eq!(page["items"].as_array().unwrap().len(),3);
    assert_eq!(page["items"][0]["key"],keys[30]);
    lib.change_group(&json!({"action":"layout","layout":[{"name":"常用","column":2}]})).unwrap();
    assert!(lib.change_group(&json!({"action":"layout","layout":[]})).is_err());
    let lib = dir.lib();
    let page = lib.query(&json!({"view":"groups"}));
    assert_eq!(page["groups"][0]["column"],2);
    assert_eq!(page["items"].as_array().unwrap().len(),30);
    let matches = lib.query(&json!({"view":"groups","q":"资料 32"}));
    assert_eq!(matches["items"][0]["key"],keys[32]);
    assert_eq!(lib.query(&json!({"view":"groups"}))["items"],page["items"]);
    let path = dir.0.join(DATA).join("groups.json");
    fs::write(&path, b"broken").unwrap();
    let mut lib = dir.lib();
    assert!(lib.groups.error.is_some());
    assert!(lib.change_group(&json!({"action":"create","name":"工作","keys":[]})).is_err());
    assert_eq!(fs::read(path).unwrap(), b"broken");
    assert_eq!(lib.items.len(),33);
}
#[test]
fn cached_website_icons() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let library = Temp::new();
    let home = Temp::new();
    fs::write(home.0.join("library.json"), serde_json::to_vec(&library.0).unwrap()).unwrap();
    let mut app = crate::desktop::App::new(&home.0);
    assert_eq!(app.dispatch(&json!({"op":"init"})).unwrap()["autoIcons"], false);
    let key = app.dispatch(&json!({"op":"save","item":sample()})).unwrap();
    let lookup=json!({"op":"newIcon","key":key,"root":library.0});
    assert_eq!(app.dispatch(&lookup).unwrap(),"example.org");
    let mut second = sample();
    second.url = "https://example.org/other".into();
    app.dispatch(&json!({"op":"save","item":second})).unwrap();
    let query = json!({"op":"query"});
    let page = app.dispatch(&query).unwrap();
    assert_eq!(page["items"][0]["iconHost"], "example.org");
    assert!(page["icons"]["example.org"].is_null());
    assert!(!library.0.join(DATA).join("icons").exists());
    let png = format!("data:image/png;base64,{}", STANDARD.encode(include_bytes!("../extension/icon32.png")));
    let mut save = json!({"op":"saveIcon","key":key,"host":"example.org","root":library.0,"png":png});
    assert_eq!(app.icon_source(&save).unwrap().as_str(),"https://example.org/");
    app.dispatch(&save).unwrap();
    assert!(app.dispatch(&lookup).unwrap().is_null());
    assert!(library.0.join(DATA).join("icons/site-example.org.png").is_file());
    for (key, value) in [("root",json!(home.0)),("host",json!("example.com")),("png",json!("data:image/png;base64,AA=="))] {
        let old = std::mem::replace(&mut save[key], value);
        assert!(app.dispatch(&save).is_err());
        save[key] = old;
    }
    app.dispatch(&json!({"op":"autoIcons","enable":true})).unwrap();
    let mut reopened = crate::desktop::App::new(&home.0);
    assert_eq!(reopened.dispatch(&json!({"op":"init"})).unwrap()["autoIcons"],true);
    let page = reopened.dispatch(&query).unwrap();
    assert_eq!(page["icons"],json!({"example.org":png}));
    assert_eq!(page["total"],2);
}
#[test]
fn organize_restore_and_delete() {
    let p = Temp::new();
    let mut l = p.lib();
    l.folder("create", "", "资料库").unwrap();
    l.folder("create", "资料库", "艺术").unwrap();
    let key = l.save("", "", sample(), false).unwrap();
    l.bulk_one(&key, "move", &json!({"folder":"资料库/艺术"}))
        .unwrap();
    assert!(l.folder("remove", "资料库", "").is_err());
    l.folder("rename", "资料库", "素材").unwrap();
    let key = format!("素材/艺术/{key}");
    l.bulk_one(&key, "trash", &json!({})).unwrap();
    l.commit().unwrap();
    let mut l = p.lib();
    assert_eq!(l.summary()["counts"][5], 1);
    let k = l.items.keys().next().unwrap().clone();
    l.folder("remove", "素材/艺术", "").unwrap();
    l.bulk_one(&k, "restore", &json!({})).unwrap();
    let mut m = l.items[&key].clone();
    m.url = "https://example.com/".to_owned();
    m.title = "示例".to_owned();
    let redir = l.save(&key, "", m, true).unwrap();
    assert!(!p.0.join(key).exists());
    assert_eq!(
        read_shortcut(&p.0.join(&redir)).unwrap(),
        "https://example.com/"
    );
    l.bulk_one(&redir, "trash", &json!({})).unwrap();
    let k = l.items.keys().next().unwrap().clone();
    l.bulk_one(&k, "purge", &json!({})).unwrap();
    assert!(p.lib().items.is_empty())
}
#[test]
fn duplicates_and_search() {
    let p = Temp::new();
    let mut l = p.lib();
    let a = l.save("", "", sample(), false).unwrap();
    assert!(l.save("", "", sample(), false).is_err());
    let b = l.save("", "", sample(), true).unwrap();
    assert_ne!(a, b);
    l.commit().unwrap();
    assert_eq!(
        l.query(&json!({"view":"duplicates","q":"Rust 笔记 EXAMPLE"}))["total"],
        2
    );
    assert_eq!(l.query(&json!({"tag":"资料"}))["total"], 2);
    assert_eq!(l.query(&json!({"tag":"no"}))["total"], 0);
}
#[test]
fn browser_urls() {
    let (title,u)=capture("lanyfolio://add?title=%E4%BD%A0%E5%A5%BD%20%26%20%22Test%22&url=https%3A%2F%2Fexample.com%2Fa%3Fx%3D1%26y%3D%2520%23top").unwrap();
    assert_eq!(title, "你好 & \"Test\"");
    assert_eq!(u, "https://example.com/a?x=1&y=%20#top");
    for raw in [
        "lanyfolio://delete?url=https://example.com",
        "lanyfolio://add?url=file:///a",
        "lanyfolio://add?url=javascript:alert(1)",
        "lanyfolio://add?url=https://example.com/%0AURL=foo",
    ] {
        assert!(capture(raw).is_err())
    }
    for name in ["CON", ".", "a:b", "..", "var.", "b\\c", "f/g", "NUL.txt"] {
        assert!(component(name).is_err());
        assert!(component(&clean_name(name)).is_ok())
    }
}
#[test]
fn highlight_only_the_site_domain() {
    let p = Temp::new();
    let mut l = p.lib();
    for (i,(url, domain)) in [
        ("https://www.bilibili.com/video/x", Some("bilibili.com")),
        ("https://space.bilibili.com:8888/123", Some("bilibili.com")),
        ("https://news.example.com.cn/?q=bilibili.com", Some("example.com.cn")),
        ("https://pages.user.github.io/", Some("user.github.io")),
        ("http://127.0.0.1:8080/", Some("127.0.0.1")),
        ("http://[::1]:8080/", Some("[::1]")),
        ("http://localhost/", Some("localhost")),
        (EDGE_SPLIT, None),
        ("file:///D:/site.html", None),
    ].into_iter().enumerate() {
        let title = format!("site-{i}");
        let m = Mark { title: title.clone(), url: url.into(), ..Mark::default() };
        l.save("", "", m, false).unwrap();
        let result = l.query(&json!({"q":title}));
        let row = &result["items"][0];
        assert_eq!(row["domain"].as_str(), domain);
        assert_eq!(row["item"]["url"], url);
    }
}
#[test]
fn domain_sort_groups_subdomains_and_sorts_titles_before_paging() {
    let p = Temp::new();
    let mut l = p.lib();
    let rows = [
        ("Local", "file:///D:/site.html"),
        ("Z", "https://space.bilibili.com:8888/1"),
        ("B", "http://a.example.com.cn/"),
        ("A", "https://www.bilibili.com/2"),
        ("C", "https://z.apple.com/"),
        ("Edge", EDGE_SPLIT),
    ];
    for (title, url) in rows {
        let m = Mark { title: title.into(), url: url.into(), ..Mark::default() };
        l.save("", "", m, false).unwrap();
    }
    l.commit().unwrap();
    let mut l = p.lib();
    let result = l.query(&json!({"sort":"domain"}));
    let titles: Vec<_> = result["items"].as_array().unwrap().iter()
        .map(|row| row["item"]["title"].as_str().unwrap()).collect();
    assert_eq!(titles, ["C", "A", "Z", "B", "Edge", "Local"]);

    for i in 0..60 {
        let m = Mark {
            title: format!("T{i:02}"),
            url: format!("https://{i}.bilibili.com/"),
            ..Mark::default()
        };
        l.save("", "", m, false).unwrap();
    }
    let page = l.query(&json!({"sort":"domain","page":1}));
    assert_eq!(page["items"][0]["item"]["title"], "T58");
    assert_eq!(page["items"][1]["item"]["title"], "T59");
    assert_eq!(page["items"][2]["item"]["title"], "Z");
    assert_eq!(page["items"][3]["domain"], "example.com.cn");
}

#[test]
fn domain_sort_keeps_exact_duplicates_together() {
    let p = Temp::new();
    let mut l = p.lib();
    for (title, suffix) in [("A", 1), ("B", 2), ("C", 1), ("D", 2)] {
        let m = Mark {
            title: title.into(),
            url: format!("https://example.com/{suffix}"),
            ..Mark::default()
        };
        l.save("", "", m, true).unwrap();
    }
    l.commit().unwrap();
    let result = l.query(&json!({"view":"duplicates","sort":"domain"}));
    let items = result["items"].as_array().unwrap();
    assert_eq!(items.len(), 4);
    assert_eq!(items[0]["item"]["url"], items[1]["item"]["url"]);
    assert_eq!(items[2]["item"]["url"], items[3]["item"]["url"]);
}

#[test]
fn edge_special_favorites_and_local_pages() {
    let p=Temp::new();
    let mut l=p.lib();
    for (i,addr) in [EDGE_SPLIT,"file:///D:/saved%20pages/notes.html"].iter().enumerate() {
        let mut m=sample();
        m.url=addr.to_string();
        m.title=format!("历史书签 {i}");
        let k=l.save("","",m,false).unwrap();
        assert_eq!(read_shortcut(&p.0.join(&k)).unwrap(),*addr);
        assert!(capture(&format!("lanyfolio://add?url={addr}")).is_err());
    }
    l.commit().unwrap();
    let restored=p.lib();
    assert_eq!(restored.summary()["counts"][0],2);
    for addr in ["file:///C:/folder/tool.exe","file://host/share/n.html","edge://settings/","javascript:void(0)"]{
        assert!(stored_url(addr).is_err());
    }
}
#[test]
fn html_exchange() {
    let p = Temp::new();
    let mut l = p.lib();
    l.folder("create", "", "图片 & 设计").unwrap();
    l.save("", "图片 & 设计", sample(), false).unwrap();
    let html = exchange::export(&l, crate::Language::Chinese);
    let q = Temp::new();
    let mut dst = q.lib();
    exchange::import(&mut dst, &html).unwrap();
    exchange::import(&mut dst, &html).unwrap();
    let m = dst.items.values().next().unwrap();
    assert_eq!(dst.items.len(), 1);
    assert_eq!(m.url, sample().url);
    assert_eq!(m.note, sample().note);
    assert!(m.star);
    assert!(dst.dirs.contains("图片 & 设计"));
    exchange::import(&mut dst,r#"<DL><p><DT><H3>书签栏</H3><DL><p><DT><A HREF="https://rust-lang.org/">语言</A><DT><A HREF="javascript:alert(1)">unsafe</A></DL></DL>"#).unwrap();
    assert_eq!(dst.items.len(), 2);
    assert!(dst.dirs.contains("书签栏"));
}
#[test]
fn directory_boundaries() {
    let p = Temp::new();
    let mut l = p.lib();
    for k in ["..", "C:", "foo/bar", DATA, r"foo\bar"] {
        assert!(l.folder("create", "", k).is_err())
    }
    assert!(l.save("", "../outside", sample(), false).is_err());
    fs::write(p.0.join("other.txt"), "keep").unwrap();
    assert!(l.bulk_one("other.txt", "purge", &json!({})).is_err());
    assert!(p.0.join("other.txt").is_file());
}
#[test]
#[ignore = "writes 10,000 shortcuts to an isolated test folder"]
fn scale() {
    let p = Temp::new();
    let mut l = p.lib();
    let start = Instant::now();
    for j in 0..50 {
        let folder = format!("分类{j}");
        l.folder("create", "", &folder).unwrap();
        for i in 0..200 {
            let m = Mark {
                title: format!("文档 {j}-{i}"),
                url: format!("https://example.com/{j}/{i}"),
                ..sample()
            };
            l.save("", &folder, m, true).unwrap();
        }
    }
    l.commit().unwrap();
    drop(l);
    eprintln!("write {:?}", start.elapsed());
    let start = Instant::now();
    let l = p.lib();
    eprintln!("reload {:?}", start.elapsed());
    let start = Instant::now();
    let data = l.query(&json!({"q":"文档 rust","page":166}));
    assert_eq!(data["total"], 10000);
    assert_eq!(data["items"].as_array().unwrap().len(), 40);
    eprintln!("search + pagination {:?}", start.elapsed());
}

#[test]
fn grouped_shortcuts_survive_missing_scans_and_reject_ambiguous_returns(){
    for case in ["original","moved","duplicate","wrong_url"]{
        let dir=Temp::new();
        let outside=Temp::new();
        let mut lib=dir.lib();
        let key=lib.save("","",sample(),false).unwrap();
        lib.commit().unwrap();
        lib.change_group(&json!({"action":"create","name":"A","keys":[key]})).unwrap();
        let id=lib.items[&key].quick_id.unwrap();
        let staged=outside.0.join("staged.url");
        fs::rename(dir.0.join(&key),&staged).unwrap();
        for _ in 0..3 {
            assert!(dir.lib().items.is_empty());
            assert_eq!(crate::groups::for_extension(&dir.0).unwrap()[0]["links"],json!([]));
        }
        let target=if case=="moved" || case=="duplicate" {
            fs::create_dir(dir.0.join("资料")).unwrap();
            "资料/new.url"
        }else{&key};
        if case=="duplicate"{
            fs::copy(&staged,dir.0.join("duplicate.url")).unwrap();
        }
        if case=="wrong_url"{
            crate::files::write_shortcut(&dir.0.join(target),"https://other.example/",false).unwrap();
        }else{
            fs::rename(&staged,dir.0.join(target)).unwrap();
        }
        let after=dir.lib();
        if case=="wrong_url" || case=="duplicate" {
            assert!(after.items.values().all(|m|m.quick_id.is_none()));
            assert_eq!(after.query(&json!({"view":"groups"}))["total"],0);
            if case=="wrong_url"{
                fs::rename(dir.0.join(target),outside.0.join("other.url")).unwrap();
                fs::rename(&staged,dir.0.join(target)).unwrap();
                assert_eq!(dir.lib().items[target].quick_id,Some(id));
            }
            continue;
        }
        assert_eq!(after.items[target].quick_id,Some(id));
        assert_eq!(dir.lib().items[target].note,sample().note);
        assert_eq!(crate::groups::for_extension(&dir.0).unwrap()[0]["links"][0]["url"],sample().url);
    }
}

#[test]
fn drag_folder_order_confirmation_and_nested_metadata(){
    let dir=Temp::new();
    let mut l=dir.lib();
    for name in ["A","B","C"]{l.folder("create","",name).unwrap();}
    l.folder("create","A","sub").unwrap();
    l.folder("create","A","more").unwrap();
    let key=l.save("","A/sub",sample(),false).unwrap();
    l.change_group(&json!({"action":"create","name":"test","keys":[key]})).unwrap();
    let id=l.items[&key].quick_id;
    l.place_folder("C","A","before",false).unwrap();
    l.place_folder("A/more","A/sub","after",false).unwrap();
    let mut l=dir.lib();
    let order=l.summary()["folderOrder"].clone();
    assert_eq!(order,json!(["C","A","A/sub","A/more","B"]));
    assert!(l.place_folder("A","B","inside",false).is_err());
    assert!(l.place_folder("A","A/sub","inside",true).is_err());
    assert!(l.place_folder("A","../bad","inside",true).is_err());
    assert!(dir.0.join(&key).is_file());
    l.folder("create","B","A").unwrap();
    assert!(l.place_folder("A","B","inside",true).is_err());
    l.folder("remove","B/A","").unwrap();
    assert_eq!(l.place_folder("A","B","inside",true).unwrap(),"B/A");
    l.commit().unwrap();
    let mut l=dir.lib();
    assert!(!dir.0.join(&key).exists());
    assert_eq!(l.items[&format!("B/{key}")].quick_id,id);
    assert_eq!(l.query(&json!({"view":"groups"}))["total"],1);
    assert_eq!(l.summary()["folderOrder"],json!(["C","B/A/sub","B/A/more","B","B/A"]));
    assert!(l.place_folder("B/A","C","before",false).is_err());
    assert_eq!(l.place_folder("B/A","C","before",true).unwrap(),"A");
    assert!(dir.0.join(&key).is_file());
    l.folder("rename","A","X").unwrap();
    l.commit().unwrap();
    assert_eq!(dir.lib().summary()["folderOrder"],json!(["X","C","X/sub","X/more","B"]));
}

#[test]
fn group_url_recovery_across_rebuilt_folders() {
    for case in ["fresh", "indexed", "two_copies", "two_sources", "different_query", "occupied", "trash"] {
        let dir = Temp::new();
        let mut lib = dir.lib();
        lib.folder("create", "", "旧分类").unwrap();
        let old = lib.save("", "旧分类", sample(), false).unwrap();
        let mut keys = vec![old.clone()];
        if case == "two_sources" {
            keys.push(lib.save("", "旧分类", sample(), true).unwrap());
        }
        lib.change_group(&json!({"action":"create","name":"设计","keys":keys})).unwrap();
        let id = lib.items[&old].quick_id.unwrap();
        for key in keys { fs::remove_file(dir.0.join(key)).unwrap(); }
        fs::remove_dir(dir.0.join("旧分类")).unwrap();
        let mut lib = dir.lib();
        lib.folder("create", "", "新目录").unwrap();
        lib.folder("create", "新目录", "子目录").unwrap();
        let mut mark=sample();
        mark.title="重新整理".into();
        mark.note="保留新备注".into();
        if case=="different_query" {mark.url.push_str("&page=2");}
        let key=lib.save("", "新目录/子目录", mark, true).unwrap();
        if case=="two_copies" {lib.save("", "新目录", sample(),true).unwrap();}
        if case=="occupied" {
            lib.change_group(&json!({"action":"create","name":"其他","keys":[key]})).unwrap();
        }
        if case=="trash" {lib.bulk_one(&key,"trash",&json!({})).unwrap();}
        if case=="fresh" {
            // Change file size so the move fingerprint cannot match.
            fs::write(dir.0.join(&key),format!("[InternetShortcut]\r\nURL={}\r\nIconIndex=1\r\n",sample().url)).unwrap();
        } else {
            lib.commit().unwrap();
        }
        for _ in 0..2 {
            let lib=dir.lib();
            let expected=matches!(case,"fresh"|"indexed");
            let groups=crate::groups::for_extension(&dir.0).unwrap();
            assert_eq!(groups[0]["links"].as_array().unwrap().len(),expected as usize,"{case}");
            assert_eq!(lib.items.values().filter(|m|m.quick_id==Some(id)).count(),expected as usize,"{case}");
            if expected {
                assert_eq!(lib.items[&key].quick_id,Some(id));
                assert_eq!(lib.query(&json!({"view":"groups"}))["total"],1);
                if case=="indexed" { assert_eq!(lib.items[&key].note,"保留新备注"); }
            }
        }
    }
}

#[test]
fn groups_upgrade_old_ids_and_remove_only_orphans() {
    let dir=Temp::new();
    let mut lib=dir.lib();
    let key=lib.save("","",sample(),false).unwrap();
    lib.change_group(&json!({"action":"create","name":"工作","keys":[key]})).unwrap();
    let id=lib.items[&key].quick_id.unwrap();
    let file=dir.0.join(DATA).join("groups.json");
    let legacy=json!([{"name":"工作","expanded":true,"members":[999,id,id,123]}]);
    fs::write(&file,serde_json::to_vec(&legacy).unwrap()).unwrap();
    let mut lib=dir.lib();
    let saved:serde_json::Value=serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
    assert_eq!(saved[0]["members"],json!([id]));
    assert_eq!(saved[0]["sources"][id.to_string()]["url"],sample().url);
    lib.change_group(&json!({"action":"create","name":"学习","keys":[key]})).unwrap();
    lib.change_group(&json!({"action":"detach","group":"工作","key":key})).unwrap();
    assert_eq!(dir.lib().items[&key].quick_id,Some(id));
    lib.change_group(&json!({"action":"remove","group":"学习"})).unwrap();
    assert_eq!(dir.lib().items[&key].quick_id,None);
    assert!(dir.0.join(key).is_file());
}

#[test]
fn group_sources_rebuild_index_with_duplicate_urls_and_purge() {
    let dir=Temp::new();
    let mut lib=dir.lib();
    let first=lib.save("","",sample(),false).unwrap();
    let second=lib.save("","",sample(),true).unwrap();
    lib.change_group(&json!({"action":"create","name":"参考","keys":[first,second]})).unwrap();
    let index=dir.0.join(DATA).join("index.json");
    fs::remove_file(&index).unwrap();
    let mut lib=dir.lib();
    let q=json!({"view":"groups"});
    assert_eq!(lib.query(&q)["items"][0]["key"],first);
    assert_eq!(lib.query(&q)["items"][1]["key"],second);
    assert!(!lib.items[&first].title.is_empty());
    let mut rebuilt:serde_json::Value=serde_json::from_slice(&fs::read(&index).unwrap()).unwrap();
    for mark in rebuilt.as_object_mut().unwrap().values_mut(){
        mark.as_object_mut().unwrap().remove("quick_id");
    }
    rebuilt[&first]["note"]=json!("保留新备注");
    fs::write(&index,serde_json::to_vec(&rebuilt).unwrap()).unwrap();
    lib=dir.lib();
    assert_eq!(lib.query(&q)["items"][0]["key"],first);
    assert_eq!(lib.query(&q)["items"][1]["key"],second);
    assert_eq!(lib.items[&first].note,"保留新备注");
    lib.bulk_one(&second,"trash",&json!({})).unwrap();
    lib.commit().unwrap();
    fs::remove_file(&index).unwrap();
    let mut lib=dir.lib();
    let trashed=lib.items.keys().find(|k|k.starts_with(TRASH)).unwrap().clone();
    assert_eq!(lib.query(&q)["total"],1);
    assert!(lib.items[&trashed].quick_id.is_some());
    lib.bulk_one(&trashed,"purge",&json!({})).unwrap();
    lib.commit().unwrap();
    assert_eq!(dir.lib().groups.members("参考").len(),1);
}

#[test]
fn group_sources_follow_edits_then_rebuild_after_missing_scan() {
    let dir=Temp::new();
    let mut lib=dir.lib();
    let key=lib.save("","",sample(),false).unwrap();
    lib.change_group(&json!({"action":"create","name":"常用","keys":[key]})).unwrap();
    let changed=Mark{title:"新标题".into(),url:"https://example.org/edited".into(),..sample()};
    let key=lib.save(&key,"",changed,false).unwrap();
    lib.commit().unwrap();
    let outside=Temp::new();
    let temp=outside.0.join("temp.url");
    fs::rename(dir.0.join(&key),&temp).unwrap();
    fs::remove_file(dir.0.join(DATA).join("index.json")).unwrap();
    assert!(dir.lib().items.is_empty());
    assert_eq!(dir.lib().groups.members("常用").len(),1);
    fs::create_dir(dir.0.join("新目录")).unwrap();
    fs::rename(&temp,dir.0.join("新目录/重新命名.url")).unwrap();
    let lib=dir.lib();
    assert_eq!(lib.query(&json!({"view":"groups"}))["items"][0]["key"],"新目录/重新命名.url");
    assert_eq!(crate::groups::for_extension(&dir.0).unwrap()[0]["links"][0]["url"],"https://example.org/edited");
}

#[test]
fn reorder_group_only_and_keep_sources(){
    let dir=Temp::new();
    let mut lib=dir.lib();
    let a=lib.save("","",sample(),false).unwrap();
    let b=lib.save("","",sample(),true).unwrap();
    let c=lib.save("","",sample(),true).unwrap();
    for name in ["A","B"]{
        lib.change_group(&json!({"action":"create","name":name,"keys":[a,b,c]})).unwrap();
    }
    let q=json!({"view":"groups"});
    lib.change_group(&json!({"action":"reorder","group":"A","key":a,"target":c,"after":true})).unwrap();
    assert_eq!(dir.lib().query(&q)["items"][2]["key"],a);
    lib.change_group(&json!({"action":"reorder","group":"A","key":c,"target":b})).unwrap();
    assert!(lib.change_group(&json!({"action":"reorder","group":"A","key":b,"target":"absent"})).is_err());
    let data=dir.lib().query(&q);
    assert_eq!(data["items"][0]["key"],c);
    assert_eq!(data["items"][3]["key"],a);
    assert_eq!(data["total"],6);
}

#[test]
fn group_layout_survives_reopen_rename_and_legacy_collapsed_state(){
    let dir=Temp::new();
    let mut lib=dir.lib();
    let key=lib.save("","",sample(),false).unwrap();
    for name in ["A","B","C"]{
        lib.change_group(&json!({"action":"create","name":name,"keys":[key]})).unwrap();
    }
    let path=dir.0.join(DATA).join("groups.json");
    let mut data:serde_json::Value=serde_json::from_slice(&fs::read(&path).unwrap()).unwrap();
    for g in data.as_array_mut().unwrap(){
        g.as_object_mut().unwrap().remove("column");
        g["expanded"]=json!(false);
    }
    fs::write(path,serde_json::to_vec(&data).unwrap()).unwrap();
    let mut lib=dir.lib();
    let q=json!({"view":"groups"});
    assert_eq!(lib.query(&q)["items"].as_array().unwrap().len(),3);
    lib.change_group(&json!({"action":"layout","layout":[{"name":"B","column":0},{"name":"A","column":1},{"name":"C","column":0}]})).unwrap();
    lib.change_group(&json!({"action":"rename","group":"C","name":"D"})).unwrap();
    assert!(lib.change_group(&json!({"action":"layout","layout":[{"name":"A","column":0},{"name":"A","column":1}]})).is_err());
    let page=dir.lib().query(&q);
    assert_eq!(page["groups"][2]["name"],"D");
    assert_eq!(page["groups"][2]["column"],0);
    assert_eq!(page["groups"][1]["column"],1);
    assert_eq!(page["total"],3);
}

#[test]
fn tile_sizes_follow_members_and_stay_local_to_each_group() {
    let dir=Temp::new();
    let mut lib=dir.lib();
    let key=lib.save("","",sample(),true).unwrap();
    for name in ["one","two"] {
        lib.change_group(&json!({"action":"create","name":name,"keys":[key],"tiles":true})).unwrap();
    }
    for size in ["small","medium","large","wide"] {
        lib.change_group(&json!({"action":"resize","group":"one","key":key,"size":size})).unwrap();
    }
    assert!(lib.change_group(&json!({"action":"resize","group":"one","key":key,"size":"huge"})).is_err());
    for tiles in [false,true] {
        lib.change_group(&json!({"action":"rename","group":"one","name":"one","tiles":tiles})).unwrap();
        let data=dir.lib().query(&json!({"view":"groups"}));
        let ext=crate::groups::for_extension(&dir.0).unwrap();
        assert_eq!(ext[0]["tiles"],tiles);
        if tiles {assert_eq!(ext[0]["links"][0]["tileSize"],"wide");}
        assert_eq!(data["groups"][0]["tiles"],tiles);
        assert_eq!(data["items"][0]["tileSize"],"wide");
        assert!(data["items"][1]["tileSize"].is_null());
    }
    lib.change_group(&json!({"action":"detach","group":"one","key":key})).unwrap();
    lib.change_group(&json!({"action":"add","group":"one","keys":[key]})).unwrap();
    assert!(lib.query(&json!({"view":"groups"}))["items"][0]["tileSize"].is_null());
}

#[test]
fn sparse_tiles_keep_holes_after_restart_and_sync_to_extension(){
    let dir=Temp::new();
    let mut lib=dir.lib();
    let keys:Vec<_>=(0..3).map(|n|lib.save("","",Mark{title:n.to_string(),..sample()},true).unwrap()).collect();
    lib.change_group(&json!({"action":"create","name":"g","tiles":true,"keys":keys})).unwrap();
    let place=|cell:usize|json!({"action":"place","group":"g","key":keys[0],"cell":cell});
    for cell in [1,5,usize::MAX]{assert!(lib.change_group(&place(cell)).is_err());}
    lib.change_group(&place(21)).unwrap();
    let mut lib=dir.lib();
    let query=json!({"view":"groups"});
    let data=lib.query(&query);
    assert_eq!(data["items"][0]["cell"],21);
    assert_eq!(data["items"][1]["cell"],2);
    assert_eq!(crate::groups::for_extension(&dir.0).unwrap()[0]["links"][0]["cell"],21);
    let extra=lib.save("","",Mark{title:"extra".into(),..sample()},true).unwrap();
    lib.change_group(&json!({"action":"add","group":"g","keys":[extra]})).unwrap();
    assert!(lib.query(&query)["items"][3]["cell"].as_u64().unwrap()>21);
    lib.change_group(&place(2)).unwrap();
    assert_eq!(lib.query(&query)["items"][1]["cell"],21);
    lib.change_group(&json!({"action":"compactTiles","group":"g"})).unwrap();
    assert_eq!(lib.query(&query)["items"][0]["cell"],0);
}
