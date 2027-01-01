// The optional parts on newer browser APIs: voice input (glass-voice.js), calendar spans on Temporal (glass-span.js), WebGPU (glass-gpu.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = f => ({ path: path.join(root, f) });
let browser;
before(async () => { browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await browser.close(); });
async function open(body, files, init) {
  const page = await browser.newPage();
  if (init) await page.addInitScript(init);
  await page.goto('file://' + path.join(root, 'test/alone.html'));
  await page.evaluate(b => { document.documentElement.lang = 'ru'; document.body.className = 'g-root'; document.body.innerHTML = b; }, body);
  await page.addStyleTag(at('glass-ui.css'));
  for (const f of ['glass-ui.js', ...files]) await page.addScriptTag(at(f));
  return page;
}
const FIELD = '<div class="g-input-wrap"><input id="q" type="search" placeholder="Search" data-g-voice data-voice-label="Say it"><button type="button" class="g-input-end" data-icon="x" data-g-clear-input aria-label="Clear"></button></div>';
function fakeSpeech() {
  window.SpeechRecognition = class { start() { window.rec = this; } stop() { this.onend(); } abort() { this.onend(); } say(...t) { this.onresult({ results: t.map(x => [{ transcript: x }]) }); } };
}

test('voice: the words go into the field, one input event at the end; the cross takes the place of the microphone', async () => {
  const page = await open(FIELD, ['glass-voice.js'], fakeSpeech);
  const shown = s => page.locator(s).isVisible();
  assert.equal(await page.getAttribute('.g-voice', 'aria-label'), 'Say it');
  assert.ok(await shown('.g-voice'));
  await page.evaluate(() => { window.inputs = 0; document.getElementById('q').addEventListener('input', () => { window.inputs++; }); });
  await page.click('.g-voice');
  await page.waitForFunction(() => window.rec);
  await page.evaluate(() => rec.say('большой'));
  assert.ok(await shown('.g-voice') && !await shown('[data-g-clear-input]'), 'still listening');
  await page.evaluate(() => { rec.say('большой ', 'дом.'); });
  assert.equal(await page.evaluate(() => window.inputs), 0);
  await page.evaluate(() => rec.onend());
  assert.deepEqual(await page.evaluate(() => [document.getElementById('q').value, window.inputs, rec.lang]), ['большой дом', 1, 'ru']);
  assert.ok(!await shown('.g-voice') && await shown('[data-g-clear-input]'));
  await page.close();
});

