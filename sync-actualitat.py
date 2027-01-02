#!/usr/bin/env python3
"""Actualitza les targetes de la portada i les notícies del centenari a partir del RSS públic de Wix."""
import calendar
import email.utils
import html
import json
import re
import sys
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path

FEED = "https://www.ccgracia.org/blog-feed.xml"
OUT = Path(__file__).resolve().with_name("actualitat-data.json")
CLUB_HOSTS = {"www.ccgracia.org", "ccgracia.org"}
IMAGE_HOSTS = CLUB_HOSTS | {"static.wixstatic.com", "images.wixstatic.com"}
MONTHS = ["gener", "febrer", "març", "abril", "maig", "juny", "juliol", "agost", "setembre", "octubre", "novembre", "desembre"]

def clean(value):
    class Plain(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=True)
            self.parts = []
            self.skip = 0
        def handle_starttag(self, tag, attrs):
            if tag in ("script", "style"): self.skip += 1
            elif tag in ("p", "br", "div", "li"): self.parts.append(" ")
        def handle_endtag(self, tag):
            if tag in ("script", "style") and self.skip: self.skip -= 1
            elif tag in ("p", "div", "li"): self.parts.append(" ")
        def handle_data(self, data):
            if not self.skip: self.parts.append(data)
    p = Plain()
    p.feed(html.unescape(value or ""))
    return " ".join("".join(p.parts).split())

def norm(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if not unicodedata.combining(c))

def safe_url(value, hosts):
    try:
        u = urllib.parse.urlsplit((value or "").strip())
        if u.scheme == "https" and u.hostname in hosts and not u.username and not u.password and u.port in (None, 443):
            return u.geturl()
    except ValueError:
        pass
    return ""

def inner(node, name):
    return node.findtext(name, default="")

def image_url(item):
    for e in item.iter():
        tag = e.tag.split("}")[-1]
        if tag in ("enclosure", "thumbnail", "content"):
            u = safe_url(e.get("url"), IMAGE_HOSTS)
            if u and (tag != "enclosure" or e.get("type", "").startswith("image/") or re.search(r"\.(png|jpe?g|webp)(?:[/\?#]|$)", u, re.I)):
                return u
    class Imgs(HTMLParser):
        def __init__(self): super().__init__(); self.url = ""
        def handle_starttag(self, tag, attrs):
            if tag == "img" and not self.url:
                self.url = safe_url(dict(attrs).get("src"), IMAGE_HOSTS)
    p = Imgs()
    for e in item:
        if e.tag.split("}")[-1] in ("description", "encoded"):
            p.feed(e.text or "")
    return p.url

def parse_feed(raw):
    root = ET.fromstring(raw)
    channel = root.find("channel")
    if channel is None:
        raise ValueError("No s'ha trobat un canal RSS vàlid.")
    result = []
    for item in channel.findall("item"):
        title = clean(inner(item, "title"))
        url = safe_url(inner(item, "link"), CLUB_HOSTS)
        if not title or not url: continue
        try:
            dt = email.utils.parsedate_to_datetime(inner(item, "pubDate"))
            if dt.tzinfo is None: dt = dt.replace(tzinfo=timezone.utc)
            dt = dt.astimezone(timezone.utc)
        except (ValueError, TypeError, OverflowError):
            continue
        categories = [clean(e.text) for e in item.findall("category") if clean(e.text)]
        desc = clean(inner(item, "description"))
        if len(desc) > 280: desc = desc[:277].rsplit(" ", 1)[0].rstrip(".,;:") + "…"
        result.append(dict(
            title=title, description=desc or "Consulta la publicació al blog del club.",
            url=url, image=image_url(item), date=dt.isoformat(),
            month=MONTHS[dt.month-1].capitalize()+" "+str(dt.year),
            categories=categories
        ))
    if not result: raise ValueError("El RSS no conté publicacions vàlides; es mantenen les dades anteriors.")
    return sorted(result, key=lambda x:x["date"], reverse=True)

def is_bulletin(post):
    cats = [norm(c) for c in post["categories"]]
    return "butlleti" in cats or bool(re.search(r"\bbutlleti\b",norm(post["title"])))

def is_report(post):
    cats = [norm(c) for c in post["categories"]]
    return any(c in ("reportatges","reportatge") for c in cats) or bool(re.search(r"\b(cronica|reportatge|sortides especials)\b", norm(post["title"])))

def select(posts, old):
    cards = dict(old.get("cards", {}))
    old_cards = dict(cards)
    bulletin = [p for p in posts if is_bulletin(p)]
    regular = [p for p in posts if not is_bulletin(p)]
    reports = [p for p in regular if is_report(p)]
    # Vida de club prioritza les notícies no classificades com a reportatges.
    life = next((p for p in regular if not is_report(p)), None)
    if not life: life = next((p for p in regular if not reports or p["url"] != reports[0]["url"]), None)
    choices = {"butlleti": bulletin[0] if bulletin else None, "vida": life, "reportatges": reports[0] if reports else None}
    for key, post in choices.items():
        prev = old_cards.get(key)
        # Wix només retorna les darreres 20 entrades: no retrocedim.
        if post and (not prev or post["date"] >= prev.get("date","")):
            if prev and post["url"] == prev.get("url") and not post["image"]:
                post = dict(post, image=prev.get("image",""))
            cards[key] = post
    # Centenari: només entrades amb la categoria exacta (sense inferir pel títol).
    # Conservem notícies que han deixat de sortir al RSS limitat de Wix.
    previous = old.get("centenari", [])
    if not isinstance(previous, list):
        previous = []
    observed = {p["url"] for p in posts}
    archive = {
        p["url"]: p for p in previous
        if isinstance(p, dict) and isinstance(p.get("url"), str)
        and isinstance(p.get("date"), str) and p["url"] not in observed
    }
    for p in posts:
        if any(norm(c.strip()) == "centenari" for c in p["categories"]):
            archive[p["url"]] = p
    centenari = sorted(archive.values(), key=lambda p: p["date"], reverse=True)[:6]
    return dict(old, schema=1, cards=cards, centenari=centenari)

def main():
    request = urllib.request.Request(FEED,headers={"User-Agent":"CCGracia-Actualitat/1.0", "Accept":"application/rss+xml, application/xml, text/xml"})
    with urllib.request.urlopen(request,timeout=30) as resp:
        if urllib.parse.urlsplit(resp.geturl()).hostname not in CLUB_HOSTS:
            raise ValueError("El RSS ha redirigit fora del domini del club.")
        raw = resp.read(5_000_001)
        if len(raw) > 5_000_000: raise ValueError("RSS massa gran.")
    posts = parse_feed(raw)
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    new = select(posts, old)
    result = json.dumps(new, ensure_ascii=False, indent=2, sort_keys=True)+"\n"
    if OUT.exists() and OUT.read_text(encoding="utf-8") == result:
        print("Cap canvi.")
        return
    temp = OUT.with_suffix(".tmp")
    temp.write_text(result,encoding="utf-8")
    temp.replace(OUT)
    for k,v in new["cards"].items(): print(k, ":", v["title"])

if __name__ == "__main__":
    try: main()
    except Exception as exc:
        print(f"Error d'actualització: {exc}",file=sys.stderr)
        sys.exit(1)
