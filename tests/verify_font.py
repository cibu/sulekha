#!/usr/bin/env python3
"""Comprehensive Sulekha font binary, shaping, parity, and hygiene verifier."""

import os
import re
import subprocess
import sys
import unicodedata
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TTF = os.path.join(ROOT, "fonts", "Sulekha.ttf")
WOFF2 = os.path.join(ROOT, "fonts", "Sulekha.woff2")
ZWJ = "\u200d"
ZWNJ = "\u200c"
V = "\u0d4d"
RA = "\u0d30"


def shape_batch(strings, with_pos=False, font_path=None):
    cmd = ["hb-shape", "--script=Mlym", "--no-clusters"]
    if not with_pos:
        cmd.append("--no-positions")
    cmd.append(font_path or TTF)
    res = subprocess.run(
        cmd, input="\n".join(strings) + "\n", text=True, capture_output=True, check=True
    )
    lines = [l.strip() for l in res.stdout.splitlines()]
    if with_pos:
        return lines
    return [[t for t in l[1:-1].split("|") if t] for l in lines]


def main():
    tt = TTFont(TTF)
    wf = TTFont(WOFF2)

    # 1. TTF <-> WOFF2 parity
    assert tt.getGlyphOrder() == wf.getGlyphOrder(), "TTF and WOFF2 glyph order diverged!"
    assert tt.getBestCmap() == wf.getBestCmap(), "TTF and WOFF2 cmap diverged!"
    print(f"[PASS] TTF/WOFF2 parity: {len(tt.getGlyphOrder())} glyphs, {len(tt.getBestCmap())} cmap entries")

    # 2. Unicode 17.0 Malayalam coverage (118/118)
    cmap = tt.getBestCmap()
    assigned = [cp for cp in range(0x0D00, 0x0D80) if unicodedata.category(chr(cp)) != "Cn"]
    missing = [f"U+{cp:04X}" for cp in assigned if cp not in cmap]
    assert not missing, f"Missing Malayalam code points: {missing}"
    print(f"[PASS] Unicode 17.0 Malayalam coverage: {len(assigned)}/{len(assigned)}")

    # 3. Descender bounds & opposite-winding cutout check
    os2 = tt["OS/2"]
    glyf = tt["glyf"]
    for g in tt.getGlyphOrder():
        if g == ".notdef":
            continue
        gl = glyf[g]
        if gl.numberOfContours != 0:
            assert gl.yMin >= -os2.usWinDescent, f"{g} yMin={gl.yMin} < -winDescent={-os2.usWinDescent}"
    print(f"[PASS] Descender bounds within winDescent={os2.usWinDescent}")

    try:
        import pathops
        from fontTools.pens.areaPen import AreaPen

        gs = tt.getGlyphSet()
        bad_winding = []
        for gname in tt.getGlyphOrder():
            gl = glyf[gname]
            if gl.isComposite() or gl.numberOfContours <= 1:
                continue
            p = pathops.Path()
            gs[gname].draw(p.getPen())
            cs = list(p.contours)
            areas = []
            for c in cs:
                ap = AreaPen()
                c.draw(ap)
                areas.append(ap.value)
            for i in range(len(cs)):
                for j in range(i + 1, len(cs)):
                    if areas[i] * areas[j] < 0:
                        u1 = pathops.Path(); u1.addPath(cs[i]); u1.simplify()
                        u2 = pathops.Path(); u2.addPath(cs[j]); u2.simplify()
                        ia = abs(pathops.op(u1, u2, pathops.PathOp.INTERSECTION).area)
                        if ia > 20 and ia < min(abs(u1.area), abs(u2.area)) * 0.98:
                            bad_winding.append(gname)
                            break
                if gname in bad_winding:
                    break
        assert not bad_winding, f"Opposite-winding cutout bugs in glyphs: {bad_winding}"
        print(f"[PASS] Zero opposite-winding cutout defects across {len(tt.getGlyphOrder())} glyphs")
    except ImportError:
        pass

    # 4. 4-Way Consonant + RA (38/38 wrapped in Way 1)
    consonants = [chr(cp) for cp in range(0x0D15, 0x0D3B) if unicodedata.category(chr(cp)) == "Lo"]
    cq = [x for c in consonants for x in (c + V + RA, c + ZWJ + V + RA, c + ZWNJ + V + RA, c + V + ZWNJ + RA)]
    cpos = shape_batch(cq, with_pos=True)
    cgl = shape_batch(cq, with_pos=False)
    for i, c in enumerate(consonants):
        assert len(set(cpos[4 * i : 4 * i + 4])) == 4, f"4-way RA collapsed for {c}"
        assert len(cgl[4 * i]) == 1 and cgl[4 * i][0].endswith("r3"), f"Way 1 not wrapped for {c}: {cgl[4*i]}"
        assert "r3.sub" in cgl[4 * i + 1], f"Way 2 missing r3.sub for {c}"
        assert "r4.disc" in cgl[4 * i + 2], f"Way 3 missing r4.disc for {c}"
    print(f"[PASS] 4-way Consonant + RA: {len(consonants)}/{len(consonants)} wrapped & distinct")

    # 5. Ligated conjuncts intact on +RA and 4-way distinct
    pairs = [a + V + b for a in consonants for b in consonants if b != RA]
    pgl = shape_batch(pairs)
    ligs = [(seq, gl[0]) for seq, gl in zip(pairs, pgl) if len(gl) == 1 and gl[0] != ".notdef"]
    for cand in ["ഗ്ദ്ധ", "ൻ്റ", "മ്പ്ല"]:
        g = shape_batch([cand])[0]
        if len(g) == 1 and g[0] != ".notdef":
            ligs.append((cand, g[0]))
    lq = [x for seq, _ in ligs for x in (seq + V + RA, seq + ZWJ + V + RA, seq + ZWNJ + V + RA, seq + V + ZWNJ + RA)]
    lpos = shape_batch(lq, with_pos=True)
    lgl = shape_batch(lq, with_pos=False)
    for i, (seq, base_g) in enumerate(ligs):
        g1, g2, g3, g4 = lgl[4 * i : 4 * i + 4]
        assert len(set(lpos[4 * i : 4 * i + 4])) == 4, f"4-way RA collapsed for {seq}"
        assert (len(g1) == 1 and g1[0].endswith("r3")) or g1 == ["r4", base_g], f"Conjunct split on +RA: {seq} -> {g1}"
        assert "r3.sub" in g2 and base_g in g2, f"Way 2 failed for {seq}: {g2}"
        assert "r4.disc" in g3 and base_g in g3, f"Way 3 failed for {seq}: {g3}"
    print(f"[PASS] 4-way Ligated Conjunct + RA: {len(ligs)}/{len(ligs)} intact & distinct")

    # 6. Unified LA forms (38 consonants + 9 chillus) & CHILLU + VIRAMA + C (9 x 38)
    la = "\u0d32"
    ya = "\u0d2f"
    rra = "\u0d31"
    trad12 = set("കഗതപഫബമലവശസഹ")
    chillus = ["ൺ", "ൻ", "ർ", "ൽ", "ൾ", "ൿ", "ൔ", "ൕ", "ൖ"]

    la_q = [x for c in consonants for x in (c + V + la, c + ZWNJ + V + la, c + ZWJ + V + la, c + V + ZWNJ + la)]
    la_g = shape_batch(la_q)
    for i, c in enumerate(consonants):
        g1, g2, g3, g4 = la_g[4 * i : 4 * i + 4]
        if c in trad12:
            assert len(g1) == 1 and g1[0].endswith("l3"), f"Traditional LA broken for {c}: {g1}"
        else:
            assert g1[-2:] == ["xx", "l3"], f"Non-traditional plain LA not explicit virama for {c}: {g1}"
        assert len(g2) == 2 and g2[-1] == "l4.sub", f"ZWNJ+V+LA not l4.sub for {c}: {g2}"
        assert len(g3) == 2 and g3[-1] == "l3.sub", f"ZWJ+V+LA not l3.sub for {c}: {g3}"
        if c in trad12:
            assert g4[-3:] == ["xx", "nullmark", "l3"], f"V+ZWNJ+LA not explicit virama for {c}: {g4}"
        else:
            assert g4[-3:] == ["xx", "zwnj.vis", "l3"], f"Spurious V+ZWNJ+LA should show zwnj.vis for {c}: {g4}"

    ch_q = []
    ch_meta = []
    for ch in chillus:
        for c in consonants:
            ch_q.extend([ch + V + c, ch + ZWJ + V + c, ch + V + ZWNJ + c])
            ch_meta.append((ch, c))
        ch_q.append(ch + ZWNJ + V + la)
        ch_meta.append((ch, "ZWNJ_LA"))
    ch_g = shape_batch(ch_q)
    idx = 0
    for item in ch_meta:
        if item[1] == "ZWNJ_LA":
            g = ch_g[idx]
            idx += 1
            assert len(g) == 2 and g[-1] == "l4.sub", f"CHILLU+ZWNJ+V+LA not l4.sub for {item[0]}: {g}"
            continue
        ch, c = item
        gb, gz, gn = ch_g[idx : idx + 3]
        idx += 3
        if ch == "ൻ" and c == rra:
            assert gb == ["n1rh"], f"Standard NTA ൻ്റ broken: {gb}"
            assert gz[-1].endswith(".sub"), f"ൻ+ZWJ+V+റ failed: {gz}"
        else:
            gb_c = [t for t in gb if t != "nullmark"]
            gz_c = [t for t in gz if t != "nullmark"]
            assert gb_c == gz_c and gb_c[-1].endswith(".sub"), f"{ch}+V+{c} mismatch: {gb} vs {gz}"
        assert "xx" in gn and "nullmark" in gn, f"{ch}+V+ZWNJ+{c} not explicit virama: {gn}"

    # Vowel hoisting, y2u1/y2u2, uniform 38/38 ZWJ subscripts on VA & YA, and key real-word regressions
    va = "\u0d35"
    vy_q = [x for c in consonants for x in (c + ZWJ + V + va, c + ZWNJ + V + va, c + ZWJ + V + ya, c + ZWNJ + V + ya)]
    vy_g = shape_batch(vy_q)
    for i, c in enumerate(consonants):
        gv_sub, gv_disc, gy_sub, gy_disc = vy_g[4 * i : 4 * i + 4]
        assert len(gv_sub) == 2 and gv_sub[-1] == "v1.sub", f"ZWJ+V+VA not v1.sub for {c}: {gv_sub}"
        assert gv_disc[-1] == "v2.disc", f"ZWNJ+V+VA not v2.disc for {c}: {gv_disc}"
        assert len(gy_sub) == 2 and gy_sub[-1] == "y1.sub", f"ZWJ+V+YA not y1.sub for {c}: {gy_sub}"
        assert gy_disc[-1] == "y2.disc", f"ZWNJ+V+YA not y2.disc for {c}: {gy_disc}"

    reg_cases = [
        ("ള" + ZWNJ + V + la + "\u0d46", ["e1", "lh", "l4.sub"]),
        ("ള" + ZWNJ + V + la + "\u0d41", ["lh", "l4.sub", "u1"]),
        ("ൻ" + ZWNJ + V + la + "\u0d46", ["e1", "n1cil", "l4.sub"]),
        ("ൻ" + V + la + "\u0d46", ["e1", "n1cil", "l3.sub"]),
        ("ൻ" + V + ZWNJ + la + "\u0d46", ["n1cil", "xx", "nullmark", "e1", "l3"]),
        ("ൻ" + V + ZWNJ + la + "\u0d41", ["n1cil", "xx", "nullmark", "l3u1"]),
        ("ൻ" + ZWNJ + V + ya, ["n1cil", "nullmark", "y2.disc"]),
        ("ക" + V + ya + "\u0d41", ["k1", "y2u1"]),
        ("ന" + V + ya + "\u0d42", ["n1", "y2u2"]),
        ("യ" + ZWJ + V + ya + "\u0d41", ["y1", "y1.sub", "u1"]),
        ("ഴ" + ZWJ + V + va + "\u0d46", ["e1", "zh", "v1.sub"]),
        ("ല" + ZWJ + V + va + "\u0d46", ["e1", "l3", "v1.sub"]),
        ("എൻ" + V + "റെ", ["ml_e", "e1", "n1rh"]),
        # Strict Unicode primary encoding: NA+VIRAMA+RRA must NOT form n1rh
        ("ന" + V + "റ", ["n1", "xx", "rh"]),
        ("എന" + V + "റെ", ["ml_e", "n1", "xx", "e1", "rh"]),
        # Dropped base-LA vertical stacks: plain stays open, ZWJ stacks, ZWNJ flags spurious, ല്ല intact
        (la + V + "ക", ["l3", "xx", "k1"]),
        (la + V + "ഗ", ["l3", "xx", "k3"]),
        (la + V + "ച", ["l3", "xx", "ch1"]),
        (la + V + "ത", ["l3", "xx", "th1"]),
        (la + V + "തു", ["l3", "xx", "th1u1"]),
        (la + V + "പ", ["l3", "xx", "p1"]),
        (la + V + "ഫ", ["l3", "xx", "p2"]),
        (la + V + "ബ", ["l3", "xx", "p3"]),
        (la + V + "മ", ["l3", "xx", "m1"]),
        (la + ZWJ + V + "ക", ["l3", "k1.sub"]),
        (la + ZWJ + V + "മ", ["l3", "m1.sub"]),
        (la + V + ZWNJ + "ക", ["l3", "xx", "zwnj.vis", "k1"]),
        (la + V + ZWNJ + "മ", ["l3", "xx", "zwnj.vis", "m1"]),
        (la + V + la, ["l3l3"]),
        (la + V + ZWNJ + la, ["l3", "xx", "nullmark", "l3"]),
    ]
    reg_g = shape_batch([s for s, _ in reg_cases])
    for (s, exp), got in zip(reg_cases, reg_g):
        assert got == exp, f"Shaping regression for {s!r}: got {got}, expected {exp}"

    # Strict primary-only chillus (no C+VIRAMA+ZWJ) & spurious ZWJ/ZWNJ visible boxes
    legacy_chillu_bases = ["ണ", "ന", "ര", "ല", "ള", "ക", "മ", "യ", "ഴ"]
    lc_g = shape_batch([b + V + ZWJ for b in legacy_chillu_bases])
    for b, got in zip(legacy_chillu_bases, lc_g):
        assert len(got) == 3 and got[1:] == ["xx", "zwj.vis"], (
            f"Legacy chillu {b}+V+ZWJ must not form chillu and must show zwj.vis: {got}"
        )

    spurious_zwj = [
        ZWJ,
        "a" + ZWJ + "b",
        "ക" + ZWJ + "ക",
        "ക" + V + ZWJ + "ക",
        "ന" + V + ZWJ + "റ",
        "ക" + ZWJ + "\u0d41",
        "ക" + ZWJ + ZWJ + V + RA,
    ]
    for s, got in zip(spurious_zwj, shape_batch(spurious_zwj)):
        assert "zwj.vis" in got, f"Spurious ZWJ failed to render zwj.vis for {s!r}: {got}"

    spurious_zwnj = [
        ZWNJ,
        "a" + ZWNJ + "b",
        "ക" + ZWNJ + "ക",
        "ക" + ZWNJ + "\u0d3e",
        "ക" + ZWNJ + V + "ക",
        "ആണ" + V + ZWNJ,
        "ക" + V + ZWNJ + ZWNJ + "ക",
        "ൻ" + ZWNJ + "\u0d41",
        "ഹ" + V + ZWNJ + "ഹ",
        "ക" + V + ZWNJ + "പ",
        "ട" + V + ZWNJ + "ല",
        "ട" + ZWNJ + "\u0d43",
    ]
    for s, got in zip(spurious_zwnj, shape_batch(spurious_zwnj)):
        assert "zwnj.vis" in got, f"Spurious ZWNJ failed to render zwnj.vis for {s!r}: {got}"

    # Compact symmetric bearings on zwj.vis / zwnj.vis (no excessive right gap!)
    for vg in ("zwj.vis", "zwnj.vis"):
        adv, lsb = tt["hmtx"][vg]
        gl = tt["glyf"][vg]
        gl.recalcBounds(tt["glyf"])
        rsb = adv - gl.xMax
        assert 350 <= adv <= 460 and 20 <= lsb <= 60 and 20 <= rsb <= 60, (
            f"Bad metrics on {vg}: adv={adv}, lsb={lsb}, rsb={rsb}"
        )

    valid_joiner_clean = [
        "ക" + ZWNJ + V + RA,
        "ക" + ZWNJ + V + "ര്യ",
        "ക" + ZWNJ + V + "ര്യു",
        "ക" + ZWNJ + V + "രെ",
        "ക" + ZWNJ + V + ya,
        "ക" + ZWNJ + V + "യു",
        "ക" + ZWNJ + V + va,
        "ഴ" + ZWNJ + V + va,
        "ര" + ZWNJ + V + la,
        "ര" + ZWJ + V + la,
        "ക" + ZWNJ + "\u0d41",
        "ക" + ZWNJ + "\u0d42",
        "ക" + ZWNJ + "\u0d43",
        "ക" + ZWNJ + "\u0d44",
        "ക" + V + ZWNJ + "ക",
        "ക" + V + ZWNJ + "കെ",
        "ക" + V + ZWNJ + "കു",
        "ഹ" + V + ZWNJ + "മ",
        "ഹ" + V + ZWNJ + "ല",
        "ഹ" + V + ZWNJ + "ന",
        "ക" + V + ZWNJ + RA,
        "ക" + V + ZWNJ + "രെ",
        "ക" + V + ZWNJ + "ക" + ZWJ + V + "രെ",
        "ക" + V + ZWNJ + "ക" + ZWNJ + V + "രെ",
        V + ZWNJ + RA,
        ZWJ + V + RA,
        "റ" + ZWJ + "റ" + V + RA,
    ]
    for s, got in zip(valid_joiner_clean, shape_batch(valid_joiner_clean)):
        assert "zwj.vis" not in got and "zwnj.vis" not in got, (
            f"Valid joiner unexpectedly showed inspection box for {s!r}: {got}"
        )

    print(
        "[PASS] Unified LA (38+9), CHILLU+V+C (9x38), strict primary NTA & chillus, "
        "and spurious ZWJ/ZWNJ boxes"
    )

    # 7. Dotted circle U+25CC & derived variants (Sulekha 2022, Sulekha 1971)
    assert 0x25CC in cmap and cmap[0x25CC] == "uni25CC", "Missing U+25CC uni25CC in Sulekha cmap"
    dc_q = ["\u0d02\u0d30\u0d02", "\u00a0\u0d02", ZWJ + V + RA, ZWJ + V + ya, ZWJ + V + va, ZWJ + V + la, V + RA, V + ZWNJ + RA]
    dc_g = shape_batch(dc_q)
    assert dc_g[0] == ["uni25CC", "anusvara", "r3", "anusvara"], f"Dangling anusvara missing dotted circle: {dc_g[0]}"
    assert dc_g[1] == ["space", "anusvara"], f"NBSP+anusvara unexpectedly got dotted circle: {dc_g[1]}"
    assert dc_g[2] == ["r4", "uni25CC", "nullmark"], f"Standalone ZWJ+V+RA failed: {dc_g[2]}"
    assert dc_g[3] == ["uni25CC", "nullmark", "y2"], f"Standalone ZWJ+V+YA failed: {dc_g[3]}"
    assert dc_g[4] == ["uni25CC", "nullmark", "v2"], f"Standalone ZWJ+V+VA failed: {dc_g[4]}"
    assert dc_g[5] == ["uni25CC", "l4"], f"Standalone ZWJ+V+LA failed: {dc_g[5]}"
    assert dc_g[6] == ["r4", "uni25CC"], f"Standalone V+RA failed: {dc_g[6]}"
    assert dc_g[7] == ["uni25CC", "xx", "nullmark", "r3"], f"Standalone V+ZWNJ+RA failed: {dc_g[7]}"

    all_pairs = [a + V + b for a in consonants for b in consonants]
    all_base_ligs = [(s, g[0]) for s, g in zip(all_pairs, shape_batch(all_pairs)) if len(g) == 1 and g[0] != ".notdef"]
    for extra in ["ഗ്ദ്ധ", "ൻ്റ", "മ്പ്ല"]:
        g = shape_batch([extra])[0]
        if len(g) == 1 and g[0] != ".notdef":
            all_base_ligs.append((extra, g[0]))
    all_hosts = consonants + [s for s, _ in all_base_ligs]
    base_r = shape_batch([h + "\u0d43" for h in all_hosts])

    for stem, family, detach_r_ra in [
        ("Sulekha2022", "Sulekha 2022", False),
        ("Sulekha1971", "Sulekha 1971", True),
    ]:
        v_ttf = os.path.join(ROOT, "fonts", f"{stem}.ttf")
        v_woff = os.path.join(ROOT, "fonts", f"{stem}.woff2")
        assert os.path.exists(v_ttf) and os.path.exists(v_woff), f"Missing derived variant {stem}"
        vt = TTFont(v_ttf)
        vw = TTFont(v_woff)
        assert vt.getGlyphOrder() == vw.getGlyphOrder(), f"{stem} TTF/WOFF2 glyph order diverged"
        assert vt.getBestCmap() == vw.getBestCmap(), f"{stem} TTF/WOFF2 cmap diverged"
        assert vt["name"].getDebugName(1) == family, f"{stem} family name mismatch"
        assert vt["name"].getDebugName(6) == stem, f"{stem} PostScript name mismatch"
        vcm = vt.getBestCmap()
        assert 0x25CC in vcm and all(cp in vcm for cp in assigned), f"{stem} missing Malayalam or U+25CC"
        v_win = vt["OS/2"].usWinDescent
        v_glyf = vt["glyf"]
        for g in vt.getGlyphOrder():
            if g != ".notdef" and v_glyf[g].numberOfContours != 0:
                assert v_glyf[g].yMin >= -v_win, f"{stem} {g} yMin={v_glyf[g].yMin} < -{v_win}"

        # Detached u/uu across all consonants, conjuncts, and post-base y2
        for vch, vg in [("\u0d41", "u1"), ("\u0d42", "u2")]:
            for c, got in zip(consonants, shape_batch([c + vch for c in consonants], font_path=v_ttf)):
                assert len(got) == 2 and got[1] == vg, f"{stem} {c}+U+{ord(vch):04X} -> {got}"
            for (s, _), got in zip(all_base_ligs, shape_batch([s + vch for s, _ in all_base_ligs], font_path=v_ttf)):
                assert got[-1] == vg, f"{stem} {s}+U+{ord(vch):04X} -> {got}"
        assert shape_batch(["ക" + V + ya + "\u0d41", "ന" + V + ya + "\u0d42"], font_path=v_ttf) == [
            ["k1", "y2", "u1"], ["n1", "y2", "u2"]
        ], f"{stem} did not detach y2+u1/u2"

        # Conjunct preservation & vocalic r / rakar rules
        for (s, lg), got in zip(all_base_ligs, shape_batch([s for s, _ in all_base_ligs], font_path=v_ttf)):
            if detach_r_ra and s.endswith(V + RA):
                assert got[0] == "r4.disc" and len(got) >= 2, f"{stem} did not detach RA on {s}: {got}"
            else:
                assert got == [lg], f"{stem} lost conjunct {s}: {got} vs {[lg]}"

        vr = shape_batch([h + "\u0d43" for h in all_hosts], font_path=v_ttf)
        for h, gb_, gv_ in zip(all_hosts, base_r, vr):
            if detach_r_ra:
                assert gv_[-1] == "r1", f"{stem} did not detach vocalic r on {h}: {gv_}"
            else:
                assert gv_ == gb_, f"{stem} changed vocalic r on {h}: {gv_} vs {gb_}"

        if detach_r_ra:
            for q, got in zip(cq, shape_batch(cq, font_path=v_ttf)):
                assert "r4" not in got, f"{stem} leaked raw r4 on {q!r}: {got}"
            assert shape_batch(["ക" + ZWJ + V + RA, "ൻ" + V + RA], font_path=v_ttf) == [
                ["nullmark", "k1", "r3.sub"], ["nullmark", "n1cil", "r3.sub"]
            ], f"{stem} broke subscript RA"

        # Dotted circle, valid joiners, and spurious joiner boxes
        assert shape_batch(["\u0d02\u0d30\u0d02"], font_path=v_ttf)[0] == ["uni25CC", "anusvara", "r3", "anusvara"]
        for s, got in zip(valid_joiner_clean, shape_batch(valid_joiner_clean, font_path=v_ttf)):
            assert "zwj.vis" not in got and "zwnj.vis" not in got, f"{stem} false box on {s!r}: {got}"
        for s, got in zip(spurious_zwj, shape_batch(spurious_zwj, font_path=v_ttf)):
            assert "zwj.vis" in got, f"{stem} missed zwj.vis on {s!r}: {got}"
        for s, got in zip(spurious_zwnj, shape_batch(spurious_zwnj, font_path=v_ttf)):
            assert "zwnj.vis" in got, f"{stem} missed zwnj.vis on {s!r}: {got}"
        print(f"[PASS] {family}: {len(vt.getGlyphOrder())} glyphs, {len(vcm)} cmap, all reform & joiner checks passed")

    print("[PASS] Dotted circle U+25CC on dangling marks & standalone ZWJ sign hygiene")

    # 8. Public-repo hygiene check (zero external CDN URLs or internal terms)
    bad_re = re.compile(
        r"fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|"
        r"glinux|citc|piper|critique|cl/[0-9]|experimental/users|corp\.google|antigravity|jetski",
        re.I,
    )
    checked = 0
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in (".git", "__pycache__")]
        for fn in filenames:
            if fn.endswith((".ttf", ".woff2", ".png")):
                continue
            full = os.path.join(dirpath, fn)
            rel = os.path.relpath(full, ROOT)
            if rel == os.path.join("tests", "verify_font.py"):
                continue
            checked += 1
            with open(full, "r", encoding="utf-8", errors="replace") as f:
                for ln, line in enumerate(f, 1):
                    m = bad_re.search(line)
                    assert not m, f"Hygiene violation in {rel}:{ln}: {m.group(0)!r}"
    print(f"[PASS] Public hygiene & zero-CDN gate across {checked} text files")


if __name__ == "__main__":
    main()
