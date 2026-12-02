# Sulekha

**Sulekha** is a self-contained open-source Malayalam typeface derived from
[RIT-Lekha](https://rachana.org.in/fonts.html#Lekha) (designed by Rahul
Radhakrishnan for the Rachana Institute of Typography), adapted for the
Malayalam 2022 orthography reform (Lipi 22), full Unicode 17.0 Malayalam block
coverage (`118/118` characters in `U+0D00` to `U+0D7F`), preserved traditional
`◌ു [U+0D41]` / `◌ൂ [U+0D42]` vowel-sign ligatures, and the Mozhi 2 glyph
shaping extensions.

All OpenType `GSUB`, `GPOS`, and `GDEF` lookups (`akhn`, `pref`, `pstf`, `blwf`,
`blws`, `pres`, `psts`, `calt`, `abvm`, `blwm`, `mkmk`, `dist`, `kern`), Lipi 22
conjunct rules, and font naming metadata live directly inside `Sulekha.sfd`, so
no external Python patches or network fetches are required.

## Contents

| Path                  | Description                                         |
| :-------------------- | :-------------------------------------------------- |
| `index.html` + `web/` | Live dynamic OpenType font guide & verifier web app |
:                       : (GitHub Pages: https://cibu.github.io/sulekha/)     :
| `Sulekha.sfd`         | Self-contained FontForge spline-font source (`812`  |
:                       : glyphs, `44` GSUB and `8` GPOS lookups, OFL 1.1)    :
| `build.sh`            | Thin offline wrapper exporting `fonts/Sulekha.ttf`  |
:                       : via FontForge and compressing `fonts/Sulekha.woff2` :
| `conjuncts.py`        | Generates Malayalam conjunct × `{, ◌്ര}` × `{◌ു,    |
:                       : ◌ൂ}` shaping test strings                           :
| `fonts/Sulekha.ttf`   | Compiled OpenType TrueType font                     |
| `fonts/Sulekha.woff2` | WOFF2 web font for browsers (used by Mozhi 2 /      |
:                       : Varamozhi)                                          :
| `tests/`              | Font shaping, `.ttf`/`.woff2` parity, & web parser  |
:                       : verification suite                                  :
| `LICENSE.txt`         | SIL Open Font License 1.1                           |

## Live Font Guide & Verifier

Open https://cibu.github.io/sulekha/ (or run `python3 -m http.server 8000` locally
and visit `http://localhost:8000/`) to inspect everything in the currently
published `fonts/Sulekha.ttf` directly in the browser:

*   Fetches `fonts/Sulekha.ttf` with cache-busting, parses its OpenType tables
    (`cmap`, `GSUB`, `GPOS`, `GDEF`, `glyf`, `hmtx`, `head`, `name`) in pure
    JavaScript, and renders that exact buffer through `FontFace`.
*   Covers all `230` mapped characters (`118/118` Unicode 17.0 Malayalam plus
    `112` Latin, digits, and symbols), all `425` dynamically discovered
    conjuncts and ligatures, joiner forms (all `38` subscripts, `38` `ല` forms,
    legacy `ZWJ` chillus, disconnected/standalone signs, above-base mark
    samples, and the `130`-row 4-way `+ ര [U+0D30]` matrix), a complete
    `0..812` `glyf` SVG glyph atlas with computed metrics, and a live free-text
    waterfall.
*   Includes an `Open local .ttf` picker (and `?font=<url>` query hook) for
    inspecting local builds before pushing.

## Features Baked Into `Sulekha.sfd`

