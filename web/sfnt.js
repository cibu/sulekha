/*
 * Sulekha Pure-JavaScript TrueType / OpenType (SFNT) Binary Introspector (UMD)
 *
 * Parses head, maxp, hhea, OS/2, name, hmtx, cmap (4 & 12), post (2.0), loca,
 * glyf (simple + arbitrary-depth composite with 2x2 affine transforms -> SVG),
 * GDEF, GSUB (LookupTypes 1, 2, 3, 4, 5, 6, 7), and GPOS (LookupTypes 2, 4, 6, 9).
 *
 * Strictly filters GSUB inversion to mlm2 script lookups (preventing legacy mlym
 * reversed rules from polluting canonical Unicode sequences) and exposes live
 * calt/GPOS coverage sets for parametric Malayalam & Mozhi 2 verification.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SulekhaSFNT = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAC_STANDARD_NAMES = [
    '.notdef', '.null', 'nonmarkingreturn', 'space', 'exclam', 'quotedbl', 'numbersign',
    'dollar', 'percent', 'ampersand', 'quotesingle', 'parenleft', 'parenright', 'asterisk',
    'plus', 'comma', 'hyphen', 'period', 'slash', 'zero', 'one', 'two', 'three', 'four',
    'five', 'six', 'seven', 'eight', 'nine', 'colon', 'semicolon', 'less', 'equal', 'greater',
    'question', 'at', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N',
    'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'bracketleft', 'backslash',
    'bracketright', 'asciicircum', 'underscore', 'grave', 'a', 'b', 'c', 'd', 'e', 'f', 'g',
    'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y',
    'z', 'braceleft', 'bar', 'braceright', 'asciitilde', 'Adieresis', 'Aring', 'Ccedilla',
    'Eacute', 'Ntilde', 'Odieresis', 'Udieresis', 'aacute', 'agrave', 'acircumflex', 'adieresis',
    'atilde', 'aring', 'ccedilla', 'eacute', 'egrave', 'ecircumflex', 'edieresis', 'iacute',
    'igrave', 'icircumflex', 'idieresis', 'ntilde', 'oacute', 'ograve', 'ocircumflex',
    'odieresis', 'otilde', 'uacute', 'ugrave', 'ucircumflex', 'udieresis', 'dagger', 'degree',
    'cent', 'sterling', 'section', 'bullet', 'paragraph', 'germandbls', 'registered',
    'copyright', 'trademark', 'acute', 'dieresis', 'notequal', 'AE', 'Oslash', 'infinity',
    'plusminus', 'lessequal', 'greaterequal', 'yen', 'mu', 'partialdiff', 'summation',
    'product', 'pi', 'integral', 'ordfeminine', 'ordmasculine', 'Omega', 'ae', 'oslash',
    'questiondown', 'exclamdown', 'logicalnot', 'radical', 'florin', 'approxequal', 'Delta',
    'guillemotleft', 'guillemotright', 'ellipsis', 'nonbreakingspace', 'Agrave', 'Atilde',
    'Otilde', 'OE', 'oe', 'endash', 'emdash', 'quotedblleft', 'quotedblright', 'quoteleft',
    'quoteright', 'divide', 'lozenge', 'ydieresis', 'Ydieresis', 'fraction', 'currency',
    'guilsinglleft', 'guilsinglright', 'fi', 'fl', 'daggerdbl', 'periodcentered',
    'quotesinglbase', 'quotedblbase', 'perthousand', 'Acircumflex', 'Ecircumflex', 'Aacute',
    'Edieresis', 'Egrave', 'Iacute', 'Icircumflex', 'Idieresis', 'Igrave', 'Oacute',
    'Ocircumflex', 'apple', 'Ograve', 'Uacute', 'Ucircumflex', 'Ugrave', 'dotlessi',
    'circumflex', 'tilde', 'macron', 'breve', 'dotaccent', 'ring', 'cedilla', 'hungarumlaut',
    'ogonek', 'caron', 'Lslash', 'lslash', 'Scaron', 'scaron', 'Zcaron', 'zcaron',
    'brokenbar', 'Eth', 'eth', 'Yacute', 'yacute', 'Thorn', 'thorn', 'minus', 'multiply',
    'onesuperior', 'twosuperior', 'threesuperior', 'onehalf', 'onequarter', 'threequarters',
    'franc', 'Gbreve', 'gbreve', 'Idotaccent', 'Scedilla', 'scedilla', 'Cacute', 'cacute',
    'Ccaron', 'ccaron', 'dcroat'
  ];

  var GDEF_CLASS_LABELS = {
    0: 'Unclassified',
    1: 'Base',
    2: 'Ligature',
    3: 'Mark',
    4: 'Component'
  };

  function readTag(dv, offset) {
    return String.fromCharCode(
      dv.getUint8(offset),
      dv.getUint8(offset + 1),
      dv.getUint8(offset + 2),
      dv.getUint8(offset + 3)
    );
  }

  function readInt64Seconds(dv, offset) {
    var hi = dv.getInt32(offset, false);
    var lo = dv.getUint32(offset + 4, false);
    return hi * 4294967296 + lo;
  }

  function macTimestampToIso(macSec) {
    // Mac epoch 1904-01-01T00:00:00Z -> Unix epoch delta = 2082844800 seconds
    var unixMs = (macSec - 2082844800) * 1000;
    if (!Number.isFinite(unixMs) || unixMs < 0) return '';
    try {
      return new Date(unixMs).toISOString().replace(/\.\d{3}Z$/, 'Z');
    } catch (_e) {
      return '';
    }
  }

  // Pure-JS SHA-256 (works identically over HTTPS, plain HTTP, file://, and Node)
  var SHA_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function sha256Hex(arrayBuffer) {
    var data = new Uint8Array(arrayBuffer);
    var len = data.length;
    var bitLenHi = Math.floor((len * 8) / 4294967296);
    var bitLenLo = (len * 8) >>> 0;
    var paddedLen = ((len + 9 + 63) & ~63);
    var buf = new Uint8Array(paddedLen);
    buf.set(data);
    buf[len] = 0x80;
    var dv = new DataView(buf.buffer);
    dv.setUint32(paddedLen - 8, bitLenHi, false);
    dv.setUint32(paddedLen - 4, bitLenLo, false);

    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Int32Array(64);

    for (var offset = 0; offset < paddedLen; offset += 64) {
      for (var i = 0; i < 16; i++) {
        w[i] = dv.getInt32(offset + i * 4, false);
      }
      for (var j = 16; j < 64; j++) {
        var s0 = ((w[j - 15] >>> 7) | (w[j - 15] << 25)) ^ ((w[j - 15] >>> 18) | (w[j - 15] << 14)) ^ (w[j - 15] >>> 3);
        var s1 = ((w[j - 2] >>> 17) | (w[j - 2] << 15)) ^ ((w[j - 2] >>> 19) | (w[j - 2] << 13)) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0;
      }
      var a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (var k = 0; k < 64; k++) {
        var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + SHA_K[k] + w[k]) | 0;
        var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + temp1) | 0;
        d = c; c = b; b = a; a = (temp1 + temp2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    var words = [h0, h1, h2, h3, h4, h5, h6, h7];
    var hex = '';
    for (var m = 0; m < words.length; m++) {
      hex += (words[m] >>> 0).toString(16).padStart(8, '0');
    }
    return hex;
  }

  function parseCoverage(dv, offset) {
    if (!offset || offset >= dv.byteLength) return [];
    var format = dv.getUint16(offset, false);
    var glyphs = [];
    if (format === 1) {
      var count = dv.getUint16(offset + 2, false);
      for (var i = 0; i < count; i++) {
        glyphs.push(dv.getUint16(offset + 4 + i * 2, false));
      }
    } else if (format === 2) {
      var rangeCount = dv.getUint16(offset + 2, false);
      for (var r = 0; r < rangeCount; r++) {
        var base = offset + 4 + r * 6;
        var startGid = dv.getUint16(base, false);
        var endGid = dv.getUint16(base + 2, false);
        for (var g = startGid; g <= endGid; g++) {
          glyphs.push(g);
        }
      }
    }
    return glyphs;
  }

  function parseClassDef(dv, offset) {
    var map = new Map();
    if (!offset || offset >= dv.byteLength) return map;
    var format = dv.getUint16(offset, false);
    if (format === 1) {
      var startGid = dv.getUint16(offset + 2, false);
      var count = dv.getUint16(offset + 4, false);
      for (var i = 0; i < count; i++) {
        var cls = dv.getUint16(offset + 6 + i * 2, false);
        if (cls !== 0) map.set(startGid + i, cls);
      }
    } else if (format === 2) {
      var rangeCount = dv.getUint16(offset + 2, false);
      for (var r = 0; r < rangeCount; r++) {
        var base = offset + 4 + r * 6;
        var s = dv.getUint16(base, false);
        var e = dv.getUint16(base + 2, false);
        var c = dv.getUint16(base + 4, false);
        if (c !== 0) {
          for (var g = s; g <= e; g++) map.set(g, c);
        }
      }
    }
    return map;
  }

  function parseLayoutHeader(dv, tableOff) {
    var scriptListOff = tableOff + dv.getUint16(tableOff + 4, false);
    var featureListOff = tableOff + dv.getUint16(tableOff + 6, false);
    var lookupListOff = tableOff + dv.getUint16(tableOff + 8, false);

    // Features: index -> { tag, lookupIndices }
    var featureCount = dv.getUint16(featureListOff, false);
    var features = [];
    for (var fi = 0; fi < featureCount; fi++) {
      var recOff = featureListOff + 2 + fi * 6;
      var tag = readTag(dv, recOff);
      var featOff = featureListOff + dv.getUint16(recOff + 4, false);
      var lkCount = dv.getUint16(featOff + 2, false);
      var lks = [];
      for (var k = 0; k < lkCount; k++) {
        lks.push(dv.getUint16(featOff + 4 + k * 2, false));
      }
      features.push({ index: fi, tag: tag, lookupIndices: lks });
    }

    // Scripts: tag -> { defaultFeatures: [featureIdx] }
    var scriptCount = dv.getUint16(scriptListOff, false);
    var scripts = {};
    var lookupBindings = {}; // lookupIndex -> [{ script, feature }]

    function bindScriptFeatures(scriptTag, langSysOff) {
      var reqFeature = dv.getUint16(langSysOff + 2, false);
      var fCount = dv.getUint16(langSysOff + 4, false);
      var fIndices = [];
      if (reqFeature !== 0xFFFF) fIndices.push(reqFeature);
      for (var idx = 0; idx < fCount; idx++) {
        fIndices.push(dv.getUint16(langSysOff + 6 + idx * 2, false));
      }
      var scriptFeatureTags = scripts[scriptTag] || (scripts[scriptTag] = {});
      for (var i = 0; i < fIndices.length; i++) {
        var fObj = features[fIndices[i]];
        if (!fObj) continue;
        if (!scriptFeatureTags[fObj.tag]) scriptFeatureTags[fObj.tag] = [];
        for (var j = 0; j < fObj.lookupIndices.length; j++) {
          var lIdx = fObj.lookupIndices[j];
          if (scriptFeatureTags[fObj.tag].indexOf(lIdx) === -1) {
            scriptFeatureTags[fObj.tag].push(lIdx);
          }
          if (!lookupBindings[lIdx]) lookupBindings[lIdx] = [];
          lookupBindings[lIdx].push({ script: scriptTag, feature: fObj.tag });
        }
      }
    }

    for (var si = 0; si < scriptCount; si++) {
      var sRec = scriptListOff + 2 + si * 6;
      var sTag = readTag(dv, sRec);
      var sOff = scriptListOff + dv.getUint16(sRec + 4, false);
      var defLangOff = dv.getUint16(sOff, false);
      if (defLangOff) bindScriptFeatures(sTag, sOff + defLangOff);
      var langCount = dv.getUint16(sOff + 2, false);
      for (var li = 0; li < langCount; li++) {
        var lOff = dv.getUint16(sOff + 4 + li * 6 + 4, false);
        bindScriptFeatures(sTag, sOff + lOff);
      }
    }

    return {
      scripts: scripts,
      features: features,
      lookupListOff: lookupListOff,
      lookupBindings: lookupBindings
    };
  }

  function parseGsub(dv, tableOff, numGlyphs) {
    var hdr = parseLayoutHeader(dv, tableOff);
    var lookupCount = dv.getUint16(hdr.lookupListOff, false);
    var lookups = [];

    function parseSubtable(type, subOff, out) {
      if (type === 7) {
        var extType = dv.getUint16(subOff + 2, false);
        var extDelta = dv.getUint32(subOff + 4, false);
        parseSubtable(extType, subOff + extDelta, out);
        return;
      }
      if (type === 1) {
        // SingleSubst
        var fmt = dv.getUint16(subOff, false);
        var cov = parseCoverage(dv, subOff + dv.getUint16(subOff + 2, false));
        if (fmt === 1) {
          var delta = dv.getInt16(subOff + 4, false);
          for (var i = 0; i < cov.length; i++) {
            out.singles.push({ from: cov[i], to: (cov[i] + delta + 65536) & 0xFFFF });
          }
        } else if (fmt === 2) {
          var cnt = dv.getUint16(subOff + 4, false);
          for (var j = 0; j < cnt && j < cov.length; j++) {
            out.singles.push({ from: cov[j], to: dv.getUint16(subOff + 6 + j * 2, false) });
          }
        }
      } else if (type === 2) {
        // MultipleSubst
        var cov2 = parseCoverage(dv, subOff + dv.getUint16(subOff + 2, false));
        var seqCount = dv.getUint16(subOff + 4, false);
        for (var s = 0; s < seqCount && s < cov2.length; s++) {
          var seqOff = subOff + dv.getUint16(subOff + 6 + s * 2, false);
          var gCnt = dv.getUint16(seqOff, false);
          var toSeq = [];
          for (var g = 0; g < gCnt; g++) {
            toSeq.push(dv.getUint16(seqOff + 2 + g * 2, false));
          }
          out.multiples.push({ from: cov2[s], to: toSeq });
        }
      } else if (type === 3) {
        var cov3 = parseCoverage(dv, subOff + dv.getUint16(subOff + 2, false));
        var altSetCount = dv.getUint16(subOff + 4, false);
        for (var a = 0; a < altSetCount && a < cov3.length; a++) {
          var aOff = subOff + dv.getUint16(subOff + 6 + a * 2, false);
          var aCnt = dv.getUint16(aOff, false);
          var alts = [];
          for (var ai = 0; ai < aCnt; ai++) alts.push(dv.getUint16(aOff + 2 + ai * 2, false));
          out.alternates.push({ from: cov3[a], to: alts });
        }
      } else if (type === 4) {
        // LigatureSubst
        var cov4 = parseCoverage(dv, subOff + dv.getUint16(subOff + 2, false));
        var setCount = dv.getUint16(subOff + 4, false);
        for (var ls = 0; ls < setCount && ls < cov4.length; ls++) {
          var setOff = subOff + dv.getUint16(subOff + 6 + ls * 2, false);
          var ligCount = dv.getUint16(setOff, false);
          for (var l = 0; l < ligCount; l++) {
            var ligOff = setOff + dv.getUint16(setOff + 2 + l * 2, false);
            var ligGlyph = dv.getUint16(ligOff, false);
            var compCount = dv.getUint16(ligOff + 2, false);
            var comps = [cov4[ls]];
            for (var c = 0; c < compCount - 1; c++) {
              comps.push(dv.getUint16(ligOff + 4 + c * 2, false));
            }
            out.ligatures.push({ components: comps, ligature: ligGlyph });
          }
        }
      } else if (type === 5) {
        var fmt5 = dv.getUint16(subOff, false);
        if (fmt5 === 3) {
          var gCnt5 = dv.getUint16(subOff + 2, false);
          var sCnt5 = dv.getUint16(subOff + 4, false);
          var inputCovs5 = [];
          var p5 = subOff + 6;
          for (var i5 = 0; i5 < gCnt5; i5++) {
            inputCovs5.push(parseCoverage(dv, subOff + dv.getUint16(p5, false)));
            p5 += 2;
          }
          var recs5 = [];
          for (var r5 = 0; r5 < sCnt5; r5++) {
            recs5.push({
              seqIndex: dv.getUint16(p5, false),
              lookupIndex: dv.getUint16(p5 + 2, false)
            });
            p5 += 4;
          }
          out.chains.push({ backtrack: [], input: inputCovs5, lookahead: [], substRecords: recs5 });
        }
      } else if (type === 6) {
        var fmt6 = dv.getUint16(subOff, false);
        if (fmt6 === 3) {
          var p = subOff + 2;
          var bCnt = dv.getUint16(p, false); p += 2;
          var backtrack = [];
          for (var bi = 0; bi < bCnt; bi++) {
            backtrack.push(parseCoverage(dv, subOff + dv.getUint16(p, false)));
            p += 2;
          }
          var iCnt = dv.getUint16(p, false); p += 2;
          var input = [];
          for (var ii = 0; ii < iCnt; ii++) {
            input.push(parseCoverage(dv, subOff + dv.getUint16(p, false)));
            p += 2;
          }
          var lCnt = dv.getUint16(p, false); p += 2;
          var lookahead = [];
          for (var li = 0; li < lCnt; li++) {
            lookahead.push(parseCoverage(dv, subOff + dv.getUint16(p, false)));
            p += 2;
          }
          var sCnt = dv.getUint16(p, false); p += 2;
          var recs = [];
          for (var ri = 0; ri < sCnt; ri++) {
            recs.push({
              seqIndex: dv.getUint16(p, false),
              lookupIndex: dv.getUint16(p + 2, false)
            });
            p += 4;
          }
          out.chains.push({ backtrack: backtrack, input: input, lookahead: lookahead, substRecords: recs });
        }
      }
    }

    for (var i = 0; i < lookupCount; i++) {
      var lkOff = hdr.lookupListOff + dv.getUint16(hdr.lookupListOff + 2 + i * 2, false);
      var lkType = dv.getUint16(lkOff, false);
      var lkFlag = dv.getUint16(lkOff + 2, false);
      var subCount = dv.getUint16(lkOff + 4, false);
      var lk = {
        index: i,
        type: lkType,
        flag: lkFlag,
        bindings: hdr.lookupBindings[i] || [],
        singles: [],
        multiples: [],
        alternates: [],
        ligatures: [],
        chains: []
      };
      for (var s = 0; s < subCount; s++) {
        var subOff = lkOff + dv.getUint16(lkOff + 6 + s * 2, false);
        parseSubtable(lkType, subOff, lk);
      }
      lookups.push(lk);
    }

    return {
      scripts: hdr.scripts,
      features: hdr.features,
      lookups: lookups,
      numGlyphs: numGlyphs
    };
  }

  function valueRecordSize(vf) {
    var count = 0;
    for (var bit = 0; bit < 8; bit++) {
      if (vf & (1 << bit)) count++;
    }
    return count * 2;
  }

  function readValueRecord(dv, offset, vf) {
    var res = { xPlacement: 0, yPlacement: 0, xAdvance: 0, yAdvance: 0 };
    var p = offset;
    if (vf & 0x0001) { res.xPlacement = dv.getInt16(p, false); p += 2; }
    if (vf & 0x0002) { res.yPlacement = dv.getInt16(p, false); p += 2; }
    if (vf & 0x0004) { res.xAdvance = dv.getInt16(p, false); p += 2; }
    if (vf & 0x0008) { res.yAdvance = dv.getInt16(p, false); p += 2; }
    return res;
  }

  function readAnchor(dv, offset) {
    if (!offset || offset >= dv.byteLength) return null;
    return {
      x: dv.getInt16(offset + 2, false),
      y: dv.getInt16(offset + 4, false)
    };
  }

  function parseGpos(dv, tableOff, numGlyphs) {
    var hdr = parseLayoutHeader(dv, tableOff);
    var lookupCount = dv.getUint16(hdr.lookupListOff, false);
    var lookups = [];

    function parseSubtable(type, subOff, out) {
      if (type === 9) {
        var extType = dv.getUint16(subOff + 2, false);
        var extDelta = dv.getUint32(subOff + 4, false);
        parseSubtable(extType, subOff + extDelta, out);
        return;
      }
      if (type === 2) {
        // PairPos
        var fmt = dv.getUint16(subOff, false);
        var cov = parseCoverage(dv, subOff + dv.getUint16(subOff + 2, false));
        var vf1 = dv.getUint16(subOff + 4, false);
        var vf2 = dv.getUint16(subOff + 6, false);
        var sz1 = valueRecordSize(vf1);
        var sz2 = valueRecordSize(vf2);
        if (fmt === 1) {
          var setCnt = dv.getUint16(subOff + 8, false);
          for (var i = 0; i < setCnt && i < cov.length; i++) {
            var setOff = subOff + dv.getUint16(subOff + 10 + i * 2, false);
            var pairCnt = dv.getUint16(setOff, false);
            var p = setOff + 2;
            for (var j = 0; j < pairCnt; j++) {
              var secondGid = dv.getUint16(p, false);
              var v1 = readValueRecord(dv, p + 2, vf1);
              var v2 = readValueRecord(dv, p + 2 + sz1, vf2);
              p += 2 + sz1 + sz2;
              if (v1.xAdvance || v1.xPlacement || v2.xAdvance || v2.xPlacement) {
                out.pairs.push({
                  first: cov[i],
                  second: secondGid,
                  v1: v1,
                  v2: v2
                });
              }
            }
          }
        } else if (fmt === 2) {
          var classDef1 = parseClassDef(dv, subOff + dv.getUint16(subOff + 8, false));
          var classDef2 = parseClassDef(dv, subOff + dv.getUint16(subOff + 10, false));
          var c1Count = dv.getUint16(subOff + 12, false);
          var c2Count = dv.getUint16(subOff + 14, false);
          var covSet = new Set(cov);
          var c1Gids = {};
          var c2Gids = {};
          for (var g = 0; g < numGlyphs; g++) {
            if (covSet.has(g)) {
              var k1 = classDef1.get(g) || 0;
              (c1Gids[k1] || (c1Gids[k1] = [])).push(g);
            }
            var k2 = classDef2.get(g) || 0;
            if (k2 !== 0) (c2Gids[k2] || (c2Gids[k2] = [])).push(g);
          }
          var p2 = subOff + 16;
          for (var r1 = 0; r1 < c1Count; r1++) {
            for (var r2 = 0; r2 < c2Count; r2++) {
              var val1 = readValueRecord(dv, p2, vf1);
              var val2 = readValueRecord(dv, p2 + sz1, vf2);
              p2 += sz1 + sz2;
              if ((val1.xAdvance || val1.xPlacement || val2.xAdvance || val2.xPlacement) && c1Gids[r1] && c2Gids[r2]) {
                out.classPairs.push({
                  firstGids: c1Gids[r1],
                  secondGids: c2Gids[r2],
                  v1: val1,
                  v2: val2
                });
              }
            }
          }
        }
      } else if (type === 4) {
        // MarkBasePos
        var markCov = parseCoverage(dv, subOff + dv.getUint16(subOff + 2, false));
        var baseCov = parseCoverage(dv, subOff + dv.getUint16(subOff + 4, false));
        var classCount = dv.getUint16(subOff + 6, false);
        var markArrayOff = subOff + dv.getUint16(subOff + 8, false);
        var baseArrayOff = subOff + dv.getUint16(subOff + 10, false);
        var markCount = dv.getUint16(markArrayOff, false);
        var marks = [];
        for (var m = 0; m < markCount && m < markCov.length; m++) {
          var mCls = dv.getUint16(markArrayOff + 2 + m * 4, false);
          var mAncOff = dv.getUint16(markArrayOff + 4 + m * 4, false);
          marks.push({ gid: markCov[m], markClass: mCls, anchor: mAncOff ? readAnchor(dv, markArrayOff + mAncOff) : null });
        }
        var baseCount = dv.getUint16(baseArrayOff, false);
        var bases = [];
        for (var b = 0; b < baseCount && b < baseCov.length; b++) {
          var anchors = [];
          for (var c = 0; c < classCount; c++) {
            var bAncOff = dv.getUint16(baseArrayOff + 2 + (b * classCount + c) * 2, false);
            anchors.push(bAncOff ? readAnchor(dv, baseArrayOff + bAncOff) : null);
          }
          bases.push({ gid: baseCov[b], anchors: anchors });
        }
        out.markBases.push({ marks: marks, bases: bases });
      } else if (type === 6) {
        // MarkMarkPos
        var m1Cov = parseCoverage(dv, subOff + dv.getUint16(subOff + 2, false));
        var m2Cov = parseCoverage(dv, subOff + dv.getUint16(subOff + 4, false));
        out.markMarks.push({ mark1Gids: m1Cov, mark2Gids: m2Cov });
      }
    }

    for (var i = 0; i < lookupCount; i++) {
      var lkOff = hdr.lookupListOff + dv.getUint16(hdr.lookupListOff + 2 + i * 2, false);
      var lkType = dv.getUint16(lkOff, false);
      var subCount = dv.getUint16(lkOff + 4, false);
      var lk = {
        index: i,
        type: lkType,
        bindings: hdr.lookupBindings[i] || [],
        pairs: [],
        classPairs: [],
        markBases: [],
        markMarks: []
      };
      for (var s = 0; s < subCount; s++) {
        var subOff = lkOff + dv.getUint16(lkOff + 6 + s * 2, false);
        parseSubtable(lkType, subOff, lk);
      }
      lookups.push(lk);
    }

    return {
      scripts: hdr.scripts,
      features: hdr.features,
      lookups: lookups
    };
  }

  function parseNameTable(dv, tableOff) {
    var count = dv.getUint16(tableOff + 2, false);
    var storageOff = tableOff + dv.getUint16(tableOff + 4, false);
    var records = {};
    var NAME_IDS = {
      0: 'copyright',
      1: 'fontFamily',
      2: 'fontSubfamily',
      4: 'fullName',
      5: 'version',
      6: 'postScriptName',
      8: 'manufacturer',
      9: 'designer',
      13: 'license',
      14: 'licenseUrl'
    };
    for (var i = 0; i < count; i++) {
      var rec = tableOff + 6 + i * 12;
      var platformId = dv.getUint16(rec, false);
      var encodingId = dv.getUint16(rec + 2, false);
      var nameId = dv.getUint16(rec + 6, false);
      var length = dv.getUint16(rec + 8, false);
      var strOff = storageOff + dv.getUint16(rec + 10, false);
      var key = NAME_IDS[nameId];
      if (!key) continue;
      if (records[key] && platformId !== 3) continue; // prefer Windows UTF-16BE
      var text = '';
      if (platformId === 3 || platformId === 0) {
        for (var j = 0; j + 1 < length; j += 2) {
          text += String.fromCharCode(dv.getUint16(strOff + j, false));
        }
      } else if (platformId === 1 && encodingId === 0) {
        for (var k = 0; k < length; k++) {
          text += String.fromCharCode(dv.getUint8(strOff + k));
        }
      }
      if (text) records[key] = text;
    }
    return records;
  }

  function parseCmap(dv, tableOff) {
    var numTables = dv.getUint16(tableOff + 2, false);
    var bestSub = null;
    var bestScore = -1;
    for (var i = 0; i < numTables; i++) {
      var rec = tableOff + 4 + i * 8;
      var platformId = dv.getUint16(rec, false);
      var encodingId = dv.getUint16(rec + 2, false);
      var subOff = tableOff + dv.getUint32(rec + 4, false);
      var fmt = dv.getUint16(subOff, false);
      var score = -1;
      if (fmt === 12 && (platformId === 3 || platformId === 0)) score = 100 + platformId;
      else if (fmt === 4 && platformId === 3 && encodingId === 1) score = 80;
      else if (fmt === 4 && platformId === 0) score = 70;
      else if (fmt === 4) score = 50;
      if (score > bestScore) {
        bestScore = score;
        bestSub = { fmt: fmt, off: subOff };
      }
    }

    var cpToGid = new Map();
    var gidToCps = new Map();

    function addMapping(cp, gid) {
      if (gid === 0) return;
      cpToGid.set(cp, gid);
      var arr = gidToCps.get(gid);
      if (!arr) {
        gidToCps.set(gid, [cp]);
      } else if (arr.indexOf(cp) === -1) {
        arr.push(cp);
      }
    }

    if (bestSub && bestSub.fmt === 4) {
      var off = bestSub.off;
      var segCount = dv.getUint16(off + 6, false) >> 1;
      var endCodeOff = off + 14;
      var startCodeOff = endCodeOff + segCount * 2 + 2;
      var idDeltaOff = startCodeOff + segCount * 2;
      var idRangeOff = idDeltaOff + segCount * 2;
      for (var s = 0; s < segCount; s++) {
        var endCode = dv.getUint16(endCodeOff + s * 2, false);
        var startCode = dv.getUint16(startCodeOff + s * 2, false);
        var idDelta = dv.getInt16(idDeltaOff + s * 2, false);
        var roPos = idRangeOff + s * 2;
        var roVal = dv.getUint16(roPos, false);
        if (startCode === 0xFFFF && endCode === 0xFFFF) break;
        for (var cp = startCode; cp <= endCode; cp++) {
          var gid = 0;
          if (roVal === 0) {
            gid = (cp + idDelta) & 0xFFFF;
          } else {
            var gPos = roPos + roVal + (cp - startCode) * 2;
            if (gPos + 1 < dv.byteLength) {
              var rawGid = dv.getUint16(gPos, false);
              if (rawGid !== 0) gid = (rawGid + idDelta) & 0xFFFF;
            }
          }
          if (gid !== 0) addMapping(cp, gid);
        }
      }
    } else if (bestSub && bestSub.fmt === 12) {
      var off12 = bestSub.off;
      var nGroups = dv.getUint32(off12 + 12, false);
      for (var g = 0; g < nGroups; g++) {
        var base = off12 + 16 + g * 12;
        var startChar = dv.getUint32(base, false);
        var endChar = dv.getUint32(base + 4, false);
        var startGid = dv.getUint32(base + 8, false);
        for (var c = startChar; c <= endChar; c++) {
          addMapping(c, startGid + (c - startChar));
        }
      }
    }

    gidToCps.forEach(function (arr) { arr.sort(function (a, b) { return a - b; }); });
    return { cpToGid: cpToGid, gidToCps: gidToCps };
  }

  function parsePost(dv, tableOff, numGlyphs) {
    var gidToName = new Array(numGlyphs);
    var nameToGid = new Map();
    var version = dv.getUint32(tableOff, false);

    if (version === 0x00020000) {
      var nGlyphs = Math.min(numGlyphs, dv.getUint16(tableOff + 32, false));
      var indexOff = tableOff + 34;
      var namesOff = indexOff + nGlyphs * 2;
      var extraNames = [];
      var p = namesOff;
      var tableEnd = dv.byteLength;
      while (p < tableEnd) {
        var slen = dv.getUint8(p);
        p += 1;
        if (p + slen > tableEnd) break;
        var nm = '';
        for (var c = 0; c < slen; c++) nm += String.fromCharCode(dv.getUint8(p + c));
        extraNames.push(nm);
        p += slen;
      }
      for (var i = 0; i < numGlyphs; i++) {
        var name = 'gid' + i;
        if (i < nGlyphs) {
          var idx = dv.getUint16(indexOff + i * 2, false);
          if (idx < 258) name = MAC_STANDARD_NAMES[idx] || name;
          else if (idx - 258 < extraNames.length) name = extraNames[idx - 258];
        }
        gidToName[i] = name;
        if (!nameToGid.has(name)) nameToGid.set(name, i);
      }
    } else {
      for (var j = 0; j < numGlyphs; j++) {
        var fallback = j < MAC_STANDARD_NAMES.length ? MAC_STANDARD_NAMES[j] : 'gid' + j;
        gidToName[j] = fallback;
        if (!nameToGid.has(fallback)) nameToGid.set(fallback, j);
      }
    }
    return { gidToName: gidToName, nameToGid: nameToGid };
  }

  function createGlyfDecoder(dv, locaOff, glyfOff, indexToLocFormat, numGlyphs) {
    var offsets = new Uint32Array(numGlyphs + 1);
    for (var i = 0; i <= numGlyphs; i++) {
      offsets[i] = indexToLocFormat === 0
        ? dv.getUint16(locaOff + i * 2, false) * 2
        : dv.getUint32(locaOff + i * 4, false);
    }

    var cache = new Array(numGlyphs);

    function decodeRaw(gid, depth) {
      if (gid < 0 || gid >= numGlyphs) {
        return { contours: [], bbox: null, isComposite: false, components: [] };
      }
      if (depth === 0 && cache[gid]) return cache[gid];
      if (depth > 16) return { contours: [], bbox: null, isComposite: false, components: [] };

      var start = offsets[gid];
      var end = offsets[gid + 1];
      if (start === end) {
        var empty = { contours: [], bbox: null, isComposite: false, components: [] };
        if (depth === 0) cache[gid] = empty;
        return empty;
      }

      var pos = glyfOff + start;
      var numContours = dv.getInt16(pos, false);
      var xMin = dv.getInt16(pos + 2, false);
      var yMin = dv.getInt16(pos + 4, false);
      var xMax = dv.getInt16(pos + 6, false);
      var yMax = dv.getInt16(pos + 8, false);
      var p = pos + 10;

      if (numContours >= 0) {
        // Simple glyph
        var endPts = new Uint16Array(numContours);
        for (var c = 0; c < numContours; c++) {
          endPts[c] = dv.getUint16(p, false);
          p += 2;
        }
        var numPoints = numContours > 0 ? endPts[numContours - 1] + 1 : 0;
        var instrLen = dv.getUint16(p, false);
        p += 2 + instrLen;

        var flags = new Uint8Array(numPoints);
        for (var fi = 0; fi < numPoints; ) {
          var fl = dv.getUint8(p++);
          flags[fi++] = fl;
          if (fl & 0x08) {
            var rep = dv.getUint8(p++);
            for (var r = 0; r < rep && fi < numPoints; r++) flags[fi++] = fl;
          }
        }

        var xs = new Int32Array(numPoints);
        var curX = 0;
        for (var xi = 0; xi < numPoints; xi++) {
          var fx = flags[xi];
          if (fx & 0x02) {
            var dx = dv.getUint8(p++);
            curX += (fx & 0x10) ? dx : -dx;
          } else if (!(fx & 0x10)) {
            curX += dv.getInt16(p, false);
            p += 2;
          }
          xs[xi] = curX;
        }

        var ys = new Int32Array(numPoints);
        var curY = 0;
        for (var yi = 0; yi < numPoints; yi++) {
          var fy = flags[yi];
          if (fy & 0x04) {
            var dy = dv.getUint8(p++);
            curY += (fy & 0x20) ? dy : -dy;
          } else if (!(fy & 0x20)) {
            curY += dv.getInt16(p, false);
            p += 2;
          }
          ys[yi] = curY;
        }

        var contours = [];
        var ptStart = 0;
        for (var ci = 0; ci < numContours; ci++) {
          var ptEnd = endPts[ci];
          var pts = [];
          for (var pi = ptStart; pi <= ptEnd; pi++) {
            pts.push({ x: xs[pi], y: ys[pi], onCurve: !!(flags[pi] & 0x01) });
          }
          contours.push(pts);
          ptStart = ptEnd + 1;
        }

        var res = {
          contours: contours,
          bbox: { xMin: xMin, yMin: yMin, xMax: xMax, yMax: yMax },
          isComposite: false,
          components: []
        };
        if (depth === 0) cache[gid] = res;
        return res;
      }

      // Composite glyph: recursively flatten with full 2x2 affine transform
      var allContours = [];
      var compGids = [];
      var more = true;
      while (more) {
        var cFlags = dv.getUint16(p, false);
        var compGid = dv.getUint16(p + 2, false);
        p += 4;
        compGids.push(compGid);

        var arg1, arg2;
        if (cFlags & 0x0001) {
          arg1 = (cFlags & 0x0002) ? dv.getInt16(p, false) : dv.getUint16(p, false);
          arg2 = (cFlags & 0x0002) ? dv.getInt16(p + 2, false) : dv.getUint16(p + 2, false);
          p += 4;
        } else {
          arg1 = (cFlags & 0x0002) ? dv.getInt8(p) : dv.getUint8(p);
          arg2 = (cFlags & 0x0002) ? dv.getInt8(p + 1) : dv.getUint8(p + 1);
          p += 2;
        }

        var a = 1, b = 0, c2 = 0, d2 = 1;
        if (cFlags & 0x0008) {
          a = d2 = dv.getInt16(p, false) / 16384;
          p += 2;
        } else if (cFlags & 0x0040) {
          a = dv.getInt16(p, false) / 16384;
          d2 = dv.getInt16(p + 2, false) / 16384;
          p += 4;
        } else if (cFlags & 0x0080) {
          a = dv.getInt16(p, false) / 16384;
          b = dv.getInt16(p + 2, false) / 16384;
          c2 = dv.getInt16(p + 4, false) / 16384;
          d2 = dv.getInt16(p + 6, false) / 16384;
          p += 8;
        }

        var dx2 = (cFlags & 0x0002) ? arg1 : 0;
        var dy2 = (cFlags & 0x0002) ? arg2 : 0;
        var sub = decodeRaw(compGid, depth + 1);
        for (var sc = 0; sc < sub.contours.length; sc++) {
          var srcContour = sub.contours[sc];
          var dstContour = new Array(srcContour.length);
          for (var sp = 0; sp < srcContour.length; sp++) {
            var pt = srcContour[sp];
            dstContour[sp] = {
              x: a * pt.x + c2 * pt.y + dx2,
              y: b * pt.x + d2 * pt.y + dy2,
              onCurve: pt.onCurve
            };
          }
          allContours.push(dstContour);
        }
        more = !!(cFlags & 0x0020);
      }

      var compRes = {
        contours: allContours,
        bbox: { xMin: xMin, yMin: yMin, xMax: xMax, yMax: yMax },
        isComposite: true,
        components: compGids
      };
      if (depth === 0) cache[gid] = compRes;
      return compRes;
    }

    function fmtNum(v) {
      var r = Math.round(v * 10) / 10;
      return r === 0 ? '0' : String(r);
    }

    // Converts font-space contours (Y-up) into SVG path string (Y-down: y -> -y)
    function contoursToSvgPath(contours) {
      var cmds = [];
      for (var ci = 0; ci < contours.length; ci++) {
        var pts = contours[ci];
        var n = pts.length;
        if (n < 2) continue;

        // Normalize start point so contour always begins on-curve
        var firstOn = -1;
        for (var i = 0; i < n; i++) {
          if (pts[i].onCurve) { firstOn = i; break; }
        }
        var ordered = [];
        if (firstOn >= 0) {
          for (var j = 0; j < n; j++) ordered.push(pts[(firstOn + j) % n]);
        } else {
          // All points off-curve: start at midpoint between last and first
          ordered.push({
            x: (pts[n - 1].x + pts[0].x) / 2,
            y: (pts[n - 1].y + pts[0].y) / 2,
            onCurve: true
          });
          for (var k = 0; k < n; k++) ordered.push(pts[k]);
        }

        cmds.push('M' + fmtNum(ordered[0].x) + ' ' + fmtNum(-ordered[0].y));
        var len = ordered.length;
        var idx = 1;
        while (idx < len) {
          var curr = ordered[idx];
          if (curr.onCurve) {
            cmds.push('L' + fmtNum(curr.x) + ' ' + fmtNum(-curr.y));
            idx += 1;
          } else {
            var next = idx + 1 < len ? ordered[idx + 1] : ordered[0];
            if (next.onCurve) {
              cmds.push('Q' + fmtNum(curr.x) + ' ' + fmtNum(-curr.y) + ' ' + fmtNum(next.x) + ' ' + fmtNum(-next.y));
              idx += 2;
            } else {
              var mx = (curr.x + next.x) / 2;
              var my = (curr.y + next.y) / 2;
              cmds.push('Q' + fmtNum(curr.x) + ' ' + fmtNum(-curr.y) + ' ' + fmtNum(mx) + ' ' + fmtNum(-my));
              idx += 1;
            }
          }
        }
        cmds.push('Z');
      }
      return cmds.join(' ');
    }

    return {
      getGlyph: function (gid) {
        var g = decodeRaw(gid, 0);
        if (g.svgPath === undefined) {
          g.svgPath = contoursToSvgPath(g.contours);
        }
        return g;
      }
    };
  }

  /*
   * Bottom-up recursive mlm2 GSUB DAG inverter + live calt/GPOS coverage extractor.
   * Explicitly excludes legacy mlym-only lookups so reversed r3 xx rules never appear.
   */
  function analyzeOpenType(font) {
    var gsub = font.gsub;
    var gpos = font.gpos;
    var gidToCps = font.cmap.gidToCps;
    var gidToName = font.post.gidToName;
    var nameToGid = font.post.nameToGid;

    // 1. Seed primary scalar sequence for every mapped GID (preferring standard over altuni like NBSP)
    var gidToSeq = new Map();
    gidToCps.forEach(function (cps, gid) {
      var primary = cps[0];
      gidToSeq.set(gid, String.fromCodePoint(primary));
    });

    // Helper: identify lookup tags
    function hasScript(lk, scriptTag) {
      for (var i = 0; i < lk.bindings.length; i++) {
        if (lk.bindings[i].script === scriptTag) return true;
      }
      return false;
    }

    function getFeaturesForScript(lk, scriptTag) {
      var tags = [];
      for (var i = 0; i < lk.bindings.length; i++) {
        if (lk.bindings[i].script === scriptTag && tags.indexOf(lk.bindings[i].feature) === -1) {
          tags.push(lk.bindings[i].feature);
        }
      }
      return tags;
    }

    // Track lookups referenced as nested SubstLookupRecords by mlm2 / calt chains
    var pstsNestedIndices = new Set();
    var caltNestedIndices = new Set();
    var allGsubOutputGids = new Set();

    var mlm2Lookups = [];
    if (gsub) {
      for (var li = 0; li < gsub.lookups.length; li++) {
        var lk = gsub.lookups[li];
        var fMlm2 = getFeaturesForScript(lk, 'mlm2');
        var fDflt = getFeaturesForScript(lk, 'DFLT');
        var isMlm2 = fMlm2.length > 0;
        var isCalt = fMlm2.indexOf('calt') !== -1 || fDflt.indexOf('calt') !== -1;

        if (isMlm2 && fMlm2.indexOf('psts') !== -1 && lk.chains.length > 0) {
          for (var c = 0; c < lk.chains.length; c++) {
            for (var r = 0; r < lk.chains[c].substRecords.length; r++) {
              pstsNestedIndices.add(lk.chains[c].substRecords[r].lookupIndex);
            }
          }
        }
        if (isCalt && lk.chains.length > 0) {
          for (var c2 = 0; c2 < lk.chains.length; c2++) {
            for (var r2 = 0; r2 < lk.chains[c2].substRecords.length; r2++) {
              caltNestedIndices.add(lk.chains[c2].substRecords[r2].lookupIndex);
            }
          }
        }
      }

      // Collect all GSUB output targets across all lookups for provenance/orphan audit
      for (var ai = 0; ai < gsub.lookups.length; ai++) {
        var alk = gsub.lookups[ai];
        for (var s = 0; s < alk.singles.length; s++) allGsubOutputGids.add(alk.singles[s].to);
        for (var m = 0; m < alk.multiples.length; m++) {
          for (var mt = 0; mt < alk.multiples[m].to.length; mt++) allGsubOutputGids.add(alk.multiples[m].to[mt]);
        }
        for (var lg = 0; lg < alk.ligatures.length; lg++) allGsubOutputGids.add(alk.ligatures[lg].ligature);
      }

      // Ordered mlm2 pipeline: akhn -> pref -> pstf -> psts (including nested psts_signs!)
      var stageOrder = ['akhn', 'pref', 'pstf', 'psts'];
      for (var si = 0; si < stageOrder.length; si++) {
        var stage = stageOrder[si];
        for (var k = 0; k < gsub.lookups.length; k++) {
          var klk = gsub.lookups[k];
          var feats = getFeaturesForScript(klk, 'mlm2');
          if (feats.indexOf(stage) !== -1) {
            mlm2Lookups.push({ lookup: klk, feature: stage });
          } else if (stage === 'psts' && pstsNestedIndices.has(k) && !hasScript(klk, 'mlym')) {
            mlm2Lookups.push({ lookup: klk, feature: 'psts' });
          }
        }
      }
    }

    // 2. Iteratively invert mlm2 ligatures to fixpoint
    var ligatures = []; // { gid, glyphName, seq, feature, lookupIndex, components, isLegacyChillu }
    var ligatureByGid = new Map();
    var legacyChillus = [];
    var zwjGid = font.cmap.cpToGid.get(0x200D);
    var viramaGid = font.cmap.cpToGid.get(0x0D4D);

    var changed = true;
    var iter = 0;
    while (changed && iter < 8) {
      changed = false;
      iter++;
      for (var mi = 0; mi < mlm2Lookups.length; mi++) {
        var entry = mlm2Lookups[mi];
        var mlk = entry.lookup;
        var feat = entry.feature;
        for (var l = 0; l < mlk.ligatures.length; l++) {
          var rule = mlk.ligatures[l];
          var comps = rule.components;
          var target = rule.ligature;

          var allResolved = true;
          var seqParts = [];
          for (var ci = 0; ci < comps.length; ci++) {
            var cSeq = gidToSeq.get(comps[ci]);
            if (!cSeq) { allResolved = false; break; }
            seqParts.push(cSeq);
          }
          if (!allResolved) continue;

          var combinedSeq = seqParts.join('');
          var isLegacyChillu = (
            feat === 'akhn' &&
            comps.length === 3 &&
            comps[1] === viramaGid &&
            comps[2] === zwjGid &&
            gidToCps.has(target)
          );

          if (isLegacyChillu) {
            // Do NOT overwrite atomic chillu's canonical cmap sequence; record separately
            var dup = false;
            for (var lc = 0; lc < legacyChillus.length; lc++) {
              if (legacyChillus[lc].seq === combinedSeq) { dup = true; break; }
            }
            if (!dup) {
              legacyChillus.push({
                gid: target,
                glyphName: gidToName[target],
                seq: combinedSeq,
                atomicSeq: gidToSeq.get(target),
                feature: feat,
                lookupIndex: mlk.index,
                components: comps
              });
            }
            continue;
          }

          if (!gidToSeq.has(target)) {
            gidToSeq.set(target, combinedSeq);
            changed = true;
          }
          if (!ligatureByGid.has(target) && !gidToCps.has(target)) {
            var ligRec = {
              gid: target,
              glyphName: gidToName[target],
              seq: gidToSeq.get(target),
              feature: feat,
              lookupIndex: mlk.index,
              components: comps,
              isLegacyChillu: false
            };
            ligatureByGid.set(target, ligRec);
            ligatures.push(ligRec);
          }
        }
      }
    }

    // 3. Extract live calt coverage sets (l4.sub non-plain LA bases, sub marks, disc signs, u_alt bases, rhrh_horiz_r3)
    var caltMeta = {
      nonPlainLaBaseGids: [],
      laSubHostGids: [],
      subMarkGids: new Set(),
      discGids: new Set(),
      altUGids: new Set(),
      uBaseGids: [],
      subMarkExampleSeq: new Map(),
      caltTargetSeq: new Map(),
      hasOldRaHoriz: false
    };

    var l4SubGid = nameToGid.get('l4.sub');
    var r3SubGid = nameToGid.get('r3.sub');
    var r4DiscGid = nameToGid.get('r4.disc');
    var y2DiscGid = nameToGid.get('y2.disc');
    var v2DiscGid = nameToGid.get('v2.disc');
    var rhrhHorizGid = nameToGid.get('rhrh_horiz_r3');

    if (gsub) {
      // Inspect nested calt single & ligature lookups
      caltNestedIndices.forEach(function (lkIdx) {
        var nlk = gsub.lookups[lkIdx];
        if (!nlk) return;
        for (var s = 0; s < nlk.singles.length; s++) {
          var tgt = nlk.singles[s].to;
          var tName = gidToName[tgt] || '';
          if (tName.endsWith('.sub')) caltMeta.subMarkGids.add(tgt);
          if (tName.endsWith('.disc')) caltMeta.discGids.add(tgt);
          if (tName.endsWith('.alt')) caltMeta.altUGids.add(tgt);
        }
        for (var lg = 0; lg < nlk.ligatures.length; lg++) {
          var lrule = nlk.ligatures[lg];
          var ltgt = lrule.ligature;
          var ltName = gidToName[ltgt] || '';
          if (ltName.endsWith('.sub')) {
            caltMeta.subMarkGids.add(ltgt);
            // Map C.sub -> example trigger "ക + ZWJ + ◌് + C"
            var lastComp = lrule.components[lrule.components.length - 1];
            var baseSeq = gidToSeq.get(lastComp);
            if (ltgt === l4SubGid) {
              caltMeta.subMarkExampleSeq.set(ltgt, '\u0D33\u200D\u0D4D\u0D32'); // ള‍്ല
            } else if (baseSeq && !caltMeta.subMarkExampleSeq.has(ltgt)) {
              // For y2/v2, map back to YA/VA
              var compStr = baseSeq;
              if (gidToName[lastComp] === 'y2') compStr = '\u0D2F';
              else if (gidToName[lastComp] === 'v2') compStr = '\u0D35';
              caltMeta.subMarkExampleSeq.set(ltgt, '\u0D15\u200D\u0D4D' + compStr);
            }
          }
          if (ltgt === rhrhHorizGid) {
            caltMeta.hasOldRaHoriz = true;
            caltMeta.caltTargetSeq.set(ltgt, '\u0D31\u200D\u0D31\u0D4D\u0D30'); // റ‍റ്ര
          }
        }
      });

      // Extract exact backtrack coverages for l4.sub (all 26 NON_PLAIN_LA_BASE!) and u1.alt/u2.alt bases
      var ligL4LookupIdx = new Set();
      var toUAltLookupIdx = new Set();
      caltNestedIndices.forEach(function (lkIdx) {
        var nlk = gsub.lookups[lkIdx];
        if (!nlk) return;
        for (var l = 0; l < nlk.ligatures.length; l++) {
          if (nlk.ligatures[l].ligature === l4SubGid) ligL4LookupIdx.add(lkIdx);
        }
        for (var s = 0; s < nlk.singles.length; s++) {
          var nm = gidToName[nlk.singles[s].to] || '';
          if (nm === 'u1.alt' || nm === 'u2.alt') toUAltLookupIdx.add(lkIdx);
        }
      });

      for (var ci = 0; ci < gsub.lookups.length; ci++) {
        var clk = gsub.lookups[ci];
        if (clk.chains.length === 0) continue;
        for (var ch = 0; ch < clk.chains.length; ch++) {
          var chain = clk.chains[ch];
          for (var sr = 0; sr < chain.substRecords.length; sr++) {
            var targetLk = chain.substRecords[sr].lookupIndex;
            if (ligL4LookupIdx.has(targetLk) && chain.backtrack.length === 1) {
              var bGids = chain.backtrack[0];
              for (var bi = 0; bi < bGids.length; bi++) {
                if (caltMeta.nonPlainLaBaseGids.indexOf(bGids[bi]) === -1) {
                  caltMeta.nonPlainLaBaseGids.push(bGids[bi]);
                }
              }
            }
            if (toUAltLookupIdx.has(targetLk) && chain.backtrack.length === 1) {
              var uGids = chain.backtrack[0];
              for (var ui = 0; ui < uGids.length; ui++) {
                if (caltMeta.uBaseGids.indexOf(uGids[ui]) === -1) {
                  caltMeta.uBaseGids.push(uGids[ui]);
                }
              }
            }
          }
        }
      }
    }

    if (r3SubGid !== undefined) caltMeta.subMarkExampleSeq.set(r3SubGid, '\u0D15\u200D\u0D4D\u0D30'); // ക‍്ര
    if (r4DiscGid !== undefined) caltMeta.caltTargetSeq.set(r4DiscGid, '\u0D15\u200C\u0D4D\u0D30'); // ക‌്ര
    if (y2DiscGid !== undefined) caltMeta.caltTargetSeq.set(y2DiscGid, '\u0D15\u200C\u0D4D\u0D2F'); // ക‌്യ
    if (v2DiscGid !== undefined) caltMeta.caltTargetSeq.set(v2DiscGid, '\u0D15\u200C\u0D4D\u0D35'); // ക‌്വ
    var u1AltGid = nameToGid.get('u1.alt');
    var u2AltGid = nameToGid.get('u2.alt');
    if (u1AltGid !== undefined) caltMeta.caltTargetSeq.set(u1AltGid, '\u0D16\u0D41'); // ഖു
    if (u2AltGid !== undefined) caltMeta.caltTargetSeq.set(u2AltGid, '\u0D16\u0D42'); // ഖൂ
    var l4Gid = nameToGid.get('l4');
    if (l4Gid !== undefined) caltMeta.caltTargetSeq.set(l4Gid, '\u0D4D\u0D32'); // ◌്ല standalone

    // 4. Extract live GPOS coverage (abvm, blwm, mkmk, dist, kern)
    var gposMeta = {
      abvmMarks: [],
      abvmBases: [],
      blwmMarks: [],
      blwmBases: [],
      mkmkMarks: [],
      distPairs: [],
      kernPairs: []
    };

    if (gpos) {
      var seenAbvmM = new Set(), seenAbvmB = new Set();
      var seenBlwmM = new Set(), seenBlwmB = new Set();
      var seenMkmk = new Set();
      var seenDist = new Set(), seenKern = new Set();

      for (var gi = 0; gi < gpos.lookups.length; gi++) {
        var glk = gpos.lookups[gi];
        var gFeats = {};
        for (var bi2 = 0; bi2 < glk.bindings.length; bi2++) {
          gFeats[glk.bindings[bi2].feature] = true;
        }
        if (gFeats.abvm) {
          for (var mb = 0; mb < glk.markBases.length; mb++) {
            glk.markBases[mb].marks.forEach(function (m) {
              if (!seenAbvmM.has(m.gid)) { seenAbvmM.add(m.gid); gposMeta.abvmMarks.push(m.gid); }
            });
            glk.markBases[mb].bases.forEach(function (b) {
              if (!seenAbvmB.has(b.gid)) { seenAbvmB.add(b.gid); gposMeta.abvmBases.push(b.gid); }
            });
          }
        }
        if (gFeats.blwm) {
          for (var mb2 = 0; mb2 < glk.markBases.length; mb2++) {
            glk.markBases[mb2].marks.forEach(function (m) {
              if (!seenBlwmM.has(m.gid)) { seenBlwmM.add(m.gid); gposMeta.blwmMarks.push(m.gid); }
            });
            glk.markBases[mb2].bases.forEach(function (b) {
              if (!seenBlwmB.has(b.gid)) { seenBlwmB.add(b.gid); gposMeta.blwmBases.push(b.gid); }
            });
          }
        }
        if (gFeats.mkmk) {
          for (var mm = 0; mm < glk.markMarks.length; mm++) {
            glk.markMarks[mm].mark1Gids.forEach(function (g) {
              if (!seenMkmk.has(g)) { seenMkmk.add(g); gposMeta.mkmkMarks.push(g); }
            });
          }
        }
        if (gFeats.dist) {
          glk.pairs.forEach(function (pr) {
            var key = pr.first + ':' + pr.second;
            if (!seenDist.has(key)) {
              seenDist.add(key);
              gposMeta.distPairs.push({
                first: pr.first,
                second: pr.second,
                xAdv1: pr.v1.xAdvance,
                xOff2: pr.v2.xPlacement,
                xAdv2: pr.v2.xAdvance
              });
            }
          });
          glk.classPairs.forEach(function (cp) {
            var sampleFirst = cp.firstGids[0];
            var sampleSecond = cp.secondGids[0];
            var key = 'cls:' + sampleFirst + ':' + sampleSecond + ':' + cp.v1.xAdvance;
            if (!seenDist.has(key)) {
              seenDist.add(key);
              gposMeta.distPairs.push({
                first: sampleFirst,
                second: sampleSecond,
                xAdv1: cp.v1.xAdvance,
                xOff2: cp.v2.xPlacement,
                xAdv2: cp.v2.xAdvance,
                isClassRule: true,
                firstCount: cp.firstGids.length,
                secondCount: cp.secondGids.length
              });
            }
          });
        }
        if (gFeats.kern) {
          glk.pairs.forEach(function (pr) {
            var key = pr.first + ':' + pr.second;
            if (!seenKern.has(key)) {
              seenKern.add(key);
              gposMeta.kernPairs.push({
                first: pr.first,
                second: pr.second,
                value: pr.v1.xAdvance || pr.v2.xAdvance
              });
            }
          });
          glk.classPairs.forEach(function (cp) {
            for (var a = 0; a < Math.min(cp.firstGids.length, 24); a++) {
              for (var b = 0; b < Math.min(cp.secondGids.length, 4); b++) {
                var fg = cp.firstGids[a], sg = cp.secondGids[b];
                var key = fg + ':' + sg;
                if (!seenKern.has(key)) {
                  seenKern.add(key);
                  gposMeta.kernPairs.push({
                    first: fg,
                    second: sg,
                    value: cp.v1.xAdvance || cp.v2.xAdvance,
                    isClassRule: true
                  });
                }
              }
            }
          });
        }
      }
    }

    // 5. Composite reference map (which component GIDs are referenced by glyf composites)
    var referencedAsComponent = new Set();
    for (var gid = 0; gid < font.numGlyphs; gid++) {
      var gl = font.glyf.getGlyph(gid);
      if (gl && gl.components) {
        for (var cmp = 0; cmp < gl.components.length; cmp++) {
          referencedAsComponent.add(gl.components[cmp]);
        }
      }
    }

    return {
      gidToSeq: gidToSeq,
      ligatures: ligatures,
      ligatureByGid: ligatureByGid,
      legacyChillus: legacyChillus,
      allGsubOutputGids: allGsubOutputGids,
      referencedAsComponent: referencedAsComponent,
      caltMeta: caltMeta,
      gposMeta: gposMeta
    };
  }

  function parse(arrayBuffer) {
    if (!arrayBuffer || arrayBuffer.byteLength < 12) {
      throw new Error('Invalid font buffer');
    }
    var dv = new DataView(arrayBuffer);
    var sfntVersion = dv.getUint32(0, false);
    if (sfntVersion === 0x774F4632) {
      throw new Error('WOFF2_COMPRESSED');
    }
    if (sfntVersion !== 0x00010000 && sfntVersion !== 0x74727565 && sfntVersion !== 0x4F54544F) {
      throw new Error('Unsupported SFNT signature: 0x' + sfntVersion.toString(16));
    }

    var numTables = dv.getUint16(4, false);
    var tables = {};
    for (var i = 0; i < numTables; i++) {
      var rec = 12 + i * 16;
      var tag = readTag(dv, rec);
      tables[tag] = {
        tag: tag,
        checksum: dv.getUint32(rec + 4, false),
        offset: dv.getUint32(rec + 8, false),
        length: dv.getUint32(rec + 12, false)
      };
    }

    if (!tables.head || !tables.maxp || !tables.cmap) {
      throw new Error('Missing required TrueType tables (head, maxp, or cmap)');
    }

    var headOff = tables.head.offset;
    var fontRevFixed = dv.getUint32(headOff + 4, false);
    var head = {
      fontRevision: (fontRevFixed / 65536).toFixed(3),
      unitsPerEm: dv.getUint16(headOff + 18, false),
      created: macTimestampToIso(readInt64Seconds(dv, headOff + 20)),
      modified: macTimestampToIso(readInt64Seconds(dv, headOff + 28)),
      xMin: dv.getInt16(headOff + 36, false),
      yMin: dv.getInt16(headOff + 38, false),
      xMax: dv.getInt16(headOff + 40, false),
      yMax: dv.getInt16(headOff + 42, false),
      indexToLocFormat: dv.getInt16(headOff + 50, false)
    };

    var numGlyphs = dv.getUint16(tables.maxp.offset + 4, false);

    var hhea = { ascender: head.yMax, descender: head.yMin, lineGap: 0, numberOfHMetrics: numGlyphs };
    if (tables.hhea) {
      var hOff = tables.hhea.offset;
      hhea.ascender = dv.getInt16(hOff + 4, false);
      hhea.descender = dv.getInt16(hOff + 6, false);
      hhea.lineGap = dv.getInt16(hOff + 8, false);
      hhea.numberOfHMetrics = dv.getUint16(hOff + 34, false);
    }

    var os2 = {
      sTypoAscender: hhea.ascender,
      sTypoDescender: hhea.descender,
      sTypoLineGap: hhea.lineGap,
      usWinAscent: hhea.ascender,
      usWinDescent: Math.abs(hhea.descender),
      sxHeight: Math.round(head.unitsPerEm * 0.5),
      sCapHeight: Math.round(head.unitsPerEm * 0.7)
    };
    if (tables['OS/2']) {
      var oOff = tables['OS/2'].offset;
      var os2Ver = dv.getUint16(oOff, false);
      os2.sTypoAscender = dv.getInt16(oOff + 68, false);
      os2.sTypoDescender = dv.getInt16(oOff + 70, false);
      os2.sTypoLineGap = dv.getInt16(oOff + 72, false);
      os2.usWinAscent = dv.getUint16(oOff + 74, false);
      os2.usWinDescent = dv.getUint16(oOff + 76, false);
      if (os2Ver >= 2 && tables['OS/2'].length >= 90) {
        os2.sxHeight = dv.getInt16(oOff + 86, false);
        os2.sCapHeight = dv.getInt16(oOff + 88, false);
      }
    }

    var advanceWidths = new Uint16Array(numGlyphs);
    var lsbs = new Int16Array(numGlyphs);
    if (tables.hmtx) {
      var hmOff = tables.hmtx.offset;
      var nH = Math.min(numGlyphs, hhea.numberOfHMetrics);
      var lastAw = 0;
      for (var hi = 0; hi < nH; hi++) {
        lastAw = dv.getUint16(hmOff + hi * 4, false);
        advanceWidths[hi] = lastAw;
        lsbs[hi] = dv.getInt16(hmOff + hi * 4 + 2, false);
      }
      var lsbBase = hmOff + nH * 4;
      for (var hj = nH; hj < numGlyphs; hj++) {
        advanceWidths[hj] = lastAw;
        lsbs[hj] = dv.getInt16(lsbBase + (hj - nH) * 2, false);
      }
    }

    var names = tables.name ? parseNameTable(dv, tables.name.offset) : {};
    var cmap = parseCmap(dv, tables.cmap.offset);
    var post = tables.post ? parsePost(dv, tables.post.offset, numGlyphs) : { gidToName: [], nameToGid: new Map() };

    var gdefClass = new Uint8Array(numGlyphs);
    if (tables.GDEF) {
      var gdefOff = tables.GDEF.offset;
      var glyphClassDefOff = dv.getUint16(gdefOff + 4, false);
      if (glyphClassDefOff) {
        var clsMap = parseClassDef(dv, gdefOff + glyphClassDefOff);
        clsMap.forEach(function (cls, gid) {
          if (gid < numGlyphs) gdefClass[gid] = cls;
        });
      }
    }

    var glyf = (tables.loca && tables.glyf)
      ? createGlyfDecoder(dv, tables.loca.offset, tables.glyf.offset, head.indexToLocFormat, numGlyphs)
      : { getGlyph: function () { return { contours: [], bbox: null, svgPath: '', isComposite: false, components: [] }; } };

    var gsub = tables.GSUB ? parseGsub(dv, tables.GSUB.offset, numGlyphs) : null;
    var gpos = tables.GPOS ? parseGpos(dv, tables.GPOS.offset, numGlyphs) : null;

    var font = {
      byteLength: arrayBuffer.byteLength,
      sha256: sha256Hex(arrayBuffer),
      isTrueType: sfntVersion === 0x00010000 || sfntVersion === 0x74727565,
      tables: Object.keys(tables).sort(),
      head: head,
      hhea: hhea,
      os2: os2,
      names: names,
      numGlyphs: numGlyphs,
      advanceWidths: advanceWidths,
      lsbs: lsbs,
      cmap: cmap,
      post: post,
      gdefClass: gdefClass,
      glyf: glyf,
      gsub: gsub,
      gpos: gpos
    };

    font.analysis = analyzeOpenType(font);
    return font;
  }

  return {
    parse: parse,
    sha256Hex: sha256Hex,
    GDEF_CLASS_LABELS: GDEF_CLASS_LABELS
  };
}));
