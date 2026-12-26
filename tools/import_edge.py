"""Offline one-time Edge import for a new Lanyfolio library. No browsing data is logged."""
import argparse, collections, json, os, re, sys, tempfile, urllib.parse
from pathlib import Path

PROFILES = ["Default", "Profile 1", "Profile 2"]
META = ".leafmark"
WINDOWS_EPOCH = 11644473600000000

def read_json(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))

def clean(title):
    name = re.sub(r'[\x00-\x1f<>:"/\\|?*]', "_", title.strip())[:78].rstrip(". ") or "未命名"
    if re.match(r"(?i)^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(?:\..*)?$", name) or name.casefold()==META:
        name = "_" + name
    return name

def build(source):
    info = read_json(source/"Local State")["profile"]["info_cache"]
    folders, records, used = [], {}, set()
    def path_for(parent, name, ext=""):
        base = clean(name)
        attempt = 1
        while True:
            part = base + (f" ({attempt})" if attempt>1 else "") + ext
            rel = f"{parent}/{part}" if parent else part
            if rel.casefold() not in used:
                used.add(rel.casefold())
                return rel
            attempt += 1

    def visit(node, parent):
        if node["type"]=="folder":
            folder = path_for(parent, node["name"])
            folders.append(folder)
            for child in node.get("children",[]):
                visit(child,folder)
            return
        if node["type"]!="url":
            raise ValueError("Unrecognized Edge node type")
        raw = node["url"]
        u = urllib.parse.urlsplit(raw)
        if any(ord(c)<32 for c in raw) or len(raw.encode())>16384 or u.username or u.password:
            raise ValueError("Unsupported address. Nothing was written.")
        note = ""
        if u.scheme=="file" and not u.netloc and u.path.lower().endswith((".html",".htm")) and re.match(r"^/[a-zA-Z]:/",u.path):
            note = "本地 HTML 文件，路径失效时请编辑书签更新网址。"
        elif raw=="edge://split-window-starting-page/":
            note = "Microsoft Edge 分屏起始页"
        elif u.scheme not in ("http","https") or not u.hostname:
            raise ValueError("Unsupported address type. Nothing was written.")
        title=node.get("name") or u.hostname or "本地网页"
        key=path_for(parent,title,".url")
        added=max(0,(int(node.get("date_added") or 0)-WINDOWS_EPOCH)//1000)
        records[key]={"title":title,"url":raw,"added":added,"note":note,"tags":[],"star":False,
                      "visits":0,"last":0,"bytes":0,"modified":0}
    for folder in PROFILES:
        top=path_for("", "Edge · "+info[folder]["name"])
        folders.append(top)
        roots=read_json(source/folder/"Bookmarks")["roots"]
        for root in roots.values():
            visit(root, top)
    return folders, records

def verify(library, folders, records):
    index=read_json(library/META/"index.json")
    assert set(index)==set(records), "Index keys differ"
    counts=collections.Counter()
    for folder in folders:
        assert (library/folder).is_dir()
    for key,item in records.items():
        file=library/key
        assert not file.is_symlink() and file.is_file()
        assert file.read_bytes()==shortcut(item), "Shortcut changed"
        assert index[key]["url"]==item["url"], "Address changed"
        assert index[key]["added"]==item["added"], "Date changed"
        assert index[key]["title"]==item["title"], "Title changed"
        counts[key.split("/")[0]]+=1
    print("Verified",sum(counts.values()),"shortcuts,",len(folders),"directories,",len(set(x["url"] for x in records.values())),"unique URLs")
    print("Per profile:",list(counts.values()))

def shortcut(item):
    return ("[InternetShortcut]\r\nURL="+item["url"]+"\r\n").encode()

def install(library, folders, records):
    data=library/META
    index=data/"index.json"
    if library.is_symlink() or library.is_junction() or data.is_symlink() or data.is_junction():
        raise ValueError("Use a normal local directory")
    if not library.is_dir() or not data.is_dir() or index.is_symlink() or read_json(index)!={}:
        raise ValueError("Requires the initialized empty library.")
    if any(p.name!=META for p in library.iterdir()):
        raise ValueError("Import stopped to avoid modifying a populated library.")
    with tempfile.TemporaryDirectory(prefix="edge-import-",dir=data) as tmp:
        work=Path(tmp)
        for folder in folders:
            (work/folder).mkdir()
        for key,item in records.items():
            with (work/key).open("xb") as out:
                out.write(shortcut(item))
        (work/META).mkdir()
        manifest=work/META/"index.json"
        manifest.write_text(json.dumps(records,ensure_ascii=False),encoding="utf-8")
        verify(work, folders, records)
        if read_json(index)!={} or any(p.name!=META for p in library.iterdir()):
            raise RuntimeError("Library changed during import")
        moved=[]
        try:
            for folder in folders:
                if "/" not in folder:
                    (work/folder).rename(library/folder)
                    moved.append(folder)
            os.replace(manifest,index)
        except Exception:
            for folder in reversed(moved):
                (library/folder).rename(work/folder)
            raise

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--source",required=True,type=Path)
    parser.add_argument("--library",required=True,type=Path)
    mode=parser.add_mutually_exclusive_group()
    mode.add_argument("--apply",action="store_true")
    mode.add_argument("--verify",action="store_true")
    args=parser.parse_args()
    if not __debug__ or sys.platform!="win32":
        raise RuntimeError("Requires Windows and enabled verification checks.")
    folders, records=build(args.source)
    print("Source count",len(records),"per profile",list(collections.Counter(k.split('/')[0] for k in records).values()))
    if args.apply:
        install(args.library,folders,records)
    if args.apply or args.verify:
        verify(args.library,folders,records)
