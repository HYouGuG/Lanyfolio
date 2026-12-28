use crate::{files::*,desktop,groups,appdir};
use std::{env,fs,path::PathBuf,io::{Read,Write},process::{Command,Stdio}};
use serde_json::{Value,json};
use winreg::{enums::HKEY_CURRENT_USER,RegKey};

// Registration and the process entry point must use the same exact origins.
// Add store origins only after verifying the assigned extension IDs.
const ALLOWED_ORIGINS: &[&str] = &[
    "chrome-extension://adjcoflnifcdmkiifkdechjocdbchced/", // Bundled unpacked extension
    "chrome-extension://khjbkmaijhdlgjnofhbblefoalambfdi/", // Chrome Web Store
    "chrome-extension://ppfjmhfkoipgkkgdebhandofhefliaol/", // Microsoft Edge Add-ons
];
const HOST:&str="com.lanyfolio.desktop";

pub fn is_allowed_origin(arg: &std::ffi::OsStr) -> bool {
    ALLOWED_ORIGINS.iter().any(|origin| arg == std::ffi::OsStr::new(origin))
}

pub fn configure(enable:bool)->Result<()>{
    let hk=RegKey::predef(HKEY_CURRENT_USER);
    let manifest=appdir()?.join("native-host.json");
    if enable{
        let data=json!({"name":HOST,"description":"Lanyfolio","type":"stdio",
            "path":env::current_exe()?,"allowed_origins":ALLOWED_ORIGINS});
        atomic(&manifest,&serde_json::to_vec(&data)?,true)?;
    }
    for browser in [r"Google\Chrome",r"Microsoft\Edge"]{
        let path=format!(r"Software\{browser}\NativeMessagingHosts\{HOST}");
        if enable{
            hk.create_subkey(&path)?.0.set_value("",&manifest.to_string_lossy().as_ref())?;
        }else if hk.open_subkey(&path).and_then(|k|k.get_value::<String,_>("")).is_ok_and(|s|PathBuf::from(s)==manifest){
            hk.delete_subkey(&path)?;
        }
    }
    Ok(())
}

fn respond(req:&Value)->Result<Value>{
    if !desktop::registered(){return Err("请先在软件设置中开启浏览器接入".into())}
    match req["op"].as_str(){
        Some("groups")=>{
            let home = appdir()?;
            let root:PathBuf=serde_json::from_slice(&fs::read(home.join("library.json"))?)?;
            let groups=groups::for_extension(&root)?;
            let start=req["offset"].as_u64().unwrap_or_default() as usize;
            let json=serde_json::to_string(&groups)?;
            let part:String=json.chars().skip(start).take(100000).collect();
            let mut reply=json!({"done":start+part.chars().count()>=json.chars().count(),"part":part});
            if start==0{
                reply["language"] = json!(crate::Language::default().code());
                reply["icons"]=crate::icons::group_icons(&root,&groups);
                if let Ok(bytes)=fs::read(home.join("appearance.json")){
                    if let Ok(prefs)=serde_json::from_slice::<Value>(&bytes){
                        reply["language"] = json!(crate::Language::parse(&prefs["language"]).unwrap_or_default().code());
                        reply["dark"]=json!(prefs["dark"].as_bool());
                    }
                }
            }
            Ok(reply)
        }
        Some("add")=>{
            let raw=req["link"].as_str().ok_or("缺少网址")?;
            capture(raw)?;
            Command::new(env::current_exe()?).arg(raw).stdin(Stdio::null())
                .stdout(Stdio::null()).stderr(Stdio::null()).spawn()?;
            Ok(json!({"ok":true}))
        }
        _=>Err("未知请求".into())
    }
}
pub fn serve()->Result<()>{
    let mut input=std::io::stdin().lock();
    let mut len=[0;4]; input.read_exact(&mut len)?;
    let n=u32::from_le_bytes(len) as usize;
    if n>128000 {return Err("请求过长".into())}
    let mut data=vec![0;n];input.read_exact(&mut data)?;
    let response=respond(&serde_json::from_slice(&data)?)
        .unwrap_or_else(|_|json!({"error":"请检查浏览器接入和书签库设置"}));
    let bytes=serde_json::to_vec(&response)?;
    let mut out=std::io::stdout().lock();
    out.write_all(&(bytes.len() as u32).to_le_bytes())?;
    out.write_all(&bytes)?;
    out.flush()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::OsStr;

    #[test]
    fn native_origins_are_exact_unique_extension_ids() {
        assert!(!ALLOWED_ORIGINS.is_empty());
        for (index, &origin) in ALLOWED_ORIGINS.iter().enumerate() {
            let id = origin.strip_prefix("chrome-extension://").unwrap()
                .strip_suffix('/').unwrap();
            assert_eq!(id.len(), 32);
            assert!(id.bytes().all(|c| matches!(c, b'a'..=b'p')));
            assert!(!ALLOWED_ORIGINS[..index].contains(&origin));
            assert!(is_allowed_origin(OsStr::new(origin)));
            assert!(!is_allowed_origin(OsStr::new(&format!("{origin}popup.html"))));
            assert!(!is_allowed_origin(OsStr::new(&format!("https://{id}/"))));
        }
    }

    #[test]
    fn native_host_rejects_unlisted_origins() {
        for arg in ["chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/",
                    "chrome-extension://*/", "lanyfolio://", ""] {
            assert!(!is_allowed_origin(OsStr::new(arg)));
        }
    }
}
