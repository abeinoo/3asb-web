#!/usr/bin/env python3
"""Writes ../presentation.html, the logo presentation for owner review. Run after build.py.
python3 -I -B build_presentation.py
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INK, SAFFRON, PAPER, WARM, ASPHALT = "#1C1A17", "#FFAD14", "#FFFFFF", "#FAF8F4", "#1E1D1B"


def img(name, h=None, w=None, alt="", style=""):
    size = (f' height="{h}"' if h else "") + (f' width="{w}"' if w else "")
    return f'<img src="svg/{name}.svg"{size} alt="{alt}" style="display:block;{style}">'


def stage(bg, inner, cls="", pad="64px"):
    return f'<div class="stage {cls}" style="background:{bg};padding:{pad}">{inner}</div>'


def real_sizes():
    rows = ""
    tests = [
        ("Symbol · 3", lambda s: img(("symbol-3-small-black" if s <= 24 else "symbol-3-black"), h=s, w=s)),
        ("Symbol · ع", lambda s: img(("symbol-ain-small-black" if s <= 24 else "symbol-ain-black"), h=s, w=s)),
        ("Favicon / app icon", lambda s: img("favicon" if s <= 32 else "app-icon", h=s, w=s)),
        ("Horizontal · EN", lambda s: img("lockup-en-horizontal-black", h=s)),
        ("Horizontal · AR", lambda s: img("lockup-ar-horizontal-black", h=s)),
    ]
    for label, f in tests:
        cells = "".join(f'<div class="rs-cell">{f(s)}<small>{s}px</small></div>' for s in (16, 24, 48, 128))
        rows += f'<div class="rs-row"><span class="rs-lab">{label}</span>{cells}</div>'
    dark = "".join(f'<div class="rs-cell">{img("symbol-3-small-saffron" if s <= 24 else "symbol-3-saffron", h=s, w=s)}<small>{s}px</small></div>'
                   for s in (16, 24, 48, 128))
    dark += "".join(f'<div class="rs-cell">{img("lockup-ar-horizontal-reversed", h=s)}<small>{s}px</small></div>' for s in (16, 24, 48))
    rows += f'<div class="rs-row dark"><span class="rs-lab">On ink</span>{dark}</div>'
    return rows


def zooms():
    out = ""
    for name, px in (("symbol-3-small-black", 16), ("symbol-ain-small-black", 16), ("favicon", 16), ("favicon-ar", 16),
                     ("symbol-3-small-black", 24), ("symbol-ain-small-black", 24), ("favicon", 24)):
        out += f'<figure class="zoom"><canvas data-src="svg/{name}.svg" width="{px}" height="{px}"></canvas><figcaption>{name} · {px}px</figcaption></figure>'
    return out


def main():
    html = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>3asb / عصب logo system v1.0 (release candidate, not approved)</title>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{{--ink:{INK};--saffron:{SAFFRON};--warm:{WARM};--line:#E4E0D8;--mute:#6A655E}}
*{{box-sizing:border-box}} body{{margin:0;background:#EDEAE4;color:var(--ink);font-family:"Readex Pro",system-ui,sans-serif}}
.wrap{{max-width:1240px;margin:0 auto;padding:0 32px 64px}}
header.cover{{background:var(--saffron);min-height:560px;display:grid;place-items:center;position:relative}}
header.cover .meta{{position:absolute;left:32px;right:32px;bottom:22px;display:flex;justify-content:space-between;font-size:13px}}
.flag{{display:inline-block;background:var(--ink);color:#fff;font-size:12px;padding:4px 12px;border-radius:99px}}
h2{{font-size:13px;letter-spacing:0;color:var(--mute);font-weight:600;margin:56px 0 4px}}
h3{{font-size:28px;margin:0 0 18px;font-weight:700}}
p.lead{{max-width:72ch;color:#4E4A45;margin:-8px 0 18px;line-height:1.55}}
.stage{{border-radius:18px;display:grid;place-items:center;min-height:300px}}
.grid2{{display:grid;grid-template-columns:1fr 1fr;gap:16px}} .grid3{{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}}
.cap{{font-size:12px;color:var(--mute);margin:6px 2px 0}}
.rs-row{{display:flex;align-items:flex-end;gap:28px;background:#fff;border-radius:12px;padding:16px 20px;margin-bottom:8px}}
.rs-row.dark{{background:var(--ink);color:#A8A49C}} .rs-lab{{width:150px;font-size:13px;align-self:center}}
.rs-cell{{display:flex;flex-direction:column;align-items:center;gap:4px}} .rs-cell small{{font-size:11px;color:var(--mute)}}
.zoom{{margin:0;background:#fff;border-radius:10px;padding:8px;display:flex;flex-direction:column;align-items:center}}
.zoom canvas{{width:112px;height:112px;image-rendering:pixelated;border:1px solid var(--line)}} .zoom figcaption{{font-size:11px;color:var(--mute);margin-top:4px}}
.zooms{{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}}
.swatch{{border-radius:14px;padding:18px;height:140px;display:flex;flex-direction:column;justify-content:flex-end;font-size:13px}}
.files{{columns:3;font-size:13px;line-height:1.7;background:#fff;border-radius:12px;padding:18px 22px}} code{{font-size:12px}}
.tabbar{{display:flex;gap:6px;background:#DEDBD5;padding:10px 12px 0;border-radius:12px 12px 0 0}}
.tab{{display:flex;gap:8px;align-items:center;background:#fff;border-radius:8px 8px 0 0;padding:8px 14px;font-size:13px}}
.home{{background:linear-gradient(160deg,#3a352c,#1E1D1B);border-radius:18px;padding:36px;display:flex;gap:32px;align-items:flex-end;color:#fff;font-size:12px}}
.home div{{display:flex;flex-direction:column;align-items:center;gap:8px}}
.note{{background:#fff;border-radius:12px;padding:18px 22px;line-height:1.6;font-size:14px}}
</style></head><body>

<header class="cover">
  {img("lockup-en-horizontal-black", h=150, alt="3asb")}
  <div class="meta"><span class="flag">Logo system v1.0 · release candidate · not yet approved</span><span>3asb / عصب · 2026-12-15</span></div>
</header>

<div class="wrap">

<h2>01 · Primary logo</h2><h3>Ink on saffron</h3>
<p class="lead">The symbol is the first letter: three branches, one stroke, with a round node on each end. Read left to right it is the 3 of 3asb.
Mirrored for Arabic it is intended to be the ع of عصب. That Arabic reading still needs native-reader validation before approval.</p>
<div class="grid2">
  {stage(SAFFRON, img("lockup-en-horizontal-black", h=96, alt="3asb"))}
  {stage(SAFFRON, img("lockup-ar-horizontal-black", h=104, alt="عصب"))}
</div>

<h2>02 · On white and warm white</h2><h3>Ink</h3>
<div class="grid2">
  {stage(PAPER, img("lockup-en-horizontal-black", h=84, alt="3asb"), pad="56px")}
  {stage(WARM, img("lockup-ar-horizontal-black", h=92, alt="عصب"), pad="56px")}
</div>
<p class="cap">On light backgrounds the whole logo is ink. A saffron symbol on white is not used: it is only 1.9:1 against white.</p>

<h2>03 · Reversed</h2><h3>On ink</h3>
<div class="grid2">
  {stage(INK, img("lockup-en-horizontal-reversed", h=84, alt="3asb"), pad="56px")}
  {stage(INK, img("lockup-ar-horizontal-reversed", h=92, alt="عصب"), pad="56px")}
  {stage(INK, img("lockup-en-horizontal-white", h=84, alt="3asb"), pad="56px")}
  {stage(ASPHALT, img("lockup-ar-horizontal-white", h=92, alt="عصب"), pad="56px")}
</div>
<p class="cap">Top: saffron symbol with a white word (the reversed primary). Bottom: one-colour white, for photography and single-colour print.</p>

<h2>04 · English, Arabic and bilingual</h2><h3>Lockups</h3>
<div class="grid3">
  {stage(PAPER, img("lockup-en-stacked-black", h=210, alt="3asb"), pad="40px")}
  {stage(PAPER, img("lockup-ar-stacked-black", h=210, alt="عصب"), pad="40px")}
  {stage(SAFFRON, img("lockup-bilingual-stacked-black", h=250, alt="3asb عصب"), pad="32px")}
</div>
<div class="grid2" style="margin-top:16px">
  {stage(PAPER, img("lockup-bilingual-horizontal-black", h=130, alt="3asb عصب"), pad="48px")}
  {stage(INK, img("lockup-bilingual-horizontal-reversed", h=130, alt="3asb عصب"), pad="48px")}
</div>
<div class="grid2" style="margin-top:16px">
  {stage(PAPER, img("wordmark-en-black", h=70, alt="3asb wordmark"), pad="40px")}
  {stage(PAPER, img("wordmark-ar-black", h=76, alt="عصب wordmark"), pad="40px")}
</div>
<p class="cap">Horizontal lockups: the symbol replaces the first letter, so nothing is repeated. Stacked and bilingual lockups: the symbol is an emblem above or beside the full names.
Wordmarks alone (last row) are for places where the symbol already appears nearby. The ب dot is a small node, echoing the symbol.</p>

<h2>05 · Symbol only</h2><h3>Works without the name</h3>
<div class="grid3">
  {stage(SAFFRON, img("symbol-3-black", h=200, w=200, alt="symbol 3"))}
  {stage(PAPER, img("symbol-ain-black", h=200, w=200, alt="symbol ع"))}
  {stage(INK, img("symbol-3-saffron", h=200, w=200, alt="symbol 3 saffron"))}
</div>
<div class="grid2" style="margin-top:16px">
  {stage(PAPER, img("symbol-master", h=360, w=360, alt="construction master"), pad="24px")}
  <div class="note"><b>Construction</b><br>
  One cubic-Bézier stroke with four segments on a 120-unit grid: head end → head → joint → tail → tail end. Round caps and joins, plus a round node centred on each end.
  Stroke 15, nodes r 12.5 (before fitting). The ink is fitted to the grid with a 6-unit margin.<br><br>
  The curve is drawn in the ع orientation, because that reading is harder to earn. The LTR 3 is its exact mirror (x → 120 − x), baked into the paths rather than applied as a transform.<br><br>
  <b>Small-size cut</b> (16–24 px): same curve, stroke 16, nodes r 11.5, so the three ends stay apart.<br><br>
  <b>Wordmarks</b>: drawn monoline, stroke 14, shared baseline and x-height in both scripts. Bowls are circles; the s is two elliptical arcs. Geometric and round, built to sit beside Readex Pro.<br><br>
  <b>Clear space</b>: ½ of the symbol's height on all sides. <b>Minimum sizes</b>: horizontal lockup 24 px tall; symbol 16 px (small-size cut below 32 px).</div>
</div>

<h2>06 · App icon and favicon</h2><h3>Ink tile, saffron symbol</h3>
<div class="home">
  <div>{img("app-icon", h=120, w=120, style="border-radius:27px")}3asb</div>
  <div>{img("app-icon", h=76, w=76, style="border-radius:17px")}76 px</div>
  <div>{img("app-icon", h=60, w=60, style="border-radius:13px")}60 px</div>
  <div>{img("app-icon-ar", h=120, w=120, style="border-radius:27px")}عصب (ع)</div>
  <div>{img("app-icon-maskable", h=120, w=120, style="border-radius:60px")}Android mask</div>
</div>
<div style="margin-top:16px">
  <div class="tabbar"><span class="tab">{img("favicon", h=16, w=16)}3asb · Today</span><span class="tab" dir="rtl">{img("favicon-ar", h=16, w=16)}عصب · النهارده</span><span class="tab">{img("favicon", h=16, w=16)}Shifts</span></div>
</div>
<p class="cap">The tile is ink, not saffron: a saffron tile with a dark glyph sits too close to Miro's app icon (ruled out in ideation). The Arabic icon uses the ع symbol (decision L1).
The maskable version keeps the symbol inside the 80% safe zone for Android adaptive icons and PWAs.</p>

<h2>07 · Real-size tests</h2><h3>16, 24, 48 and 128 px</h3>
{real_sizes()}
<div class="zooms">{zooms()}</div>
<p class="cap">Top: true CSS pixels. Bottom: the 16 and 24 px renders enlarged with no smoothing, to show what a screen actually draws. Below 32 px the small-size cut is used.</p>

<h2>08 · Colour</h2><h3>Palette used by the logo</h3>
<div class="grid3">
  <div class="swatch" style="background:{SAFFRON}"><b>Saffron</b>#FFAD14 · primary background · ink on saffron 9.3:1</div>
  <div class="swatch" style="background:{INK};color:#fff"><b>Ink</b>#1C1A17 · logo colour</div>
  <div class="swatch" style="background:{WARM};border:1px solid var(--line)"><b>Warm white</b>#FAF8F4 · and Paper #FFFFFF</div>
</div>

<h2>09 · Files</h2><h3>svg/ and png/</h3>
<div class="files">
<b>Symbol</b><br><code>symbol-master.svg</code><br><code>symbol-3-{{black,white,saffron}}.svg</code><br><code>symbol-ain-{{black,white,saffron}}.svg</code><br><code>symbol-{{3,ain}}-small-*.svg</code> (16–24 px)<br><br>
<b>Wordmarks</b><br><code>wordmark-en-{{black,white,reversed}}.svg</code><br><code>wordmark-ar-{{black,white,reversed}}.svg</code><br><br>
<b>Lockups</b> (each in black, white and reversed)<br><code>lockup-en-horizontal</code><br><code>lockup-en-stacked</code><br><code>lockup-ar-horizontal</code><br><code>lockup-ar-stacked</code><br><code>lockup-bilingual-stacked</code><br><code>lockup-bilingual-horizontal</code><br><br>
<b>Icons</b><br><code>app-icon.svg</code>, <code>app-icon-ar.svg</code>, <code>app-icon-maskable.svg</code><br><code>favicon.svg</code>, <code>favicon-ar.svg</code><br><br>
<b>PNG</b> (transparent): every lockup and wordmark, symbols at 512/128 and the small cut at 48/24/16, app icons at 1024/512/192/180, favicons at 48/32/16.
</div>

<h2>10 · Status</h2><h3>What is not done</h3>
<div class="note">
<b>Not approved.</b> This is a release candidate for owner review. The name is not registered, so no ® or ™ marks are used.<br>
<b>Arabic reading not validated.</b> The ع symbol has not been tested with native readers. Card set: <code>testing/blind-reading-cards-v1.html</code>, run with the protocol in <code>../logo/testing/</code>.<br>
<b>Before production:</b> a type designer should review the drawn Arabic wordmark. Strokes must be outlined (converted to filled shapes) for print, and a trademark search done on the symbol and both wordmarks.
</div>

</div>
<script>
document.querySelectorAll("canvas[data-src]").forEach(c=>{{const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);
const i=new Image();i.onload=()=>x.drawImage(i,0,0,c.width,c.height);i.src=c.dataset.src;}});
</script>
</body></html>'''
    (ROOT / "presentation.html").write_text(html)
    print("wrote", ROOT / "presentation.html")


if __name__ == "__main__":
    main()
