#!/usr/bin/env python3
"""3asb symbol exploration v0.2: "Three branches, one stroke: reads 3 -> and ع <-".

Draft generator (stdlib only). Each variation is one stroke skeleton of absolute
M/L/C commands on a 120 x 120 grid, drawn as the Arabic ع. The LTR "3" is the
same skeleton with x -> 120 - x baked into the coordinates (not a CSS transform),
so both files are plain, editable paths.

Strokes must be outlined before production (see ../../logo.md).
Run:  python3 -I build_symbol.py   (writes ../explore/ and, for the chosen
variation, the symbol-* deliverables in ../)
"""
from pathlib import Path
import math

INK, SAFFRON, PAPER, ASPHALT = "#1C1A17", "#FFAD14", "#FFFFFF", "#1E1D1B"
HERE = Path(__file__).resolve().parent
OUT = HERE.parent
EXPLORE = OUT / "explore"
K = 0.5522847498  # cubic approximation of a quarter circle


def arc(cx, cy, r, a0, a1, segs=None):
    """Circle arc as cubic segments, angles in degrees (SVG y-down, clockwise positive)."""
    segs = segs or max(1, math.ceil(abs(a1 - a0) / 90))
    out, step = [], (a1 - a0) / segs
    for i in range(segs):
        t0, t1 = math.radians(a0 + i * step), math.radians(a0 + (i + 1) * step)
        k = 4 / 3 * math.tan((t1 - t0) / 4)
        p0 = (cx + r * math.cos(t0), cy + r * math.sin(t0))
        p1 = (cx + r * math.cos(t1), cy + r * math.sin(t1))
        c0 = (p0[0] - k * r * math.sin(t0), p0[1] + k * r * math.cos(t0))
        c1 = (p1[0] + k * r * math.sin(t1), p1[1] - k * r * math.cos(t1))
        out.append(("C", c0, c1, p1))
    return out


def pt(cx, cy, r, a):
    return (cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a)))


def d(cmds, mirror=False):
    f = (lambda p: (120 - p[0], p[1])) if mirror else (lambda p: p)
    s = []
    for c in cmds:
        s.append(c[0] + " ".join(f"{f(p)[0]:.2f},{f(p)[1]:.2f}" for p in c[1:]))
    return " ".join(s)


# ---------------------------------------------------------------- variations
# Drawn in the ع orientation (that is the harder reading to earn); the LTR "3"
# is the mirror. Every variation is ONE continuous stroke:
#   T (head end) -> head -> P (pointed joint, the middle branch) -> tail -> B (tail end)
# Returns (subpaths, nodes, stroke, node_r); nodes are the optional discs of A.

def var_a0():
    """A0 · Nodes as first drawn in v0.2 (kept for comparison)."""
    T, P, B = (84, 24), (70, 50), (94, 98)
    s = [("M", T), ("C", (74, 12), (48, 12), (44, 30)), ("C", (41, 44), (56, 50), P),
         ("C", (44, 52), (28, 64), (30, 82)), ("C", (32, 104), (64, 108), B)]
    return [s], [T, P, B], 8, 10


# Refined A skeleton (v0.3). Changes from A0 (grid units, ع orientation):
#  - head narrowed (width ~0.55 of the tail, as in written ع) and its end T tucked in to x 76
#  - joint P lowered to y 51: head ~38% of the height, tail ~62%
#  - tail swings wider than the head and its end B runs well past T (x 100 vs 76),
#    the main cue that separates ع from a Latin "Ɛ"
#  - node gaps: T-P ~35 units, P-B ~58 units (A0: ~30 / ~55), so nodes stay apart at 16 px
A_T, A_P, A_B = (76, 18), (64, 51), (100, 98)
A_SKELETON = [("M", A_T), ("C", (68, 6), (44, 6), (40, 24)), ("C", (37, 40), (50, 50), A_P),
              ("C", (42, 52), (20, 64), (22, 84)), ("C", (24, 106), (62, 110), A_B)]


def _bez(p0, c0, c1, p1, n=24):
    for i in range(n + 1):
        t = i / n
        yield tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d
                    for a, b, c, d in zip(p0, c0, c1, p1))


