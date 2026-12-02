/*
 * Sulekha Dynamic Specimen & Verification Matrix Builder (UMD)
 *
 * Consumes a parsed SulekhaSFNT font object and constructs all 7 live datasets:
 *   1. Unicode 17.0 Malayalam block (U+0D00 to U+0D7F) + Legacy ZWJ chillus
 *   2. Non-Malayalam cmap entries
 *   3. Dynamically discovered Conjuncts & Ligatures (recursive mlm2 GSUB DAG)
 *   4. Complete 4-Way Consonant / Cluster + RA verification matrix
 *   5. Mozhi 2 extensions (live calt coverage: 26 l4.sub bases, L-stacks, ZWJ/ZWNJ)
 *   6. Live GPOS abvm / blwm / dist / kern showcase
 *   7. Complete 0..numGlyphs-1 glyph inventory audit (Mapped/Ligature/Sub/Mark/Component/Orphan)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./unicode_ml.js'));
  } else {
    root.SulekhaSpecimens = factory(root.SulekhaUnicode);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (U) {
  'use strict';

  var V = '\u0D4D';
  var RA = '\u0D30';
  var LA = '\u0D32';
  var ZWJ = '\u200D';
  var ZWNJ = '\u200C';

  var GDEF_LABELS = {
    0: 'Unclassified',
    1: 'Base',
    2: 'Ligature',
    3: 'Mark',
    4: 'Component'
  };

  function isMlConsonant(cp) {
    return cp >= 0x0D15 && cp <= 0x0D3A;
  }

  function isVowelSignLigTail(cp) {
    return cp === 0x0D41 || cp === 0x0D42 || cp === 0x0D43;
  }

  function seqHasAllCmap(seq, cpToGid) {
    var cps = U.toCodePoints(seq);
    for (var i = 0; i < cps.length; i++) {
      var cp = cps[i];
      if (!cpToGid.has(cp) && !U.isInvisibleControl(cp)) return false;
    }
    return true;
  }

  function compareMalayalamSeq(a, b) {
    var ca = U.toCodePoints(a);
    var cb = U.toCodePoints(b);
    var n = Math.min(ca.length, cb.length);
    for (var i = 0; i < n; i++) {
      if (ca[i] !== cb[i]) return ca[i] - cb[i];
    }
    return ca.length - cb.length;
  }

  function makeSvgMarkup(font, gid, opts) {
    opts = opts || {};
    var gl = font.glyf.getGlyph(gid);
    var upem = font.head.unitsPerEm || 1024;
    var asc = font.os2.usWinAscent || font.hhea.ascender || 840;
    var desc = font.os2.usWinDescent || Math.abs(font.hhea.descender) || 500;
    var aw = font.advanceWidths[gid] || 0;
    var bb = gl.bbox;
    var padX = Math.round(upem * 0.14);

    var minX = bb ? Math.min(0, bb.xMin) : 0;
    var maxX = bb ? Math.max(aw, bb.xMax, upem * 0.45) : Math.max(aw, upem * 0.55);
    var viewX = Math.floor(minX - padX);
    var viewW = Math.ceil((maxX - minX) + padX * 2);
    var viewY = -Math.ceil(asc + upem * 0.08);
    var viewH = Math.ceil(asc + desc + upem * 0.16);

    // For isolated combining marks, anchor around a clean vector dotted circle (since U+25CC is absent from cmap)
    var dottedCircle = '';
    if (opts.dottedCircle) {
      var cx = Math.round(upem * 0.28);
      var cy = -Math.round(upem * 0.25);
      var r = Math.round(upem * 0.23);
      if (bb && bb.xMax <= 40) {
        // Negative-X combining mark (like abvm or u1.alt): shift dotted circle over mark optical center
        cx = Math.round((bb.xMin + bb.xMax) / 2);
      } else if (bb && bb.xMin >= 0 && aw === 0) {
        cx = Math.round((bb.xMin + bb.xMax) / 2);
      } else if (bb && opts.cp && (opts.cp === 0x0D46 || opts.cp === 0x0D47 || opts.cp === 0x0D48)) {
        // Pre-base vowel signs sit to the LEFT of the dotted circle
        cx = Math.round(Math.max(aw, bb.xMax) + r * 0.9);
        maxX = Math.max(maxX, cx + r + padX);
        viewW = Math.ceil((maxX - minX) + padX * 2);
      } else if (bb && opts.cp && (opts.cp === 0x0D3E || opts.cp === 0x0D3F || opts.cp === 0x0D40 || opts.cp === 0x0D41 || opts.cp === 0x0D42 || opts.cp === 0x0D43 || opts.cp === 0x0D44 || opts.cp === 0x0D4D || opts.cp === 0x0D57 || opts.cp === 0x0D02 || opts.cp === 0x0D03)) {
        // Post-base / right-side marks sit to the RIGHT of the dotted circle
        cx = Math.round(minX - r * 0.95);
        minX = Math.min(minX, cx - r - padX * 0.4);
        viewX = Math.floor(minX - padX * 0.5);
        viewW = Math.ceil((maxX - minX) + padX * 1.5);
      } else if (bb && opts.cp && (opts.cp === 0x0D4A || opts.cp === 0x0D4B || opts.cp === 0x0D4C)) {
        // Two-part split vowel signs surround the dotted circle
        cx = Math.round((bb.xMin + bb.xMax) / 2);
      }
      dottedCircle = '<circle class="svg-dotted-circle" cx="' + cx + '" cy="' + cy + '" r="' + r + '"/>';
    }

    var guides = '';
    if (opts.guides) {
      var x1 = viewX;
      var x2 = viewX + viewW;
      guides =
        '<g class="svg-guides">' +
        '<line class="g-asc" x1="' + x1 + '" y1="' + (-asc) + '" x2="' + x2 + '" y2="' + (-asc) + '"/>' +
        '<line class="g-base" x1="' + x1 + '" y1="0" x2="' + x2 + '" y2="0"/>' +
        '<line class="g-desc" x1="' + x1 + '" y1="' + desc + '" x2="' + x2 + '" y2="' + desc + '"/>' +
        '<line class="g-lsb" x1="0" y1="' + viewY + '" x2="0" y2="' + (viewY + viewH) + '"/>' +
        '<line class="g-aw" x1="' + aw + '" y1="' + viewY + '" x2="' + aw + '" y2="' + (viewY + viewH) + '"/>' +
        '</g>';
    }

    var pathEl = gl.svgPath
      ? '<path class="svg-glyph-path" d="' + gl.svgPath + '"/>'
      : '';

    return (
      '<svg class="glyph-svg" viewBox="' + viewX + ' ' + viewY + ' ' + viewW + ' ' + viewH +
      '" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      guides + dottedCircle + pathEl + '</svg>'
    );
  }

  function build(font) {
    var cpToGid = font.cmap.cpToGid;
    var gidToCps = font.cmap.gidToCps;
    var gidToName = font.post.gidToName;
    var analysis = font.analysis;

    // ------------------------------------------------------------------
    // 1. Unicode 17.0 Malayalam Block (118 code points) + Legacy ZWJ Chillus
    // ------------------------------------------------------------------
    var mlPresentCount = 0;
    var mlByGroup = Object.create(null);
    var mappedConsonants = [];

    for (var i = 0; i < U.MALAYALAM_LIST.length; i++) {
      var entry = U.MALAYALAM_LIST[i];
      var gid = cpToGid.get(entry.cp);
      var present = gid !== undefined;
      if (present) mlPresentCount++;

      // Host preview example for combining marks inside the click-popover
      var hostExample = null;
      if (entry.isCombining) {
        if (entry.cp === 0x0D4E) hostExample = '\u0D2D\u0D3E\u0D4E\u0D2F\u0D4D\u0D2F'; // ഭാൎയ്യ
        else hostExample = '\u0D15' + entry.char;
      }

      var item = {
        id: 'ml-' + U.hex4(entry.cp),
        seq: entry.char,
        char: entry.char,
        cp: entry.cp,
        hex: U.hex4(entry.cp),
        shortName: entry.shortName,
        fullName: entry.fullName,
        group: entry.group,
        category: entry.category,
        gid: present ? gid : 0,
        glyphName: present ? gidToName[gid] : '.notdef',
        present: present,
        isCombining: entry.isCombining,
        isInvisible: entry.isInvisible,
        hostExample: hostExample,
        feature: 'cmap'
      };
      (mlByGroup[entry.group] || (mlByGroup[entry.group] = [])).push(item);
      if (present && entry.group === 'consonants') mappedConsonants.push(item);
    }

    var malayalamGroups = U.MALAYALAM_GROUPS.map(function (g) {
      var items = mlByGroup[g.id] || [];
      var hit = items.filter(function (x) { return x.present; }).length;
      return {
        id: g.id,
        title: g.title,
        subtitle: g.subtitle,
        presentCount: hit,
        totalCount: items.length,
        items: items
      };
    });

    var legacyChillus = analysis.legacyChillus.slice().sort(function (a, b) {
      return compareMalayalamSeq(a.seq, b.seq);
    }).map(function (lc) {
      return {
        id: 'lchillu-' + lc.gid + '-' + U.formatHexSeq(lc.seq).replace(/\s+/g, '_'),
        seq: lc.seq,
        atomicSeq: lc.atomicSeq,
        gid: lc.gid,
        glyphName: lc.glyphName,
        feature: lc.feature,
        lookupIndex: lc.lookupIndex,
        present: seqHasAllCmap(lc.seq, cpToGid)
      };
    });

    // ------------------------------------------------------------------
    // 2. Non-Malayalam cmap entries
    // ------------------------------------------------------------------
    var nonMlBuckets = {
      latin: { id: 'latin', title: 'Latin Letters', items: [] },
      digits: { id: 'digits', title: 'ASCII Digits', items: [] },
      currency_ctrl: { id: 'currency_ctrl', title: 'Currency & Format Controls', items: [] },
      punct: { id: 'punct', title: 'Punctuation & Symbols', items: [] }
    };
    var sortedNonMlCps = [];
    cpToGid.forEach(function (_gid, cp) {
      if (cp < 0x0D00 || cp > 0x0D7F) sortedNonMlCps.push(cp);
    });
    sortedNonMlCps.sort(function (a, b) { return a - b; });

    for (var ni = 0; ni < sortedNonMlCps.length; ni++) {
      var ncp = sortedNonMlCps[ni];
      var ngid = cpToGid.get(ncp);
      var ninfo = U.getInfo(ncp);
      var bucketKey = nonMlBuckets[ninfo.group] ? ninfo.group : 'punct';
      nonMlBuckets[bucketKey].items.push({
        id: 'nonml-' + U.hex4(ncp),
        seq: ninfo.char,
        cp: ncp,
        hex: U.hex4(ncp),
        shortName: ninfo.shortName,
        fullName: ninfo.fullName,
        gid: ngid,
        glyphName: gidToName[ngid],
        present: true,
        isCombining: false,
        isInvisible: ninfo.isInvisible,
        feature: 'cmap'
      });
    }
    var nonMalayalamGroups = [
      nonMlBuckets.latin,
      nonMlBuckets.digits,
      nonMlBuckets.currency_ctrl,
      nonMlBuckets.punct
    ].filter(function (b) { return b.items.length > 0; });

    // ------------------------------------------------------------------
    // 3. Dynamically discovered Conjuncts & Ligatures (mlm2 GSUB DAG)
    // ------------------------------------------------------------------
    var ligBuckets = {
      doubles: [],
      conjuncts: [],
      laLigatures: [],
      raLigatures: [],
      vowelU: [],
      vowelUU: [],
      vowelR: [],
      other: []
    };

    var ligSeqSet = new Set();
    var ligSeqToRec = new Map();
    var baseLigatedConjuncts = []; // single-glyph conjuncts without trailing vowel signs or +RA

    var sortedLigs = analysis.ligatures.slice().sort(function (a, b) {
      return compareMalayalamSeq(a.seq, b.seq);
    });

    for (var li = 0; li < sortedLigs.length; li++) {
      var lr = sortedLigs[li];
      var cps = U.toCodePoints(lr.seq);
      ligSeqSet.add(lr.seq);
      ligSeqToRec.set(lr.seq, lr);

      var rec = {
        id: 'lig-' + lr.gid,
        seq: lr.seq,
        gid: lr.gid,
        glyphName: lr.glyphName,
        feature: lr.feature,
        lookupIndex: lr.lookupIndex,
        present: seqHasAllCmap(lr.seq, cpToGid)
      };

      var lastCp = cps[cps.length - 1];
      var prevCp = cps.length >= 2 ? cps[cps.length - 2] : 0;

      if (lastCp === 0x0D41) {
        ligBuckets.vowelU.push(rec);
      } else if (lastCp === 0x0D42) {
        ligBuckets.vowelUU.push(rec);
      } else if (lastCp === 0x0D43) {
        ligBuckets.vowelR.push(rec);
      } else if (cps.length === 2 && cps[0] === 0x0D4D) {
        // Standalone pref/pstf signs (r4, y2, v2)
        ligBuckets.other.push(rec);
      } else if (prevCp === 0x0D4D && lastCp === 0x0D30) {
        // Wrapped *r3 ligature
        ligBuckets.raLigatures.push(rec);
      } else if (prevCp === 0x0D4D && lastCp === 0x0D32 && !(cps.length === 3 && cps[0] === 0x0D32)) {
        // Consonant + virama + LA ligature (excluding double ല്ല)
        ligBuckets.laLigatures.push(rec);
        baseLigatedConjuncts.push(rec);
      } else if (cps.length === 3 && cps[1] === 0x0D4D && cps[0] === cps[2] && isMlConsonant(cps[0])) {
        ligBuckets.doubles.push(rec);
        baseLigatedConjuncts.push(rec);
      } else if (cps.length >= 3 && cps.indexOf(0x0D4D) !== -1 && !isVowelSignLigTail(lastCp)) {
        ligBuckets.conjuncts.push(rec);
        baseLigatedConjuncts.push(rec);
      } else {
        ligBuckets.other.push(rec);
      }
    }

    var conjunctSections = [
      { id: 'doubles', title: 'Double Consonants', subtitle: 'Geminate conjuncts (C + ◌് + C) extracted live from GSUB akhn', items: ligBuckets.doubles },
      { id: 'conjuncts', title: '2- & 3-Consonant Conjuncts', subtitle: 'Lipi 22 and Mozhi 2 ligated clusters (including ഴ്വ, all 8 ല stacks, ഗ്ദ്ധ, and ൻ്റ)', items: ligBuckets.conjuncts },
      { id: 'la_ligs', title: 'Consonant + ല (◌്ല) Ligatures', subtitle: 'Below-base ല conjuncts extracted live from GSUB akhn', items: ligBuckets.laLigatures },
      { id: 'ra_ligs', title: 'Wrapped Consonant / Conjunct + ര (◌്ര) Ligatures', subtitle: 'Single-glyph enclosed ◌്ര forms extracted live from GSUB akhn', items: ligBuckets.raLigatures },
      { id: 'vowel_u', title: 'Traditional ◌ു [U+0D41] Ligatures', subtitle: 'Preserved traditional -u forms discovered from akhn and psts', items: ligBuckets.vowelU },
      { id: 'vowel_uu', title: 'Traditional ◌ൂ [U+0D42] Ligatures', subtitle: 'Preserved traditional -uu forms discovered from akhn and psts', items: ligBuckets.vowelUU },
      { id: 'vowel_r', title: 'Vocalic ◌ൃ [U+0D43] Ligatures', subtitle: 'Vocalic-r ligatures discovered from psts', items: ligBuckets.vowelR }
    ];
    if (ligBuckets.other.length > 0) {
      conjunctSections.push({
        id: 'other_ligs',
        title: 'Pre-Base & Post-Base Sign Ligatures',
        subtitle: 'pref / pstf / psts sign ligatures (◌്ര, ◌്യ, ◌്വ, ◌്യു, ◌്യൂ)',
        items: ligBuckets.other
      });
    }

    // ------------------------------------------------------------------
    // 4. Complete 4-Way Consonant & Cluster + RA Verification Matrix
    // ------------------------------------------------------------------
    function makeFourWayRow(label, baseSeq, kind, note, isChillu) {
      var w1Seq = isChillu ? (baseSeq + RA) : (baseSeq + V + RA);
      var w2Seq = baseSeq + ZWJ + V + RA;
      var w3Seq = baseSeq + ZWNJ + V + RA;
      var w4Seq = baseSeq + V + ZWNJ + RA;
      var w1Lig = ligSeqToRec.get(w1Seq);
      var w1Badge = isChillu ? 'chillu + ra' : (w1Lig ? 'wrapped' : (kind === 'ligated' ? 'tight r4' : 'reordered'));
      return {
        label: label,
        baseSeq: baseSeq,
        kind: kind,
        note: note || '',
        w1Badge: w1Badge,
        cells: [
          { way: 1, title: isChillu ? 'Chillu + ര' : 'Connected / Wrapped', seq: w1Seq, gid: w1Lig ? w1Lig.gid : null, glyphName: w1Lig ? w1Lig.glyphName : '', feature: w1Lig ? w1Lig.feature : 'pref', present: seqHasAllCmap(w1Seq, cpToGid) },
          { way: 2, title: 'ZWJ Subscript ര', seq: w2Seq, gid: null, glyphName: 'r3.sub', feature: 'calt + blwm', present: seqHasAllCmap(w2Seq, cpToGid) },
          { way: 3, title: 'ZWNJ Disconnected ◌്ര', seq: w3Seq, gid: null, glyphName: 'r4.disc', feature: 'calt', present: seqHasAllCmap(w3Seq, cpToGid) },
          { way: 4, title: 'Explicit ◌് + ര', seq: w4Seq, gid: null, glyphName: 'xx + r3', feature: 'ZWNJ', present: seqHasAllCmap(w4Seq, cpToGid) }
        ]
      };
    }

    var fourWayConsonants = mappedConsonants.map(function (c) {
      return makeFourWayRow(c.char + ' ' + c.shortName, c.char, 'consonant', '', false);
    });

    // Deduplicate ligated conjuncts by baseSeq (preserve sorted order)
    var seenBaseConj = new Set();
    var fourWayConjuncts = [];
    baseLigatedConjuncts.slice().sort(function (a, b) {
      return compareMalayalamSeq(a.seq, b.seq);
    }).forEach(function (c) {
      if (seenBaseConj.has(c.seq)) return;
      seenBaseConj.add(c.seq);
      fourWayConjuncts.push(makeFourWayRow(c.seq, c.seq, 'ligated', c.glyphName, false));
    });

    var specialClusterSpecs = [
      { label: 'സ്ക', seq: 'സ്ക', kind: 'unligated', note: 'Unligated 2-cons cluster' },
      { label: 'സ്റ്റ', seq: 'സ്റ്റ', kind: 'unligated', note: 'Unligated + double conjunct' },
      { label: 'സ്പ', seq: 'സ്പ', kind: 'unligated', note: 'Unligated 2-cons cluster' },
      { label: 'സ്ത', seq: 'സ്ത', kind: 'unligated', note: 'Unligated 2-cons cluster' },
      { label: 'ക്ഷ്മ', seq: 'ക്ഷ്മ', kind: 'unligated', note: 'Ligated + unligated cluster' },
      { label: 'ക്വ', seq: 'ക്വ', kind: 'post_sign', note: 'Post-base ◌്വ (v2) cluster' },
      { label: 'ക്യ', seq: 'ക്യ', kind: 'post_sign', note: 'Post-base ◌്യ (y2) cluster' },
      { label: 'ക്വ്യ', seq: 'ക്വ്യ', kind: 'post_sign', note: 'Double post-base ◌്വ + ◌്യ' },
      { label: 'ക്ത്യ', seq: 'ക്ത്യ', kind: 'post_sign', note: 'Ligated conjunct + ◌്യ' },
      { label: 'ക്ല്യ', seq: 'ക്ല്യ', kind: 'post_sign', note: 'Ligated ◌്ല + ◌്യ' },
      { label: 'റ‍റ', seq: '\u0D31\u200D\u0D31', kind: 'old_rra', note: 'Horizontal റ + ZWJ + റ' },
      { label: 'ൻ', seq: '\u0D7B', kind: 'chillu', note: 'Chillu N', isChillu: true },
      { label: 'ൽ', seq: '\u0D7D', kind: 'chillu', note: 'Chillu L', isChillu: true },
      { label: 'ർ', seq: '\u0D7C', kind: 'chillu', note: 'Chillu RR', isChillu: true },
      { label: 'ൾ', seq: '\u0D7E', kind: 'chillu', note: 'Chillu LL', isChillu: true },
      { label: 'ൺ', seq: '\u0D7A', kind: 'chillu', note: 'Chillu NN', isChillu: true }
    ];
    var fourWaySpecials = specialClusterSpecs.map(function (s) {
      return makeFourWayRow(s.label, s.seq, s.kind, s.note, !!s.isChillu);
    });

    // Horizontal RRA + ZWJ + RRA + RA with vowel signs
    var rhrhVowels = [
      { label: 'Bare ◌്ര', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30' },
      { label: '+ ◌െ (e)', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D46' },
      { label: '+ ◌േ (ee)', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D47' },
      { label: '+ ◌ൊ (o)', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D4A' },
      { label: '+ ◌ോ (oo)', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D4B' },
      { label: '+ ◌ൈ (ai)', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D48' },
      { label: '+ ◌ു (u)', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D41' },
      { label: '+ ◌ൂ (uu)', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D42' },
      { label: 'ZWJ sub + ◌െ', seq: '\u0D31\u200D\u0D31\u200D\u0D4D\u0D30\u0D46' },
      { label: 'ZWNJ disc + ◌െ', seq: '\u0D31\u200D\u0D31\u200C\u0D4D\u0D30\u0D46' }
    ].map(function (r) {
      return { label: r.label, seq: r.seq, feature: 'calt_t_old_ra', present: seqHasAllCmap(r.seq, cpToGid) };
    });

    // ------------------------------------------------------------------
    // 5. Mozhi 2 Extensions (Live-Coverage Driven)
    // ------------------------------------------------------------------
    // 5a. Auto-discover LA vertical stacks (LA + VIRAMA + C where C != LA) from ligatures
    var laStackPairs = [];
    ligBuckets.conjuncts.forEach(function (c) {
      var cps = U.toCodePoints(c.seq);
      if (cps.length === 3 && cps[0] === 0x0D32 && cps[1] === 0x0D4D && cps[2] !== 0x0D32) {
        var c2 = String.fromCodePoint(cps[2]);
        laStackPairs.push({
          label: 'ല + ' + c2,
          vertical: { seq: c.seq, title: 'Vertical stack (default)', gid: c.gid, glyphName: c.glyphName, feature: 'akhn', present: true },
          horizontal: { seq: LA + V + ZWNJ + c2, title: 'Horizontal (ZWNJ)', gid: null, glyphName: 'l3 + xx + ' + U.shortName(cps[2]), feature: 'ZWNJ', present: true }
        });
      }
    });

    // 5b. Live NON_PLAIN_LA_BASE (l4.sub) vs PLAIN_LA_BASE (l3.sub) extracted straight from calt coverage!
    var nonPlainLaSet = new Set(analysis.caltMeta.nonPlainLaBaseGids);
    var l4SubBases = [];
    var l3SubBases = [];
    mappedConsonants.forEach(function (c) {
      var seq = c.char + ZWJ + V + LA;
      var rec = {
        label: c.char + ' ' + c.shortName,
        seq: seq,
        baseGid: c.gid,
        present: seqHasAllCmap(seq, cpToGid)
      };
      if (nonPlainLaSet.has(c.gid)) {
        rec.feature = 'calt (l4.sub)';
        l4SubBases.push(rec);
      } else {
        rec.feature = 'calt (l3.sub)';
        l3SubBases.push(rec);
      }
    });

    // 5c. Subscript stacking, vowel hoisting, 3-level mkmk, ZWNJ disconnected & standalone
    var zwjSubscriptCases = [
      { label: 'ഴ vertical vs. connected വ', seq: '\u0D34\u0D4D\u0D35', altSeq: '\u0D34\u200D\u0D4D\u0D35', note: 'ഴ്വ (akhn) vs. ഴ‍്വ (ZWJ post-base ◌്വ)' },
      { label: 'General subscript ത + പ', seq: '\u0D24\u200D\u0D4D\u0D2A', note: 'blwm full untransformed പ.sub' },
      { label: 'Conjunct host പ്പ + പ', seq: '\u0D2A\u0D4D\u0D2A\u200D\u0D4D\u0D2A', note: 'Conjunct host with പ.sub' },
      { label: 'Chillu host ൽ + മ', seq: '\u0D7D\u200D\u0D4D\u0D2E', note: 'Chillu L with മ.sub' },
      { label: 'Chillu host ൻ + സ', seq: '\u0D7B\u200D\u0D4D\u0D38', note: 'Chillu N with സ.sub' },
      { label: 'Pre-base vowel hoist (◌െ)', seq: '\u0D24\u200D\u0D4D\u0D2A\u0D46', note: '◌െ hoists before host ത' },
      { label: 'Two-part vowel hoist (◌ൊ)', seq: '\u0D24\u200D\u0D4D\u0D2A\u0D4A', note: '◌െ hoists before host, ◌ാ follows' },
      { label: '3-level mkmk (ക + ര + യ)', seq: '\u0D15\u200D\u0D4D\u0D30\u200D\u0D4D\u0D2F', note: 'r3.sub + y1.sub stacked via mkmk' },
      { label: '3-level mkmk (ക + പ + ര)', seq: '\u0D15\u200D\u0D4D\u0D2A\u200D\u0D4D\u0D30', note: 'p1.sub + r3.sub across pref reorder' },
      { label: '3-level mkmk (ക + ല + ര)', seq: '\u0D15\u200D\u0D4D\u0D32\u200D\u0D4D\u0D30', note: 'l3.sub + r3.sub stacked via mkmk' },
      { label: '3-level mkmk (ള + ◌്ല + ര)', seq: '\u0D33\u200D\u0D4D\u0D32\u200D\u0D4D\u0D30', note: 'l4.sub + r3.sub stacked via mkmk' }
    ].map(function (x) {
      x.present = seqHasAllCmap(x.seq, cpToGid);
      x.feature = 'calt + blwm / mkmk';
      return x;
    });

    var disconnectedCases = [
      { label: 'ക + ZWNJ + ◌്ര', seq: '\u0D15\u200C\u0D4D\u0D30', note: 'Disconnected r4.disc' },
      { label: 'ന + ZWNJ + ◌്ര', seq: '\u0D28\u200C\u0D4D\u0D30', note: 'Disconnected r4.disc' },
      { label: 'ൻ + ZWNJ + ◌്ര', seq: '\u0D7B\u200C\u0D4D\u0D30', note: 'Chillu + disconnected r4.disc' },
      { label: 'ക + ZWNJ + ◌ു', seq: '\u0D15\u200C\u0D41', note: 'Disconnected ◌ു (skips u1.alt)' },
      { label: 'ക + ZWNJ + ◌ൂ', seq: '\u0D15\u200C\u0D42', note: 'Disconnected ◌ൂ (skips u2.alt)' },
      { label: 'ക + ZWNJ + ◌ൃ', seq: '\u0D15\u200C\u0D43', note: 'Disconnected ◌ൃ' },
      { label: 'ക + ZWNJ + ◌ൄ', seq: '\u0D15\u200C\u0D44', note: 'Disconnected ◌ൄ' },
      { label: 'ക + ZWNJ + ◌്യ', seq: '\u0D15\u200C\u0D4D\u0D2F', note: 'Disconnected y2.disc' },
      { label: 'ക + ZWNJ + ◌്വ', seq: '\u0D15\u200C\u0D4D\u0D35', note: 'Disconnected v2.disc' },
      { label: 'ത + ZWNJ + ◌്ല', seq: '\u0D24\u200C\u0D4D\u0D32', note: 'Disconnected l4' },
      { label: 'ൻ + ZWNJ + ◌്ല', seq: '\u0D7B\u200C\u0D4D\u0D32', note: 'Chillu + disconnected l4' }
    ].map(function (x) {
      x.present = seqHasAllCmap(x.seq, cpToGid);
      x.feature = 'calt_disc_signs';
      return x;
    });

    var standaloneCases = [
      { label: 'Standalone ◌്ര', seq: '\u0D4D\u0D30', note: 'Bare VIRAMA + RA -> r4' },
      { label: 'Standalone ◌്യ', seq: '\u0D4D\u0D2F', note: 'Bare VIRAMA + YA -> y2' },
      { label: 'Standalone ◌്വ', seq: '\u0D4D\u0D35', note: 'Bare VIRAMA + VA -> v2' },
      { label: 'Standalone ◌്ല', seq: '\u0D4D\u0D32', note: 'Bare VIRAMA + LA -> l4' },
      { label: 'ZWJ + ◌്ര', seq: '\u200D\u0D4D\u0D30', note: 'ZWJ + VIRAMA + RA -> r4' },
      { label: 'ZWJ + ◌്ല', seq: '\u200D\u0D4D\u0D32', note: 'ZWJ + VIRAMA + LA -> l4' }
    ].map(function (x) {
      x.present = seqHasAllCmap(x.seq, cpToGid);
      x.feature = 'calt_standalone';
      return x;
    });

    // ------------------------------------------------------------------
    // 6. Live GPOS abvm / blwm / dist / kern Showcase
    // ------------------------------------------------------------------
    var abvmExamples = [];
    analysis.gposMeta.abvmMarks.forEach(function (mgid) {
      var mSeq = analysis.gidToSeq.get(mgid);
      if (!mSeq) return;
      var mcp = U.toCodePoints(mSeq)[0];
      var info = U.getInfo(mcp);
      var samples = mcp === 0x0D4E
        ? ['\u0D2D\u0D3E\u0D4E\u0D2F\u0D4D\u0D2F', '\u0D38\u0D42\u0D4E\u0D2F\u0D4D\u0D2F\u0D7B', '\u0D15\u0D4E\u0D2E\u0D4D\u0D2E\u0D02']
        : ['\u0D15' + mSeq, '\u0D15\u0D4D\u0D37' + mSeq, '\u0D05' + mSeq];
      abvmExamples.push({
        markGid: mgid,
        markName: gidToName[mgid],
        shortName: info.shortName,
        hex: U.hex4(mcp),
        samples: samples.map(function (s) {
          return { seq: s, feature: 'GPOS abvm', present: seqHasAllCmap(s, cpToGid) };
        })
      });
    });

    var blwmUAltExamples = analysis.caltMeta.uBaseGids.map(function (bgid) {
      var bSeq = analysis.gidToSeq.get(bgid);
      if (!bSeq) return null;
      return {
        label: bSeq,
        uSeq: bSeq + '\u0D41',
        uuSeq: bSeq + '\u0D42',
        discUSeq: bSeq + ZWNJ + '\u0D41',
        feature: 'calt + GPOS blwm'
      };
    }).filter(Boolean);

    var gposPairs = [];
    analysis.gposMeta.distPairs.forEach(function (p) {
      var s1 = analysis.gidToSeq.get(p.first);
      var s2 = analysis.gidToSeq.get(p.second);
      var g1 = gidToName[p.first], g2 = gidToName[p.second];
      var delta = p.xAdv1 || p.xOff2 || p.xAdv2;
      var seq = (s1 && s2) ? (s1 + s2) : null;
      // Special readable sequence for r4 + @ALL_HOSTS tight dist rule
      if (g1 === 'r4') seq = '\u0D7B\u0D4D\u0D31\u0D4D\u0D30'; // ൻ്റ്ര
      if (seq && seqHasAllCmap(seq, cpToGid)) {
        gposPairs.push({
          feature: 'dist',
          pairLabel: p.isClassRule ? (g1 + ' + @ALL_HOSTS (' + p.secondCount + ')') : (g1 + ' + ' + g2),
          delta: delta,
          seq: seq,
          present: true
        });
      }
    });
    analysis.gposMeta.kernPairs.slice(0, 18).forEach(function (p) {
      var s1 = analysis.gidToSeq.get(p.first);
      var s2 = analysis.gidToSeq.get(p.second);
      if (s1 && s2 && seqHasAllCmap(s1 + s2, cpToGid)) {
        gposPairs.push({
          feature: 'kern',
          pairLabel: gidToName[p.first] + ' + ' + gidToName[p.second],
          delta: p.value,
          seq: s1 + s2,
          present: true
        });
      }
    });

    // ------------------------------------------------------------------
    // 7. Complete 0..numGlyphs-1 Glyph Inventory Audit (All 813 Glyphs)
    // ------------------------------------------------------------------
    var glyphRoleCounts = {
      all: font.numGlyphs,
      mapped: 0,
      ligature: 0,
      sub_alt_disc: 0,
      mark: 0,
      component: 0,
      orphan: 0
    };
    var allGlyphs = [];

    for (var gid = 0; gid < font.numGlyphs; gid++) {
      var gn = gidToName[gid] || ('gid' + gid);
      var gdef = font.gdefClass[gid] || 0;
      var cps = gidToCps.get(gid) || [];
      var lig = analysis.ligatureByGid.get(gid) || null;
      var inGsub = analysis.allGsubOutputGids.has(gid);
      var inComp = analysis.referencedAsComponent.has(gid);
      var gl = font.glyf.getGlyph(gid);

      var role = 'orphan';
      var seq = null;
      var provenance = '';

      if (gid === 0 || gn === '.notdef' || gn === '.null' || gn === 'nonmarkingreturn') {
        role = 'component';
        provenance = 'Required SFNT system glyph';
      } else if (cps.length > 0) {
        role = 'mapped';
        seq = String.fromCodePoint(cps[0]);
        provenance = 'cmap (' + cps.map(function (c) { return 'U+' + U.hex4(c); }).join(', ') + ')';
      } else if (lig) {
        role = 'ligature';
        seq = lig.seq;
        provenance = 'GSUB ' + lig.feature + ' (lookup #' + lig.lookupIndex + ')';
      } else if (inGsub) {
        if (gdef === 3 && !gn.endsWith('.sub') && !gn.endsWith('.alt')) {
          role = 'mark';
          provenance = 'GSUB mark target (zero-width helper)';
        } else {
          role = 'sub_alt_disc';
          seq = analysis.caltMeta.subMarkExampleSeq.get(gid) || analysis.caltMeta.caltTargetSeq.get(gid) || null;
          provenance = gn.endsWith('.sub')
            ? 'calt + blwm/mkmk subscript mark'
            : (gn.endsWith('.disc') ? 'calt ZWNJ disconnected sign' : 'GSUB calt / alternate target');
        }
      } else if (gdef === 4 || inComp) {
        role = 'component';
        provenance = inComp ? 'Composite outline component (glyf)' : 'GDEF Component glyph';
      } else {
        role = 'orphan';
        provenance = 'Unreferenced by cmap, GSUB, or composites';
      }

      glyphRoleCounts[role]++;
      allGlyphs.push({
        gid: gid,
        glyphName: gn,
        gdefClass: gdef,
        gdefLabel: GDEF_LABELS[gdef] || 'Unclassified',
        role: role,
        cps: cps,
        seq: seq,
        provenance: provenance,
        advanceWidth: font.advanceWidths[gid],
        lsb: font.lsbs[gid],
        bbox: gl.bbox,
        isComposite: gl.isComposite,
        svgPath: gl.svgPath
      });
    }

    // ------------------------------------------------------------------
    // Sandbox & Waterfall Presets
    // ------------------------------------------------------------------
    var sandboxPresets = [
      {
        id: 'literary',
        label: 'Literary Sample',
        text: 'മലയാളഭാഷയുടെ ഭംഗിയും വ്യക്തതയും സുലേഖയിൽ തെളിഞ്ഞുകാണാം. അക്ഷരങ്ങളുടെ ഒഴുക്കും കൂട്ടക്ഷരങ്ങളുടെ മിഴിവും വായനയെ ആനന്ദകരമാക്കുന്നു.'
      },
      {
        id: 'fourway',
        label: '4-Way ര Showcase',
        text: 'ക്ര ക‍്ര ക‌്ര ക്‌ര · ന്ര ന‍്ര ന‌്ര ന്‌ര · ക്ഷ്ര ക്ഷ‍്ര ക്ഷ‌്ര ക്ഷ്‌ര · ൻ്റ്ര ൻ്റ‍്ര ൻ്റ‌്ര ൻ്റ്‌ര · ക്ല്ര ക്ല‍്ര ക്ല‌്ര ക്ല്‌ര · റ‍റ്ര റ‍റ‍്ര റ‍റ‌്ര റ‍റ്‌ര'
      },
      {
        id: 'mozhi2',
        label: 'Mozhi 2 Extensions',
        text: 'ഴ്വ ഴ‍്വ · ല്ക ല്‌ക ല്മ ല്‌മ · ള‍്ല ര‍്ല ണ‍്ല ന‍്ല · ത‍്പ ത‍്പെ ത‍്പൊ പ്പ‍്പ ൽ‍്മ ൻ‍്സ · ക‍്ര‍്യ ക‍്പ‍്ര ള‍്ല‍്ര · ക‌ു ക‌ൂ ക‌ൃ ക‌്യ ക‌്വ · ഛ്രു ഛ്രൂ ന്രു ന്രൂ ക്ക്രു'
      },
      {
        id: 'unicode17',
        label: 'Unicode 17.0 & Archaic',
        text: 'ഩ ഺ ഽ ഄ ഌ ൠ ൡ ൟ ൔ ൕ ൖ ഭാൎയ്യ സൂൎയ്യൻ · ൦ ൧ ൨ ൩ ൪ ൫ ൬ ൭ ൮ ൯ ൰ ൱ ൲ · ൳ ൴ ൵ ൶ ൷ ൸ ൘ ൙ ൚ ൛ ൜ ൝ ൞ · ₹ ₨'
      },
      {
        id: 'lipi22',
        label: 'Lipi 22 Conjuncts',
        text: 'ക്ക ങ്ങ ച്ച ച്ഛ ജ്ജ ജ്ഞ ഞ്ച ഞ്ഞ ട്ട ണ്ട ണ്ണ ത്ത ദ്ദ ദ്ധ ന്ന ന്ത ന്ദ ന്ധ ന്മ പ്പ മ്പ മ്മ യ്യ ല്ല വ്വ ശ്ശ സ്സ ഹ്മ ള്ള റ്റ ൻ്റ ക്ഷ ക്ത ഗ്ദ്ധ'
      }
    ];

    return {
      summary: {
        family: font.names.fontFamily || 'Sulekha',
        version: font.names.version || font.head.fontRevision,
        modified: font.head.modified,
        sha256: font.sha256,
        shortHash: font.sha256.slice(0, 8),
        byteLength: font.byteLength,
        unitsPerEm: font.head.unitsPerEm,
        numGlyphs: font.numGlyphs,
        cmapCount: cpToGid.size,
        mlPresent: mlPresentCount,
        mlTotal: U.MALAYALAM_LIST.length,
        ligatureCount: analysis.ligatures.length,
        legacyChilluCount: legacyChillus.length,
        gsubLookups: font.gsub ? font.gsub.lookups.length : 0,
        gposLookups: font.gpos ? font.gpos.lookups.length : 0,
        nonPlainLaCount: l4SubBases.length,
        orphanCount: glyphRoleCounts.orphan
      },
      malayalamGroups: malayalamGroups,
      legacyChillus: legacyChillus,
      nonMalayalamGroups: nonMalayalamGroups,
      conjunctSections: conjunctSections,
      fourWay: {
        consonants: fourWayConsonants,
        conjuncts: fourWayConjuncts,
        specials: fourWaySpecials,
        rhrhVowels: rhrhVowels
      },
      mozhi2: {
        laStackPairs: laStackPairs,
        l4SubBases: l4SubBases,
        l3SubBases: l3SubBases,
        zwjSubscripts: zwjSubscriptCases,
        disconnected: disconnectedCases,
        standalone: standaloneCases,
        hostChoices: mappedConsonants.map(function (c) { return { label: c.char + ' (' + c.shortName + ')', seq: c.char }; }).concat([
          { label: 'ൻ (CHILLU N)', seq: '\u0D7B' },
          { label: 'ൽ (CHILLU L)', seq: '\u0D7D' },
          { label: 'ക്ഷ (KSHA)', seq: '\u0D15\u0D4D\u0D37' },
          { label: 'പ്പ (PPA)', seq: '\u0D2A\u0D4D\u0D2A' },
          { label: 'ണ്ട (NNTTA)', seq: '\u0D23\u0D4D\u0D1F' }
        ]),
        subChoices: mappedConsonants.map(function (c) { return { label: c.char + ' (' + c.shortName + ')', seq: c.char }; })
      },
      gposShowcase: {
        abvmExamples: abvmExamples,
        blwmUAltExamples: blwmUAltExamples,
        pairs: gposPairs
      },
      allGlyphs: allGlyphs,
      glyphRoleCounts: glyphRoleCounts,
      sandboxPresets: sandboxPresets,
      makeSvgMarkup: function (gid, opts) { return makeSvgMarkup(font, gid, opts); }
    };
  }

  return {
    build: build,
    makeSvgMarkup: makeSvgMarkup
  };
}));
