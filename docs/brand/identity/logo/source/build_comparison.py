#!/usr/bin/env python3
"""Writes ../symbol-comparison.html: the four symbol variations side by side.

Run after build_symbol.py:  python3 -I build_comparison.py
"""
import sys
from pathlib import Path as _P
sys.path.insert(0, str(_P(__file__).resolve().parent))  # python3 -I drops the script dir
from build_symbol import VARIATIONS, ALL, body, tile, svg, lockup_svg, INK, SAFFRON, PAPER, ASPHALT, OUT

# Small-size cut per variation (used for favicons and inside lockups). Only A has one.
SMALL = {"a-nodes": ALL()["a-nodes-small"][2]}
PRIMARY = "a-nodes"

BG = {"paper": PAPER, "receipt": "#F7F3EA", "ink": INK, "asphalt": ASPHALT, "saffron": SAFFRON}


def sym(var, color, rtl, px, extra=""):
    return svg(body(var, color, mirror=not rtl), w=px).replace("<svg ", f'<svg style="display:block{extra}" ', 1)


import re
def _wm(file, vb, h=52):
    t = (OUT / file).read_text()
    t = re.sub(r'viewBox="[^"]*"', f'viewBox="{vb}"', t, count=1)
    w = round(h * float(vb.split()[2]) / float(vb.split()[3]))
    t = re.sub(r'\s(width|height)="[^"]*"', "", t)
    return t.replace("<svg ", f'<svg width="{w}" height="{h}" style="display:block" ', 1)

WM = {"en": _wm("wordmark-en.svg", "-2 8 262 100"),
      "en-asb": _wm("wordmark-en.svg", "50 8 210 100"), "en-asb-rev": _wm("wordmark-en-reversed.svg", "50 8 210 100"),
      "ar-sb": _wm("wordmark-ar.svg", "6 38 172 98"), "ar-sb-rev": _wm("wordmark-ar-reversed.svg", "6 38 172 98")}


def section(key):
    name, note, var = VARIATIONS[key]
    sm = SMALL.get(key, var)
    big = (f'<div class="pair"><figure>{sym(var, INK, False, 200)}<figcaption>LTR · reads <b>3</b></figcaption></figure>'
           f'<figure>{sym(var, INK, True, 200)}<figcaption>RTL · reads <b lang="ar">ع</b></figcaption></figure></div>')
    swatches = "".join(
        f'<div class="sw" style="background:{BG[bg]}">{sym(var, fg, rtl, 72)}<small style="color:{lab}">{t}</small></div>'
        for bg, fg, rtl, t, lab in [
            ("paper", INK, False, "Ink / Paper", "#6A655E"), ("receipt", INK, True, "Ink / Receipt", "#6A655E"),
            ("ink", SAFFRON, False, "Saffron / Ink", "#A8A49C"), ("asphalt", SAFFRON, True, "Saffron / Asphalt", "#A8A49C"),
            ("asphalt", PAPER, False, "Reversed", "#A8A49C"), ("saffron", INK, True, "Ink / Saffron", "#1C1A17")])
    sizes = "".join(
        f'<div class="sz">{sym(var, INK, rtl, px)}<small>{px}</small></div>'
        for rtl in (False, True) for px in (96, 48, 24, 16))
    zoom = "".join(f'<canvas class="zoom" data-key="{key}" data-rtl="{int(rtl)}" data-px="{px}" width="{px}" height="{px}"></canvas>'
                   for rtl in (False, True) for px in (16, 24))
    icons = (f'<div class="icons">'
             f'{tile(var, SAFFRON, INK, mirror=True).replace("<svg ", "<svg width=\"88\" height=\"88\" ", 1)}'
             f'{tile(var, SAFFRON, INK, mirror=False).replace("<svg ", "<svg width=\"88\" height=\"88\" ", 1)}'
             f'{tile(sm, SAFFRON, INK, mirror=True, size=32, radius=7, pad=0.1, stroke_scale=1.0 if key in SMALL else 1.2).replace("<svg ", "<svg width=\"32\" height=\"32\" ", 1)}'
             f'{tile(sm, SAFFRON, INK, mirror=True, size=32, radius=7, pad=0.1, stroke_scale=1.0 if key in SMALL else 1.2).replace("<svg ", "<svg width=\"16\" height=\"16\" ", 1)}'
             f'{tile(sm, SAFFRON, INK, mirror=False, size=32, radius=7, pad=0.1, stroke_scale=1.0 if key in SMALL else 1.2).replace("<svg ", "<svg width=\"16\" height=\"16\" ", 1)}'
             f'<small>App icon 3 / ع · favicon 32 · 16 (3, ع)</small></div>')
    L = lambda ltr, rev, h: lockup_svg(sm, ltr, rev).replace("<svg ", f'<svg height="{h}" style="display:block;max-width:100%" ', 1)
    lockups = (f'<small>Integrated: the symbol <i>is</i> the first letter (symbol + “asb” / symbol + “صب”), so nothing doubles.</small>'
               f'<div class="lock" dir="ltr">{L(True, False, 60)}</div>'
               f'<div class="lock" dir="rtl">{L(False, False, 66)}</div>'
               f'<div class="lock dark" dir="ltr">{L(True, True, 60)}</div>'
               f'<div class="lock dark" dir="rtl">{L(False, True, 66)}</div>')
    reading = (f'<div class="read" dir="rtl" lang="ar">'
               f'<span class="glyph">{sym(var, INK, True, 76)}</span><span class="f1">ع</span><span class="f2">ع</span><span class="f3">ع</span>'
               f'<span class="ctx"><span class="inl">{sym(var, INK, True, 46)}</span>صب</span></div>'
               f'<small>Symbol (left in this RTL row = last) beside ع set in Readex Pro, Noto Naskh Arabic and Cairo; then the symbol leading “صب”.</small>')
    star = '<span class="pick">Primary candidate · direction approved 2026-12-15</span>' if key == PRIMARY else '<span class="alt">Alternative (kept)</span>'
    return f'''<section id="{key}" class="{'primary' if key == PRIMARY else ''}"><header><h2>{name} {star}</h2><p>{note}</p></header>
<div class="grid"><div>{big}</div><div><h3>Colour</h3><div class="sws">{swatches}</div>
<h3>Sizes (CSS px) · and true pixels at 16 / 24, enlarged</h3><div class="szs">{sizes}</div><div class="zooms">{zoom}</div></div>
<div><h3>With the wordmarks</h3>{lockups}<h3>App icon &amp; favicon</h3>{icons}<h3>Reading test</h3>{reading}</div></div></section>'''


