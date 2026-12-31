// Minimal browser tests: node --test test/smoke.test.mjs   (needs: npm i && npx playwright install chromium)
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { demo } from './demo.mjs';

let browser, page; const errors = [];

before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  page = await demo(browser, { width: 1300, height: 900 }, [], e => errors.push(e.message));   // the tests make their own boxes; one about a part of the demo opens its section
  await page.evaluate(() => Glass.init(document));   // build select / pager / more parts right away
});
// The morph's step of motion is kept for the tab and goes down when a browser draws under 30 frames a second: this page is one tab for
// all the tests, so a slow stretch of one must not turn the motion off for the next. Each test starts at the full motion.
beforeEach(async () => { await page.evaluate(() => Glass.morph.motion(0)); });
after(async () => { await browser.close(); });

const section = async (t, id) => { const p = await demo(browser, { width: 1300, height: 900 }, [id], e => errors.push(e.message)); t.after(() => p.close()); await p.evaluate(() => Glass.init(document)); return p; };

test('the page runs without script errors', () => { assert.deepEqual(errors, []); });

test('dialog opens from a button, closes on Escape and on a backdrop click', async t => {
  const page = await section(t, 'overlays');
  const open = 'button[command="show-modal"][commandfor="dlg"]';
  await page.locator(open).scrollIntoViewIfNeeded();
  await page.click(open);
  assert.equal(await page.evaluate(() => document.getElementById('dlg').open), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.getElementById('dlg').open), false);
  await page.click(open); await page.mouse.click(4, 4);
  assert.equal(await page.evaluate(() => document.getElementById('dlg').open), false);
});

test('tabs: arrow keys move the selection', async t => {
  const page = await section(t, 'navigation');
  const tabs = page.locator('[data-tabs-demo] [role="tablist"] > *');
  await tabs.nth(0).scrollIntoViewIfNeeded(); await tabs.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await tabs.nth(1).getAttribute('aria-selected'), 'true');
  assert.equal(await tabs.nth(0).getAttribute('aria-selected'), 'false');
});

test('tabs: a tab with a tooltip, clicked under the pointer, keeps --g-tab with the tip name (the pill follows it)', async () => {
  const r = await page.evaluate(async () => {
    const tick = ms => new Promise(res => setTimeout(res, ms));
    const box = document.createElement('div'); box.className = 'g-root'; document.body.appendChild(box);
    box.innerHTML = '<div role="tablist"><button aria-selected="true" title="One">One</button><button aria-selected="false" title="Two">Two</button></div>';
    const [a, b] = box.querySelectorAll('button');
    b.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); await tick(30);   // the tip is up on the tab that is not selected: its name is --g-tip alone
    a.setAttribute('aria-selected', 'false'); b.setAttribute('aria-selected', 'true'); await tick(30);   // the click moves the selection under the pointer
    const names = getComputedStyle(b).anchorName; box.remove();
    return names;
  });
  assert.ok(r.includes('--g-tab') && r.includes('--g-tip'), r);
});

test('select: opens as a listbox and picks an option', async t => {
  const page = await section(t, 'forms');
  const trigger = page.locator('#s-role + .g-select, .g-select').first().locator('.g-select__trigger');
  await trigger.scrollIntoViewIfNeeded(); await trigger.click();
  const opt = page.locator('[role="listbox"]:popover-open [role="option"]').filter({ hasText: 'Designer' }).first();
  await opt.click();
  assert.equal(await page.evaluate(() => document.getElementById('s-role').value), 'Designer');
});

test('select: the markup of an option (a dimmed count at the right end) goes into the list and the trigger, and follows a script that changes it', async () => {
  const r = await page.evaluate(async () => {
    const tick = () => new Promise(res => setTimeout(res, 0));
    const box = document.createElement('div'); box.className = 'g-root'; document.body.appendChild(box);
    const sel = document.createElement('select'); sel.setAttribute('data-g-select', ''); box.appendChild(sel);
    [['u', 'Users', 3], ['b', 'Bots', 5]].forEach(([v, t, n]) => { const o = new Option('', v), s = document.createElement('small'); s.textContent = n; o.append(t + ' ', s); sel.appendChild(o); });   /* by script: an older parser drops tags in an <option> */
    Glass.init(box);
    const value = box.querySelector('.g-select__value'), first = value.innerHTML;
    const dimmed = getComputedStyle(value.querySelector('small')).color !== getComputedStyle(value).color;
    sel.options[0].querySelector('small').textContent = '4'; await tick();
    const closed = value.innerHTML;
    const trigger = box.querySelector('.g-select__trigger'), lb = document.getElementById(trigger.getAttribute('aria-controls'));   /* the open list is a popover */
    trigger.click(); await tick();
    const list = [...lb.querySelectorAll('[role="option"]')].map(d => d.innerHTML);
    sel.options[1].querySelector('small').textContent = '6'; await tick();
    const open = [...lb.querySelectorAll('[role="option"]')].map(d => d.innerHTML);
    const column = new Set([...lb.querySelectorAll('[role="option"] > small')].map(s => Math.round(s.getBoundingClientRect().right))).size === 1;   /* the counts at one right edge, the checked row too */
    const vs = value.querySelector('small'), end = Math.abs(vs.getBoundingClientRect().right - value.getBoundingClientRect().right) < 1;   /* in the trigger at the right end */
    trigger.click();
    box.remove();
    return { first, dimmed, closed, list, open, column, end };
  });
  const u = n => `<span class="g-select__text">Users </span><small>${n}</small>`, b = n => `<span class="g-select__text">Bots </span><small>${n}</small>`;
  assert.deepEqual(r, { first: u(3), dimmed: true, closed: u(4), list: [u(4), b(5)], open: [u(4), b(6)], column: true, end: true });
});