test('voice: Escape leaves the field as it was; no speech recognition, no button', async () => {
  const page = await open(FIELD, ['glass-voice.js'], fakeSpeech);
  await page.click('.g-voice'); await page.waitForFunction(() => window.rec);
  await page.evaluate(() => rec.say('кот')); await page.keyboard.press('Escape');
  assert.equal(await page.inputValue('#q'), '');
  await page.close();
  const none = await open(FIELD, ['glass-voice.js'], () => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  assert.equal(await none.locator('.g-voice').count(), 0);
  await none.close();
});

test('span: on the calendar of the zone asked, in the language of the page', async () => {
  const page = await open('<time data-g-span datetime="2000-01-01T00:00:00Z" data-zone="UTC" data-parts="1">as written</time>', ['glass-span.js']);
  const r = await page.evaluate(() => { const ms = s => Date.parse(s), f = (a, b, zone) => Glass.span(ms(a), { now: ms(b), zone, lang: 'ru' });
    return { ready: document.querySelector('time').hasAttribute('data-g-ready'), text: document.querySelector('time').textContent,
      month: f('2026-02-28T00:00:00+03:00', '2026-03-31T00:00:00+03:00', 'Europe/Moscow'), dst: f('2026-03-28T12:00:00+01:00', '2026-03-29T12:00:00+02:00', 'Europe/Berlin'), until: f('2026-01-02T00:00:05Z', '2026-01-01T00:00:00Z', 'UTC'), same: f('2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', 'UTC') }; });
  assert.ok(r.ready); assert.match(r.text, /^\d+ (лет|год|года)$/);
  assert.deepEqual([r.month, r.dst, r.until, r.same].map(s => s.replace(/\u00a0/g, ' ')), ['1 месяц 3 дня', '1 день', '1 день 5 секунд', '0 секунд']);
  await page.close();
});

test('span: without Temporal the text stays as the page wrote it', async () => {
  const page = await open('<time data-g-span datetime="2000-01-01T00:00:00Z">as written</time>', ['glass-span.js'], () => { delete window.Temporal; });
  assert.deepEqual(await page.evaluate(() => [document.querySelector('time').textContent, document.querySelector('time').hasAttribute('data-g-ready')]), ['as written', false]);
  await page.close();
});

test('gpu: no WebGPU is an answer of null, not an error', async () => {
  const page = await open('', ['glass-gpu.js'], () => { Object.defineProperty(navigator, 'gpu', { value: undefined }); });
  assert.equal(await page.evaluate(() => Glass.gpu(Glass.gpu.waves, 96)), null);
  await page.close();
});

test('waves: drawn once the shader is linked, whether the driver has it at once or some frames later', async () => {
  for (const late of [0, 4]) {
    /* the software renderer of a headless browser is refused by its name; the link is "not ready" for the first `late` questions */
    const page = await open('', [], `(() => { const P = WebGL2RenderingContext.prototype, name = P.getParameter, state = P.getProgramParameter, ext = P.getExtension; let asked = 0;
      P.getParameter = function (n) { return n === 0x9246 ? 'Test GPU' : name.call(this, n); };
      P.getExtension = function (n) { return n === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: 0x91B1 } : ext.call(this, n); };
      P.getProgramParameter = function (p, n) { return n === 0x91B1 ? asked++ >= ${late} : state.call(this, p, n); }; })()`);
    await page.evaluate(() => { const s = document.createElement('div'); s.className = 'scene'; s.id = 'scene'; s.dataset.scene = 'waves'; s.style.cssText = '--sc0: #001a27; --sc1: #2b7797; --sc2: #6d8dbc; --sc3: #378489; --sc4: #5788af'; document.body.append(s); });
    await page.addScriptTag(at('glass-waves.js'));
    await page.waitForSelector('.scene.is-waves > .waves-canvas', { state: 'attached', timeout: 5000 });
    assert.ok(await page.evaluate(() => document.querySelector('.scene').__waves.pixel(50, 50).some(v => v > 0)), 'a picture, ' + late);
    await page.close();
  }
});

test('waves: a WebGPU picture that cannot be read back is given up for WebGL, without an error', async () => {
  const page = await open('', [], `(() => { const P = WebGL2RenderingContext.prototype, name = P.getParameter; P.getParameter = function (n) { return n === 0x9246 ? 'Test GPU' : name.call(this, n); };
    CanvasRenderingContext2D.prototype.getImageData = () => null; })()`);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.evaluate(() => { Glass.gpu = async () => { const canvas = document.createElement('canvas'); canvas.getContext('2d'); return { canvas, draw() {} }; };
    const s = document.createElement('div'); s.className = 'scene'; s.id = 'scene'; s.dataset.scene = 'waves'; s.dataset.gpu = ''; s.style.cssText = '--sc0: #001a27; --sc1: #2b7797; --sc2: #6d8dbc; --sc3: #378489; --sc4: #5788af'; document.body.append(s); });
  await page.addScriptTag(at('glass-waves.js'));
  await page.waitForFunction(() => document.querySelector('.scene').__waves.kind() === 'gpu');
  assert.equal(await page.evaluate(() => document.querySelector('.scene').__waves.pixel(50, 50)), null);
  await page.waitForFunction(() => document.querySelector('.scene').__waves.kind() === 'gl');
  assert.ok(await page.evaluate(() => document.querySelector('.scene').__waves.pixel(50, 50).some(v => v > 0)));
  assert.equal(await page.locator('.waves-canvas').count(), 1);
  assert.deepEqual(errors, []);
  await page.close();
});

test('waves: with data-still that matches nothing is drawn, and the ground stays', async () => {
  const page = await open('', [], `(() => { const P = WebGL2RenderingContext.prototype, name = P.getParameter; P.getParameter = function (n) { return n === 0x9246 ? 'Test GPU' : name.call(this, n); }; })()`);
  await page.evaluate(() => { const s = document.createElement('div'); s.className = 'scene'; s.id = 'scene'; s.dataset.scene = 'waves'; s.dataset.still = '(max-width: 500px)'; s.style.cssText = '--sc0: #001a27; --sc1: #2b7797'; document.body.append(s); });
  await page.setViewportSize({ width: 400, height: 700 });
  await page.addScriptTag(at('glass-waves.js'));
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => { const w = document.querySelector('.scene').__waves; return [w.kind(), w.pixel(5, 5), document.querySelectorAll('canvas').length]; }), ['still', null, 0]);
  await page.setViewportSize({ width: 900, height: 700 });
  await page.waitForFunction(() => document.querySelector('.scene').__waves.kind() === 'gl');
  await page.close();
});