def main():
    secs = "".join(section(k) for k in VARIATIONS)
    srcs = {f"{k}-{r}": svg(body(v[2], INK, mirror=(r == "3"))) for k, v in VARIATIONS.items() for r in ("3", "ain")}
    import json
    html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<title>3asb symbol v0.2: comparison (exploration, not final)</title>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;600;700&family=Noto+Naskh+Arabic:wght@600&family=Cairo:wght@700&display=swap" rel="stylesheet">
<style>
body{{margin:0;background:#E4E0D8;font-family:"Readex Pro",system-ui,sans-serif;color:{INK}}}
.top{{padding:28px 36px 8px}} .top h1{{margin:4px 0;font-size:26px}} .top p{{margin:4px 0;max-width:110ch;color:#4E4A45}}
.flag{{display:inline-block;background:{INK};color:#fff;font-size:12px;padding:3px 10px;border-radius:99px}}
section{{background:#fff;margin:18px 36px;border-radius:16px;padding:22px 26px}}
header h2{{margin:0;font-size:24px}} header p{{margin:4px 0 14px;color:#6A655E}}
h3{{font-size:13px;font-weight:600;color:#6A655E;margin:14px 0 8px}}
.grid{{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(0,1fr);gap:28px;align-items:start}}
.pair{{display:flex;gap:14px}} figure{{margin:0;background:#FAF8F4;border-radius:12px;padding:10px}} figcaption{{font-size:13px;text-align:center;color:#6A655E}}
.sws{{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}} .sw{{border-radius:10px;padding:10px;display:flex;flex-direction:column;align-items:center;border:1px solid #E4E0D8}}
small{{font-size:11px;color:#6A655E}}
.szs{{display:flex;align-items:flex-end;gap:12px}} .sz{{display:flex;flex-direction:column;align-items:center;gap:2px}}
.zooms{{display:flex;gap:10px;margin-top:10px}} .zoom{{width:72px;height:72px;image-rendering:pixelated;background:#fff;border:1px solid #E4E0D8}}
.lock{{display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:10px;background:#FAF8F4;margin-bottom:8px}} .lock.dark{{background:{ASPHALT}}}
.icons{{display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap}}
.read{{display:flex;flex-wrap:wrap;align-items:center;gap:12px;max-width:100%;overflow:hidden;background:#FAF8F4;border-radius:10px;padding:6px 14px}}
.f1{{font:600 64px/1.2 "Readex Pro"}} .f2{{font:600 64px/1.2 "Noto Naskh Arabic"}} .f3{{font:700 64px/1.2 Cairo}}
.ctx{{font:600 46px/1 "Readex Pro";display:flex;align-items:center}} .inl{{display:inline-block;margin-inline-end:-4px}}
section.primary{{outline:4px solid #FFAD14;outline-offset:-4px}} .pick{{font-size:12px;background:#FFAD14;color:#1C1A17;padding:3px 10px;border-radius:99px;vertical-align:middle;margin-inline-start:8px}} .alt{{font-size:12px;background:#F2EFE9;color:#6A655E;padding:3px 10px;border-radius:99px;vertical-align:middle;margin-inline-start:8px}}
.verdict{{background:#fff;margin:18px 36px 36px;border-radius:16px;padding:22px 26px}} table{{border-collapse:collapse;width:100%;font-size:14px}}
td,th{{border-bottom:1px solid #E4E0D8;padding:8px;text-align:start;vertical-align:top}}
</style></head><body>
<div class="top"><span class="flag">Exploration v0.3 · A selected as primary candidate · identity NOT final</span>
<h1>3asb symbol: “Three branches, one stroke: reads 3 → and ع ←”</h1>
<p><b>Update v0.3:</b> the owner selected A · Nodes as the direction (design direction only). A below is the refined version; the v0.2 original is in <code>explore/a0-nodes-v02-*.svg</code> and in <code>symbol-a-review.html</code>. B, C and D are unchanged and kept as alternatives.<br>Four refinements of one idea. Each is a single continuous stroke with three round ends: the head end, the pointed joint (the middle branch) and the tail end.
They are drawn in the ع orientation first, because that reading is harder to earn, and the LTR “3” is the exact mirror.
No circle, badge or container. The app icon and favicon use the platform’s rounded-square tile only.
The previous seal is kept in <code>logo/_archive/v0.1-seal/</code>.</p></div>
{secs}
<div class="verdict"><h2 style="margin-top:0">Comparison</h2>
<table><tr><th></th><th>Reads 3</th><th>Reads ع</th><th>16 px</th><th>Distinctive</th><th>Fits wordmarks</th></tr>
<tr style="background:#FFF1D6"><td><b>A · Nodes (refined) ★</b></td><td>Yes</td><td>Improved: narrower head, tail running past it. <b>Risk:</b> a node near the head could be read as a dot (ع → غ). Blind test pending.</td><td>Three nodes stay separate with the small-size cut</td><td><b>Highest</b> (closest to the reference)</td><td>Good with the small-size cut in lockups</td></tr>
<tr><td><b>B · Monoline</b></td><td>Strongest</td><td>Yes, but even bowls lean toward Latin “Ɛ”</td><td>Good</td><td>Medium</td><td>Good</td></tr>
<tr><td><b>C · Calligraphic</b></td><td>Yes (handwritten 3)</td><td><b>Strongest.</b> Small head, sweeping tail, as written</td><td>Good</td><td><b>High</b></td><td>Good; slightly freer than the geometric wordmark</td></tr>
<tr><td><b>D · Arc-built</b></td><td>Yes</td><td>Yes; the joint spur reads as the ع tooth</td><td><b>Best</b> (open counters)</td><td>Medium-high</td><td><b>Best</b> (same arc construction)</td></tr>
</table>
<p><b>Primary candidate: A · Nodes (owner's choice, 2026-12-15).</b> C and D stay as fallbacks if the blind-reading test shows that A's ع reading fails. Nothing here is validated by native readers yet: the readings above are the designer's own plus a comparison against three Arabic typefaces.</p></div>
<script>
const SRC={json.dumps(srcs)};
document.querySelectorAll("canvas.zoom").forEach(c=>{{const k=c.dataset.key+"-"+(c.dataset.rtl==="1"?"ain":"3");
const img=new Image();img.onload=()=>c.getContext("2d").drawImage(img,0,0,+c.dataset.px,+c.dataset.px);
img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(SRC[k]);}});
</script></body></html>'''
    (OUT / "symbol-comparison.html").write_text(html)
    print("wrote", OUT / "symbol-comparison.html")


if __name__ == "__main__":
    main()
