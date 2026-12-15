#!/usr/bin/env node
/**
 * Zero-dependency headless Chrome (CDP) end-to-end verifier for the Sulekha
 * live font guide & verifier web application.
 *
 * Usage:
 *   node tests/verify_browser.mjs [--screenshots=/tmp/sulekha_shots]
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const shotArg = process.argv.find((a) => a.startsWith('--screenshots='));
const SHOT_DIR = shotArg ? shotArg.slice('--screenshots='.length) : null;
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(ROOT, rel);
      if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
      });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

function findChrome() {
  for (const cand of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']) {
    if (fs.existsSync(cand)) return cand;
  }
  throw new Error('No Chromium/Chrome binary found in /usr/bin');
}

async function launchChrome(userDataDir) {
  const bin = findChrome();
  const proc = spawn(bin, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--disable-background-networking',
    '--no-proxy-server',
    '--password-store=basic',
    '--use-mock-keychain',
    '--no-first-run',
    'about:blank',
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('Timed out waiting for DevTools WebSocket:\n' + stderr)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited early with code ${code}:\n${stderr}`));
    });
  });

  const portMatch = wsUrl.match(/:(\d+)\//);
  const listRes = await fetch(`http://127.0.0.1:${portMatch[1]}/json/list`);
  const targets = await listRes.json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  return { proc, pageWsUrl: pageTarget.webSocketDebuggerUrl };
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (msg.id) {
        const p = this.pending.get(msg.id);
        if (p) {
          this.pending.delete(msg.id);
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      } else {
        this.events.push(msg);
      }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });
    return new CDP(ws);
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error('JS exception: ' + JSON.stringify(res.exceptionDetails));
    }
    return res.result ? res.result.value : undefined;
  }
  async screenshot(name) {
    if (!SHOT_DIR) return;
    const res = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(SHOT_DIR, name), Buffer.from(res.data, 'base64'));
  }
  close() {
    this.ws.close();
  }
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sulekha-qa-'));
  const { server, url } = await startServer();
  let proc = null;
  let cdp = null;

  try {
    const launched = await launchChrome(userDataDir);
    proc = launched.proc;
    cdp = await CDP.connect(launched.pageWsUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1360, height: 900, deviceScaleFactor: 2, mobile: false,
    });

    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__clsTotal = 0;
        window.__clsLog = [];
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (!entry.hadRecentInput) {
                window.__clsTotal += entry.value;
                window.__clsLog.push({ v: entry.value });
              }
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch (_e) {}
      `,
    });

    await cdp.send('Page.navigate', { url });

    for (let i = 0; i < 40; i++) {
      const ready = await cdp.eval(`document.querySelector('#font-identity')?.textContent.includes('5/5 checks')`);
      if (ready) break;
      await sleep(150);
    }

    const errors = cdp.events.filter(
      (e) => e.method === 'Runtime.exceptionThrown' ||
             (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
    );
    assert.equal(errors.length, 0, 'Unexpected console/runtime errors: ' + JSON.stringify(errors));

    // Default landing page: Introduction & design principles
    const introBoot = await cdp.eval(`({
      identity: document.querySelector('#font-identity').textContent,
      introSelected: document.querySelector('[data-tab="intro"]')?.getAttribute('aria-selected'),
      principles: document.querySelectorAll('#panel-intro .intro-principle').length,
      specCards: document.querySelectorAll('#panel-intro .intro-card').length,
      cmpRows: document.querySelectorAll('#panel-intro .intro-cmp-table tbody tr').length,
      raRows: document.querySelectorAll('#panel-intro .intro-ra-table tbody tr').length,
      metricsText: document.querySelector('#panel-intro .intro-metrics')?.textContent || '',
      chromeH: Math.round(document.querySelector('.masthead').getBoundingClientRect().height + document.querySelector('.sticky-bar').getBoundingClientRect().height),
      cls: window.__clsTotal
    })`);
    console.log('[INFO] Identity line:', introBoot.identity);
    console.log('[INFO] Desktop chrome height:', introBoot.chromeH + 'px');
    console.log('[PASS] Introduction landing:', introBoot);
    assert.ok(introBoot.identity.includes('5/5 checks'), `Expected 5/5 checks, got: ${introBoot.identity}`);
    assert.ok(introBoot.identity.includes('sha256:'), 'Expected short SHA-256 in identity line');
    assert.equal(introBoot.introSelected, 'true', 'Introduction must be default landing tab');
    assert.equal(introBoot.principles, 7, 'Expected 7 design principles on Introduction page');
    assert.ok(introBoot.specCards >= 30, `Expected >= 30 clickable example cards, got ${introBoot.specCards}`);
    assert.equal(introBoot.cmpRows, 4, 'Expected 4 sequence-inspection contrast rows');
    assert.equal(introBoot.raRows, 4, 'Expected 4 4-way RA demo rows');
    assert.ok(introBoot.metricsText.includes('118/118') && introBoot.metricsText.includes('416') && introBoot.metricsText.includes('807'));
    assert.ok(introBoot.chromeH <= 130, `Expected compact desktop chrome <= 130px, got ${introBoot.chromeH}`);
    assert.ok(introBoot.cls < 0.01, `Expected near-zero CLS on Introduction boot, got ${introBoot.cls}`);
    await cdp.screenshot('shot_0_intro_light.png');

    // Click an interactive example card on Introduction -> verify inspector popover opens with Unicode sequence
    const introPop = await cdp.eval(`(async () => {
      const btn = [...document.querySelectorAll('#panel-intro .intro-card')].find(b => b.textContent.includes('Base-ല on-demand stack'));
      btn.click();
      await new Promise(r => setTimeout(r, 80));
      const pop = document.querySelector('#inspector-popover');
      const cp = pop.querySelector('.cp-grid')?.textContent.replace(/\\s+/g, ' ').trim();
      const ok = pop.classList.contains('is-open');
      document.querySelector('#pop-close').click();
      return { ok, cp };
    })()`);
    assert.equal(introPop.ok, true, 'Intro example card must open inspector popover');
    assert.ok(introPop.cp.includes('0D32') && introPop.cp.includes('200D') && introPop.cp.includes('0D4D') && introPop.cp.includes('0D15'),
      `Expected ല+ZWJ+◌്+ക code points, got: ${introPop.cp}`);

    // Deep-link inside Introduction (#intro/strict-unicode) + verify zero CLS + capture Light and Dark screenshots
    await cdp.eval(`window.location.hash = '#intro/strict-unicode'`);
    await sleep(220);
    const introSubCheck = await cdp.eval(`(() => {
      const el = document.getElementById('sec-intro-strict-unicode');
      const sticky = document.querySelector('.sticky-bar').getBoundingClientRect().bottom;
      return { top: Math.round(el.getBoundingClientRect().top), sticky: Math.round(sticky), cls: window.__clsTotal };
    })()`);
    assert.ok(introSubCheck.top >= introSubCheck.sticky - 2 && introSubCheck.top <= introSubCheck.sticky + 50);
    assert.ok(introSubCheck.cls < 0.01, `Expected near-zero CLS on intro subsection jump, got ${introSubCheck.cls}`);
    await cdp.screenshot('shot_0b_intro_strict_ra_light.png');

    await cdp.eval(`document.querySelector('#btn-theme').click()`);
    await sleep(100);
    await cdp.screenshot('shot_0c_intro_strict_ra_dark.png');
    await cdp.eval(`document.querySelector('#btn-theme').click()`);
    await sleep(80);

    // Switch editions (2022 and 1971) and verify 5/5 checks and dynamic download links
    for (const [ed, stem, expectedLigs] of [['2022', 'Sulekha2022', '171'], ['1971', 'Sulekha1971', '71'], ['base', 'Sulekha', '416']]) {
      await cdp.eval(`document.querySelector('.edition-btn[data-edition="${ed}"]').click()`);
      for (let i = 0; i < 40; i++) {
        const ok = await cdp.eval(`document.querySelector('#font-identity')?.textContent.includes('fonts/${stem}.ttf') && document.querySelector('#font-identity')?.textContent.includes('5/5 checks')`);
        if (ok) break;
        await sleep(100);
      }
      const edState = await cdp.eval(`({
        id: document.querySelector('#font-identity').textContent,
        ttf: document.querySelector('#dl-ttf').getAttribute('href'),
        woff2: document.querySelector('#dl-woff2').getAttribute('href'),
        ligs: document.querySelector('[data-count="conjuncts"]').textContent
      })`);
      assert.ok(edState.id.includes(`fonts/${stem}.ttf`) && edState.id.includes('5/5 checks'), `Edition ${ed} failed: ${edState.id}`);
      assert.equal(edState.ttf, `fonts/${stem}.ttf`);
      assert.equal(edState.woff2, `fonts/${stem}.woff2`);
      assert.equal(edState.ligs, expectedLigs);
    }
    console.log('[PASS] Edition switcher (Sulekha / 2022 / 1971) passes 5/5 checks on all three');

    // Switch to Characters tab -> verify 231 tiles, dotted-circle SVGs, and zero truncations
    await cdp.eval(`document.querySelector('[data-tab="characters"]').click()`);
    await sleep(100);
    const boot = await cdp.eval(`({
      charTiles: document.querySelectorAll('#panel-characters .glyph-tile').length,
      missingTiles: document.querySelectorAll('.glyph-tile.is-missing').length,
      truncatedChars: [...document.querySelectorAll('#panel-characters .tile-anchor')].filter(e => e.scrollWidth > e.clientWidth + 1).length,
      dottedSvgs: document.querySelectorAll('.svg-dotted-circle').length
    })`);
    assert.equal(boot.charTiles, 231, 'Characters tab must match its 231 count exactly');
    assert.equal(boot.missingTiles, 0, 'Expected 0 missing tiles');
    assert.equal(boot.truncatedChars, 0, 'Expected 0 truncated character anchors');
    assert.ok(boot.dottedSvgs >= 16, `Expected dotted-circle SVGs for combining marks, got ${boot.dottedSvgs}`);

    // Click checks button -> verify full SHA-256 and 5 passing checks
    const checksPop = await cdp.eval(`(() => {
      document.querySelector('#btn-checks').click();
      const p = document.querySelector('#inspector-popover');
      const res = {
        open: p.classList.contains('is-open'),
        rows: p.querySelectorAll('.check-row').length,
        fails: p.querySelectorAll('.check-dot.is-fail').length,
        shaLen: (p.querySelector('.pop-sha code')?.textContent || '').trim().length
      };
      document.querySelector('#pop-close').click();
      return res;
    })()`);
    assert.equal(checksPop.open, true);
    assert.equal(checksPop.rows, 5);
    assert.equal(checksPop.fails, 0);
    assert.equal(checksPop.shaLen, 64);

    // Click KA tile -> verify singleton popover, single Copy button, zero width shift
    const popCheck = await cdp.eval(`(async () => {
      const tiles = [...document.querySelectorAll('#panel-characters .glyph-tile')];
      const kaTile = tiles.find(t => t.textContent.includes('0D15'));
      kaTile.click();
      await new Promise(r => setTimeout(r, 80));
      const pop = document.querySelector('#inspector-popover');
      const copyBtn = document.querySelector('#pop-copy-seq');
      const wBefore = copyBtn.getBoundingClientRect().width;
      copyBtn.click();
      await new Promise(r => setTimeout(r, 40));
      const wAfter = copyBtn.getBoundingClientRect().width;
      return {
        open: pop.classList.contains('is-open'),
        cpText: pop.querySelector('.cp-grid')?.textContent.trim(),
        actionBtns: pop.querySelectorAll('.pop-actions button').length,
        wDiff: Math.abs(wAfter - wBefore),
        btnText: copyBtn.textContent
      };
    })()`);
    assert.equal(popCheck.open, true);
    assert.equal(popCheck.cpText, '0D15');
    assert.equal(popCheck.actionBtns, 1, 'Popover must expose a single Copy button');
    assert.ok(popCheck.wDiff < 0.5, `Copy button width shifted by ${popCheck.wDiff}px`);
    assert.equal(popCheck.btnText, 'Copied ✓');
    await cdp.screenshot('shot_1_characters_light.png');

    // Switch to Ligatures tab -> verify 416 tiles and zero corner badges
    const conjCheck = await cdp.eval(`(() => {
      document.querySelector('[data-tab="conjuncts"]').click();
      return {
        tiles: document.querySelectorAll('#panel-conjuncts .glyph-tile').length,
        badges: document.querySelectorAll('#panel-conjuncts .tile-badge-corner').length
      };
    })()`);
    console.log('[PASS] Ligatures rendered:', conjCheck.tiles);
    assert.equal(conjCheck.tiles, 416);
    assert.equal(conjCheck.badges, 0);

    // Switch to Joiner forms -> verify default Subscripts/signs/marks view, then 4-Way RA matrix
    await cdp.eval(`document.querySelector('[data-tab="fourway"]').click()`);
    await sleep(100);
    const joinerForms = await cdp.eval(`({
      tiles: document.querySelectorAll('#panel-fourway .glyph-tile').length,
      ffs: getComputedStyle(document.querySelector('#panel-fourway .specimen-text')).fontFeatureSettings
    })`);
    assert.ok(joinerForms.tiles >= 130, `Expected >= 130 joiner tiles, got ${joinerForms.tiles}`);
    assert.equal(joinerForms.ffs, 'normal', `font-feature-settings must be normal, got ${joinerForms.ffs}`);
    await cdp.screenshot('shot_2_joiners_light.png');

    // Switch to RA matrix + Dark theme + verify keyboard-accessible <button> cells
    await cdp.eval(`(() => {
      document.querySelector('[data-joiner-view="ra"]').click();
      document.querySelector('#btn-theme').click();
    })()`);
    await sleep(120);
    const matrixCheck = await cdp.eval(`(() => {
      const rows = document.querySelectorAll('#panel-fourway .matrix-table tbody tr:not(.matrix-group-row)').length;
      const btns = document.querySelectorAll('#panel-fourway .matrix-btn').length;
      const btn = document.querySelector('#panel-fourway .matrix-btn');
      if (btn) btn.click();
      return { rows, btns };
    })()`);
    console.log('[PASS] 4-Way RA matrix rows:', matrixCheck.rows, 'buttons:', matrixCheck.btns);
    assert.equal(matrixCheck.rows, 122);
    assert.equal(matrixCheck.btns, 122 * 4 - 5, '5 chillu Way 4 cells are n/a');
    await sleep(100);
    await cdp.screenshot('shot_3_ra_matrix_dark.png');

    // Light theme + Glyphs SVG Atlas + verify true computed guides in popover & zero truncations
    await cdp.eval(`(() => {
      document.querySelector('#btn-theme').click();
      document.querySelector('[data-tab="glyphs"]').click();
    })()`);
    await sleep(150);
    const glyphCheck = await cdp.eval(`(() => {
      const tiles = document.querySelectorAll('#panel-glyphs .glyph-tile').length;
      const badges = document.querySelectorAll('#panel-glyphs .tile-badge-corner').length;
      const truncated = [...document.querySelectorAll('#panel-glyphs .tile-anchor')].filter(e => e.scrollWidth > e.clientWidth + 1).length;
      document.querySelector('#panel-glyphs .glyph-tile[data-inspect-id]').click();
      const pop = document.querySelector('#inspector-popover');
      const hasGuides = pop.querySelectorAll('.svg-guides line').length >= 5;
      return { tiles, badges, truncated, hasGuides };
    })()`);
    console.log('[PASS] Glyphs SVG Atlas tiles:', glyphCheck.tiles);
    assert.equal(glyphCheck.tiles, 807);
    assert.equal(glyphCheck.badges, 0);
    assert.equal(glyphCheck.truncated, 0);
    assert.equal(glyphCheck.hasGuides, true, 'Glyphs atlas popover must draw true computed SVG guides');
    await cdp.screenshot('shot_4_glyphs_atlas.png');

    // Text & Waterfall tab
    const sandboxOk = await cdp.eval(`(() => {
      document.querySelector('[data-tab="sandbox"]').click();
      const ta = document.querySelector('#sandbox-input');
      ta.value = 'ക്ഷ്ര ക‍്ര ക‌്ര ക്‌ര';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      return {
        wfRows: document.querySelectorAll('#waterfall-list .waterfall-row').length,
        wfText: document.querySelector('#waterfall-list .waterfall-text').textContent
      };
    })()`);
    assert.equal(sandboxOk.wfRows, 6);
    assert.equal(sandboxOk.wfText, 'ക്ഷ്ര ക‍്ര ക‌്ര ക്‌ര');

    // Mobile 390x844: verify Introduction mobile layout + single-row sticky bar <= 50px + bottom-sheet popover
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    });
    await cdp.eval(`(() => {
      document.querySelector('[data-tab="intro"]').click();
      window.scrollTo(0, 0);
    })()`);
    await sleep(140);
    const introMobile = await cdp.eval(`({
      sticky: Math.round(document.querySelector('.sticky-bar').getBoundingClientRect().height),
      overflowX: document.documentElement.scrollWidth - window.innerWidth
    })`);
    assert.ok(introMobile.sticky <= 50, `Mobile sticky bar on intro must be <= 50px, got ${introMobile.sticky}`);
    assert.ok(introMobile.overflowX <= 1, `Unexpected horizontal overflow on mobile intro: ${introMobile.overflowX}px`);
    await cdp.screenshot('shot_0d_intro_mobile.png');

    await cdp.eval(`(() => {
      document.querySelector('[data-tab="characters"]').click();
    })()`);
    await sleep(140);
    const mobileChrome = await cdp.eval(`({
      masthead: Math.round(document.querySelector('.masthead').getBoundingClientRect().height),
      sticky: Math.round(document.querySelector('.sticky-bar').getBoundingClientRect().height),
      truncatedChars: [...document.querySelectorAll('#panel-characters .tile-anchor')].filter(e => e.scrollWidth > e.clientWidth + 1).length
    })`);
    console.log('[PASS] Mobile chrome:', mobileChrome);
    assert.ok(mobileChrome.sticky <= 50, `Mobile sticky bar must stay single-row <= 50px, got ${mobileChrome.sticky}`);
    assert.ok(mobileChrome.masthead + mobileChrome.sticky <= 170, `Total mobile chrome too tall: ${mobileChrome.masthead + mobileChrome.sticky}`);
    assert.equal(mobileChrome.truncatedChars, 0);

    await cdp.eval(`(() => {
      const t = [...document.querySelectorAll('#panel-characters .glyph-tile')].find(x => x.textContent.includes('0D30'));
      if (t) t.click();
    })()`);
    await sleep(120);
    const mobileRect = await cdp.eval(`(() => {
      const r = document.querySelector('#inspector-popover').getBoundingClientRect();
      return { left: Math.round(r.left), width: Math.round(r.width) };
    })()`);
    assert.equal(mobileRect.left, 0);
    assert.equal(mobileRect.width, 390);
    await cdp.screenshot('shot_5_mobile_sheet.png');

    // Subsection deep-linking: true cold load, bare slug, RA matrix, search auto-clear, and anchor copy
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1360, height: 900, deviceScaleFactor: 2, mobile: false,
    });
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await sleep(80);
    await cdp.send('Page.navigate', { url: url + '#joiners/sequence-inspection' });
    for (let i = 0; i < 40; i++) {
      const ready = await cdp.eval(`document.querySelector('#font-identity')?.textContent.includes('5/5 checks')`);
      if (ready) break;
      await sleep(150);
    }
    await sleep(220);

    const coldDeepLink = await cdp.eval(`(() => {
      const el = document.getElementById('sec-joiners-sequence-inspection');
      const sticky = document.querySelector('.sticky-bar');
      const stickyBottom = sticky ? sticky.getBoundingClientRect().bottom : 0;
      const top = el ? el.getBoundingClientRect().top : -999;
      return {
        tabSelected: document.querySelector('[data-tab="fourway"]')?.getAttribute('aria-selected'),
        formsActive: document.querySelector('[data-joiner-view="forms"]')?.classList.contains('is-active'),
        exists: !!el,
        title: el?.querySelector('.section-title')?.textContent || '',
        stickyBottom: Math.round(stickyBottom),
        top: Math.round(top),
        scrollY: Math.round(window.scrollY),
        cls: window.__clsTotal
      };
    })()`);
    console.log('[PASS] Cold deep-link #joiners/sequence-inspection:', coldDeepLink);
    assert.equal(coldDeepLink.tabSelected, 'true');
    assert.equal(coldDeepLink.formsActive, true);
    assert.equal(coldDeepLink.exists, true);
    assert.ok(coldDeepLink.title.includes('Sequence inspection'), `Unexpected section title: ${coldDeepLink.title}`);
    assert.ok(
      coldDeepLink.top >= coldDeepLink.stickyBottom - 2 && coldDeepLink.top <= coldDeepLink.stickyBottom + 50,
      `Expected heading directly below sticky bar (${coldDeepLink.stickyBottom}px), got ${coldDeepLink.top}px`
    );
    assert.ok(coldDeepLink.cls < 0.01, `Expected near-zero CLS on deep-link cold load, got ${coldDeepLink.cls}`);
    await cdp.screenshot('shot_6_subsection_link.png');

    // Click # anchor -> verify zero width shift, copied feedback, and URL hash
    const anchorClick = await cdp.eval(`(async () => {
      const a = document.querySelector('#sec-joiners-sequence-inspection a.section-anchor');
      const wBefore = a.getBoundingClientRect().width;
      a.click();
      await new Promise(r => setTimeout(r, 60));
      const wAfter = a.getBoundingClientRect().width;
      return {
        hash: window.location.hash,
        copied: a.classList.contains('is-copied'),
        glyph: a.querySelector('.anchor-glyph')?.textContent,
        wDiff: Math.abs(wAfter - wBefore)
      };
    })()`);
    assert.equal(anchorClick.hash, '#joiners/sequence-inspection');
    assert.equal(anchorClick.copied, true);
    assert.equal(anchorClick.glyph, '✓');
    assert.ok(anchorClick.wDiff < 0.5, `Section anchor width shifted by ${anchorClick.wDiff}px`);

    // Hashchange routes across tabs, matrix sub-view, glyphs filter, bare slug, bare tab alias, and search clear
    const routeChecks = await cdp.eval(`(async () => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      const stickyH = () => Math.round(document.querySelector('.sticky-bar').getBoundingClientRect().bottom);

      // 1. Bare tab alias #conjuncts must open Ligatures tab top (not jump to #ligatures/conjuncts)
      window.location.hash = '#conjuncts';
      await wait(160);
      const bareTab = {
        tab: document.querySelector('[data-tab="conjuncts"]').getAttribute('aria-selected'),
        scrollY: Math.round(window.scrollY)
      };

      // 2. Explicit #ligatures/vowel-u jumps down to vowel-u
      window.location.hash = '#ligatures/vowel-u';
      await wait(180);
      const ligSub = {
        top: Math.round(document.getElementById('sec-ligatures-vowel-u').getBoundingClientRect().top),
        sticky: stickyH()
      };

      // 3. Joiners RA matrix group #joiners/ra-conjuncts switches view to 'ra' and scrolls to Ligated conjuncts
      window.location.hash = '#joiners/ra-conjuncts';
      await wait(220);
      const raGrp = {
        raActive: document.querySelector('[data-joiner-view="ra"]').classList.contains('is-active'),
        top: Math.round(document.getElementById('sec-joiners-ra-conjuncts').getBoundingClientRect().top),
        sticky: stickyH()
      };

      // 4. Glyphs role filter #glyphs/contextual
      window.location.hash = '#glyphs/contextual';
      await wait(160);
      const glyphRole = {
        tab: document.querySelector('[data-tab="glyphs"]').getAttribute('aria-selected'),
        pillActive: document.querySelector('[data-glyph-filter="contextual"]').classList.contains('is-active'),
        tiles: document.querySelectorAll('#panel-glyphs .glyph-tile').length
      };

      // 5. Characters subsection #characters/chillus + active search auto-clear on bare slug #sequence-inspection
      const inp = document.querySelector('#search-input');
      inp.value = 'ZZZZ_NO_MATCH';
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      await wait(180);
      window.location.hash = '#sequence-inspection';
      await wait(220);
      const bareSlugAfterSearch = {
        searchVal: inp.value,
        tab: document.querySelector('[data-tab="fourway"]').getAttribute('aria-selected'),
        formsActive: document.querySelector('[data-joiner-view="forms"]').classList.contains('is-active'),
        exists: !!document.getElementById('sec-joiners-sequence-inspection'),
        top: Math.round(document.getElementById('sec-joiners-sequence-inspection').getBoundingClientRect().top),
        sticky: stickyH()
      };

      return { bareTab, ligSub, raGrp, glyphRole, bareSlugAfterSearch };
    })()`);
    console.log('[PASS] Deep-link route matrix:', routeChecks);
    assert.equal(routeChecks.bareTab.tab, 'true');
    assert.equal(routeChecks.bareTab.scrollY, 0, 'Bare #conjuncts must stay at top of Ligatures tab');
    assert.ok(routeChecks.ligSub.top >= routeChecks.ligSub.sticky - 2 && routeChecks.ligSub.top <= routeChecks.ligSub.sticky + 50);
    assert.equal(routeChecks.raGrp.raActive, true);
    assert.ok(routeChecks.raGrp.top >= routeChecks.raGrp.sticky - 2 && routeChecks.raGrp.top <= routeChecks.raGrp.sticky + 50);
    assert.equal(routeChecks.glyphRole.tab, 'true');
    assert.equal(routeChecks.glyphRole.pillActive, true);
    assert.ok(routeChecks.glyphRole.tiles > 0 && routeChecks.glyphRole.tiles < 806);
    assert.equal(routeChecks.bareSlugAfterSearch.searchVal, '');
    assert.equal(routeChecks.bareSlugAfterSearch.tab, 'true');
    assert.equal(routeChecks.bareSlugAfterSearch.formsActive, true);
    assert.equal(routeChecks.bareSlugAfterSearch.exists, true);
    assert.ok(
      routeChecks.bareSlugAfterSearch.top >= routeChecks.bareSlugAfterSearch.sticky - 2 &&
      routeChecks.bareSlugAfterSearch.top <= routeChecks.bareSlugAfterSearch.sticky + 50
    );

    // Graceful file:// banner (no uncaught JS exceptions)
    const preFileErrors = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown').length;
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
    });
    await cdp.send('Page.navigate', { url: 'file://' + path.join(ROOT, 'index.html') });
    let fileState = { bannerVisible: false, hasOpenBtn: false };
    for (let i = 0; i < 30; i++) {
      await sleep(100);
      fileState = await cdp.eval(`({
        bannerVisible: !!(document.querySelector('#notice-banner') && !document.querySelector('#notice-banner').hidden),
        hasOpenBtn: !!document.querySelector('#notice-banner [data-action="pick-local"]')
      })`);
      if (fileState.bannerVisible && fileState.hasOpenBtn) break;
    }
    const postFileErrors = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown').length;
    assert.equal(postFileErrors, preFileErrors, 'Uncaught exception on file:// load');
    assert.equal(fileState.bannerVisible, true);
    assert.equal(fileState.hasOpenBtn, true);
    console.log('[PASS] Graceful file:// banner & zero uncaught exceptions');

    console.log('[PASS] ALL BROWSER E2E, MOBILE & CLS CHECKS PASSED!');
  } finally {
    if (cdp) { try { cdp.close(); } catch (_e) {} }
    if (proc) { try { proc.kill('SIGKILL'); } catch (_e) {} }
    server.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 80 }); } catch (_e) {}
  }
}

main().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
