#!/usr/bin/env python3
"""3asb logo system v1.0 (release candidate, NOT approved): generator.

Stdlib only. Writes every SVG in ../svg/. Run:  python3 -I -B build.py
Then:  sh export_png.sh  (PNG exports)  and  python3 -I -B build_presentation.py

System
- Symbol "three branches, one stroke": one Bezier stroke with a round node on each end
  (head end, joint, tail end). Drawn in the ع orientation; the LTR "3" is its exact mirror.
  Skeleton = refined A (v0.3), the version approved for blind-reading testing.
- Wordmarks: drawn geometric monoline, round caps and joins, stroke 14 on a 100-unit body
  (baseline y 100, x-height ink 41-100, ascender ink 12). Built to sit with Readex Pro.
- Every file is a genuine vector SVG (stroked paths + circles). No raster, no text, no fonts.
  Outline the strokes before print production (see ../README.md).
"""
from pathlib import Path
import math

INK, SAFFRON, PAPER, WARM = "#1C1A17", "#FFAD14", "#FFFFFF", "#FAF8F4"
ROOT = Path(__file__).resolve().parent.parent
SVG = ROOT / "svg"

# ------------------------------------------------------------------ geometry
W = 14                       # wordmark stroke
BASE, XTOP, ASC = 93, 48, 19  # centre-lines: baseline, x-height, ascender (ink: 100 / 41 / 12)
MID = (BASE + XTOP) / 2       # 70.5
R = (BASE - XTOP) / 2         # 22.5  bowl radius (centre-line)
GAP = 13                      # ink-to-ink letter gap

# Symbol skeleton (ع orientation, 120-unit grid). Derived from refined A (v0.3, the version approved
# for blind-reading testing) with the head opened for the bolder v1 weight: head end T moved out
# (76,18 -> 80,20), head bowl widened (leftmost x 40 -> 37), joint P lowered (64,51 -> 66,53).
# Tail unchanged. Reason: at stroke 15 the v0.3 head counter closed up and the head node crowded the curl.
S_T, S_P, S_B = (80, 20), (66, 53), (100, 98)
SKELETON = [("M", S_T), ("C", (72, 4), (42, 4), (37, 24)), ("C", (34, 42), (50, 52), S_P),
            ("C", (44, 54), (20, 66), (22, 85)), ("C", (24, 106), (62, 110), S_B)]
CUTS = {                        # (stroke, node radius) before fitting
    "brand": (15, 12.5),       # bold: logo, lockups, app icon (>= 32 px)
    "small": (16, 11.5),       # favicon / 16-24 px: heavier line, smaller nodes, so the three ends stay apart
    "plain": (15, 0),          # no nodes: the "3" inside the full wordmark
}


def bez(p0, c0, c1, p1, n=32):
    for i in range(n + 1):
        t = i / n
        yield tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
                    for a, b, c, d in zip(p0, c0, c1, p1))


def symbol_geom(cut="brand", margin=6):
    """Skeleton fitted so the ink fills the 120 box with `margin`; returns (cmds, nodes, stroke, r)."""
    sw, nr = CUTS[cut]
    xs, ys, cur = [], [], None
    for c in SKELETON:
        pts = [c[1]] if c[0] == "M" else list(bez(cur, *c[1:]))
        for x, y in pts:
            xs += [x - sw / 2, x + sw / 2]; ys += [y - sw / 2, y + sw / 2]
        cur = c[-1]
    for x, y in (S_T, S_P, S_B):
        xs += [x - nr, x + nr]; ys += [y - nr, y + nr]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    k = (120 - 2 * margin) / max(x1 - x0, y1 - y0)
    ox, oy = 60 - k * (x0 + x1) / 2, 60 - k * (y0 + y1) / 2
    T = lambda p: (round(ox + k * p[0], 2), round(oy + k * p[1], 2))
    cmds = [(c[0], *map(T, c[1:])) for c in SKELETON]
    return cmds, [T(n) for n in (S_T, S_P, S_B)], round(sw * k, 2), round(nr * k, 2)


def symbol_ink(cut="brand", ltr=True):
    """Ink bbox of the fitted symbol in its 120 box."""
    cmds, nodes, sw, nr = symbol_geom(cut)
    xs, ys, cur = [], [], None
    for c in cmds:
        pts = [c[1]] if c[0] == "M" else list(bez(cur, *c[1:]))
        for x, y in pts:
            xs += [x - sw / 2, x + sw / 2]; ys += [y - sw / 2, y + sw / 2]
        cur = c[-1]
    for x, y in nodes:
        if nr:
            xs += [x - nr, x + nr]; ys += [y - nr, y + nr]
    x0, x1 = min(xs), max(xs)
    if ltr:
        x0, x1 = 120 - x1, 120 - x0
    return x0, min(ys), x1, max(ys)