test('table: rows select, Clear empties the selection', async t => {
  const page = await section(t, 'data');
  const table = page.locator('table[data-g-selectable]').first();
  await table.scrollIntoViewIfNeeded();
  const rows = table.locator('tbody tr'); await rows.nth(0).click();
  assert.ok((await table.locator('tbody tr[aria-selected="true"]').count()) >= 1);
  await table.locator('[data-g-clear]').click();
  assert.equal(await table.locator('tbody tr[aria-selected="true"]').count(), 0);
});

test('grid: columns are equal and every gap is --g-gap', async t => {
  const page = await section(t, 'layout');
  // the grid of the Grid section (the icon list above is a [data-grid] too, with a gap of its own); auto-fit collapses the empty tracks to 0px, the rest differ only by subpixel rounding
  const r = await page.evaluate(() => { const h = [...document.querySelectorAll('.sec__head h3')].find(e => e.textContent.trim() === 'Grid');
    const g = h.closest('.sec__head').nextElementSibling.querySelector('[data-grid]'), c = getComputedStyle(g);
    const w = c.gridTemplateColumns.split(' ').map(parseFloat).filter(v => v > 0);
    return { cols: w.length, spread: Math.max(...w) - Math.min(...w), gap: c.columnGap + ' ' + c.rowGap }; });
  assert.ok(r.cols > 1, 'columns: ' + r.cols); assert.ok(r.spread < 1, 'columns differ by ' + r.spread + 'px'); assert.equal(r.gap, '16px 16px');
});

test('grid: a card on a phone is wide enough for its words, a grid of buttons inside it keeps its small cells', async t => {
  const page = await section(t, 'layout'); await page.setViewportSize({ width: 390, height: 800 });
  const r = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#layout [data-grid]')].filter(g => g.querySelector(':scope > article, :scope > a > article')), cut = [];
    for (const g of cards) { const w = document.createTreeWalker(g, NodeFilter.SHOW_TEXT); while (w.nextNode()) for (const m of w.currentNode.data.matchAll(/[\p{L}\d]{2,}/gu)) {
      const q = document.createRange(); q.setStart(w.currentNode, m.index); q.setEnd(w.currentNode, m.index + m[0].length); if (new Set([...q.getClientRects()].map(b => Math.round(b.top))).size > 1) cut.push(m[0]); } }
    const box = document.createElement('div'); box.setAttribute('data-grid', ''); box.innerHTML = '<div data-grid>' + '<i>x</i>'.repeat(4) + '</div>'; cards[0].querySelector('article').append(box.firstChild);
    const inner = cards[0].querySelector('article [data-grid]'), n = getComputedStyle(inner).gridTemplateColumns.split(' ').filter(x => parseFloat(x) > 0).length; inner.remove();
    return { grids: cards.length, cut, n };
  });
  assert.equal(r.grids, 3); assert.deepEqual(r.cut, [], 'words broken into letters'); assert.equal(r.n, 4, 'columns of the grid inside a card');
});

test('morph: a row that stays is the same node, a gone one slides out, a new one slides in, a number turns', async () => {
  const r = await page.evaluate(async () => {
    const box = document.createElement('div'); box.innerHTML = '<p><b>199</b> words</p><ol class="g-list"><li data-key="a">a</li><li data-key="b">b</li></ol>'; box.style.cssText = 'position:fixed;top:8px;left:8px;z-index:9999'; document.body.appendChild(box);   // in the viewport: only what is on the screen is animated
    const a = box.querySelector('[data-key=a]'), out = {};
    let leaving = 0; const seen = new MutationObserver(() => { leaving = Math.max(leaving, box.querySelectorAll('li.g-morph-ghost').length); }); seen.observe(box, { childList: true, subtree: true });   // the gone row fades out where it stood; it is gone at 40% of its run, so it is counted as it comes, not at the end
    const p = Glass.morph(box, '<p><b>203</b> words</p><ol class="g-list"><li data-key="a">a</li><li data-key="c">c</li></ol>');
    await p; seen.disconnect(); out.leaving = leaving;
    await new Promise(r => setTimeout(r, 40));
    out.keys = [...box.querySelectorAll('li:not(.g-morph-ghost)')].map(l => l.dataset.key).join(); out.same = box.querySelector('[data-key=a]') === a;
    out.entering = box.querySelector('[data-key=c]').classList.contains('g-morph-enter'); out.reel = box.querySelectorAll('.g-reel__strip').length;
    await new Promise(r => setTimeout(r, 900)); out.plain = box.querySelector('b').textContent; out.ghosts = box.querySelectorAll('.g-morph-ghost').length; box.remove();
    return out;
  });
  assert.deepEqual(r, { leaving: 1, keys: 'a,c', same: true, entering: true, reel: 3, plain: '203', ghosts: 0 });
});

test('morph: a list row with other words is another row (it comes in, nothing lights up), a row whose number changed is the same row', async () => {
  const r = await page.evaluate(async () => {
    const box = document.createElement('div'); box.innerHTML = '<ol class="g-list"><li><a href="#x">кот</a></li><li>онлайн <b>5</b></li></ol>'; box.style.cssText = 'position:fixed;top:8px;left:8px;z-index:9999'; document.body.appendChild(box);
    const counter = box.querySelectorAll('li')[1];
    await Glass.morph(box, '<ol class="g-list"><li><a href="#y">дом</a></li><li>онлайн <b>7</b></li></ol>');
    const li = box.querySelectorAll('li:not(.g-morph-ghost)');
    const out = { words: box.querySelectorAll('.g-morph-word').length, entering: li[0].classList.contains('g-morph-enter'), counter: li[1] === counter, reel: box.querySelectorAll('.g-reel__strip').length };
    box.remove();
    return out;
  });
  assert.deepEqual(r, { words: 0, entering: true, counter: true, reel: 1 });
});

