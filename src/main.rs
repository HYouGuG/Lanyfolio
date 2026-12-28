#![windows_subsystem = "windows"]

mod browsers;
mod native;
mod desktop;
mod exchange;
mod files;
mod groups;
mod icons;
mod i18n;
use i18n::Language;
mod library;
#[cfg(test)]
mod tests;

use desktop::App;
use files::*;
use serde_json::{json, Value};
use std::{env, fs, io::Write, path::PathBuf, sync::mpsc, thread, time::Duration};
use tao::{
    dpi::LogicalSize,
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder},
    window::{Icon, WindowBuilder},
};
use wry::{WebContext, WebViewBuilder, WebViewBuilderExtWindows};

enum Message {
    Response(String),
    Capture(Value),
    Window(String),
    Language(Language),
    Done,
}
fn appdir() -> Result<PathBuf> {
    let exe = env::current_exe()?;
    let base = exe.parent().unwrap();
    let home = if base.join("portable.flag").is_file() {
        base.join("profile")
    } else {
        PathBuf::from(env::var_os("LOCALAPPDATA").ok_or("无法找到本地应用数据目录")?)
            .join("Lanyfolio")
    };
    fs::create_dir_all(home.join("incoming"))?;
    // The previous release already knows the user's chosen bookmark directory.
    if !base.join("portable.flag").is_file() && !home.join("library.json").try_exists()? {
        let legacy=home.with_file_name("Leafmark");
        for name in ["library.json","view.txt"] {
            let path=legacy.join(name);
            if path.is_file() && !home.join(name).try_exists()? {
                atomic(&home.join(name),&fs::read(path)?,false)?;
            }
        }
    }
    Ok(home)
}
fn embedded_html() -> String {
    include_str!("../ui/index.html")
        .replace("/*ENGLISH*/", &include_str!("../ui/en.json").replace('<', "\\u003c"))
        .replace("/*I18N*/", include_str!("../ui/i18n.js"))
        .replace("__GUIDE_EN__", &escape_document(include_str!("../docs/guide.en.txt")))
        .replace("__CHANGES_EN__", &escape_document(include_str!("../docs/changes.en.txt")))
        .replace("/*STYLE*/", include_str!("../ui/style.css"))
        .replace("/*FOLDERS*/", include_str!("../ui/folders.js"))
        .replace("/*GROUPS*/", include_str!("../ui/groups.js"))
        .replace("/*DISPLAY*/", include_str!("../ui/display.js"))
        .replace("/*APP*/", include_str!("../ui/app.js"))
        .replace("__VERSION__", env!("CARGO_PKG_VERSION"))
        .replace("__GUIDE__", &escape_document(include_str!("../使用说明.txt")))
        .replace("__CHANGES__", &escape_document(include_str!("../更新日志.txt")))
}

