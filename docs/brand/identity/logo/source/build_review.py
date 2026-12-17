#!/usr/bin/env python3
"""Writes ../symbol-a-review.html: refined A against the v0.2 original, real-size tests,
lockups, app icon and favicon. Run after build_symbol.py.  python3 -I build_review.py
"""
import json
import sys
from pathlib import Path as _P
sys.path.insert(0, str(_P(__file__).resolve().parent))  # python3 -I drops the script dir
from build_symbol import ALL, body, tile, svg, INK, SAFFRON, PAPER, ASPHALT, OUT

V = ALL()
DISPLAY, SMALL, ORIG = V["a-nodes"][2], V["a-nodes-small"][2], V["a0-nodes-v02"][2]


def inline(var, color, rtl, px):
    return svg(body(var, color, mirror=not rtl), w=px).replace("<svg ", '<svg style="display:block" ', 1)


def pick(px):  # the cut a product would ship at that size
    return SMALL if px <= 32 else DISPLAY


def real_size_rows():
    rows = ""
    for bg, fg, label in ((PAPER, INK, "Ink on Paper"), ("#F7F3EA", INK, "Ink on Receipt"),
                          (INK, SAFFRON, "Saffron on Ink"), (ASPHALT, PAPER, "Paper on Asphalt"),
                          (SAFFRON, INK, "Ink on Saffron")):
        for rtl in (False, True):
            cells = "".join(f'<div class="cell">{inline(pick(px), fg, rtl, px)}<small>{px}</small></div>'
                            for px in (16, 24, 32, 48, 96))
            rows += (f'<div class="rs" style="background:{bg};color:{"#A8A49C" if bg in (INK, ASPHALT) else "#4E4A45"}">'
                     f'<span class="lab">{label} · {"RTL ع" if rtl else "LTR 3"}</span>{cells}</div>')
    return rows


def main():
    srcs = {f"{n}-{r}": svg(body(v, INK, mirror=(r == "3")))
            for n, v in (("orig", ORIG), ("disp", DISPLAY), ("small", SMALL)) for r in ("3", "ain")}
    zoom = "".join(
        f'<div class="z"><canvas data-k="{n}-{r}" width="{px}" height="{px}"></canvas><small>{lab} · {px}px</small></div>'
        for n, lab in (("orig", "A0 original"), ("small", "A refined, small cut")) for r in ("3", "ain") for px in (16, 24))
    before_after = "".join(
        f'<figure>{inline(v, INK, rtl, 220)}<figcaption>{lab} · {"ع" if rtl else "3"}</figcaption></figure>'
        for v, lab in ((ORIG, "A0 · v0.2 original"), (DISPLAY, "A · refined")) for rtl in (False, True))
    big = "".join(f'<div style="background:{bg};border-radius:14px">{inline(DISPLAY, fg, rtl, 512)}</div>'
                  for bg, fg, rtl in ((PAPER, INK, False), (INK, SAFFRON, True)))
    tiles = lambda m: (
        f'{tile(DISPLAY, SAFFRON, INK, mirror=m).replace("<svg ", "<svg width=\"180\" height=\"180\" ", 1)}'
        f'{tile(DISPLAY, SAFFRON, INK, mirror=m).replace("<svg ", "<svg width=\"60\" height=\"60\" ", 1)}'
        f'{tile(DISPLAY, SAFFRON, INK, mirror=m).replace("<svg ", "<svg width=\"40\" height=\"40\" ", 1)}'
        f'{tile(SMALL, SAFFRON, INK, mirror=m, size=32, radius=7, pad=0.1).replace("<svg ", "<svg width=\"32\" height=\"32\" ", 1)}'
        f'{tile(SMALL, SAFFRON, INK, mirror=m, size=32, radius=7, pad=0.1).replace("<svg ", "<svg width=\"16\" height=\"16\" ", 1)}')
    html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<title>3asb symbol A (Nodes): refinement review v0.3 (draft)</title>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;600;700&display=swap" rel="stylesheet">