test('busy: a form with no card around it waits on itself, and stops waiting when its submit is handled with no request', async () => {
  const r = await page.evaluate(async () => {
    const f = document.createElement('form'); f.className = 'g-input-wrap'; f.innerHTML = '<input name="q">'; f.onsubmit = () => false; document.body.appendChild(f);
    f.requestSubmit();
    const during = f.hasAttribute('aria-busy');   // it waits at once; its line shows only after --g-busy-box-delay
    await new Promise(r => setTimeout(r, 100));
    const out = { during, after: f.hasAttribute('data-g-busy') || f.hasAttribute('aria-busy') || !!f.querySelector('.g-busy-bar') };
    f.remove();
    return out;
  });
  assert.deepEqual(r, { during: true, after: false });
});

/* Glass.busy(box, true) the moment the content is asked for, false when it is all there: the kit waits --g-busy-box-delay before the line shows and fades it out */
const busyBox = (id, top) => { const b = document.createElement('div'); b.id = id; b.textContent = 'old content'; b.style.cssText = `position: fixed; left: 10px; top: ${top}px; width: 300px; height: 60px;`; document.body.appendChild(b); return b; };

test('busy: a quick answer shows nothing, a slow one gets the line after the delay, and it fades out', async () => {
  const r = await page.evaluate(async busyBox_ => {
    const busyBox = eval(busyBox_), seen = b => ({ wait: b.getAttribute('aria-busy'), line: b.hasAttribute('data-g-busy'), bar: !!b.querySelector(':scope > .g-busy-bar'), out: b.hasAttribute('data-g-busy-out') });
    const sleep = ms => new Promise(r => setTimeout(r, ms)), out = {};
    const q = busyBox('busy-q', 10);
    Glass.busy(q, true); await sleep(100); Glass.busy(q, false); await sleep(400);
    out.quick = seen(q);
    const s = busyBox('busy-s', 100);
    Glass.busy(s, true); out.asked = seen(s);
    await sleep(400); out.slow = seen(s);
    await sleep(500); Glass.busy(s, false); out.done = seen(s);   // its fade-in is over
    await sleep(150); const o = +getComputedStyle(s.querySelector('.g-busy-bar')).opacity; out.fading = o > 0 && o < 1;
    await sleep(600); out.gone = seen(s);
    q.remove(); s.remove();
    return out;
  }, busyBox.toString());
  assert.deepEqual(r, {
    quick: { wait: null, line: false, bar: false, out: false },
    asked: { wait: 'true', line: false, bar: false, out: false },
    slow: { wait: 'true', line: true, bar: true, out: false },
    done: { wait: null, line: false, bar: true, out: true },
    fading: true,
    gone: { wait: null, line: false, bar: false, out: false },
  });
});

test('busy: a wait in steps is one line - the next box where the line is goes on with it, with no new delay', async () => {
  const r = await page.evaluate(async busyBox_ => {
    const busyBox = eval(busyBox_), seen = b => ({ line: b.hasAttribute('data-g-busy'), bar: !!b.querySelector(':scope > .g-busy-bar') });
    const sleep = ms => new Promise(r => setTimeout(r, ms)), out = {};
    // shown, then the next step: the new box has the line at once, the old one gives it up
    const a = busyBox('busy-a', 200);
    Glass.busy(a, true); await sleep(400);
    Glass.busy(a, false); const b = busyBox('busy-b', 210); Glass.busy(b, true);
    out.next = seen(b); out.before = seen(a);
    Glass.busy(b, false); await sleep(700);
    // not shown yet: the next step counts the delay from the first one, not from its own start
    a.remove(); b.remove();
    const c = busyBox('busy-c', 300);
    Glass.busy(c, true); await sleep(200);
    const d = busyBox('busy-d', 310); Glass.busy(d, true); Glass.busy(c, false);
    await sleep(150); out.early = seen(d);
    Glass.busy(d, false); await sleep(700);
    // somewhere else on the page: its own wait
    const e = busyBox('busy-e', 400); Glass.busy(e, true); await sleep(300);
    const f = busyBox('busy-f', 600); Glass.busy(f, true); Glass.busy(e, false);
    out.elsewhere = seen(f);
    Glass.busy(f, false); await sleep(700);
    [c, d, e, f].forEach(x => x.remove());
    return out;
  }, busyBox.toString());
  assert.deepEqual(r, { next: { line: true, bar: true }, before: { line: false, bar: false }, early: { line: true, bar: true }, elsewhere: { line: false, bar: false } });
});

test('busy: Glass.busy(box, promise) waits until the promise settles, and returns it', async () => {
  const r = await page.evaluate(async busyBox_ => {
    const busyBox = eval(busyBox_), sleep = ms => new Promise(r => setTimeout(r, ms));
    const b = busyBox('busy-p', 500);
    let done; const p = new Promise(r => { done = r; });
    const same = Glass.busy(b, p) === p;
    await sleep(400); const during = b.hasAttribute('data-g-busy');
    done(); await p; await sleep(0);
    const after = b.hasAttribute('data-g-busy') || b.hasAttribute('aria-busy');
    const failed = Glass.busy(b, Promise.reject(new Error('x'))).catch(() => 'caught');
    const caught = await failed; await sleep(0);
    const end = b.hasAttribute('aria-busy');
    await sleep(700); b.remove();
    return { same, during, after, caught, end };
  }, busyBox.toString());
  assert.deepEqual(r, { same: true, during: true, after: false, caught: 'caught', end: false });
});