def ink_bbox(var):
    """Ink bounds (ع orientation): skeleton sampled, grown by half the stroke or the node radius."""
    subs, nodes, sw, nr = var()
    xs, ys = [], []
    for sub in subs:
        cur = None
        for c in sub:
            if c[0] in "ML":
                pts = [c[1]]
            else:
                pts = list(_bez(cur, *c[1:]))
            for (x, y) in pts:
                xs += [x - sw / 2, x + sw / 2]; ys += [y - sw / 2, y + sw / 2]
            cur = c[-1]
    for (x, y) in nodes:
        xs += [x - nr, x + nr]; ys += [y - nr, y + nr]
    return min(xs), min(ys), max(xs), max(ys)


def fitted(var, margin=6):
    """Bake a translate+scale into the coordinates so the ink fills the 120 box (centred, `margin` units)."""
    def f():
        subs, nodes, sw, nr = var()
        x0, y0, x1, y1 = ink_bbox(var)
        k = (120 - 2 * margin) / max(x1 - x0, y1 - y0)
        ox, oy = 60 - k * (x0 + x1) / 2, 60 - k * (y0 + y1) / 2
        T = lambda p: (round(ox + k * p[0], 2), round(oy + k * p[1], 2))
        return ([[(c[0], *map(T, c[1:])) for c in sub] for sub in subs],
                [T(n) for n in nodes], round(sw * k, 2), round(nr * k, 2))
    f.__doc__ = var.__doc__
    return f


@fitted
def var_a():
    """A · Nodes (refined): the reference, one fine stroke with a round node on each branch end."""
    return [A_SKELETON], [A_T, A_P, A_B], 9, 10


@fitted
def var_a_small():
    """A · Nodes, small-size cut (16-32 px): same skeleton and node positions, heavier stroke."""
    return [A_SKELETON], [A_T, A_P, A_B], 13, 12.5


def var_b():
    """B · Monoline: one heavy weight, round caps, balanced head and tail."""
    T, P, B = (84, 26), (70, 54), (92, 100)
    s = [("M", T), ("C", (76, 12), (46, 10), (42, 32)), ("C", (40, 48), (56, 54), P),
         ("C", (44, 56), (30, 68), (32, 84)), ("C", (34, 104), (64, 108), B)]
    return [s], [], 15, 0


def var_c():
    """C · Calligraphic: small head, big tail that sweeps under and flicks up, as ع is written."""
    T, P, B = (80, 24), (68, 46), (98, 94)
    s = [("M", T), ("C", (72, 12), (48, 12), (46, 28)), ("C", (45, 41), (56, 46), P),
         ("C", (40, 48), (22, 62), (24, 82)), ("C", (26, 106), (66, 110), B)]
    return [s], [], 15, 0


def var_d():
    """D · Arc-built: head and tail are circle arcs (r 15 / r 27), like the wordmarks."""
    hc, hr = (61, 34), 15
    tc, tr = (58, 77), 27
    T = pt(*hc, hr, -30)
    P = (72, 49)
    # head arc runs anticlockwise (negative sweep): from -30 deg round the left to 90 deg (bottom)
    s = [("M", T)] + arc(*hc, hr, -30, -270) + [("L", P)]
    s += [("L", pt(*tc, tr, -90))] + arc(*tc, tr, -90, -330)
    return [s], [], 15, 0


VARIATIONS = {
    "a-nodes": ("A · Nodes (refined)", "The reference refined: one fine stroke, a round node on each of its three ends. Primary candidate.", var_a),
    "b-monoline": ("B · Monoline spur", "One heavy weight; the middle joint runs out as a short branch, so all three ends are round caps.", var_b),
    "c-calligraphic": ("C · Calligraphic", "Small head, big tail that sweeps wider than the head, following how ع is written.", var_c),
    "d-arcs": ("D · Arc-built", "Built only from circle arcs and straight lines, the same construction as the drawn wordmarks.", var_d),
}


VARIANTS_EXTRA = {
    "a0-nodes-v02": ("A0 · Nodes (v0.2, before refinement)", "As first shown in the v0.2 comparison.", var_a0),
    "a-nodes-small": ("A · Nodes, small-size cut", "Same skeleton and nodes; heavier stroke for 16-32 px.", var_a_small),
}


def body(var, color, mirror=False, stroke_scale=1.0):
    subs, nodes, sw, nr = var()
    paths = "".join(
        f'<path d="{d(s, mirror)}" fill="none" stroke="{color}" stroke-width="{sw * stroke_scale:g}" '
        f'stroke-linecap="round" stroke-linejoin="round"/>' for s in subs)
    for (x, y) in nodes:
        x = 120 - x if mirror else x
        paths += f'<circle cx="{x:g}" cy="{y:g}" r="{nr * stroke_scale:g}" fill="{color}"/>'
    return paths


