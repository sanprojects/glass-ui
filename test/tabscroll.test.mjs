// A tablist wider than its box scrolls sideways: the wheel turns it, the chosen tab is brought into view, the edges say where more tabs are;
// the timeline keeps time left of the rule on a narrow box.
//   node --test test/tabscroll.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { demo } from './demo.mjs';

let browser, page;
before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  page = await demo(browser, { width: 1280, height: 900 }, ['timeline']);
  /* a smooth scroll is over: it has begun (or had 20 frames to), and ten frames show the same place */
  await page.evaluate(() => { window.__scrolled = async l => {
    const from = l.scrollLeft; let last = from, same = 0, moved = false;
    for (let i = 0; i < 400 && same < (moved ? 10 : 20); i++) { await new Promise(r => requestAnimationFrame(r)); if (l.scrollLeft !== last) { moved = true; same = 0; last = l.scrollLeft; } else same++; }
  }; });
  await page.evaluate(() => {
    const box = document.createElement('div'); box.className = 'g-root'; box.style.cssText = 'width:240px;position:fixed;top:0;left:0;z-index:9';
    box.innerHTML = '<div role="tablist" data-no-scroll id="ts">' + Array.from({ length: 8 }, (_, i) => `<button role="tab">Workout number ${i}</button>`).join('') + '</div>';
    document.body.append(box); Glass.init(document);
  });
});
after(async () => { await browser.close(); });

test('a long tablist scrolls, the wheel moves it, edges are marked', async () => {
  const r = await page.evaluate(async () => {
    const l = document.getElementById('ts'), w = () => new Promise(r => setTimeout(r, 120));
    await w(); const a = { sw: l.scrollWidth, cw: l.clientWidth, edge0: l.getAttribute('data-g-edge') };
    l.dispatchEvent(new WheelEvent('wheel', { deltaY: 90, bubbles: true, cancelable: true })); await window.__scrolled(l); await w();
    return { ...a, x: l.scrollLeft, edge1: l.getAttribute('data-g-edge') };
  });
  assert.ok(r.sw > r.cw, JSON.stringify(r)); assert.equal(r.edge0, 'end'); assert.ok(r.x > 0); assert.equal(r.edge1, 'both');
});

test('choosing a tab brings it into view', async () => {
  const r = await page.evaluate(async () => {
    const l = document.getElementById('ts'), t = l.children[7]; t.click(); await window.__scrolled(l);
    const a = l.getBoundingClientRect(), b = t.getBoundingClientRect(); return { l: a.left, r: a.right, tl: b.left, tr: b.right };
  });
  assert.ok(r.tl >= r.l - 1 && r.tr <= r.r + 1, JSON.stringify(r));
});

test('timeline on a narrow box: time left of the rule, text right of it', async () => {
  const r = await page.evaluate(() => {
    const wrap = document.querySelector('#timeline .tl-wrap'); wrap.style.width = '320px';
    const li = wrap.querySelector('.tl > li'), t = li.querySelector('time').getBoundingClientRect(), c = li.querySelector('div').getBoundingClientRect(), m = li.querySelector('i').getBoundingClientRect();
    return { tr: t.right, ml: m.left, cl: c.left, mr: m.right };
  });
  assert.ok(r.tr <= r.ml && r.cl >= r.mr, JSON.stringify(r));
});

test('tabs replaced and a panel added later: Glass.init maps them, a tab click scrolls the track', async () => {
  const r = await page.evaluate(async () => {
    const w = ms => new Promise(r => setTimeout(r, ms)), box = document.createElement('div'); box.className = 'g-root'; box.style.cssText = 'width:300px;position:fixed;top:300px;left:0;z-index:9';
    const mk = n => Array.from({ length: n }, (_, i) => `<span role="tab" tabindex="0">T${i}</span>`).join('');
    box.innerHTML = `<div role="tablist" id="rt">${mk(2)}</div>` + [0, 1].map(i => `<div role="tabpanel">P${i}</div>`).join('');
    document.body.append(box); Glass.init(box); await w(300);
    const l = box.querySelector('#rt'), track = box.querySelector('.g-tabtrack');
    l.innerHTML = mk(3); const p = document.createElement('div'); p.setAttribute('role', 'tabpanel'); p.textContent = 'P2'; track.appendChild(p);   // the site rebuilds its strip and adds a panel
    Glass.init(box); await w(100);
    const out = [];
    for (const i of [2, 0, 1]) { l.children[i].click(); await window.__scrolled(track); out.push([i, Math.round(track.scrollLeft / track.clientWidth)]); }
    return out;
  });
  assert.deepEqual(r, [[2, 2], [0, 0], [1, 1]], JSON.stringify(r));
});

