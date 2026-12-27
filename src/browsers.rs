use crate::files::{stored_url, wide, Result, EDGE_SPLIT};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::{json, Value};
use std::{collections::HashSet, mem, path::{Path, PathBuf}, process::Command, ptr::null_mut};
use windows_sys::Win32::{Graphics::Gdi::*, UI::WindowsAndMessaging::*};
use winreg::{enums::*, RegKey};

pub struct Browser {
    exe: PathBuf,
    name: String,
    icon: String,
    profile: Option<String>,
    badge: usize,
}

fn executable(command: &str) -> Option<PathBuf> {
    let command = command.trim();
    let raw = if let Some(s) = command.strip_prefix('"') {
        s.split_once('"')?.0
    } else {
        let end = command.to_ascii_lowercase().find(".exe")? + 4;
        &command[..end]
    };
    let path = PathBuf::from(raw);
    let name = path.file_name()?.to_str()?.to_ascii_lowercase();
    if !path.is_absolute() || raw.starts_with(r"\\") || !name.ends_with(".exe")
        || matches!(name.as_str(), "iexplore.exe" | "rundll32.exe" | "cmd.exe" | "powershell.exe") {
        return None;
    }
    Some(path)
}

// Extract a 32px, top-down, premultiplied BGRA bitmap from the installed app.
fn icon(path: &Path) -> String {
    unsafe {
        let mut handle = null_mut();
        if PrivateExtractIconsW(wide(path).as_ptr(),0,32,32,&mut handle,null_mut(),1,0)!=1
            || handle.is_null() { return String::new(); }
        let mut info: ICONINFO = mem::zeroed();
        let ok = GetIconInfo(handle,&mut info);
        DestroyIcon(handle);
        if ok == 0 { return String::new(); }
        let mut pixels = [0u8; 32*32*4];
        let mut bmi: BITMAPINFO = mem::zeroed();
        bmi.bmiHeader.biSize = mem::size_of::<BITMAPINFOHEADER>() as u32;
        bmi.bmiHeader.biWidth = 32;
        bmi.bmiHeader.biHeight = -32;
        bmi.bmiHeader.biPlanes = 1;
        bmi.bmiHeader.biBitCount = 32;
        let dc = GetDC(null_mut());
        let lines = GetDIBits(dc,info.hbmColor,0,32,pixels.as_mut_ptr().cast(),&mut bmi,DIB_RGB_COLORS);
        ReleaseDC(null_mut(),dc);
        DeleteObject(info.hbmColor);
        DeleteObject(info.hbmMask);
        if lines!=32 || !pixels.chunks_exact(4).any(|p|p[3]!=0) {return String::new();}
        STANDARD.encode(pixels)
    }
}

fn profiles(exe: &Path) -> Vec<(String,String)> {
    let Some(base)=std::env::var_os("LOCALAPPDATA") else {return vec![]};
    let vendor=match exe.file_name().unwrap_or_default().to_string_lossy().to_ascii_lowercase().as_str(){
        "msedge.exe"=>r"Microsoft\Edge",
        "chrome.exe"=>r"Google\Chrome",
        "brave.exe"=>r"BraveSoftware\Brave-Browser",
        "vivaldi.exe"=>"Vivaldi",
        _=>return vec![],
    };
    let root=PathBuf::from(base).join(vendor).join("User Data");
    let Some(state)=std::fs::read(root.join("Local State")).ok()
        .and_then(|b|serde_json::from_slice::<Value>(&b).ok()) else {return vec![]};
    let Some(info)=state["profile"]["info_cache"].as_object() else {return vec![]};
    let mut rows:Vec<_>=info.iter().filter(|(key,_)|{
        (key.as_str()=="Default" || key.strip_prefix("Profile ").is_some_and(|v|v.parse::<u32>().is_ok()))
        && root.join(key).join("Preferences").is_file()
    }).map(|(key,v)|(key.clone(),v["name"].as_str().filter(|n|!n.is_empty()).unwrap_or(key).to_owned())).collect();
    rows.sort_by_key(|(key,_)|key.trim_start_matches("Profile ").parse::<u32>().unwrap_or(0));
    rows
}

