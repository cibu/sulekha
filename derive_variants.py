#!/usr/bin/env python3
# Copyright 2025-2026 Cibu C. J. (cibucj@gmail.com)
# Licensed under the SIL Open Font License, Version 1.1 (see LICENSE.txt).
"""Derive script-reform font editions directly from the single Sulekha.sfd source.

Sulekha.sfd remains the sole editable glyph source. This script generates:
  - Sulekha 2022 (fonts/Sulekha2022.{ttf,woff2}):
      2022 script-reform edition where u-sign (U+0D41) and uu-sign (U+0D42)
      always use their detached handle glyphs (u1, u2), while keeping vocalic r
      (U+0D43), wrapped rakar (virama + ra), below-base la, conjuncts, and all
      Mozhi 2 joiner rules unchanged.
  - Sulekha 1971 (fonts/Sulekha1971.{ttf,woff2}):
      1971 script-reform edition where u-sign (U+0D41), uu-sign (U+0D42),
      vocalic r-sign (U+0D43), and rakar (virama + ra) all use detached signs
      (u1, u2, r1, r4.disc), while preserving conjuncts, below-base la, and
      all explicit Mozhi 2 joiner forms (such as ZWJ subscripts).

Unreferenced ligature glyphs are pruned via fontTools layout-closure subsetting
so both derived binaries stay compact with zero orphan glyphs.
"""

import os
import sys
import tempfile

import fontforge
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

VARIANTS = {
    "2022": {
        "stem": "Sulekha2022",
        "family": "Sulekha 2022",
        "ps_name": "Sulekha2022",
        "tag": "2022 Reform + Mozhi 2",
        "description": (
            "Sulekha 2022 Malayalam font (derived from Sulekha.sfd): "
            "2022 script-reform edition using detached handle u and uu vowel "
            "signs while preserving all other Lipi 22 conjuncts, vocalic r, "
            "rakar, full Unicode 17.0 Malayalam coverage, and Mozhi 2 glyph "
            "extensions."
        ),
        "detach_r_and_ra": False,
    },
    "1971": {
        "stem": "Sulekha1971",
        "family": "Sulekha 1971",
        "ps_name": "Sulekha1971",
        "tag": "1971 Reform + Mozhi 2",
        "description": (
            "Sulekha 1971 Malayalam font (derived from Sulekha.sfd): "
            "1971 script-reform edition using detached u, uu, vocalic r, and "
            "rakar signs while preserving Lipi 22 conjuncts, full Unicode "
            "17.0 Malayalam coverage, and Mozhi 2 glyph extensions."
        ),
        "detach_r_and_ra": True,
    },
}

SCRIPTS_ALL_ML = (
    ("mlym", ("dflt",)),
    ("mlm2", ("dflt",)),
    ("MAL ", ("dflt",)),
    ("DFLT", ("dflt",)),
)


def remove_lookup_if_present(font, name):
    if name in font.gsub_lookups or name in font.gpos_lookups:
        font.removeLookup(name)


def filter_ligature_lookup(font, lookup_name, blocked_components):
    """Remove any Ligature entry in `lookup_name` containing a blocked glyph."""
    if lookup_name not in font.gsub_lookups:
        return
    subtables = set(font.getLookupSubtables(lookup_name))
    for glyph in font.glyphs():
        entries = list(glyph.getPosSub("*"))
        kept = []
        changed = False
        for entry in entries:
            if entry[0] in subtables and entry[1] == "Ligature":
                if any(comp in blocked_components for comp in entry[2:]):
                    changed = True
                    continue
            kept.append(entry)
        if changed:
            for st in subtables:
                glyph.removePosSub(st)
            for entry in kept:
                if entry[0] in subtables:
                    glyph.addPosSub(entry[0], entry[2:])