*   **Complete Unicode 17.0 Malayalam block (`U+0D00` to `U+0D7F`)**: all `118`
    assigned characters, including archaic consonants (`ഩ [U+0D29]`,
    `ഺ [U+0D3A]`), virama and anusvara marks (`◌ഀ [U+0D00]`, `◌ഁ [U+0D01]`,
    `ഄ [U+0D04]`, `◌഻ [U+0D3B]`, `◌഼ [U+0D3C]`, `◌ൎ [U+0D4E]`), avagraha
    (`ഽ [U+0D3D]`), archaic chillus (`ൔ [U+0D54]`, `ൕ [U+0D55]`, `ൖ [U+0D56]`
    plus legacy `ZWJ [U+200D]` chillu rules for all 9 chillus), vocalic letters
    and below-base signs (`ഌ [U+0D0C]`, `ൠ [U+0D60]`, `ൡ [U+0D61]`,
    `◌ൄ [U+0D44]`, `◌ൢ [U+0D62]`, `◌ൣ [U+0D63]`, `◌ൌ [U+0D4C]`, `൏ [U+0D4F]`,
    `ൟ [U+0D5F]`), archaic numerals (`൰ [U+0D70]` to `൲ [U+0D72]`), traditional
    fractions (`൳ [U+0D73]` to `൸ [U+0D78]`, `൘ [U+0D58]` to `൞ [U+0D5E]`), and
    `₨ [U+20A8]` / `₹ [U+20B9]`.
*   **Lipi 22 orthography + standard `mlm2` shaping**: `58` Lipi 22 conjuncts,
    `mlm2` `pref` pre-base `◌്ര` reordering, `psts` vowel-sign ligatures
    (including `ഛ്രു`, `ഛ്രൂ`, `ന്ര`, `ന്രു`, `ന്രൂ`, `പ്ലു`, `ലൂ`, `ക്ക്രു`,
    `മ്പ്ല`, `ശ്ശു`), `abvm` anchors across bases and conjuncts, and embedded
    `blwm`/`dist`/`kern` tables.
*   **4-way Consonant / Cluster + `ര [U+0D30]` distinction (beyond Unicode
    17.0)**: supported across all `38` Malayalam consonants, all `76` ligated
    conjuncts (`77` input spellings including both `ന്റ` and `ൻ്റ`, keeping
    conjuncts intact rather than splitting them), all unligated clusters (`സ്ക`,
    `സ്റ്റ`, `ക്ഷ്മ`, `ക്വ`, `ക്യ`), chillus (`ൻ`), and horizontal
    `റ + ZWJ + റ`:
    1.  `X + ◌് + ര`: wrapped connected `◌്ര` ligature for all `38` single
        consonants (`ക്ര`, `ച്ര`, `ള്ര`, `ഺ്ര`) and horizontal conjuncts
        (`ക്ഷ്ര`, `ങ്ക്ര`, `ണ്ട്ര`, `ഗ്ദ്ധ്ര`, `റ‍റ്ര`), with tight-kerned
        pre-base `◌്ര` for vertically stacked conjuncts (`ൻ്റ്ര`, `ച്ച്ര`,
        `ട്ട്ര`).
    2.  `X + ZWJ [U+200D] + ◌് + ര`: full untransformed `ര` subscript stacked
        directly beneath `X` (`ക‍്ര`, `ന‍്ര`, `ക്ഷ‍്ര`, `ൻ്റ‍്ര`, `സ്ക‍്ര`,
        `ൻ‍്ര`).
    3.  `X + ZWNJ [U+200C] + ◌് + ര`: wide disconnected pre-base `◌്ര` sign
        (`r4.disc`) separated cleanly before `X` (`ക‌്ര`, `ന‌്ര`, `ക്ഷ‌്ര`,
        `ൻ്റ‌്ര`, `സ്ക‌്ര`, `ൻ‌്ര`).
    4.  `X + ◌് + ZWNJ [U+200C] + ര`: explicit visible chandrakkala `◌്` on `X`
        followed by full `ര` (`ക്‌ര`, `ന്‌ര`, `ക്ഷ്‌ര`, `ൻ്റ്‌ര`, `സ്ക്‌ര`).
