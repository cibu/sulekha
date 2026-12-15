import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SFNT = require(path.join(ROOT, 'web', 'sfnt.js'));
const U = require(path.join(ROOT, 'web', 'unicode_ml.js'));
const Spec = require(path.join(ROOT, 'web', 'specimens.js'));

const rawBuf = fs.readFileSync(path.join(ROOT, 'fonts', 'Sulekha.ttf'));
const ab = rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength);
const font = SFNT.parse(ab);
const data = Spec.build(font);

test('SFNT binary metadata and table counts match Sulekha.ttf', () => {
  assert.equal(font.names.fontFamily, 'Sulekha');
  assert.equal(font.head.unitsPerEm, 1024);
  assert.equal(font.numGlyphs, 807);
  assert.equal(font.cmap.cpToGid.size, 231);
  assert.equal(font.gsub.lookups.length, 50);
  assert.equal(font.gpos.lookups.length, 8);
  assert.match(font.sha256, /^[0-9a-f]{64}$/);
  assert.ok(font.head.modified.endsWith('Z'));
});

test('Unicode 17.0 Malayalam coverage is 118/118 and total cmap matches 231 characters (incl. U+25CC)', () => {
  assert.equal(data.summary.mlTotal, 118);
  assert.equal(data.summary.mlPresent, 118);
  assert.equal(data.summary.mlPresent + data.nonMalayalamItems.length, 231);
  assert.equal(font.cmap.cpToGid.has(0x25CC), true);
  assert.equal(U.shortName(0x25CC), 'DOTTED CIRCLE');
});

test('mlm2 GSUB DAG inversion decodes multi-hop ligatures cleanly without legacy mlym reversals, legacy ZWJ chillus, or base-LA vertical stacks', () => {
  assert.equal(font.analysis.ligatures.length, 416);
  assert.equal(font.analysis.legacyChillus.length, 0);

  const byName = new Map(font.analysis.ligatures.map((l) => [l.glyphName, l]));
  assert.equal(byName.get('n1rh').seq, '\u0D7B\u0D4D\u0D31'); // primary ൻ്റ only (CHILLU N + VIRAMA + RRA)
  assert.equal(byName.get('k1k1r3u1').seq, '\u0D15\u0D4D\u0D15\u0D4D\u0D30\u0D41'); // ക്ക്രു
  assert.equal(byName.get('n1r3u1').seq, '\u0D28\u0D4D\u0D30\u0D41');               // ന്രു
  assert.equal(byName.get('k3th3th4r3').seq, '\u0D17\u0D4D\u0D26\u0D4D\u0D27\u0D4D\u0D30'); // ഗ്ദ്ധ്ര
  assert.equal(byName.get('m1p1l3').seq, '\u0D2E\u0D4D\u0D2A\u0D4D\u0D32');         // മ്പ്ല
  assert.equal(byName.get('r4').seq, '\u0D4D\u0D30'); // mlm2 order (VIRAMA + RA), never reversed RA + VIRAMA
  assert.equal(byName.get('l3l3').seq, '\u0D32\u0D4D\u0D32'); // geminate ല്ല retained
  for (const dropped of ['l3k1', 'l3k3', 'l3ch1', 'l3th1', 'l3th1u1', 'l3p1', 'l3p2', 'l3p3', 'l3m1']) {
    assert.equal(byName.has(dropped), false, `Base-LA stack ${dropped} should be dropped`);
  }
});

test('Joiner datasets cover all 38 subscripts, 47 curled & full LA forms, inspection samples, and 122 RA rows', () => {
  assert.equal(data.summary.laBelowCount, 47);
  assert.equal(data.joiners.subscriptsAll.length, 38);
  assert.equal(data.joiners.laBelowAll.length, 47);
  assert.equal(data.joiners.laSubAll.length, 47);
  assert.equal(data.joiners.laZwnj.length, 0);
  assert.equal(data.joiners.legacyChillus.length, 0);
  assert.equal(data.joiners.inspectionSamples.length, 14);
  assert.equal(data.joiners.abvmSamples.length, 10);
  assert.equal(data.fourWay.consonants.length, 38);
  assert.equal(data.fourWay.conjuncts.length, 68);
  assert.equal(data.fourWay.specials.length, 16);
  // Chillu rows omit invalid Way 4 (chillu + virama + ZWNJ + RA)
  const chilluRows = data.fourWay.specials.filter((r) => r.isChillu);
  assert.equal(chilluRows.length, 5);
  assert.ok(chilluRows.every((r) => r.cells[3] === null));
  // Non-wrapped Ways 2 to 4 never invent glyph names or OpenType tags
  assert.equal(data.fourWay.consonants[0].cells[1].glyphName, '');
  assert.equal(data.fourWay.consonants[0].cells[1].feature, '');
  // Wrapped Way 1 retains real GSUB ligature metadata
  assert.equal(data.fourWay.consonants[0].cells[0].glyphName, 'k1r3');
  assert.equal(data.fourWay.consonants[0].cells[0].feature, 'akhn');
});