<style>
body{{margin:0;background:#E4E0D8;font-family:"Readex Pro",system-ui,sans-serif;color:{INK}}}
.top{{padding:26px 34px 6px}} h1{{margin:6px 0;font-size:26px}} .top p{{margin:4px 0;max-width:120ch;color:#4E4A45}}
.flag{{display:inline-block;background:{INK};color:#fff;font-size:12px;padding:3px 10px;border-radius:99px}}
section{{background:#fff;margin:16px 34px;border-radius:16px;padding:20px 24px}} h2{{margin:0 0 4px;font-size:20px}} section>p{{margin:0 0 12px;color:#6A655E;font-size:14px}}
.row{{display:flex;gap:14px;flex-wrap:wrap;align-items:flex-end}} figure{{margin:0;background:#FAF8F4;border-radius:12px;padding:10px}} figcaption{{font-size:13px;text-align:center;color:#6A655E}}
.rs{{display:flex;align-items:flex-end;gap:18px;padding:10px 14px;border-radius:10px;margin-bottom:6px}} .lab{{width:200px;font-size:12px}}
.cell{{display:flex;flex-direction:column;align-items:center;gap:3px}} small{{font-size:11px}}
.z{{display:flex;flex-direction:column;align-items:center;gap:4px}} canvas{{width:96px;height:96px;image-rendering:pixelated;border:1px solid #E4E0D8;background:#fff}}
.lock{{display:flex;align-items:center;justify-content:center;padding:22px;border-radius:12px;background:#FAF8F4}} .lock.d{{background:{ASPHALT}}}
.locks{{display:grid;grid-template-columns:1fr 1fr;gap:10px}}
.tab{{display:inline-flex;gap:8px;align-items:center;background:#fff;border-radius:8px 8px 0 0;padding:7px 12px;font-size:13px}} .tabs{{background:#DEDBD5;padding:8px 10px 0;border-radius:10px;display:flex;gap:6px}}
.tabs.d{{background:#2A2926}} .tabs.d .tab{{background:#3D3B37;color:#D9D6CF}}
</style></head><body>
<div class="top"><span class="flag">Review v0.3 · A (Nodes) primary candidate · direction approved, identity NOT final</span>
<h1>3asb symbol A · Nodes: refinement review</h1>
<p>A is one stroke with a round node on each of its three ends: the head end, the joint and the tail end. The LTR form reads 3; the exact mirror is meant to read ع.
<b>The Arabic reading is not yet validated</b>; see <code>testing/blind-reading-test.html</code>. All sizes below are true CSS pixels, at device scale 1 when rendered for the previews.</p></div>

<section><h2>1 · Refined A against the original A</h2>
<p>Head narrowed and its end tucked in; joint lowered (head ≈38%, tail ≈62% of the height); tail swings wider than the head and ends well past it, which is the main cue separating ع from Latin “Ɛ”; nodes spaced further apart.</p>
<div class="row">{before_after}</div></section>

<section><h2>2 · Small sizes: true pixels, enlarged</h2>
<p>At 16 px the original’s head node and joint node merge. The small-size cut (same skeleton and nodes, heavier stroke, used for 16–32 px) keeps three separate nodes.</p>
<div class="row">{zoom}</div></section>

<section><h2>3 · Real sizes: 16, 24, 32, 48, 96 px, light and dark</h2>
<p>16–32 px use the small-size cut; 48 px and up use the display cut.</p>{real_size_rows()}</section>

<section><h2>4 · 512 px</h2><div class="row">{big}</div></section>

<section><h2>5 · Integrated lockups</h2>
<p>The symbol replaces the wordmark’s first letter, so nothing is doubled: symbol + “asb”, symbol + “صب”. The lockups use the small-size cut so its stroke sits closer to the wordmark’s.</p>
<div class="locks">
<div class="lock" dir="ltr"><img src="lockup-v2-en.svg" height="96" alt="3asb"></div>
<div class="lock" dir="rtl"><img src="lockup-v2-ar.svg" height="108" alt="عصب"></div>
<div class="lock d" dir="ltr"><img src="lockup-v2-en-reversed.svg" height="96" alt="3asb"></div>
<div class="lock d" dir="rtl"><img src="lockup-v2-ar-reversed.svg" height="108" alt="عصب"></div>
<div class="lock" dir="ltr"><img src="lockup-v2-en.svg" height="28" alt="3asb"></div>
<div class="lock" dir="rtl"><img src="lockup-v2-ar.svg" height="32" alt="عصب"></div>
</div></section>

<section><h2>6 · App icon and favicon</h2>
<p>Ink tile, Saffron symbol; no circle. The app icon is shown at 180, 60 and 40 px, then the favicon at 32 and 16 px. The ع set is for Arabic-locale pages (decision L1).</p>
<div class="row">{tiles(True)}</div><div class="row" style="margin-top:10px">{tiles(False)}</div>
<div style="margin-top:14px;display:grid;gap:8px">
<div class="tabs"><span class="tab"><img src="favicon-v2.svg" width="16" alt="">3asb · Today</span><span class="tab" dir="rtl"><img src="favicon-v2-ain.svg" width="16" alt="">عصب · النهارده</span><span class="tab"><img src="favicon-v2-bare.svg" width="16" alt="">bare ink</span></div>
<div class="tabs d"><span class="tab"><img src="favicon-v2.svg" width="16" alt="">3asb · Today</span><span class="tab" dir="rtl"><img src="favicon-v2-ain.svg" width="16" alt="">عصب · النهارده</span><span class="tab"><img src="favicon-v2-bare.svg" width="16" alt="">bare ink fails on dark</span></div></div></section>

<section><h2>7 · Construction master</h2><p>120-unit grid. Skeleton, Bézier handles (red), path ends (green), guides through the three nodes (dashed).</p>
<img src="symbol-master.svg" width="420" alt="Construction master"></section>
<script>
const S={json.dumps(srcs)};
document.querySelectorAll("canvas").forEach(c=>{{const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);
const i=new Image();i.onload=()=>x.drawImage(i,0,0,c.width,c.height);i.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(S[c.dataset.k]);}});
</script></body></html>'''
    (OUT / "symbol-a-review.html").write_text(html)
    print("wrote", OUT / "symbol-a-review.html")


if __name__ == "__main__":
    main()