test('morph: a row that fades out is not measured by data-g-fit, the columns take the width of the new words at once', async () => {
  const r = await page.evaluate(async () => {
    const list = words => '<div data-g-fit><ol class="g-list">' + words.map(w => `<li data-key="${w}"><a href="#">${w}</a></li>`).join('') + '</ol></div>';
    const box = document.createElement('div'); box.innerHTML = list(['ab', 'a rather long row of words']); box.style.cssText = 'position:fixed;top:8px;left:8px;width:600px;z-index:9999'; document.body.appendChild(box);
    await new Promise(r => setTimeout(r, 100));
    const width = () => parseFloat(box.querySelector('[data-g-fit]').style.getPropertyValue('--g-text-w'));
    const w0 = width();
    let seen = 0; const obs = new MutationObserver(() => { seen = Math.max(seen, box.querySelectorAll('.g-morph-ghost').length); }); obs.observe(box, { childList: true, subtree: true });   // the gone row is a ghost while it fades; at 40% of its run it is gone, so it is counted as it comes
    await Glass.morph(box, list(['ab', 'cd'])); obs.disconnect();
    const out = { ghosts: seen, narrower: width() < w0 / 2 };
    box.remove();
    return out;
  });
  assert.deepEqual(r, { ghosts: 1, narrower: true });
});

test('morph: the row that goes and the row that comes in at one place start together, the next place a step later, all end together', async () => {
  const r = await page.evaluate(async () => {
    const list = (p, n) => '<ol class="g-list">' + Array.from({ length: n }, (_, i) => `<li data-key="${p}${i}">${p} ${i}</li>`).join('') + '</ol>';
    const box = document.createElement('div'); box.innerHTML = '<p>head</p>' + list('old', 12); box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999'; document.body.appendChild(box);
    await new Promise(r => setTimeout(r, 50));
    await Glass.morph(box, '<p>head<br>two<br>three</p>' + list('new', 12));   // the text above grows: the list, and the rows that go with it, move down
    const timing = e => { const t = e.getAnimations()[0].effect.getTiming(); return { y: Math.round(e.getBoundingClientRect().top), d: t.delay, end: t.delay + t.duration }; };
    const gone = [...box.querySelectorAll('li.g-morph-ghost')].map(timing), came = [...box.querySelectorAll('li.g-morph-enter')].map(timing).sort((a, b) => a.y - b.y);
    const apart = gone.map(g => { const n = came.find(c => Math.abs(c.y - g.y) < 2); return n ? Math.abs(n.d - g.d) : Infinity; });
    const out = { pairs: apart.length, together: Math.max(...apart) <= 2, lowerLater: came.every((c, i) => !i || c.d - came[i - 1].d >= 15), spread: came[came.length - 1].d - came[0].d > 50,
      noBatch: came.filter(c => c.d === came[came.length - 1].d).length < came.length / 2, oneEnd: new Set(came.map(c => Math.round(c.end))).size === 1 };
    box.remove();
    return out;
  });
  assert.deepEqual(r, { pairs: 12, together: true, lowerLater: true, spread: true, noBatch: true, oneEnd: true });
});

test('morph: an update that comes while the box still grows from the last one: the box ends at its real height and gets its overflow back', async () => {
  const r = await page.evaluate(async () => {
    const list = (p, n) => '<ol class="g-list">' + Array.from({ length: n }, (_, i) => `<li data-key="${p}${i}">${p} ${i}</li>`).join('') + '</ol>';
    const box = document.createElement('div'); box.innerHTML = list('a', 2); box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999'; document.body.appendChild(box);
    await new Promise(r => setTimeout(r, 50));
    await Glass.morph(box, list('b', 10));
    await new Promise(r => setTimeout(r, 80));   // the box is halfway
    await Glass.morph(box, list('c', 6));
    const to = parseFloat(box.getAnimations().find(a => a.effect.getKeyframes().some(k => k.height)).effect.getKeyframes()[1].height);
    await new Promise(r => setTimeout(r, 900));
    const out = { endsAtReal: Math.abs(to - box.getBoundingClientRect().height) < 1, overflow: box.style.overflowY };
    box.remove();
    return out;
  });
  assert.deepEqual(r, { endsAtReal: true, overflow: '' });
});

/* A watched box (data-g-morph): whoever changes it, the change is animated; the new nodes stay the page's */
const watched = async (html, change, wait = 40) => page.evaluate(async ([html, change, wait]) => {
  const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const box = document.createElement('div'); box.setAttribute('data-g-morph', ''); box.innerHTML = html;
  box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999'; document.body.appendChild(box);
  await frame(); await new Promise(r => setTimeout(r, 50));
  const out = {}, fn = new Function('box', 'out', 'return (async () => {' + change + '})()');
  await fn(box, out);
  await new Promise(r => setTimeout(r, wait));
  const li = [...box.querySelectorAll('li:not(.g-morph-ghost)')];
  Object.assign(out, {
    ghosts: [...box.querySelectorAll('.g-morph-ghost')].map(e => e.textContent.trim()).join(),
    entering: li.filter(e => e.classList.contains('g-morph-enter')).map(e => e.textContent.trim()).join(),
    gliding: li.filter(e => e.getAnimations().some(a => !(a instanceof CSSAnimation) && a.effect.getKeyframes().some(k => k.transform && k.transform !== 'none'))).map(e => e.textContent.trim()).join(),
    reels: box.querySelectorAll('.g-reel__strip').length,
    words: box.querySelectorAll('.g-morph-word').length,
    boardSlides: !!box.querySelector('.g-reel.g-morph-enter, .g-morph-word.g-morph-enter'),   // the kit's own parts are not new content: a board turns in place
  });
  await new Promise(r => setTimeout(r, 1300));   // all over: plain again, and nothing moves on by itself (the kit's own writes are no change)
  if (out.keep) { out.kept = out.keep.isConnected && box.contains(out.keep); delete out.keep; }   // the node the page put in is the one on the page
  out.after = { ghosts: box.querySelectorAll('.g-morph-ghost').length, anims: [...box.querySelectorAll('*')].filter(e => e.getAnimations().length).length, reels: box.querySelectorAll('.g-reel').length, text: [...box.querySelectorAll('p, li')].map(e => e.textContent.trim()).join(' ') };
  box.remove();
  return out;
}, [html, change, wait]);

