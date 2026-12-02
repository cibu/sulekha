#!/usr/bin/env bash
# Copyright 2025-2026 Cibu C. J. (cibucj@gmail.com)
# Licensed under the SIL Open Font License, Version 1.1 (see LICENSE.txt).
#
# Thin build wrapper for the self-contained Sulekha Malayalam font:
#   Sulekha.sfd -> FontForge direct TTF export -> WOFF2 compression
#
# All OpenType GSUB/GPOS/GDEF features, Lipi 22 orthography, Unicode 17.0
# Malayalam glyphs, and Mozhi 2 glyph extensions live inside Sulekha.sfd.
# You can also open Sulekha.sfd directly in FontForge GUI and choose
# File -> Generate Fonts (TrueType, OpenType + Round To Int + Dummy DSIG).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SFD_PATH="$SCRIPT_DIR/Sulekha.sfd"
OUT_DIR="$SCRIPT_DIR/fonts"
OUT_TTF="$OUT_DIR/Sulekha.ttf"
OUT_WOFF2="$OUT_DIR/Sulekha.woff2"
INSTALL_LOCAL=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --install) INSTALL_LOCAL=1; shift ;;
    -h|--help)
      echo "Usage: $0 [--install]"
      echo "  --install  Install fonts/Sulekha.ttf into ~/.local/share/fonts/."
      exit 0
      ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

mkdir -p "$OUT_DIR"

echo "[1/3] Exporting TTF directly from $SFD_PATH via FontForge..."
/usr/bin/python3 -I - "$SFD_PATH" "$OUT_TTF" << 'EOF'
import sys
import fontforge

font = fontforge.open(sys.argv[1])
font.generate(sys.argv[2], flags=("opentype", "round", "dummy-dsig"))
font.close()
EOF

echo "[2/3] Compressing WOFF2..."
/usr/bin/python3 -I - "$OUT_TTF" "$OUT_WOFF2" << 'EOF'
import sys
from fontTools.ttLib import TTFont

tt = TTFont(sys.argv[1])
tt.flavor = "woff2"
tt.save(sys.argv[2])
tt.close()
EOF

if [[ "$INSTALL_LOCAL" -eq 1 ]]; then
  echo "[3/3] Installing to ~/.local/share/fonts/Sulekha.ttf..."
  mkdir -p "$HOME/.local/share/fonts"
  cp "$OUT_TTF" "$HOME/.local/share/fonts/Sulekha.ttf"
  fc-cache -f
else
  echo "[3/3] Build complete (pass --install to install locally)."
fi

ls -lh "$OUT_TTF" "$OUT_WOFF2"
