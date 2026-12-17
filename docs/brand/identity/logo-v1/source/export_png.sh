#!/bin/sh
# Transparent PNG exports of the v1 SVGs, rendered by headless Chrome at device scale 1.
# Run from anywhere:  sh docs/brand/identity/logo-v1/source/export_png.sh
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUT="$ROOT/png"; mkdir -p "$OUT"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
# exp <svg name> <width> <height> <png name>
exp() {
  printf '<html><body style="margin:0"><img src="file://%s/svg/%s" width="%s" height="%s" style="display:block"></body></html>' "$ROOT" "$1" "$2" "$3" > "$TMP/x.html"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --allow-file-access-from-files \
    --default-background-color=00000000 --window-size="$2,$3" --screenshot="$OUT/$4" "file://$TMP/x.html" >/dev/null 2>&1
}
size() { # print "w h" for an svg viewBox scaled to height H
  python3 -I -c "import re,sys;v=[float(x) for x in re.search(r'viewBox=\"([^\"]+)\"',open(sys.argv[1]).read()).group(1).split()];h=int(sys.argv[2]);print(round(v[2]/v[3]*h),h)" "$ROOT/svg/$1" "$2"
}
for f in app-icon app-icon-ar app-icon-maskable; do for s in 1024 512 192 180; do exp $f.svg $s $s $f-$s.png; done; done
for f in favicon favicon-ar; do for s in 16 32 48; do exp $f.svg $s $s $f-$s.png; done; done
for f in symbol-3 symbol-ain; do for c in black white saffron; do for s in 512 128; do exp $f-$c.svg $s $s $f-$c-$s.png; done; done; done
for f in symbol-3-small symbol-ain-small; do for c in black white saffron; do for s in 48 24 16; do exp $f-$c.svg $s $s $f-$c-$s.png; done; done; done
for l in en-horizontal ar-horizontal en-stacked ar-stacked bilingual-stacked bilingual-horizontal; do
  for c in black white reversed; do set -- $(size lockup-$l-$c.svg 400); exp lockup-$l-$c.svg $1 $2 lockup-$l-$c.png; done
done
for w in en ar; do for c in black white reversed; do set -- $(size wordmark-$w-$c.svg 200); exp wordmark-$w-$c.svg $1 $2 wordmark-$w-$c.png; done; done
ls "$OUT" | wc -l
