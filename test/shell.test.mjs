// Tools panel width: drag, stack, localStorage. node --test test/shell.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import http from 'node:http';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  fs.readFile(path.join(root, p), (err, b) => { if (err) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); res.end(b); });
});
let browser, base;

before(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port + '/test/shell.html';
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { await browser.close(); server.close(); });

async function open() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(base);
  await page.evaluate(() => {
    try { Object.keys(localStorage).filter(k => k.indexOf('g-shell-side:') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) {}
    document.documentElement.removeAttribute('data-g-stack');
    document.documentElement.style.removeProperty('--g-shell-w');
  });
  await page.reload();
  await page.waitForSelector('#shell > .g-shell-resize');
  return page;
}

const layout = page => page.evaluate(() => {
  const shell = document.getElementById('shell'), aside = document.getElementById('panel');
  const sr = shell.getBoundingClientRect(), ar = aside.getBoundingClientRect();
  return {
    side: Math.round(ar.width),
    stacked: document.documentElement.hasAttribute('data-g-stack') || Math.abs(ar.width - sr.width) < 2,
    stored: localStorage.getItem('g-shell-side:' + location.pathname),
    handle: !!shell.querySelector(':scope > .g-shell-resize'),
    forcedHandle: !!document.querySelector('#forced > .g-shell-resize'),
  };
});

test('a tools shell gets a handle; a forced stack does not', async () => {
  const page = await open();
  const m = await layout(page);
  assert.equal(m.handle, true);
  assert.equal(m.forcedHandle, false);
  assert.ok(m.side >= 280 && m.side <= 320, 'default ~300: ' + m.side);
  await page.close();
});

test('dragging the seam changes the panel width and keeps it', async () => {
  const page = await open();
  const shell = await page.locator('#shell').boundingBox();
  const handle = await page.locator('#shell > .g-shell-resize').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(shell.x + 400, handle.y + handle.height / 2);
  await page.mouse.up();
  const m = await layout(page);
  assert.ok(Math.abs(m.side - 400) <= 8, 'width after drag: ' + m.side);
  assert.equal(m.stacked, false);
  const saved = JSON.parse(m.stored);
  assert.equal(saved.w, m.side);
  assert.ok(!saved.stack);
  await page.reload(); await page.waitForSelector('#shell > .g-shell-resize');
  const after = await layout(page);
  assert.ok(Math.abs(after.side - 400) <= 8, 'width after reload: ' + after.side);
  await page.close();
});

test('dragged narrow, the panel stacks; a pull to the right brings it back', async () => {
  const page = await open();
  const shell = await page.locator('#shell').boundingBox();
  const handle = await page.locator('#shell > .g-shell-resize').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(shell.x + 80, handle.y + handle.height / 2);
  await page.mouse.up();
  const stacked = await layout(page);
  assert.equal(stacked.stacked, true);
  assert.equal(JSON.parse(stacked.stored).stack, 1);
  const left = await page.locator('#shell > .g-shell-resize').boundingBox();
  await page.mouse.move(left.x + left.width / 2, left.y + left.height / 2);
  await page.mouse.down();
  await page.mouse.move(shell.x + 360, left.y + left.height / 2);
  await page.mouse.up();
  const back = await layout(page);
  assert.equal(back.stacked, false);
  assert.ok(Math.abs(back.side - 360) <= 8, 'width after unstack: ' + back.side);
  await page.close();
});

test('a click on the stacked seam brings the panel back', async () => {
  const page = await open();
  const shell = await page.locator('#shell').boundingBox();
  const handle = await page.locator('#shell > .g-shell-resize').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(shell.x + 80, handle.y + handle.height / 2);
  await page.mouse.up();
  assert.equal((await layout(page)).stacked, true);
  const seam = await page.locator('#shell > .g-shell-resize').boundingBox();
  assert.ok(seam.width > 200, 'stacked handle is the horizontal seam: ' + seam.width);
  assert.ok(seam.height >= 20, 'stacked handle is a wide hit, not a 10px strip: ' + seam.height);
  await page.mouse.click(seam.x + seam.width / 2, seam.y + seam.height / 2);
  const back = await layout(page);
  assert.equal(back.stacked, false);
  assert.ok(back.side >= 280, 'restored width: ' + back.side);
  await page.close();
});

test('stacked, the seam shrinks height; pulled taller than it is it becomes a sidebar', async () => {
  const page = await open();
  const shell = await page.locator('#shell').boundingBox();
  const handle = await page.locator('#shell > .g-shell-resize').boundingBox();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(shell.x + 80, handle.y + handle.height / 2);
  await page.mouse.up();
  assert.equal((await layout(page)).stacked, true);
  await page.evaluate(() => {
    const k = 'g-shell-side:' + location.pathname;
    const v = JSON.parse(localStorage.getItem(k) || '{}');
    v.h = 220;
    localStorage.setItem(k, JSON.stringify(v));
    document.documentElement.style.setProperty('--g-shell-head', '220px');
  });
  const before = await page.evaluate(() => document.getElementById('panel').getBoundingClientRect().height);
  assert.ok(before >= 200, 'planted stacked height: ' + before);
  const seam = await page.locator('#shell > .g-shell-resize').boundingBox();
  const mid = { x: seam.x + seam.width / 2, y: seam.y + seam.height / 2 };
  await page.mouse.move(mid.x, mid.y);
  await page.mouse.down();
  await page.mouse.move(mid.x, mid.y - 80);
  await page.mouse.up();
  const shrunk = await layout(page);
  assert.equal(shrunk.stacked, true);
  const h = JSON.parse(shrunk.stored).h;
  assert.ok(h < before - 40, 'shorter: ' + before + ' -> ' + h);
  const after = await page.locator('#shell > .g-shell-resize').boundingBox();
  await page.mouse.move(after.x + after.width / 2, after.y + after.height / 2);
  await page.mouse.down();
  await page.mouse.move(after.x + after.width / 2, after.y + 60);
  await page.mouse.up();
  assert.equal((await layout(page)).stacked, false, 'taller than it is: back to sidebar');
  await page.close();
});

test('double-click on the handle restores the default', async () => {
  const page = await open();
  await page.evaluate(() => {
    document.documentElement.style.setProperty('--g-shell-w', '420px');
    localStorage.setItem('g-shell-side:' + location.pathname, JSON.stringify({ w: 420 }));
  });
  await page.reload(); await page.waitForSelector('#shell > .g-shell-resize');
  assert.ok(Math.abs((await layout(page)).side - 420) <= 8);
  await page.locator('#shell > .g-shell-resize').dblclick();
  const m = await layout(page);
  assert.equal(m.stored, null);
  assert.ok(m.side >= 280 && m.side <= 320, 'default after reset: ' + m.side);
  await page.close();
});