def symbol_body(color, ltr=True, cut="brand"):
    cmds, nodes, sw, nr = symbol_geom(cut)
    f = (lambda p: (round(120 - p[0], 2), p[1])) if ltr else (lambda p: p)
    d = " ".join(c[0] + " ".join(f"{f(p)[0]:g},{f(p)[1]:g}" for p in c[1:]) for c in cmds)
    out = (f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{sw:g}" '
           f'stroke-linecap="round" stroke-linejoin="round"/>')
    if nr:
        out += "".join(f'<circle cx="{f(n)[0]:g}" cy="{n[1]:g}" r="{nr:g}" fill="{color}"/>' for n in nodes)
    return out


def placed_symbol(color, ltr, cut, height, left, top):
    """The symbol scaled so its ink is `height` tall, ink top-left at (left, top). Returns (svg, ink_width)."""
    x0, y0, x1, y1 = symbol_ink(cut, ltr)
    k = height / (y1 - y0)
    return (f'<g transform="translate({left - k * x0:.2f},{top - k * y0:.2f}) scale({k:.4f})">'
            f'{symbol_body(color, ltr, cut)}</g>', k * (x1 - x0))


# ------------------------------------------------------------------ wordmark EN
def stroke(d, color, w=W):
    return (f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" '
            f'stroke-linecap="round" stroke-linejoin="round"/>')


def ring(cx, cy, r, color, w=W):
    return f'<circle cx="{cx:g}" cy="{cy:g}" r="{r:g}" fill="none" stroke="{color}" stroke-width="{w}"/>'


def letter_a(x, color):          # x = ink left
    cx = x + W / 2 + R
    return ring(cx, MID, R, color) + stroke(f"M{cx + R:g},{XTOP} L{cx + R:g},{BASE}", color), 2 * R + W


S_W = 28                          # s centre-line width
def letter_s(x, color):
    sx, ry = x + W / 2, (BASE - XTOP) / 4
    rx = 11
    d = (f"M{sx + S_W:g},{XTOP} L{sx + rx:g},{XTOP} A{rx},{ry} 0 0 0 {sx + rx:g},{MID:g} "
         f"L{sx + S_W - rx:g},{MID:g} A{rx},{ry} 0 0 1 {sx + S_W - rx:g},{BASE} L{sx:g},{BASE}")
    return stroke(d, color), S_W + W


def letter_b(x, color):
    bx = x + W / 2
    return stroke(f"M{bx:g},{ASC} L{bx:g},{BASE}", color) + ring(bx + R, MID, R, color), 2 * R + W


def wordmark_en(color, with_three=True, three_color=None, x0=0):
    """'3asb' (with_three) or 'asb'. Returns (svg, ink_right)."""
    parts, x = [], x0
    if with_three:
        g, w = placed_symbol(three_color or color, True, "plain", 100 - 12, x, 12)
        parts.append(g); x += w + GAP
    for fn in (letter_a, letter_s, letter_b):
        g, w = fn(x, color)
        parts.append(g); x += w + GAP
    return "".join(parts), x - GAP


# ------------------------------------------------------------------ wordmark AR
# Built right-to-left from `right` (ink right edge). Letters: ع (initial) ص (medial) ب (final).
# Shared baseline with the Latin; the dot of ب is a small round node, echoing the symbol.
def wordmark_ar(color, with_ain=True, right=260):
    parts = []
    x = right - W / 2                                   # centre-line right edge
    if with_ain:
        # initial ع: an open bowl facing right, sitting on the baseline, its foot running into the baseline
        cx = x - R
        a0 = math.radians(-38)
        sx, sy = cx + R * math.cos(a0), MID + R * math.sin(a0)
        parts.append(stroke(f"M{sx:.2f},{sy:.2f} A{R},{R} 0 1 0 {cx:.2f},{BASE}", color))
        join = cx
        x = cx - R - GAP - 4                            # next letter starts left of the bowl
    # ص: flat loop on the baseline, rounded corner on the right, round end on the left
    loop_r = 15
    lr = x                                              # right end (centre-line)
    ll = lr - 50                                        # left end
    top = BASE - 2 * loop_r
    parts.append(stroke(f"M{lr:g},{BASE} L{ll + loop_r:g},{BASE} A{loop_r},{loop_r} 0 0 1 {ll + loop_r:g},{top:g} "
                        f"L{lr - loop_r:g},{top:g} A{loop_r},{loop_r} 0 0 1 {lr:g},{top + loop_r:g} L{lr:g},{BASE}", color))
    tooth = ll - 20                                     # the tooth (sinne) after the loop
    # ب final: baseline runs on and curls up at the end
    end = tooth - 56
    cr = 17
    base_right = join if with_ain else lr
    parts.append(stroke(f"M{base_right:g},{BASE} L{end + cr:g},{BASE} A{cr},{cr} 0 0 1 {end:g},{BASE - cr:g} L{end:g},{BASE - cr - 9:g}", color))
    parts.append(stroke(f"M{tooth:g},{BASE} L{tooth:g},{BASE - 24:g}", color))
    parts.append(f'<circle cx="{(tooth + end) / 2 + 2:g}" cy="{BASE + W / 2 + 15:g}" r="8.5" fill="{color}"/>')
    return "".join(parts), end - W / 2                 # ink left edge