test('watch: innerHTML written by a script: the row that went fades out, the new one comes in, the rest glide, the number turns', async () => {
  const r = await watched('<p>Found: <b>3</b></p><ol class="g-list"><li>alpha</li><li>beta</li><li>gamma</li></ol>',
    `box.innerHTML = '<p>Found: <b>4</b></p><ol class="g-list"><li>beta</li><li>gamma</li><li>delta</li><li>omega</li></ol>'; out.keep = box.querySelector('li');`);
  assert.deepEqual({ ghosts: r.ghosts, entering: r.entering, gliding: r.gliding, reels: r.reels > 0, boardSlides: r.boardSlides, kept: r.kept, after: r.after },
    { ghosts: 'alpha', entering: 'delta,omega', gliding: 'beta,gamma', reels: true, boardSlides: false, kept: true, after: { ghosts: 0, anims: 0, reels: 0, text: 'Found: 4 beta gamma delta omega' } });
});

test('watch: a digit that comes into a table of thousands of cells does not widen its cell during the run (the digits still turn); in a small table it does', async () => {
  const probe = rows => `
    Glass.morph.motion(0);   // a slow machine steps the motion down for the tab: the reels would not run
    const t = document.createElement('table'); t.innerHTML = '<tbody><tr><td class="n">9</td></tr>' + '<tr><td>x</td></tr>'.repeat(${rows}) + '</tbody>'; box.appendChild(t);
    await new Promise(r => setTimeout(r, ${rows} > 100 ? 3000 : 100));   // the update that brought the table in is over (a number that is in an update still going is new content, it does not turn)
    Glass.morph.motion(0);
    box.querySelector('.n').textContent = '10';
    for (let i = 0; i < 160 && !box.querySelector('.g-reel--still, .g-reel__cell--new'); i++) await new Promise(r => setTimeout(r, 50));   // a busy machine patches later
    await new Promise(r => setTimeout(r, 60));
    const cell = box.querySelector('.g-reel__cell--new');
    out.cell = !!cell; out.still = !!box.querySelector('.g-reel--still');
    out.widthAnimated = !!cell && cell.getAnimations().some(a => a.animationName === 'g-reel-grow');
    out.turning = box.querySelectorAll('.g-reel__strip').length > 0;`;
  const big = await watched('', probe(2500), 1200), small = await watched('', probe(3), 1200);
  assert.deepEqual({ cell: big.cell, still: big.still, widthAnimated: big.widthAnimated, turning: big.turning }, { cell: true, still: true, widthAnimated: false, turning: true });
  assert.deepEqual({ cell: small.cell, still: small.still, widthAnimated: small.widthAnimated, turning: small.turning }, { cell: true, still: false, widthAnimated: true, turning: true });
});

test('watch: a number that has turned (the same count of digits) goes back to text without fitting the table again; so does one that gained a digit: the update fitted the columns for it', async () => {
  const probe = (from, to) => `
    Glass.morph.motion(0);
    box.classList.add('g-root'); const wrap = document.createElement('div'); box.appendChild(wrap);
    wrap.innerHTML = '<table><tbody><tr><td class="n">${from} pcs</td><td>name</td></tr><tr><td>a very long first column of the other row</td><td>x</td></tr></tbody></table>';
    const t = wrap.firstChild, fit = () => t.querySelector(':scope > colgroup[data-g-fit]');
    for (let i = 0; i < 40 && !fit(); i++) await new Promise(r => setTimeout(r, 50));
    await new Promise(r => setTimeout(r, 200));
    const n = t.querySelector('.n'); Glass.morph.motion(0);
    n.textContent = '${to} pcs';
    for (let i = 0; i < 40 && !box.querySelector('.g-reel'); i++) await new Promise(r => setTimeout(r, 25));
    out.turning = !!box.querySelector('.g-reel');
    await new Promise(r => setTimeout(r, 120));   // the fit of the update itself is done: what follows is the end of the run
    const g0 = fit(), w0 = n.getBoundingClientRect().width;
    for (let i = 0; i < 80 && box.querySelector('.g-reel'); i++) await new Promise(r => setTimeout(r, 50));   // over
    await new Promise(r => setTimeout(r, 200));
    out.refit = fit() !== g0; out.over = !box.querySelector('.g-reel'); out.text = n.textContent; out.dw = Math.abs(n.getBoundingClientRect().width - w0);
    const w1 = n.getBoundingClientRect().width; Glass.fitTable(t); out.off = Math.abs(n.getBoundingClientRect().width - w1);`;
  const same = await watched('', probe(41, 42), 100), more = await watched('', probe(9, 10), 100);
  assert.deepEqual({ turning: same.turning, over: same.over, text: same.text, refit: same.refit }, { turning: true, over: true, text: '42 pcs', refit: false });
  assert.ok(same.dw < 0.5, 'the board is as wide as the text that takes its place: ' + same.dw);
  assert.deepEqual({ turning: more.turning, over: more.over, text: more.text, refit: more.refit }, { turning: true, over: true, text: '10 pcs', refit: false });
  assert.ok(more.off < 0.5, 'the column is as wide as a fresh fit makes it: ' + more.off);
});