fn escape_document(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

#[test]
fn settings_show_compiled_version() {
    let page = embedded_html();
    assert!(!page.contains("__VERSION__"));
    assert!(!page.contains("__GUIDE__") && !page.contains("__CHANGES__"));
    assert!(page.contains("【01　第一次使用"));
    assert!(page.contains(concat!("【v",env!("CARGO_PKG_VERSION"),"　")));
    assert!(page.contains(concat!("v", env!("CARGO_PKG_VERSION"), " · GPL-3.0-only")));
}

fn launch() -> Result<()> {
    let home = appdir()?;
    let inbox = home.join("incoming");
    let arg = env::args_os()
        .nth(1)
        .map(|s| s.to_string_lossy().into_owned());
    let incoming = match arg {
        Some(raw) => {
            let (title, url) = capture(&raw)?;
            json!({"title":title,"url":url})
        }
        None => Value::Null,
    };
    let mut lock = fs::OpenOptions::new()
        .create(true)
        .truncate(false)
        .write(true)
        .open(home.join("app.lock"))?;
    match lock.try_lock() {
        Ok(()) => {
            lock.set_len(0)?;
            write!(&mut lock, "{}", std::process::id())?;
        }
        Err(std::fs::TryLockError::WouldBlock) => {
            atomic(
                &inbox.join(format!("{}-{}.json", now(), std::process::id())),
                &serde_json::to_vec(&incoming)?,
                false,
            )?;
            return Ok(());
        }
        Err(e) => return Err(e.into()),
    }
    let event_loop = EventLoopBuilder::<Message>::with_user_event().build();
    let size = event_loop
        .primary_monitor()
        .map(|m| m.size().to_logical::<f64>(m.scale_factor()))
        .unwrap_or(LogicalSize::new(1280., 800.));
    if desktop::registered(){ let _=native::configure(true); }
    let window = WindowBuilder::new()
        .with_decorations(false)
        .with_title(Language::read(&home).title())
        .with_window_icon(Icon::from_rgba(include_bytes!("../ui/mark.rgba").to_vec(), 64, 64).ok())
        .with_inner_size(LogicalSize::new(
            (size.width - 92.).clamp(820., 1240.),
            (size.height - 125.).clamp(530., 820.),
        ))
        .with_min_inner_size(LogicalSize::new(820., 530.))
        .build(&event_loop)?;
    let proxy = event_loop.create_proxy();
    let wake = proxy.clone();
    let controls=proxy.clone();
    let (jobs, requests) = mpsc::sync_channel::<(u64, url::Url)>(64);
    let requests = std::sync::Arc::new(std::sync::Mutex::new(requests));
    for _ in 0..4 {
        let inbox = requests.clone();
        let sink = proxy.clone();
        thread::spawn(move || loop {
            let job = inbox.lock().unwrap().recv();
            let Ok((id, site)) = job else { break };
            let reply = match icons::fetch(site) {
                Ok(data) => json!({"id":id,"data":data}),
                Err(_) => json!({"id":id,"error":"无法获取网站图标，已保留原图标"}),
            };
            if sink.send_event(Message::Response(reply.to_string())).is_err() {
                break;
            }
        });
    }
    let (tx, rx) = mpsc::channel::<Option<String>>();
    let stop = tx.clone();
    thread::spawn(move || {
        let _lock = lock;
        let mut app = App::new(&home);
        while let Ok(Some(raw)) = rx.recv() {
            let Ok(req) = serde_json::from_str::<Value>(&raw) else {
                continue;
            };
            let previous = app.language;
            let result = if req["op"] == "fetchIcon" {
                match app.icon_source(&req) {
                    Ok(site) => {
                        if jobs.try_send((req["id"].as_u64().unwrap_or_default(),site)).is_ok() {
                            continue;
                        }
                        Err("图标请求过多，请稍后再试".into())
                    }
                    Err(e) => Err(e),
                }
            } else {
                app.dispatch(&req)
            };
            if previous != app.language {
                let _ = proxy.send_event(Message::Language(app.language));
            }
            let reply = match result {
                Ok(data) => json!({"id":req["id"],"data":data}),
                Err(e) => json!({"id":req["id"],"error":app.language.message(&e.to_string())}),
            };
            if proxy
                .send_event(Message::Response(reply.to_string()))
                .is_err()
            {
                break;
            }
        }
        let _ = proxy.send_event(Message::Done);
    });
    thread::spawn(move || {
        if !incoming.is_null() {
            let _ = wake.send_event(Message::Capture(incoming));
        }
        loop {
            thread::sleep(Duration::from_millis(650));
            if let Ok(list) = fs::read_dir(&inbox) {
                for f in list.flatten() {
                    let path = f.path();
                    if path.extension().is_none_or(|s| s != "json")
                        || !f
                            .metadata()
                            .is_ok_and(|m| m.is_file() && !link(&m) && m.len() < 64000)
                    {
                        continue;
                    }
                    if let Ok(data) = fs::read(&path) {
                        if let Ok(value) = serde_json::from_slice(&data) {
                            if wake.send_event(Message::Capture(value)).is_err() {
                                return;
                            }
                        }
                        let _ = fs::remove_file(path);
                    }
                }
            }
        }
    });
    let html = embedded_html();
    let mut context = WebContext::new(Some(appdir()?.join("webview")));
    // NavigateToString can report a data URI instead of about:blank. Only
    // allow the initial, embedded page and deny subsequent navigation.
    let loaded = std::cell::Cell::new(false);
    let view = WebViewBuilder::new_with_web_context(&mut context)
        .with_html(html)
        .with_devtools(false)
        .with_browser_accelerator_keys(false)
        .with_default_context_menus(false)
        .with_navigation_handler(move |_| !loaded.replace(true))
        .with_new_window_req_handler(|_, _| wry::NewWindowResponse::Deny)
        .with_ipc_handler(move |req| {
            if let Some(cmd)=req.body().strip_prefix("window:"){
                let _=controls.send_event(Message::Window(cmd.to_owned()));
            }else{let _ = tx.send(Some(req.into_body()));}
        })
        .build(&window)?;
    let mut queue = vec![];
    let mut ready = false;
    event_loop.run(move |event, _, flow| {
        *flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent {
                event: WindowEvent::CloseRequested,
                ..
            } => {
                window.set_visible(false);
                let _ = stop.send(None);
            }
            Event::UserEvent(Message::Language(language)) => window.set_title(language.title()),
            Event::UserEvent(Message::Window(cmd))=>{
                use tao::window::ResizeDirection::*;
                match cmd.as_str(){
                    "min"=>window.set_minimized(true),
                    "max"=>window.set_maximized(!window.is_maximized()),
                    "close"=>{window.set_visible(false);let _=stop.send(None);}
                    "drag"=>{let _=window.drag_window();}
                    d if !window.is_maximized()=>{
                        let dir=match d {"n"=>North,"s"=>South,"e"=>East,"w"=>West,
                            "ne"=>NorthEast,"nw"=>NorthWest,"se"=>SouthEast,"sw"=>SouthWest,_=>return};
                        let _=window.drag_resize_window(dir);
                    }
                    _=>{}
                }
            }
            Event::WindowEvent{event:WindowEvent::Resized(_),..}=>{
                let _=view.evaluate_script(&format!("document.documentElement.classList.toggle('maximized',{})",window.is_maximized()));
            }
            Event::UserEvent(Message::Done) => *flow = ControlFlow::Exit,
            Event::UserEvent(Message::Response(reply)) => {
                let _ = view.evaluate_script(&format!("window.reply({reply})"));
                ready = true;
            }
            Event::UserEvent(Message::Capture(item)) => {
                window.set_minimized(false);
                window.set_focus();
                if !item.is_null() {
                    queue.push(item)
                }
            }
            _ => {}
        }
        if ready && !queue.is_empty() {
            let _ = view.evaluate_script(&format!("window.receive({})", json!(queue)));
            queue.clear();
        }
    })
}
fn main() {
    if let Some(arg) = env::args_os().nth(1).filter(|a| a.as_encoded_bytes().starts_with(b"chrome-extension://")) {
        if native::is_allowed_origin(&arg) {
            let _ = native::serve();
        }
        return;
    }
    if let Err(e) = launch() {
        let lang = appdir().map(|home| Language::read(&home)).unwrap_or_default();
        rfd::MessageDialog::new()
            .set_title(lang.tr("览页"))
            .set_description(format!("{}\n{}", lang.tr("无法启动或接收书签。"), lang.tr(&e.to_string())))
            .set_level(rfd::MessageLevel::Error)
            .show();
    }
}
