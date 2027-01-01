// A sideways swipe over the tabs themselves turns them: a trackpad (wheel) and a finger, with panels and without.
//   node --test test/tabswipe.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

let browser, context, p, cdp;
const at = f => new URL('../' + f, import.meta.url).pathname;
before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true }); p = await context.newPage(); cdp = await context.newCDPSession(p);
  await p.setContent('<!doctype html><body class="g-root" style="margin:0;padding:0;display:block"></body>');
  await p.addStyleTag({ path: at('glass-ui.css') }); await p.addScriptTag({ path: at('glass-ui.js') });
});
after(async () => { await browser.close(); });

const tabs = (n, o = {}) => p.evaluate(([n, o]) => {
  document.body.innerHTML = `<div style="height:60px"></div><div><div role="tablist" id="l" ${o.list || ''}>` + Array.from({ length: n }, (_, i) => `<button type="button" role="tab" ${i === (o.on || 0) ? 'aria-selected="true"' : ''} ${i === n - 1 ? o.last || '' : ''}>${o.text || 'Tab'} ${i}</button>`).join('') + '</div>'
    + (o.panels ? Array.from({ length: n }, (_, i) => `<div role="tabpanel"><div style="height:300px">P${i}</div></div>`).join('') : '') + '</div><div style="height:2000px"></div>';
  Glass.init(document); window.log = []; document.getElementById('l').addEventListener('click', e => log.push([...e.currentTarget.children].indexOf(e.target.closest('[role=tab]')))); scrollTo(0, 0);
}, [n, o]).then(() => p.waitForTimeout(150));
const state = () => p.evaluate(() => { const l = document.getElementById('l'), t = document.querySelector('.g-tabtrack'), a = [...l.children];
  return { on: a.findIndex(x => x.getAttribute('aria-selected') === 'true'), log, follow: l.hasAttribute('data-g-follow'), page: t && t.scrollLeft / t.clientWidth, snap: t && t.style.scrollSnapType, left: l.scrollLeft, y: scrollY }; });
const wheel = async ds => { await p.mouse.move(40, 82); const sent = []; for (const d of ds) { sent.push(p.mouse.wheel(d, 0)); await new Promise(r => setTimeout(r, 14)); } await Promise.all(sent); };   // not one by one: a trackpad does not wait for the page
const finger = async (dx, dy, lift = true) => {
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y }] });
  const x0 = dx < 0 ? 120 : 20; await touch('touchStart', x0, 82);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', x0 + dx * i / 10, 82 + dy * i / 10); await p.waitForTimeout(16); }
  if (lift) await touch('touchEnd'); return () => touch('touchEnd');
};
const coast = [4, 14, 30, 40, 36, 30, 25, 21, 17, 14, 11, 9, 7, 5, 4, 3, 2, 1, 1];   // two fingers and what the system adds after they left

