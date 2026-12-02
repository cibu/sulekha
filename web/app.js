/*
 * Sulekha Live Font Guide & Verifier: Application Controller
 *
 * Loads ./fonts/Sulekha.ttf once as an ArrayBuffer (cache: 'no-cache'),
 * parses it with SulekhaSFNT, registers that exact buffer as a unique FontFace
 * ('SulekhaLive_<n>') to prevent OS shadowing and TTF/WOFF2 split-brain,
 * runs live canvas/metric shaping probes, and drives the 5-tab minimalist UI.
 */
(function () {
  'use strict';

  var U = window.SulekhaUnicode;
  var SFNT = window.SulekhaSFNT;
  var Spec = window.SulekhaSpecimens;

  var DEFAULT_FONT_URL = 'fonts/Sulekha.ttf';
  var GITHUB_PAGES_FONT_URL = 'https://cibu.github.io/sulekha/fonts/Sulekha.ttf';

  var OT_TIPS = {
    cmap: 'Character-to-Glyph Map: links each Unicode code point (like U+0D15) to its base glyph in the font.',
    akhn: 'Akhand Ligatures (akhn): combines consonant clusters into single conjunct glyphs, e.g. ക + ◌് + ഷ -> ക്ഷ.',
    pref: 'Pre-Base Forms (pref): converts ◌് + ര into the pre-base ◌്ര sign and reorders it left of the consonant, e.g. ൻ്റ + ◌് + ര -> ൻ്റ്ര.',
    pstf: 'Post-Base Forms (pstf): converts ◌് + യ into ◌്യ (ക്യ) and ◌് + വ into ◌്വ (ക്വ).',
    psts: 'Post-Base Substitutions (psts): forms traditional vowel-sign ligatures like ഛ്രു, ന്രു, പ്ലു, and ക്ക്രു.',
    calt: 'Contextual Alternates (calt): applies Mozhi 2 joiner rules such as ZWJ subscripts (ക‍്ര), ZWNJ disconnected signs (ക‌്ര), and റ‍റ്ര.',
    abvm: 'Above-Base Marks (abvm): centers marks like dot reph (ഭാൎയ്യ) and candrabindu above consonants and conjuncts.',
    blwm: 'Below-Base Marks (blwm): positions subscript consonants (ക‍്ര, ത‍്പ) and fallback ◌ു/◌ൂ marks cleanly beneath their host.',
    mkmk: 'Mark-to-Mark Positioning (mkmk): stacks a second subscript beneath the first in 3-level clusters like ക‍്ര‍്യ and ക‍്പ‍്ര.',
    dist: 'Distances (dist): mandatory spacing adjustments such as tightening ◌്ര next to vertically stacked conjuncts (ൻ്റ്ര).',
    kern: 'Kerning (kern): optical pair spacing such as adding room after tall conjuncts before ◌്യ and ◌്വ.',
    ZWJ: 'Zero Width Joiner (U+200D): invisible control requesting a joined or stacked form, e.g. ക + ZWJ + ◌് + ര -> ക‍്ര.',
    ZWNJ: 'Zero Width Non-Joiner (U+200C): invisible control requesting a separated or disconnected form, e.g. ക + ZWNJ + ◌് + ര -> ക‌്ര.'
  };

  var state = {
    font: null,
    data: null,
    sourceLabel: DEFAULT_FONT_URL,
    fontGen: 0,
    activeFontFace: null,
    liveFamily: 'SulekhaLive',
    activeTab: 'characters',
    searchQuery: '',
    conjunctFilter: 'all',
    fourWayFilter: 'consonants',
    glyphFilter: 'all',
    mountedTabs: Object.create(null),
    inspectMap: new Map(),
    activeInspectKey: null,
    activeAnchorEl: null,
    popoverShowSvg: false,
    sandboxText: '',
    builderHost: '\u0D24', // ത
    builderSub: '\u0D2A',  // പ
    builderVowel: '',
    probeSummary: null,
    woff2Only: false
  };

  // Cached DOM references
  var elHealthMetrics = document.getElementById('health-metrics');
  var elHealthMeta = document.getElementById('health-meta');
  var elNotice = document.getElementById('notice-banner');
  var elSearch = document.getElementById('search-input');
  var elSearchClear = document.getElementById('search-clear');
  var elSizeSlider = document.getElementById('size-slider');
  var elSizeVal = document.getElementById('size-val');
  var elBtnMetrics = document.getElementById('btn-metrics');
  var elBtnCompare = document.getElementById('btn-compare');
  var elBtnTheme = document.getElementById('btn-theme');
  var elBtnReload = document.getElementById('btn-reload-font');
  var elBtnLocal = document.getElementById('btn-load-local');
  var elFileInput = document.getElementById('file-font-input');
  var elPopover = document.getElementById('inspector-popover');
  var elToast = document.getElementById('toast');
  var elDropOverlay = document.getElementById('drop-overlay');
  var elMain = document.getElementById('main-content');

  var panels = {
    characters: document.getElementById('panel-characters'),
    conjuncts: document.getElementById('panel-conjuncts'),
    fourway: document.getElementById('panel-fourway'),
    glyphs: document.getElementById('panel-glyphs'),
    sandbox: document.getElementById('panel-sandbox')
  };

  var toastTimer = null;

  function showToast(msg) {
    elToast.textContent = msg;
    elToast.classList.add('is-shown');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      elToast.classList.remove('is-shown');
    }, 1800);
  }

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
    var key = tag.split(/[\s_+]/)[0];
    var tip = OT_TIPS[tag] || OT_TIPS[key] || ('OpenType lookup: ' + tag);
    return '<span class="ot-tag" tabindex="0" data-tip="' + U.escapeHtml(tip) + '">' + U.escapeHtml(tag) + '</span>';
  }

  function registerInspect(rec) {
    var key = 'i' + state.inspectMap.size;
    state.inspectMap.set(key, rec);
    return key;
  }

  // =========================================================================
  // Live Browser Shaping & Metric Probes (runs right after FontFace loads)
  // =========================================================================

  function renderCanvasSig(ctx, text, family) {
    ctx.clearRect(0, 0, 260, 120);
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '64px "' + family + '"';
    var m = ctx.measureText(text);
    ctx.fillText(text, 24, 72);
    var img = ctx.getImageData(0, 0, 260, 120).data;
    // Compute lightweight visual hash + ink bounding box
    var hash = 2166136261 >>> 0;
    var minY = 120, maxY = -1, inkCount = 0;
    for (var y = 0; y < 120; y++) {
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

  function runLiveShapingProbes(font, family) {
    var results = [];
    var sum = state.data.summary;
    results.push({
      name: 'Unicode 17.0 Malayalam coverage',
      ok: sum.mlPresent === sum.mlTotal,
      detail: sum.mlPresent + '/' + sum.mlTotal
    });
    results.push({
      name: 'Zero orphan glyphs',
      ok: sum.orphanCount === 0,
      detail: sum.orphanCount + ' orphans'
    });

    try {
      var canvas = document.createElement('canvas');
      canvas.width = 260;
      canvas.height = 120;
      var ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return results;

      // 1. 4-Way KA + RA distinct rendering check
      var ka4 = [
        '\u0D15\u0D4D\u0D30',
        '\u0D15\u200D\u0D4D\u0D30',
        '\u0D15\u200C\u0D4D\u0D30',
        '\u0D15\u0D4D\u200C\u0D30'
      ].map(function (s) { return renderCanvasSig(ctx, s, family); });
      var distinctKa = new Set(ka4.map(function (r) { return r.hash; })).size === 4;
      results.push({ name: '4-way ക + ര distinct shaping', ok: distinctKa, detail: distinctKa ? '4/4 distinct' : 'collapsed' });

      // 2. Conjunct + RA (ക്ഷ്ര 4-way & ക്ല്ര 4-way)
      var ksha4 = [
        '\u0D15\u0D4D\u0D37\u0D4D\u0D30',
        '\u0D15\u0D4D\u0D37\u200D\u0D4D\u0D30',
        '\u0D15\u0D4D\u0D37\u200C\u0D4D\u0D30',
        '\u0D15\u0D4D\u0D37\u0D4D\u200C\u0D30'
      ].map(function (s) { return renderCanvasSig(ctx, s, family); });
      var distinctKsha = new Set(ksha4.map(function (r) { return r.hash; })).size === 4;
      results.push({ name: '4-way ക്ഷ + ര conjunct intact', ok: distinctKsha, detail: distinctKsha ? '4/4 distinct' : 'collapsed' });

      // 3. Post-base sign cluster (ക്വ‍്ര vs ക്വ‌്ര)
      var kva2 = renderCanvasSig(ctx, '\u0D15\u0D4D\u0D35\u200D\u0D4D\u0D30', family);
      var kva3 = renderCanvasSig(ctx, '\u0D15\u0D4D\u0D35\u200C\u0D4D\u0D30', family);
      results.push({ name: 'Post-base ക്വ‍്ര vs ക്വ‌്ര', ok: kva2.hash !== kva3.hash, detail: kva2.hash !== kva3.hash ? 'distinct' : 'identical' });

      // 4. Advance width parity against hmtx for KA (0x0D15)
      var kaGid = font.cmap.cpToGid.get(0x0D15);
      if (kaGid !== undefined) {
        var expectedPx = (font.advanceWidths[kaGid] / font.head.unitsPerEm) * 64;
        var actualPx = renderCanvasSig(ctx, '\u0D15', family).width;
        var ratioErr = Math.abs(actualPx - expectedPx) / Math.max(1, expectedPx);
        results.push({
          name: 'FontFace hmtx metric parity',
          ok: ratioErr < 0.04,
          detail: actualPx.toFixed(1) + 'px vs ' + expectedPx.toFixed(1) + 'px'
        });
      }

      // 5. Sub-baseline stacking check (ക‍്ര‍്യ extends below baseline y=72)
      var stack3 = renderCanvasSig(ctx, '\u0D15\u200D\u0D4D\u0D30\u200D\u0D4D\u0D2F', family);
      results.push({
        name: '3-level mkmk subscript depth',
        ok: stack3.maxY > 82,
        detail: 'maxY=' + stack3.maxY
      });
    } catch (_e) {}

    return results;
  }

  // =========================================================================
  // Font Loading Pipeline (Single ArrayBuffer -> Parser + FontFace)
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
    state.sourceLabel = sourceLabel;
    state.fontGen += 1;
    var familyName = 'SulekhaLive_' + state.fontGen;

    // Check for WOFF2 magic header before SFNT parsing
    var sig = buf.byteLength >= 4 ? new DataView(buf).getUint32(0, false) : 0;
    var isWoff2 = sig === 0x774F4632;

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

    if (isWoff2) {
      state.woff2Only = true;
      setNotice(
        '<span><strong>WOFF2 preview active (' + U.escapeHtml(sourceLabel) + '):</strong> live shaping updated in all text specimens. Drop a <code>.ttf</code> build for full binary OpenType table &amp; SVG glyph-outline introspection.</span>' +
        '<div class="notice-actions"><button type="button" class="btn" data-action="reload-default">Return to published .ttf</button></div>',
        false
      );
      showToast('Loaded WOFF2 preview: ' + sourceLabel);
      return;
    }

    state.woff2Only = false;
    setNotice('', false);

    var font = SFNT.parse(buf);
    var data = Spec.build(font);
    state.font = font;
    state.data = data;
    state.mountedTabs = Object.create(null);
    state.inspectMap.clear();
    closePopover();

    if (!state.sandboxText && data.sandboxPresets.length > 0) {
      state.sandboxText = data.sandboxPresets[0].text;
    }

    state.probeSummary = runLiveShapingProbes(font, familyName);
    renderHealthStrip();
    updateTabCounts();
    renderActiveTab();
  }

  async function fetchAndLoadFont(url, cacheMode) {
    try {
      elHealthMetrics.innerHTML = '<span class="health-pill">Loading ' + U.escapeHtml(url) + '…</span>';
      var fetchUrl = url;
      if (cacheMode === 'reload') {
        fetchUrl += (url.indexOf('?') === -1 ? '?' : '&') + 't=' + Date.now();
      }
      var resp = await fetch(fetchUrl, { cache: cacheMode || 'no-cache' });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      var buf = await resp.arrayBuffer();
      await applyFontBuffer(buf, url);
      if (cacheMode === 'reload' && state.data) {
        showToast('Reloaded ' + url + ' (' + state.data.summary.shortHash + ')');
      }
    } catch (err) {
      var isFileProto = window.location.protocol === 'file:';
      elHealthMetrics.innerHTML = '<span class="health-pill is-err">Could not fetch ' + U.escapeHtml(url) + '</span>';
      var msg = isFileProto
        ? '<span><strong>Opened via <code>file://</code>:</strong> browsers block local <code>fetch()</code> requests. Open your local <code>fonts/Sulekha.ttf</code>, fetch the published font from GitHub Pages, or run <code>python3 -m http.server</code>.</span>'
        : '<span><strong>Failed to load <code>' + U.escapeHtml(url) + '</code></strong> (' + U.escapeHtml(err.message || String(err)) + '). Drop a local <code>.ttf</code> file or fetch from GitHub Pages.</span>';
      setNotice(
        msg +
        '<div class="notice-actions">' +
        '<button type="button" class="btn btn-primary" data-action="pick-local">Open local fonts/Sulekha.ttf</button>' +
        '<button type="button" class="btn" data-action="fetch-gh">Fetch published GitHub Pages .ttf</button>' +
        '</div>',
        true
      );
    }
  }

  function renderHealthStrip() {
    var s = state.data.summary;
    var probes = state.probeSummary || [];
    var passCount = probes.filter(function (p) { return p.ok; }).length;
    var allPass = probes.length > 0 && passCount === probes.length;
    var probeTitle = probes.map(function (p) {
      return (p.ok ? 'PASS: ' : 'WARN: ') + p.name + ' (' + p.detail + ')';
    }).join('\n');

    elHealthMetrics.innerHTML =
      '<button type="button" class="health-pill is-clickable ' + (s.mlPresent === s.mlTotal ? 'is-ok' : 'is-err') + '" data-jump-tab="characters">' +
        'Unicode 17.0 Malayalam: <strong>' + s.mlPresent + '/' + s.mlTotal + '</strong></button>' +
      '<button type="button" class="health-pill is-clickable" data-jump-tab="conjuncts">' +
        'Ligatures: <strong>' + s.ligatureCount + '</strong></button>' +
      '<button type="button" class="health-pill is-clickable" data-jump-tab="fourway">' +
        'GSUB/GPOS: <strong>' + s.gsubLookups + ' / ' + s.gposLookups + '</strong></button>' +
      '<button type="button" class="health-pill is-clickable ' + (s.orphanCount === 0 ? '' : 'is-warn') + '" data-jump-tab="glyphs">' +
        'Glyphs: <strong>' + s.numGlyphs + '</strong>' + (s.orphanCount > 0 ? ' (' + s.orphanCount + ' orphan)' : '') + '</button>' +
      '<span class="health-pill ' + (allPass ? 'is-ok' : 'is-warn') + '" title="' + U.escapeHtml(probeTitle) + '">' +
        'Live checks: <strong>' + passCount + '/' + probes.length + '</strong></span>';

    var kb = (s.byteLength / 1024).toFixed(1) + ' KB';
    var shortVer = (s.version || '').replace(/^Version\s+/i, 'v').split(';')[0];
    var shortDate = s.modified ? s.modified.slice(0, 10) : '';
    elHealthMeta.innerHTML =
      '<span title="' + U.escapeHtml(s.version) + '">' + U.escapeHtml(shortVer) + '</span>' +
      (shortDate ? '<span title="SFNT head.modified: ' + U.escapeHtml(s.modified) + '">' + U.escapeHtml(shortDate) + '</span>' : '') +
      '<span title="SHA-256 of loaded binary: ' + U.escapeHtml(s.sha256) + '">sha256:' + U.escapeHtml(s.shortHash) + '</span>' +
      '<span>' + kb + '</span>' +
      (state.sourceLabel !== DEFAULT_FONT_URL ? '<span>' + U.escapeHtml(state.sourceLabel) + '</span>' : '');
  }

  function updateTabCounts() {
    var s = state.data.summary;
    var map = {
      characters: s.cmapCount,
      conjuncts: s.ligatureCount,
      fourway: state.data.fourWay.consonants.length + state.data.fourWay.conjuncts.length + state.data.fourWay.specials.length,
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

    // Exact rendered substring match
    if (rec.seq && rec.seq.indexOf(q.trim()) !== -1) return true;

    // GID match (#236 or 236)
    if (rec.gid !== null && rec.gid !== undefined) {
      if (ql === '#' + rec.gid || ql === String(rec.gid)) return true;
    }

    // Glyph name match
    if (rec.glyphName && rec.glyphName.toLowerCase().indexOf(ql) !== -1) return true;

    // Label / title / note match
    if (rec.label && rec.label.toLowerCase().indexOf(ql) !== -1) return true;
    if (rec.shortName && rec.shortName.toLowerCase().indexOf(ql) !== -1) return true;
    if (rec.fullName && rec.fullName.toLowerCase().indexOf(ql) !== -1) return true;

    // Hex / U+XXXX / \uXXXX / multi-token short-name match on seq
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
  // Rendering Helpers (Dense Tiles + Contrast Matrix Cells)
  // =========================================================================

  function renderGlyphTileHtml(item, opts) {
    opts = opts || {};
    var key = registerInspect(item);
    var isMissing = item.present === false;
    var stageHtml = '';
    var isTextStage = false;

    if (isMissing) {
      stageHtml = state.data.makeSvgMarkup(0, { guides: true });
    } else if (item.isInvisible) {
      stageHtml = '<span class="ctrl-badge">' + U.escapeHtml(item.shortName || U.shortName(item.cp)) + '</span>';
    } else if (opts.forceSvg || item.isCombining) {
      stageHtml = state.data.makeSvgMarkup(item.gid, {
        dottedCircle: !!item.isCombining,
        cp: item.cp,
        guides: true
      });
    } else {
      isTextStage = true;
      stageHtml =
        '<span class="specimen-text" lang="ml">' + U.escapeHtml(item.seq) + '</span>' +
        '<span class="ref-specimen" lang="ml" aria-hidden="true">' + U.escapeHtml(item.seq) + '</span>';
    }

    var anchorText = opts.anchorText || (item.hex ? (item.hex + ' · ' + item.shortName) : U.formatHexSeq(item.seq));
    var cornerBadge = isMissing ? 'Missing' : (opts.cornerBadge || '');

    return (
      '<button type="button" class="glyph-tile' + (isMissing ? ' is-missing' : '') + '" data-inspect-id="' + key + '">' +
      (cornerBadge ? '<span class="tile-badge-corner">' + U.escapeHtml(cornerBadge) + '</span>' : '') +
      '<span class="tile-stage' + (isTextStage ? ' is-text-stage' : '') + '">' + stageHtml + '</span>' +
      '<span class="tile-anchor">' + U.escapeHtml(anchorText) + '</span>' +
      '</button>'
    );
  }

  function renderCharactersTab() {
    var d = state.data;
    var q = state.searchQuery;
    var html = [];
    html.push('<p class="interaction-hint">Click any character to inspect full Unicode sequence, short names, code points, glyph outline, and Copy actions. Hold <strong>Shift+Click</strong> to copy immediately.</p>');

    // 1. Unicode 17.0 Malayalam Block groups
    d.malayalamGroups.forEach(function (grp) {
      var filtered = grp.items.filter(function (it) { return matchesSearch(it, q); });
      if (q && filtered.length === 0) return;
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">' + U.escapeHtml(grp.title) + '</h2>' +
        '<p class="section-sub">' + U.escapeHtml(grp.subtitle) + '</p></div>' +
        '<span class="section-count">' + filtered.length + ' / ' + grp.totalCount + ' mapped</span></div>'
      );
      html.push('<div class="tile-grid">');
      filtered.forEach(function (it) {
        html.push(renderGlyphTileHtml(it, { anchorText: it.hex + ' · ' + it.shortName }));
      });
      html.push('</div></div>');
    });

    // 2. Legacy ZWJ Chillus discovered from akhn_cil
    var filteredLegacy = d.legacyChillus.filter(function (it) { return matchesSearch(it, q); });
    if (!q || filteredLegacy.length > 0) {
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Legacy ZWJ Chillus (' + otTagHtml('akhn') + ')</h2>' +
        '<p class="section-sub">Unicode 5.0 consonant + ◌് + ZWJ sequences dynamically extracted from GSUB akhn</p></div>' +
        '<span class="section-count">' + filteredLegacy.length + ' rules</span></div>'
      );
      html.push('<div class="tile-grid is-wide">');
      filteredLegacy.forEach(function (it) {
        html.push(renderGlyphTileHtml({
          seq: it.seq,
          gid: it.gid,
          glyphName: it.glyphName,
          feature: it.feature,
          lookupIndex: it.lookupIndex,
          present: it.present,
          note: 'Legacy ZWJ chillu sequence mapping to atomic ' + it.atomicSeq + ' [' + U.formatUPlusSeq(it.atomicSeq) + ']'
        }, { anchorText: U.formatHexSeq(it.seq), cornerBadge: 'ZWJ' }));
      });
      html.push('</div></div>');
    }

    // 3. Non-Malayalam cmap entries
    d.nonMalayalamGroups.forEach(function (grp) {
      var filtered = grp.items.filter(function (it) { return matchesSearch(it, q); });
      if (q && filtered.length === 0) return;
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">' + U.escapeHtml(grp.title) + '</h2>' +
        '<p class="section-sub">Non-Malayalam characters mapped directly in the font cmap</p></div>' +
        '<span class="section-count">' + filtered.length + ' chars</span></div>'
      );
      html.push('<div class="tile-grid">');
      filtered.forEach(function (it) {
        html.push(renderGlyphTileHtml(it, { anchorText: it.hex + ' · ' + it.shortName }));
      });
      html.push('</div></div>');
    });

    if (html.length <= 1) {
      html.push('<div class="empty-state">No characters match "' + U.escapeHtml(q) + '".</div>');
    }
    panels.characters.innerHTML = html.join('');
  }

  function renderConjunctsTab() {
    var d = state.data;
    var q = state.searchQuery;
    var html = [];

    html.push('<p class="interaction-hint">Every conjunct and ligature below is extracted live from the font\'s ' + otTagHtml('akhn') + ', ' + otTagHtml('pref') + ', ' + otTagHtml('pstf') + ', and ' + otTagHtml('psts') + ' OpenType lookups. Click any tile for its Unicode sequence, short names, and Copy actions; <strong>Shift+Click</strong> copies directly.</p>');

    // Filter pills
    var totalAll = d.conjunctSections.reduce(function (acc, s) { return acc + s.items.length; }, 0);
    html.push('<div class="filter-bar">');
    html.push(
      '<button type="button" class="filter-pill' + (state.conjunctFilter === 'all' ? ' is-active' : '') + '" data-conj-filter="all">All <span class="pill-n">' + totalAll + '</span></button>'
    );
    d.conjunctSections.forEach(function (sec) {
      html.push(
        '<button type="button" class="filter-pill' + (state.conjunctFilter === sec.id ? ' is-active' : '') + '" data-conj-filter="' + sec.id + '">' +
        U.escapeHtml(sec.title.replace(/ \[U\+[^\]]+\]/g, '')) + ' <span class="pill-n">' + sec.items.length + '</span></button>'
      );
    });
    html.push('</div>');

    var shownCount = 0;
    d.conjunctSections.forEach(function (sec) {
      if (state.conjunctFilter !== 'all' && state.conjunctFilter !== sec.id) return;
      var filtered = sec.items.filter(function (it) { return matchesSearch(it, q); });
      if (q && filtered.length === 0) return;
      shownCount += filtered.length;
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">' + U.escapeHtml(sec.title) + '</h2>' +
        '<p class="section-sub">' + U.escapeHtml(sec.subtitle) + '</p></div>' +
        '<span class="section-count">' + filtered.length + ' ligatures</span></div>'
      );
      html.push('<div class="tile-grid is-wide">');
      filtered.forEach(function (it) {
        html.push(renderGlyphTileHtml(it, {
          anchorText: U.formatHexSeq(it.seq),
          cornerBadge: it.feature
        }));
      });
      html.push('</div></div>');
    });

    if (shownCount === 0) {
      html.push('<div class="empty-state">No conjuncts or ligatures match "' + U.escapeHtml(q) + '".</div>');
    }
    panels.conjuncts.innerHTML = html.join('');
  }

  function renderFourWayRowHtml(row) {
    var badgeCls = row.w1Badge === 'tight r4' ? 'way-badge is-tight' : 'way-badge';
    var cellsHtml = row.cells.map(function (c) {
      var key = registerInspect({
        seq: c.seq,
        gid: c.gid,
        glyphName: c.glyphName,
        feature: c.feature,
        present: c.present,
        note: 'Way ' + c.way + ' (' + c.title + ') for ' + row.label
      });
      return (
        '<td class="matrix-cell" data-inspect-id="' + key + '">' +
        '<div class="matrix-glyph-line">' +
          '<span class="specimen-text" lang="ml">' + U.escapeHtml(c.seq) + '</span>' +
          '<span class="ref-specimen" lang="ml" aria-hidden="true">' + U.escapeHtml(c.seq) + '</span>' +
        '</div>' +
        '<div class="matrix-seq-static">' + U.renderCompactSeqHtml(c.seq) + '</div>' +
        '</td>'
      );
    }).join('');

    return (
      '<tr>' +
      '<td class="matrix-row-label">' +
        '<span class="row-base-glyph" lang="ml">' + U.escapeHtml(row.baseSeq) + '</span>' +
        '<span class="row-base-meta">' + U.escapeHtml(row.note || U.formatHexSeq(row.baseSeq)) + '</span>' +
        '<span class="' + badgeCls + '">' + U.escapeHtml(row.w1Badge) + '</span>' +
      '</td>' +
      cellsHtml +
      '</tr>'
    );
  }

  function renderFourWayTable(rows) {
    if (rows.length === 0) {
      return '<div class="empty-state">No rows match the current filter.</div>';
    }
    return (
      '<div class="matrix-table-wrap"><table class="matrix-table">' +
      '<thead><tr>' +
        '<th style="width:138px">Base</th>' +
        '<th>Way 1 · Connected / Wrapped <span class="th-sub">X + ◌് + ര (' + otTagHtml('akhn') + ' / ' + otTagHtml('pref') + ')</span></th>' +
        '<th>Way 2 · Subscript ര <span class="th-sub">X + ' + otTagHtml('ZWJ') + ' + ◌് + ര (' + otTagHtml('calt') + ' + ' + otTagHtml('blwm') + ')</span></th>' +
        '<th>Way 3 · Disconnected ◌്ര <span class="th-sub">X + ' + otTagHtml('ZWNJ') + ' + ◌് + ര (' + otTagHtml('calt') + ')</span></th>' +
        '<th>Way 4 · Explicit ◌് + ര <span class="th-sub">X + ◌് + ' + otTagHtml('ZWNJ') + ' + ര</span></th>' +
      '</tr></thead>' +
      '<tbody>' + rows.map(renderFourWayRowHtml).join('') + '</tbody>' +
      '</table></div>'
    );
  }

  function renderFourWayTab() {
    var d = state.data;
    var q = state.searchQuery;
    var html = [];

    html.push('<p class="interaction-hint">Contrast matrices display static short-name sequences beneath paired glyphs for immediate diffing across joiners. Click any cell to inspect code points and copy; <strong>Shift+Click</strong> copies immediately.</p>');

    var filters = [
      { id: 'consonants', label: '38 Consonants + ര', n: d.fourWay.consonants.length },
      { id: 'conjuncts', label: 'Ligated Conjuncts + ര', n: d.fourWay.conjuncts.length },
      { id: 'specials', label: 'Clusters, Chillus & റ‍റ', n: d.fourWay.specials.length },
      { id: 'mozhi2', label: 'Mozhi 2 Extensions', n: d.mozhi2.laStackPairs.length + d.mozhi2.l4SubBases.length + d.mozhi2.zwjSubscripts.length + d.mozhi2.disconnected.length },
      { id: 'gpos', label: 'GPOS (abvm · blwm · dist · kern)', n: d.gposShowcase.abvmExamples.length + d.gposShowcase.pairs.length }
    ];

    html.push('<div class="filter-bar">');
    filters.forEach(function (f) {
      html.push(
        '<button type="button" class="filter-pill' + (state.fourWayFilter === f.id ? ' is-active' : '') + '" data-fw-filter="' + f.id + '">' +
        U.escapeHtml(f.label) + ' <span class="pill-n">' + f.n + '</span></button>'
      );
    });
    html.push('</div>');

    function rowMatches(row) {
      if (!q) return true;
      if (matchesSearch({ seq: row.baseSeq, label: row.label, glyphName: row.note }, q)) return true;
      return row.cells.some(function (c) { return matchesSearch(c, q); });
    }

    if (state.fourWayFilter === 'consonants') {
      var rowsC = d.fourWay.consonants.filter(rowMatches);
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">All 38 Malayalam Consonants: 4-Way + ര [U+0D30]</h2>' +
        '<p class="section-sub">Every consonant wrapped in Way 1, full subscript ര in Way 2, wide r4.disc in Way 3, explicit chandrakkala in Way 4</p></div>' +
        '<span class="section-count">' + rowsC.length + ' consonants</span></div>'
      );
      html.push(renderFourWayTable(rowsC));
      html.push('</div>');
    } else if (state.fourWayFilter === 'conjuncts') {
      var rowsJ = d.fourWay.conjuncts.filter(rowMatches);
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">All Dynamically Discovered Ligated Conjuncts: 4-Way + ര [U+0D30]</h2>' +
        '<p class="section-sub">Horizontal conjuncts wrap in Way 1; vertically stacked &amp; C+◌്+ല conjuncts remain intact with tight dist r4 vs. wide r4.disc</p></div>' +
        '<span class="section-count">' + rowsJ.length + ' conjuncts</span></div>'
      );
      html.push(renderFourWayTable(rowsJ));
      html.push('</div>');
    } else if (state.fourWayFilter === 'specials') {
      var rowsS = d.fourWay.specials.filter(rowMatches);
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Unligated Clusters, Post-Base ◌്യ/◌്വ, Chillus &amp; റ + ZWJ + റ</h2>' +
        '<p class="section-sub">Verifies 4-way + ര distinction across unligated clusters, post-base signs, chillus, and horizontal double റ</p></div>' +
        '<span class="section-count">' + rowsS.length + ' rows</span></div>'
      );
      html.push(renderFourWayTable(rowsS));
      html.push('</div>');

      // RRA + ZWJ + RRA vowel suite
      var rhrhList = d.fourWay.rhrhVowels.filter(function (x) { return matchesSearch(x, q); });
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Horizontal റ + ZWJ + റ + ◌്ര with Vowel Signs (' + otTagHtml('calt') + ')</h2>' +
        '<p class="section-sub">Pre-base vowel hoisting (◌െ/◌േ/◌ൊ/◌ോ/◌ൈ), ◌ു/◌ൂ, and guarded ZWJ/ZWNJ + ◌െ contrasts</p></div>' +
        '<span class="section-count">' + rhrhList.length + ' forms</span></div>'
      );
      html.push('<div class="tile-grid is-wide">');
      rhrhList.forEach(function (it) {
        html.push(renderGlyphTileHtml(it, { anchorText: it.label }));
      });
      html.push('</div></div>');
    } else if (state.fourWayFilter === 'mozhi2') {
      // Interactive Host x Subscript live builder
      var builtSeq = state.builderHost + '\u200D\u0D4D' + state.builderSub + state.builderVowel;
      var builtKey = registerInspect({
        seq: builtSeq,
        feature: 'calt + blwm / mkmk',
        present: true,
        note: 'Interactive ZWJ subscript builder sequence'
      });
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Interactive Host × Subscript Builder (' + otTagHtml('calt') + ' + ' + otTagHtml('blwm') + ')</h2>' +
        '<p class="section-sub">Test any consonant, chillu, or conjunct host with any subscript consonant and optional vowel sign live</p></div></div>'
      );
      html.push('<div class="builder-bar">');
      html.push('<label class="builder-field"><span>Host</span><select id="builder-host" class="builder-select">' +
        d.mozhi2.hostChoices.map(function (c) {
          return '<option value="' + U.escapeHtml(c.seq) + '"' + (c.seq === state.builderHost ? ' selected' : '') + '>' + U.escapeHtml(c.label) + '</option>';
        }).join('') + '</select></label>');
      html.push('<label class="builder-field"><span>Subscript (after ZWJ + ◌്)</span><select id="builder-sub" class="builder-select">' +
        d.mozhi2.subChoices.map(function (c) {
          return '<option value="' + U.escapeHtml(c.seq) + '"' + (c.seq === state.builderSub ? ' selected' : '') + '>' + U.escapeHtml(c.label) + '</option>';
        }).join('') + '</select></label>');
      html.push('<label class="builder-field"><span>Vowel Sign</span><select id="builder-vowel" class="builder-select">' +
        [
          ['', 'None'], ['\u0D3E', '◌ാ (AA)'], ['\u0D3F', '◌ി (I)'], ['\u0D40', '◌ീ (II)'],
          ['\u0D41', '◌ു (U)'], ['\u0D42', '◌ൂ (UU)'], ['\u0D46', '◌െ (E · hoists)'],
          ['\u0D47', '◌േ (EE · hoists)'], ['\u0D4A', '◌ൊ (O · hoists)'], ['\u0D4B', '◌ോ (OO · hoists)']
        ].map(function (v) {
          return '<option value="' + v[0] + '"' + (v[0] === state.builderVowel ? ' selected' : '') + '>' + v[1] + '</option>';
        }).join('') + '</select></label>');
      html.push(
        '<div class="builder-result" data-inspect-id="' + builtKey + '">' +
          '<span class="specimen-text" lang="ml">' + U.escapeHtml(builtSeq) + '</span>' +
          '<div><div class="matrix-seq-static">' + U.renderCompactSeqHtml(builtSeq) + '</div>' +
          '<div class="row-base-meta">' + U.escapeHtml(U.formatHexSeq(builtSeq)) + ' · Click to inspect/copy</div></div>' +
        '</div>'
      );
      html.push('</div></div>');

      // LA vertical vs ZWNJ horizontal stacks
      var laFiltered = d.mozhi2.laStackPairs.filter(function (p) {
        return !q || matchesSearch(p.vertical, q) || matchesSearch(p.horizontal, q);
      });
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">ല Vertical Stacks vs. Horizontal ZWNJ (' + otTagHtml('akhn') + ' / ' + otTagHtml('ZWNJ') + ')</h2>' +
        '<p class="section-sub">All ' + d.mozhi2.laStackPairs.length + ' ല-initial vertical stacks auto-discovered from GSUB, contrasted with horizontal ZWNJ forms</p></div>' +
        '<span class="section-count">' + laFiltered.length + ' pairs</span></div>'
      );
      html.push('<div class="contrast-grid">');
      laFiltered.forEach(function (pair) {
        var k1 = registerInspect(pair.vertical);
        var k2 = registerInspect(pair.horizontal);
        html.push(
          '<div class="contrast-card">' +
            '<div class="contrast-card-head"><span>' + U.escapeHtml(pair.label) + '</span><span class="tab-count">' + U.escapeHtml(pair.vertical.glyphName) + '</span></div>' +
            '<div class="contrast-pair">' +
              '<div class="contrast-item" data-inspect-id="' + k1 + '"><div class="contrast-item-label">Vertical</div><div class="specimen-text" lang="ml">' + U.escapeHtml(pair.vertical.seq) + '</div><div class="matrix-seq-static">' + U.renderCompactSeqHtml(pair.vertical.seq) + '</div></div>' +
              '<div class="contrast-item" data-inspect-id="' + k2 + '"><div class="contrast-item-label">Horizontal (ZWNJ)</div><div class="specimen-text" lang="ml">' + U.escapeHtml(pair.horizontal.seq) + '</div><div class="matrix-seq-static">' + U.renderCompactSeqHtml(pair.horizontal.seq) + '</div></div>' +
            '</div>' +
          '</div>'
        );
      });
      html.push('</div></div>');

      // Below-base l4.sub (all 26 live bases!) vs l3.sub (12 PlainLaBase)
      var l4List = d.mozhi2.l4SubBases.filter(function (x) { return matchesSearch(x, q); });
      var l3List = d.mozhi2.l3SubBases.filter(function (x) { return matchesSearch(x, q); });
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Below-Base ◌്ല Sign (l4.sub · ' + d.mozhi2.l4SubBases.length + ' Live Bases from ' + otTagHtml('calt') + ')</h2>' +
        '<p class="section-sub">Consonants discovered directly from calt coverage that attach the centered below-base ◌്ല sign on X + ZWJ + ◌് + ല</p></div>' +
        '<span class="section-count">' + l4List.length + ' bases</span></div>'
      );
      html.push('<div class="tile-grid">');
      l4List.forEach(function (it) { html.push(renderGlyphTileHtml(it, { anchorText: it.label, cornerBadge: 'l4.sub' })); });
      html.push('</div></div>');

      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Full Subscript ല (l3.sub · ' + d.mozhi2.l3SubBases.length + ' PlainLaBase Consonants)</h2>' +
        '<p class="section-sub">Consonants whose plain X + ◌് + ല already forms a below-base ◌്ല ligature, so X + ZWJ + ◌് + ല stacks a full subscript ല</p></div>' +
        '<span class="section-count">' + l3List.length + ' bases</span></div>'
      );
      html.push('<div class="tile-grid">');
      l3List.forEach(function (it) { html.push(renderGlyphTileHtml(it, { anchorText: it.label, cornerBadge: 'l3.sub' })); });
      html.push('</div></div>');

      // ZWJ Subscripts, Vowel Hoisting, 3-level mkmk
      var subCases = d.mozhi2.zwjSubscripts.filter(function (x) { return matchesSearch(x, q); });
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">ZWJ Subscripts, Vowel Hoisting &amp; 3-Level ' + otTagHtml('mkmk') + ' Stacks</h2>' +
        '<p class="section-sub">Including ഴ്വ vs. ഴ‍്വ, pre-base vowel hoisting across ZWJ, and 3-level subscript chains</p></div>' +
        '<span class="section-count">' + subCases.length + ' cases</span></div>'
      );
      html.push('<div class="contrast-grid">');
      subCases.forEach(function (c) {
        if (c.altSeq) {
          var ka = registerInspect({ seq: c.seq, feature: 'akhn', present: true, note: 'Vertical ഴ്വ ligature' });
          var kb = registerInspect({ seq: c.altSeq, feature: 'pstf (ZWJ)', present: true, note: 'Connected post-base ഴ‍്വ' });
          html.push(
            '<div class="contrast-card">' +
              '<div class="contrast-card-head"><span>' + U.escapeHtml(c.label) + '</span></div>' +
              '<div class="contrast-pair">' +
                '<div class="contrast-item" data-inspect-id="' + ka + '"><div class="contrast-item-label">Vertical</div><div class="specimen-text" lang="ml">' + U.escapeHtml(c.seq) + '</div><div class="matrix-seq-static">' + U.renderCompactSeqHtml(c.seq) + '</div></div>' +
                '<div class="contrast-item" data-inspect-id="' + kb + '"><div class="contrast-item-label">Connected (ZWJ)</div><div class="specimen-text" lang="ml">' + U.escapeHtml(c.altSeq) + '</div><div class="matrix-seq-static">' + U.renderCompactSeqHtml(c.altSeq) + '</div></div>' +
              '</div>' +
            '</div>'
          );
        } else {
          var kc = registerInspect(c);
          html.push(
            '<div class="contrast-card">' +
              '<div class="contrast-card-head"><span>' + U.escapeHtml(c.label) + '</span></div>' +
              '<div class="contrast-item" data-inspect-id="' + kc + '">' +
                '<div class="specimen-text" lang="ml">' + U.escapeHtml(c.seq) + '</div>' +
                '<div class="matrix-seq-static">' + U.renderCompactSeqHtml(c.seq) + '</div>' +
              '</div>' +
              '<p class="contrast-card-note">' + U.escapeHtml(c.note) + '</p>' +
            '</div>'
          );
        }
      });
      html.push('</div></div>');

      // ZWNJ Disconnected & Standalone Signs
      var discList = d.mozhi2.disconnected.filter(function (x) { return matchesSearch(x, q); });
      var standList = d.mozhi2.standalone.filter(function (x) { return matchesSearch(x, q); });
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">ZWNJ Disconnected &amp; Standalone Signs (' + otTagHtml('calt') + ')</h2>' +
        '<p class="section-sub">Wide disconnected signs via ZWNJ plus bare/ZWJ standalone consonant signs</p></div>' +
        '<span class="section-count">' + (discList.length + standList.length) + ' cases</span></div>'
      );
      html.push('<div class="tile-grid is-wide">');
      discList.concat(standList).forEach(function (it) {
        html.push(renderGlyphTileHtml(it, { anchorText: it.label }));
      });
      html.push('</div></div>');
    } else if (state.fourWayFilter === 'gpos') {
      // abvm marks
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Above-Base Marks (' + otTagHtml('abvm') + ')</h2>' +
        '<p class="section-sub">Live mark-to-base anchors covering all ' + d.gposShowcase.abvmExamples.length + ' above-base marks across consonants, vowels, and conjuncts</p></div></div>'
      );
      html.push('<div class="contrast-grid">');
      d.gposShowcase.abvmExamples.forEach(function (ex) {
        html.push('<div class="contrast-card"><div class="contrast-card-head"><span>' + U.escapeHtml(ex.shortName) + '</span><span class="tab-count">U+' + ex.hex + '</span></div><div class="tile-grid">');
        ex.samples.forEach(function (s) {
          html.push(renderGlyphTileHtml({ seq: s.seq, feature: 'abvm', present: s.present, note: 'GPOS abvm anchor for ' + ex.markName }, { anchorText: U.formatHexSeq(s.seq) }));
        });
        html.push('</div></div>');
      });
      html.push('</div></div>');

      // blwm u1.alt / u2.alt bases
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Below-Base ◌ു / ◌ൂ Fallback (' + otTagHtml('blwm') + ')</h2>' +
        '<p class="section-sub">Bases extracted live from calt_u_guard that attach u1.alt / u2.alt via blwm, contrasted with ZWNJ disconnected ◌ു</p></div></div>'
      );
      html.push('<div class="contrast-grid">');
      d.gposShowcase.blwmUAltExamples.forEach(function (b) {
        var ku = registerInspect({ seq: b.uSeq, feature: 'calt + blwm', present: true, note: 'u1.alt attached via blwm' });
        var kuu = registerInspect({ seq: b.uuSeq, feature: 'calt + blwm', present: true, note: 'u2.alt attached via blwm' });
        var kd = registerInspect({ seq: b.discUSeq, feature: 'ZWNJ guard', present: true, note: 'ZWNJ skips u1.alt fallback' });
        html.push(
          '<div class="contrast-card">' +
            '<div class="contrast-card-head"><span lang="ml">' + U.escapeHtml(b.label) + '</span><span class="tab-count">u1.alt · u2.alt · ZWNJ</span></div>' +
            '<div class="tile-grid">' +
              '<button type="button" class="glyph-tile" data-inspect-id="' + ku + '"><span class="tile-stage is-text-stage"><span class="specimen-text" lang="ml">' + U.escapeHtml(b.uSeq) + '</span></span><span class="tile-anchor">+ ◌ു (blwm)</span></button>' +
              '<button type="button" class="glyph-tile" data-inspect-id="' + kuu + '"><span class="tile-stage is-text-stage"><span class="specimen-text" lang="ml">' + U.escapeHtml(b.uuSeq) + '</span></span><span class="tile-anchor">+ ◌ൂ (blwm)</span></button>' +
              '<button type="button" class="glyph-tile" data-inspect-id="' + kd + '"><span class="tile-stage is-text-stage"><span class="specimen-text" lang="ml">' + U.escapeHtml(b.discUSeq) + '</span></span><span class="tile-anchor">ZWNJ + ◌ു</span></button>' +
            '</div>' +
          '</div>'
        );
      });
      html.push('</div></div>');

      // dist & kern live positioning pairs
      var pairs = d.gposShowcase.pairs.filter(function (p) { return matchesSearch(p, q); });
      html.push('<div class="section-block">');
      html.push(
        '<div class="section-head"><div><h2 class="section-title">Distance &amp; Kerning Pairs (' + otTagHtml('dist') + ' / ' + otTagHtml('kern') + ')</h2>' +
        '<p class="section-sub">Live positioning deltas extracted directly from GPOS PairPos tables</p></div>' +
        '<span class="section-count">' + pairs.length + ' sampled pairs</span></div>'
      );
      html.push('<div class="tile-grid is-wide">');
      pairs.forEach(function (p) {
        var sign = p.delta > 0 ? '+' + p.delta : String(p.delta);
        html.push(renderGlyphTileHtml({
          seq: p.seq,
          feature: p.feature,
          present: p.present,
          note: p.feature + ' pair ' + p.pairLabel + ' (' + sign + ' font units)'
        }, { anchorText: p.pairLabel, cornerBadge: p.feature + ' ' + sign }));
      });
      html.push('</div></div>');
    }

    panels.fourway.innerHTML = html.join('');
  }

  function renderGlyphsTab() {
    var d = state.data;
    var q = state.searchQuery;
    var counts = d.glyphRoleCounts;
    var html = [];

    html.push('<p class="interaction-hint">Complete <code>0..' + (d.summary.numGlyphs - 1) + '</code> binary glyph atlas rendered directly from <code>glyf</code> quadratic outlines (including 5-level composites, 2×2 affine transforms, and unmapped component building blocks). Toggle <strong>Metrics</strong> in the toolbar to inspect ascender, baseline, descender, and advance-width guides.</p>');

    var roleDefs = [
      { id: 'all', label: 'All Glyphs', n: counts.all },
      { id: 'mapped', label: 'Mapped (cmap)', n: counts.mapped },
      { id: 'ligature', label: 'Ligatures', n: counts.ligature },
      { id: 'sub_alt_disc', label: 'Sub / Alt / Disc', n: counts.sub_alt_disc },
      { id: 'mark', label: 'Marks', n: counts.mark },
      { id: 'component', label: 'Components', n: counts.component },
      { id: 'orphan', label: 'Orphans', n: counts.orphan }
    ];

    html.push('<div class="filter-bar">');
    roleDefs.forEach(function (r) {
      html.push(
        '<button type="button" class="filter-pill' + (state.glyphFilter === r.id ? ' is-active' : '') + '" data-glyph-filter="' + r.id + '">' +
        U.escapeHtml(r.label) + ' <span class="pill-n">' + r.n + '</span></button>'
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
      html.push('<div class="tile-grid">');
      filtered.forEach(function (g) {
        var rec = {
          gid: g.gid,
          glyphName: g.glyphName,
          gdefLabel: g.gdefLabel,
          seq: g.seq,
          cp: g.cps.length > 0 ? g.cps[0] : null,
          isCombining: g.cps.length > 0 ? U.isCombiningMark(g.cps[0]) : false,
          isInvisible: g.cps.length > 0 ? U.isInvisibleControl(g.cps[0]) : false,
          present: true,
          feature: g.role,
          note: g.provenance,
          advanceWidth: g.advanceWidth,
          lsb: g.lsb,
          bbox: g.bbox,
          isComposite: g.isComposite
        };
        html.push(renderGlyphTileHtml(rec, {
          forceSvg: true,
          anchorText: '#' + g.gid + ' · ' + g.glyphName,
          cornerBadge: g.gdefLabel === 'Component' ? 'comp' : ''
        }));
      });
      html.push('</div>');
    }

    panels.glyphs.innerHTML = html.join('');
  }

  function renderSandboxTab() {
    var d = state.data;
    var text = state.sandboxText || (d.sandboxPresets[0] ? d.sandboxPresets[0].text : '');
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

    var presetBtns = d.sandboxPresets.map(function (p) {
      return '<button type="button" class="filter-pill" data-preset="' + p.id + '">' + U.escapeHtml(p.label) + '</button>';
    }).join('');

    var sizes = [15, 20, 26, 36, 48, 64];
    var waterfallHtml = sizes.map(function (sz) {
      return (
        '<div class="waterfall-row">' +
          '<span class="waterfall-size">' + sz + 'px</span>' +
          '<div>' +
            '<div class="waterfall-text" lang="ml" style="font-size:' + sz + 'px">' + U.escapeHtml(text) + '</div>' +
            '<div class="waterfall-ref" lang="ml" style="font-size:' + sz + 'px">' + U.escapeHtml(text) + '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    panels.sandbox.innerHTML =
      '<div class="sandbox-box">' +
        '<div class="preset-row">' + presetBtns + '</div>' +
        '<textarea id="sandbox-input" class="sandbox-input" lang="ml" spellcheck="false" aria-label="Type or paste Malayalam text to test in Sulekha">' + U.escapeHtml(text) + '</textarea>' +
        '<div class="sandbox-dissect">' +
          '<div class="sandbox-dissect-head">' +
            '<span><strong>Live Unicode Sequence Dissector</strong> (' + cps.length + ' scalars' +
              (missingCount > 0 ? ' · <strong style="color:var(--red)">' + missingCount + ' unmapped in cmap</strong>' : ' · all mapped in cmap') +
            ')</span>' +
            '<button type="button" class="btn btn-subtle btn-copy-seq" id="btn-sandbox-copy">Copy text</button>' +
          '</div>' +
          '<div id="sandbox-cp-grid">' + U.renderCpGridHtml(text.slice(0, 180), cmap) + (text.length > 180 ? '<p class="section-sub">Showing first 180 code units in dissector.</p>' : '') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="section-head"><div><h2 class="section-title">Typographic Waterfall</h2>' +
      '<p class="section-sub">Rendered directly from the loaded Sulekha binary (enable <strong>Compare</strong> in the toolbar for reference comparison)</p></div></div>' +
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
  // Singleton Click/Tap Inspector Popover
  // =========================================================================

  function positionPopover(anchorEl) {
    if (window.innerWidth <= 819) return; // mobile CSS docks as bottom sheet
    var rect = anchorEl.getBoundingClientRect();
    var pw = Math.min(390, window.innerWidth - 24);
    var ph = elPopover.getBoundingClientRect().height || 340;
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
        // Prefer beside the cell if neither below nor above clears the sticky bar
        top = Math.max(minTop, Math.min(rect.top, window.innerHeight - ph - 12));
        if (rect.right + 10 + pw <= window.innerWidth - 12) left = rect.right + 10;
        else if (rect.left - 10 - pw >= 12) left = rect.left - 10 - pw;
      }
    }
    elPopover.style.left = Math.round(left) + 'px';
    elPopover.style.top = Math.round(top) + 'px';
  }

  function openPopover(key, anchorEl) {
    var rec = state.inspectMap.get(key);
    if (!rec || !state.font) return;

    if (state.activeAnchorEl) state.activeAnchorEl.classList.remove('is-selected');
    state.activeInspectKey = key;
    state.activeAnchorEl = anchorEl;
    state.popoverShowSvg = !rec.seq || !!rec.isCombining;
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
    var aw = hasGid ? font.advanceWidths[gid] : null;
    var lsb = hasGid ? font.lsbs[gid] : null;
    var gl = hasGid ? font.glyf.getGlyph(gid) : null;

    var title = rec.fullName || (rec.seq ? U.formatShortNameSeq(rec.seq) : (glyphName || 'Glyph'));
    var sub = [];
    if (hasGid) sub.push('GID #' + gid);
    if (glyphName) sub.push(glyphName);
    if (gdefLabel) sub.push(gdefLabel);

    var stageContent = '';
    if (rec.present === false) {
      stageContent = state.data.makeSvgMarkup(0, { guides: true });
    } else if (rec.isInvisible) {
      stageContent = '<span class="ctrl-badge">' + U.escapeHtml(rec.shortName || U.formatShortNameSeq(rec.seq)) + '</span>';
    } else if ((state.popoverShowSvg || !rec.seq || rec.isCombining) && hasGid) {
      stageContent = state.data.makeSvgMarkup(gid, {
        dottedCircle: !!rec.isCombining,
        cp: rec.cp,
        guides: true
      });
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

    var toggleOutlineBtn = (rec.seq && !rec.isCombining && !rec.isInvisible && hasGid)
      ? '<button type="button" class="btn btn-subtle" id="pop-toggle-svg">' + (state.popoverShowSvg ? 'Show live text' : 'Show glyf SVG') + '</button>'
      : '';

    var metaRows = [];
    if (rec.feature) metaRows.push('<span>Feature: ' + otTagHtml(rec.feature) + '</span>');
    if (aw !== null) metaRows.push('<span>Advance: ' + aw + ' u</span>');
    if (lsb !== null) metaRows.push('<span>LSB: ' + lsb + ' u</span>');
    if (gl && gl.bbox) {
      metaRows.push('<span>BBox: [' + gl.bbox.xMin + ', ' + gl.bbox.yMin + ', ' + gl.bbox.xMax + ', ' + gl.bbox.yMax + ']</span>');
    }
    if (gl) metaRows.push('<span>Outline: ' + (gl.isComposite ? 'Composite' : 'Simple') + '</span>');

    var seqHtml = rec.seq
      ? '<div class="pop-section-label">Unicode Sequence (select hex to copy bare code points)</div>' +
        U.renderCpGridHtml(rec.seq, font.cmap.cpToGid)
      : '<div class="pop-section-label">Unmapped Font Component</div><p class="section-sub">' + U.escapeHtml(rec.note || 'Internal outline component referenced by composite glyphs.') + '</p>';

    var actionsHtml = rec.seq
      ? '<button type="button" class="btn btn-primary btn-copy-seq" id="pop-copy-seq">Copy</button>' +
        '<button type="button" class="btn btn-copy-hex" id="pop-copy-hex">Copy Hex</button>' +
        '<button type="button" class="btn btn-copy-esc" id="pop-copy-esc">Copy \\u</button>' +
        '<button type="button" class="btn btn-subtle" id="pop-to-sandbox">Sandbox</button>' +
        toggleOutlineBtn
      : toggleOutlineBtn;

    elPopover.innerHTML =
      '<div class="pop-head">' +
        '<div><h3 class="pop-title">' + U.escapeHtml(title) + '</h3>' +
        '<div class="pop-sub">' + U.escapeHtml(sub.join(' · ')) + '</div></div>' +
        '<button type="button" class="pop-close" id="pop-close" aria-label="Close inspector">&times;</button>' +
      '</div>' +
      '<div class="pop-stage">' + stageContent + '</div>' +
      seqHtml +
      (rec.note && rec.seq ? '<p class="section-sub" style="margin-top:8px">' + U.escapeHtml(rec.note) + '</p>' : '') +
      (metaRows.length ? '<div class="pop-meta-grid">' + metaRows.join('') + '</div>' : '') +
      (actionsHtml ? '<div class="pop-actions">' + actionsHtml + '</div>' : '');
  }

  function closePopover() {
    elPopover.classList.remove('is-open');
    if (state.activeAnchorEl) {
      state.activeAnchorEl.classList.remove('is-selected');
      state.activeAnchorEl = null;
    }
    state.activeInspectKey = null;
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
    elBtnTheme.textContent = isDark ? 'Light' : 'Dark';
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

  function switchTab(tabId) {
    if (!panels[tabId]) return;
    closePopover();
    state.activeTab = tabId;
    if (window.location.hash !== '#' + tabId) {
      try { history.replaceState(null, '', '#' + tabId); } catch (_e) {}
    }
    renderActiveTab();
  }

  // Delegated interactions inside main content
  elMain.addEventListener('click', function (ev) {
    var conjBtn = ev.target.closest('[data-conj-filter]');
    if (conjBtn) {
      state.conjunctFilter = conjBtn.dataset.conjFilter;
      state.mountedTabs.conjuncts = false;
      closePopover();
      renderActiveTab();
      return;
    }
    var fwBtn = ev.target.closest('[data-fw-filter]');
    if (fwBtn) {
      state.fourWayFilter = fwBtn.dataset.fwFilter;
      state.mountedTabs.fourway = false;
      closePopover();
      renderActiveTab();
      return;
    }
    var gBtn = ev.target.closest('[data-glyph-filter]');
    if (gBtn) {
      state.glyphFilter = gBtn.dataset.glyphFilter;
      state.mountedTabs.glyphs = false;
      closePopover();
      renderActiveTab();
      return;
    }
    var presetBtn = ev.target.closest('[data-preset]');
    if (presetBtn && state.data) {
      var found = state.data.sandboxPresets.find(function (p) { return p.id === presetBtn.dataset.preset; });
      if (found) {
        state.sandboxText = found.text;
        state.mountedTabs.sandbox = false;
        renderActiveTab();
      }
      return;
    }
    if (ev.target.id === 'btn-sandbox-copy') {
      copyText(state.sandboxText || '').then(function () {
        flashButtonLabel(ev.target, 'Copied ✓');
      });
      return;
    }

    var inspectEl = ev.target.closest('[data-inspect-id]');
    if (inspectEl) {
      var key = inspectEl.dataset.inspectId;
      var rec = state.inspectMap.get(key);
      if (ev.shiftKey && rec && rec.seq) {
        copyText(rec.seq).then(function () {
          showToast('Copied: ' + rec.seq + ' (' + U.formatHexSeq(rec.seq) + ')');
        });
        return;
      }
      if (state.activeInspectKey === key) {
        closePopover();
      } else {
        openPopover(key, inspectEl);
      }
    }
  });

  // Live updates for Sandbox textarea and Host x Subscript builder
  elMain.addEventListener('input', function (ev) {
    if (ev.target.id === 'sandbox-input') {
      state.sandboxText = ev.target.value;
      var cmap = state.font ? state.font.cmap.cpToGid : null;
      var gridEl = document.getElementById('sandbox-cp-grid');
      if (gridEl) gridEl.innerHTML = U.renderCpGridHtml(state.sandboxText.slice(0, 180), cmap);
      var wf = document.getElementById('waterfall-list');
      if (wf) {
        wf.querySelectorAll('.waterfall-text, .waterfall-ref').forEach(function (node) {
          node.textContent = state.sandboxText;
        });
      }
    }
  });

  elMain.addEventListener('change', function (ev) {
    if (ev.target.id === 'builder-host' || ev.target.id === 'builder-sub' || ev.target.id === 'builder-vowel') {
      if (ev.target.id === 'builder-host') state.builderHost = ev.target.value;
      if (ev.target.id === 'builder-sub') state.builderSub = ev.target.value;
      if (ev.target.id === 'builder-vowel') state.builderVowel = ev.target.value;
      state.mountedTabs.fourway = false;
      renderActiveTab();
    }
  });

  // Popover button handlers
  elPopover.addEventListener('click', function (ev) {
    var rec = state.activeInspectKey ? state.inspectMap.get(state.activeInspectKey) : null;
    if (ev.target.id === 'pop-close') { closePopover(); return; }
    if (!rec) return;
    if (ev.target.id === 'pop-copy-seq' && rec.seq) {
      copyText(rec.seq).then(function () { flashButtonLabel(ev.target, 'Copied ✓'); });
    } else if (ev.target.id === 'pop-copy-hex' && rec.seq) {
      copyText(U.formatHexSeq(rec.seq)).then(function () { flashButtonLabel(ev.target, 'Copied ✓'); });
    } else if (ev.target.id === 'pop-copy-esc' && rec.seq) {
      copyText(U.formatJsEscapeSeq(rec.seq)).then(function () { flashButtonLabel(ev.target, 'Copied ✓'); });
    } else if (ev.target.id === 'pop-to-sandbox' && rec.seq) {
      state.sandboxText = rec.seq + (state.sandboxText ? ' · ' + state.sandboxText : '');
      state.mountedTabs.sandbox = false;
      closePopover();
      switchTab('sandbox');
    } else if (ev.target.id === 'pop-toggle-svg') {
      state.popoverShowSvg = !state.popoverShowSvg;
      renderPopoverBody(rec);
    }
  });

  // Dismiss popover on outside click or Esc
  document.addEventListener('click', function (ev) {
    if (!elPopover.classList.contains('is-open')) return;
    if (elPopover.contains(ev.target)) return;
    if (ev.target.closest('[data-inspect-id]')) return;
    closePopover();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && elPopover.classList.contains('is-open')) {
      closePopover();
    }
  });

  // Health strip jump pills & notice actions
  elHealthMetrics.addEventListener('click', function (ev) {
    var pill = ev.target.closest('[data-jump-tab]');
    if (pill) switchTab(pill.dataset.jumpTab);
  });

  elNotice.addEventListener('click', function (ev) {
    var act = ev.target.closest('[data-action]');
    if (!act) return;
    if (act.dataset.action === 'pick-local') elFileInput.click();
    else if (act.dataset.action === 'fetch-gh') fetchAndLoadFont(GITHUB_PAGES_FONT_URL, 'no-cache');
    else if (act.dataset.action === 'reload-default') fetchAndLoadFont(DEFAULT_FONT_URL, 'reload');
  });

  // Navigation tabs
  document.querySelectorAll('.nav-tab').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });

  // Search with debounce
  var searchTimer = null;
  elSearch.addEventListener('input', function () {
    elSearchClear.classList.toggle('is-visible', elSearch.value.length > 0);
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.searchQuery = elSearch.value;
      state.mountedTabs = Object.create(null);
      closePopover();
      renderActiveTab();
    }, 110);
  });

  elSearchClear.addEventListener('click', function () {
    elSearch.value = '';
    elSearchClear.classList.remove('is-visible');
    state.searchQuery = '';
    state.mountedTabs = Object.create(null);
    closePopover();
    renderActiveTab();
    elSearch.focus();
  });

  // Size slider (single CSS var update -> zero DOM rebuild)
  elSizeSlider.addEventListener('input', function () {
    var px = elSizeSlider.value + 'px';
    elSizeVal.textContent = px;
    document.documentElement.style.setProperty('--specimen-size', px);
  });

  // Metrics & Compare toggles
  elBtnMetrics.addEventListener('click', function () {
    var on = elBtnMetrics.getAttribute('aria-pressed') !== 'true';
    elBtnMetrics.setAttribute('aria-pressed', on ? 'true' : 'false');
    document.body.classList.toggle('show-metrics', on);
  });

  elBtnCompare.addEventListener('click', function () {
    var on = elBtnCompare.getAttribute('aria-pressed') !== 'true';
    elBtnCompare.setAttribute('aria-pressed', on ? 'true' : 'false');
    document.body.classList.toggle('show-compare', on);
  });

  elBtnTheme.addEventListener('click', toggleTheme);
  elBtnReload.addEventListener('click', function () {
    fetchAndLoadFont(DEFAULT_FONT_URL, 'reload');
  });
  elBtnLocal.addEventListener('click', function () {
    elFileInput.click();
  });

  function handleLocalFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      applyFontBuffer(reader.result, file.name).then(function () {
        if (!state.woff2Only) showToast('Loaded local font: ' + file.name);
      }).catch(function (err) {
        setNotice('<strong>Could not parse ' + U.escapeHtml(file.name) + ':</strong> ' + U.escapeHtml(err.message || String(err)), true);
      });
    };
    reader.readAsArrayBuffer(file);
  }

  elFileInput.addEventListener('change', function () {
    if (elFileInput.files && elFileInput.files[0]) {
      handleLocalFile(elFileInput.files[0]);
      elFileInput.value = '';
    }
  });

  // Full-window drag-and-drop for instant pre-push .ttf testing
  var dragDepth = 0;
  window.addEventListener('dragenter', function (ev) {
    if (ev.dataTransfer && ev.dataTransfer.types && Array.prototype.indexOf.call(ev.dataTransfer.types, 'Files') !== -1) {
      dragDepth++;
      elDropOverlay.classList.add('is-active');
    }
  });
  window.addEventListener('dragleave', function () {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) elDropOverlay.classList.remove('is-active');
  });
  window.addEventListener('dragover', function (ev) { ev.preventDefault(); });
  window.addEventListener('drop', function (ev) {
    ev.preventDefault();
    dragDepth = 0;
    elDropOverlay.classList.remove('is-active');
    if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
      handleLocalFile(ev.dataTransfer.files[0]);
    }
  });

  // Boot
  syncThemeButton();
  var initHash = (window.location.hash || '').replace(/^#/, '');
  if (panels[initHash]) state.activeTab = initHash;

  var urlParams = new URLSearchParams(window.location.search || '');
  var customFontUrl = urlParams.get('font');
  fetchAndLoadFont(customFontUrl || DEFAULT_FONT_URL, 'no-cache');
})();