def svg(inner, vb="0 0 120 120", w=None, title=None):
    t = f"<title>{title}</title>" if title else ""
    size = f' width="{w}" height="{w}"' if w else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}"{size}>{t}{inner}</svg>\n'


def tile(var, fg, bg, mirror=False, size=1024, radius=228, pad=0.17, stroke_scale=1.0):
    """App icon / favicon: the symbol on a rounded-square tile (no circle)."""
    s = size * (1 - 2 * pad) / 120
    return svg(f'<rect width="{size}" height="{size}" rx="{radius}" fill="{bg}"/>'
               f'<g transform="translate({size * pad:g},{size * pad:g}) scale({s:g})">{body(var, fg, mirror, stroke_scale)}</g>',
               vb=f"0 0 {size} {size}")


def write_explore():
    EXPLORE.mkdir(exist_ok=True)
    for key, (name, _, var) in {**VARIATIONS, **VARIANTS_EXTRA}.items():
        (EXPLORE / f"{key}-3.svg").write_text(svg(body(var, INK, True), title=f"3asb symbol {name}, LTR"))
        (EXPLORE / f"{key}-ain.svg").write_text(svg(body(var, INK), title=f"3asb symbol {name}, RTL"))


ALL = lambda: {**VARIATIONS, **VARIANTS_EXTRA}


def write_deliverables(key, small_key=None):
    """Deliverables for the primary candidate. Draft until the owner approves.
    `small_key` is the small-size cut used for 16-32 px and inside the lockups."""
    var = ALL()[key][2]
    sm = ALL()[small_key or key][2]
    files = {}
    for suffix, color, note in (("", INK, ""), ("-saffron", SAFFRON, ", saffron (dark backgrounds only)"),
                                ("-reversed", PAPER, ", reversed")):
        files[f"symbol-3{suffix}.svg"] = svg(body(var, color, True), title=f"3asb symbol, LTR (reads 3){note}")
        files[f"symbol-ain{suffix}.svg"] = svg(body(var, color), title=f"3asb symbol, RTL (reads ع){note}")
        files[f"symbol-3-small{suffix}.svg"] = svg(body(sm, color, True), title=f"3asb symbol, LTR, small-size cut (16-32 px){note}")
        files[f"symbol-ain-small{suffix}.svg"] = svg(body(sm, color), title=f"3asb symbol, RTL, small-size cut (16-32 px){note}")
    files.update({
        "app-icon-v2.svg": tile(var, SAFFRON, INK, mirror=True),
        "app-icon-v2-ain.svg": tile(var, SAFFRON, INK),
        "favicon-v2.svg": tile(sm, SAFFRON, INK, mirror=True, size=32, radius=7, pad=0.1),
        "favicon-v2-ain.svg": tile(sm, SAFFRON, INK, size=32, radius=7, pad=0.1),
        "favicon-v2-bare.svg": svg(body(sm, INK, True), title="3asb favicon, bare ink (light UI only)"),
        "favicon-v2-ain-bare.svg": svg(body(sm, INK), title="عصب favicon, bare ink (light UI only)"),
        "symbol-master.svg": master(key),
    })
    for f, txt in files.items():
        (OUT / f).write_text(txt)
    return list(files) + lockups(small_key or key)


def _inner(name):
    import re
    t = (OUT / name).read_text()
    return re.sub(r"^.*?<svg[^>]*>|</svg>\s*$", "", t, flags=re.S)


# Wordmark metrics (see build_logo.py): stroke 12, cap/ascender y 16, baseline y 100.
# EN: the drawn "3" ends at x 36 and "a" starts at x 50; letter gaps are ~16 units.
# AR: "صب" spans x 10-172; the drawn ع starts right of x 184.
CAP, BASE, GAP = 16, 100, 16


