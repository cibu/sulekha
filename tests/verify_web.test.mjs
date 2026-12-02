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
  assert.equal(font.numGlyphs, 813);
  assert.equal(font.cmap.cpToGid.size, 230);
  assert.equal(font.gsub.lookups.length, 44);
  assert.equal(font.gpos.lookups.length, 8);
  assert.match(font.sha256, /^[0-9a-f]{64}$/);
  assert.ok(font.head.modified.endsWith('Z'));
});

test('Unicode 17.0 Malayalam coverage is 118/118 with zero missing', () => {
  assert.equal(data.summary.mlTotal, 118);
  assert.equal(data.summary.mlPresent, 118);
  assert.equal(font.cmap.cpToGid.has(0x25CC), false);
});

test('mlm2 GSUB DAG inversion decodes multi-hop ligatures cleanly without legacy mlym reversals', () => {
  assert.ok(font.analysis.ligatures.length >= 420);
  assert.equal(font.analysis.legacyChillus.length, 9);

  const byName = new Map(font.analysis.ligatures.map((l) => [l.glyphName, l]));
  assert.equal(byName.get('k1k1r3u1').seq, '\u0D15\u0D4D\u0D15\u0D4D\u0D30\u0D41'); // ക്ക്രു
  assert.equal(byName.get('n1r3u1').seq, '\u0D28\u0D4D\u0D30\u0D41');               // ന്രു
  assert.equal(byName.get('k3th3th4r3').seq, '\u0D17\u0D4D\u0D26\u0D4D\u0D27\u0D4D\u0D30'); // ഗ്ദ്ധ്ര
  assert.equal(byName.get('m1p1l3').seq, '\u0D2E\u0D4D\u0D2A\u0D4D\u0D32');         // മ്പ്ല
  assert.equal(byName.get('r4').seq, '\u0D4D\u0D30'); // mlm2 order (VIRAMA + RA), never reversed RA + VIRAMA
});

test('Live calt and GPOS coverage extracts all 26 NON_PLAIN_LA_BASE bases, 8 LA stacks, and 5 abvm marks', () => {
  assert.equal(data.mozhi2.l4SubBases.length, 26);
  assert.equal(data.mozhi2.l3SubBases.length, 12);
  assert.equal(data.mozhi2.laStackPairs.length, 8);
  assert.equal(data.gposShowcase.abvmExamples.length, 5);
  assert.equal(data.fourWay.consonants.length, 38);
  assert.ok(data.fourWay.conjuncts.length >= 76);
});

test('glyf composite flattener matches header bboxes across all composites and zero orphans exist', () => {
  assert.equal(data.glyphRoleCounts.orphan, 0);
  assert.equal(data.allGlyphs.length, font.numGlyphs);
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

test('Unicode short-name formatter and .cp-grid render clean selectable hex', () => {
  assert.equal(U.shortName(0x0D15), 'KA');
  assert.equal(U.shortName(0x0D4D), 'VIRAMA');
  assert.equal(U.shortName(0x200D), 'ZWJ');
  assert.equal(U.shortName(0x0D66), 'ML DIGIT 0');
  const html = U.renderCpGridHtml('\u0D15\u200D\u0D4D\u0D30', font.cmap.cpToGid);
  assert.match(html, /data-nm="KA"[^>]*>0D15<\/span>/);
  assert.match(html, /data-nm="ZWJ"[^>]*>200D<\/span>/);
  assert.match(html, /data-nm="VIRAMA"[^>]*>0D4D<\/span>/);
  assert.match(html, /data-nm="RA"[^>]*>0D30<\/span>/);
});