test('a swipe over a box that scrolls inside a panel turns the tab, unless the box is data-g-no-swipe', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await context.newPage(), cdp = await context.newCDPSession(p);
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width"><body class="g-root" style="margin:0"></body>');
  await p.addStyleTag({ path: new URL('../glass-ui.css', import.meta.url).pathname }); await p.addScriptTag({ path: new URL('../glass-ui.js', import.meta.url).pathname });
  const swipe = async () => {
    const at = x => [{ x, y: 400 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(350) });
    for (let x = 330; x >= 50; x -= 20) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x) }); await p.waitForTimeout(16); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await p.waitForTimeout(900);
    return p.evaluate(() => [...document.querySelectorAll('[role="tab"]')].findIndex(t => t.getAttribute('aria-selected') === 'true'));
  };
  const show = (attr, width) => p.evaluate(([attr, width]) => {
    document.body.innerHTML = '<div><div role="tablist"><button role="tab">A</button><button role="tab">B</button></div>'
      + `<div role="tabpanel"><div id="box" ${attr}><div style="height:3000px;width:${width}">A</div></div></div><div role="tabpanel">B</div></div>`;
    const s = document.getElementById('sty') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'sty' }));
    s.textContent = '#box { height: 600px; overflow: auto; overscroll-behavior: contain; }'; Glass.init(document);
    return getComputedStyle(document.getElementById('box')).overscrollBehaviorY;
  }, [attr, width]);
  assert.equal(await show('', '100%'), 'contain', 'the vertical axis is the page\'s'); await p.waitForTimeout(300);
  assert.equal(await swipe(), 1, 'nothing to scroll sideways: the first swipe turns the tab');
  await show('', '700px'); await p.waitForTimeout(300);
  assert.equal(await swipe(), 0, 'a wide box scrolls itself first'); let i = 0; for (let n = 0; n < 3 && !i; n++) i = await swipe();
  assert.equal(i, 1, 'from its end the swipe turns the tab');
  await show('data-g-no-swipe', '100%'); await p.waitForTimeout(300);
  assert.equal(await swipe(), 0, 'data-g-no-swipe keeps the swipe');
  await context.close();
});

test('a panel is drawn while a swipe brings it in, as after a click; it goes off again when it has left', async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), p = await context.newPage(), cdp = await context.newCDPSession(p);
  await p.setContent('<!doctype html><meta name="viewport" content="width=device-width"><body class="g-root" style="margin:0"><div><div role="tablist"><button role="tab">A</button><button role="tab">B</button><button role="tab">C</button></div>'
    + ['A', 'B', 'C'].map(x => `<div role="tabpanel"><div style="height:700px">${x}</div></div>`).join('') + '</div></body>');
  await p.addStyleTag({ path: new URL('../glass-ui.css', import.meta.url).pathname }); await p.addScriptTag({ path: new URL('../glass-ui.js', import.meta.url).pathname });
  await p.evaluate(() => { Glass.init(document); window.peeks = []; document.addEventListener('g:tabpeek', e => peeks.push(e.detail.index)); });
  const off = () => p.evaluate(() => [...document.querySelectorAll('[role="tabpanel"]')].map(x => x.hasAttribute('data-g-off')));
  const touch = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y: 400 }] });
  await p.waitForFunction(() => document.querySelectorAll('[role="tabpanel"][data-g-off]').length === 2);
  await touch('touchStart', 350); for (let x = 340; x >= 250; x -= 10) { await touch('touchMove', x); await p.waitForTimeout(16); }
  assert.ok(await p.evaluate(() => document.querySelector('.g-tabtrack').scrollLeft) > 20, 'the finger drags the track');
  assert.deepEqual(await off(), [false, false, true], 'the next panel is drawn, the far one is not');
  await p.waitForTimeout(900); assert.deepEqual(await off(), [false, false, true], 'held half way it stays drawn');
  assert.deepEqual(await p.evaluate(() => peeks), [1], 'the page is told once');
  for (let x = 240; x >= 60; x -= 20) { await touch('touchMove', x); await p.waitForTimeout(16); } await touch('touchEnd');
  await p.waitForFunction(() => document.querySelectorAll('[role="tab"]')[1].getAttribute('aria-selected') === 'true');
  await p.waitForFunction(() => document.querySelectorAll('[role="tabpanel"][data-g-off]').length === 2); assert.deepEqual(await off(), [true, false, true]);
  await context.close();
});
