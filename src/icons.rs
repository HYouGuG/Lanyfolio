use crate::files::{atomic,checked,link,normalize,wide,Result,DATA};
use base64::{engine::general_purpose::STANDARD,Engine};
use html5gum::{Token, Tokenizer};
use serde_json::{json,Value};
use std::{ffi::c_void,fs,io,path::Path,ptr::{null,null_mut},time::{Instant,Duration}};
use url::Url;
use windows_sys::Win32::Networking::WinHttp::*;

const PNG: &str="data:image/png;base64,";
const MAX_CACHE:usize=65536;
const MAX_IMAGE:usize=512*1024;
const MAX_HEAD:usize=128*1024;

// Only derive paths and network destinations from a stored bookmark. The
// renderer cannot supply an arbitrary filename or HTTP destination.
pub fn origin(raw:&str)->Option<Url> {
    let mut url=Url::parse(&normalize(raw).ok()?).ok()?;
    let host=url.domain()?.trim_end_matches('.');
    if !host.contains('.') || host.len()>210 || url.port().is_some()
        || host.split('.').any(|s| s.is_empty()||s.starts_with('-')||s.ends_with('-')||
            !s.bytes().all(|c|c.is_ascii_alphanumeric()||c==b'-'))
        || !psl::suffix(host.as_bytes()).is_some_and(|s|s.is_known()) {
        return None;
    }
    url.set_query(None);
    url.set_fragment(None);
    url.set_path("/");
    Some(url)
}

