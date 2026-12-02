/*
 * Sulekha Unicode Metadata & Malayalam Short-Name Helpers (UMD)
 * Complete Unicode 17.0 Malayalam block (U+0D00 to U+0D7F, 118 assigned code points)
 * plus mapped Latin, punctuation, currency, and format controls.
 * Licensed under SIL OFL 1.1 / MIT-compatible open-source release.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SulekhaUnicode = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var ZWJ = 0x200D;
  var ZWNJ = 0x200C;
  var VIRAMA = 0x0D4D;

  // Compact table for all 118 assigned Unicode 17.0 Malayalam code points:
  // [codePoint, group, category, shortName, fullName]
  var MALAYALAM_RAW = [
    [0x0D00, 'marks_other', 'Mn', 'COMB ANUSVARA', 'MALAYALAM SIGN COMBINING ANUSVARA ABOVE'],
    [0x0D01, 'marks_other', 'Mn', 'CANDRABINDU', 'MALAYALAM SIGN CANDRABINDU'],
    [0x0D02, 'marks_other', 'Mc', 'ANUSVARA', 'MALAYALAM SIGN ANUSVARA'],
    [0x0D03, 'marks_other', 'Mc', 'VISARGA', 'MALAYALAM SIGN VISARGA'],
    [0x0D04, 'marks_other', 'Lo', 'VEDIC ANUSVARA', 'MALAYALAM LETTER VEDIC ANUSVARA'],

    [0x0D05, 'vowels', 'Lo', 'A', 'MALAYALAM LETTER A'],
    [0x0D06, 'vowels', 'Lo', 'AA', 'MALAYALAM LETTER AA'],
    [0x0D07, 'vowels', 'Lo', 'I', 'MALAYALAM LETTER I'],
    [0x0D08, 'vowels', 'Lo', 'II', 'MALAYALAM LETTER II'],
    [0x0D09, 'vowels', 'Lo', 'U', 'MALAYALAM LETTER U'],
    [0x0D0A, 'vowels', 'Lo', 'UU', 'MALAYALAM LETTER UU'],
    [0x0D0B, 'vowels', 'Lo', 'VOCALIC R', 'MALAYALAM LETTER VOCALIC R'],
    [0x0D0C, 'vowels', 'Lo', 'VOCALIC L', 'MALAYALAM LETTER VOCALIC L'],
    [0x0D0E, 'vowels', 'Lo', 'E', 'MALAYALAM LETTER E'],
    [0x0D0F, 'vowels', 'Lo', 'EE', 'MALAYALAM LETTER EE'],
    [0x0D10, 'vowels', 'Lo', 'AI', 'MALAYALAM LETTER AI'],
    [0x0D12, 'vowels', 'Lo', 'O', 'MALAYALAM LETTER O'],
    [0x0D13, 'vowels', 'Lo', 'OO', 'MALAYALAM LETTER OO'],
    [0x0D14, 'vowels', 'Lo', 'AU', 'MALAYALAM LETTER AU'],
    [0x0D5F, 'vowels', 'Lo', 'ARCHAIC II', 'MALAYALAM LETTER ARCHAIC II'],
    [0x0D60, 'vowels', 'Lo', 'VOCALIC RR', 'MALAYALAM LETTER VOCALIC RR'],
    [0x0D61, 'vowels', 'Lo', 'VOCALIC LL', 'MALAYALAM LETTER VOCALIC LL'],

    [0x0D15, 'consonants', 'Lo', 'KA', 'MALAYALAM LETTER KA'],
    [0x0D16, 'consonants', 'Lo', 'KHA', 'MALAYALAM LETTER KHA'],
    [0x0D17, 'consonants', 'Lo', 'GA', 'MALAYALAM LETTER GA'],
    [0x0D18, 'consonants', 'Lo', 'GHA', 'MALAYALAM LETTER GHA'],
    [0x0D19, 'consonants', 'Lo', 'NGA', 'MALAYALAM LETTER NGA'],
    [0x0D1A, 'consonants', 'Lo', 'CA', 'MALAYALAM LETTER CA'],
    [0x0D1B, 'consonants', 'Lo', 'CHA', 'MALAYALAM LETTER CHA'],
    [0x0D1C, 'consonants', 'Lo', 'JA', 'MALAYALAM LETTER JA'],
    [0x0D1D, 'consonants', 'Lo', 'JHA', 'MALAYALAM LETTER JHA'],
    [0x0D1E, 'consonants', 'Lo', 'NYA', 'MALAYALAM LETTER NYA'],
    [0x0D1F, 'consonants', 'Lo', 'TTA', 'MALAYALAM LETTER TTA'],
    [0x0D20, 'consonants', 'Lo', 'TTHA', 'MALAYALAM LETTER TTHA'],
    [0x0D21, 'consonants', 'Lo', 'DDA', 'MALAYALAM LETTER DDA'],
    [0x0D22, 'consonants', 'Lo', 'DDHA', 'MALAYALAM LETTER DDHA'],
    [0x0D23, 'consonants', 'Lo', 'NNA', 'MALAYALAM LETTER NNA'],
    [0x0D24, 'consonants', 'Lo', 'TA', 'MALAYALAM LETTER TA'],
    [0x0D25, 'consonants', 'Lo', 'THA', 'MALAYALAM LETTER THA'],
    [0x0D26, 'consonants', 'Lo', 'DA', 'MALAYALAM LETTER DA'],
    [0x0D27, 'consonants', 'Lo', 'DHA', 'MALAYALAM LETTER DHA'],
    [0x0D28, 'consonants', 'Lo', 'NA', 'MALAYALAM LETTER NA'],
    [0x0D29, 'consonants', 'Lo', 'NNNA', 'MALAYALAM LETTER NNNA'],
    [0x0D2A, 'consonants', 'Lo', 'PA', 'MALAYALAM LETTER PA'],
    [0x0D2B, 'consonants', 'Lo', 'PHA', 'MALAYALAM LETTER PHA'],
    [0x0D2C, 'consonants', 'Lo', 'BA', 'MALAYALAM LETTER BA'],
    [0x0D2D, 'consonants', 'Lo', 'BHA', 'MALAYALAM LETTER BHA'],
    [0x0D2E, 'consonants', 'Lo', 'MA', 'MALAYALAM LETTER MA'],
    [0x0D2F, 'consonants', 'Lo', 'YA', 'MALAYALAM LETTER YA'],
    [0x0D30, 'consonants', 'Lo', 'RA', 'MALAYALAM LETTER RA'],
    [0x0D31, 'consonants', 'Lo', 'RRA', 'MALAYALAM LETTER RRA'],
    [0x0D32, 'consonants', 'Lo', 'LA', 'MALAYALAM LETTER LA'],
    [0x0D33, 'consonants', 'Lo', 'LLA', 'MALAYALAM LETTER LLA'],
    [0x0D34, 'consonants', 'Lo', 'LLLA', 'MALAYALAM LETTER LLLA'],
    [0x0D35, 'consonants', 'Lo', 'VA', 'MALAYALAM LETTER VA'],
    [0x0D36, 'consonants', 'Lo', 'SHA', 'MALAYALAM LETTER SHA'],
    [0x0D37, 'consonants', 'Lo', 'SSA', 'MALAYALAM LETTER SSA'],
    [0x0D38, 'consonants', 'Lo', 'SA', 'MALAYALAM LETTER SA'],
    [0x0D39, 'consonants', 'Lo', 'HA', 'MALAYALAM LETTER HA'],
    [0x0D3A, 'consonants', 'Lo', 'TTTA', 'MALAYALAM LETTER TTTA'],

    [0x0D7A, 'chillus', 'Lo', 'CHILLU NN', 'MALAYALAM LETTER CHILLU NN'],
    [0x0D7B, 'chillus', 'Lo', 'CHILLU N', 'MALAYALAM LETTER CHILLU N'],
    [0x0D7C, 'chillus', 'Lo', 'CHILLU RR', 'MALAYALAM LETTER CHILLU RR'],
    [0x0D7D, 'chillus', 'Lo', 'CHILLU L', 'MALAYALAM LETTER CHILLU L'],
    [0x0D7E, 'chillus', 'Lo', 'CHILLU LL', 'MALAYALAM LETTER CHILLU LL'],
    [0x0D7F, 'chillus', 'Lo', 'CHILLU K', 'MALAYALAM LETTER CHILLU K'],
    [0x0D54, 'chillus', 'Lo', 'CHILLU M', 'MALAYALAM LETTER CHILLU M'],
    [0x0D55, 'chillus', 'Lo', 'CHILLU Y', 'MALAYALAM LETTER CHILLU Y'],
    [0x0D56, 'chillus', 'Lo', 'CHILLU LLL', 'MALAYALAM LETTER CHILLU LLL'],

    [0x0D3E, 'vowel_signs', 'Mc', 'SIGN AA', 'MALAYALAM VOWEL SIGN AA'],
    [0x0D3F, 'vowel_signs', 'Mc', 'SIGN I', 'MALAYALAM VOWEL SIGN I'],
    [0x0D40, 'vowel_signs', 'Mc', 'SIGN II', 'MALAYALAM VOWEL SIGN II'],
    [0x0D41, 'vowel_signs', 'Mn', 'SIGN U', 'MALAYALAM VOWEL SIGN U'],
    [0x0D42, 'vowel_signs', 'Mn', 'SIGN UU', 'MALAYALAM VOWEL SIGN UU'],
    [0x0D43, 'vowel_signs', 'Mn', 'SIGN VOCALIC R', 'MALAYALAM VOWEL SIGN VOCALIC R'],
    [0x0D44, 'vowel_signs', 'Mn', 'SIGN VOCALIC RR', 'MALAYALAM VOWEL SIGN VOCALIC RR'],
    [0x0D46, 'vowel_signs', 'Mc', 'SIGN E', 'MALAYALAM VOWEL SIGN E'],
    [0x0D47, 'vowel_signs', 'Mc', 'SIGN EE', 'MALAYALAM VOWEL SIGN EE'],
    [0x0D48, 'vowel_signs', 'Mc', 'SIGN AI', 'MALAYALAM VOWEL SIGN AI'],
    [0x0D4A, 'vowel_signs', 'Mc', 'SIGN O', 'MALAYALAM VOWEL SIGN O'],
    [0x0D4B, 'vowel_signs', 'Mc', 'SIGN OO', 'MALAYALAM VOWEL SIGN OO'],
    [0x0D4C, 'vowel_signs', 'Mc', 'SIGN AU', 'MALAYALAM VOWEL SIGN AU'],
    [0x0D57, 'vowel_signs', 'Mc', 'AU LENGTH', 'MALAYALAM AU LENGTH MARK'],
    [0x0D62, 'vowel_signs', 'Mn', 'SIGN VOCALIC L', 'MALAYALAM VOWEL SIGN VOCALIC L'],
    [0x0D63, 'vowel_signs', 'Mn', 'SIGN VOCALIC LL', 'MALAYALAM VOWEL SIGN VOCALIC LL'],

    [0x0D4D, 'viramas', 'Mn', 'VIRAMA', 'MALAYALAM SIGN VIRAMA'],
    [0x0D3B, 'viramas', 'Mn', 'VERT BAR VIRAMA', 'MALAYALAM SIGN VERTICAL BAR VIRAMA'],
    [0x0D3C, 'viramas', 'Mn', 'CIRCULAR VIRAMA', 'MALAYALAM SIGN CIRCULAR VIRAMA'],
    [0x0D4E, 'viramas', 'Lo', 'DOT REPH', 'MALAYALAM LETTER DOT REPH'],

    [0x0D3D, 'marks_other', 'Lo', 'AVAGRAHA', 'MALAYALAM SIGN AVAGRAHA'],
    [0x0D4F, 'marks_other', 'So', 'PARA', 'MALAYALAM SIGN PARA'],
    [0x0D79, 'marks_other', 'So', 'DATE MARK', 'MALAYALAM DATE MARK'],

    [0x0D66, 'numerals', 'Nd', 'ML DIGIT 0', 'MALAYALAM DIGIT ZERO'],
    [0x0D67, 'numerals', 'Nd', 'ML DIGIT 1', 'MALAYALAM DIGIT ONE'],
    [0x0D68, 'numerals', 'Nd', 'ML DIGIT 2', 'MALAYALAM DIGIT TWO'],
    [0x0D69, 'numerals', 'Nd', 'ML DIGIT 3', 'MALAYALAM DIGIT THREE'],
    [0x0D6A, 'numerals', 'Nd', 'ML DIGIT 4', 'MALAYALAM DIGIT FOUR'],
    [0x0D6B, 'numerals', 'Nd', 'ML DIGIT 5', 'MALAYALAM DIGIT FIVE'],
    [0x0D6C, 'numerals', 'Nd', 'ML DIGIT 6', 'MALAYALAM DIGIT SIX'],
    [0x0D6D, 'numerals', 'Nd', 'ML DIGIT 7', 'MALAYALAM DIGIT SEVEN'],
    [0x0D6E, 'numerals', 'Nd', 'ML DIGIT 8', 'MALAYALAM DIGIT EIGHT'],
    [0x0D6F, 'numerals', 'Nd', 'ML DIGIT 9', 'MALAYALAM DIGIT NINE'],
    [0x0D70, 'numerals', 'No', 'NUMBER 10', 'MALAYALAM NUMBER TEN'],
    [0x0D71, 'numerals', 'No', 'NUMBER 100', 'MALAYALAM NUMBER ONE HUNDRED'],
    [0x0D72, 'numerals', 'No', 'NUMBER 1000', 'MALAYALAM NUMBER ONE THOUSAND'],

    [0x0D73, 'fractions', 'No', 'FRAC 1/4', 'MALAYALAM FRACTION ONE QUARTER'],
    [0x0D74, 'fractions', 'No', 'FRAC 1/2', 'MALAYALAM FRACTION ONE HALF'],
    [0x0D75, 'fractions', 'No', 'FRAC 3/4', 'MALAYALAM FRACTION THREE QUARTERS'],
    [0x0D76, 'fractions', 'No', 'FRAC 1/16', 'MALAYALAM FRACTION ONE SIXTEENTH'],
    [0x0D77, 'fractions', 'No', 'FRAC 1/8', 'MALAYALAM FRACTION ONE EIGHTH'],
    [0x0D78, 'fractions', 'No', 'FRAC 3/16', 'MALAYALAM FRACTION THREE SIXTEENTHS'],
    [0x0D58, 'fractions', 'No', 'FRAC 1/160', 'MALAYALAM FRACTION ONE ONE-HUNDRED-AND-SIXTIETH'],
    [0x0D59, 'fractions', 'No', 'FRAC 1/40', 'MALAYALAM FRACTION ONE FORTIETH'],
    [0x0D5A, 'fractions', 'No', 'FRAC 3/80', 'MALAYALAM FRACTION THREE EIGHTIETHS'],
    [0x0D5B, 'fractions', 'No', 'FRAC 1/20', 'MALAYALAM FRACTION ONE TWENTIETH'],
    [0x0D5C, 'fractions', 'No', 'FRAC 1/10', 'MALAYALAM FRACTION ONE TENTH'],
    [0x0D5D, 'fractions', 'No', 'FRAC 3/20', 'MALAYALAM FRACTION THREE TWENTIETHS'],
    [0x0D5E, 'fractions', 'No', 'FRAC 1/5', 'MALAYALAM FRACTION ONE FIFTH']
  ];

  // Non-Malayalam named code points (punctuation, controls, currency)
  var EXTRA_NAMES = {
    0x0020: ['SPACE', 'SPACE', 'Zs'],
    0x0021: ['EXCLAM', 'EXCLAMATION MARK', 'Po'],
    0x0022: ['QUOT', 'QUOTATION MARK', 'Po'],
    0x0023: ['HASH', 'NUMBER SIGN', 'Po'],
    0x0024: ['DOLLAR', 'DOLLAR SIGN', 'Sc'],
    0x0025: ['PERCENT', 'PERCENT SIGN', 'Po'],
    0x0026: ['AMP', 'AMPERSAND', 'Po'],
    0x0027: ['APOS', 'APOSTROPHE', 'Po'],
    0x0028: ['LPAREN', 'LEFT PARENTHESIS', 'Ps'],
    0x0029: ['RPAREN', 'RIGHT PARENTHESIS', 'Pe'],
    0x002A: ['ASTERISK', 'ASTERISK', 'Po'],
    0x002B: ['PLUS', 'PLUS SIGN', 'Sm'],
    0x002C: ['COMMA', 'COMMA', 'Po'],
    0x002D: ['HYPHEN', 'HYPHEN-MINUS', 'Pd'],
    0x002E: ['PERIOD', 'FULL STOP', 'Po'],
    0x002F: ['SLASH', 'SOLIDUS', 'Po'],
    0x003A: ['COLON', 'COLON', 'Po'],
    0x003B: ['SEMICOLON', 'SEMICOLON', 'Po'],
    0x003C: ['LT', 'LESS-THAN SIGN', 'Sm'],
    0x003D: ['EQUALS', 'EQUALS SIGN', 'Sm'],
    0x003E: ['GT', 'GREATER-THAN SIGN', 'Sm'],
    0x003F: ['QUESTION', 'QUESTION MARK', 'Po'],
    0x0040: ['AT', 'COMMERCIAL AT', 'Po'],
    0x005B: ['LBRACKET', 'LEFT SQUARE BRACKET', 'Ps'],
    0x005C: ['BACKSLASH', 'REVERSE SOLIDUS', 'Po'],
    0x005D: ['RBRACKET', 'RIGHT SQUARE BRACKET', 'Pe'],
    0x005E: ['CARET', 'CIRCUMFLEX ACCENT', 'Sk'],
    0x005F: ['UNDERSCORE', 'LOW LINE', 'Pc'],
    0x0060: ['GRAVE', 'GRAVE ACCENT', 'Sk'],
    0x007B: ['LBRACE', 'LEFT CURLY BRACKET', 'Ps'],
    0x007C: ['BAR', 'VERTICAL LINE', 'Sm'],
    0x007D: ['RBRACE', 'RIGHT CURLY BRACKET', 'Pe'],
    0x007E: ['TILDE', 'TILDE', 'Sm'],
    0x00A0: ['NBSP', 'NO-BREAK SPACE', 'Zs'],
    0x00AD: ['SHY', 'SOFT HYPHEN', 'Cf'],
    0x00B7: ['MIDDOT', 'MIDDLE DOT', 'Po'],
    0x200C: ['ZWNJ', 'ZERO WIDTH NON-JOINER', 'Cf'],
    0x200D: ['ZWJ', 'ZERO WIDTH JOINER', 'Cf'],
    0x2013: ['EN DASH', 'EN DASH', 'Pd'],
    0x2014: ['EM DASH', 'EM DASH', 'Pd'],
    0x2018: ['LSQUO', 'LEFT SINGLE QUOTATION MARK', 'Pi'],
    0x2019: ['RSQUO', 'RIGHT SINGLE QUOTATION MARK', 'Pf'],
    0x201A: ['SBQUO', 'SINGLE LOW-9 QUOTATION MARK', 'Ps'],
    0x201C: ['LDQUO', 'LEFT DOUBLE QUOTATION MARK', 'Pi'],
    0x201D: ['RDQUO', 'RIGHT DOUBLE QUOTATION MARK', 'Pf'],
    0x201E: ['BDQUO', 'DOUBLE LOW-9 QUOTATION MARK', 'Ps'],
    0x2022: ['BULLET', 'BULLET', 'Po'],
    0x2026: ['ELLIPSIS', 'HORIZONTAL ELLIPSIS', 'Po'],
    0x20A8: ['RUPEE', 'RUPEE SIGN', 'Sc'],
    0x20B9: ['INR', 'INDIAN RUPEE SIGN', 'Sc']
  };

  var MALAYALAM_LIST = [];
  var CP_INFO = Object.create(null);

  for (var i = 0; i < MALAYALAM_RAW.length; i++) {
    var row = MALAYALAM_RAW[i];
    var cp = row[0];
    var cat = row[2];
    var info = {
      cp: cp,
      char: String.fromCodePoint(cp),
      group: row[1],
      category: cat,
      shortName: row[3],
      fullName: row[4],
      isCombining: cat === 'Mn' || cat === 'Mc' || cp === 0x0D4E,
      isInvisible: false
    };
    MALAYALAM_LIST.push(info);
    CP_INFO[cp] = info;
  }

  var INVISIBLE_CPS = {
    0x0020: true,
    0x00A0: true,
    0x00AD: true,
    0x200B: true,
    0x200C: true,
    0x200D: true
  };

  var MALAYALAM_GROUPS = [
    { id: 'vowels', title: 'Independent Vowels', subtitle: 'Including vocalic and archaic vowels' },
    { id: 'consonants', title: 'Consonants (38)', subtitle: 'All 36 modern consonants plus archaic ഩ [U+0D29] and ഺ [U+0D3A]' },
    { id: 'chillus', title: 'Chillus (9)', subtitle: 'Atomic Unicode chillus (legacy ZWJ chillus verified below)' },
    { id: 'vowel_signs', title: 'Dependent Vowel Signs', subtitle: 'Rendered over a vector dotted circle; Copy emits the bare combining mark' },
    { id: 'viramas', title: 'Viramas & Dot Reph', subtitle: 'Chandrakkala, vertical-bar, circular viramas, and dot reph' },
    { id: 'marks_other', title: 'Anusvara, Visarga & Signs', subtitle: 'Combining marks, Vedic anusvara, avagraha, para, and date mark' },
    { id: 'numerals', title: 'Numerals', subtitle: 'Malayalam digits 0 to 9 plus 10, 100, and 1000' },
    { id: 'fractions', title: 'Traditional Fractions', subtitle: 'All 13 Unicode Malayalam fraction symbols' }
  ];

  function hex4(cp) {
    return cp.toString(16).toUpperCase().padStart(4, '0');
  }

  function toCodePoints(str) {
    var out = [];
    if (!str) return out;
    for (var idx = 0; idx < str.length; ) {
      var cp = str.codePointAt(idx);
      out.push(cp);
      idx += cp > 0xFFFF ? 2 : 1;
    }
    return out;
  }

  function getInfo(cp) {
    if (CP_INFO[cp]) return CP_INFO[cp];
    if (EXTRA_NAMES[cp]) {
      var e = EXTRA_NAMES[cp];
      return {
        cp: cp,
        char: String.fromCodePoint(cp),
        group: cp === 0x20A8 || cp === 0x20B9 || e[2] === 'Cf' || e[2] === 'Zs' ? 'currency_ctrl' : 'punct',
        category: e[2],
        shortName: e[0],
        fullName: e[1],
        isCombining: false,
        isInvisible: !!INVISIBLE_CPS[cp]
      };
    }
    if (cp >= 0x0041 && cp <= 0x005A) {
      var chU = String.fromCharCode(cp);
      return {
        cp: cp, char: chU, group: 'latin', category: 'Lu',
        shortName: 'LATIN ' + chU, fullName: 'LATIN CAPITAL LETTER ' + chU,
        isCombining: false, isInvisible: false
      };
    }
    if (cp >= 0x0061 && cp <= 0x007A) {
      var chL = String.fromCharCode(cp);
      return {
        cp: cp, char: chL, group: 'latin', category: 'Ll',
        shortName: 'latin ' + chL, fullName: 'LATIN SMALL LETTER ' + chL.toUpperCase(),
        isCombining: false, isInvisible: false
      };
    }
    if (cp >= 0x0030 && cp <= 0x0039) {
      var d = String.fromCharCode(cp);
      return {
        cp: cp, char: d, group: 'digits', category: 'Nd',
        shortName: 'DIGIT ' + d, fullName: 'DIGIT ' + d,
        isCombining: false, isInvisible: false
      };
    }
    return {
      cp: cp,
      char: String.fromCodePoint(cp),
      group: 'other',
      category: 'So',
      shortName: 'U+' + hex4(cp),
      fullName: 'UNICODE CHARACTER U+' + hex4(cp),
      isCombining: false,
      isInvisible: !!INVISIBLE_CPS[cp]
    };
  }

  function shortName(cp) {
    return getInfo(cp).shortName;
  }

  function fullName(cp) {
    return getInfo(cp).fullName;
  }

  function isCombiningMark(cp) {
    return getInfo(cp).isCombining;
  }

  function isInvisibleControl(cp) {
    return !!INVISIBLE_CPS[cp];
  }

  function formatHexSeq(str) {
    return toCodePoints(str).map(hex4).join(' ');
  }

  function formatUPlusSeq(str) {
    return toCodePoints(str).map(function (cp) { return 'U+' + hex4(cp); }).join(' ');
  }

  function formatJsEscapeSeq(str) {
    return toCodePoints(str).map(function (cp) {
      if (cp <= 0xFFFF) return '\\u' + hex4(cp);
      return '\\u{' + cp.toString(16).toUpperCase() + '}';
    }).join('');
  }

  function formatShortNameSeq(str) {
    return toCodePoints(str).map(shortName).join(' + ');
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /*
   * Renders CLDR-Demo-style .cp-grid: each unit has selectable bare hex (e.g., "0D15")
   * as DOM text and its concise short name in ::after { content: attr(data-nm) }.
   * Selecting and copying the grid yields clean bare hex code points!
   */
  function renderCpGridHtml(str, cmap) {
    var cps = toCodePoints(str);
    var parts = ['<span class="cp-grid">'];
    for (var idx = 0; idx < cps.length; idx++) {
      var cp = cps[idx];
      var info = getInfo(cp);
      var hex = hex4(cp);
      var cls = 'cp-unit';
      if (cp === ZWJ) cls += ' is-zwj';
      else if (cp === ZWNJ) cls += ' is-zwnj';
      else if (cp === VIRAMA) cls += ' is-virama';
      else if (info.isCombining) cls += ' is-mark';
      if (cmap && !cmap.has(cp) && !INVISIBLE_CPS[cp]) cls += ' is-missing';
      parts.push(
        '<span class="' + cls + '" data-cp="' + hex + '" data-nm="' + escapeHtml(info.shortName) + '" title="' +
        escapeHtml(info.fullName + ' (U+' + hex + ')') + '">' + hex + '</span>'
      );
    }
    parts.push('</span>');
    return parts.join('');
  }

  function renderCompactSeqHtml(str) {
    var cps = toCodePoints(str);
    var tokens = [];
    for (var idx = 0; idx < cps.length; idx++) {
      var cp = cps[idx];
      var info = getInfo(cp);
      var cls = 'seq-tok';
      if (cp === ZWJ) cls += ' is-zwj';
      else if (cp === ZWNJ) cls += ' is-zwnj';
      else if (cp === VIRAMA) cls += ' is-virama';
      tokens.push('<span class="' + cls + '">' + escapeHtml(info.shortName) + '</span>');
    }
    return tokens.join('<span class="seq-plus">+</span>');
  }

  return {
    ZWJ: ZWJ,
    ZWNJ: ZWNJ,
    VIRAMA: VIRAMA,
    MALAYALAM_LIST: MALAYALAM_LIST,
    MALAYALAM_GROUPS: MALAYALAM_GROUPS,
    hex4: hex4,
    toCodePoints: toCodePoints,
    getInfo: getInfo,
    shortName: shortName,
    fullName: fullName,
    isCombiningMark: isCombiningMark,
    isInvisibleControl: isInvisibleControl,
    formatHexSeq: formatHexSeq,
    formatUPlusSeq: formatUPlusSeq,
    formatJsEscapeSeq: formatJsEscapeSeq,
    formatShortNameSeq: formatShortNameSeq,
    escapeHtml: escapeHtml,
    renderCpGridHtml: renderCpGridHtml,
    renderCompactSeqHtml: renderCompactSeqHtml
  };
}));
