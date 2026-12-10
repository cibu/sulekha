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
    characters: 'characters',
    conjuncts: 'ligatures',
    fourway: 'joiners',
    glyphs: 'glyphs',
    sandbox: 'text'
  };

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
    activeTab: 'characters',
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

  var panels = {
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
        ok: checked === paritySamples.length && matched === checked,
        detail: matched + '/' + paritySamples.length + ' forms (max ' + (worstPct * 100).toFixed(1) + '% diff)'
      });
    } catch (err1) {
      results.push({ name: 'Advance-width parity (hmtx)', ok: false, detail: err1.message || 'error' });
    }

    // 4. Balanced 4-way RA check (1 of 5 checks): 4 distinct forms on ക and ക്ഷ
    try {
      var ka4 = ['\u0D15\u0D4D\u0D30', '\u0D15\u200D\u0D4D\u0D30', '\u0D15\u200C\u0D4D\u0D30', '\u0D15\u0D4D\u200C\u0D30']
        .map(function (s) { return renderCanvasSig(ctx, s, family).hash; });
      var ksha4 = ['\u0D15\u0D4D\u0D37\u0D4D\u0D30', '\u0D15\u0D4D\u0D37\u200D\u0D4D\u0D30', '\u0D15\u0D4D\u0D37\u200C\u0D4D\u0D30', '\u0D15\u0D4D\u0D37\u0D4D\u200C\u0D30']
        .map(function (s) { return renderCanvasSig(ctx, s, family).hash; });
      var nKa = new Set(ka4).size;
      var nKsha = new Set(ksha4).size;
      results.push({
        name: '4-way ര [U+0D30] shaping',
        ok: nKa === 4 && nKsha === 4,
        detail: 'ക ' + nKa + '/4 distinct · ക്ഷ ' + nKsha + '/4 distinct'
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
    var face = new FontFace(familyName, buf);
    await face.load();
    if (state.activeFontFace) {
      try { document.fonts.delete(state.activeFontFace); } catch (_e) {}
    }
    document.fonts.add(face);
    state.activeFontFace = face;
    state.liveFamily = familyName;
    document.documentElement.style.setProperty('--sulekha-live', '"' + familyName + '"');
    document.body.classList.add('is-font-ready');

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

  function renderActiveTab() {
    if (!state.data) return;
    Object.keys(panels).forEach(function (t) {
      panels[t].hidden = t !== state.activeTab;
    });
    document.querySelectorAll('.nav-tab').forEach(function (btn) {
      btn.setAttribute('aria-selected', btn.dataset.tab === state.activeTab ? 'true' : 'false');
    });
    elSearchWrap.classList.toggle('is-inactive', state.activeTab === 'sandbox');

    if (!state.mountedTabs[state.activeTab]) {
      if (state.activeTab === 'characters') renderCharactersTab();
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
      applyRoute({ tab: 'characters', anchorId: null }, { skipHashUpdate: true, scrollTop: true });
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
  fetchAndLoadFont(customFontUrl || DEFAULT_FONT_URL);
})();