def transform_sfd(font, spec):
    """Apply in-memory lookup edits to transform Sulekha.sfd into a variant."""
    # 2022 & 1971: detach u-sign (u1) and uu-sign (u2) everywhere.
    remove_lookup_if_present(font, "akhn_la_signs")
    remove_lookup_if_present(font, "akhn_ra_signs")
    remove_lookup_if_present(font, "calt_u_guard")
    remove_lookup_if_present(font, "to_u_alt")
    remove_lookup_if_present(font, "blwm_u_marks")

    if spec["detach_r_and_ra"]:
        # 1971: also detach vocalic r-sign (r1) and wrapped rakar (C + virama + ra).
        remove_lookup_if_present(font, "psts_signs_ctx")
        remove_lookup_if_present(font, "psts_signs")
        remove_lookup_if_present(font, "akhn_ra_nosigns")
        remove_lookup_if_present(font, "pres_mlym")

        # Keep pref_ra producing r4 so downstream calt_t_old_ra, calt_subscripts
        # (ZWJ subscripts & chillu + virama + ra), calt_disc_signs, and
        # calt_consume_valid_zwnj keep their exact semantics (including flagging
        # spurious ZWNJ after plain rakar). Only at the very end convert every
        # remaining r4 into the tightly spaced detached r4.disc glyph.
        lk_name = "calt_all_r4_disc"
        st_name = "calt_all_r4_disc subtable"
        after = "calt_vis_joiners" if "calt_vis_joiners" in font.gsub_lookups else None
        font.addLookup(
            lk_name,
            "gsub_single",
            (),
            (("calt", SCRIPTS_ALL_ML),),
            after,
        )
        font.addLookupSubtable(lk_name, st_name)
        font["r4"].addPosSub(st_name, "r4.disc")

        # Drop the legacy -40 kern class for r4 since all emitted r4 are r4.disc.
        if "dist_lookup" in font.gpos_lookups:
            for st in list(font.getLookupSubtables("dist_lookup")):
                if font.isKerningClass(st):
                    font.removeLookupSubtable(st)
    else:
        # 2022: strip u1/u2 ligatures from psts_signs, retaining all 24 r1 ligatures.
        filter_ligature_lookup(font, "psts_signs", {"u1", "u2"})

    font.fontname = spec["ps_name"]
    font.familyname = spec["family"]
    font.fullname = spec["family"]


def update_name_table(tt, spec):
    """Rewrite family, full, PostScript, unique ID, version, and description."""
    name_table = tt["name"]
    orig_ver = name_table.getDebugName(5) or "Version 2.000"
    ver_prefix = orig_ver.split(";")[0].strip()
    ver_num = ver_prefix.replace("Version ", "").strip()

    replacements = {
        1: spec["family"],
        2: "Regular",
        3: f"{spec['family']} {ver_num}; {spec['tag']}",
        4: spec["family"],
        5: f"{ver_prefix}; {spec['tag']}",
        6: spec["ps_name"],
        10: spec["description"],
    }
    platforms = sorted({(r.platformID, r.platEncID, r.langID) for r in name_table.names})
    for nid, text in replacements.items():
        for pid, peid, lid in platforms:
            name_table.setName(text, nid, pid, peid, lid)


def prune_and_finalize(raw_ttf, out_ttf, out_woff2, spec, orig_modified):
    """Prune glyphs unreachable from cmap via remaining GSUB/glyf references."""
    tt = TTFont(raw_ttf)
    unicodes = list(tt.getBestCmap().keys())

    opts = Options()
    opts.layout_features = ["*"]
    opts.layout_scripts = ["*"]
    opts.layout_closure = True
    opts.glyph_names = True
    opts.notdef_glyph = True
    opts.notdef_outline = True
    opts.recommended_glyphs = True
    opts.name_IDs = ["*"]
    opts.name_legacy = True
    opts.name_languages = ["*"]
    opts.hinting = True
    opts.desubroutinize = False
    opts.recalc_bounds = False
    opts.recalc_timestamp = False
    opts.drop_tables = []
    opts.passthrough_tables = True
    opts.ignore_missing_glyphs = True

    subsetter = Subsetter(options=opts)
    subsetter.populate(unicodes=unicodes)
    subsetter.subset(tt)

    update_name_table(tt, spec)
    tt["head"].modified = orig_modified
    tt.save(out_ttf)

    tt.flavor = "woff2"
    tt.save(out_woff2)
    num_glyphs = len(tt.getGlyphOrder())
    num_cmap = len(tt.getBestCmap())
    tt.close()
    return num_glyphs, num_cmap


def main():
    if len(sys.argv) != 3:
        sys.stderr.write(f"Usage: {sys.argv[0]} <Sulekha.sfd> <out_fonts_dir>\n")
        sys.exit(2)

    sfd_path = os.path.abspath(sys.argv[1])
    out_dir = os.path.abspath(sys.argv[2])
    os.makedirs(out_dir, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="sulekha-variants-") as tmpdir:
        for key, spec in VARIANTS.items():
            raw_ttf = os.path.join(tmpdir, f"{spec['stem']}_raw.ttf")
            out_ttf = os.path.join(out_dir, f"{spec['stem']}.ttf")
            out_woff2 = os.path.join(out_dir, f"{spec['stem']}.woff2")

            font = fontforge.open(sfd_path)
            transform_sfd(font, spec)
            font.generate(raw_ttf, flags=("opentype", "round", "dummy-dsig"))
            font.close()

            base_tt = TTFont(raw_ttf)
            orig_modified = base_tt["head"].modified
            base_tt.close()

            ng, nc = prune_and_finalize(raw_ttf, out_ttf, out_woff2, spec, orig_modified)
            print(f"  -> {spec['family']} ({spec['stem']}.ttf/.woff2): {ng} glyphs, {nc} cmap entries")


if __name__ == "__main__":
    main()
