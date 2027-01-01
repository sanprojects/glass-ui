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
/* a whole gesture of a trackpad or of a finger, the way the browser gets one: mouse.wheel sends events that never end, and the snap comes at the end */
const swipe = async (dx, o = {}) => { await cdp.send('Input.synthesizeScrollGesture', { x: o.x || 200, y: o.y || 82, xDistance: -dx, yDistance: -(o.dy || 0), speed: o.speed || 900, gestureSourceType: o.by || 'mouse', preventFling: o.by !== 'touch' || !!o.slow }); if (o.wait !== 0) await p.waitForTimeout(o.wait || 700); };
const finger = async dx => {
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y: 82 }] }), x0 = dx < 0 ? 330 : 60;
  await touch('touchStart', x0); for (let i = 1; i <= 12; i++) { await touch('touchMove', x0 + dx * i / 12); await p.waitForTimeout(16); } return () => touch('touchEnd');
};
for (const panels of [false, true]) for (const by of ['mouse', 'touch']) {
  const name = `${by}, ${panels ? 'with' : 'without'} panels`;
  test(`a swipe turns one tab and clicks it once (${name})`, async () => {
    await tabs(4, { panels }); await swipe(250, { by }); let s = await state();
    assert.equal(s.on, 1); assert.deepEqual(s.log, [1]); assert.equal(s.follow, false); if (panels) { assert.equal(s.page, 1); assert.equal(s.snap, ''); }
    await swipe(250, { by }); await swipe(250, { by }); await swipe(250, { by }); s = await state(); assert.equal(s.on, 3, 'the last tab stays'); assert.deepEqual(s.log, [1, 2, 3]);
    await swipe(-250, { by }); s = await state(); assert.equal(s.on, 2); if (panels) assert.equal(s.page, 2);
  });
  test(`a small swipe goes back to its tab (${name})`, async () => {
    await tabs(3, { panels }); await swipe(60, { by, speed: 200, slow: true }); const s = await state(); assert.equal(s.on, 0); assert.deepEqual(s.log, []); assert.equal(s.follow, false); if (panels) { assert.equal(s.page, 0); assert.equal(s.snap, ''); }
  });
}
test('a swipe over the tabs moves as the same swipe over the panels does', async () => {
  const run = async y => {
    await tabs(3, { panels: true });
    await p.evaluate(() => { const t = document.querySelector('.g-tabtrack'); const way = window.way = []; (function f() { way.push(t.scrollLeft); if (way.length < 600) requestAnimationFrame(f); })(); });
    await swipe(250, { y, wait: 1200 }); const way = await p.evaluate(() => window.way), a = way.findIndex(x => x > 2); return way.slice(a, a + 60);
  };
  const strip = await run(82), page = await run(250); const off = Math.max(...strip.map((x, i) => Math.min(...[-3, -2, -1, 0, 1, 2, 3].map(d => Math.abs(x - (page[i + d] ?? page[i]))))));
  assert.equal(strip.at(-1), 390); assert.equal(page.at(-1), 390); assert.ok(off < 25, `${Math.round(off)} px apart\n${strip.map(Math.round)}\n${page.map(Math.round)}`);
});
test('a finger held half way: the pill waits, nothing is chosen yet', async () => {
  for (const panels of [false, true]) {
    await tabs(3, { panels }); const lift = await finger(-250); await p.waitForTimeout(500); let s = await state(); assert.equal(s.on, 0); assert.ok(s.follow); if (panels) assert.ok(s.page > .4 && s.page < 1, String(s.page));
    await lift(); await p.waitForTimeout(700); s = await state(); assert.equal(s.on, 1); assert.deepEqual(s.log, [1]); assert.equal(s.follow, false);
  }
});
test('a tab chosen by a click, by a script or by the panels: the next swipe starts from it', async () => {
  await tabs(4); await p.click('#l > :nth-child(3)'); await swipe(-250); assert.deepEqual((await state()).log, [2, 1]);
  await p.evaluate(() => [...document.getElementById('l').children].forEach((t, i) => t.setAttribute('aria-selected', i === 2))); await p.waitForTimeout(50); await swipe(250); assert.deepEqual((await state()).log, [2, 1, 3]);
  await tabs(4, { panels: true }); await swipe(250, { y: 250 }); assert.equal((await state()).on, 1); await swipe(250); assert.equal((await state()).on, 2);
});
test('a click while the swipe is still going wins', async () => {
  await tabs(4); const lift = await finger(-200); await p.evaluate(() => document.getElementById('l').children[3].click()); await lift(); await p.waitForTimeout(700); const s = await state(); assert.equal(s.on, 3); assert.deepEqual(s.log, [3]); assert.equal(s.follow, false);
});
test('a refresh that marks the same tab again does not break the swipe off', async () => {
  await tabs(3); const lift = await finger(-250); await p.evaluate(async () => { const t = document.getElementById('l').children[0]; t.removeAttribute('aria-selected'); await 0; t.setAttribute('aria-selected', 'true'); }); assert.ok((await state()).follow);
  await lift(); await p.waitForTimeout(700); assert.deepEqual((await state()).log, [1]);
});
test('the pill does not twitch when the swipe lets it go, and the strip has no rubber band', async () => {
  for (const panels of [false, true]) {
    await tabs(3, { panels, list: 'data-block' }); await p.evaluate(() => { const l = document.getElementById('l'); l.style.width = '100.3px'; l.style.width = ''; l.parentNode.style.width = '371.3px';
      const pills = window.pills = []; let n = 0; (function f() { const c = getComputedStyle(l, '::after'); pills.push([l.hasAttribute('data-g-follow'), parseFloat(c.left), parseFloat(c.width), l.getBoundingClientRect().left]); if (++n < 400) requestAnimationFrame(f); })(); });
    await swipe(300, { wait: 1200 }); assert.equal((await state()).on, 1); const all = await p.evaluate(() => window.pills), i = all.findLastIndex(x => x[0]), end = all.slice(i);
    for (const k of [1, 2]) { const v = end.map(x => x[k]); assert.ok(Math.max(...v) - Math.min(...v) < .1, `${k === 1 ? 'left' : 'width'} ${Math.min(...v)} to ${Math.max(...v)}`); }
    assert.deepEqual([...new Set(all.map(x => x[3]))].length, 1, 'the strip stands still'); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.g-tabswipe')).overscrollBehaviorX), 'none');
  }
});
test('the pill keeps its shape when the page measures itself in the click (a theme switch does)', async () => {
  for (const panels of [false, true]) for (const [on, dx] of [[1, 300], [1, -300], [0, 300]]) {
    await tabs(3, { panels, on, list: 'data-block' }); await p.evaluate(() => { const l = document.getElementById('l'); l.addEventListener('click', () => getComputedStyle(l, '::after').width, true); l.addEventListener('g:tabchange', () => getComputedStyle(l, '::after').width);
      const pills = window.pills = []; let n = 0; (function f() { const c = getComputedStyle(l, '::after'); pills.push([parseFloat(c.left), parseFloat(c.width)]); if (++n < 400) requestAnimationFrame(f); })(); });
    await swipe(dx, { wait: 1000 }); assert.equal((await state()).on, on + Math.sign(dx)); const all = await p.evaluate(() => window.pills), w = all.map(x => x[1]), left = all.map(x => x[0] * Math.sign(dx));
    assert.ok(Math.max(...w) - Math.min(...w) < 1, `width ${Math.min(...w)} to ${Math.max(...w)}`); assert.ok(left.every((x, i) => !i || x >= left[i - 1] - .1), 'never back');
  }
});
test('another width chooses nothing', async () => {
  await tabs(4, { on: 2 }); await p.setViewportSize({ width: 300, height: 844 }); await p.waitForTimeout(400); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400); const s = await state(); assert.equal(s.on, 2); assert.deepEqual(s.log, []);
  await swipe(250); assert.deepEqual((await state()).log, [3]);
});
test('a swipe over tabs inside a panel moves neither that panel nor the page', async () => {
  await p.evaluate(() => { document.body.innerHTML = '<div><div role="tablist" id="o"><button role="tab">A</button><button role="tab" aria-selected="true">B</button><button role="tab">C</button></div><div role="tabpanel">A</div><div role="tabpanel"><div role="tablist" id="l"><button role="tab" aria-selected="true">Dark</button><button role="tab">Light</button><button role="tab">Classic</button></div><div style="height:2000px"></div></div><div role="tabpanel">C</div></div>'; Glass.init(document); window.log = []; scrollTo(0, 0); });
  await p.waitForTimeout(300); const box = await p.locator('#l').boundingBox(), y = Math.round(box.y + 20), at = () => p.evaluate(() => [[...document.querySelectorAll('#l > *')].findIndex(t => t.getAttribute('aria-selected') === 'true'), document.querySelector('.g-tabtrack').scrollLeft, scrollY]), page = (await at())[1];
  for (const on of [1, 2, 2]) { await swipe(250, { y }); assert.deepEqual(await at(), [on, page, 0]); }
});
test('up and down over the tabs is the page\'s', async () => { for (const by of ['mouse', 'touch']) { await tabs(3); await swipe(0, { dy: 40, by }); const s = await state(); assert.ok(s.y > 20, String(s.y)); assert.equal(s.on, 0); } });
test('tabs wider than their box scroll themselves', async () => { await tabs(12, { text: 'A long tab' }); await swipe(250); const s = await state(); assert.ok(s.left > 200, String(s.left)); assert.equal(s.on, 0); assert.deepEqual(s.log, []); });
test('data-g-no-swipe: on the tablist no swipe, on a tab no stop at it', async () => {
  await tabs(3, { list: 'data-g-no-swipe' }); await swipe(250); assert.equal((await state()).on, 0);
  await tabs(3, { last: 'data-g-no-swipe' }); for (let i = 0; i < 3; i++) await swipe(250); const s = await state(); assert.equal(s.on, 1); assert.deepEqual(s.log, [1]);
});
test('tabs taken out of the page or hidden leave no gap', async () => {
  await tabs(3); assert.deepEqual(await p.evaluate(() => { const b = document.querySelector('.g-tabswipe'), l = b.firstChild, r = [b.offsetHeight > 0]; l.hidden = true; r.push(b.offsetHeight); l.hidden = false; l.remove(); r.push(b.offsetHeight); return r; }), [true, 0, 0]);
});