test('watch: rows taken out and put in one by one (as a framework does), and a row moved: only those animate, the moved one glides', async () => {
  const r = await watched('<ul class="g-list"><li data-key="1">one</li><li data-key="2">two</li><li data-key="3">three</li></ul>', `
    const ul = box.querySelector('ul'), li = n => ul.querySelector('[data-key="' + n + '"]');
    ul.removeChild(li(1));
    const four = document.createElement('li'); four.dataset.key = '4'; four.textContent = 'four'; ul.appendChild(four);
    ul.insertBefore(li(3), li(2));`);   // three, two, four: two keeps its place
  assert.deepEqual({ ghosts: r.ghosts, entering: r.entering, gliding: r.gliding, after: r.after },
    { ghosts: 'one', entering: 'four', gliding: 'three', after: { ghosts: 0, anims: 0, reels: 0, text: 'three two four' } });
});

test('watch: a counter whose text a script sets turns its digits', async () => {
  const r = await watched('<p>Online: <b id="n">5</b></p>', `box.querySelector('#n').textContent = '17';`);
  assert.deepEqual({ reels: r.reels > 0, boardSlides: r.boardSlides, after: r.after }, { reels: true, boardSlides: false, after: { ghosts: 0, anims: 0, reels: 0, text: 'Online: 17' } });
});

test('watch: a text in which only a number changed turns the number, the words around it stay', async () => {
  const r = await watched('<p>Осталось 5 мин</p>', `box.querySelector('p').textContent = 'Осталось 6 мин';`);
  assert.deepEqual({ reels: r.reels, words: r.words, after: r.after }, { reels: 1, words: 0, after: { ghosts: 0, anims: 0, reels: 0, text: 'Осталось 6 мин' } });
});

test('watch: a text in which a word changed too: the word is marked, the number turns all the same', async () => {
  const r = await watched('<p>Осталось 5 мин</p>', `box.querySelector('p').textContent = 'Готово 6 мин';`);
  assert.deepEqual({ reels: r.reels, words: r.words > 0, after: r.after }, { reels: 1, words: true, after: { ghosts: 0, anims: 0, reels: 0, text: 'Готово 6 мин' } });
});

test('morph: a line with a count and a date turns the numbers that changed, the date stays', async () => {
  const r = await watched('<p>Загружено 3 из 10, 19.10.2026</p>', `Glass.morph(box, '<p>Загружено 4 из 11, 19.10.2026</p>');`, 120);
  assert.deepEqual({ reels: r.reels, words: r.words, after: r.after }, { reels: 2, words: 0, after: { ghosts: 0, anims: 0, reels: 0, text: 'Загружено 4 из 11, 19.10.2026' } });
});

test('watch: a counter in a sentence written again while its number still turns ends in the last number, with nothing left over', async () => {
  const r = await watched('<p>Осталось 5 мин</p>', `
    const p = box.querySelector('p'); p.textContent = 'Осталось 6 мин';
    setTimeout(() => { p.textContent = 'Осталось 7 мин'; }, 100);`, 300);
  assert.deepEqual({ after: r.after }, { after: { ghosts: 0, anims: 0, reels: 0, text: 'Осталось 7 мин' } });
});

test('morph: a line that is morphed again while its number still turns ends in the last number, with nothing left over', async () => {
  const r = await watched('<p>В очереди 3 задачи</p>', `
    Glass.morph(box, '<p>В очереди 4 задачи</p>');
    setTimeout(() => { Glass.morph(box, '<p>В очереди 5 задачи</p>'); }, 100);`, 300);
  assert.deepEqual({ after: r.after }, { after: { ghosts: 0, anims: 0, reels: 0, text: 'В очереди 5 задачи' } });
});

test('watch: Glass.morph into a watched box is animated once, not twice', async () => {
  const r = await watched('<ol class="g-list"><li>alpha</li><li>beta</li></ol>', `out.p = Glass.morph(box, '<ol class="g-list"><li>beta</li><li>delta</li></ol>');`, 120);
  assert.deepEqual({ ghosts: r.ghosts, entering: r.entering, after: r.after }, { ghosts: 'alpha', entering: 'delta', after: { ghosts: 0, anims: 0, reels: 0, text: 'beta delta' } });
});

test('watch: a word that went to another list (all written anew) is the same word: it does not go and come, and it does not jump', async () => {
  const r = await watched('<ol class="g-list"><li>alpha</li><li>beta</li></ol><ol class="g-list"><li>gamma</li></ol>',
    `const was = [...box.querySelectorAll('li')].find(e => e.textContent === 'beta').getBoundingClientRect().top;
     box.innerHTML = '<ol class="g-list"><li>alpha</li></ol><ol class="g-list"><li>beta</li><li>gamma</li></ol>';
     await null; out.jump = Math.round([...box.querySelectorAll('li')].find(e => e.textContent === 'beta').getBoundingClientRect().top - was);`);
  assert.deepEqual({ ghosts: r.ghosts, entering: r.entering, jump: r.jump, after: r.after },
    { ghosts: '', entering: '', jump: 0, after: { ghosts: 0, anims: 0, reels: 0, text: 'alpha beta gamma' } });
});

