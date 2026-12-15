/*
 * Sulekha Live Font Guide & Verifier: Application Controller
 *
 * Fetches ./fonts/Sulekha.ttf with cache-busting so fresh pushes render
 * immediately, parses OpenType tables in JavaScript, loads that exact buffer
 * into a unique FontFace ('SulekhaLive_<n>') with zero OS Malayalam fallback,
 * runs 5 fixed-denominator live checks, and drives the minimalist 5-tab UI.
 */
(function () {
  'use strict';

  var U = window.SulekhaUnicode;
  var SFNT = window.SulekhaSFNT;
  var Spec = window.SulekhaSpecimens;

  var DEFAULT_FONT_URL = 'fonts/Sulekha.ttf';
  var EDITIONS = {
    base: { id: 'base', ttf: 'fonts/Sulekha.ttf', woff2: 'fonts/Sulekha.woff2', label: 'Sulekha' },
    '2022': { id: '2022', ttf: 'fonts/Sulekha2022.ttf', woff2: 'fonts/Sulekha2022.woff2', label: 'Sulekha 2022' },
    '1971': { id: '1971', ttf: 'fonts/Sulekha1971.ttf', woff2: 'fonts/Sulekha1971.woff2', label: 'Sulekha 1971' }
  };

  var OT_TIPS = {
    akhn: 'Akhand ligatures (akhn): combines consonant clusters into single conjunct glyphs, e.g. ക + ◌് + ഷ -> ക്ഷ.',
    pref: 'Pre-base forms (pref): turns ◌് + ര into the pre-base ◌്ര sign and reorders it left of the consonant, e.g. ൻ്റ + ◌് + ര -> ൻ്റ്ര.',
    pstf: 'Post-base forms (pstf): turns ◌് + യ into ◌്യ (ക്യ) and ◌് + വ into ◌്വ (ക്വ).',
    psts: 'Post-base substitutions (psts): forms traditional vowel-sign ligatures such as ഛ്രു, ന്രു, പ്ലു, and ക്ക്രു.',
    calt: 'Contextual alternates (calt): applies joiner rules such as ZWJ subscripts (ക‍്ര), ZWNJ disconnected signs (ക‌്ര), and റ‍റ്ര.',
    abvm: 'Above-base marks (abvm): centers marks like dot reph (ഭാൎയ്യ) and candrabindu above consonants and conjuncts.',
    blwm: 'Below-base marks (blwm): positions subscript consonants (ക‍്ര, ത‍്പ) beneath their host glyph.',
    mkmk: 'Mark-to-mark positioning (mkmk): stacks a second subscript beneath the first in 3-level clusters like ക‍്ര‍്യ.',
    dist: 'Distances (dist): mandatory spacing adjustments such as tightening ◌്ര next to vertically stacked conjuncts (ൻ്റ്ര).',
    kern: 'Kerning (kern): optical pair spacing after tall conjuncts before ◌്യ and ◌്വ.',
    ZWJ: 'Zero width joiner (U+200D): invisible when participating in GSUB (e.g. ക + ZWJ + ◌് + ര -> ക‍്ര); spurious ZWJ renders as a vertical dotted [ZWJ] box.',
    ZWNJ: 'Zero width non-joiner (U+200C): invisible when participating in GSUB or ligature breaking (e.g. ക + ZWNJ + ◌് + ര -> ക‌്ര); spurious ZWNJ renders as a vertical dotted [ZWNJ] box.'
  };

  var TAB_ALIASES = {
    intro: 'intro',
    introduction: 'intro',
    overview: 'intro',
    principles: 'intro',
    characters: 'characters',
    conjuncts: 'conjuncts',
    ligatures: 'conjuncts',
    fourway: 'fourway',
    joiners: 'fourway',
    glyphs: 'glyphs',
    sandbox: 'sandbox',
    text: 'sandbox'
  };

  var TAB_HASH_PREFIX = {
    intro: 'intro',
    characters: 'characters',
    conjuncts: 'ligatures',
    fourway: 'joiners',
    glyphs: 'glyphs',
    sandbox: 'text'
  };

  var INTRO_SECTIONS = [
    { slug: 'unicode-coverage', short: 'Unicode 17.0', title: 'Complete Unicode 17.0 Malayalam coverage' },
    { slug: 'minimal-stacking', short: 'Minimal stacking', title: 'Readable Lipi 22 conjuncts, minimal vertical stacking' },
    { slug: 'vowel-ligatures', short: 'Vowel ligatures', title: 'Traditional ◌ു, ◌ൂ, and ◌ൃ vowel ligatures preserved' },
    { slug: 'strict-unicode', short: 'Sequence inspection', title: 'Strict primary Unicode and live sequence inspection' },
    { slug: 'four-way-ra', short: '4-way ര', title: 'Complete 4-way distinction for + ര [U+0D30]' },
    { slug: 'joiner-grammar', short: 'Joiner grammar', title: 'Uniform joiner grammar for ല, വ/യ, chillus, and subscripts' },
    { slug: 'craft', short: 'Craft & source', title: 'Optical spacing, clean outlines, and self-contained source' }
  ];

  var CHAR_GROUP_SLUGS = {
    vowels: 'vowels',
    consonants: 'consonants',
    chillus: 'chillus',
    vowel_signs: 'vowel-signs',
    viramas: 'viramas',
    marks_other: 'marks',
    numerals: 'numerals',
    fractions: 'fractions',
    latin: 'latin'
  };

  var LIG_SECTION_SLUGS = {
    doubles: 'doubles',
    conjuncts: 'conjuncts',
    la_ligs: 'la-ligatures',
    ra_ligs: 'ra-ligatures',
    vowel_u: 'vowel-u',
    vowel_uu: 'vowel-uu',
    vowel_r: 'vowel-r',
    other_ligs: 'other'
  };

  var JOINER_SECTIONS = [
    { slug: 'subscripts', key: 'subscriptsAll', title: 'Subscript consonants (ക + ZWJ + ◌് + C)', gridClass: 'is-lig' },
    { slug: 'curled-la', key: 'laBelowAll', title: 'Below-base curled ല (X + ZWNJ + ◌് + ല)', gridClass: 'is-lig' },
    { slug: 'subscript-la', key: 'laSubAll', title: 'Full subscript ല (X + ZWJ + ◌് + ല)', gridClass: 'is-lig' },
    { slug: 'chillu-stacks', key: 'zwjCases', title: 'Chillu subscripts, vowel hoisting & 3-level stacks', gridClass: 'is-tall-grid' },
    { slug: 'legacy-chillus', key: 'legacyChillus', title: 'Legacy ZWJ chillus', gridClass: 'is-lig' },
    { slug: 'sequence-inspection', key: 'inspectionSamples', title: 'Sequence inspection (non-primary & spurious joiners)', gridClass: 'is-lig' },
    { slug: 'horizontal-la', key: 'laZwnj', title: 'Horizontal ല (ZWNJ)', gridClass: 'is-lig' },
    { slug: 'rhrh-vowels', key: 'rhrhVowels', title: 'റ\u200Dറ്ര with vowel signs', gridClass: 'is-lig' },
    { slug: 'disconnected-signs', key: 'disconnectedAndStandalone', title: 'ZWNJ disconnected & standalone signs', gridClass: 'is-lig' },
    { slug: 'above-base-marks', key: 'abvmSamples', title: 'Above-base marks (sample hosts)', gridClass: 'is-lig' }
  ];

  var RA_GROUPS = [
    { slug: 'ra-consonants', key: 'consonants', title: 'Consonants' },
    { slug: 'ra-conjuncts', key: 'conjuncts', title: 'Ligated conjuncts' },
    { slug: 'ra-clusters', key: 'specials', title: 'Clusters, chillus & റ\u200Dറ' }
  ];

  var GLYPH_ROLES = ['all', 'mapped', 'ligature', 'contextual', 'component', 'orphan'];

  // Unified deep-link route table: supports both "#<tab>/<slug>" and bare "#<slug>".
  var SECTION_ROUTES = Object.create(null);
  function registerRoute(tab, slug, spec, aliases) {
    var canonicalHash = TAB_HASH_PREFIX[tab] + '/' + slug;
    var rec = {
      tab: tab,
      slug: slug,
      canonicalHash: canonicalHash,
      anchorId: Object.prototype.hasOwnProperty.call(spec, 'anchorId')
        ? spec.anchorId
        : ('sec-' + TAB_HASH_PREFIX[tab] + '-' + slug),
      joinerView: spec.joinerView || null,
      glyphFilter: spec.glyphFilter || null
    };
    SECTION_ROUTES[canonicalHash] = rec;
    SECTION_ROUTES[tab + '/' + slug] = rec;
    if (!TAB_ALIASES[slug] && !SECTION_ROUTES[slug]) SECTION_ROUTES[slug] = rec;
    if (aliases) {
      aliases.forEach(function (al) {
        SECTION_ROUTES[TAB_HASH_PREFIX[tab] + '/' + al] = rec;
        SECTION_ROUTES[tab + '/' + al] = rec;
        if (!TAB_ALIASES[al] && !SECTION_ROUTES[al]) SECTION_ROUTES[al] = rec;
      });
    }
  }

  INTRO_SECTIONS.forEach(function (sec) {
    registerRoute('intro', sec.slug, {});
  });
  Object.keys(CHAR_GROUP_SLUGS).forEach(function (rawId) {
    var slug = CHAR_GROUP_SLUGS[rawId];
    registerRoute('characters', slug, {}, rawId !== slug ? [rawId] : null);
  });
  Object.keys(LIG_SECTION_SLUGS).forEach(function (rawId) {
    var slug = LIG_SECTION_SLUGS[rawId];
    registerRoute('conjuncts', slug, {}, rawId !== slug ? [rawId] : null);
  });
  JOINER_SECTIONS.forEach(function (sec) {
    registerRoute('fourway', sec.slug, { joinerView: 'forms' });
  });
  registerRoute('fourway', 'ra', { joinerView: 'ra', anchorId: null }, ['fourway-ra', 'ra-matrix']);
  RA_GROUPS.forEach(function (grp) {
    registerRoute('fourway', grp.slug, { joinerView: 'ra' });
  });
  GLYPH_ROLES.forEach(function (role) {
    registerRoute('glyphs', role, { glyphFilter: role, anchorId: null });
  });

  function parseHashRoute(rawHash) {
    var cleaned = (rawHash || '').replace(/^#/, '').trim().toLowerCase();
    if (!cleaned) return null;
    try { cleaned = decodeURIComponent(cleaned); } catch (_e) {}
    cleaned = cleaned.replace(/^\/+|\/+$/g, '');
    if (!cleaned) return null;

    if (SECTION_ROUTES[cleaned]) return SECTION_ROUTES[cleaned];

    var slash = cleaned.indexOf('/');
    if (slash !== -1) {
      var tabPart = cleaned.slice(0, slash);
      var subPart = cleaned.slice(slash + 1).replace(/^sec-/, '');
      var canonTab = TAB_ALIASES[tabPart];
      if (canonTab) {
        var key = TAB_HASH_PREFIX[canonTab] + '/' + subPart;
        if (SECTION_ROUTES[key]) return SECTION_ROUTES[key];
        var hyphenSub = subPart.replace(/_/g, '-');
        var key2 = TAB_HASH_PREFIX[canonTab] + '/' + hyphenSub;
        if (SECTION_ROUTES[key2]) return SECTION_ROUTES[key2];
        return { tab: canonTab, canonicalHash: TAB_HASH_PREFIX[canonTab], anchorId: null };
      }
      if (SECTION_ROUTES[subPart]) return SECTION_ROUTES[subPart];
    }

    if (TAB_ALIASES[cleaned]) {
      return { tab: TAB_ALIASES[cleaned], canonicalHash: cleaned, anchorId: null };
    }
    var stripped = cleaned.replace(/^sec-/, '');
    if (SECTION_ROUTES[stripped]) return SECTION_ROUTES[stripped];
    var hyphenBare = stripped.replace(/_/g, '-');
    if (SECTION_ROUTES[hyphenBare]) return SECTION_ROUTES[hyphenBare];
    return null;
  }

  var SUN_SVG =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>';
  var MOON_SVG =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';

  var state = {
    font: null,
    data: null,
    sourceLabel: DEFAULT_FONT_URL,
    fontGen: 0,
    activeFontFace: null,
    liveFamily: 'SulekhaLive',
    activeTab: 'intro',
    searchQuery: '',
    joinerView: 'forms',
    glyphFilter: 'all',
    mountedTabs: Object.create(null),
    inspectMap: new Map(),
    activePopoverMode: null, // 'inspect' | 'checks' | null
    activeInspectKey: null,
    activeAnchorEl: null,
    sandboxText: '',
    probeSummary: null,
    pendingAnchorId: null
  };

  var elIdentity = document.getElementById('font-identity');
  var elNotice = document.getElementById('notice-banner');
  var elSearchWrap = document.getElementById('search-wrap');
  var elSearchToggle = document.getElementById('search-toggle');
  var elSearch = document.getElementById('search-input');
  var elSearchClear = document.getElementById('search-clear');
  var elBtnTheme = document.getElementById('btn-theme');
  var elFileInput = document.getElementById('file-font-input');
  var elPopover = document.getElementById('inspector-popover');
  var elMain = document.getElementById('main-content');
  var elEditionSwitch = document.getElementById('edition-switch');
  var elDlTtf = document.getElementById('dl-ttf');
  var elDlWoff2 = document.getElementById('dl-woff2');

  var panels = {
    intro: document.getElementById('panel-intro'),
    characters: document.getElementById('panel-characters'),
    conjuncts: document.getElementById('panel-conjuncts'),
    fourway: document.getElementById('panel-fourway'),
    glyphs: document.getElementById('panel-glyphs'),
    sandbox: document.getElementById('panel-sandbox')
  };

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).catch(function () {
        return copyFallback(text);
      });
    }
    return copyFallback(text);
  }

  function copyFallback(text) {
    return new Promise(function (resolve) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      try {
        ta.focus({ preventScroll: true });
        ta.select();
        document.execCommand('copy');
      } catch (_e) {}
      document.body.removeChild(ta);
      resolve();
    });
  }

  function otTagHtml(tag) {
    if (!tag || !OT_TIPS[tag]) return '';
    return '<span class="ot-tag" tabindex="0" data-tip="' + U.escapeHtml(OT_TIPS[tag]) + '">' + U.escapeHtml(tag) + '</span>';
  }

  function sectionAnchorHtml(canonicalHash, title) {
    return (
      '<a class="section-anchor" href="#' + U.escapeHtml(canonicalHash) +
      '" data-section-hash="' + U.escapeHtml(canonicalHash) +
      '" aria-label="Copy link to ' + U.escapeHtml(title) +
      '" title="Copy link to section"><span class="anchor-glyph" aria-hidden="true">#</span></a>'
    );
  }

  function scrollToSection(anchorId, opts) {
    if (!anchorId) return false;
    opts = opts || {};
    var el = document.getElementById(anchorId);
    if (!el) return false;

    function getOffset() {
      var sticky = document.querySelector('.sticky-bar');
      return (sticky ? sticky.getBoundingClientRect().height : 46) + 14;
    }

    function align(smooth) {
      var liveEl = document.getElementById(anchorId);
      if (!liveEl) return;
      var top = window.scrollY + liveEl.getBoundingClientRect().top - getOffset();
      window.scrollTo({ top: Math.max(0, Math.round(top)), behavior: smooth ? 'smooth' : 'auto' });
    }

    align(!!opts.smooth);
    // Re-align across a few frames while content-visibility: auto blocks above
    // the target resolve from intrinsic height to rendered height.
    if (!opts.smooth) {
      var pass = 0;
      function settle() {
        pass++;
        var liveEl = document.getElementById(anchorId);
        if (!liveEl) return;
        var delta = liveEl.getBoundingClientRect().top - getOffset();
        if (Math.abs(delta) > 3) {
          window.scrollBy(0, Math.round(delta));
        }
        if (pass < 4) {
          requestAnimationFrame(settle);
        }
      }
      requestAnimationFrame(settle);
    }

    if (opts.flash) {
      var flashTarget = el.querySelector('.section-head') || el;
      flashTarget.classList.remove('is-target-flash');
      void flashTarget.offsetWidth;
      flashTarget.classList.add('is-target-flash');
      setTimeout(function () { flashTarget.classList.remove('is-target-flash'); }, 1500);
    }
    return true;
  }

  function registerInspect(rec) {
    var key = 'i' + state.inspectMap.size;
    state.inspectMap.set(key, rec);
    return key;
  }

  function makeMarkMiniSvg(cp) {
    if (!state.font || !state.data) return '';
    var gid = state.font.cmap.cpToGid.get(cp);
    if (gid === undefined) return '';
    return state.data.makeSvgMarkup(gid, { dottedCircle: true, cp: cp, guides: false });
  }

  // =========================================================================
  // Fixed-Denominator Live Verification Checks (5 balanced probes)
  // =========================================================================

  function renderCanvasSig(ctx, text, family) {
    ctx.clearRect(0, 0, 260, 140);
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '64px "' + family + '"';
    var m = ctx.measureText(text);
    ctx.fillText(text, 24, 72);
    var img = ctx.getImageData(0, 0, 260, 140).data;
    var hash = 2166136261 >>> 0;
    var minY = 140, maxY = -1, inkCount = 0;
    for (var y = 0; y < 140; y++) {
      for (var x = 0; x < 260; x++) {
        var alpha = img[(y * 260 + x) * 4 + 3];
        if (alpha > 20) {
          inkCount++;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          hash = Math.imul(hash ^ ((x << 8) | y), 16777619) >>> 0;
        }
      }
    }
    return { width: m.width, hash: hash, inkCount: inkCount, minY: minY, maxY: maxY };
  }

  function runLiveShapingProbes(font, data, family) {
    var sum = data.summary;
    var results = [
      {
        name: 'Unicode 17.0 Malayalam coverage',
        ok: sum.mlPresent === sum.mlTotal,
        detail: sum.mlPresent + '/' + sum.mlTotal + ' mapped'
      },
      {
        name: 'Unreferenced glyphs',
        ok: sum.orphanCount === 0,
        detail: sum.orphanCount + ' orphans'
      }
    ];

    var ctx = null;
    try {
      var canvas = document.createElement('canvas');
      canvas.width = 260;
      canvas.height = 140;
      ctx = canvas.getContext('2d', { willReadFrequently: true });
    } catch (_e) {
      ctx = null;
    }

    if (!ctx) {
      results.push({ name: 'Advance-width parity (hmtx)', ok: false, detail: 'canvas unavailable' });
      results.push({ name: '4-way ര [U+0D30] shaping', ok: false, detail: 'canvas unavailable' });
      results.push({ name: 'Multi-level subscript depth', ok: false, detail: 'canvas unavailable' });
      return results;
    }

    // 3. Advance-width parity across 6 representative single-glyph forms
    try {
      var paritySamples = ['\u0D15', '\u0D05', '\u0D15\u0D4D\u0D37', '\u0D15\u0D4D\u0D30', '\u0D15\u0D41', '\u0D15\u0D4D\u0D15'];
      var matched = 0;
      var checked = 0;
      var worstPct = 0;
      for (var pi = 0; pi < paritySamples.length; pi++) {
        var seq = paritySamples[pi];
        var cps = U.toCodePoints(seq);
        var gid = cps.length === 1
          ? font.cmap.cpToGid.get(cps[0])
          : (data.ligSeqToRec.get(seq) ? data.ligSeqToRec.get(seq).gid : undefined);
        if (gid === undefined) continue;
        checked++;
        var expectedPx = (font.advanceWidths[gid] / font.head.unitsPerEm) * 64;
        var actualPx = renderCanvasSig(ctx, seq, family).width;
        var err = Math.abs(actualPx - expectedPx) / Math.max(1, expectedPx);
        if (err > worstPct) worstPct = err;
        if (err < 0.04) matched++;
      }
      results.push({
        name: 'Advance-width parity (hmtx)',
        ok: checked >= 4 && matched === checked,
        detail: matched + '/' + checked + ' single-glyph forms (max ' + (worstPct * 100).toFixed(1) + '% diff)'
      });
    } catch (err1) {
      results.push({ name: 'Advance-width parity (hmtx)', ok: false, detail: err1.message || 'error' });
    }

    // 4. Balanced RA check (1 of 5 checks): 4 distinct forms when wrapped RA exists,
    // 3 distinct forms in detached-rakar editions (plain and ZWNJ share r4.disc).
    try {
      var hasWrappedRa = data.ligSeqToRec.has('\u0D15\u0D4D\u0D30');
      var expectedWays = hasWrappedRa ? 4 : 3;
      var ka4 = ['\u0D15\u0D4D\u0D30', '\u0D15\u200D\u0D4D\u0D30', '\u0D15\u200C\u0D4D\u0D30', '\u0D15\u0D4D\u200C\u0D30']
        .map(function (s) { return renderCanvasSig(ctx, s, family).hash; });
      var ksha4 = ['\u0D15\u0D4D\u0D37\u0D4D\u0D30', '\u0D15\u0D4D\u0D37\u200D\u0D4D\u0D30', '\u0D15\u0D4D\u0D37\u200C\u0D4D\u0D30', '\u0D15\u0D4D\u0D37\u0D4D\u200C\u0D30']
        .map(function (s) { return renderCanvasSig(ctx, s, family).hash; });
      var nKa = new Set(ka4).size;
      var nKsha = new Set(ksha4).size;
      results.push({
        name: expectedWays + '-way ര [U+0D30] shaping',
        ok: nKa === expectedWays && nKsha === expectedWays,
        detail: 'ക ' + nKa + '/' + expectedWays + ' distinct · ക്ഷ ' + nKsha + '/' + expectedWays + ' distinct'
      });
    } catch (err2) {
      results.push({ name: '4-way ര [U+0D30] shaping', ok: false, detail: err2.message || 'error' });
    }

    // 5. Strict 3-level > 2-level > base subscript depth check
    try {
      var yBase = renderCanvasSig(ctx, '\u0D15', family).maxY;
      var y2 = renderCanvasSig(ctx, '\u0D15\u200D\u0D4D\u0D30', family).maxY;
      var y3 = renderCanvasSig(ctx, '\u0D15\u200D\u0D4D\u0D30\u200D\u0D4D\u0D2F', family).maxY;
      var depthOk = y3 > y2 && y2 > yBase;
      results.push({
        name: 'Multi-level subscript depth',
        ok: depthOk,
        detail: 'base ' + yBase + 'px < 2-level ' + y2 + 'px < 3-level ' + y3 + 'px'
      });
    } catch (err3) {
      results.push({ name: 'Multi-level subscript depth', ok: false, detail: err3.message || 'error' });
    }

    return results;
  }

  // =========================================================================
  // Font Loading Pipeline (Single ArrayBuffer -> Parser + Unique FontFace)
  // =========================================================================

  function setNotice(html, isError) {
    if (!html) {
      elNotice.hidden = true;
      elNotice.innerHTML = '';
      return;
    }
    elNotice.hidden = false;
    elNotice.innerHTML = '<div class="notice-box' + (isError ? ' is-error' : '') + '">' + html + '</div>';
  }

  async function applyFontBuffer(buf, sourceLabel) {
    var sig = buf.byteLength >= 4 ? new DataView(buf).getUint32(0, false) : 0;
    if (sig === 0x774F4632) {
      throw new Error('WOFF2 files are compressed; select an uncompressed .ttf or .otf binary for full OpenType inspection.');
    }

    var font = SFNT.parse(buf);
    var data = Spec.build(font);

    state.fontGen += 1;
    var familyName = 'SulekhaLive_' + state.fontGen;
    var inlineFamily = 'SulekhaInline_' + state.fontGen;
    var face = new FontFace(familyName, buf);
    var inlineFace = new FontFace(inlineFamily, buf, {
      unicodeRange: 'U+0D00-0D7F, U+200C-200D, U+25CC'
    });
    await Promise.all([face.load(), inlineFace.load()]);
    if (state.activeFontFace) {
      try { document.fonts.delete(state.activeFontFace); } catch (_e) {}
    }
    if (state.activeInlineFace) {
      try { document.fonts.delete(state.activeInlineFace); } catch (_e) {}
    }
    document.fonts.add(face);
    document.fonts.add(inlineFace);
    state.activeFontFace = face;
    state.activeInlineFace = inlineFace;
    state.liveFamily = familyName;
    document.documentElement.style.setProperty('--sulekha-live', '"' + familyName + '"');
    document.documentElement.style.setProperty('--sulekha-inline', '"' + inlineFamily + '"');
    document.body.classList.add('is-font-ready', 'is-loaded');

    state.sourceLabel = sourceLabel;
    state.font = font;
    state.data = data;
    state.mountedTabs = Object.create(null);
    state.inspectMap.clear();
    closePopover();
    setNotice('', false);

    if (!state.sandboxText) {
      state.sandboxText = data.defaultSampleText;
    }

    state.probeSummary = runLiveShapingProbes(font, data, familyName);
    renderIdentityLine();
    updateTabCounts();
    renderActiveTab();
    if (state.pendingAnchorId) {
      var targetId = state.pendingAnchorId;
      state.pendingAnchorId = null;
      scrollToSection(targetId, { smooth: false, flash: true });
    }
  }

  async function fetchAndLoadFont(url) {
    try {
      elIdentity.innerHTML = '<span>Loading ' + U.escapeHtml(url) + '…</span>';
      var fetchUrl = url;
      if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
        fetchUrl += (url.indexOf('?') === -1 ? '?' : '&') + 't=' + Date.now();
      }
      var resp = await fetch(fetchUrl, { cache: 'reload' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      var buf = await resp.arrayBuffer();
      await applyFontBuffer(buf, url);
    } catch (err) {
      document.body.classList.add('is-loaded');
      var isFileProto = window.location.protocol === 'file:';
      elIdentity.innerHTML =
        '<span class="id-err">Could not load ' + U.escapeHtml(url) + '</span>' +
        '<button type="button" class="id-link" data-action="pick-local">Open local .ttf</button>';
      var msg = isFileProto
        ? '<span>Opened via <code>file://</code>: browsers block local font fetches. Open your local <code>fonts/Sulekha.ttf</code> file or serve this folder over HTTP.</span>'
        : '<span>Could not load <code>' + U.escapeHtml(url) + '</code> (' + U.escapeHtml(err.message || String(err)) + '). Open a local <code>.ttf</code> file instead.</span>';
      setNotice(
        msg +
        '<button type="button" class="btn btn-primary" data-action="pick-local">Open local .ttf</button>',
        true
      );
    }
  }

  function renderIdentityLine() {
    var s = state.data.summary;
    var probes = state.probeSummary || [];
    var passCount = probes.filter(function (p) { return p.ok; }).length;
    var allPass = probes.length > 0 && passCount === probes.length;
    var shortVer = (s.version || '').replace(/^Version\s+/i, 'v').split(';')[0];
    var shortDate = s.modified ? s.modified.slice(0, 10) : '';

    var parts = [
      '<span>' + U.escapeHtml(state.sourceLabel) + '</span>',
      '<span>' + U.escapeHtml(shortVer) + '</span>'
    ];
    if (shortDate) parts.push('<span>' + U.escapeHtml(shortDate) + '</span>');
    parts.push('<span>sha256:' + U.escapeHtml(s.shortHash) + '</span>');
    parts.push(
      '<button type="button" id="btn-checks" class="id-link id-checks' + (allPass ? '' : ' is-fail') + '">' +
      passCount + '/' + probes.length + ' checks</button>'
    );
    parts.push('<button type="button" id="btn-load-local" class="id-link" data-action="pick-local">Open local .ttf</button>');

    elIdentity.innerHTML = parts.join('');
  }

  function updateTabCounts() {
    var s = state.data.summary;
    var map = {
      characters: s.cmapCount,
      conjuncts: s.ligatureCount,
      glyphs: s.numGlyphs
    };
    Object.keys(map).forEach(function (k) {
      var el = document.querySelector('[data-count="' + k + '"]');
      if (el) el.textContent = String(map[k]);
    });
  }

  // =========================================================================
  // Search Matching
  // =========================================================================

  function matchesSearch(rec, q) {
    if (!q) return true;
    var ql = q.toLowerCase().trim();
    if (!ql) return true;

    if (rec.seq && rec.seq.indexOf(q.trim()) !== -1) return true;
    if (rec.gid !== null && rec.gid !== undefined) {
      if (ql === '#' + rec.gid || ql === String(rec.gid)) return true;
    }
    if (rec.glyphName && rec.glyphName.toLowerCase().indexOf(ql) !== -1) return true;
    if (rec.label && rec.label.toLowerCase().indexOf(ql) !== -1) return true;
    if (rec.shortName && rec.shortName.toLowerCase().indexOf(ql) !== -1) return true;
    if (rec.fullName && rec.fullName.toLowerCase().indexOf(ql) !== -1) return true;
    if (rec.note && rec.note.toLowerCase().indexOf(ql) !== -1) return true;

    if (rec.seq) {
      var normHex = ql.replace(/u\+|\\u|0x/g, '').trim();
      var hexStr = U.formatHexSeq(rec.seq).toLowerCase();
      if (normHex && hexStr.indexOf(normHex) !== -1) return true;
      var shortStr = U.formatShortNameSeq(rec.seq).toLowerCase();
      var tokens = ql.split(/\s+/).filter(Boolean);
      var allTokMatch = tokens.length > 0 && tokens.every(function (t) {
        return shortStr.indexOf(t) !== -1 || hexStr.indexOf(t.replace(/u\+|\\u|0x/g, '')) !== -1;
      });
      if (allTokMatch) return true;
    }

    return false;
  }

  // =========================================================================
  // Tile & Tab Renderers
  // =========================================================================

  function renderGlyphTileHtml(item, opts) {
    opts = opts || {};
    var key = registerInspect(item);
    var isMissing = item.present === false;
    var stageHtml = '';

    if (isMissing) {
      stageHtml = state.data.makeSvgMarkup(0, { guides: false });
    } else if (opts.forceSvg) {
      // Atlas mode: always render SVG outline frame (empty outline shows concise label)
      if (item.svgPath) {
        stageHtml = state.data.makeSvgMarkup(item.gid, { guides: false });
      } else {
        var emptyLabel = item.isInvisible && item.cp !== null ? U.shortName(item.cp) : 'empty';
        stageHtml = '<span class="ctrl-badge">' + U.escapeHtml(emptyLabel) + '</span>';
      }
    } else if (item.isInvisible) {
      stageHtml = '<span class="ctrl-badge">' + U.escapeHtml(item.shortName || U.shortName(item.cp)) + '</span>';
    } else if (item.isCombining) {
      stageHtml = state.data.makeSvgMarkup(item.gid, {
        dottedCircle: true,
        cp: item.cp,
        guides: false
      });
    } else {
      stageHtml = '<span class="specimen-text" lang="ml">' + U.escapeHtml(item.seq) + '</span>';
    }

    var tileCls = 'glyph-tile';
    if (isMissing) tileCls += ' is-missing';
    if (opts.tallStack || item.tallStack) tileCls += ' is-tall';
    if (!opts.anchorHtml && !opts.anchorText) tileCls += ' is-glyph-only';

    var anchorHtml = '';
    if (opts.anchorHtml) {
      anchorHtml = opts.anchorHtml;
    } else if (opts.anchorText) {
      anchorHtml = '<span class="tile-anchor">' + U.escapeHtml(opts.anchorText) + '</span>';
    }

    return (
      '<button type="button" class="' + tileCls + '" data-inspect-id="' + key + '">' +
      (isMissing ? '<span class="tile-badge-corner">Missing</span>' : '') +
      '<span class="tile-stage">' + stageHtml + '</span>' +
      anchorHtml +
      '</button>'
    );
  }

  function renderCharactersTab() {
    var d = state.data;
    var q = state.searchQuery;
    var html = [];
    var s = d.summary;

    var anyMlShown = false;
    var mlParts = [];
    d.malayalamGroups.forEach(function (grp) {
      var filtered = grp.items.filter(function (it) { return matchesSearch(it, q); });
      if (q && filtered.length === 0) return;
      anyMlShown = true;
      var grpPresent = filtered.filter(function (it) { return it.present; }).length;
      var incomplete = grpPresent < filtered.length;
      var countHtml = incomplete
        ? '<span class="section-count is-err">' + grpPresent + ' / ' + filtered.length + '</span>'
        : '<span class="section-count">' + filtered.length + '</span>';
      var slug = CHAR_GROUP_SLUGS[grp.id] || grp.id;
      var anchorId = 'sec-characters-' + slug;
      var secHash = 'characters/' + slug;
      mlParts.push('<div class="section-block" id="' + U.escapeHtml(anchorId) + '">');
      mlParts.push(
        '<div class="section-head"><h2 class="section-title">' + U.escapeHtml(grp.title) +
        sectionAnchorHtml(secHash, grp.title) + '</h2>' +
        countHtml + '</div>'
      );
      mlParts.push('<div class="tile-grid">');
      filtered.forEach(function (it) {
        mlParts.push(renderGlyphTileHtml(it, { anchorText: it.hex }));
      });
      mlParts.push('</div></div>');
    });

    if (anyMlShown) {
      var mlComplete = s.mlPresent === s.mlTotal;
      html.push(
        '<div class="block-banner">' +
        '<span>Unicode 17.0 Malayalam</span>' +
        '<span class="section-count' + (mlComplete ? '' : ' is-err') + '">' + s.mlPresent + ' / ' + s.mlTotal + '</span>' +
        '</div>'
      );
      html.push(mlParts.join(''));
    }

    var filteredNonMl = d.nonMalayalamItems.filter(function (it) { return matchesSearch(it, q); });
    if (!q || filteredNonMl.length > 0) {
      html.push('<div class="section-block" id="sec-characters-latin">');
      html.push(
        '<div class="section-head"><h2 class="section-title">Latin, digits &amp; symbols' +
        sectionAnchorHtml('characters/latin', 'Latin, digits & symbols') + '</h2>' +
        '<span class="section-count">' + filteredNonMl.length + '</span></div>'
      );
      html.push('<div class="tile-grid">');
      filteredNonMl.forEach(function (it) {
        html.push(renderGlyphTileHtml(it, { anchorText: it.hex }));
      });
      html.push('</div></div>');
    }

    if (html.length === 0) {
      html.push('<div class="empty-state">No characters match "' + U.escapeHtml(q) + '".</div>');
    }
    panels.characters.innerHTML = html.join('');
  }

  function renderConjunctsTab() {
    var d = state.data;
    var q = state.searchQuery;
    var html = [];

    d.conjunctSections.forEach(function (sec) {
      var filtered = sec.items.filter(function (it) { return matchesSearch(it, q); });
      if (q && filtered.length === 0) return;
      var slug = LIG_SECTION_SLUGS[sec.id] || sec.id;
      var anchorId = 'sec-ligatures-' + slug;
      var secHash = 'ligatures/' + slug;
      html.push('<div class="section-block" id="' + U.escapeHtml(anchorId) + '">');
      html.push(
        '<div class="section-head"><h2 class="section-title">' + U.escapeHtml(sec.title) +
        sectionAnchorHtml(secHash, sec.title) + '</h2>' +
        '<span class="section-count">' + filtered.length + '</span></div>'
      );
      html.push('<div class="tile-grid is-lig">');
      filtered.forEach(function (it) {
        html.push(renderGlyphTileHtml(it));
      });
      html.push('</div></div>');
    });

    if (html.length === 0) {
      html.push('<div class="empty-state">No ligatures match "' + U.escapeHtml(q) + '".</div>');
    }
    panels.conjuncts.innerHTML = html.join('');
  }

  function renderFourWayRowHtml(row) {
    var cellsHtml = row.cells.map(function (c) {
      if (!c) {
        return '<td class="matrix-cell is-empty" aria-label="Not applicable">·</td>';
      }
      var key = registerInspect({
        seq: c.seq,
        gid: c.gid,
        glyphName: c.glyphName,
        feature: c.feature,
        present: c.present,
        note: 'Way ' + c.way + ' · ' + c.note
      });
      return (
        '<td class="matrix-cell">' +
        '<button type="button" class="matrix-btn" data-inspect-id="' + key + '">' +
        '<span class="specimen-text" lang="ml">' + U.escapeHtml(c.seq) + '</span>' +
        '</button>' +
        '</td>'
      );
    }).join('');

    return (
      '<tr>' +
      '<th scope="row" class="matrix-row-label"><span class="row-base-glyph" lang="ml">' + U.escapeHtml(row.baseSeq) + '</span></th>' +
      cellsHtml +
      '</tr>'
    );
  }

  function renderJoinerSection(slug, title, items, q, gridClass) {
    if (!items || items.length === 0) return '';
    var filtered = items.filter(function (it) { return matchesSearch(it, q); });
    if (q && filtered.length === 0) return '';
    var anchorId = 'sec-joiners-' + slug;
    var secHash = 'joiners/' + slug;
    var parts = ['<div class="section-block" id="' + U.escapeHtml(anchorId) + '">'];
    parts.push(
      '<div class="section-head"><h2 class="section-title">' + U.escapeHtml(title) +
      sectionAnchorHtml(secHash, title) + '</h2>' +
      '<span class="section-count">' + filtered.length + '</span></div>'
    );
    parts.push('<div class="tile-grid ' + (gridClass || 'is-lig') + '">');
    filtered.forEach(function (it) {
      parts.push(renderGlyphTileHtml(it));
    });
    parts.push('</div></div>');
    return parts.join('');
  }

  function renderFourWayTab() {
    var d = state.data;
    var q = state.searchQuery;
    var html = [];

    html.push(
      '<div class="filter-bar" role="tablist" aria-label="Joiner views">' +
      '<button type="button" class="filter-pill' + (state.joinerView === 'forms' ? ' is-active' : '') + '" data-joiner-view="forms">Subscripts, signs &amp; marks</button>' +
      '<button type="button" class="filter-pill' + (state.joinerView === 'ra' ? ' is-active' : '') + '" data-joiner-view="ra">ര in four forms</button>' +
      '</div>'
    );

    if (state.joinerView === 'forms') {
      var j = d.joiners;
      var body = JOINER_SECTIONS.map(function (sec) {
        return renderJoinerSection(sec.slug, sec.title, j[sec.key], q, sec.gridClass);
      }).join('');
      if (!body) {
        html.push('<div class="empty-state">No joiner forms match "' + U.escapeHtml(q) + '".</div>');
      } else {
        html.push(body);
      }
    } else {
      function rowMatches(row) {
        if (!q) return true;
        if (matchesSearch({ seq: row.baseSeq, label: row.label }, q)) return true;
        return row.cells.some(function (c) { return c && matchesSearch(c, q); });
      }
      var groups = RA_GROUPS.map(function (g) {
        return { slug: g.slug, title: g.title, rows: d.fourWay[g.key].filter(rowMatches) };
      }).filter(function (g) { return g.rows.length > 0; });

      if (groups.length === 0) {
        html.push('<div class="empty-state">No rows match "' + U.escapeHtml(q) + '".</div>');
      } else {
        var tbodyParts = groups.map(function (g) {
          var anchorId = 'sec-joiners-' + g.slug;
          var secHash = 'joiners/' + g.slug;
          return (
            '<tr class="matrix-group-row" id="' + U.escapeHtml(anchorId) + '"><th colspan="5">' +
            '<div class="matrix-group-inner">' +
            '<span>' + U.escapeHtml(g.title) + sectionAnchorHtml(secHash, 'ര in four forms: ' + g.title) + '</span>' +
            '<span class="section-count">' + g.rows.length + '</span>' +
            '</div>' +
            '</th></tr>' +
            g.rows.map(renderFourWayRowHtml).join('')
          );
        });
        html.push(
          '<div class="matrix-table-wrap"><table class="matrix-table">' +
          '<thead><tr>' +
            '<th class="col-base">Base</th>' +
            '<th>Connected <span class="th-sub">X + ◌് + ര (chillus: X + ര)</span></th>' +
            '<th>Subscript <span class="th-sub">X + ZWJ + ◌് + ര</span></th>' +
            '<th>Separate <span class="th-sub">X + ZWNJ + ◌് + ര</span></th>' +
            '<th>Explicit <span class="th-sub">X + ◌് + ZWNJ + ര</span></th>' +
          '</tr></thead>' +
          '<tbody>' + tbodyParts.join('') + '</tbody>' +
          '</table></div>'
        );
      }
    }

    panels.fourway.innerHTML = html.join('');
  }

  function renderGlyphsTab() {
    var d = state.data;
    var q = state.searchQuery;
    var counts = d.glyphRoleCounts;
    var html = [];

    var roleDefs = [
      { id: 'all', label: 'All', n: null },
      { id: 'mapped', label: 'Mapped', n: counts.mapped },
      { id: 'ligature', label: 'Ligatures', n: counts.ligature },
      { id: 'contextual', label: 'Contextual', n: counts.contextual },
      { id: 'component', label: 'Components', n: counts.component }
    ];
    if (counts.orphan > 0) {
      roleDefs.push({ id: 'orphan', label: 'Orphans', n: counts.orphan });
    }

    html.push('<div class="filter-bar">');
    roleDefs.forEach(function (r) {
      html.push(
        '<button type="button" class="filter-pill' + (state.glyphFilter === r.id ? ' is-active' : '') + '" data-glyph-filter="' + r.id + '">' +
        U.escapeHtml(r.label) + (r.n !== null ? ' <span class="pill-n">' + r.n + '</span>' : '') + '</button>'
      );
    });
    html.push('</div>');

    var filtered = d.allGlyphs.filter(function (g) {
      if (state.glyphFilter !== 'all' && g.role !== state.glyphFilter) return false;
      return matchesSearch({ gid: g.gid, glyphName: g.glyphName, seq: g.seq, label: g.provenance }, q);
    });

    if (filtered.length === 0) {
      html.push('<div class="empty-state">No glyphs match the current filter.</div>');
    } else {
      html.push('<div class="tile-grid is-atlas">');
      filtered.forEach(function (g) {
        var rec = {
          isAtlas: true,
          gid: g.gid,
          glyphName: g.glyphName,
          gdefLabel: g.gdefLabel,
          seq: g.seq,
          cp: g.cps.length > 0 ? g.cps[0] : null,
          isCombining: g.cps.length > 0 ? U.isCombiningMark(g.cps[0]) : false,
          isInvisible: g.cps.length > 0 ? U.isInvisibleControl(g.cps[0]) : false,
          present: true,
          feature: g.feature,
          note: g.provenance,
          advanceWidth: g.advanceWidth,
          lsb: g.lsb,
          bbox: g.bbox,
          isComposite: g.isComposite,
          svgPath: g.svgPath
        };
        var anchorHtml =
          '<span class="tile-anchor is-wrap">' +
          '<span class="tile-gid">#' + g.gid + '</span> ' +
          '<span class="tile-gname">' + U.escapeHtml(g.glyphName) + '</span>' +
          '</span>';
        html.push(renderGlyphTileHtml(rec, { forceSvg: true, anchorHtml: anchorHtml }));
      });
      html.push('</div>');
    }

    panels.glyphs.innerHTML = html.join('');
  }

  function renderSandboxDissector(text) {
    var cmap = state.font ? state.font.cmap.cpToGid : null;
    var cps = U.toCodePoints(text);
    var missingCount = 0;
    if (cmap) {
      cps.forEach(function (cp) {
        if (!cmap.has(cp) && !U.isInvisibleControl(cp) && cp !== 0x0A && cp !== 0x0D && cp !== 0x09) {
          missingCount++;
        }
      });
    }
    var summaryText = cps.length + ' code points' +
      (missingCount > 0 ? ' · <strong class="is-err">' + missingCount + ' unmapped</strong>' : '');
    var slice = text.slice(0, 180);
    return (
      '<div class="sandbox-dissect-head">' + summaryText + '</div>' +
      '<div class="cp-strip">' + U.renderCpGridHtml(slice, cmap) + '</div>' +
      (text.length > 180 ? '<p class="dissect-cap">Showing first 180 code units.</p>' : '')
    );
  }

  function renderSandboxTab() {
    var d = state.data;
    var text = state.sandboxText || d.defaultSampleText;
    var sizes = [15, 20, 26, 36, 48, 64];
    var waterfallHtml = sizes.map(function (sz) {
      return (
        '<div class="waterfall-row">' +
          '<span class="waterfall-size">' + sz + 'px</span>' +
          '<div class="waterfall-text" lang="ml" style="font-size:' + sz + 'px">' + U.escapeHtml(text) + '</div>' +
        '</div>'
      );
    }).join('');

    panels.sandbox.innerHTML =
      '<div class="sandbox-box">' +
        '<textarea id="sandbox-input" class="sandbox-input" lang="ml" spellcheck="false" aria-label="Type or paste Malayalam text to test in Sulekha">' + U.escapeHtml(text) + '</textarea>' +
        '<div id="sandbox-dissect" class="sandbox-dissect">' + renderSandboxDissector(text) + '</div>' +
      '</div>' +
      '<div id="waterfall-list" class="waterfall-list">' + waterfallHtml + '</div>';
  }

  function renderIntroTab() {
    var d = state.data;
    var s = d.summary;
    var html = [];

    function specimenBtn(spec) {
      var key = registerInspect({
        seq: spec.seq,
        note: spec.popNote || spec.caption || spec.label,
        feature: spec.feature || '',
        present: true
      });
      var badgeCls = spec.badgeTone ? (' is-' + spec.badgeTone) : '';
      var badgeHtml = spec.badge
        ? '<span class="intro-badge' + badgeCls + '">' + U.escapeHtml(spec.badge) + '</span>'
        : '';
      var seqLine = spec.seqLabel
        ? '<span class="intro-card-seq">' + U.escapeHtml(spec.seqLabel) + '</span>'
        : '';
      var capLine = spec.caption
        ? '<span class="intro-card-cap">' + U.escapeHtml(spec.caption) + '</span>'
        : '';
      var cardCls = 'intro-card' + (spec.tall ? ' is-tall' : '') + (spec.badgeTone === 'warn' ? ' is-warn' : '');
      return (
        '<button type="button" class="' + cardCls + '" data-inspect-id="' + key + '">' +
          '<span class="intro-card-top">' +
            '<span class="intro-card-label">' + U.escapeHtml(spec.label) + '</span>' +
            badgeHtml +
          '</span>' +
          '<span class="intro-card-stage">' +
            '<span class="specimen-text" lang="ml">' + U.escapeHtml(spec.seq) + '</span>' +
          '</span>' +
          seqLine +
          capLine +
        '</button>'
      );
    }

    function openPrinciple(idx, leadHtml) {
      var sec = INTRO_SECTIONS[idx];
      var num = '0' + (idx + 1);
      var anchorId = 'sec-intro-' + sec.slug;
      var secHash = 'intro/' + sec.slug;
      return (
        '<article class="section-block intro-principle" id="' + U.escapeHtml(anchorId) + '">' +
          '<div class="section-head">' +
            '<h2 class="section-title"><span class="principle-num">' + num + '</span>' +
              U.escapeHtml(sec.title) + sectionAnchorHtml(secHash, sec.title) +
            '</h2>' +
          '</div>' +
          '<p class="principle-lead">' + leadHtml + '</p>'
      );
    }

    function exploreRow(links) {
      var items = links.map(function (ln) {
        return '<a class="intro-explore-link" href="#' + U.escapeHtml(ln.hash) + '">' + U.escapeHtml(ln.label) + ' &rarr;</a>';
      }).join('');
      return '<div class="intro-explore">' + items + '</div></article>';
    }

    // ------------------------------------------------------------------
    // Editorial Hero & Dynamic Metrics Strip
    // ------------------------------------------------------------------
    var tocLinks = INTRO_SECTIONS.map(function (sec, idx) {
      return (
        '<a class="intro-toc-link" href="#intro/' + U.escapeHtml(sec.slug) + '">' +
        '<span class="toc-num">0' + (idx + 1) + '</span> ' + U.escapeHtml(sec.short) + '</a>'
      );
    }).join('');

    function ms(s) {
      return '<bdi class="ml-sign" lang="ml">' + s + '</bdi>';
    }

    html.push(
      '<section class="intro-hero">' +
        '<div class="intro-hero-main">' +
          '<div class="intro-display" lang="ml" aria-hidden="true">സുലേഖ<span class="intro-display-sep">·</span>അക്ഷരശുദ്ധിയും വ്യക്തതയും</div>' +
          '<p class="intro-lead">' +
            '<strong>Sulekha</strong> is an open-source Malayalam typeface derived from ' +
            '<a href="https://rachana.org.in/fonts.html#Lekha" target="_blank" rel="noopener">RIT-Lekha</a> ' +
            '(designed by Rahul Radhakrishnan for the Rachana Institute of Typography). ' +
            'It combines the 2022 Malayalam orthography reform (<strong>Lipi 22</strong>) and traditional ' +
            ms('\u0D41') + ' [U+0D41] / ' + ms('\u0D42') + ' [U+0D42] vowel ligatures with complete Unicode 17.0 block coverage, strict primary-encoding ' +
            'inspection, and a uniform joiner grammar built directly into a single self-contained ' +
            '<code>Sulekha.sfd</code> source, with derived <strong>Sulekha 2022</strong> (detached ' + ms('\u0D41') + '/' + ms('\u0D42') + ' handles) ' +
            'and <strong>Sulekha 1971</strong> (detached ' + ms('\u0D41') + ', ' + ms('\u0D42') + ', ' + ms('\u0D43') + ', and ' + ms('\u0D4D\u0D30') + ') editions built from that same source.' +
          '</p>' +
          '<p class="intro-hint">Every Malayalam example below renders live from the loaded font file. Click any example to inspect its exact Unicode code points and copy it.</p>' +
        '</div>' +
        '<div class="intro-metrics">' +
          '<a class="intro-metric" href="#characters/vowels">' +
            '<span class="metric-val">' + s.mlPresent + '/' + s.mlTotal + '</span>' +
            '<span class="metric-lbl">Unicode 17.0 Malayalam</span>' +
          '</a>' +
          '<a class="intro-metric" href="#ligatures/conjuncts">' +
            '<span class="metric-val">' + s.ligatureCount + '</span>' +
            '<span class="metric-lbl">Ligatures &amp; conjuncts</span>' +
          '</a>' +
          '<a class="intro-metric" href="#joiners/ra">' +
            '<span class="metric-val">' + (d.ligSeqToRec.has('\u0D15\u0D4D\u0D30') ? '4-way' : '3-way') + '</span>' +
            '<span class="metric-lbl">Uniform + ര &amp; joiner rules</span>' +
          '</a>' +
          '<a class="intro-metric" href="#glyphs">' +
            '<span class="metric-val">' + s.numGlyphs + '</span>' +
            '<span class="metric-lbl">Glyphs · ' + s.gsubLookups + ' GSUB / ' + s.gposLookups + ' GPOS</span>' +
          '</a>' +
        '</div>' +
        '<nav class="intro-toc" aria-label="Design principles">' + tocLinks + '</nav>' +
      '</section>'
    );

    // ------------------------------------------------------------------
    // 01. Complete Unicode 17.0 Malayalam Coverage
    // ------------------------------------------------------------------
    html.push(openPrinciple(
      0,
      'Every assigned character in the Unicode 17.0 Malayalam block (<code>U+0D00</code> to <code>U+0D7F</code>, ' +
      '<strong>' + s.mlPresent + '/' + s.mlTotal + '</strong>) is drawn natively in Sulekha rather than falling back ' +
      'to a mismatched system font. Modern text sits side by side with archaic alveolar letters, historical marks, ' +
      'all nine atomic chillus, vocalic letters, traditional numerals, and fractions.'
    ));
    html.push('<div class="intro-card-grid">');
    [
      { label: 'Dot reph mark', badge: 'abvm', seq: '\u0D2D\u0D3E\u0D4E\u0D2F\u0D4D\u0D2F', seqLabel: 'ഭ + ◌ാ + ◌ൎ [0D4E] + യ്യ', caption: 'Centered above host via GPOS abvm', feature: 'abvm' },
      { label: 'Archaic consonants', seq: '\u0D29 \u0D3A', seqLabel: 'ഩ [0D29] · ഺ [0D3A]', caption: 'Alveolar NNNA and TTTA drawn in matching stroke weight' },
      { label: 'Archaic chillus', seq: '\u0D54 \u0D55 \u0D56', seqLabel: 'ൔ [0D54] · ൕ [0D55] · ൖ [0D56]', caption: 'Atomic chillus M, Y, and LLL alongside ൺ to ൿ' },
      { label: 'Vocalic letters', seq: '\u0D0C \u0D60 \u0D61', seqLabel: 'ഌ [0D0C] · ൠ [0D60] · ൡ [0D61]', caption: 'Complete vocalic letters and below-base signs' },
      { label: 'Traditional numerals', seq: '\u0D70 \u0D71 \u0D72', seqLabel: '൰ [0D70] · ൱ [0D71] · ൲ [0D72]', caption: 'Archaic signs for 10, 100, and 1000' },
      { label: 'Traditional fractions', seq: '\u0D73 \u0D74 \u0D75', seqLabel: '൳ [0D73] · ൴ [0D74] · ൵ [0D75]', caption: 'Quarter, half, and three-quarters (plus ൘ to ൞)' }
    ].forEach(function (ex) { html.push(specimenBtn(ex)); });
    html.push('</div>');
    html.push(exploreRow([
      { hash: 'characters/vowels', label: 'Browse all ' + s.mlTotal + ' Malayalam characters' },
      { hash: 'characters/chillus', label: 'Atomic chillus' },
      { hash: 'characters/fractions', label: 'Fractions & numerals' }
    ]));

    // ------------------------------------------------------------------
    // 02. Readable Lipi 22 Conjuncts, Minimal Vertical Stacking
    // ------------------------------------------------------------------
    html.push(openPrinciple(
      1,
      'Sulekha follows the 2022 Malayalam orthography reform (<strong>Lipi 22</strong>): it keeps the widely recognized ' +
      'conjuncts while avoiding uncommon vertical stacking ligatures unless a form is in frequent everyday use. ' +
      'For example, common geminate <code>ല്ല</code> ligates naturally, whereas uncommon base-<code>ല</code> clusters ' +
      'render linearly with a clear chandrakkala ◌് [U+0D4D] by default and stack vertically only when requested with ' +
      '<code>ZWJ [U+200D]</code>.'
    ));
    html.push('<div class="intro-card-grid">');
    [
      { label: 'Common conjuncts', badge: 'Default', badgeTone: 'teal', seq: '\u0D15\u0D4D\u0D37 \u0D7B\u0D4D\u0D31 \u0D2E\u0D4D\u0D2A', seqLabel: 'ക്ഷ · ൻ്റ · മ്പ', caption: 'Core Lipi 22 conjuncts ligate cleanly', feature: 'akhn' },
      { label: 'Common geminate', badge: 'Default', badgeTone: 'teal', seq: '\u0D32\u0D4D\u0D32', seqLabel: 'ല + ◌് + ല', caption: 'Frequent double ല്ല retained as a ligature', feature: 'akhn' },
      { label: 'Base-ല linear default', badge: 'Default', seq: '\u0D32\u0D4D\u0D15', seqLabel: 'ല + ◌് + ക', caption: 'Stays linear (ല് + ക) for clear body-size legibility' },
      { label: 'Base-ല on-demand stack', badge: 'ZWJ', badgeTone: 'teal', seq: '\u0D32\u200D\u0D4D\u0D15', seqLabel: 'ല + ZWJ + ◌് + ക', caption: 'Vertical stack available whenever explicitly requested', feature: 'blwm' },
      { label: 'Linear ല്പ default', badge: 'Default', seq: '\u0D32\u0D4D\u0D2A', seqLabel: 'ല + ◌് + പ', caption: 'Same minimal-stacking rule across ല്ഗ, ല്ച, ല്ത, ല്പ, ല്മ' },
      { label: 'Stacked ല‍്പ on demand', badge: 'ZWJ', badgeTone: 'teal', seq: '\u0D32\u200D\u0D4D\u0D2A', seqLabel: 'ല + ZWJ + ◌് + പ', caption: 'Full untransformed subscript പ tucked below ല', feature: 'blwm' }
    ].forEach(function (ex) { html.push(specimenBtn(ex)); });
    html.push('</div>');
    html.push(exploreRow([
      { hash: 'ligatures/conjuncts', label: 'All 2- & 3-consonant conjuncts' },
      { hash: 'ligatures/doubles', label: 'Double consonants' },
      { hash: 'joiners/subscripts', label: 'All 38 on-demand subscripts' }
    ]));

    // ------------------------------------------------------------------
    // 03. Traditional ◌ു, ◌ൂ, and ◌ൃ Vowel Ligatures Preserved
    // ------------------------------------------------------------------
    html.push(openPrinciple(
      2,
      'Unlike reformed-only fonts that detach every ◌ു [U+0D41] and ◌ൂ [U+0D42] sign, Sulekha preserves traditional ' +
      'cursive vowel-sign ligatures by default across single consonants, conjuncts, and ◌്ര / ◌്ല clusters. ' +
      'When teaching or illustrating standalone components, inserting <code>ZWNJ [U+200C]</code> cleanly detaches the vowel sign.'
    ));
    html.push('<div class="intro-card-grid">');
    [
      { label: 'Consonant + ◌ു', badge: 'Default', badgeTone: 'teal', seq: '\u0D15\u0D41', seqLabel: 'ക + ◌ു [0D41]', caption: 'Traditional joined loop form', feature: 'psts' },
      { label: 'Detached ◌ു', badge: 'ZWNJ', seq: '\u0D15\u200C\u0D41', seqLabel: 'ക + ZWNJ + ◌ു', caption: 'Cleanly separated sign without spurious box', feature: 'calt' },
      { label: 'Consonant + ◌ൂ', badge: 'Default', badgeTone: 'teal', seq: '\u0D15\u0D42', seqLabel: 'ക + ◌ൂ [0D42]', caption: 'Traditional long-vowel ligature', feature: 'psts' },
      { label: 'Detached ◌ൂ', badge: 'ZWNJ', seq: '\u0D15\u200C\u0D42', seqLabel: 'ക + ZWNJ + ◌ൂ', caption: 'Explicit disconnected sign on demand', feature: 'calt' },
      { label: 'Cluster + ◌ു / ◌ൂ', badge: 'psts', badgeTone: 'teal', seq: '\u0D15\u0D4D\u0D2F\u0D41 \u0D1B\u0D4D\u0D30\u0D41 \u0D2A\u0D4D\u0D32\u0D41', seqLabel: 'ക്യു · ഛ്രു · പ്ലു', caption: 'Post-base vowel ligatures across ◌്യ, ◌്ര, and ◌്ല', feature: 'psts' },
      { label: 'Deep cluster + ◌ു', badge: 'psts', badgeTone: 'teal', seq: '\u0D15\u0D4D\u0D15\u0D4D\u0D30\u0D41 \u0D28\u0D4D\u0D30\u0D42 \u0D15\u0D43', seqLabel: 'ക്ക്രു · ന്രൂ · കൃ', caption: 'Preserved on stacked conjuncts and vocalic ◌ൃ', feature: 'psts' }
    ].forEach(function (ex) { html.push(specimenBtn(ex)); });
    html.push('</div>');
    html.push(exploreRow([
      { hash: 'ligatures/vowel-u', label: 'All ◌ു ligatures' },
      { hash: 'ligatures/vowel-uu', label: 'All ◌ൂ ligatures' },
      { hash: 'ligatures/vowel-r', label: 'Vocalic ◌ൃ ligatures' },
      { hash: 'joiners/disconnected-signs', label: 'Disconnected signs' }
    ]));

    // ------------------------------------------------------------------
    // 04. Strict Primary Unicode & Live Sequence Inspection
    // ------------------------------------------------------------------
    html.push(openPrinciple(
      3,
      'Visually identical legacy encodings and stray invisible joiners silently break search, sorting, and NLP corpora. ' +
      'Sulekha accepts only primary Unicode sequences for chillus and <code>ൻ്റ</code>, and renders any non-participating ' +
      '<code>ZWJ [U+200D]</code> (<code>+/J</code> box) or <code>ZWNJ [U+200C]</code> (<code>×/N</code> box) visibly so ' +
      'hidden encoding defects stand out immediately while reading.'
    ));

    var inspectRows = [
      {
        rule: 'NTA conjunct (ൻ്റ)',
        valid: { seq: '\u0D7B\u0D4D\u0D31', seqLabel: 'ൻ [0D7B] + ◌് + റ', desc: 'Primary Unicode sequence ligates cleanly', feature: 'akhn' },
        invalid: { seq: '\u0D28\u0D4D\u0D31', seqLabel: 'ന [0D28] + ◌് + റ', desc: 'Legacy sequence stays unligated (ന് + റ)' }
      },
      {
        rule: 'Atomic chillus',
        valid: { seq: '\u0D7B', seqLabel: 'ൻ [0D7B]', desc: 'Atomic Unicode 5.1+ code point renders cleanly' },
        invalid: { seq: '\u0D28\u0D4D\u200D', seqLabel: 'ന + ◌് + ZWJ [200D]', desc: 'Legacy ZWJ chillu does not ligate; shows +/J box', feature: 'calt' }
      },
      {
        rule: 'ZWNJ participation',
        valid: { seq: '\u0D15\u0D4D\u200C\u0D30', seqLabel: 'ക + ◌് + ZWNJ + ര', desc: 'ZWNJ breaks ക്ര ligature and disappears cleanly', feature: 'calt' },
        invalid: { seq: '\u0D39\u0D4D\u200C\u0D39', seqLabel: 'ഹ + ◌് + ZWNJ + ഹ', desc: 'ഹ+ഹ never ligates; redundant ZWNJ shows ×/N box', feature: 'calt' }
      },
      {
        rule: 'Stray word-final or sign ZWNJ',
        valid: { seq: '\u0D06\u0D23\u0D4D', seqLabel: 'ആ + ണ + ◌്', desc: 'Plain word-final chandrakkala needs no ZWNJ' },
        invalid: { seq: '\u0D06\u0D23\u0D4D\u200C', seqLabel: 'ആ + ണ + ◌് + ZWNJ', desc: 'Spurious trailing ZWNJ exposed as ×/N box', feature: 'calt' }
      }
    ];

    function inspectCellBtn(item, isWarn) {
      var key = registerInspect({
        seq: item.seq,
        note: item.desc,
        feature: item.feature || '',
        present: true
      });
      return (
        '<button type="button" class="intro-cmp-btn' + (isWarn ? ' is-warn' : '') + '" data-inspect-id="' + key + '">' +
          '<span class="specimen-text" lang="ml">' + U.escapeHtml(item.seq) + '</span>' +
          '<span class="intro-cmp-meta">' +
            '<span class="intro-cmp-seq">' + U.escapeHtml(item.seqLabel) + '</span>' +
            '<span class="intro-cmp-desc">' + U.escapeHtml(item.desc) + '</span>' +
          '</span>' +
        '</button>'
      );
    }

    html.push(
      '<div class="matrix-table-wrap intro-cmp-wrap"><table class="intro-cmp-table">' +
        '<thead><tr>' +
          '<th class="col-rule">Rule</th>' +
          '<th>Primary / valid sequence</th>' +
          '<th>Non-primary or spurious joiner</th>' +
        '</tr></thead>' +
        '<tbody>' +
        inspectRows.map(function (r) {
          return (
            '<tr>' +
              '<th scope="row" class="intro-cmp-rule">' + U.escapeHtml(r.rule) + '</th>' +
              '<td>' + inspectCellBtn(r.valid, false) + '</td>' +
              '<td>' + inspectCellBtn(r.invalid, true) + '</td>' +
            '</tr>'
          );
        }).join('') +
        '</tbody>' +
      '</table></div>'
    );
    html.push(exploreRow([
      { hash: 'joiners/sequence-inspection', label: 'Sequence inspection (non-primary & spurious joiners)' }
    ]));

    // ------------------------------------------------------------------
    // 05. Complete 4-Way Distinction for + ര [U+0D30]
    // ------------------------------------------------------------------
    html.push(openPrinciple(
      4,
      'Going beyond standard Unicode 17.0 shaping, Sulekha supports four distinct visual renderings of ' +
      '<code>+ ര [U+0D30]</code> uniformly across all 38 consonants, all 68 ligated conjuncts (keeping conjuncts ' +
      'intact instead of splitting them), unligated clusters, chillus, and horizontal <code>റ\u200Dറ\u0D4D\u0D30</code>.'
    ));

    var raDemoHosts = [
      { base: '\u0D15', kind: 'Single consonant', isChillu: false },
      { base: '\u0D15\u0D4D\u0D37', kind: 'Horizontal conjunct', isChillu: false },
      { base: '\u0D7B\u0D4D\u0D31', kind: 'Stacked conjunct', isChillu: false },
      { base: '\u0D7B', kind: 'Chillu', isChillu: true }
    ];

    function raDemoCell(base, way, isChillu) {
      if (way === 4 && isChillu) {
        return '<td class="matrix-cell is-empty" aria-label="Not applicable">·</td>';
      }
      var seq = '';
      var note = '';
      var feat = '';
      if (way === 1) {
        seq = isChillu ? (base + '\u0D30') : (base + '\u0D4D\u0D30');
        note = isChillu ? 'Way 1 · Chillu + ര' : 'Way 1 · Connected / wrapped ◌്ര';
        feat = isChillu ? '' : 'pref';
      } else if (way === 2) {
        seq = base + '\u200D\u0D4D\u0D30';
        note = 'Way 2 · Full untransformed subscript ര (ZWJ)';
        feat = 'blwm';
      } else if (way === 3) {
        seq = base + '\u200C\u0D4D\u0D30';
        note = 'Way 3 · Wide disconnected pre-base ◌്ര (ZWNJ)';
        feat = 'calt';
      } else {
        seq = base + '\u0D4D\u200C\u0D30';
        note = 'Way 4 · Explicit chandrakkala + full ര (◌് + ZWNJ)';
        feat = 'calt';
      }
      var key = registerInspect({ seq: seq, note: note, feature: feat, present: true });
      return (
        '<td class="matrix-cell">' +
          '<button type="button" class="matrix-btn" data-inspect-id="' + key + '">' +
            '<span class="specimen-text" lang="ml">' + U.escapeHtml(seq) + '</span>' +
          '</button>' +
        '</td>'
      );
    }

    html.push(
      '<div class="matrix-table-wrap"><table class="matrix-table intro-ra-table">' +
        '<thead><tr>' +
          '<th class="col-base">Base</th>' +
          '<th>1. Connected <span class="th-sub">X + ◌് + ര (chillus: X + ര)</span></th>' +
          '<th>2. Subscript <span class="th-sub">X + ZWJ + ◌് + ര</span></th>' +
          '<th>3. Separate <span class="th-sub">X + ZWNJ + ◌് + ര</span></th>' +
          '<th>4. Explicit <span class="th-sub">X + ◌് + ZWNJ + ര</span></th>' +
        '</tr></thead>' +
        '<tbody>' +
        raDemoHosts.map(function (h) {
          return (
            '<tr>' +
              '<th scope="row" class="matrix-row-label">' +
                '<span class="row-base-glyph" lang="ml">' + U.escapeHtml(h.base) + '</span>' +
                '<span class="intro-base-kind">' + U.escapeHtml(h.kind) + '</span>' +
              '</th>' +
              raDemoCell(h.base, 1, h.isChillu) +
              raDemoCell(h.base, 2, h.isChillu) +
              raDemoCell(h.base, 3, h.isChillu) +
              raDemoCell(h.base, 4, h.isChillu) +
            '</tr>'
          );
        }).join('') +
        '</tbody>' +
      '</table></div>'
    );
    html.push(exploreRow([
      { hash: 'joiners/ra', label: 'Full 122-row ര in four forms matrix' },
      { hash: 'joiners/ra-conjuncts', label: 'Ligated conjuncts + ര' }
    ]));

    // ------------------------------------------------------------------
    // 06. Uniform Joiner Grammar for ല, വ/യ, Chillus & Subscripts
    // ------------------------------------------------------------------
    html.push(openPrinciple(
      5,
      'Instead of memorizing per-glyph exceptions, Sulekha applies one consistent joiner grammar across the entire script: ' +
      '<strong><code>ZWJ [U+200D]</code> before ◌്</strong> stacks a full untransformed subscript beneath any base ' +
      '(all 38 × 38 consonant pairs, plus pre-base vowel hoisting and 3-level stacks); ' +
      '<strong><code>ZWNJ [U+200C]</code> before ◌്</strong> selects the curled or disconnected sign form; and ' +
      '<strong>◌് + <code>ZWNJ</code></strong> forces an explicit visible chandrakkala.'
    ));

    html.push('<div class="intro-subhead">Unified ല [U+0D32] shaping (12 traditional ligatures, linear loanwords, curled or full subscript anywhere)</div>');
    html.push('<div class="intro-card-grid">');
    [
      { label: 'Traditional 12 bases', badge: 'Default', badgeTone: 'teal', seq: '\u0D2A\u0D4D\u0D32', seqLabel: 'പ + ◌് + ല', caption: 'Curled ◌്ല ligature on ക ഗ ത പ ഫ ബ മ ല വ ശ സ ഹ', feature: 'akhn' },
      { label: 'Loanword default', badge: 'Default', seq: '\u0D15\u0D1F\u0D4D\u0D32\u0D31\u0D4D\u0D31\u0D4D', seqLabel: 'കട്ലറ്റ് (ട + ◌് + ല)', caption: 'Other 26 consonants stay explicit by default' },
      { label: 'Curled ◌്ല anywhere', badge: 'ZWNJ', badgeTone: 'teal', seq: '\u0D33\u200C\u0D4D\u0D32', seqLabel: 'ള + ZWNJ + ◌് + ല', caption: 'Below-base curled ◌്ല on all 38 consonants & 9 chillus', feature: 'calt' },
      { label: 'Full subscript ല', badge: 'ZWJ', badgeTone: 'teal', seq: '\u0D33\u200D\u0D4D\u0D32', seqLabel: 'ള + ZWJ + ◌് + ല', caption: 'Untransformed subscript ല below any host', feature: 'blwm' },
      { label: 'Chillu + ല default', badge: 'Default', badgeTone: 'teal', seq: '\u0D7B\u0D4D\u0D32', seqLabel: 'ൻ + ◌് + ല', caption: 'All 9 chillus place full subscript ല below by default', feature: 'blwm' },
      { label: 'Explicit ◌് + ല', badge: '◌്+ZWNJ', seq: '\u0D24\u0D4D\u200C\u0D32', seqLabel: 'ത + ◌് + ZWNJ + ല', caption: 'Breaks even traditional ത്ല into explicit ത + ◌് + ല', feature: 'calt' }
    ].forEach(function (ex) { html.push(specimenBtn(ex)); });
    html.push('</div>');

    html.push('<div class="intro-subhead">Uniform 3-way വ/യ split, chillu subscripts, vowel hoisting &amp; 3-level stacks</div>');
    html.push('<div class="intro-card-grid">');
    [
      { label: 'Vertical ഴ്വ default', badge: 'Default', badgeTone: 'teal', seq: '\u0D34\u0D4D\u0D35', seqLabel: 'ഴ + ◌് + വ', caption: 'Traditional vertical conjunct (same 3-way on വ്വ, യ്യ)', feature: 'akhn' },
      { label: 'Disconnected ◌്വ', badge: 'ZWNJ', seq: '\u0D34\u200C\u0D4D\u0D35', seqLabel: 'ഴ + ZWNJ + ◌് + വ', caption: 'Uniform post-base sign across all 38 consonants', feature: 'calt' },
      { label: 'Subscript വ', badge: 'ZWJ', badgeTone: 'teal', seq: '\u0D34\u200D\u0D4D\u0D35', seqLabel: 'ഴ + ZWJ + ◌് + വ', caption: 'Full untransformed subscript below ഴ', feature: 'blwm' },
      { label: 'Chillu subscripts', badge: 'blwm', badgeTone: 'teal', seq: '\u0D7D\u0D4D\u0D2E \u0D7B\u0D4D\u0D32', seqLabel: 'ൽ + ◌് + മ · ൻ + ◌് + ല', caption: 'Chillu + ◌് + C stacks beneath all 9 chillus (except ൻ്റ)', feature: 'blwm' },
      { label: 'Pre-base vowel hoisting', badge: 'calt', badgeTone: 'teal', seq: '\u0D24\u200D\u0D4D\u0D2A\u0D46 \u0D33\u200C\u0D4D\u0D32\u0D46', seqLabel: 'ത‍്പെ · ള‌്ലെ', caption: '◌െ and ◌ൊ hoist cleanly around host + subscript', feature: 'calt' },
      { label: '3-level mark stacks', badge: 'mkmk', badgeTone: 'teal', seq: '\u0D15\u200D\u0D4D\u0D30\u200D\u0D4D\u0D2F', seqLabel: 'ക + ZWJ+◌്+ര + ZWJ+◌്+യ', caption: 'Second subscript anchors cleanly below the first', feature: 'mkmk', tall: true }
    ].forEach(function (ex) { html.push(specimenBtn(ex)); });
    html.push('</div>');
    html.push(exploreRow([
      { hash: 'joiners/subscripts', label: 'All 38 consonant subscripts' },
      { hash: 'joiners/curled-la', label: '47 curled ല forms' },
      { hash: 'joiners/subscript-la', label: '47 full subscript ല forms' },
      { hash: 'joiners/chillu-stacks', label: 'Hoisting & 3-level stacks' }
    ]));

    // ------------------------------------------------------------------
    // 07. Optical Spacing, Clean Outlines & Self-Contained Source
    // ------------------------------------------------------------------
    html.push(openPrinciple(
      6,
      'All ' + s.gsubLookups + ' GSUB and ' + s.gposLookups + ' GPOS lookups live directly inside ' +
      '<code>Sulekha.sfd</code> with no external patch scripts, so direct FontForge export reproduces the exact published ' +
      'binary. Composite outlines are flattened and winding-verified (0 cutout defects across all ' + s.numGlyphs +
      ' glyphs), and optical spacing lookups tighten ◌്ര beside stacked conjuncts and align above- and below-base marks.'
    ));
    html.push('<div class="intro-card-grid is-4">');
    [
      { label: 'Tightened ◌്ര distance', badge: 'dist', badgeTone: 'teal', seq: '\u0D7B\u0D4D\u0D31\u0D4D\u0D30', seqLabel: 'ൻ്റ + ◌് + ര', caption: 'Mandatory GPOS dist brings ◌്ര close to tall stacks', feature: 'dist' },
      { label: 'Horizontal ററ + ◌്ര', badge: 'calt', badgeTone: 'teal', seq: '\u0D31\u200D\u0D31\u0D4D\u0D30', seqLabel: 'റ + ZWJ + റ + ◌് + ര', caption: 'Encloses old horizontal ററ inside connected ◌്ര', feature: 'calt' },
      { label: 'Optical pair kerning', badge: 'kern', badgeTone: 'teal', seq: '\u0D15\u0D4D\u0D15\u0D4D\u0D2F \u0D15\u0D4D\u0D15\u0D4D\u0D35', seqLabel: 'ക്ക്യ · ക്ക്വ', caption: 'Tuned spacing after tall conjuncts before ◌്യ and ◌്വ', feature: 'kern' },
      { label: 'Above-base mark anchors', badge: 'abvm', badgeTone: 'teal', seq: '\u0D38\u0D42\u0D4E\u0D2F\u0D4D\u0D2F\u0D7B', seqLabel: 'സൂൎയ്യൻ (◌ൎ on യ്യ)', caption: 'Consistent centering over both bases and conjuncts', feature: 'abvm' }
    ].forEach(function (ex) { html.push(specimenBtn(ex)); });
    html.push('</div>');

    html.push(
      '<div class="intro-colophon">' +
        '<div><strong>Attribution &amp; license:</strong> Derived from ' +
        '<a href="https://rachana.org.in/fonts.html#Lekha" target="_blank" rel="noopener">RIT-Lekha</a> ' +
        '(Rachana Institute of Typography, Rahul Radhakrishnan) with archaic outlines adapted from RIT-Rachana. ' +
        'Sulekha modifications by Cibu C. J. Released under the <strong>SIL Open Font License 1.1</strong>.</div>' +
      '</div>'
    );
    html.push(exploreRow([
      { hash: 'glyphs', label: 'Inspect all ' + s.numGlyphs + ' glyph outlines' },
      { hash: 'joiners/rhrh-vowels', label: 'റ‍റ്ര with vowel signs' },
      { hash: 'text', label: 'Type & test in Waterfall' }
    ]));

    panels.intro.innerHTML = html.join('');
  }

  function renderActiveTab() {
    if (!state.data) return;
    Object.keys(panels).forEach(function (t) {
      panels[t].hidden = t !== state.activeTab;
    });
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.setAttribute('aria-selected', btn.dataset.tab === state.activeTab ? 'true' : 'false');
    });
    elSearchWrap.classList.toggle('is-inactive', state.activeTab === 'sandbox' || state.activeTab === 'intro');

    if (!state.mountedTabs[state.activeTab]) {
      if (state.activeTab === 'intro') renderIntroTab();
      else if (state.activeTab === 'characters') renderCharactersTab();
      else if (state.activeTab === 'conjuncts') renderConjunctsTab();
      else if (state.activeTab === 'fourway') renderFourWayTab();
      else if (state.activeTab === 'glyphs') renderGlyphsTab();
      else if (state.activeTab === 'sandbox') renderSandboxTab();
      state.mountedTabs[state.activeTab] = true;
    }
  }

  // =========================================================================
  // Singleton Click/Tap Popover (Specimens, Glyphs Atlas, & Verification Checks)
  // =========================================================================

  function positionPopover(anchorEl) {
    if (window.innerWidth <= 819) return; // mobile bottom sheet
    var rect = anchorEl.getBoundingClientRect();
    var pw = Math.min(372, window.innerWidth - 24);
    var ph = elPopover.getBoundingClientRect().height || 280;
    var stickyEl = document.querySelector('.sticky-bar');
    var minTop = stickyEl ? Math.max(12, Math.round(stickyEl.getBoundingClientRect().bottom) + 8) : 12;
    var left = rect.left + (rect.width / 2) - (pw / 2);
    left = Math.max(12, Math.min(left, window.innerWidth - pw - 12));
    var top = rect.bottom + 8;
    if (top + ph > window.innerHeight - 12) {
      var above = rect.top - ph - 8;
      if (above >= minTop) {
        top = above;
      } else {
        top = Math.max(minTop, Math.min(rect.top, window.innerHeight - ph - 12));
        if (rect.right + 10 + pw <= window.innerWidth - 12) left = rect.right + 10;
        else if (rect.left - 10 - pw >= 12) left = rect.left - 10 - pw;
      }
    }
    elPopover.style.left = Math.round(left) + 'px';
    elPopover.style.top = Math.round(top) + 'px';
  }

  function openChecksPopover(anchorEl) {
    if (!state.data) return;
    if (state.activePopoverMode === 'checks') {
      closePopover();
      return;
    }
    if (state.activeAnchorEl) state.activeAnchorEl.classList.remove('is-selected');
    state.activePopoverMode = 'checks';
    state.activeInspectKey = null;
    state.activeAnchorEl = anchorEl;

    var s = state.data.summary;
    var probes = state.probeSummary || [];
    var passCount = probes.filter(function (p) { return p.ok; }).length;
    var rowsHtml = probes.map(function (p) {
      return (
        '<li class="check-row">' +
          '<span class="check-dot ' + (p.ok ? 'is-ok' : 'is-fail') + '" aria-hidden="true"></span>' +
          '<span class="check-name">' + U.escapeHtml(p.name) + '</span>' +
          '<span class="check-detail">' + U.escapeHtml(p.detail) + '</span>' +
        '</li>'
      );
    }).join('');

    elPopover.innerHTML =
      '<div class="pop-head">' +
        '<div><h3 class="pop-title">Verification checks (' + passCount + '/' + probes.length + ')</h3>' +
        '<div class="pop-sub">' + U.escapeHtml(state.sourceLabel) + '</div></div>' +
        '<button type="button" class="pop-close" id="pop-close" aria-label="Close">&times;</button>' +
      '</div>' +
      '<ul class="check-list">' + rowsHtml + '</ul>' +
      '<div class="pop-meta-grid">' +
        '<span>Version: ' + U.escapeHtml(s.version) + '</span>' +
        '<span>Modified: ' + U.escapeHtml(s.modified || 'n/a') + '</span>' +
        '<span>UPEM: ' + s.unitsPerEm + '</span>' +
        '<span>GSUB / GPOS: ' + s.gsubLookups + ' / ' + s.gposLookups + '</span>' +
      '</div>' +
      '<div class="pop-sha"><span>SHA-256</span><code>' + U.escapeHtml(s.sha256) + '</code></div>';

    elPopover.classList.add('is-open');
    if (anchorEl) positionPopover(anchorEl);
  }

  function openPopover(key, anchorEl) {
    var rec = state.inspectMap.get(key);
    if (!rec || !state.font) return;

    if (state.activeAnchorEl) state.activeAnchorEl.classList.remove('is-selected');
    state.activePopoverMode = 'inspect';
    state.activeInspectKey = key;
    state.activeAnchorEl = anchorEl;
    if (anchorEl) anchorEl.classList.add('is-selected');

    renderPopoverBody(rec);
    elPopover.classList.add('is-open');
    if (anchorEl) positionPopover(anchorEl);
  }

  function renderPopoverBody(rec) {
    var font = state.font;
    var gid = rec.gid;
    if ((gid === null || gid === undefined) && rec.seq) {
      var cps = U.toCodePoints(rec.seq);
      if (cps.length === 1) gid = font.cmap.cpToGid.get(cps[0]);
    }
    var hasGid = gid !== null && gid !== undefined && gid >= 0 && gid < font.numGlyphs;
    var glyphName = rec.glyphName || (hasGid ? font.post.gidToName[gid] : '');
    var gdefLabel = rec.gdefLabel || (hasGid ? SFNT.GDEF_CLASS_LABELS[font.gdefClass[gid]] : '');
    var gl = hasGid ? font.glyf.getGlyph(gid) : null;

    var headTitle = '';
    var headSub = '';
    var stageContent = '';
    var metaHtml = '';

    if (rec.isAtlas) {
      // Dedicated Glyphs Atlas record: always open on true computed glyf SVG outline
      headTitle = glyphName || ('Glyph #' + gid);
      headSub = '#' + gid + (gdefLabel ? ' · ' + gdefLabel : '');
      if (gl && gl.svgPath) {
        stageContent = state.data.makeSvgMarkup(gid, { guides: true });
      } else {
        stageContent = '<span class="ctrl-badge">' + U.escapeHtml(glyphName || 'Empty outline') + '</span>';
      }
      var aw = font.advanceWidths[gid];
      var lsb = font.lsbs[gid];
      var mRows = [
        '<span>Advance: ' + aw + '</span>',
        '<span>LSB: ' + lsb + '</span>'
      ];
      if (gl && gl.bbox) {
        mRows.push('<span>BBox: [' + gl.bbox.xMin + ', ' + gl.bbox.yMin + ', ' + gl.bbox.xMax + ', ' + gl.bbox.yMax + ']</span>');
      }
      if (gl) {
        mRows.push('<span>Outline: ' + (gl.isComposite ? 'Composite' : 'Simple') + '</span>');
      }
      metaHtml =
        (rec.note ? '<p class="pop-note">' + U.escapeHtml(rec.note) + (rec.feature ? ' ' + otTagHtml(rec.feature) : '') + '</p>' : '') +
        '<div class="pop-meta-grid">' + mRows.join('') + '</div>';
    } else {
      // Sequence / Character record
      if (rec.fullName) {
        headTitle = U.displayName(rec.fullName);
      } else if (rec.note) {
        headTitle = rec.note;
      }

      if (rec.present === false) {
        stageContent = state.data.makeSvgMarkup(0, { guides: false });
      } else if (rec.isInvisible) {
        stageContent = '<span class="ctrl-badge">' + U.escapeHtml(rec.shortName || U.formatShortNameSeq(rec.seq)) + '</span>';
      } else if (rec.isCombining && hasGid) {
        stageContent = state.data.makeSvgMarkup(gid, { dottedCircle: true, cp: rec.cp, guides: false });
      } else if (rec.seq) {
        stageContent = '<span class="specimen-text" lang="ml">' + U.escapeHtml(rec.seq) + '</span>';
      }

      if (rec.hostExample) {
        stageContent +=
          '<div class="pop-host-preview">' +
            '<span class="specimen-text" lang="ml">' + U.escapeHtml(rec.hostExample) + '</span>' +
            '<span class="pop-host-caption">in context</span>' +
          '</div>';
      }

      // Single quiet metadata line ONLY when read genuinely from font binary
      var metaBits = [];
      if (hasGid && glyphName) metaBits.push(U.escapeHtml(glyphName) + ' · #' + gid);
      var tagChip = otTagHtml(rec.feature);
      if (tagChip) metaBits.push(tagChip);
      if (metaBits.length > 0) {
        metaHtml = '<div class="pop-meta-line">' + metaBits.join(' ') + '</div>';
      }
    }

    var seqHtml = rec.seq ? U.renderCpGridHtml(rec.seq, font.cmap.cpToGid, makeMarkMiniSvg) : '';
    var actionsHtml = rec.seq
      ? '<div class="pop-actions"><button type="button" class="btn btn-primary btn-copy-seq" id="pop-copy-seq">Copy</button></div>'
      : '';

    elPopover.innerHTML =
      '<div class="pop-head">' +
        '<div>' +
          (headTitle ? '<h3 class="pop-title">' + U.escapeHtml(headTitle) + '</h3>' : '') +
          (headSub ? '<div class="pop-sub">' + U.escapeHtml(headSub) + '</div>' : '') +
        '</div>' +
        '<button type="button" class="pop-close" id="pop-close" aria-label="Close">&times;</button>' +
      '</div>' +
      '<div class="pop-stage">' + stageContent + '</div>' +
      seqHtml +
      metaHtml +
      actionsHtml;
  }

  function closePopover(restoreFocus) {
    var prevAnchor = state.activeAnchorEl;
    elPopover.classList.remove('is-open');
    if (prevAnchor) {
      prevAnchor.classList.remove('is-selected');
      state.activeAnchorEl = null;
    }
    state.activePopoverMode = null;
    state.activeInspectKey = null;
    if (restoreFocus && prevAnchor && prevAnchor.focus) {
      try { prevAnchor.focus({ preventScroll: true }); } catch (_e) {}
    }
  }

  function flashButtonLabel(btn, doneText) {
    var orig = btn.dataset.origLabel || btn.textContent;
    btn.dataset.origLabel = orig;
    btn.textContent = doneText;
    setTimeout(function () { btn.textContent = orig; }, 1200);
  }

  // =========================================================================
  // Theme, Tabs, Controls & Event Wiring
  // =========================================================================

  function syncThemeButton() {
    var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    elBtnTheme.innerHTML = isDark ? SUN_SVG : MOON_SVG;
    elBtnTheme.setAttribute('aria-label', isDark ? 'Switch to Light theme' : 'Switch to Dark theme');
    elBtnTheme.setAttribute('title', isDark ? 'Switch to Light theme' : 'Switch to Dark theme');
  }

  function toggleTheme() {
    var root = document.documentElement;
    root.classList.add('is-theme-switching');
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    if (next === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    try { localStorage.setItem('sulekha_theme', next); } catch (_e) {}
    syncThemeButton();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { root.classList.remove('is-theme-switching'); });
    });
  }

  var lastHandledHash = null;
  function setUrlHash(hash, push) {
    var target = '#' + hash;
    lastHandledHash = target;
    if (window.location.hash === target) return;
    try {
      if (push) history.pushState(null, '', target);
      else history.replaceState(null, '', target);
    } catch (_e) {}
  }

  function applyRoute(route, opts) {
    if (!route || !panels[route.tab]) return;
    opts = opts || {};
    closePopover(false);
    state.activeTab = route.tab;

    if (route.joinerView && state.joinerView !== route.joinerView) {
      state.joinerView = route.joinerView;
      state.mountedTabs.fourway = false;
    }
    if (route.glyphFilter && state.glyphFilter !== route.glyphFilter) {
      state.glyphFilter = route.glyphFilter;
      state.mountedTabs.glyphs = false;
    }

    if (!opts.skipHashUpdate && route.canonicalHash) {
      setUrlHash(route.canonicalHash, !!opts.push);
    }

    if (!state.data) {
      state.pendingAnchorId = route.anchorId || null;
      return;
    }

    renderActiveTab();

    if (route.anchorId) {
      // If active search filtered out the linked subsection, clear search so it appears.
      if (!document.getElementById(route.anchorId) && state.searchQuery) {
        elSearch.value = '';
        elSearchClear.classList.remove('is-visible');
        state.searchQuery = '';
        state.mountedTabs = Object.create(null);
        renderActiveTab();
      }
      scrollToSection(route.anchorId, { smooth: !!opts.smooth, flash: opts.flash !== false });
    } else if (opts.scrollTop) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  function switchTab(tabId) {
    var canonical = TAB_ALIASES[tabId];
    if (!canonical || !panels[canonical]) return;
    var hash = TAB_HASH_PREFIX[canonical] || canonical;
    if (canonical === 'fourway' && state.joinerView === 'ra') hash = 'joiners/ra';
    else if (canonical === 'glyphs' && state.glyphFilter !== 'all') hash = 'glyphs/' + state.glyphFilter;
    closePopover(false);
    state.activeTab = canonical;
    setUrlHash(hash, false);
    renderActiveTab();
  }

  elMain.addEventListener('click', function (ev) {
    var secLink = ev.target.closest('a.section-anchor[data-section-hash]');
    if (secLink) {
      ev.preventDefault();
      var secHash = secLink.dataset.sectionHash;
      var route = parseHashRoute(secHash);
      setUrlHash(secHash, true);
      if (route && route.anchorId) {
        scrollToSection(route.anchorId, { smooth: true, flash: true });
      }
      var fullUrl = window.location.origin + window.location.pathname + window.location.search + '#' + secHash;
      copyText(fullUrl).then(function () {
        var glyph = secLink.querySelector('.anchor-glyph');
        if (glyph) glyph.textContent = '✓';
        secLink.classList.add('is-copied');
        clearTimeout(secLink._copyTimer);
        secLink._copyTimer = setTimeout(function () {
          if (glyph) glyph.textContent = '#';
          secLink.classList.remove('is-copied');
        }, 1400);
      });
      return;
    }

    var sameHashLink = ev.target.closest('a.intro-toc-link[href^="#"]');
    if (sameHashLink && window.location.hash === sameHashLink.getAttribute('href')) {
      ev.preventDefault();
      var sameRoute = parseHashRoute(sameHashLink.getAttribute('href'));
      if (sameRoute && sameRoute.anchorId) {
        scrollToSection(sameRoute.anchorId, { smooth: true, flash: true });
      }
      return;
    }

    var jBtn = ev.target.closest('[data-joiner-view]');
    if (jBtn) {
      state.joinerView = jBtn.dataset.joinerView;
      state.mountedTabs.fourway = false;
      setUrlHash(state.joinerView === 'ra' ? 'joiners/ra' : 'joiners', false);
      closePopover(false);
      renderActiveTab();
      return;
    }
    var gBtn = ev.target.closest('[data-glyph-filter]');
    if (gBtn) {
      state.glyphFilter = gBtn.dataset.glyphFilter;
      state.mountedTabs.glyphs = false;
      setUrlHash(state.glyphFilter === 'all' ? 'glyphs' : ('glyphs/' + state.glyphFilter), false);
      closePopover(false);
      renderActiveTab();
      return;
    }

    var inspectEl = ev.target.closest('[data-inspect-id]');
    if (inspectEl) {
      var key = inspectEl.dataset.inspectId;
      if (state.activePopoverMode === 'inspect' && state.activeInspectKey === key) {
        closePopover(false);
      } else {
        openPopover(key, inspectEl);
      }
    }
  });

  elMain.addEventListener('input', function (ev) {
    if (ev.target.id === 'sandbox-input') {
      state.sandboxText = ev.target.value;
      var dissectEl = document.getElementById('sandbox-dissect');
      if (dissectEl) dissectEl.innerHTML = renderSandboxDissector(state.sandboxText);
      var wf = document.getElementById('waterfall-list');
      if (wf) {
        wf.querySelectorAll('.waterfall-text').forEach(function (node) {
          node.textContent = state.sandboxText;
        });
      }
    }
  });

  elPopover.addEventListener('click', function (ev) {
    if (ev.target.closest('#pop-close')) {
      closePopover(true);
      return;
    }
    if (ev.target.id === 'pop-copy-seq' && state.activeInspectKey) {
      var rec = state.inspectMap.get(state.activeInspectKey);
      if (rec && rec.seq) {
        copyText(rec.seq).then(function () { flashButtonLabel(ev.target, 'Copied ✓'); });
      }
    }
  });

  document.addEventListener('click', function (ev) {
    if (!elPopover.classList.contains('is-open')) return;
    if (elPopover.contains(ev.target)) return;
    if (ev.target.closest('[data-inspect-id]') || ev.target.closest('#btn-checks')) return;
    closePopover(false);
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && elPopover.classList.contains('is-open')) {
      closePopover(true);
    }
  });

  elIdentity.addEventListener('click', function (ev) {
    var checksBtn = ev.target.closest('#btn-checks');
    if (checksBtn) {
      openChecksPopover(checksBtn);
      return;
    }
    if (ev.target.closest('[data-action="pick-local"]')) {
      elFileInput.click();
    }
  });

  elNotice.addEventListener('click', function (ev) {
    if (ev.target.closest('[data-action="pick-local"]')) {
      elFileInput.click();
    }
  });

  document.querySelectorAll('.nav-tab').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });

  // Compact mobile search fold/expand
  elSearchToggle.addEventListener('click', function () {
    var opening = !elSearchWrap.classList.contains('is-open');
    elSearchWrap.classList.toggle('is-open', opening);
    elSearchToggle.setAttribute('aria-expanded', opening ? 'true' : 'false');
    if (opening) {
      elSearch.focus();
    } else if (elSearch.value) {
      elSearch.value = '';
      elSearchClear.classList.remove('is-visible');
      state.searchQuery = '';
      state.mountedTabs = Object.create(null);
      renderActiveTab();
    }
  });

  var searchTimer = null;
  elSearch.addEventListener('input', function () {
    elSearchClear.classList.toggle('is-visible', elSearch.value.length > 0);
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.searchQuery = elSearch.value;
      state.mountedTabs = Object.create(null);
      closePopover(false);
      renderActiveTab();
    }, 110);
  });

  elSearchClear.addEventListener('click', function () {
    elSearch.value = '';
    elSearchClear.classList.remove('is-visible');
    state.searchQuery = '';
    state.mountedTabs = Object.create(null);
    closePopover(false);
    renderActiveTab();
    elSearch.focus();
  });

  function syncEditionUi(editionId) {
    if (elEditionSwitch) {
      elEditionSwitch.querySelectorAll('.edition-btn').forEach(function (btn) {
        var active = btn.dataset.edition === editionId;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
    var ed = EDITIONS[editionId] || EDITIONS.base;
    if (elDlTtf) elDlTtf.setAttribute('href', ed.ttf);
    if (elDlWoff2) elDlWoff2.setAttribute('href', ed.woff2);
  }

  function detectEditionId(fontUrl) {
    if (!fontUrl) return 'base';
    var clean = String(fontUrl).split('?')[0];
    if (clean === EDITIONS['2022'].ttf) return '2022';
    if (clean === EDITIONS['1971'].ttf) return '1971';
    if (clean === EDITIONS.base.ttf) return 'base';
    return null;
  }

  if (elEditionSwitch) {
    elEditionSwitch.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.edition-btn[data-edition]');
      if (!btn) return;
      var ed = EDITIONS[btn.dataset.edition];
      if (!ed) return;
      syncEditionUi(ed.id);
      if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
        var params = new URLSearchParams(window.location.search || '');
        params.delete('edition');
        if (ed.id === 'base') params.delete('font');
        else params.set('font', ed.ttf);
        var qs = params.toString();
        var nextUrl = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
        try { window.history.replaceState(null, '', nextUrl); } catch (_e) {}
      }
      fetchAndLoadFont(ed.ttf);
    });
  }

  elBtnTheme.addEventListener('click', toggleTheme);

  elFileInput.addEventListener('change', function () {
    var file = elFileInput.files && elFileInput.files[0];
    elFileInput.value = '';
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      applyFontBuffer(reader.result, file.name).catch(function (err) {
        setNotice(
          '<span>Could not inspect <code>' + U.escapeHtml(file.name) + '</code>: ' + U.escapeHtml(err.message || String(err)) + '</span>' +
          '<button type="button" class="btn btn-primary" data-action="pick-local">Open local .ttf</button>',
          true
        );
      });
    };
    reader.readAsArrayBuffer(file);
  });

  function handleLocationHash() {
    var h = window.location.hash;
    if (h === lastHandledHash) return;
    lastHandledHash = h;
    if (!h) {
      applyRoute({ tab: 'intro', anchorId: null }, { skipHashUpdate: true, scrollTop: true });
      return;
    }
    var route = parseHashRoute(h);
    if (route) {
      applyRoute(route, { skipHashUpdate: true, smooth: false, flash: true, scrollTop: !route.anchorId });
    }
  }

  window.addEventListener('hashchange', handleLocationHash);
  window.addEventListener('popstate', handleLocationHash);

  // Boot
  syncThemeButton();
  lastHandledHash = window.location.hash;
  var initRoute = parseHashRoute(window.location.hash);
  if (initRoute) {
    applyRoute(initRoute, { skipHashUpdate: true });
  }

  var urlParams = new URLSearchParams(window.location.search || '');
  var customFontUrl = urlParams.get('font');
  var editionParam = urlParams.get('edition');
  if (!customFontUrl && editionParam && EDITIONS[editionParam]) {
    customFontUrl = EDITIONS[editionParam].ttf;
  }
  var initialUrl = customFontUrl || DEFAULT_FONT_URL;
  syncEditionUi(detectEditionId(initialUrl));
  fetchAndLoadFont(initialUrl);
})();
