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