pub fn installed() -> Vec<Browser> {
    let mut list = Vec::new();
    let mut seen = HashSet::new();
    for hive in [HKEY_CURRENT_USER,HKEY_LOCAL_MACHINE] {
        for flags in [KEY_WOW64_64KEY,KEY_WOW64_32KEY] {
            let Ok(root)=RegKey::predef(hive).open_subkey_with_flags(
                r"Software\Clients\StartMenuInternet",KEY_READ|flags) else {continue};
            for id in root.enum_keys().flatten() {
                let Ok(key)=root.open_subkey(&id) else {continue};
                let Ok(command)=key.open_subkey(r"shell\open\command")
                    .and_then(|k|k.get_value::<String,_>("")) else {continue};
                let Some(exe)=executable(&command) else {continue};
                if !exe.is_file() || !seen.insert(exe.to_string_lossy().to_lowercase()) {continue}
                let name=key.get_value::<String,_>("").ok()
                    .filter(|s|!s.is_empty()&&!s.starts_with('@')).unwrap_or(id);
                let icon=icon(&exe);
                let profiles=profiles(&exe);
                if profiles.len()<2 {
                    list.push(Browser { name, icon, exe, profile:None, badge:0 });
                } else {
                    for (i,(dir,label)) in profiles.into_iter().enumerate(){
                        list.push(Browser{name:format!("{name} · {label}"),icon:icon.clone(),
                            exe:exe.clone(),profile:Some(dir),badge:i+1});
                    }
                }
            }
        }
    }
    list.sort_by_key(|b| !b.edge());
    list
}

pub fn restore_order(apps:&mut [Browser], order:&[String]) {
    let ranks:std::collections::HashMap<_,_>=order.iter().enumerate().map(|(i,k)|(k,i)).collect();
    apps.sort_by_cached_key(|b|ranks.get(&b.order_key()).copied().unwrap_or(usize::MAX));
}

pub fn ordered_keys(apps:&[Browser], ids:&[usize])->Result<Vec<String>> {
    if ids.len()!=apps.len() || ids.iter().any(|&id|id>=apps.len())
        || ids.iter().collect::<HashSet<_>>().len()!=apps.len(){
        return Err("浏览器列表已变化，请刷新后重试".into())
    }
    Ok(ids.iter().map(|&i|apps[i].order_key()).collect())
}

impl Browser {
    fn order_key(&self)->String {
        format!("{}|{}",self.exe.to_string_lossy().to_lowercase(),self.profile.as_deref().unwrap_or(""))
    }
    fn edge(&self)->bool {
        self.exe.file_name().is_some_and(|n|n.eq_ignore_ascii_case("msedge.exe"))
    }
    pub fn display(&self)->Value {
        json!({"name": self.name,"icon":self.icon,"edge":self.edge(),"badge":self.badge})
    }
    pub fn open(&self,raw:&str)->Result<()> {
        let url=stored_url(raw)?;
        if url==EDGE_SPLIT && !self.edge(){return Err("此页需要 Microsoft Edge".into())}
        if url.starts_with("file:///") && !url::Url::parse(&url)?.to_file_path()
            .map_err(|_|"本地路径无效")?.is_file() {return Err("本地文件不存在".into())}
        let mut cmd=Command::new(&self.exe);
        if let Some(dir)=&self.profile {cmd.arg(format!("--profile-directory={dir}"));}
        cmd.arg(url).spawn()?;
        Ok(())
    }
}

#[test]
#[ignore = "checks local browser registration and icon extraction without launching browsers"]
fn local_browser_icons(){
    let apps=installed();
    assert!(!apps.is_empty());
    for app in apps {
        println!("{} icon: {}",app.name,!app.icon.is_empty());
        assert_eq!(STANDARD.decode(&app.icon).unwrap().len(),4096);
    }
}
#[test]
fn browser_commands_are_paths_without_arguments(){
    assert_eq!(executable(r#""C:\Program Files\Browser\app.exe" "%1""#).unwrap(),
        PathBuf::from(r"C:\Program Files\Browser\app.exe"));
    assert!(executable("unknown.exe").is_none());
    assert!(executable(r"\\remote\app.exe").is_none());
}

#[test]
fn browser_order_survives_profile_rename_and_new_installations(){
    let app=|name:&str,dir:&str|Browser{exe:"Edge.exe".into(),profile:Some(dir.into()),name:name.into(),icon:String::new(),badge:0};
    let mut apps=vec![app("A","Default"),app("B","Profile 1")];
    assert!(ordered_keys(&apps,&[0,0]).is_err());
    assert!(ordered_keys(&apps,&[1,2]).is_err());
    let order=ordered_keys(&apps,&[1,0]).unwrap();
    apps[1].name="renamed".into();
    apps.insert(0,app("new","Profile 2"));
    restore_order(&mut apps,&order);
    assert_eq!(apps.iter().map(|b|b.name.as_str()).collect::<Vec<_>>(),["renamed","A","new"]);
}
