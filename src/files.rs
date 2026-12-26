use std::{
    fs::{self, OpenOptions},
    io::{self, Write},
    os::windows::{ffi::OsStrExt, fs::MetadataExt},
    path::{Path, PathBuf},
    sync::atomic::{AtomicU64, Ordering},
    time::{SystemTime, UNIX_EPOCH},
};
use url::Url;
use windows_sys::Win32::Storage::FileSystem::{
    MoveFileExW, FILE_ATTRIBUTE_REPARSE_POINT, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
};

pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;
pub const DATA: &str = ".leafmark";
pub const TRASH: &str = ".leafmark/trash/";
pub fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}
pub fn wide(p: &Path) -> Vec<u16> {
    p.as_os_str().encode_wide().chain(Some(0)).collect()
}
pub fn move_file(from: &Path, to: &Path, replace: bool) -> io::Result<()> {
    let flags = MOVEFILE_WRITE_THROUGH
        | if replace {
            MOVEFILE_REPLACE_EXISTING
        } else {
            0
        };
    if unsafe { MoveFileExW(wide(from).as_ptr(), wide(to).as_ptr(), flags) } == 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(())
}
// Write in the same directory so a crash never leaves a partially written shortcut or index.
pub fn atomic(path: &Path, data: &[u8], replace: bool) -> io::Result<()> {
    static SERIAL: AtomicU64 = AtomicU64::new(0);
    let tmp = path.with_file_name(format!(
        ".leafmark-{}-{}-{}.tmp",
        std::process::id(),
        now(),
        SERIAL.fetch_add(1, Ordering::Relaxed)
    ));
    let mut f = OpenOptions::new().write(true).create_new(true).open(&tmp)?;
    let write = f.write_all(data).and_then(|_| f.sync_all());
    drop(f);
    let result = write.and_then(|_| move_file(&tmp, path, replace));
    if result.is_err() {
        let _ = fs::remove_file(tmp);
    }
    result
}
pub fn link(meta: &fs::Metadata) -> bool {
    meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}