# ------------------------------------------------------------------ files
def svg(inner, vb, title):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">'
            f'<title>{title}</title>{inner}</svg>\n')


def vb(x0, y0, x1, y1, pad=0):
    return f"{x0 - pad:.1f} {y0 - pad:.1f} {x1 - x0 + 2 * pad:.1f} {y1 - y0 + 2 * pad:.1f}"


SCHEMES = {  # suffix: (symbol colour, word colour, note)
    "black": (INK, INK, "one colour, ink: on saffron, white and warm white (primary on saffron)"),
    "white": (PAPER, PAPER, "one colour, white: on ink and on photography"),
    "reversed": (SAFFRON, PAPER, "saffron symbol + white word: on ink"),
}
SYM_H = 88  # symbol ink height in horizontal lockups = ascender top -> baseline


def lockups():
    files = {}
    for sch, (sc, wc, note) in SCHEMES.items():
        # EN horizontal: symbol IS the "3", followed by "asb"
        g, w = placed_symbol(sc, True, "brand", SYM_H, 0, 12)
        word, right = wordmark_en(wc, with_three=False, x0=w + GAP + 1)
        files[f"lockup-en-horizontal-{sch}.svg"] = svg(g + word, vb(0, 12, right, 100, 6), f"3asb logo, horizontal ({note})")
        # AR horizontal: ع symbol at the right, then "صب" to its left; the ع tail dips below the baseline
        sym_left, ar_h, ar_top = 300, 80, 33          # ع: 80 tall, tail 12 units below the baseline
        g, w = placed_symbol(sc, False, "brand", ar_h, sym_left, ar_top)
        word, left = wordmark_ar(wc, with_ain=False, right=sym_left - GAP - 1)
        files[f"lockup-ar-horizontal-{sch}.svg"] = svg(word + g, vb(left, ar_top, sym_left + w, 124, 6), f"عصب logo, horizontal ({note})")
        # Stacked: large symbol over the full wordmark
        for lang in ("en", "ar"):
            ltr = lang == "en"
            if ltr:
                word, right = wordmark_en(wc, three_color=wc); left = 0
            else:
                word, left = wordmark_ar(wc, right=260); right = 260
            cx = (left + right) / 2
            sh = 130
            x0, y0, x1, y1 = symbol_ink("brand", ltr)
            sw = sh / (y1 - y0) * (x1 - x0)
            g, _ = placed_symbol(sc, ltr, "brand", sh, cx - sw / 2, 12 - 36 - sh)
            bottom = 100 if ltr else 124
            files[f"lockup-{lang}-stacked-{sch}.svg"] = svg(
                g + f'<g>{word}</g>', vb(min(left, cx - sw / 2), 12 - 36 - sh, max(right, cx + sw / 2), bottom, 8),
                f"{'3asb' if ltr else 'عصب'} logo, stacked ({note})")
        # Bilingual stacked: symbol (3), then 3asb, then عصب, all centred
        en, en_r = wordmark_en(wc, three_color=wc)
        ar_w = 260 - wordmark_ar(wc, right=260)[1]
        en_w = en_r
        width = max(en_w, ar_w)
        cx = width / 2
        en_g = f'<g transform="translate({cx - en_w / 2:.2f},0)">{en}</g>'
        ar_word, ar_left = wordmark_ar(wc, right=260)
        ar_g = f'<g transform="translate({cx - (ar_left + 260) / 2:.2f},{100 + 34:.2f})">{ar_word}</g>'
        sh = 120
        x0, y0, x1, y1 = symbol_ink("brand", True)
        sw = sh / (y1 - y0) * (x1 - x0)
        g, _ = placed_symbol(sc, True, "brand", sh, cx - sw / 2, 12 - 34 - sh)
        files[f"lockup-bilingual-stacked-{sch}.svg"] = svg(g + en_g + ar_g, vb(0, 12 - 34 - sh, width, 124 + 134, 8),
                                                         f"3asb / عصب bilingual logo, stacked ({note})")
        # Bilingual horizontal: symbol, then two lines (3asb over عصب), start-aligned
        g, w = placed_symbol(sc, True, "brand", 132, 0, 22)
        k = 0.62
        en_g = f'<g transform="translate({w + 20:.2f},{12 - 12 * k:.2f}) scale({k})">{en}</g>'
        ar_g = f'<g transform="translate({w + 20 - ar_left * k:.2f},{12 + 82 - 12 * k + 6:.2f}) scale({k})">{ar_word}</g>'
        right = w + 20 + max(en_w, 260 - ar_left) * k
        files[f"lockup-bilingual-horizontal-{sch}.svg"] = svg(g + en_g + ar_g, vb(0, 12, right, 162, 6),
                                                            f"3asb / عصب bilingual logo, horizontal ({note})")
    return files


