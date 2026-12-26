"""Seed an existing local library with matching Edge favicon PNGs. No network access."""
import argparse
import json
import re
import sqlite3
from pathlib import Path
from urllib.parse import urlsplit

def site(url):
    try:
        parsed = urlsplit(url)
        if parsed.scheme not in ("http", "https") or parsed.port is not None:
            return ""
        host = (parsed.hostname or "").lower().rstrip(".")
        if len(host) <= 210 and re.fullmatch(r"[a-z0-9._-]+", host):
            return host
    except (ValueError, TypeError):
        pass
    return ""

def normal_directory(path):
    if path.is_junction() or path.is_symlink() or not path.is_dir():
        raise ValueError("Expected an ordinary directory")

def seed(library, source, apply):
    folder = library / ".leafmark"
    for path in (library,folder):
        normal_directory(path)
    index = folder / "index.json"
    if index.is_symlink():
        raise ValueError("Index cannot be a link")
    data = json.loads(index.read_text(encoding="utf-8-sig"))
    urls = [item["url"] for key,item in data.items() if not key.startswith(".leafmark/") and site(item["url"])]
    addresses = set(urls)
    hosts = {site(url) for url in urls}
    origins = hosts | {host.removeprefix("www.") if host.startswith("www.") else "www." + host for host in hosts}
    choices = {}
    for profile in ("Default", "Profile 1", "Profile 2"):
        db = source / profile / "Favicons"
        if not db.is_file():
            continue
        conn = sqlite3.connect(db.as_uri() + "?mode=ro&immutable=1", uri=True)
        try:
            conn.create_function("wanted", 1, lambda page: int(site(page) in origins))
            for page, width, blob, used in conn.execute("""
                    SELECT m.page_url, b.width, b.image_data, b.last_updated
                    FROM icon_mapping m JOIN favicon_bitmaps b ON m.icon_id=b.icon_id
                    WHERE wanted(m.page_url) AND b.width=b.height AND b.width BETWEEN 8 AND 128
                      AND length(b.image_data) BETWEEN 45 AND 65536
                    """):
                if not blob.startswith(b"\x89PNG\r\n\x1a\n") or not blob.endswith(b"IEND\xaeB\x60\x82"):
                    continue
                host = site(page)
                rank = (page in addresses, min(width,48), used or 0)
                if host not in choices or rank > choices[host][0]:
                    choices[host] = rank,blob
        finally:
            conn.close()
    dest = folder / "icons"
    if apply:
        dest.mkdir(exist_ok=True)
        normal_directory(dest)
    matched = set()
    created = 0
    for host in hosts:
        alt = host.removeprefix("www.") if host.startswith("www.") else "www." + host
        choice = choices.get(host) or choices.get(alt)
        if not choice:
            continue
        matched.add(host)
        out = dest / ("site-" + host + ".png")
        if apply and not out.exists():
            with out.open("xb") as f:
                f.write(choice[1])
            assert out.read_bytes() == choice[1]
            created += 1
    print("Matched hosts:",len(matched), "bookmarks:",sum(site(url) in matched for url in urls),
          "new icons:",created,"Bilibili:",sum(h.endswith(".bilibili.com") for h in matched))

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--library",required=True,type=Path)
    parser.add_argument("--user-data",required=True,type=Path)
    parser.add_argument("--apply",action="store_true")
    args=parser.parse_args()
    seed(args.library,args.user_data,args.apply)
