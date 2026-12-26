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
                list.push(Browser { name, icon:icon(&exe), exe });
            }
        }
    }
    list.sort_by_key(|b| !b.edge());
    list
}

impl Browser {
    fn edge(&self)->bool {
        self.exe.file_name().is_some_and(|n|n.eq_ignore_ascii_case("msedge.exe"))
    }
    pub fn display(&self)->Value {
        json!({"name": self.name,"icon":self.icon,"edge":self.edge()})
    }
    pub fn open(&self,raw:&str)->Result<()> {
        let url=stored_url(raw)?;
        if url==EDGE_SPLIT && !self.edge(){return Err("此页需要 Microsoft Edge".into())}
        if url.starts_with("file:///") && !url::Url::parse(&url)?.to_file_path()
            .map_err(|_|"本地路径无效")?.is_file() {return Err("本地文件不存在".into())}
        Command::new(&self.exe).arg(url).spawn()?;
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