fn reserved(s: &str) -> bool {
    let name = s
        .split('.')
        .next()
        .unwrap_or("")
        .trim_end()
        .to_ascii_uppercase();
    matches!(
        name.as_str(),
        "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
    ) || ["COM", "LPT"].iter().any(|prefix| {
        name.strip_prefix(prefix)
            .is_some_and(|n| n.chars().count() == 1 && "0123456789¹²³".contains(n))
    })
}
pub fn clean_name(input: &str) -> String {
    let mut name: String = input
        .trim()
        .chars()
        .take(78)
        .map(|c| {
            if c.is_control() || r#"<>:"/\|?*"#.contains(c) {
                '_'
            } else {
                c
            }
        })
        .collect();
    name = name.trim_end_matches([' ', '.']).into();
    if name.is_empty() {
        name = "未命名".into()
    }
    if reserved(&name) || name.eq_ignore_ascii_case(DATA) {
        name.insert(0, '_')
    }
    name
}
pub fn component(s: &str) -> Result<()> {
    if s.is_empty()
        || s.trim_end_matches(['.', ' ']) != s
        || reserved(s)
        || s.chars()
            .any(|c| c.is_control() || r#"<>:"/\|?*"#.contains(c))
    {
        return Err("名称无效，请检查特殊字符、保留名称或末尾的点和空格".into());
    }
    Ok(())
}
pub fn join(dir: &str, name: &str) -> String {
    if dir.is_empty() {
        name.to_owned()
    } else {
        format!("{dir}/{name}")
    }
}
pub fn parent(key: &str) -> &str {
    key.rsplit_once('/').map_or("", |p| p.0)
}
// Validate each component, including existing junctions. No filesystem paths from browser links.
pub fn checked(root: &Path, rel: &str, create: bool) -> Result<PathBuf> {
    let mut p = root.to_path_buf();
    let root_meta = fs::symlink_metadata(&p)?;
    if !root_meta.is_dir() || link(&root_meta) {
        return Err("请使用本地普通文件夹，不能使用链接或联接点".into());
    }
    if !rel.is_empty() {
        for part in rel.split('/') {
            component(part)?;
            p.push(part);
            if create && !p.try_exists()? {
                fs::create_dir(&p)?
            }
            let m = fs::symlink_metadata(&p)?;
            if link(&m) || !m.is_dir() {
                return Err("文件夹不可用，已跳过链接或联接点".into());
            }
        }
    }
    Ok(p)
}
pub fn normalize(s: &str) -> Result<String> {
    if s.len() > 16384 || s.chars().any(char::is_control) {
        return Err("网址过长或含有控制字符".into());
    }
    let u = Url::parse(s.trim()).map_err(|_| "请输入完整的网址，例如 https://example.com")?;
    if !matches!(u.scheme(), "http" | "https")
        || u.host().is_none()
        || !u.username().is_empty()
        || u.password().is_some()
    {
        return Err("仅支持不含登录信息的 HTTP 和 HTTPS 网址".into());
    }
    Ok(u.to_string())
}
pub const EDGE_SPLIT:&str="edge://split-window-starting-page/";
// Legacy desktop shortcuts support two extra forms. Browser capture still
// accepts only HTTP(S) URLs and cannot request a local file.
pub fn stored_url(s:&str)->Result<String> {
    let s=s.trim();
    if s==EDGE_SPLIT {return Ok(s.to_owned())}
    if s.starts_with("file:///") && !s.chars().any(char::is_control) && s.len()<=16384 {
        let u=Url::parse(s)?;
        let p=u.to_file_path().map_err(|_|"无法识别本地路径")?;
        let mut parts=p.components();
        let local=matches!(parts.next(),Some(std::path::Component::Prefix(v)) if matches!(v.kind(),std::path::Prefix::Disk(_)));
        let html=p.extension().is_some_and(|ext|ext.eq_ignore_ascii_case("html") || ext.eq_ignore_ascii_case("htm"));
        if u.host().is_none() && local && html && !p.to_string_lossy().contains('\0') {
            return Ok(u.to_string());
        }
    }
    normalize(s)
}
pub fn decode(bytes: &[u8]) -> String {
    if let Some((enc, bom)) = encoding_rs::Encoding::for_bom(bytes) {
        enc.decode_without_bom_handling(&bytes[bom..])
            .0
            .into_owned()
    } else {
        std::str::from_utf8(bytes)
            .map(str::to_owned)
            .unwrap_or_else(|_| encoding_rs::GBK.decode(bytes).0.into_owned())
    }
}
pub fn read_shortcut(path: &Path) -> Result<String> {
    let m = fs::symlink_metadata(path)?;
    if !m.is_file() || link(&m) || m.len() > 1024 * 1024 {
        return Err("无法读取快捷方式".into());
    }
    let data = decode(&fs::read(path)?);
    let mut active = false;
    for line in data.trim_start_matches('\u{feff}').lines().map(str::trim) {
        if line.starts_with('[') {
            active = line.eq_ignore_ascii_case("[InternetShortcut]")
        }
        if active {
            if let Some((k, v)) = line.split_once('=') {
                if k.trim().eq_ignore_ascii_case("url") {
                    return stored_url(v);
                }
            }
        }
    }
    Err("找不到网址".into())
}
pub fn write_shortcut(path: &Path, url: &str, replace: bool) -> Result<()> {
    let url = stored_url(url)?;
    atomic(
        path,
        format!("[InternetShortcut]\r\nURL={url}\r\n").as_bytes(),
        replace,
    )?;
    Ok(())
}
pub fn capture(raw: &str) -> Result<(String, String)> {
    if raw.len() > 30000 {
        return Err("链接过长".into());
    }
    let u = Url::parse(raw)?;
    if u.scheme() != "lanyfolio" || u.host_str() != Some("add") || !matches!(u.path(), "/" | "") {
        return Err("无效的览页链接".into());
    }
    let get = |key: &str| {
        u.query_pairs()
            .find(|(k, _)| k == key)
            .map(|(_, v)| v.into_owned())
            .unwrap_or_default()
    };
    let title = get("title")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .chars()
        .take(500)
        .collect();
    Ok((title, normalize(&get("url"))?))
}