*   **Additional Mozhi 2 glyph shaping extensions**:
    *   Vertical `ഴ്വ` (`zhv1`) vs. connected `ഴ‍്വ` (`ഴ + ZWJ + ◌് + വ`).
    *   All 8 `ല` vertical stacks (`ല്ക`, `ല്ഗ`, `ല്ച`, `ല്ത`, `ല്പ`, `ല്ഫ`,
        `ല്ബ`, `ല്മ`) vs. horizontal `ല്‌ക` / `ല്‌മ` (`ZWNJ [U+200C]`).
    *   Below-base `◌്ല` sign (`l4.sub`) centered cleanly under all 26
        non-default bases (24 modern plus `ഩ [U+0D29]` and `ഺ [U+0D3A]`, e.g.,
        `ള‍്ല`, `ര‍്ല`, `ണ‍്ല`, `ന‍്ല`).
    *   Full untransformed subscript stacking via `blwm` + `mkmk` for
        `A + ZWJ + ◌് + B` and `CHILLU + ZWJ + ◌് + B` (including `ത‍്ല`,
        `ത‍്പ`, `പ്പ‍്പ`, `ൽ‍്മ`, `ൻ‍്സ`, pre-base vowel hoisting for
        `ത‍്പെ`/`ത‍്പൊ`, and 3-level stacks such as `ക‍്ര‍്യ`).
    *   Disconnected signs via `ZWNJ [U+200C]` (`ക‌ു`, `ക‌ൂ`, `ക‌ൃ`, `ക‌ൄ`,
        `ക‌്യ`, `ക‌്വ`, `ത‌്ല`, `ൻ‌്ല`) plus standalone signs (`◌്ര`, `◌്യ`,
        `◌്വ`, `◌്ല`).
    *   Old horizontal `ററ` enclosed in connected `◌്ര` (`റ‍റ്ര`, including
        `റ‍റ്രെ`/`റ‍റ്രൊ`/`റ‍റ്രു`/`റ‍റ്രൂ`).

## Prerequisites (Debian / Ubuntu)

```bash
sudo apt-get install -y \
  fontforge python3-fontforge python3-fonttools python3-brotli \
  libharfbuzz-bin
```

## Building

Because `Sulekha.sfd` is self-contained, you can export `Sulekha.ttf` directly
from the FontForge GUI (**File → Generate Fonts**, TrueType with *OpenType*,
*Round To Int*, and *Dummy DSIG*), or run the thin wrapper script:

```bash
./build.sh
```

Pass `./build.sh --install` to also copy `fonts/Sulekha.ttf` into
`~/.local/share/fonts/Sulekha.ttf` and refresh Fontconfig (`fc-cache -f`).

## Verification

Inspect shaping with HarfBuzz:

```bash
hb-shape fonts/Sulekha.ttf "കു ക‌ു ഛ്രു ഛ്രൂ ന്ര ന‍്ര ന‌്ര ഴ്വ ള‍്ല ല്ക ല്‌ക റ‍റ്ര ഭാൎയ്യ"
hb-view --font-size 120 fonts/Sulekha.ttf "ന്ര ന‍്ര ന‌്ര ന്‌ര ൻര ൻ‍്ര ൻ‌്ര" | display
```

Generate the full conjunct × `-u`/`-uu` matrix:

```bash
python3 conjuncts.py
```

## License & Attribution

*   Upstream typefaces: **RIT-Lekha** (Copyright 2024 to 2025 Rachana Institute
    of Typography, https://rachana.org.in, Rahul Radhakrishnan) and archaic
    symbol outlines adapted from **RIT-Rachana** (OFL 1.1, Rachana Institute of
    Typography).
*   Derivative modifications (**Sulekha**): Copyright 2025 to 2026 Cibu C. J.
    (`cibucj@gmail.com`).
*   Licensed under the **SIL Open Font License, Version 1.1** (see
    `LICENSE.txt`).