pub fn host(url:&Url)->&str{
    url.domain().unwrap_or("").trim_end_matches('.')
}
fn icon_path(dir:&Path,url:&Url)->std::path::PathBuf {
    dir.join(format!("site-{}.png",host(url)))
}
fn png_ok(data:&[u8])->bool{
    if !(45..=MAX_CACHE).contains(&data.len()) ||
       !data.starts_with(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR") ||
       !data.ends_with(b"\0\0\0\0IEND\xaeB\x60\x82") {return false;}
    let width=u32::from_be_bytes(data[16..20].try_into().unwrap());
    let height=u32::from_be_bytes(data[20..24].try_into().unwrap());
    (8..=128).contains(&width) && height==width
}
pub(crate) fn cached(dir:&Path,url:&Url)->Option<String>{
    let file=icon_path(dir,url);
    let meta=fs::symlink_metadata(&file).ok()?;
    if link(&meta)||!meta.is_file()||meta.len()>MAX_CACHE as u64{return None}
    let data=fs::read(file).ok()?;
    png_ok(&data).then(||format!("{PNG}{}",STANDARD.encode(data)))
}
// Only include icons for links already shared with the extension. Bound the
// payload so it fits in the first native message alongside the JSON chunk.
pub fn group_icons(root:&Path,groups:&Value)->Value{
    let Ok(dir)=checked(root,&format!("{DATA}/icons"),false) else{return json!({})};
    let mut icons=serde_json::Map::new();
    let mut budget=360000usize;
    for group in groups.as_array().into_iter().flatten(){
        for link in group["links"].as_array().into_iter().flatten(){
            let Some(url)=link["url"].as_str().and_then(origin) else {continue};
            let name=host(&url);
            if icons.contains_key(name){continue}
            if let Some(data)=cached(&dir,&url){
                let size=data.len()+name.len()+8;
                if size>budget{return Value::Object(icons)}
                budget-=size;
                icons.insert(name.to_owned(),Value::String(data));
            }
        }
    }
    Value::Object(icons)
}
pub fn decorate(root:&Path,page:&mut Value){
    let dir=checked(root,&format!("{DATA}/icons"),false).ok();
    let mut map=serde_json::Map::new();
    if let Some(rows)=page["items"].as_array_mut(){
        for row in rows {
            if let Some(url)=row["item"]["url"].as_str().and_then(origin) {
                let name=host(&url);
                row["iconHost"]=json!(name);
                if !map.contains_key(name){
                    map.insert(name.to_owned(),json!(dir.as_deref().and_then(|p|cached(p,&url))));
                }
            }
        }
    }
    page["icons"]=Value::Object(map);
}
pub fn save(root:&Path,url:&Url,encoded:&str)->Result<()>{
    let body=encoded.strip_prefix(PNG).ok_or("只接受 PNG 图标")?;
    if body.len()>MAX_CACHE*2{return Err("图标过大".into())}
    let data=STANDARD.decode(body)?;
    if !png_ok(&data){return Err("图标格式无效".into())}
    let dir=checked(root,&format!("{DATA}/icons"),true)?;
    let file=icon_path(&dir,url);
    if let Ok(meta)=fs::symlink_metadata(&file){
        if link(&meta)||!meta.is_file(){return Err("缓存路径不是普通文件".into())}
    }
    atomic(&file,&data,true)?;
    Ok(())
}

struct Internet(*mut c_void);
impl Internet {
    fn new(p:*mut c_void)->Result<Self>{
        if p.is_null(){return Err(io::Error::last_os_error().into())}
        Ok(Self(p))
    }
    fn option(&self,key:u32,value:u32)->Result<()> {
        let ok=unsafe{WinHttpSetOption(self.0,key,(&value as *const u32).cast(),4)};
        check(ok)
    }
}
impl Drop for Internet {
    fn drop(&mut self){unsafe{WinHttpCloseHandle(self.0);}}
}
fn check(ok:i32)->Result<()>{
    if ok==0 {Err(io::Error::last_os_error().into())}else{Ok(())}
}

fn allowed(url:&Url)->bool{
    origin(url.as_str()).is_some()
        && url.as_str().len()<=4096
        && !host(url).ends_with(".local")
        && !host(url).ends_with(".localhost")
}
fn same_site(a:&Url,b:&Url)->bool{
    let key=|url:&Url|psl::domain_str(host(url)).unwrap_or(host(url)).to_owned();
    key(a)==key(b)
}
fn next_url(base:&Url,href:&str)->Option<Url>{
    let mut next=base.join(href.trim()).ok()?;
    next.set_fragment(None);
    if !allowed(&next) || (base.scheme()=="https" && next.scheme()!="https") {return None}
    if !same_site(base,&next) && next.scheme()!="https" {return None}
    Some(next)
}

struct Client {
    session:Internet,
    started:Instant,
}
impl Client {
    fn new()->Result<Self>{
        let session=Internet::new(unsafe{WinHttpOpen(windows_sys::w!("Lanyfolio (Website Icons)"),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,null(),null(),0)})?;
        check(unsafe{WinHttpSetTimeouts(session.0,2500,3500,3500,4000)})?;
        Ok(Self{session,started:Instant::now()})
    }
    fn deadline(&self)->Result<()> {
        if self.started.elapsed()>Duration::from_secs(14){return Err("连接超时".into())}
        Ok(())
    }
    fn get(&self,mut url:Url,html:bool)->Result<(Url,Vec<u8>)>{
        for _ in 0..4 {
            self.deadline()?;
            if !allowed(&url){return Err("不支持此站点".into())}
            let domain=wide(Path::new(host(&url)));
            let path=wide(Path::new(&url[url::Position::BeforePath..url::Position::AfterQuery]));
            let port=url.port_or_known_default().ok_or("端口无效")?;
            let mut flags=WINHTTP_FLAG_REFRESH;
            if url.scheme()=="https" {flags|=WINHTTP_FLAG_SECURE}
            // WinHTTP validates TLS. No browser profile, credentials, cookies or
            // referrer are used. Check redirects before making the next request.
            unsafe{
                let conn=Internet::new(WinHttpConnect(self.session.0,domain.as_ptr(),port,0))?;
                let request=Internet::new(WinHttpOpenRequest(conn.0,windows_sys::w!("GET"),path.as_ptr(),
                    null(),null(),null(),flags))?;
                request.option(WINHTTP_OPTION_DISABLE_FEATURE,WINHTTP_DISABLE_AUTHENTICATION|
                    WINHTTP_DISABLE_COOKIES|WINHTTP_DISABLE_REDIRECTS)?;
                request.option(WINHTTP_OPTION_DECOMPRESSION,WINHTTP_DECOMPRESSION_FLAG_GZIP|WINHTTP_DECOMPRESSION_FLAG_DEFLATE)?;
                check(WinHttpSendRequest(request.0,null(),0,null(),0,0,0))?;
                check(WinHttpReceiveResponse(request.0,null_mut()))?;
                let mut status=0u32;
                let mut len=4u32;
                check(WinHttpQueryHeaders(request.0,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,
                    null(),(&mut status as *mut u32).cast(),&mut len,null_mut()))?;
                if matches!(status,301|302|303|307|308){
                    let mut buf=[0u16;4097];
                    let mut size=(buf.len()*2) as u32;
                    check(WinHttpQueryHeaders(request.0,WINHTTP_QUERY_LOCATION,null(),buf.as_mut_ptr().cast(),
                        &mut size,null_mut()))?;
                    let location=String::from_utf16_lossy(&buf[..size as usize/2]);
                    let next=next_url(&url,&location).ok_or("图标跳转无效")?;
                    if html && !same_site(&url,&next){return Err("主页跳转到其他网站".into())}
                    url=next;
                    continue
                }
                if status!=200{return Err("网站未返回图标".into())}
                let mut body=Vec::new();
                let mut buf=[0u8;8192];
                loop{
                    self.deadline()?;
                    let mut n=0u32;
                    check(WinHttpReadData(request.0,buf.as_mut_ptr().cast(),buf.len() as u32,&mut n))?;
                    if n==0{break}
                    body.extend_from_slice(&buf[..n as usize]);
                    if html && body.len()>=MAX_HEAD{break}
                    if body.len()>MAX_IMAGE{return Err("网站图标过大".into())}
                }
                return Ok((url,body));
            }
        }
        Err("图标跳转次数过多".into())
    }
}

fn links(base:&Url,html:&[u8])->Vec<Url>{
    let text=String::from_utf8_lossy(html);
    let mut found=Vec::new();
    for token in Tokenizer::new(text.as_ref()).flatten(){
        match token{
            Token::EndTag(t) if t.name.as_ref()==b"head"=>break,
            Token::StartTag(t) if t.name.as_ref()==b"body"=>break,
            Token::StartTag(t) if t.name.as_ref()==b"link"=>{
                let attr=|key:&[u8]|t.attributes.get(key).map(|a|String::from_utf8_lossy(a).into_owned()).unwrap_or_default();
                let rel=attr(b"rel").to_lowercase();
                let icon=rel.split_ascii_whitespace().any(|s|s=="icon");
                if !icon && !rel.contains("apple-touch-icon"){continue}
                let href=attr(b"href");
                if href.trim().is_empty(){continue}
                if let Some(u)=next_url(base,&href){
                    if !found.iter().any(|(_,v)|v==&u){
                        let rank=if !icon{2}else if matches!(attr(b"sizes").as_str(),"32x32"|"48x48"|"64x64"|"any"){0}else{1};
                        found.push((rank,u));
                    }
                }
                if found.len()>=20{break}
            }
            _=>{}
        }
    }
    found.sort_by_key(|v|v.0);
    found.into_iter().map(|(_,url)|url).collect()
}
fn image_data(bytes:&[u8])->Option<String>{
    if bytes.len()<16||bytes.len()>MAX_IMAGE{return None}
    let mime=if bytes.starts_with(b"\x89PNG\r\n\x1a\n"){"image/png"}
        else if bytes.starts_with(b"\0\0\x01\0"){"image/x-icon"}
        else if bytes.starts_with(b"\xff\xd8\xff"){"image/jpeg"}
        else if bytes.starts_with(b"GIF8"){"image/gif"}
        else if bytes.starts_with(b"RIFF") && &bytes[8..12]==b"WEBP"{"image/webp"}
        else {
            let head=std::str::from_utf8(bytes).ok()?.trim_start_matches('\u{feff}').trim_start();
            if !(head.starts_with("<svg")||head.starts_with("<?xml")&&head.contains("<svg")){return None}
            "image/svg+xml"
        };
    Some(format!("data:{mime};base64,{}",STANDARD.encode(bytes)))
}

// A multi-resolution ICO often defaults to 16px in a WebView. Isolate the
// best entry for a high-DPI tile, keeping the original bitmap unchanged.
fn best_icon(bytes:&[u8])->(Option<String>,usize){
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") && bytes.len()>=24 {
        let side=u32::from_be_bytes(bytes[16..20].try_into().unwrap());
        return (image_data(bytes),side as usize);
    }
    if !bytes.starts_with(b"\0\0\x01\0") || bytes.len()<22 {
        return (image_data(bytes),48);
    }
    let count=u16::from_le_bytes([bytes[4],bytes[5]]) as usize;
    let Some(entries)=bytes.get(6..6+16*count) else {return (None,0)};
    let mut best=None;
    for entry in entries.chunks_exact(16){
        let side=if entry[0]==0{256}else{entry[0] as usize};
        let size=u32::from_le_bytes(entry[8..12].try_into().unwrap()) as usize;
        let offset=u32::from_le_bytes(entry[12..16].try_into().unwrap()) as usize;
        if offset<6+16*count || offset+size>bytes.len() || size<16 {continue}
        let rank=(side>=48,if side>=48 {256-side} else {side},entry[6]);
        if best.as_ref().is_none_or(|(r,_,_,_)|rank>*r){
            best=Some((rank,side,entry,&bytes[offset..offset+size]));
        }
    }
    let Some((_,side,entry,data))=best else{return (None,0)};
    let mut ico=b"\0\0\x01\0\x01\0".to_vec();
    ico.extend_from_slice(&entry[..12]);
    ico.extend_from_slice(&22u32.to_le_bytes());
    ico.extend_from_slice(data);
    (image_data(&ico),side)
}