for (const panels of [false, true]) {
  const name = panels ? 'with panels' : 'without panels';
  test(`a trackpad swipe turns one tab, its coasting no more (${name})`, async () => {
    await tabs(4, { panels });
    await wheel(coast); await p.waitForTimeout(700); let s = await state();
    assert.equal(s.on, 1); assert.deepEqual(s.log, [1], 'one click'); assert.equal(s.follow, false); if (panels) { assert.equal(s.page, 1); assert.equal(s.snap, ''); }
    await wheel([...coast, ...coast]); await p.waitForTimeout(700); assert.equal((await state()).on, 3, 'the second swipe counts while the first one coasts');
    await wheel(coast); await p.waitForTimeout(700); assert.equal((await state()).on, 3, 'the last tab stays');
    await wheel(coast.map(d => -d)); await p.waitForTimeout(700); s = await state(); assert.equal(s.on, 2); if (panels) assert.equal(s.page, 2);
  });
  test(`a small swipe goes back to its tab (${name})`, async () => {
    await tabs(3, { panels }); await wheel([5, 10, 10, 5]); assert.ok((await state()).follow, 'the pill goes with the fingers');
    await p.waitForTimeout(900); const s = await state(); assert.equal(s.on, 0); assert.deepEqual(s.log, []); assert.equal(s.follow, false); if (panels) { assert.equal(s.page, 0); assert.equal(s.snap, ''); }
  });
  test(`a finger turns the tab, held half way it waits (${name})`, async () => {
    await tabs(3, { panels }); const lift = await finger(-90, 0, false); await p.waitForTimeout(500);
    let s = await state(); assert.equal(s.on, 0, 'not yet'); assert.ok(s.follow); if (panels) assert.ok(s.page > .4 && s.page < 1, String(s.page));
    await lift(); await p.waitForTimeout(700); s = await state(); assert.equal(s.on, 1); assert.deepEqual(s.log, [1]); assert.equal(s.follow, false); if (panels) { assert.equal(s.page, 1); assert.equal(s.snap, ''); }
    await finger(100, 0); await p.waitForTimeout(700); assert.equal((await state()).on, 0);
  });
}
test('a page busy with the chosen tab gets the coasting late and in one piece: still one tab', async () => {
  await tabs(5); await p.evaluate(() => document.getElementById('l').addEventListener('click', () => { const t = performance.now(); while (performance.now() - t < 150); }));
  await wheel(coast);
  await p.waitForTimeout(700); const s = await state(); assert.equal(s.on, 1); assert.deepEqual(s.log, [1]);
});
/* [dx, dy] as a trackpad sends them: the speed rises and falls step by step, and the fingers are never quite level */
const trackpad = async ds => { await p.mouse.move(40, 82); const sent = []; for (const [x, y] of ds) { if (x || y) sent.push(p.mouse.wheel(x, y)); await new Promise(r => setTimeout(r, 14)); } await Promise.all(sent); };
const level = ds => ds.map(d => [d, 0]), slope = [1, 2, 5, 9, 14, 20, 26, 31, 34, 33, 30, 27, 24, 22, 20, 18, 16, 14, 13, 12, 10, 9, 8, 7, 6, 6, 5];
for (const [name, pause] of [['at once', 0], ['after 100 ms', 7], ['after 300 ms', 21]]) test(`the next swipe ${name} turns the next tab, however softly it begins`, async () => {
  await tabs(4); await trackpad(level([...slope, ...Array(pause).fill(0), ...slope, ...Array(pause).fill(0), ...slope])); await p.waitForTimeout(600);
  const s = await state(); assert.equal(s.on, 3, JSON.stringify(s.log)); assert.deepEqual(s.log, [1, 2, 3]);
});
test('a fast flick turns one tab', async () => {
  await tabs(5); await trackpad(level([3, 20, 70, 130, 170, 160, 140, 120, 105, 92, 80, 70, 61, 53, 46, 40, 35, 31, 27, 23, 20, 17, 15, 13, 11, 9, 8, 7, 6, 5, 4, 3, 3, 2, 2, 1, 1])); await p.waitForTimeout(600); assert.deepEqual((await state()).log, [1]);
});
test('a long even drag goes on from tab to tab', async () => {
  await tabs(4); await trackpad(level(Array(60).fill(8))); await p.waitForTimeout(600); const s = await state(); assert.ok(s.on >= 2, String(s.on));
});
test('a swipe over the tabs moves nothing else: not the page, not the panels the tabs lie in', async () => {
  await p.evaluate(() => { document.body.innerHTML = '<div><div role="tablist" id="o"><button role="tab">A</button><button role="tab" aria-selected="true">B</button><button role="tab">C</button></div><div role="tabpanel">A</div><div role="tabpanel"><div role="tablist" id="l"><button role="tab" aria-selected="true">Dark</button><button role="tab">Light</button><button role="tab">Classic</button></div><div style="height:2000px"></div></div><div role="tabpanel">C</div></div>'; Glass.init(document); window.log = []; scrollTo(0, 0); });
  await p.waitForTimeout(300); const box = await p.locator('#l').boundingBox(), at = () => p.evaluate(() => [[...document.querySelectorAll('#l > *')].findIndex(t => t.getAttribute('aria-selected') === 'true'), document.querySelector('.g-tabtrack').scrollLeft / innerWidth, scrollY]), page = (await at())[1];
  const swipe = async (ds, n) => { await p.mouse.move(box.x + 40, box.y + 20 + n); const sent = []; for (const [x, y] of ds) { sent.push(p.mouse.wheel(x, y)); await new Promise(r => setTimeout(r, 14)); } await Promise.all(sent); await p.waitForTimeout(700); };
  await swipe([[0, 1], ...slope.map((d, i) => [d, i % 3]), [3, 3], [2, 3], [2, 2], [1, 2], [1, 1], [0, 1]], 0); let r = await at(); assert.deepEqual(r.slice(0, 2), [1, page]); assert.ok(r[2] <= 1, 'the tail leans down: ' + r[2]); await p.evaluate(() => scrollTo(0, 0));
  await swipe(level(slope), 1); assert.deepEqual(await at(), [2, page, 0]);
  await swipe(level(slope), 2); assert.deepEqual(await at(), [2, page, 0], 'past the last tab');
  await swipe([[0, 20], [0, 40], [0, 30]], 3); assert.ok((await at())[2] > 20, 'up and down is the page\'s');
});
test('up and down over the tabs is the page\'s', async () => {
  await tabs(3); await finger(-10, -70); await p.waitForTimeout(400); let s = await state(); assert.equal(s.on, 0); assert.ok(s.y > 20, String(s.y));
});
test('tabs wider than their box scroll themselves', async () => {
  await tabs(9, { text: 'A long name' }); await wheel(coast); await p.waitForTimeout(400); const s = await state(); assert.equal(s.on, 0); assert.ok(s.left > 50); assert.deepEqual(s.log, []);
});
test('data-g-no-swipe: on the tablist no swipe, on a tab not past it', async () => {
  await tabs(3, { list: 'data-g-no-swipe' }); await wheel(coast); await p.waitForTimeout(400); assert.equal((await state()).on, 0);
  await tabs(3, { on: 1, last: 'data-g-no-swipe' }); await wheel(coast); await p.waitForTimeout(400); assert.equal((await state()).on, 1);
});
