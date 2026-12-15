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
| `Sulekha.sfd`         | Self-contained FontForge spline-font source (`806`  |
:                       : glyphs, `50` GSUB and `8` GPOS lookups, OFL 1.1)    :
| `derive_variants.py`  | Derives `Sulekha 2022` and `Sulekha 1971` directly  |
:                       : from `Sulekha.sfd` and prunes unused ligatures      :
| `build.sh`            | Offline wrapper exporting `Sulekha`, `Sulekha2022`, |
:                       : and `Sulekha1971` (`.ttf` and `.woff2`)             :
| `conjuncts.py`        | Generates Malayalam conjunct × `{, ◌്ര}` × `{◌ു,    |
:                       : ◌ൂ}` shaping test strings                           :
| `fonts/Sulekha*.{ttf,woff2}` | Compiled TrueType & WOFF2 binaries for        |
:                              : `Sulekha`, `Sulekha 2022`, and `Sulekha 1971` :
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
*   Opens on an **Introduction** page summarizing Sulekha's seven design
    principles with clickable live Malayalam examples, includes an inline
    edition switcher (`Sulekha`, `2022`, `1971`), and covers all `231`
    mapped characters (`118/118` Unicode 17.0 Malayalam plus `113` Latin,
    digits, and symbols including `◌ [U+25CC]`), all `416` dynamically
    discovered conjuncts and ligatures (in base Sulekha), joiner forms (all `38` subscripts, `47` curled and `47` full
    subscript `ല` forms across consonants and chillus, chillu subscripts, strict
    sequence inspection samples, disconnected/standalone signs, above-base mark
    samples, and the `122`-row 4-way `+ ര [U+0D30]` matrix), a complete
    `0..806` `glyf` SVG glyph atlas with computed metrics, and a live free-text
    waterfall. Every subsection supports copyable `#` deep links (e.g.,
    `#intro/strict-unicode`, `#joiners/sequence-inspection`).
*   Includes an `Open local .ttf` picker (and `?font=<url>` query hook) for
    inspecting local builds before pushing.

## Features Baked Into `Sulekha.sfd`

*   **Complete Unicode 17.0 Malayalam block (`U+0D00` to `U+0D7F`)**: all `118`
    assigned characters, including archaic consonants (`ഩ [U+0D29]`,
    `ഺ [U+0D3A]`), virama and anusvara marks (`◌ഀ [U+0D00]`, `◌ഁ [U+0D01]`,
    `ഄ [U+0D04]`, `◌഻ [U+0D3B]`, `◌഼ [U+0D3C]`, `◌ൎ [U+0D4E]`), avagraha
    (`ഽ [U+0D3D]`), atomic chillus (`ൺ [U+0D7A]` to `ൿ [U+0D7F]`,
    `ൔ [U+0D54]`, `ൕ [U+0D55]`, `ൖ [U+0D56]`), vocalic letters
    and below-base signs (`ഌ [U+0D0C]`, `ൠ [U+0D60]`, `ൡ [U+0D61]`,
    `◌ൄ [U+0D44]`, `◌ൢ [U+0D62]`, `◌ൣ [U+0D63]`, `◌ൌ [U+0D4C]`, `൏ [U+0D4F]`,
    `ൟ [U+0D5F]`), archaic numerals (`൰ [U+0D70]` to `൲ [U+0D72]`), traditional
    fractions (`൳ [U+0D73]` to `൸ [U+0D78]`, `൘ [U+0D58]` to `൞ [U+0D5E]`), and
    `₨ [U+20A8]` / `₹ [U+20B9]`.
*   **Strict Unicode primary encoding & sequence inspection**:
    *   `ൻ്റ` (`NTA`) ligates only from its primary Unicode sequence
        `ൻ [U+0D7B] + ◌് [U+0D4D] + റ [U+0D31]`; legacy `ന [U+0D28] + ◌് [U+0D4D] + റ [U+0D31]`
        stays unligated (`ന്` + `റ`).
    *   Chillus require atomic Unicode 5.1+ code points (`ൺ` to `ൿ`, `ൔ`, `ൕ`,
        `ൖ`); legacy `C + ◌് [U+0D4D] + ZWJ [U+200D]` sequences do not ligate.
    *   Any spurious `ZWJ [U+200D]` or `ZWNJ [U+200C]` that does not participate
        in a valid GSUB or ligature-breaking rule renders visibly as a compact
        vertical dotted box (`+` over `J` in `zwj.vis` for `ZWJ`, `×` over `N`
        in `zwnj.vis` for `ZWNJ`), turning Sulekha into a live sequence-inspection
        font.
    *   Includes a native dotted circle (`◌ [U+25CC]`, `uni25CC`) with `abvm`
        and `blwm` anchors so dangling combining marks (such as an initial
        anusvara `◌ം` in `ംരം`) render visibly with `◌`, while valid standalone
        `ZWJ [U+200D]` sign sequences remain free of spurious joiner boxes.