test('glyf composite flattener matches header bboxes, u1.alt has no false live preview, and zero orphans exist', () => {
  assert.equal(data.glyphRoleCounts.orphan, 0);
  assert.equal(data.allGlyphs.length, font.numGlyphs);
  const u1Alt = data.allGlyphs.find((g) => g.glyphName === 'u1.alt');
  assert.ok(u1Alt);
  assert.equal(u1Alt.seq, null, 'u1.alt must not carry false ഖു preview');
  const zwjVis = data.allGlyphs.find((g) => g.glyphName === 'zwj.vis');
  const zwnjVis = data.allGlyphs.find((g) => g.glyphName === 'zwnj.vis');
  assert.ok(zwjVis && zwjVis.role === 'contextual' && zwjVis.svgPath.length > 0);
  assert.ok(zwnjVis && zwnjVis.role === 'contextual' && zwnjVis.svgPath.length > 0);

  for (let gid = 0; gid < font.numGlyphs; gid++) {
    const gl = font.glyf.getGlyph(gid);
    if (!gl.isComposite || !gl.bbox || gl.contours.length === 0) continue;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of gl.contours) {
      for (const p of c) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    assert.ok(Math.abs(minX - gl.bbox.xMin) <= 8, `gid ${gid} minX mismatch`);
    assert.ok(Math.abs(maxX - gl.bbox.xMax) <= 8, `gid ${gid} maxX mismatch`);
    assert.ok(Math.abs(minY - gl.bbox.yMin) <= 8, `gid ${gid} minY mismatch`);
    assert.ok(Math.abs(maxY - gl.bbox.yMax) <= 8, `gid ${gid} maxY mismatch`);
  }
});

test('Derived editions Sulekha2022.ttf and Sulekha1971.ttf parse cleanly with zero orphans', () => {
  for (const [file, family, expectedLigs] of [
    ['Sulekha2022.ttf', 'Sulekha 2022', 171],
    ['Sulekha1971.ttf', 'Sulekha 1971', 71],
  ]) {
    const vb = fs.readFileSync(path.join(ROOT, 'fonts', file));
    const vab = vb.buffer.slice(vb.byteOffset, vb.byteOffset + vb.byteLength);
    const vf = SFNT.parse(vab);
    const vd = Spec.build(vf);
    assert.equal(vf.names.fontFamily, family);
    assert.equal(vf.cmap.cpToGid.size, 231);
    assert.equal(vd.summary.mlPresent, 118);
    assert.equal(vf.cmap.cpToGid.has(0x25CC), true);
    assert.equal(vd.glyphRoleCounts.orphan, 0, `${file} has orphan glyphs`);
    assert.equal(vf.analysis.ligatures.length, expectedLigs, `${file} ligature count changed`);
  }
});

test('Unicode short-name formatter and .cp-grid render clean selectable hex', () => {
  assert.equal(U.shortName(0x0D15), 'KA');
  assert.equal(U.shortName(0x0D4D), 'VIRAMA');
  assert.equal(U.shortName(0x200D), 'ZWJ');
  assert.equal(U.shortName(0x0D66), 'ML DIGIT 0');
  assert.equal(U.displayName('MALAYALAM LETTER KA'), 'Malayalam letter ka');
  const html = U.renderCpGridHtml('\u0D15\u200D\u0D4D\u0D30', font.cmap.cpToGid);
  assert.match(html, /data-ch="ക"[^>]*data-nm="KA"[^>]*>0D15<\/span>/);
  assert.match(html, /data-nm="ZWJ"[^>]*>200D<\/span>/);
  assert.match(html, /data-nm="VIRAMA"[^>]*>0D4D<\/span>/);
  assert.match(html, /data-ch="ര"[^>]*data-nm="RA"[^>]*>0D30<\/span>/);
});
