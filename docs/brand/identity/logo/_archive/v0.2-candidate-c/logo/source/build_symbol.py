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

def var_a():
    """A · Nodes: the reference refined. Fine stroke, a round node on each branch end."""
    T, P, B = (84, 24), (70, 50), (94, 98)
    s = [("M", T), ("C", (74, 12), (48, 12), (44, 30)), ("C", (41, 44), (56, 50), P),
         ("C", (44, 52), (28, 64), (30, 82)), ("C", (32, 104), (64, 108), B)]
    return [s], [T, P, B], 8, 10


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
    "a-nodes": ("A · Nodes", "The reference refined: a fine stroke with three round nodes (top end, joint, bottom end).", var_a),
    "b-monoline": ("B · Monoline spur", "One heavy weight; the middle joint runs out as a short branch, so all three ends are round caps.", var_b),
    "c-calligraphic": ("C · Calligraphic", "Small head, big tail that sweeps wider than the head, following how ع is written.", var_c),
    "d-arcs": ("D · Arc-built", "Built only from circle arcs and straight lines, the same construction as the drawn wordmarks.", var_d),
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
    for key, (name, _, var) in VARIATIONS.items():
        (EXPLORE / f"{key}-3.svg").write_text(svg(body(var, INK, True), title=f"3asb symbol {name}, LTR"))
        (EXPLORE / f"{key}-ain.svg").write_text(svg(body(var, INK), title=f"3asb symbol {name}, RTL"))


def write_deliverables(key):
    """Deliverables for the recommended variation. Draft until the owner approves."""
    name, _, var = VARIATIONS[key]
    files = {
        "symbol-3.svg": svg(body(var, INK, True), title="3asb symbol, LTR (reads 3)"),
        "symbol-ain.svg": svg(body(var, INK), title="3asb symbol, RTL (reads ع)"),
        "symbol-3-saffron.svg": svg(body(var, SAFFRON, True), title="3asb symbol, LTR, saffron (dark backgrounds only)"),
        "symbol-ain-saffron.svg": svg(body(var, SAFFRON), title="3asb symbol, RTL, saffron (dark backgrounds only)"),
        "symbol-3-reversed.svg": svg(body(var, PAPER, True), title="3asb symbol, LTR, reversed"),
        "symbol-ain-reversed.svg": svg(body(var, PAPER), title="3asb symbol, RTL, reversed"),
        "app-icon-v2.svg": tile(var, SAFFRON, INK, mirror=True),
        "app-icon-v2-ain.svg": tile(var, SAFFRON, INK),
        "favicon-v2.svg": tile(var, SAFFRON, INK, mirror=True, size=32, radius=7, pad=0.1, stroke_scale=1.2),
        "favicon-v2-ain.svg": tile(var, SAFFRON, INK, size=32, radius=7, pad=0.1, stroke_scale=1.2),
        "favicon-v2-bare.svg": svg(body(var, INK, True, stroke_scale=1.2), title="3asb favicon, bare ink"),
    }
    files["symbol-master.svg"] = master(key)
    for f, s in files.items():
        (OUT / f).write_text(s)
    return list(files) + lockups(key)


def _inner(name):
    import re
    t = (OUT / name).read_text()
    return re.sub(r"^.*?<svg[^>]*>|</svg>\s*$", "", t, flags=re.S)


def lockups(key):
    """Integrated lockups: the symbol replaces the wordmark's first letter.
    Symbol scaled 0.875 so its ink spans the wordmark cap height (y 16 -> 100)."""
    var, sc, out = VARIATIONS[key][2], 0.875, []
    for suffix, wm_color, sym_color in (("", INK, INK), ("-reversed", PAPER, SAFFRON)):
        en = _inner(f"wordmark-en{suffix}.svg")
        ar = _inner(f"wordmark-ar{suffix}.svg")
        (OUT / f"lockup-v2-en{suffix}.svg").write_text(svg(
            '<defs><clipPath id="asb"><rect x="46" y="0" width="230" height="130"/></clipPath></defs>'
            f'<g clip-path="url(#asb)">{en}</g>'
            f'<g transform="translate(-45,5) scale({sc})">{body(var, sym_color, True)}</g>',
            vb="-32 8 294 100", title="3asb lockup v2 (LTR, draft)"))
        (OUT / f"lockup-v2-ar{suffix}.svg").write_text(svg(
            '<defs><clipPath id="sb"><rect x="0" y="0" width="178" height="140"/></clipPath></defs>'
            f'<g clip-path="url(#sb)">{ar}</g>'
            f'<g transform="translate(166,19) scale({sc})">{body(var, sym_color, False)}</g>',
            vb="6 22 254 116", title="عصب lockup v2 (RTL, draft)"))
        out += [f"lockup-v2-en{suffix}.svg", f"lockup-v2-ar{suffix}.svg"]
    return out


def master(key):
    """Canonical construction: grid, skeleton, control points, terminals."""
    name, note, var = VARIATIONS[key]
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
        print(write_deliverables(sys.argv[1]))
    print("explore:", sorted(p.name for p in EXPLORE.iterdir()))
