"""Exportació de les tres classificacions públiques de l'Excel. No executa macros."""
import argparse
import datetime as dt
import io
import json
import math
import os
from pathlib import Path
import re
import sys
import unicodedata
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from urllib.request import Request, urlopen
import zipfile
import openpyxl

MAX_BYTES = 30 * 1024 * 1024

def norm(value):
    return "".join(c for c in unicodedata.normalize("NFD", str(value or "").strip().casefold())
                   if not unicodedata.combining(c))

def number(value):
    if isinstance(value, bool):
        return None
    if isinstance(value, (int, float)) and math.isfinite(value):
        return value
    return None

def download():
    link = os.environ.get("ONEDRIVE_CLASSIFICACIO_URL", "").strip()
    if not link:
        raise ValueError("Falta el secret ONEDRIVE_CLASSIFICACIO_URL.")
    u = urlsplit(link)
    if u.scheme != "https" or not u.hostname or not (
        u.hostname == "1drv.ms" or u.hostname == "onedrive.live.com" or u.hostname.endswith(".sharepoint.com")
    ):
        raise ValueError("Cal un enllaç HTTPS de OneDrive/SharePoint.")
    # Keep query tokens intact. Try download flag and original; validate Excel bytes.
    query = [(k, v) for k, v in parse_qsl(u.query, keep_blank_values=True) if k != "download"]
    candidate = urlunsplit((u.scheme, u.netloc, u.path, urlencode(query + [("download", "1")]), ""))
    for url in dict.fromkeys([candidate, link]):
        try:
            with urlopen(Request(url, headers={"User-Agent": "CCGracia-classificacio/1.0"}), timeout=60) as response:
                data = response.read(MAX_BYTES + 1)
            if len(data) <= MAX_BYTES and data.startswith(b"PK") and zipfile.is_zipfile(io.BytesIO(data)):
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    if "xl/workbook.xml" in z.namelist():
                        return data
        except Exception:
            pass  # Never print a sharing URL or token.
    raise ValueError("OneDrive no ha retornat un Excel descarregable. Reviseu l'enllaç; no activeu l'accés públic a dades internes. Es conserva l'última classificació.")

def extract(data):
    wb = openpyxl.load_workbook(io.BytesIO(data), data_only=True, keep_links=False)
    result = {}
    for year in (2027, 2026, 2025):
        matches = [s for s in wb if norm(s.title) == f"classificacio {year}"]
        if len(matches) != 1:
            raise ValueError(f"No s'ha trobat exactament una pestanya Classificació {year}.")
        s = matches[0]
        if s.sheet_state != "visible":
            raise ValueError(f"La pestanya {year} està oculta.")
        headers = [norm(c.value) for c in s[1]]
        try:
            rank = headers.index("ordre") + 1
            first = headers.index("nom") + 1
            last = headers.index("cognoms") + 1
            total = next(c.column for c in s[4] if norm(c.value) == "total")
        except (ValueError, StopIteration):
            raise ValueError(f"Capçaleres no reconegudes a {year}.") from None
        def visible(col):
            return not any(dim.hidden and dim.min is not None and dim.min <= col <= dim.max
                           for dim in s.column_dimensions.values())
        if not all(visible(c) for c in (rank, first, last, total)):
            raise ValueError(f"Columnes de classificació ocultes a {year}.")
        dates = [(c.column, c.value.date().isoformat() if isinstance(c.value, dt.datetime) else c.value.isoformat())
                 for c in s[1] if c.column > total and visible(c.column) and isinstance(c.value, dt.date)]
        if not dates:
            raise ValueError(f"No hi ha dates vàlides a {year}.")
        members = []
        for i in range(6, s.max_row + 1):
            if s.row_dimensions[i].hidden:
                continue
            names = [s.cell(i, c).value for c in (first, last)]
            name = " ".join(x.strip() for x in names if isinstance(x, str) and x.strip())
            if not name:
                continue
            pos = number(s.cell(i, rank).value)
            if pos is None:
                continue
            members.append({"rank": pos, "name": name, "total": number(s.cell(i, total).value),
                            "points": [number(s.cell(i, c).value) for c, _ in dates]})
        members.sort(key=lambda m: m["rank"])
        result[str(year)] = {"dates": [d for _, d in dates], "members": members}
        print(f"{year}: {len(members)} files amb nom i {len(dates)} dates.")
        if any(not d.startswith(str(year)+"-") for _, d in dates):
            print(f"AVÍS {year}: hi ha dates d'un altre any; s'han conservat tal com figuren a l'Excel.")
    return result

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--file", type=Path, help="Prova local: no utilitza OneDrive")
    parser.add_argument("--output", type=Path, default=Path("classificacio-data.json"))
    args = parser.parse_args()
    seasons = extract(args.file.read_bytes() if args.file else download())
    old = {}
    if args.output.exists():
        old = json.loads(args.output.read_text(encoding="utf-8"))
    # Protect a previously published ranking against accidental empty imports.
    for year, season in seasons.items():
        if not season["members"] and old.get("seasons", {}).get(year, {}).get("members"):
            raise ValueError(f"La temporada {year} ha quedat buida. Es conserva la versió anterior; reviseu l'Excel.")
    if old.get("seasons") == seasons:
        print("Sense canvis.")
        return
    payload = {"schema": 1, "updated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "seasons": seasons}
    temp = args.output.with_suffix(".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":"))+"\n", encoding="utf-8")
    temp.replace(args.output)
    print("JSON actualitzat correctament.")

if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        # Only known validation messages safe; avoid tracebacks and link leakage.
        print(str(e) if isinstance(e, ValueError) and str(e).startswith(("Falta", "Cal ", "OneDrive", "No s'ha", "La pestanya", "Capçaleres", "Columnes", "No hi ha", "La temporada")) else "Error llegint o exportant l'Excel. Reviseu el format i els permisos.", file=sys.stderr)
        sys.exit(1)
