"""Build the 3asb / عصب logo SVGs (draft v0.1, Khatm direction).

Standard library only. Run from anywhere:
    python3 -I docs/brand/identity/logo/source/build_logo.py

Every mark is drawn from one construction system (see ../../logo.md):
  * stroke weight S = 12 units, round caps and joins
  * baseline y = 100, x-height y = 44, ascender y = 16 (wordmarks)
  * curves are circle arcs only; radii are multiples of 2 units
Marks are stroked paths. Before production use, outline the strokes
(convert to filled paths) in a vector editor; see logo.md.
"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent
INK, SAFFRON, PAPER = "#1C1A17", "#FFAD14", "#FFFFFF"
S = 12  # stroke weight


def svg(view_box, body, title):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view_box}" role="img" aria-label="{title}">\n'
        f"<title>{title}</title>\n{body}\n</svg>\n"
    )


def ring(cx, cy, r, color, width=S):
    return f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{color}" stroke-width="{width}"/>'


def stroke(d, color, width=S):
    return (f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}" '
            f'stroke-linecap="round" stroke-linejoin="round"/>')


# ---------------------------------------------------------------- glyph "3"
def three(x, top, r1, r2, tail=0):
    """Geometric 3: two right-facing semicircles on a vertical spine at x.
    The lower bowl may carry a short tail to the left (the stamp's 'foot')."""
    mid = top + 2 * r1
    bottom = mid + 2 * r2
    d = (f"M{x},{top} A{r1},{r1} 0 0 1 {x},{mid} "
         f"A{r2},{r2} 0 0 1 {x},{bottom}")
    if tail:
        d += f" L{x - tail},{bottom}"
    return d


# ---------------------------------------------------------------- seal symbol
def seal(fill_disc, ring, glyph, mirrored=False, size=120):
    c = size / 2
    # glyph: r1=13, r2=17 → height 60, centred; spine offset so bowl sits centred
    g = three(c - 5, c - 30, 13, 17, tail=8)
    glyph_el = stroke(g, glyph, 11)
    if mirrored:
        glyph_el = f'<g transform="translate({size},0) scale(-1,1)">{glyph_el}</g>'
    disc = f'<circle cx="{c}" cy="{c}" r="54" fill="{fill_disc}"/>' if fill_disc else ""
    ring_el = f'<circle cx="{c}" cy="{c}" r="52" fill="none" stroke="{ring}" stroke-width="8"/>'
    return disc + ring_el + glyph_el


# ---------------------------------------------------------------- wordmarks
def wordmark_en(color):
    parts = [
        three(6, 16, 18, 24),                                   # 3   (asc → baseline)
        "M112,44 L112,100",                                     # a stem
        "M164,44 L152,44 A14,14 0 0 0 152,72 A14,14 0 0 1 152,100 L140,100",  # s
        "M192,16 L192,100",                                     # b stem
    ]
    bowls = ring(84, 72, 28, color) + ring(220, 72, 28, color)   # a and b bowls
    return "\n".join(stroke(p, color) for p in parts) + "\n" + bowls


def wordmark_ar(color):
    # Right-to-left: ع (initial) → ص (medial) → ب (final), joined on the baseline.
    ex = 212
    # initial ع: a "c" open to the right (r=28, x-height → baseline) sitting on the baseline
    ain = f"M{ex + 21.4},54 A28,28 0 1 0 {ex},100"
    baseline = f"M{ex},100 L36,100"                       # shared connecting stroke
    sad = "M166,100 L118,100 A16,16 0 0 1 118,68 L150,68 A16,16 0 0 1 166,84 L166,100"  # flat loop
    tooth = "M88,100 L88,78"                                   # ص tooth (sinne)
    ba = "M36,100 A20,20 0 0 1 16,80 L16,72"                   # final ب upturn
    parts = [ain, baseline, sad, tooth, ba]
    dot = f'<circle cx="58" cy="122" r="8" fill="{color}"/>'    # ب dot: a small round seal
    return "\n".join(stroke(p, color) for p in parts) + "\n" + dot


# ---------------------------------------------------------------- write files
def write(name, content):
    (OUT / name).write_text(content, encoding="utf-8")
    print("wrote", name)


def main():
    # Symbol
    write("symbol-seal.svg", svg("0 0 120 120", seal(SAFFRON, INK, INK), "3asb seal"))
    write("symbol-seal-rtl.svg", svg("0 0 120 120", seal(SAFFRON, INK, INK, mirrored=True), "عصب seal"))
    write("symbol-seal-ink.svg", svg("0 0 120 120", seal(None, INK, INK), "3asb seal, one colour"))
    write("symbol-seal-reversed.svg", svg("0 0 120 120", seal(None, PAPER, PAPER), "3asb seal, reversed"))

    # Wordmarks
    write("wordmark-en.svg", svg("-2 8 262 100", wordmark_en(INK), "3asb"))
    write("wordmark-ar.svg", svg("6 38 240 98", wordmark_ar(INK), "عصب"))
    write("wordmark-en-reversed.svg", svg("-2 8 262 100", wordmark_en(PAPER), "3asb"))
    write("wordmark-ar-reversed.svg", svg("6 38 240 98", wordmark_ar(PAPER), "عصب"))

    # Lockups: seal height = wordmark height (asc → baseline = 84 units)
    k = 92 / 120  # seal scaled so its disc spans ascender→baseline plus optical overshoot
    en = (f'<g transform="translate(0,10) scale({k})">{seal(SAFFRON, INK, INK)}</g>'
          f'<g transform="translate(118,0)">{wordmark_en(INK)}</g>')
    write("lockup-horizontal-en.svg", svg("-4 6 384 106", en, "3asb"))
    ar = (f'<g transform="translate(0,0)">{wordmark_ar(INK)}</g>'
          f'<g transform="translate(262,26) scale({k})">{seal(SAFFRON, INK, INK, mirrored=True)}</g>')
    write("lockup-horizontal-ar.svg", svg("4 22 360 114", ar, "عصب"))
    stacked = (f'<g transform="translate(70,0)">{seal(SAFFRON, INK, INK)}</g>'
               f'<g transform="translate(0,150)">{wordmark_en(INK)}</g>'
               f'<g transform="translate(8,252)">{wordmark_ar(INK)}</g>')
    write("lockup-stacked-bilingual.svg", svg("-6 -6 272 400", stacked, "3asb عصب"))

    # App icon: Ink tile, saffron seal (deliberately NOT a yellow tile with a black glyph)
    icon = (f'<rect width="1024" height="1024" rx="228" fill="{INK}"/>'
            f'<g transform="translate(152,152) scale(6)">{seal(SAFFRON, INK, INK)}</g>')
    write("app-icon.svg", svg("0 0 1024 1024", icon, "3asb app icon"))

    # Favicon: simplified seal, heavier ring and glyph for 16–32 px
    fav = (f'<circle cx="16" cy="16" r="15" fill="{SAFFRON}" stroke="{INK}" stroke-width="2.5"/>'
           + stroke(three(13.5, 7, 3.6, 4.9), INK, 3.6))
    write("favicon.svg", svg("0 0 32 32", fav, "3asb"))


if __name__ == "__main__":
    main()
