/*
 * Sulekha Dynamic Specimen & Verification Dataset Builder (UMD)
 *
 * Consumes a parsed SulekhaSFNT font object and constructs the live datasets:
 *   1. Unicode 17.0 Malayalam block (U+0D00 to U+0D7F) + non-Malayalam cmap
 *   2. Dynamically discovered Conjuncts & Ligatures (recursive mlm2 GSUB DAG)
 *   3. Joiner forms (subscripts, LA forms, legacy ZWJ chillus, hoisting/3-level,
 *      disconnected/standalone signs, abvm sample hosts, and 4-way RA matrix)
 *   4. Complete 0..numGlyphs-1 glyph inventory (Mapped/Ligature/Contextual/Component/Orphan)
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
  var KA = '\u0D15';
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

    // Draw combining marks over a vector dotted circle for isolated outline previews
    var dottedCircle = '';
    if (opts.dottedCircle) {
      var cx = Math.round(upem * 0.28);
      var cy = -Math.round(upem * 0.25);
      var r = Math.round(upem * 0.23);
      if (bb && bb.xMax <= 40) {
        cx = Math.round((bb.xMin + bb.xMax) / 2);
      } else if (bb && bb.xMin >= 0 && aw === 0) {
        cx = Math.round((bb.xMin + bb.xMax) / 2);
      } else if (bb && opts.cp && (opts.cp === 0x0D46 || opts.cp === 0x0D47 || opts.cp === 0x0D48)) {
        cx = Math.round(Math.max(aw, bb.xMax) + r * 0.9);
        maxX = Math.max(maxX, cx + r + padX);
        viewW = Math.ceil((maxX - minX) + padX * 2);
      } else if (bb && opts.cp && (opts.cp === 0x0D3E || opts.cp === 0x0D3F || opts.cp === 0x0D40 || opts.cp === 0x0D41 || opts.cp === 0x0D42 || opts.cp === 0x0D43 || opts.cp === 0x0D44 || opts.cp === 0x0D4D || opts.cp === 0x0D57 || opts.cp === 0x0D02 || opts.cp === 0x0D03)) {
        cx = Math.round(minX - r * 0.95);
        minX = Math.min(minX, cx - r - padX * 0.4);
        viewX = Math.floor(minX - padX * 0.5);
        viewW = Math.ceil((maxX - minX) + padX * 1.5);
      } else if (bb && opts.cp && (opts.cp === 0x0D4A || opts.cp === 0x0D4B || opts.cp === 0x0D4C)) {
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
    // 1. Unicode 17.0 Malayalam Block (118 code points) + Non-Malayalam cmap
    // ------------------------------------------------------------------
    var mlPresentCount = 0;
    var mlByGroup = Object.create(null);
    var mappedConsonants = [];

    for (var i = 0; i < U.MALAYALAM_LIST.length; i++) {
      var entry = U.MALAYALAM_LIST[i];
      var gid = cpToGid.get(entry.cp);
      var present = gid !== undefined;
      if (present) mlPresentCount++;

      var hostExample = null;
      if (entry.isCombining) {
        if (entry.cp === 0x0D4E) hostExample = '\u0D2D\u0D3E\u0D4E\u0D2F\u0D4D\u0D2F'; // ഭാൎയ്യ
        else hostExample = KA + entry.char;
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
        feature: ''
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
        presentCount: hit,
        totalCount: items.length,
        items: items
      };
    });

    var sortedNonMlCps = [];
    cpToGid.forEach(function (_gid, cp) {
      if (cp < 0x0D00 || cp > 0x0D7F) sortedNonMlCps.push(cp);
    });
    sortedNonMlCps.sort(function (a, b) { return a - b; });

    var nonMalayalamItems = sortedNonMlCps.map(function (ncp) {
      var ngid = cpToGid.get(ncp);
      var ninfo = U.getInfo(ncp);
      return {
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
        feature: ''
      };
    });

    // ------------------------------------------------------------------
    // 2. Dynamically discovered Conjuncts & Ligatures (mlm2 GSUB DAG)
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

    var ligSeqToRec = new Map();
    var baseLigatedConjuncts = [];

    var sortedLigs = analysis.ligatures.slice().sort(function (a, b) {
      return compareMalayalamSeq(a.seq, b.seq);
    });

    for (var li = 0; li < sortedLigs.length; li++) {
      var lr = sortedLigs[li];
      var cps = U.toCodePoints(lr.seq);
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
        ligBuckets.other.push(rec);
      } else if (prevCp === 0x0D4D && lastCp === 0x0D30) {
        ligBuckets.raLigatures.push(rec);
      } else if (prevCp === 0x0D4D && lastCp === 0x0D32 && !(cps.length === 3 && cps[0] === 0x0D32)) {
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
      { id: 'doubles', title: 'Double consonants', items: ligBuckets.doubles },
      { id: 'conjuncts', title: '2- & 3-consonant conjuncts', items: ligBuckets.conjuncts },
      { id: 'la_ligs', title: 'Consonant + ല (◌്ല) ligatures', items: ligBuckets.laLigatures },
      { id: 'ra_ligs', title: 'Wrapped + ര (◌്ര) ligatures', items: ligBuckets.raLigatures },
      { id: 'vowel_u', title: 'Traditional ◌ു [U+0D41] ligatures', items: ligBuckets.vowelU },
      { id: 'vowel_uu', title: 'Traditional ◌ൂ [U+0D42] ligatures', items: ligBuckets.vowelUU },
      { id: 'vowel_r', title: 'Vocalic ◌ൃ [U+0D43] ligatures', items: ligBuckets.vowelR }
    ];
    if (ligBuckets.other.length > 0) {
      conjunctSections.push({
        id: 'other_ligs',
        title: 'Pre-base & post-base sign ligatures',
        items: ligBuckets.other
      });
    }

    // ------------------------------------------------------------------
    // 3. Joiner Forms (Subscripts, LA forms, Legacy Chillus, Signs, Marks, 4-Way RA)
    // ------------------------------------------------------------------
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
        present: seqHasAllCmap(lc.seq, cpToGid),
        note: 'Legacy ZWJ chillu for ' + lc.atomicSeq + ' [' + U.formatUPlusSeq(lc.atomicSeq) + ']'
      };
    });

    // Complete 38-consonant subscript verification set (ക + ZWJ + ◌് + C)
    var subscriptsAll = mappedConsonants.map(function (c) {
      var seq = KA + ZWJ + V + c.char;
      return {
        id: 'sub-' + c.hex,
        label: 'ക + ' + c.char,
        seq: seq,
        present: seqHasAllCmap(seq, cpToGid),
        note: 'Subscript ' + c.char + ' under ക'
      };
    });

    // Collect mapped chillus for unified LA & chillu subscript showcases
    var mappedChillus = (mlByGroup.chillus || []).filter(function (c) { return c.present; });
    var laHostItems = mappedConsonants.concat(mappedChillus);

    // Unified 47-tile (38 consonants + 9 chillus) curled below-base ല (X + ZWNJ + ◌് + ല)
    var laBelowAll = laHostItems.map(function (c) {
      var seq = c.char + ZWNJ + V + LA;
      return {
        id: 'labelow-' + c.hex,
        label: c.char + ' + ◌്ല',
        seq: seq,
        present: seqHasAllCmap(seq, cpToGid),
        note: c.char + ' + ZWNJ + ◌് + ല (curled below-base ◌്ല)'
      };
    });

    // Unified 47-tile (38 consonants + 9 chillus) full subscript ല (X + ZWJ + ◌് + ല)
    var laSubAll = laHostItems.map(function (c) {
      var seq = c.char + ZWJ + V + LA;
      return {
        id: 'lasub-' + c.hex,
        label: c.char + ' + ല',
        seq: seq,
        present: seqHasAllCmap(seq, cpToGid),
        note: c.char + ' + ZWJ + ◌് + ല (full subscript ല)'
      };
    });

    // Horizontal ZWNJ overrides for the auto-discovered ല-initial vertical stacks
    var laZwnj = [];
    ligBuckets.conjuncts.forEach(function (c) {
      var cps = U.toCodePoints(c.seq);
      if (cps.length === 3 && cps[0] === 0x0D32 && cps[1] === 0x0D4D && cps[2] !== 0x0D32) {
        var c2 = String.fromCodePoint(cps[2]);
        laZwnj.push({
          id: 'lazwnj-' + U.hex4(cps[2]),
          label: 'ല + ZWNJ + ' + c2,
          seq: LA + V + ZWNJ + c2,
          present: true,
          note: 'Horizontal ZWNJ form of ' + c.seq
        });
      }
    });

    // Chillu subscripts, vowel hoisting, and 3-level stacks (deduplicated: vertical ഴ്വ lives in Ligatures)
    var zwjCases = [
      { seq: '\u0D34\u200D\u0D4D\u0D35', note: 'Subscript വ under ഴ (zh_va)' },
      { seq: '\u0D32\u200D\u0D4D\u0D35', note: 'Subscript വ under ല (l_va)' },
      { seq: '\u0D35\u200D\u0D4D\u0D35', note: 'Subscript വ under വ (v_va)' },
      { seq: '\u0D2F\u200D\u0D4D\u0D2F', note: 'Subscript യ under യ (y_ya)' },
      { seq: '\u0D24\u200D\u0D4D\u0D2A', note: 'Subscript പ under ത' },
      { seq: '\u0D2A\u0D4D\u0D2A\u200D\u0D4D\u0D2A', note: 'Subscript പ under conjunct പ്പ' },
      { seq: '\u0D7B\u0D4D\u0D32', note: 'Chillu ൻ + ◌് + ല (bare full subscript)' },
      { seq: '\u0D7B\u0D4D\u0D30', note: 'Chillu ൻ + ◌് + ര (bare full subscript)' },
      { seq: '\u0D7B\u0D4D\u0D2F', note: 'Chillu ൻ + ◌് + യ (bare full subscript)' },
      { seq: '\u0D7B\u0D4D\u0D35', note: 'Chillu ൻ + ◌് + വ (bare full subscript)' },
      { seq: '\u0D7D\u0D4D\u0D2E', note: 'Chillu ൽ + ◌് + മ (bare full subscript)' },
      { seq: '\u0D7B\u0D4D\u0D38', note: 'Chillu ൻ + ◌് + സ (bare full subscript)' },
      { seq: '\u0D7D\u200D\u0D4D\u0D2E', note: 'Chillu ൽ + ZWJ + ◌് + മ' },
      { seq: '\u0D7B\u200D\u0D4D\u0D38', note: 'Chillu ൻ + ZWJ + ◌് + സ' },
      { seq: '\u0D24\u200D\u0D4D\u0D2A\u0D46', note: 'Pre-base vowel ◌െ hoisted before host ത' },
      { seq: '\u0D24\u200D\u0D4D\u0D2A\u0D4A', note: 'Two-part vowel ◌ൊ split around host ത' },
      { seq: '\u0D33\u200C\u0D4D\u0D32\u0D46', note: 'Pre-base vowel ◌െ hoisted over below-base ◌്ല' },
      { seq: '\u0D7B\u0D4D\u0D32\u0D46', note: 'Pre-base vowel ◌െ hoisted over chillu subscript' },
      { seq: '\u0D15\u200D\u0D4D\u0D30\u200D\u0D4D\u0D2F', note: '3-level subscript stack', tallStack: true },
      { seq: '\u0D15\u200D\u0D4D\u0D2A\u200D\u0D4D\u0D30', note: '3-level subscript stack', tallStack: true },
      { seq: '\u0D15\u200D\u0D4D\u0D32\u200D\u0D4D\u0D30', note: '3-level subscript stack', tallStack: true },
      { seq: '\u0D33\u200C\u0D4D\u0D32\u200D\u0D4D\u0D30', note: '3-level stack below curled ◌്ല', tallStack: true }
    ].map(function (x) {
      return {
        seq: x.seq,
        note: x.note,
        tallStack: !!x.tallStack,
        present: seqHasAllCmap(x.seq, cpToGid)
      };
    });

    // Horizontal റ + ZWJ + റ + ◌്ര with vowel signs (bare റ‍റ്ര lives in the 4-way matrix)
    var rhrhVowels = [
      { seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D46', note: 'റ‍റ്ര + ◌െ [U+0D46]' },
      { seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D47', note: 'റ‍റ്ര + ◌േ [U+0D47]' },
      { seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D4A', note: 'റ‍റ്ര + ◌ൊ [U+0D4A]' },
      { seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D4B', note: 'റ‍റ്ര + ◌ോ [U+0D4B]' },
      { seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D48', note: 'റ‍റ്ര + ◌ൈ [U+0D48]' },
      { seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D41', note: 'റ‍റ്ര + ◌ു [U+0D41]' },
      { seq: '\u0D31\u200D\u0D31\u0D4D\u0D30\u0D42', note: 'റ‍റ്ര + ◌ൂ [U+0D42]' },
      { seq: '\u0D31\u200D\u0D31\u200D\u0D4D\u0D30\u0D46', note: 'ZWJ subscript ര + ◌െ [U+0D46]' },
      { seq: '\u0D31\u200D\u0D31\u200C\u0D4D\u0D30\u0D46', note: 'ZWNJ disconnected ◌്ര + ◌െ [U+0D46]' }
    ].map(function (r) {
      return { seq: r.seq, note: r.note, present: seqHasAllCmap(r.seq, cpToGid) };
    });

    // Unique ZWNJ disconnected and standalone signs (drops duplicates in matrix Way 3, Below-base LA & Ligatures)
    var disconnectedAndStandalone = [
      { seq: '\u0D15\u200C\u0D41', note: 'Disconnected ◌ു [U+0D41]' },
      { seq: '\u0D15\u200C\u0D42', note: 'Disconnected ◌ൂ [U+0D42]' },
      { seq: '\u0D15\u200C\u0D43', note: 'Disconnected ◌ൃ [U+0D43]' },
      { seq: '\u0D15\u200C\u0D44', note: 'Disconnected ◌ൄ [U+0D44]' },
      { seq: '\u0D15\u200C\u0D4D\u0D2F', note: 'Disconnected post-base ◌്യ' },
      { seq: '\u0D15\u200C\u0D4D\u0D35', note: 'Disconnected post-base ◌്വ' },
      { seq: '\u0D4D\u0D32', note: 'Standalone ◌്ല sign' },
      { seq: '\u200D\u0D4D\u0D30', note: 'Standalone ZWJ + ◌്ര sign' },
      { seq: '\u200D\u0D4D\u0D32', note: 'Standalone ZWJ + ◌്ല sign' }
    ].map(function (x) {
      return { seq: x.seq, note: x.note, present: seqHasAllCmap(x.seq, cpToGid) };
    });

    // Sequence inspection samples: non-primary NTA/chillus and spurious ZWJ/ZWNJ boxes
    var inspectionSamples = [
      { seq: '\u0D7B\u0D4D\u0D31', note: 'Primary Unicode ൻ്റ (CHILLU N + VIRAMA + RRA)' },
      { seq: '\u0D28\u0D4D\u0D31', note: 'Disallowed legacy ന്റ (NA + VIRAMA + RRA stays unligated)' },
      { seq: '\u0D28\u0D4D\u200D', note: 'Disallowed legacy chillu ന + ◌് + ZWJ (shows ZWJ box)' },
      { seq: '\u0D32\u0D4D\u200D', note: 'Disallowed legacy chillu ല + ◌് + ZWJ (shows ZWJ box)' },
      { seq: '\u0D30\u0D4D\u200D', note: 'Disallowed legacy chillu ര + ◌് + ZWJ (shows ZWJ box)' },
      { seq: '\u0D33\u0D4D\u200D', note: 'Disallowed legacy chillu ള + ◌് + ZWJ (shows ZWJ box)' },
      { seq: '\u0D23\u0D4D\u200D', note: 'Disallowed legacy chillu ണ + ◌് + ZWJ (shows ZWJ box)' },
      { seq: '\u0D15\u0D4D\u200D', note: 'Disallowed legacy chillu ക + ◌് + ZWJ (shows ZWJ box)' },
      { seq: '\u0D06\u0D23\u0D4D\u200C', note: 'Spurious word-final ZWNJ on ആണ്‌ (shows ZWNJ box)' },
      { seq: '\u0D15\u200D\u0D15', note: 'Spurious ZWJ between consonants ക + ZWJ + ക (+/J box)' },
      { seq: '\u0D15\u200C\u0D15', note: 'Spurious ZWNJ between consonants ക + ZWNJ + ക (×/N box)' },
      { seq: '\u0D39\u0D4D\u200C\u0D39', note: 'Spurious ZWNJ on non-ligating ഹ + ◌് + ZWNJ + ഹ (×/N box)' },
      { seq: '\u0D15\u200C\u0D3E', note: 'Spurious ZWNJ before non-ligating ◌ാ' },
      { seq: '\u0D02\u0D30\u0D02', note: 'Dangling anusvara ംരം renders with dotted circle ◌ [U+25CC]' }
    ].map(function (x) {
      return { seq: x.seq, note: x.note, present: seqHasAllCmap(x.seq, cpToGid) };
    });

    // Above-base marks on sample non-popover hosts (deduplicates ക+mark and ഭാൎയ്യ)
    var abvmSamples = [];
    analysis.gposMeta.abvmMarks.forEach(function (mgid) {
      var mSeq = analysis.gidToSeq.get(mgid);
      if (!mSeq) return;
      var mcp = U.toCodePoints(mSeq)[0];
      var info = U.getInfo(mcp);
      var hosts = mcp === 0x0D4E
        ? ['\u0D38\u0D42\u0D4E\u0D2F\u0D4D\u0D2F\u0D7B', '\u0D15\u0D4E\u0D2E\u0D4D\u0D2E\u0D02']
        : ['\u0D15\u0D4D\u0D37' + mSeq, '\u0D05' + mSeq];
      hosts.forEach(function (s) {
        abvmSamples.push({
          seq: s,
          note: 'Above-base mark sample: ' + U.displayName(info.fullName),
          present: seqHasAllCmap(s, cpToGid)
        });
      });
    });

    // 4-Way Consonant, Ligated Conjunct, & Cluster + RA matrix
    function makeFourWayRow(label, baseSeq, kind, isChillu) {
      var w1Seq = isChillu ? (baseSeq + RA) : (baseSeq + V + RA);
      var w2Seq = baseSeq + ZWJ + V + RA;
      var w3Seq = baseSeq + ZWNJ + V + RA;
      var w4Seq = isChillu ? null : (baseSeq + V + ZWNJ + RA);
      var w1Lig = isChillu ? null : (ligSeqToRec.get(w1Seq) || null);
      return {
        label: label,
        baseSeq: baseSeq,
        kind: kind,
        isChillu: !!isChillu,
        cells: [
          {
            way: 1,
            seq: w1Seq,
            gid: w1Lig ? w1Lig.gid : null,
            glyphName: w1Lig ? w1Lig.glyphName : '',
            feature: w1Lig ? w1Lig.feature : '',
            present: seqHasAllCmap(w1Seq, cpToGid),
            note: isChillu ? 'Chillu + ര' : 'Connected / wrapped'
          },
          {
            way: 2,
            seq: w2Seq,
            gid: null,
            glyphName: '',
            feature: '',
            present: seqHasAllCmap(w2Seq, cpToGid),
            note: 'ZWJ subscript ര'
          },
          {
            way: 3,
            seq: w3Seq,
            gid: null,
            glyphName: '',
            feature: '',
            present: seqHasAllCmap(w3Seq, cpToGid),
            note: 'ZWNJ disconnected ◌്ര'
          },
          w4Seq ? {
            way: 4,
            seq: w4Seq,
            gid: null,
            glyphName: '',
            feature: '',
            present: seqHasAllCmap(w4Seq, cpToGid),
            note: 'Explicit ◌് + ര'
          } : null
        ]
      };
    }

    var fourWayConsonants = mappedConsonants.map(function (c) {
      return makeFourWayRow(c.char + ' ' + c.shortName, c.char, 'consonant', false);
    });

    var seenBaseConj = new Set();
    var fourWayConjuncts = [];
    baseLigatedConjuncts.slice().sort(function (a, b) {
      return compareMalayalamSeq(a.seq, b.seq);
    }).forEach(function (c) {
      if (seenBaseConj.has(c.seq)) return;
      seenBaseConj.add(c.seq);
      fourWayConjuncts.push(makeFourWayRow(c.seq, c.seq, 'ligated', false));
    });

    var specialClusterSpecs = [
      { label: 'സ്ക', seq: 'സ്ക', kind: 'unligated' },
      { label: 'സ്റ്റ', seq: 'സ്റ്റ', kind: 'unligated' },
      { label: 'സ്പ', seq: 'സ്പ', kind: 'unligated' },
      { label: 'സ്ത', seq: 'സ്ത', kind: 'unligated' },
      { label: 'ക്ഷ്മ', seq: 'ക്ഷ്മ', kind: 'unligated' },
      { label: 'ക്വ', seq: 'ക്വ', kind: 'post_sign' },
      { label: 'ക്യ', seq: 'ക്യ', kind: 'post_sign' },
      { label: 'ക്വ്യ', seq: 'ക്വ്യ', kind: 'post_sign' },
      { label: 'ക്ത്യ', seq: 'ക്ത്യ', kind: 'post_sign' },
      { label: 'ക്ല്യ', seq: 'ക്ല്യ', kind: 'post_sign' },
      { label: 'റ‍റ', seq: '\u0D31\u200D\u0D31', kind: 'old_rra' },
      { label: 'ൻ', seq: '\u0D7B', kind: 'chillu', isChillu: true },
      { label: 'ൽ', seq: '\u0D7D', kind: 'chillu', isChillu: true },
      { label: 'ർ', seq: '\u0D7C', kind: 'chillu', isChillu: true },
      { label: 'ൾ', seq: '\u0D7E', kind: 'chillu', isChillu: true },
      { label: 'ൺ', seq: '\u0D7A', kind: 'chillu', isChillu: true }
    ];
    var fourWaySpecials = specialClusterSpecs.map(function (s) {
      return makeFourWayRow(s.label, s.seq, s.kind, !!s.isChillu);
    });

    // ------------------------------------------------------------------
    // 4. Complete 0..numGlyphs-1 Glyph Inventory Audit (All 813 Glyphs)
    // ------------------------------------------------------------------
    var glyphRoleCounts = {
      all: font.numGlyphs,
      mapped: 0,
      ligature: 0,
      contextual: 0,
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
      var feature = '';

      if (gid === 0 || gn === '.notdef' || gn === '.null' || gn === 'nonmarkingreturn') {
        role = 'component';
        provenance = 'Required SFNT system glyph';
      } else if (cps.length > 0) {
        role = 'mapped';
        seq = String.fromCodePoint(cps[0]);
        provenance = 'Mapped in cmap (' + cps.map(function (c) { return 'U+' + U.hex4(c); }).join(', ') + ')';
      } else if (lig) {
        role = 'ligature';
        seq = lig.seq;
        feature = lig.feature;
        provenance = 'GSUB lookup #' + lig.lookupIndex;
      } else if (inGsub) {
        role = 'contextual';
        if (gdef === 3 && !gn.endsWith('.sub') && !gn.endsWith('.alt')) {
          provenance = 'GSUB zero-width mark helper';
        } else {
          seq = analysis.caltMeta.subMarkExampleSeq.get(gid) || analysis.caltMeta.caltTargetSeq.get(gid) || null;
          provenance = gn.endsWith('.sub')
            ? 'Contextual subscript glyph'
            : (gn.endsWith('.disc')
              ? 'Contextual disconnected sign'
              : (gn.endsWith('.vis') ? 'Spurious joiner inspection box' : 'GSUB contextual alternate'));
        }
      } else if (gdef === 4 || inComp) {
        role = 'component';
        provenance = inComp ? 'Used in composite glyphs' : 'GDEF component glyph';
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
        feature: feature,
        provenance: provenance,
        advanceWidth: font.advanceWidths[gid],
        lsb: font.lsbs[gid],
        bbox: gl.bbox,
        isComposite: gl.isComposite,
        svgPath: gl.svgPath
      });
    }

    var defaultSampleText =
      'മലയാളഭാഷയുടെ ഭംഗിയും വ്യക്തതയും സുലേഖയിൽ തെളിഞ്ഞുകാണാം. ' +
      'അക്ഷരങ്ങളുടെ ഒഴുക്കും കൂട്ടക്ഷരങ്ങളുടെ മിഴിവും വായനയെ ആനന്ദകരമാക്കുന്നു.';

    return {
      summary: {
        family: font.names.fontFamily || 'Sulekha',
        version: font.names.version || font.head.fontRevision,
        modified: font.head.modified,
        sha256: font.sha256,
        shortHash: font.sha256.slice(0, 8),
        unitsPerEm: font.head.unitsPerEm,
        numGlyphs: font.numGlyphs,
        cmapCount: cpToGid.size,
        mlPresent: mlPresentCount,
        mlTotal: U.MALAYALAM_LIST.length,
        ligatureCount: analysis.ligatures.length,
        legacyChilluCount: legacyChillus.length,
        gsubLookups: font.gsub ? font.gsub.lookups.length : 0,
        gposLookups: font.gpos ? font.gpos.lookups.length : 0,
        laBelowCount: laBelowAll.length,
        orphanCount: glyphRoleCounts.orphan
      },
      malayalamGroups: malayalamGroups,
      nonMalayalamItems: nonMalayalamItems,
      conjunctSections: conjunctSections,
      ligSeqToRec: ligSeqToRec,
      joiners: {
        subscriptsAll: subscriptsAll,
        laBelowAll: laBelowAll,
        laSubAll: laSubAll,
        zwjCases: zwjCases,
        legacyChillus: legacyChillus,
        inspectionSamples: inspectionSamples,
        laZwnj: laZwnj,
        rhrhVowels: rhrhVowels,
        disconnectedAndStandalone: disconnectedAndStandalone,
        abvmSamples: abvmSamples
      },
      fourWay: {
        consonants: fourWayConsonants,
        conjuncts: fourWayConjuncts,
        specials: fourWaySpecials
      },
      allGlyphs: allGlyphs,
      glyphRoleCounts: glyphRoleCounts,
      defaultSampleText: defaultSampleText,
      makeSvgMarkup: function (gid, opts) { return makeSvgMarkup(font, gid, opts); }
    };
  }

  return {
    build: build,
    makeSvgMarkup: makeSvgMarkup
  };
}));