pub fn fetch(base:Url)->Result<String>{
    let client=Client::new()?;
    let default=base.join("/favicon.ico")?;
    let mut best=client.get(default.clone(),false).ok()
        .map(|(_,data)|best_icon(&data)).unwrap_or_default();
    if best.1>=32 && best.0.is_some(){return Ok(best.0.unwrap())}
    if let Ok((home,html))=client.get(base,true){
        for url in links(&home,&html).into_iter().filter(|u|*u!=default).take(3){
            if let Ok((_,data))=client.get(url,false){
                let candidate=best_icon(&data);
                if candidate.0.is_some() && (best.0.is_none()||candidate.1>best.1){
                    best=candidate;
                    if best.1>=32{break}
                }
            }
        }
    }
    best.0.ok_or_else(||"未能获取网站图标，原图标已保留".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn multi_resolution_icons(){
        let mut ico=b"\0\0\x01\0\x02\0".to_vec();
        for (side,offset) in [(16,38),(48,54)] {
            ico.extend_from_slice(&[side,side,0,0,1,0,32,0,16,0,0,0,offset,0,0,0]);
        }
        ico.extend_from_slice(&[1;32]);
        assert_eq!(best_icon(&ico).1,48);
        assert_eq!(best_icon(&ico[..54]).1,16);
        assert!(best_icon(&ico[..30]).0.is_none());
    }

    #[test]
    fn icon_request_uses_only_the_site() {
        let base = origin("https://WWW.Example.org/a?x=1#h").unwrap();
        assert_eq!(base.as_str(), "https://www.example.org/");
        for raw in ["edge://settings", "file:///C:/test.html", "https://localhost",
                    "http://192.168.0.1/", "https://[::1]/", "https://test.local",
                    "http://user@example.org/", "https://example.org:9000/"] {
            assert!(origin(raw).is_none(), "{raw}");
        }
        assert!(next_url(&base, "http://example.org/icon.png").is_none());
        assert!(next_url(&base, "https://127.0.0.1/icon.png").is_none());
        assert!(image_data(b"<html>not an icon</html>").is_none());
    }

    #[test]
    fn homepage_icon_links_are_resolved_and_ranked() {
        let base = origin("https://example.org/").unwrap();
        let html = br#"<head><link rel="apple-touch-icon" href="/touch.png">
            <link rel="Shortcut Icon" href="/icon.ico">
            <link rel="icon" href="//cdn.example.org/32.png" sizes="32x32">
            <link rel="icon" href="/icon.ico">
            <link rel="icon" href="file:///C:/a.png">
            <link rel="icon" href="javascript:void(0)">
            </head><body><link rel="icon" href="/bad.png">"#;
        let urls: Vec<_> = links(&base,html).into_iter().map(String::from).collect();
        assert_eq!(urls, ["https://cdn.example.org/32.png", "https://example.org/icon.ico",
                          "https://example.org/touch.png"]);
    }

    #[test]
    #[ignore = "requires a connection to the public Rust website"]
    fn online_icon() {
        let icon = fetch(origin("https://www.rust-lang.org/").unwrap()).unwrap();
        assert!(icon.starts_with("data:image/"));
    }
}
