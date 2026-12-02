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

  // Get first page target WS URL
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

    // Inject CLS observer before document loads
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__clsTotal = 0;
        window.__clsLog = [];
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (!entry.hadRecentInput) {
                window.__clsTotal += entry.value;
                window.__clsLog.push({
                  v: entry.value,
                  nodes: (entry.sources || []).map(s => s.node ? (s.node.tagName + '#' + s.node.id + '.' + s.node.className) : '?')
                });
              }
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch (_e) {}
      `,
    });

    await cdp.send('Page.navigate', { url });

    // Wait for font load & health strip render
    for (let i = 0; i < 40; i++) {
      const ready = await cdp.eval(`document.querySelector('#health-metrics')?.textContent.includes('118/118')`);
      if (ready) break;
      await sleep(150);
    }

    const errors = cdp.events.filter(
      (e) => e.method === 'Runtime.exceptionThrown' ||
             (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error')
    );
    assert.equal(errors.length, 0, 'Unexpected console/runtime errors: ' + JSON.stringify(errors));

    const health = await cdp.eval(`({
      metrics: document.querySelector('#health-metrics').textContent,
      meta: document.querySelector('#health-meta').textContent,
      missingTiles: document.querySelectorAll('.glyph-tile.is-missing').length,
      dottedSvgs: document.querySelectorAll('.svg-dotted-circle').length,
      cls: window.__clsTotal,
      clsLog: window.__clsLog
    })`);
    console.log('[INFO] Health strip:', health.metrics);
    console.log('[INFO] Binary meta:', health.meta);
    if (health.cls > 0) console.log('[INFO] CLS log:', JSON.stringify(health.clsLog));
    assert.ok(health.metrics.includes('118/118'), 'Expected 118/118 Malayalam');
    assert.ok(health.metrics.includes('Live checks: 7/7'), `Expected 7/7 live checks, got: ${health.metrics}`);
    assert.equal(health.missingTiles, 0, 'Expected 0 missing tiles');
    assert.ok(health.dottedSvgs >= 16, `Expected dotted-circle SVGs for combining marks, got ${health.dottedSvgs}`);
    assert.ok(health.cls < 0.01, `Expected near-zero CLS, got ${health.cls}`);

    // Click KA tile -> verify singleton popover + fixed-width Copy button + zero shift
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
        wDiff: Math.abs(wAfter - wBefore),
        btnText: copyBtn.textContent
      };
    })()`);
    assert.equal(popCheck.open, true);
    assert.equal(popCheck.cpText, '0D15');
    assert.ok(popCheck.wDiff < 0.5, `Copy button width shifted by ${popCheck.wDiff}px`);
    assert.equal(popCheck.btnText, 'Copied ✓');
    await cdp.screenshot('shot_1_characters_light.png');

    // Switch to Conjuncts & Ligatures tab
    const conjCount = await cdp.eval(`(() => {
      document.querySelector('[data-tab="conjuncts"]').click();
      return document.querySelectorAll('#panel-conjuncts .glyph-tile').length;
    })()`);
    console.log('[PASS] Conjuncts & Ligatures rendered:', conjCount);
    assert.ok(conjCount >= 420);

    // Switch to 4-Way RA tab + Dark theme + click a conjunct cell
    await cdp.eval(`(() => {
      document.querySelector('[data-tab="fourway"]').click();
      document.querySelector('[data-fw-filter="conjuncts"]').click();
      document.querySelector('#btn-theme').click();
    })()`);
    await sleep(120);
    const fwRows = await cdp.eval(`(() => {
      const rows = document.querySelectorAll('#panel-fourway .matrix-table tbody tr').length;
      const cell = document.querySelector('#panel-fourway .matrix-cell');
      if (cell) cell.click();
      return rows;
    })()`);
    console.log('[PASS] 4-Way Ligated Conjuncts rows:', fwRows);
    assert.ok(fwRows >= 76);
    await sleep(100);
    await cdp.screenshot('shot_2_fourway_dark.png');

    // Light theme + Mozhi 2 sub-view + Host x Subscript builder
    await cdp.eval(`(() => {
      document.querySelector('#btn-theme').click();
      document.querySelector('[data-fw-filter="mozhi2"]').click();
    })()`);
    await sleep(120);
    const mozhiCheck = await cdp.eval(`({
      l4Count: document.querySelectorAll('#panel-fourway .tile-badge-corner').length,
      hasBuilder: !!document.querySelector('#builder-host'),
      firstOpt: document.querySelector('#builder-host option')?.textContent || '',
      ffs: getComputedStyle(document.querySelector('.specimen-text')).fontFeatureSettings
    })`);
    assert.equal(mozhiCheck.hasBuilder, true);
    assert.ok(mozhiCheck.l4Count >= 38); // 26 l4.sub + 12 l3.sub
    assert.ok(!mozhiCheck.firstOpt.includes('undefined'), `Broken dropdown label: ${mozhiCheck.firstOpt}`);
    assert.equal(mozhiCheck.ffs, 'normal', `font-feature-settings must be normal for mlm2 Indic shaping, got ${mozhiCheck.ffs}`);
    await cdp.screenshot('shot_3_mozhi2_light.png');

    // All Glyphs SVG Atlas + Metrics ON
    await cdp.eval(`(() => {
      document.querySelector('[data-tab="glyphs"]').click();
      document.querySelector('#btn-metrics').click();
    })()`);
    await sleep(150);
    const glyphCount = await cdp.eval(`document.querySelectorAll('#panel-glyphs .glyph-tile').length`);
    console.log('[PASS] All Glyphs SVG Atlas tiles:', glyphCount);
    assert.equal(glyphCount, 813);
    // Switch filter to Ligatures for the visual metrics screenshot of Malayalam composites
    await cdp.eval(`document.querySelector('[data-glyph-filter="ligature"]').click()`);
    await sleep(100);
    await cdp.screenshot('shot_4_glyphs_metrics.png');

    // Turn off metrics, test Sandbox & Waterfall
    const sandboxOk = await cdp.eval(`(() => {
      document.querySelector('#btn-metrics').click();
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

    // Mobile 390x844 bottom-sheet verification
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true,
    });
    await cdp.eval(`(() => {
      document.querySelector('[data-tab="characters"]').click();
      const t = [...document.querySelectorAll('#panel-characters .glyph-tile')].find(x => x.textContent.includes('0D30'));
      if (t) t.click();
    })()`);
    await sleep(120);
    const mobileRect = await cdp.eval(`(() => {
      const r = document.querySelector('#inspector-popover').getBoundingClientRect();
      return { left: Math.round(r.left), width: Math.round(r.width), bottom: Math.round(r.bottom) };
    })()`);
    assert.equal(mobileRect.left, 0);
    assert.equal(mobileRect.width, 390);
    await cdp.screenshot('shot_5_mobile_sheet.png');

    // Verify graceful file:// banner (no uncaught JS exceptions)
    const preFileErrors = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown').length;
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280, height: 800, deviceScaleFactor: 1, mobile: false,
    });
    await cdp.send('Page.navigate', { url: 'file://' + path.join(ROOT, 'index.html') });
    await sleep(400);
    const fileState = await cdp.eval(`({
      bannerVisible: !document.querySelector('#notice-banner').hidden,
      hasOpenBtn: !!document.querySelector('[data-action="pick-local"]'),
      hasGhBtn: !!document.querySelector('[data-action="fetch-gh"]')
    })`);
    const postFileErrors = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown').length;
    assert.equal(postFileErrors, preFileErrors, 'Uncaught exception on file:// load');
    assert.equal(fileState.bannerVisible, true);
    assert.equal(fileState.hasOpenBtn, true);
    assert.equal(fileState.hasGhBtn, true);
    console.log('[PASS] Graceful file:// banner & zero uncaught exceptions');

    console.log('[PASS] ALL BROWSER E2E & CLS CHECKS PASSED!');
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
