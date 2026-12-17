#!/usr/bin/env python3
"""Writes ../testing/blind-reading-cards-v1.html: the blind-reading cards for the v1 symbol.
Use with the existing protocol and results template in ../../logo/testing/ (unchanged).
The cards are numbered K0-K6 as before, so the same results sheet works; record `v1` in the notes column.
python3 -I -B build_test_cards.py   (after build.py)
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def inline(name, **attrs):
    t = (ROOT / "svg" / f"{name}.svg").read_text()
    t = re.sub(r"<title>.*?</title>", "", t)            # no captions or hints for participants
    a = " ".join(f'{k}="{v}"' for k, v in attrs.items())
    return t.replace("<svg ", f"<svg {a} ", 1)


CARDS = [
    ("K0", "Warm-up: the real letter ق in Readex Pro (teaches the task)", '<span style="font:600 300px/1 \'Readex Pro\'">ق</span>'),
    ("K1", "v1 symbol, RTL form (intended ع), ink on white, large. Fully blind first impression.", inline("symbol-ain-black", width=360, height=360)),
    ("K2", "v1 small-size cut, RTL, at 24 px and 16 px, actual size", inline("symbol-ain-small-black", width=24, height=24)
     + '<span style="display:inline-block;width:40px"></span>' + inline("symbol-ain-small-black", width=16, height=16)),
    ("K3", "v1 Arabic app icon (saffron symbol on ink tile)", inline("app-icon-ar", width=260, height=260)),
    ("K4", "v1 Arabic horizontal lockup: symbol ع + صب. Ask: read this word aloud.", inline("lockup-ar-horizontal-black", height=180)),
    ("K5", "v1 symbol, LTR form (intended 3). Shown after the Arabic cards.", inline("symbol-3-black", width=360, height=360)),
    ("K6", "v1 drawn Arabic wordmark عصب alone. Ask: read this word aloud. (Checks the drawn letters.)", inline("wordmark-ar-black", height=170)),
]


def main():
    (ROOT / "testing").mkdir(exist_ok=True)
    pages = "".join(f'<section class="card"><div class="art">{art}</div><span class="code">{c}</span></section>' for c, _, art in CARDS)
    key = "".join(f"<tr><td>{c}</td><td>{w}</td></tr>" for c, w, _ in CARDS)
    (ROOT / "testing" / "blind-reading-cards-v1.html").write_text(f'''<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>Cards</title>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@600&display=swap" rel="stylesheet">
<style>@page{{size:A5 landscape;margin:0}} body{{margin:0;background:#E4E0D8;font-family:"Readex Pro",system-ui,sans-serif}}
.card{{width:210mm;height:148mm;margin:10mm auto;position:relative;display:grid;place-items:center;background:#fff;border-radius:4mm;break-after:page}}
.art svg{{display:inline-block;vertical-align:middle}} .code{{position:absolute;bottom:6mm;left:8mm;font-size:11px;color:#ABA59C;direction:ltr}}
.key{{width:210mm;margin:10mm auto;background:#fff;padding:8mm;font-size:13px;direction:ltr;text-align:left}} .key td{{border-bottom:1px solid #E4E0D8;padding:6px;vertical-align:top}}
@media print{{body{{background:#fff}} .card{{margin:0;border-radius:0}} .key{{break-before:page}}}}</style></head><body>{pages}
<div class="key"><b>FACILITATOR KEY (v1 symbol). Do not show to participants; remove this page before printing.</b>
<p>Protocol and results template: <code>docs/brand/identity/logo/testing/</code>. Same card codes; write “v1” in the notes column.</p><table>{key}</table></div></body></html>''')
    print("wrote testing/blind-reading-cards-v1.html")


if __name__ == "__main__":
    main()
