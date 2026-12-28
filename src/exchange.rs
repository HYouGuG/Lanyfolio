use crate::{
    files::*,
    library::{Library, Mark},
};
use html5gum::{Token, Tokenizer};
use std::{collections::HashSet, fmt::Write};

fn esc(text: &str) -> String {
    text.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}
pub fn export(lib: &Library, language: crate::Language) -> String {
    let mut html=String::from("<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV=\"Content-Type\" CONTENT=\"text/html; charset=UTF-8\">\n<TITLE>览页书签</TITLE>\n<H1>览页书签</H1>\n<DL><p>\n");
    html = html.replace("览页书签", language.tr("览页书签"));
    let mut keys: Vec<_> = lib.items.keys().filter(|k| !k.starts_with(TRASH)).collect();
    keys.sort_unstable();
    let mut stack: Vec<&str> = vec![];
    for key in keys {
        let m = &lib.items[key];
        let path: Vec<_> = parent(key).split('/').filter(|x| !x.is_empty()).collect();
        let shared = stack.iter().zip(&path).take_while(|(a, b)| a == b).count();
        for _ in shared..stack.len() {
            html.push_str("</DL><p>\n")
        }
        for name in &path[shared..] {
            writeln!(&mut html, "<DT><H3>{}</H3>\n<DL><p>", esc(name)).unwrap()
        }
        stack = path;
        writeln!(
            &mut html,
            r#"<DT><A HREF="{}" ADD_DATE="{}" TAGS="{}" DATA-STAR="{}" DATA-NOTE="{}">{}</A>"#,
            esc(&m.url),
            m.added / 1000,
            esc(&m.tags.join(",")),
            m.star,
            esc(&m.note),
            esc(&m.title)
        )
        .unwrap();
    }
    for _ in 0..=stack.len() {
        html.push_str("</DL><p>\n")
    }
    html
}

pub fn import(lib: &mut Library, html: &str) -> Result<[usize; 3]> {
    let mut seen: HashSet<String> = lib
        .items
        .iter()
        .filter(|(k, _)| !k.starts_with(TRASH))
        .map(|(_, m)| m.url.clone())
        .collect();
    let (mut added, mut dup, mut bad) = (0, 0, 0);
    let mut stack: Vec<Option<String>> = vec![];
    let mut next = None;
    let mut heading = false;
    let mut name = String::new();
    let mut item: Option<Mark> = None;
    for token in Tokenizer::new(html).flatten() {
        match token {
            Token::StartTag(t) => match t.name.as_ref() {
                b"h3" => {
                    heading = true;
                    name.clear();
                }
                b"dl" => {
                    if stack.len() > 48 {
                        return Err("书签文件的嵌套层数过多".into());
                    }
                    stack.push(next.take())
                }
                b"a" => {
                    let attr = |key: &[u8]| {
                        t.attributes
                            .get(key)
                            .map(|v| String::from_utf8_lossy(v).into_owned())
                            .unwrap_or_default()
                    };
                    item = Some(Mark {
                        url: attr(b"href"),
                        tags: attr(b"tags").split(',').map(String::from).collect(),
                        added: attr(b"add_date")
                            .parse::<u64>()
                            .unwrap_or(0)
                            .saturating_mul(1000)
                            .min(now()),
                        star: attr(b"data-star") == "true",
                        note: attr(b"data-note"),
                        ..Default::default()
                    });
                }
                _ => {}
            },
            Token::String(s) => {
                if heading {
                    name.push_str(&String::from_utf8_lossy(&s))
                }
                if let Some(m) = item.as_mut() {
                    m.title.push_str(&String::from_utf8_lossy(&s))
                }
            }
            Token::EndTag(t) => match t.name.as_ref() {
                b"h3" => {
                    heading = false;
                    next = Some(clean_name(&name))
                }
                b"dl" => {
                    stack.pop();
                }
                b"a" => {
                    if let Some(mut m) = item.take() {
                        if m.tidy().is_err() {
                            bad += 1;
                            continue;
                        }
                        if !seen.insert(m.url.clone()) {
                            dup += 1;
                            continue;
                        }
                        let mut dir = String::new();
                        for f in stack.iter().flatten() {
                            dir = join(&dir, f);
                            if !lib.dirs.contains(&dir) {
                                checked(&lib.root, &dir, true)?;
                                lib.dirs.insert(dir.clone());
                            }
                        }
                        lib.save("", &dir, m, true)?;
                        added += 1;
                        if added % 1000 == 0 {
                            lib.commit()?
                        }
                    }
                }
                _ => {}
            },
            _ => {}
        }
    }
    Ok([added, dup, bad])
}
