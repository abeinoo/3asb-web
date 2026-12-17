#!/usr/bin/env python3
"""Writes the blind-reading test cards: ../testing/blind-reading-test.html and
../testing/blind-reading-results.csv (an empty template). Run after build_symbol.py.

The cards show no names, captions or hints: only a neutral card code in the corner.
The facilitator script is in ../testing/blind-reading-protocol.md.
"""
import sys
from pathlib import Path as _P
sys.path.insert(0, str(_P(__file__).resolve().parent))  # python3 -I drops the script dir
from build_symbol import ALL, body, svg, lockup_svg, tile, INK, SAFFRON, PAPER, OUT

V = ALL()
A, A_SMALL, C = V["a-nodes"][2], V["a-nodes-small"][2], V["c-calligraphic"][2]
TEST = OUT / "testing"

# (code, what it is: facilitator-only, markup). Order is fixed; K1 is always first and fully blind.
def cards():
    big = lambda var, color, rtl: svg(body(var, color, mirror=not rtl), w=360)
    return [
        ("K0", "Warm-up: the real letter ق set in Readex Pro (teaches the task: say what you see)",
         '<span style="font:600 300px/1 \'Readex Pro\'">ق</span>', PAPER),
        ("K1", "A, RTL form (intended ع), ink on white, large. Fully blind first impression.",
         big(A, INK, True), PAPER),
        ("K2", "A, RTL small-size cut at 24 px and 16 px, as on a phone (shown actual size)",
         svg(body(A_SMALL, INK), w=24) + '<span style="display:inline-block;width:40px"></span>' + svg(body(A_SMALL, INK), w=16), PAPER),
        ("K3", "A, RTL app icon (saffron on ink tile)",
         tile(A, SAFFRON, INK).replace("<svg ", '<svg width="260" height="260" ', 1), PAPER),
        ("K4", "Arabic lockup: A (ع) + صب. Ask the participant to read the word aloud.",
         lockup_svg(A_SMALL, False).replace("<svg ", '<svg height="200" ', 1), PAPER),
        ("K5", "A, LTR form (intended 3), ink on white, large. Shown after the Arabic cards.",
         big(A, INK, False), PAPER),
        ("K6", "Control/alternative: C, RTL form (intended ع). Only after K1-K5, for comparison.",
         big(C, INK, True), PAPER),
    ]


def main():
    TEST.mkdir(exist_ok=True)
    pages = "".join(
        f'<section class="card" style="background:{bg}"><div class="art">{art}</div><span class="code">{code}</span></section>'
        for code, _, art, bg in cards())
    key = "".join(f"<tr><td>{c}</td><td>{what}</td></tr>" for c, what, _, _ in cards())
    html = f'''<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<title>Cards</title>
<link href="https://fonts.googleapis.com/css2?family=Readex+Pro:wght@400;600&display=swap" rel="stylesheet">
<style>
@page {{ size: A5 landscape; margin: 0 }}
body{{margin:0;background:#E4E0D8;font-family:"Readex Pro",system-ui,sans-serif}}
.card{{width:210mm;height:148mm;margin:10mm auto;position:relative;display:grid;place-items:center;border-radius:4mm;box-shadow:0 1px 3px #0002;page-break-after:always;break-after:page}}
.art svg{{display:inline-block;vertical-align:middle}}
.code{{position:absolute;bottom:6mm;left:8mm;font-size:11px;color:#ABA59C;direction:ltr}}
.key{{width:210mm;margin:10mm auto;background:#fff;padding:8mm;font-size:13px;direction:ltr;text-align:left}}
.key table{{border-collapse:collapse;width:100%}} .key td{{border-bottom:1px solid #E4E0D8;padding:6px;vertical-align:top}}
@media print{{ body{{background:#fff}} .card{{margin:0;box-shadow:none;border-radius:0}} .key{{page-break-before:always}} }}
</style></head><body>
{pages}
<div class="key"><b>FACILITATOR KEY. Do not show to participants. Remove this page before printing the participant set.</b>
<p>Show cards in the order below, one at a time. Follow <code>blind-reading-protocol.md</code>. Record answers in <code>blind-reading-results.csv</code>.</p>
<table>{key}</table></div>
</body></html>'''
    (TEST / "blind-reading-test.html").write_text(html)

    header = ("participant_id,country,city,age_range,arabic_first_language,uses_arabizi,card,"
              "first_response_verbatim,coded_reading,confidence_1to5,seconds_to_answer,needed_prompt,notes,date,facilitator\n")
    rows = "".join(f"P{p:02d},,,,,,{c},,,,,,,,\n" for p in range(1, 7) for c, *_ in cards())
    (TEST / "blind-reading-results.csv").write_text(header + rows)
    print("wrote", TEST / "blind-reading-test.html", "and", TEST / "blind-reading-results.csv")


if __name__ == "__main__":
    main()