def lockup_svg(var, ltr, reversed_=False):
    """Integrated lockup: the symbol replaces the wordmark's first letter, so nothing is doubled.
    EN: symbol ink spans cap -> baseline. AR: same height, set 14 units lower so the ع tail
    descends below the baseline, as an isolated ع does."""
    x0, y0, x1, y1 = ink_bbox(var)
    if ltr:
        x0, x1 = 120 - x1, 120 - x0
    k = (BASE - CAP) / (y1 - y0)
    if ltr:
        tx, ty = (50 - GAP) - k * x1, CAP - k * y0
        left = tx + k * x0 - 4
        vb = f"{left:.1f} 8 {262 - left:.1f} 100"
    else:
        tx, ty = (172 + GAP) - k * x0, CAP + 14 - k * y0
        right = tx + k * x1 + 4
        vb = f"6 22 {right - 6:.1f} 112"
    suffix, sym_color = ("-reversed", SAFFRON) if reversed_ else ("", INK)
    name = "en" if ltr else "ar"
    wm = _inner(f"wordmark-{name}{suffix}.svg")
    clip = '<rect x="46" y="0" width="230" height="140"/>' if ltr else '<rect x="0" y="0" width="172.5" height="140"/>'
    cid = f"wm-{name}{suffix}-{id(var) % 10000}"
    return svg(f'<defs><clipPath id="{cid}">{clip}</clipPath></defs>'
               f'<g clip-path="url(#{cid})">{wm}</g>'
               f'<g transform="translate({tx:.2f},{ty:.2f}) scale({k:.4f})">{body(var, sym_color, ltr)}</g>',
               vb=vb, title=("3asb" if ltr else "عصب") + " lockup v2 (draft)")


def lockups(key):
    var, out = ALL()[key][2], []
    for ltr in (True, False):
        for rev in (False, True):
            f = f"lockup-v2-{'en' if ltr else 'ar'}{'-reversed' if rev else ''}.svg"
            (OUT / f).write_text(lockup_svg(var, ltr, rev).replace(f"-{id(var) % 10000}", ""))
            out.append(f)
    return out


def master(key):
    """Canonical construction: grid, skeleton, control points, terminals."""
    name, note, var = ALL()[key]
    subs, nodes, sw, nr = var()
    g = "".join(f'<path d="M{i},0V120M0,{i}H120" stroke="#E4E0D8" stroke-width=".3"/>' for i in range(0, 121, 10))
    ys = sorted({round(sub[0][1][1]) for sub in subs} | {round(c[-1][1]) for sub in subs for c in sub if c[0] in "CL"})
    ys = [ys[0], ys[len(ys) // 2], ys[-1]]  # head end, joint, tail end (approximate guides)
    g += "".join(f'<path d="M0,{y}H120" stroke="#FFAD14" stroke-width=".5" stroke-dasharray="2 2"/>' for y in ys)
    ctrl, ends = "", []
    for s in subs:
        prev = None
        for c in s:
            if c[0] == "C":
                ctrl += (f'<path d="M{prev[0]:.2f},{prev[1]:.2f}L{c[1][0]:.2f},{c[1][1]:.2f}M{c[3][0]:.2f},{c[3][1]:.2f}L{c[2][0]:.2f},{c[2][1]:.2f}" stroke="#B9402A" stroke-width=".4"/>'
                         f'<circle cx="{c[1][0]:.2f}" cy="{c[1][1]:.2f}" r=".9" fill="#B9402A"/><circle cx="{c[2][0]:.2f}" cy="{c[2][1]:.2f}" r=".9" fill="#B9402A"/>')
            prev = c[-1]
        ends += [s[0][1], s[-1][-1]]
    for (x, y) in ends:
        ctrl += f'<circle cx="{x:.2f}" cy="{y:.2f}" r="1.4" fill="none" stroke="#1E7A50" stroke-width=".5"/>'
    shape = body(var, INK).replace(INK, "#1C1A1733")
    skel = "".join(f'<path d="{d(s)}" fill="none" stroke="#1C1A17" stroke-width=".5"/>' for s in subs)
    return svg(f"<desc>Construction master for {name}. 120-unit grid; stroke {sw} units, round caps and joins. "
               f"Dashed lines: top terminal, branch, bottom terminal. Red: Bezier handles. Green: path ends. "
               f"Drawn in the RTL (ع) orientation; the LTR 3 is x -> 120 - x.</desc>{g}{shape}{skel}{ctrl}", title=f"3asb symbol master, {name}")


if __name__ == "__main__":
    import sys
    write_explore()
    if len(sys.argv) > 1:
        print(write_deliverables(*sys.argv[1:3]))
    print("explore:", sorted(p.name for p in EXPLORE.iterdir()))