test('watch: a second change while the first one still moves ends in the state of the second, with nothing left over', async () => {
  const r = await watched('<ol class="g-list"><li>a1</li><li>a2</li><li>a3</li></ol>', `
    box.querySelector('ol').innerHTML = '<li>a2</li><li>b1</li><li>a3</li><li>b2</li>';
    setTimeout(() => { box.querySelector('ol').innerHTML = '<li>c1</li><li>a3</li>'; }, 90);`, 200);
  assert.deepEqual(r.after, { ghosts: 0, anims: 0, reels: 0, text: 'c1 a3' });
});

test('morph: an element whose id a script gave (tabs of a UI kit) is still paired with the markup that has none: the same node, no ghost', async () => {
  const r = await page.evaluate(async () => {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999';
    box.innerHTML = '<div class="tabs-x"><button data-size="5">5</button><button data-size="7" aria-selected="true">7</button><button data-size="9">9</button></div>';
    document.body.appendChild(box);
    const before = [...box.querySelectorAll('button')]; before.forEach((b, i) => { b.id = 'g-tab-x-' + i; b.tabIndex = -1; });   /* what a script gave them */
    await Glass.morph(box, '<div class="tabs-x"><button data-size="5">5</button><button data-size="7">7</button><button data-size="9" aria-selected="true">9</button></div>');
    const now = [...box.querySelectorAll('button:not(.g-morph-ghost)')];
    const out = { same: now.filter(b => before.includes(b)).length, ghosts: box.querySelectorAll('.g-morph-ghost').length, selected: now.filter(b => b.getAttribute('aria-selected') === 'true').map(b => b.textContent).join() };
    box.remove(); return out;
  });
  assert.deepEqual(r, { same: 3, ghosts: 0, selected: '9' });
});

test('morph: what the kit built into the markup (a select made a combobox, a tab list) stays when the box is morphed with the markup as the server draws it', async () => {
  const r = await page.evaluate(async () => {
    const raw = (icon, size, off) => `<div class="g-field"><label for="mx-sel">Dict</label><select id="mx-sel" name="d" data-g-select data-icon="${icon}"${off ? ' disabled' : ''}><option value="a">A</option><option value="b">B</option></select></div>`
      + `<div role="tablist">${[5, 7].map(n => `<button type="button" role="tab" data-size="${n}"${n === size ? ' aria-selected="true"' : ''}>${n}</button>`).join('')}</div>`;
    const box = document.createElement('div'); box.className = 'g-root'; box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999';
    box.innerHTML = raw('book', 5); document.body.appendChild(box); Glass.init(box);
    const sel = box.querySelector('select'), wrap = sel.parentNode, trigger = box.querySelector('.g-select__trigger'), tabs = [...box.querySelectorAll('[role=tab]')];
    await Glass.morph(box, raw('book', 7, true));   /* the server's markup: no combobox, another tab, the select disabled */
    const out = { wrapped: sel.parentNode === wrap && wrap.isConnected && wrap.classList.contains('g-select'), trigger: trigger.isConnected && trigger.getAttribute('data-icon'),
      hidden: [sel.getAttribute('tabindex'), sel.getAttribute('aria-hidden'), sel.hasAttribute('data-icon')], disabled: sel.disabled, same: box.querySelector('select') === sel,
      tabs: tabs.every(t => t.isConnected && !!t.id), selected: tabs.filter(t => t.getAttribute('aria-selected') === 'true').map(t => t.textContent).join(), ready: box.querySelector('[role=tablist]').hasAttribute('data-g-ready') };
    await Glass.morph(box, '<p>gone</p>');   /* the select is gone: its combobox goes with it */
    out.after = [...box.querySelectorAll('.g-select, select, [role=tab]')].filter(e => !e.closest('.g-morph-ghost')).length;   /* what fades out is not there */
    box.remove(); return out;
  });
  assert.deepEqual(r, { wrapped: true, trigger: 'book', hidden: ['-1', 'true', false], disabled: true, same: true, tabs: true, selected: '7', ready: true, after: 0 });
});

test('morph: a script\'s part in new markup (an ad slot the server prints with every answer) is not put in again: the one on the page stays, alone', async () => {
  const r = await page.evaluate(async () => {
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999';
    const slot = n => `<div class="slot" data-g-part><ins class="ad">${n}</ins><script type="text/x-ad">window.__pushed = (window.__pushed || 0) + 1</script></div>`;
    const markup = (n, w) => `<div>${slot(n)}</div><ol class="g-list">${w.map(x => `<li>${x}</li>`).join('')}</ol>`;
    box.innerHTML = markup('ad one', ['a', 'b']); document.body.appendChild(box);
    const ad = box.querySelector('.slot'); ad.querySelector('ins').innerHTML = '<iframe></iframe>';   /* the ad script filled it */
    await Glass.morph(box, markup('ad two', ['a', 'c']));
    await Glass.morph(box, markup('ad three', ['c', 'd']));
    const out = { slots: box.querySelectorAll('.slot').length, same: box.querySelector('.slot') === ad, filled: !!ad.querySelector('iframe'), rows: [...box.querySelectorAll('li:not(.g-morph-ghost)')].map(l => l.textContent).join() };
    box.remove(); return out;
  });
  assert.deepEqual(r, { slots: 1, same: true, filled: true, rows: 'c,d' });
});