*   **Derived script-reform editions (`Sulekha 2022` & `Sulekha 1971`)**:
    `Sulekha.sfd` remains the sole manually edited glyph source; `build.sh`
    runs `derive_variants.py` to generate two additional editions:
    *   **Sulekha 2022** (`fonts/Sulekha2022.{ttf,woff2}`): writes `◌ു [U+0D41]`
        and `◌ൂ [U+0D42]` with the detached handle signs everywhere while
        keeping `◌ൃ [U+0D43]`, wrapped `◌്ര`, `◌്ല`, conjuncts, and joiner
        rules unchanged (`542` glyphs, `171` ligatures).
    *   **Sulekha 1971** (`fonts/Sulekha1971.{ttf,woff2}`): also detaches
        vocalic `◌ൃ [U+0D43]` and rakar (`◌് [U+0D4D] + ര [U+0D30]`, via
        `r4.disc`) while keeping Lipi 22 conjuncts, below-base `◌്ല`, and
        explicit `ZWJ` subscripts intact (`417` glyphs, `71` ligatures).
*   **Lipi 22 orthography + standard `mlm2` shaping**: `68` ligated conjuncts
    (avoiding uncommon vertical stacking ligatures such as base-`ല` stacks,
    keeping only common geminate `ല്ല`), `mlm2` `pref` pre-base `◌്ര`
    reordering, `psts` vowel-sign ligatures
    (including `ഛ്രു`, `ഛ്രൂ`, `ന്ര`, `ന്രു`, `ന്രൂ`, `പ്ലു`, `ലൂ`, `ക്ക്രു`,
    `മ്പ്ല`, `ശ്ശു`), `abvm` anchors across bases and conjuncts, and embedded
    `blwm`/`dist`/`kern` tables.
*   **4-way Consonant / Cluster + `ര [U+0D30]` distinction (beyond Unicode
    17.0)**: supported across all `38` Malayalam consonants, all `68` ligated
    conjuncts (keeping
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
    *   Vertical `ഴ്വ` (`zhv1`) vs. disconnected post-base `ഴ‌്വ` (`ഴ + ZWNJ + ◌് + വ`) vs. full subscript `ഴ‍്വ` (`ഴ + ZWJ + ◌് + വ`); same uniform 3-way split on `വ്വ`/`വ‌്വ`/`വ‍്വ` and `യ്യ`/`യ‌്യ`/`യ‍്യ`.
    *   Unified `ല [U+0D32]` shaping across all `38` consonants and all `9`
        chillus:
        *   `C + ◌് + ല`: curled `◌്ല` ligature on the `12` traditional bases
            (`ക ഗ ത പ ഫ ബ മ ല വ ശ സ ഹ`), explicit chandrakkala on the other `26`
            consonants (`കട്ലറ്റ്`, `ഹെഡ്ലൈൻ`), and full subscript `ല` on
            chillus (`ൻ്ല`).
        *   `X + ZWNJ [U+200C] + ◌് + ല`: curled below-base `◌്ല` (`l4.sub`)
            centered directly beneath all `38` consonants, `9` chillus, and
            conjuncts (e.g., `ള‌്ല`, `ര‌്ല`, `ത‌്ല`, `ൻ‌്ല`, with pre-base vowel
            hoisting on `ള‌്ലെ`/`ൻ‌്ലെ`).
        *   `X + ZWJ [U+200D] + ◌് + ല`: full untransformed subscript `ല`
            directly beneath all `38` consonants, `9` chillus, and conjuncts
            (`ത‍്ല`, `ള‍്ല`, `ൻ‍്ല`).
        *   `X + ◌് + ZWNJ [U+200C] + ല`: explicit visible chandrakkala + full
            `ല` (`ത്‌ല`, `ൻ്‌ല`).
    *   Full untransformed subscript stacking via `blwm` + `mkmk` for
        `A + ZWJ + ◌് + B`, `CHILLU + ZWJ + ◌് + B`, and bare `CHILLU + ◌് + B`
        across all consonants (except primary `ൻ + ◌് + റ` → `ൻ്റ`, while
        `ൻ + ZWJ + ◌് + റ` stacks subscript `റ`), including `ത‍്പ`, `പ്പ‍്പ`,
        `ൽ്മ`/`ൽ‍്മ`, `ൻ്സ`/`ൻ‍്സ`, `ൻ്ര`/`ൻ‍്ര`, pre-base vowel hoisting for
        `ത‍്പെ`/`ത‍്പൊ`/`ൻ്ലെ`, and 3-level stacks such as `ക‍്ര‍്യ` and `ള‌്ല‍്ര`.
    *   Disconnected signs via `ZWNJ [U+200C]` (`ക‌ു`, `ക‌ൂ`, `ക‌ൃ`, `ക‌ൄ`,
        `ക‌്യ`, `ക‌്വ`) plus standalone signs (`◌്ര`, `◌്യ`, `◌്വ`, `◌്ല`).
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

Pass `./build.sh --install` to also copy all three `.ttf` files into
`~/.local/share/fonts/` and refresh Fontconfig (`fc-cache -f`).

## Verification

Inspect shaping with HarfBuzz:

```bash
hb-shape fonts/Sulekha.ttf "കു ക‌ു ക്യു ന്യൂ ഛ്രു ഛ്രൂ ന്ര ന‍്ര ന‌്ര ഴ്വ ള‌്ല ള‍്ല ൻ്ല ല‍്ക ല്ല റ‍റ്ര ഭാൎയ്യ"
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
