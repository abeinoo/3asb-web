#!/bin/sh
# Rasterise the v2 symbol, app icon and favicon SVGs to transparent PNGs with headless Chrome.
# Run from anywhere:  sh docs/brand/identity/logo/source/export_png.sh
set -eu
LOGO="$(cd "$(dirname "$0")/.." && pwd)"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
OUTDIR="$LOGO/png/v2"; mkdir -p "$OUTDIR"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
exp() { # file size outname
  printf '<html><body style="margin:0"><img src="file://%s/%s" width="%s" height="%s" style="display:block"></body></html>' "$LOGO" "$1" "$2" "$2" > "$TMP/x.html"
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --allow-file-access-from-files \
    --default-background-color=00000000 --window-size="$2,$2" --screenshot="$OUTDIR/$3" "file://$TMP/x.html" >/dev/null 2>&1
}
for s in 1024 512 192 180; do exp app-icon-v2.svg $s app-icon-v2-$s.png; exp app-icon-v2-ain.svg $s app-icon-v2-ain-$s.png; done
for s in 16 32 48; do exp favicon-v2.svg $s favicon-v2-$s.png; exp favicon-v2-ain.svg $s favicon-v2-ain-$s.png; done
for s in 512 96 48; do exp symbol-3.svg $s symbol-3-$s.png; exp symbol-ain.svg $s symbol-ain-$s.png; done
for s in 32 24 16; do exp symbol-3-small.svg $s symbol-3-small-$s.png; exp symbol-ain-small.svg $s symbol-ain-small-$s.png; done
ls "$OUTDIR" | wc -l