test('morph: its timing written in seconds (as a minifier writes 250ms: .25s) is the same timing as in ms', async () => {
  const r = await page.evaluate(async () => {
    const run = async t => {
      const box = document.createElement('div'); box.style.cssText = `position:fixed;top:8px;left:8px;width:300px;z-index:9999;--g-morph-enter:${t};--g-morph-move:${t};--g-morph-leave:${t}`;
      box.innerHTML = '<ol class="g-list"><li data-key="a">a</li></ol>'; document.body.appendChild(box);
      await Glass.morph(box, '<ol class="g-list"><li data-key="a">a</li><li data-key="b">b</li><li data-key="c">c</li></ol>');
      const d = box.querySelectorAll('.g-morph-enter').length ? Math.max(...box.querySelector('.g-morph-enter').getAnimations().map(a => a.effect.getComputedTiming().endTime)) : 0;
      box.remove(); return Math.round(d);
    };
    return { ms: await run('600ms'), s: await run('.6s') };
  });
  assert.ok(r.ms >= 300, JSON.stringify(r));   // it is the 600 ms of the box, not the default
  assert.equal(r.s, r.ms);
});

test('morph: nothing is animated in a tab that is not active - what moves when it goes away is put at its end; once it is back the first change is animated at once', async () => {
  const r = await page.evaluate(async () => {
    const vis = h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); };
    const box = document.createElement('div'); box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999';
    box.setAttribute('data-g-no-enter', '');   /* its first row is not the kit's new row coming in (glass-ui.js): only the morph is looked at */
    box.innerHTML = '<ol class="g-list"><li data-key="a">a</li></ol>'; document.body.appendChild(box);
    const running = () => document.getAnimations().filter(a => a.playState === 'running' && box.contains(a.effect && a.effect.target)).length;
    const out = {};
    await Glass.morph(box, '<ol class="g-list"><li data-key="b">b</li><li data-key="a">a</li><li data-key="c">c</li></ol>');
    out.moving = running() > 0;
    vis(true); out.leftRunning = running();   /* the tab goes away: what moves is at its end */
    await Glass.morph(box, '<ol class="g-list"><li data-key="a">a</li><li data-key="d">d</li></ol>');
    out.hiddenEnter = +box.querySelector('[data-key=d]').classList.contains('g-morph-enter') + running();
    vis(false);   /* shown again: the first change is animated at once */
    await Glass.morph(box, '<ol class="g-list"><li data-key="a">a</li><li data-key="e">e</li></ol>');
    out.justShown = box.querySelector('[data-key=e]').classList.contains('g-morph-enter');
    delete document.hidden; delete document.visibilityState; box.remove();
    return out;
  });
  assert.deepEqual(r, { moving: true, leftRunning: 0, hiddenEnter: 0, justShown: true });
});

test('fields: checking a form with a wrong field fires invalid once per field (the kit\'s check does not fire it again: Safari ran out of stack)', async () => {
  const r = await page.evaluate(() => {
    const f = document.createElement('form'); f.className = 'g-root'; f.innerHTML = '<div class="g-field"><input name="x" pattern="[0-9]+" value="abc"></div><div class="g-field"><input name="y" pattern="[a-z]+" value="1"></div>';
    document.body.appendChild(f);
    let calls = 0; f.addEventListener('invalid', () => calls++, true); let err = null;
    try { f.checkValidity(); } catch (e) { err = e.name; }
    const marked = [...f.querySelectorAll('input')].map(i => i.getAttribute('aria-invalid')).join();
    f.remove(); return { calls, err, marked };
  });
  assert.deepEqual(r, { calls: 2, err: null, marked: 'true,true' });
});

test('list: a click on the empty edge of a linked row opens its link (the stretched link is made for the row under the mouse)', async () => {
  await page.evaluate(() => { const box = document.createElement('div'); box.id = 'edge-box'; box.innerHTML = '<ol class="g-list"><li><a href="#row-edge">word</a></li><li><a href="#other">other</a></li></ol>'; box.style.cssText = 'position:fixed;top:8px;left:8px;width:300px;z-index:9999'; document.body.appendChild(box); location.hash = ''; });
  const r = await page.evaluate(() => { const li = document.querySelector('#edge-box li'), rr = li.getBoundingClientRect(), a = li.querySelector('a').getBoundingClientRect(); return { x: rr.right - 3, y: rr.top + rr.height / 2, onText: a.right > rr.right - 3, rows: [...document.querySelectorAll('#edge-box li')].filter(e => getComputedStyle(e.querySelector('a'), '::after').content !== 'none').length }; });
  await page.mouse.move(r.x, r.y); await page.waitForTimeout(50); await page.mouse.click(r.x, r.y);
  const out = await page.evaluate(() => { const h = location.hash; document.getElementById('edge-box').remove(); return h; });
  assert.deepEqual({ onText: r.onText, stretchedBeforeHover: r.rows, opened: out }, { onText: false, stretchedBeforeHover: 0, opened: '#row-edge' });
});

test('a wrap with only the clear cross keeps the field inset, a leading icon still gets the 40px gutter', async () => {
  const r = await page.evaluate(() => {
    const box = document.createElement('div'); box.className = 'g-root';
    box.innerHTML = '<div class="g-field"><label for="plain">RGB</label><input id="plain" type="text" value="rgb(1,2,3)"></div>'
      + '<div class="g-input-wrap"><span data-icon="search"></span><input id="icon" type="search" value="q"></div>'
      + '<div class="g-input-wrap g-stepper" data-g-number><button class="g-input-start" type="button" data-step="-1"></button><input id="step" type="number" value="2"><button class="g-input-end" type="button" data-step="1"></button></div>';
    document.body.appendChild(box);
    Glass.init(box);
    const pad = id => getComputedStyle(box.querySelector('#' + id)).paddingLeft;
    const out = { plain: pad('plain'), icon: pad('icon'), step: pad('step'), wrap: box.querySelector('#plain').parentElement.className };
    box.remove();
    return out;
  });
  assert.equal(r.wrap, 'g-input-wrap');
  assert.equal(r.plain, '16px');
  assert.equal(r.icon, '40px');
  assert.equal(r.step, '40px');
});
