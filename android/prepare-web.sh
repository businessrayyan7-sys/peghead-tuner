#!/usr/bin/env bash
# Copies the web app from the repo root into the Android assets and applies the two
# Android-only tweaks (bundled fonts instead of Google Fonts, no service worker).
# Run from anywhere: bash android/prepare-web.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/android/app/src/main/assets/www"
rm -rf "$OUT" && mkdir -p "$OUT"
cp -r "$ROOT/index.html" "$ROOT/manifest.webmanifest" "$ROOT/sw.js" "$ROOT/css" "$ROOT/js" "$ROOT/icons" "$OUT/"
cp -r "$ROOT/android/web-extra/." "$OUT/"

# 1) Fonts: drop the Google Fonts links, load the bundled copy (works offline, no network calls).
python3 - "$OUT/index.html" <<'PY'
import sys, re
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
lines = [l for l in s.split("\n") if "fonts.googleapis.com" not in l and "fonts.gstatic.com" not in l]
removed = s.count("\n") - (len(lines) - 1)
if removed == 0:
    sys.exit("prepare-web: Google Fonts links not found in index.html")
out = "\n".join(lines).replace("</head>", '<link href="fonts/fonts.css" rel="stylesheet">\n</head>', 1)
open(p, "w", encoding="utf-8").write(out)
PY

# 2) No service worker inside the app (assets are already local; avoids stale caches after updates).
python3 - "$OUT/js/shell.js" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
old = 'location.protocol === "https:")'
if old not in s:
    sys.exit("prepare-web: service worker line in shell.js changed; update android/prepare-web.sh")
s = s.replace(old, 'location.protocol === "https:" && location.hostname !== "appassets.androidplatform.net")', 1)
open(p, "w", encoding="utf-8").write(s)
PY
rm -rf "$OUT/test"
echo "prepare-web: assets ready in $OUT"