def symbols():
    files = {}
    for sch, (sc, _, note) in SCHEMES.items():
        for ltr, name in ((True, "3"), (False, "ain")):
            files[f"symbol-{name}-{'black' if sch == 'black' else 'white' if sch == 'white' else 'saffron'}.svg"] = svg(
                symbol_body(sc, ltr), "0 0 120 120", f"3asb symbol, {'LTR (3)' if ltr else 'RTL (ع)'}")
            files[f"symbol-{name}-small-{'black' if sch == 'black' else 'white' if sch == 'white' else 'saffron'}.svg"] = svg(
                symbol_body(sc, ltr, "small"), "0 0 120 120", f"3asb symbol, small-size cut (16-24 px), {'LTR' if ltr else 'RTL'}")
    for sch, (sc, wc, note) in SCHEMES.items():
        w, r = wordmark_en(wc, three_color=wc)
        files[f"wordmark-en-{sch}.svg"] = svg(w, vb(0, 12, r, 100, 4), f"3asb wordmark ({note})")
        w, l = wordmark_ar(wc)
        files[f"wordmark-ar-{sch}.svg"] = svg(w, vb(l, 41, 260, 124, 4), f"عصب wordmark ({note})")
    files["symbol-master.svg"] = master()
    return files


def icons():
    def tile(ltr, size, radius, pad, cut, bg=INK, fg=SAFFRON):
        k = size * (1 - 2 * pad) / 120
        return svg(f'<rect width="{size}" height="{size}" rx="{radius}" fill="{bg}"/>'
                   f'<g transform="translate({size * pad:g},{size * pad:g}) scale({k:g})">{symbol_body(fg, ltr, cut)}</g>',
                   f"0 0 {size} {size}", "3asb app icon" if size > 64 else "3asb favicon")
    return {
        "app-icon.svg": tile(True, 1024, 228, 0.18, "brand"),
        "app-icon-ar.svg": tile(False, 1024, 228, 0.18, "brand"),
        "app-icon-maskable.svg": tile(True, 1024, 0, 0.26, "brand"),     # Android adaptive / PWA maskable safe zone
        "favicon.svg": tile(True, 32, 7, 0.09, "small"),
        "favicon-ar.svg": tile(False, 32, 7, 0.09, "small"),
    }


def master():
    cmds, nodes, sw, nr = symbol_geom("brand")
    grid = "".join(f'<path d="M{i},0V120M0,{i}H120" stroke="#E4E0D8" stroke-width=".3"/>' for i in range(0, 121, 10))
    guides = "".join(f'<path d="M0,{y:g}H120" stroke="{SAFFRON}" stroke-width=".5" stroke-dasharray="2 2"/>' for _, y in nodes)
    handles, cur = "", None
    for c in cmds:
        if c[0] == "C":
            handles += (f'<path d="M{cur[0]},{cur[1]}L{c[1][0]},{c[1][1]}M{c[3][0]},{c[3][1]}L{c[2][0]},{c[2][1]}" stroke="#B9402A" stroke-width=".4"/>'
                        f'<circle cx="{c[1][0]}" cy="{c[1][1]}" r=".9" fill="#B9402A"/><circle cx="{c[2][0]}" cy="{c[2][1]}" r=".9" fill="#B9402A"/>')
        cur = c[-1]
    ghost = symbol_body("#1C1A1726", ltr=False)
    skel = " ".join(c[0] + " ".join(f"{p[0]},{p[1]}" for p in c[1:]) for c in cmds)
    return svg(f"<desc>Construction master, drawn in the ع orientation; the LTR 3 is x -> 120 - x. Stroke {sw}, "
               f"node radius {nr}, ink fitted to the 120 grid with a 6-unit margin. Dashed: node centres. Red: Bezier handles.</desc>"
               f'{grid}{guides}{ghost}<path d="{skel}" fill="none" stroke="{INK}" stroke-width=".5"/>{handles}',
               "0 0 120 120", "3asb symbol construction master")


if __name__ == "__main__":
    SVG.mkdir(parents=True, exist_ok=True)
    allf = {**symbols(), **lockups(), **icons()}
    for name, text in allf.items():
        (SVG / name).write_text(text)
    print(len(allf), "SVG files")
