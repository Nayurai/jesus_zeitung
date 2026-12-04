"""Baut aus quelle/index.html + quelle/bilder/ die fertige Einzeldatei ../Rheinische-Post.html.

Alle Bilder werden als data-URL eingebettet, damit die Zeitung als EINE Datei funktioniert.
Aufruf:  python build.py
"""
import base64
import json
import pathlib
import re
import time

HERE = pathlib.Path(__file__).resolve().parent
SRC = HERE / "index.html"
OUT = HERE.parent / "Rheinische-Post.html"
STAMP_TAG = '<meta name="rp-saved" content="0">'


def inline(match: re.Match) -> str:
    data = base64.b64encode((HERE / match.group(1)).read_bytes()).decode("ascii")
    return f'src="data:image/jpeg;base64,{data}"'


html = SRC.read_text(encoding="utf-8")
html, count = re.subn(r'src="(bilder/[^"]+\.jpe?g)"', inline, html)
if STAMP_TAG not in html:
    raise SystemExit("rp-saved-Meta-Tag nicht gefunden")
# verschlüsselter GitHub-Schlüssel fürs Online-Speichern (siehe schluessel_einrichten.mjs)
KEY_TAG = '<script type="application/json" id="rp-key">null</script>'
key_file = HERE / "schluessel.json"
if key_file.exists():
    key_json = json.dumps(json.loads(key_file.read_text(encoding="utf-8")), separators=(",", ":"))
    html = html.replace(KEY_TAG, f'<script type="application/json" id="rp-key">{key_json}</script>')
# Zeitstempel: lokale Bearbeitungen, die älter als diese Datei sind, werden nicht darübergelegt.
html = html.replace(STAMP_TAG, f'<meta name="rp-saved" content="{int(time.time() * 1000)}">')
OUT.write_text(html, encoding="utf-8")
print(f"{count} Bilder eingebettet -> {OUT} ({OUT.stat().st_size / 1024:.0f} KB)")
