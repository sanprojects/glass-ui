// What a small change on a page with a long list costs. Chrome keeps one set of "restyle these" for everything a :has() may touch, and one per sibling
// rule: a rule whose styled element is told only by a bare tag (`nav:has(form) > a`) or by nothing (`* + *`) puts every row of every list into it, and each
// class or element that a script adds restyles them all. sanstv.ru/find-words, 24.12.2026: ~3300 elements and 25 ms per change, eight times in one
// animated update of a thousand words. Here the browser itself counts them (the elementCount of UpdateLayoutTree in a trace).
// The second half: Glass.morph leaves the long lists far from the viewport out of the frame an update starts in (data-g-far), pairs the rows of a list in one
// pass, measures one row of 16 where the rows are out of the viewport, and the columns of a table are fitted once per update. The rules that count the rows of a short list are off while the script runs: Safari took 5 s for an
// update of 1000 rows with them on (there is no Safari here: the test tells that they are off and that the columns are the same).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), file = f => 'file://' + path.join(root, f);
let browser;
before(async () => { browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await browser.close(); });

/* a browser records one trace at a time, and the runner plays the tests of this file side by side: they take turns. Resolves with what ends the turn */
const turn = async () => { const last = globalThis.traceTurn; let end; globalThis.traceTurn = new Promise(r => { end = r; }); await Promise.race([last, new Promise(r => setTimeout(r, 20000).unref())]); return end; };

const open = async body => {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  await page.goto(file('test/alone.html'));
  await page.setContent(`<!doctype html><html><head><link rel="stylesheet" href="${file('glass-ui.css')}"><link rel="stylesheet" href="${file('glass-morph.css')}"></head><body class="g-root">${body}</body></html>`);
  await page.addScriptTag({ url: file('glass-ui.js') }); await page.addScriptTag({ url: file('glass-morph.js') });
  await page.waitForTimeout(400);
  return page;
};

test('a small change does not restyle the rows of a long list', async () => {
  const page = await open(`<nav><a href="#">Home</a><a href="#">Title</a><form class="g-input-wrap"><input type="search"></form><button data-icon="x" aria-label="x"></button></nav>
    <form id="f"><label><input type="checkbox"><span>One</span></label></form>
    <main id="m"><ol class="g-list" id="l">${Array.from({ length: 1000 }, (_, i) => `<li><a href="#${i}"><span>word ${i}</span></a> </li>`).join('')}</ol></main>`);
  const cdp = await page.context().newCDPSession(page), events = []; cdp.on('Tracing.dataCollected', d => events.push(...d.value));
  const end = await turn(); await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing', transferMode: 'ReportEvents' });
  await page.evaluate(async () => {
    const q = s => document.querySelector(s), m = q('#m'), l = q('#l'), bar = document.createElement('i'), li = document.createElement('li'), h = document.createElement('h2');
    li.innerHTML = '<a href="#n"><span>new</span></a>'; h.textContent = 'x';
    const steps = { 'aria-busy on the box': () => m.setAttribute('aria-busy', 'true'), 'an element put in before the list': () => m.prepend(bar), 'an element taken out': () => bar.remove(), 'a heading before the list': () => m.prepend(h),
      'a class on a row': () => l.children[1].classList.add('g-morph-enter'), 'a row put in': () => l.append(li), 'a row taken out': () => li.remove(), 'a row put in first': () => l.prepend(li), 'the first row taken out': () => li.remove(), 'an attribute of a checkbox': () => q('#f input').setAttribute('aria-label', 'y') };
    for (const [name, step] of Object.entries(steps)) {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
      void document.body.offsetHeight; performance.mark('A:' + name); step(); void document.body.offsetHeight; performance.mark('B:' + name);
    }
  });
  const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; end(); await page.close();
  const counts = {}; let now = null;
  events.sort((a, b) => a.ts - b.ts).forEach(e => { if (/^A:/.test(e.name)) counts[now = e.name.slice(2)] = 0; else if (/^B:/.test(e.name)) now = null; else if (now && e.ph === 'X' && e.name === 'UpdateLayoutTree') counts[now] += e.args.elementCount; });
  assert.equal(Object.keys(counts).length, 10);
  assert.deepEqual(Object.entries(counts).filter(([, n]) => n > 500), [], 'elements restyled by one change: ' + JSON.stringify(counts));
});

const groups = sizes => sizes.map(([k, n]) => `<h2 data-key="h${k}">${k}</h2><ol class="g-list" data-g-lazy data-key="l${k}" style="--g-items: ${n}">${Array.from({ length: n }, (_, i) => `<li><a href="#"><span>w${k}x${i}</span></a> </li>`).join('')}</ol>`).join('');

test('Glass.morph: long lists far from the viewport are skipped while an update plays, at their real height, and are laid out again after it', async () => {
  const page = await open(`<div id="r">${groups([[9, 12], [8, 150], [7, 400], [6, 380]])}</div>`);
  const r = await page.evaluate(async ([a, b]) => {
    const out = [], box = document.querySelector('#r'), lists = () => [...box.querySelectorAll('.g-list')], tall = l => Math.round(l.getBoundingClientRect().height * 10) / 10;
    Glass.morph.motion(0);
    for (const next of [a, b, a]) {   /* there and back: a size the browser remembers of a list must not come back */
      await Glass.morph(box, next);
      const far = lists().filter(l => l.hasAttribute('data-g-far')), hs = far.map(tall), hid = far.every(l => getComputedStyle(l).contentVisibility === 'hidden');   /* auto styles all of the new rows once */
      for (let i = 0; i < 100 && box.querySelector('[data-g-far], .g-morph-enter, .g-morph-ghost'); i++) await new Promise(r => setTimeout(r, 50));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const clean = document.createElement('div'); clean.innerHTML = next; box.after(clean);
      out.push({ far: far.length, hidden: hid, wrong: far.map((l, i) => [l.dataset.key, hs[i], tall(clean.querySelector(`[data-key=${l.dataset.key}]`))]).filter(x => Math.abs(x[1] - x[2]) > 1),
        left: box.querySelectorAll('[data-g-far]').length, marks: lists().filter(l => /intrinsic/.test(l.getAttribute('style'))).length });
      clean.remove();
    }
    return out;
  }, [groups([[9, 40], [8, 300], [7, 360], [6, 300]]), groups([[9, 12], [8, 150], [7, 400], [6, 380]])]);
  /* a jump to a skipped list while the update still plays: its rows are there at once, in the page and in a box that scrolls */
  for (const inner of [false, true]) {
    const jump = await page.evaluate(async ([next, inner]) => {
      const box = document.querySelector('#r'); if (inner) box.style.cssText = 'height:500px;overflow:auto';
      Glass.morph.motion(0); await Glass.morph(box, next);
      const l = [...box.querySelectorAll('[data-g-far]')].pop(); if (!l) return 'no list is skipped';
      l.scrollIntoView({ block: 'start', behavior: 'instant' }); let frames = 0;
      while (l.hasAttribute('data-g-far') && frames < 60) { await new Promise(r => requestAnimationFrame(r)); frames++; }
      const q = l.getBoundingClientRect(), hit = document.elementFromPoint(q.left + 40, q.top + 12); document.scrollingElement.scrollTo(0, 0); box.scrollTo(0, 0);
      return frames <= 3 && !!hit && !!hit.closest('li') ? 'shown' : `after ${frames} frames, over ${hit && hit.tagName}`;
    }, [inner ? groups([[9, 12], [8, 150], [7, 400], [6, 380]]) : groups([[9, 40], [8, 300], [7, 360], [6, 300]]), inner]);
    assert.equal(jump, 'shown', inner ? 'in a box that scrolls' : 'in the page');
  }
  /* a link in a far list that holds the focus keeps it */
  assert.deepEqual(await page.evaluate(async next => {
    const box = document.querySelector('#r'); box.style.cssText = ''; scrollTo(0, 0); await new Promise(r => setTimeout(r, 1500));
    const a = box.querySelector('[data-key=l6] li:nth-child(9) a'); let lost = 0; a.addEventListener('blur', () => lost++); a.focus({ preventScroll: true });
    Glass.morph.motion(0); await Glass.morph(box, next); const far = box.querySelectorAll('[data-g-far]').length; await new Promise(r => setTimeout(r, 1500));
    return { far: far > 0, lost, kept: document.activeElement === a };
  }, groups([[9, 40], [8, 300], [7, 360], [6, 300]])), { far: true, lost: 0, kept: true });
  await page.close();
  r.forEach(x => { assert.ok(x.far >= 2 && x.hidden, 'lists skipped: ' + JSON.stringify(r)); assert.deepEqual(x.wrong, []); assert.equal(x.left, 0); assert.equal(x.marks, 0); });
});

const cells = (n, v) => `<table><thead><tr><th>#</th><th>Name</th><th>Address</th><th>Count</th></tr></thead><tbody>${Array.from({ length: n }, (_, i) => `<tr><td>${i}</td><td>name ${(i * 7 + v * 3) % 5 < 2 ? 'abc'[v] + 'q' : ''}${i}</td><td>https://example.com/${'path/'.repeat((i + v) % 9)}</td><td>${(i * 37 + v * 211) % 1900}</td></tr>`).join('')}</tbody></table>`;

test('an animated update fits the columns of a table once, and they stand where a fresh fit puts them', async () => {
  for (const watch of [false, true]) for (const [name, from, to] of [['the same rows', cells(60, 0), cells(60, 1)], ['numbers with more and with fewer digits', cells(12, 0), cells(12, 2)], ['rows added, the box grows on the screen', cells(5, 0), cells(11, 1)], ['rows taken away', cells(12, 0), cells(4, 1)]]) {
    const page = await open(`<main><section id="r"${watch ? ' data-g-morph' : ''}>${from}</section></main>`);
    const r = await page.evaluate(async ([to, watch]) => {
      const box = document.querySelector('#r'), set = Element.prototype.setAttribute, wide = () => [...box.querySelector('tbody tr').cells].map(c => c.getBoundingClientRect().width); let fits = 0;
      Glass.morph.motion(0);
      Element.prototype.setAttribute = function (k, v) { if (k === 'data-g-fit-measure') fits++; return set.call(this, k, v); };
      if (watch) box.innerHTML = to; else await Glass.morph(box, to);
      await new Promise(r => setTimeout(r, 200)); const soon = wide();
      await new Promise(r => setTimeout(r, 900)); const end = wide(), n = fits; Glass.fitTable(box.querySelector('table')); const fresh = wide();
      return { fits: n, off: Math.max(...fresh.map((w, i) => Math.max(Math.abs(w - end[i]), Math.abs(w - soon[i])))) };
    }, [to, watch]);
    await page.close();
    assert.equal(r.fits, 1, `${name}, ${watch ? 'a watched box' : 'Glass.morph'}: ${r.fits} fits`); assert.ok(r.off < 1, `${name}: the columns are ${r.off} px off`);
  }
});

test('the columns of a table are fitted again when its box or its rows change', async () => {
  const page = await open(`<main><section id="r">${cells(12, 1)}</section></main>`);
  const wide = () => page.evaluate(() => [...document.querySelector('#r tbody tr').cells].map(c => Math.round(c.getBoundingClientRect().width)));
  const wait = () => page.waitForTimeout(200), a = await wide();
  await page.setViewportSize({ width: 500, height: 700 }); await wait(); const narrow = await wide(); assert.ok(narrow[2] < a[2], `${a} -> ${narrow}`); assert.ok(narrow[0] * 5 > narrow[2], `the short column keeps its width: ${narrow}`);
  await page.setViewportSize({ width: 1000, height: 700 }); await wait(); assert.deepEqual(await wide(), a);
  await page.evaluate(() => { document.querySelector('#r tbody td:nth-child(2)').textContent = 'a name that is far longer than any other one here'; }); await wait(); assert.ok((await wide())[1] > a[1] + 50);
  await page.evaluate(() => { document.querySelector('#r tbody tr').hidden = true; }); await wait();
  const rest = await page.evaluate(() => Math.round(document.querySelector('#r tbody tr:nth-child(2) td:nth-child(2)').getBoundingClientRect().width)); assert.ok(Math.abs(rest - a[1]) <= 12, `the long row is hidden: ${a[1]} -> ${rest}`);
  await page.close();
});

test('Glass.morph pairs the rows of a long list in one pass, not each old one against each new one', async () => {
  const rows = v => `<ol class="g-list">${Array.from({ length: 1000 }, (_, i) => `<li><a href="#">${(i * 7 + v * 3) % 5 < 2 ? 'xyz'[v] + 'q ' : 'row '}${String.fromCharCode(97 + i % 26, 97 + (i / 26 | 0) % 26, 97 + (i / 676 | 0))}</a></li>`).join('')}</ol>`;
  const page = await open(`<main><section id="r">${rows(0)}</section></main>`);
  const n = await page.evaluate(async html => {
    const d = Object.getOwnPropertyDescriptor(Node.prototype, 'textContent'); let n = 0;
    Object.defineProperty(Node.prototype, 'textContent', { ...d, get() { n++; return d.get.call(this); } });
    await Glass.morph(document.querySelector('#r'), html); return n;
  }, rows(1));
  await page.close();
  assert.ok(n < 40000, `${n} texts read for 1000 rows`);   /* it was more than 300 000 */
});

/* the stylesheets in the page itself: those of a file:// address cannot be read by a script, as those of another origin, and the kit leaves their rules on */
test('Glass.morph measures one row of 16 where a long list is out of the viewport, and what is on the screen comes in, turns and fades out all the same', async () => {
  const rows = v => `<ol class="g-list">${Array.from({ length: 1000 }, (_, i) => `<li><a href="#">${(i * 7 + v * 3) % 5 < 2 ? 'xy'[v] + 'q ' : 'row '}${String.fromCharCode(97 + i % 26, 97 + (i / 26 | 0) % 26, 97 + (i / 676 | 0))}</a></li>`).join('')}</ol>`;
  for (const at of [0, .5, 1]) {   /* the top, the middle and the end: "row 200 is out of it" is true only at the top of one column */
    const page = await open(`<main><section id="r">${rows(0)}</section></main>`);
    const n = await page.evaluate(async ([html, at]) => {
      scrollTo({ top: at * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' }); await new Promise(r => setTimeout(r, 100));
      const box = document.querySelector('#r'), read = Element.prototype.getBoundingClientRect, seen = e => { const r = read.call(e); return r.bottom > 0 && r.top < innerHeight; };
      const rowsSeen = [...box.querySelectorAll('li')].filter(seen), changed = rowsSeen.filter(e => /^xq/.test(e.textContent)).length;
      let reads = 0; Element.prototype.getBoundingClientRect = function () { reads++; return read.call(this); };
      const over = Glass.morph(box, html); let enter = 0, ghosts = 0;
      for (const t = performance.now(); performance.now() - t < 1000 && !enter; await new Promise(r => setTimeout(r, 5))) { enter = [...box.querySelectorAll('.g-morph-enter')].filter(seen).length; ghosts = box.querySelectorAll('.g-morph-ghost').length; }
      await over; return { reads, rows: rowsSeen.length, changed, enter, ghosts };
    }, [rows(1), at]);
    await page.close();
    assert.ok(n.reads < 1500, `${n.reads} places read at ${at}`);   /* it was more than 3000 */
    assert.ok(n.changed > 5 && n.enter >= n.changed - 4 && n.ghosts >= n.changed, `at ${at}: ${JSON.stringify(n)}`);
  }
});

test('numbers that turn in a long list do not lay it out frame by frame: a digit that comes does not widen its cell, what turned becomes text in one go, nothing is marked out of the viewport', async () => {
  const rows = v => `<ol class="g-list">${Array.from({ length: 600 }, (_, i) => `<li><span>row ${i}</span><data>${(i * 13 + v * 7) % 500}</data></li>`).join('')}</ol>`;
  const page = await open(`<main><section id="r">${rows(0)}</section></main>`);
  const cdp = await page.context().newCDPSession(page), events = []; cdp.on('Tracing.dataCollected', d => events.push(...d.value));
  const end = await turn(); await cdp.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' });
  const n = await page.evaluate(async html => {
    Glass.morph.motion(0); const box = document.querySelector('#r'), n = { boards: 0, wider: 0, out: 0 }, end = performance.now() + 1500;
    Glass.morph(box, html);
    while (performance.now() < end) {
      await new Promise(r => requestAnimationFrame(r));
      const on = [...box.querySelectorAll('.g-reel, .g-morph-word')];
      n.boards = Math.max(n.boards, on.length); n.wider = Math.max(n.wider, document.getAnimations().filter(a => /^g-reel-(grow|shrink)$/.test(a.animationName)).length);
      if (!n.out && on.length) n.out = on.filter(e => { const r = e.getBoundingClientRect(); return r.top > innerHeight + 60 || r.bottom < -60; }).length;
    }
    const t = document.createElement('div'); t.innerHTML = html;
    return { ...n, left: box.querySelectorAll('.g-reel, .g-morph-word').length, right: box.textContent === t.textContent };
  }, rows(1));
  const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; end(); await page.close();
  const top = Math.max(...events.filter(e => e.name === 'Layout' && e.args.beginData).map(e => e.args.beginData.totalObjects)), whole = events.filter(e => e.name === 'Layout' && e.args.beginData && e.args.beginData.totalObjects > top / 3).length;
  assert.ok(n.boards > 30, JSON.stringify(n)); assert.deepEqual([n.wider, n.out, n.left, n.right], [0, 0, 0, true], JSON.stringify(n));
  assert.ok(whole <= 8, `${whole} layouts of the list in one update`);   /* it was about 20 */
});

/* a flat list: 40% of its rows are others in the next version, so every fourth row at least is new */
const FLAT = (v, n = 1000) => `<ol class="g-list">${Array.from({ length: n }, (_, i) => `<li><a href="#${i}">${(i * 7 + v * 3) % 5 < 2 ? 'xyz'[v] + 'q ' : 'row '}${String.fromCharCode(97 + i % 26, 97 + (i / 26 | 0) % 26, 97 + (i / 676 | 0))}</a></li>`).join('')}</ol>`;

/* in the page: the largest difference of two pictures, 0..255 */
const differ = async urls => {
  const [a, b] = await Promise.all(urls.map(async u => { const i = new Image(); i.src = u; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; }));
  let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m;
};

test('Glass.morph: the far rows of a long list that is not in groups are skipped while an update plays; what is on the screen, its numbers and the height are the same', async () => {
  for (const [width, at] of [[1000, 0], [1000, .5], [390, .5]]) {
    const page = await open(`<main><section id="r">${FLAT(0)}</section></main>`); await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(100);
    const one = await page.evaluate(async ([html, at]) => {
      scrollTo({ top: at * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' }); await new Promise(r => setTimeout(r, 100));
      const box = document.querySelector('#r'); Glass.morph.motion(0); await Glass.morph(box, html);
      const far = [...box.querySelectorAll('[data-g-far]')], seen = far.filter(e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length;
      document.getAnimations().forEach(a => a.finish()); window.kept = far.map(e => [e, e.getAttribute('data-g-far')]);
      return { far: far.length, seen, skipped: far.every(e => getComputedStyle(e).contentVisibility === 'hidden'), tall: box.offsetHeight, top: scrollY, rows: [...box.querySelectorAll('li:not(.g-morph-ghost)')].filter((e, i) => i % 50 === 0).map(e => Math.round(e.getBoundingClientRect().top)) };
    }, [FLAT(1), at]);
    const shot = await page.screenshot();
    assert.ok(one.far > 500 && one.skipped && !one.seen, `${width} px, at ${at}: ${JSON.stringify(one)}`);
    const two = await page.evaluate(async html => {
      const box = document.querySelector('#r'); for (let i = 0; i < 100 && box.querySelector('[data-g-far], .g-morph-enter, .g-morph-ghost'); i++) await new Promise(r => setTimeout(r, 50));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); const t = document.createElement('div'); t.innerHTML = html;
      return { tall: box.offsetHeight, top: scrollY, rows: [...box.querySelectorAll('li:not(.g-morph-ghost)')].filter((e, i) => i % 50 === 0).map(e => Math.round(e.getBoundingClientRect().top)), marks: box.querySelectorAll('[data-g-far]').length, same: box.innerHTML.replaceAll(' style=""', '') === t.innerHTML };
    }, FLAT(1));
    assert.deepEqual(two, { tall: one.tall, top: one.top, rows: one.rows, marks: 0, same: true }, `${width} px, at ${at}`);
    const off = await page.evaluate(differ, [shot, await page.screenshot()].map(b => 'data:image/png;base64,' + b.toString('base64')));   /* a step of 1 of 255 is the edge of a letter on another layer */
    assert.ok(off < 9, `${width} px, at ${at}: the screen is another one while the far rows are skipped (their numbers?): ${off} of 255`);
    await page.close();
  }
});

test('Glass.morph: skipped rows of a flat list: a jump to them shows them, the focus is kept, a second update while they are skipped ends in its own content', async () => {
  const page = await open(`<main><section id="r">${FLAT(0)}</section></main>`);
  const r = await page.evaluate(async ([b, c, few]) => {
    const box = document.querySelector('#r'), out = {}, is = h => { const t = document.createElement('div'); t.innerHTML = h; return box.innerHTML.replaceAll(' style=""', '') === t.innerHTML; }, over = async () => { for (let i = 0; i < 100 && box.querySelector('[data-g-far], .g-morph-enter, .g-morph-ghost'); i++) await new Promise(r => setTimeout(r, 50)); };
    Glass.morph.motion(0); await Glass.morph(box, b);
    const rows = [...box.querySelectorAll('[data-g-far]')], row = rows[rows.length >> 1]; row.scrollIntoView({ block: 'center', behavior: 'instant' }); let frames = 0;
    while (row.hasAttribute('data-g-far') && frames < 60) { await new Promise(r => requestAnimationFrame(r)); frames++; }
    const q = row.getBoundingClientRect(), hit = document.elementFromPoint(q.left + 60, q.top + q.height / 2);
    out.jump = frames <= 3 && hit && hit.closest('li') === row ? 'shown' : `after ${frames} frames, over ${hit && hit.outerHTML.slice(0, 60)}`;
    await over(); scrollTo({ top: 0, behavior: 'instant' }); await new Promise(r => setTimeout(r, 100));
    /* a link far down that holds the focus and stays in the list */
    const a = [...box.querySelectorAll('a')].find((x, i) => i > 150 && x.getBoundingClientRect().top > innerHeight * 2 && new RegExp('>' + x.textContent + '<').test(c)); let lost = 0; a.addEventListener('blur', () => lost++); a.focus({ preventScroll: true });
    await Glass.morph(box, c); out.far = box.querySelectorAll('[data-g-far]').length > 500; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r)))); /* the browser takes the focus away as it draws */ out.focus = [lost, document.activeElement === a];
    await Glass.morph(box, b); out.again = box.querySelectorAll('[data-g-far]').length > 500; await Glass.morph(box, few); await over(); out.few = is(few);
    await Glass.morph(box, b); await over(); out.back = is(b);
    return out;
  }, [FLAT(1), FLAT(2), FLAT(0, 30)]);
  await page.close();
  assert.deepEqual(r, { jump: 'shown', far: true, focus: [0, true], again: true, few: true, back: true });
});

test('Glass.morph: a long comparison has a frame of its own, and what the page changes in the box meanwhile is not lost for the update', async () => {
  const page = await open(`<main><section id="r">${FLAT(0, 3000)}</section><ul id="mine"></ul></main>`);
  const r = await page.evaluate(async html => {
    const box = document.querySelector('#r'), was = box.innerHTML, observe = MutationObserver.prototype.observe, out = { frames: -1, same: false }; Glass.morph.motion(0);
    for (const change of [false, true]) {
      let frames = -1; const tick = () => { if (box.innerHTML === was || box.dataset.x) { frames++; requestAnimationFrame(tick); } };
      MutationObserver.prototype.observe = function (t, o) { if (t === box && o.attributeFilter && o.attributeFilter.includes('data-key')) { if (!change) tick(); else queueMicrotask(() => { document.querySelector('#mine').append(box.querySelector('li')); box.querySelector('li a').textContent = 'the page wrote this'; box.querySelector('ol').append(document.createElement('li')); }); } return observe.call(this, t, o); };
      await Glass.morph(box, change ? html[1] : html[0]); MutationObserver.prototype.observe = observe; if (!change) out.frames = frames;
      await new Promise(r => setTimeout(r, 1500));
    }
    const t = document.createElement('div'); t.innerHTML = html[1]; out.same = box.textContent === t.textContent && box.querySelectorAll('li').length === 3000 && document.querySelectorAll('#mine > li').length === 1; return out;   /* the row the page took for itself is not taken back */
  }, [FLAT(1, 3000), FLAT(2, 3000)]);
  await page.close();
  assert.ok(r.frames >= 1, `the page was patched in the task of the comparison: ${JSON.stringify(r)}`); assert.ok(r.same, JSON.stringify(r));
});

test('a watched box whose [data-g-fit] result is written anew: its rows are styled and laid out once, not again after they are measured', async () => {
  const html = (v, long = '') => `<div class="g-stack" data-g-fit><ol class="g-list">${Array.from({ length: 600 }, (_, i) => `<li data-key="${(i * 7 + v) % 600}"><a href="#">word ${(i * 7 + v) % 600}${i ? '' : long}</a></li>`).join('')}</ol></div>`;
  const page = await open(`<main><section id="r" data-g-morph>${html(0)}</section></main>`); await page.waitForTimeout(400);
  const cdp = await page.context().newCDPSession(page), ev = []; cdp.on('Tracing.dataCollected', d => ev.push(...d.value));
  const end = await turn(); await cdp.send('Tracing.start', { categories: 'devtools.timeline', transferMode: 'ReportEvents' });
  const r = await page.evaluate(async ([a, b, c]) => {
    const box = document.querySelector('#r'), nap = t => new Promise(r => setTimeout(r, t)), w = () => { const f = box.querySelector('[data-g-fit]'); f._gFit(); return parseFloat(f.querySelector('.g-list').style.getPropertyValue('--g-text-w')); }, early = [], fit = Glass.fit;
    Glass.fit = b => { early.push(parseFloat(b.querySelector('.g-list').style.getPropertyValue('--g-text-w'))); return fit(b); };   /* the width it has as it comes to be measured: that of the box before it */
    const put = async h => { Glass.morph.motion(0); box.innerHTML = h; await nap(30); const at = parseFloat(box.querySelector('.g-list').style.getPropertyValue('--g-text-w')); await nap(1500); return [at, w()]; };
    const was = w(); return { was, same: await put(a), longer: await put(b), shorter: await put(c), early };
  }, [html(3), html(5, ' and a much longer text'), html(8)]);
  const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; end(); await page.close();
  assert.ok(r.same[0] === r.was && r.same[1] === r.was && r.longer[0] > r.was + 50 && r.longer[1] === r.longer[0] && r.shorter[0] === r.was && r.shorter[1] === r.was, `the columns are not as wide as the words: ${JSON.stringify(r)}`);
  assert.deepEqual(r.early, [r.was, r.was, r.longer[0]], 'a new box is laid out at the default width before it is measured');
  const whole = ev.filter(e => e.name === 'UpdateLayoutTree' && e.ph === 'X' && e.args.elementCount > 1000).length;
  assert.ok(whole <= 3, `${whole} passes over all the rows in three updates`);   /* one for an update, also where the width of the words is another one; it was 6 */
});

test('a list with pills: one row that changes does not lay all the others out again', async () => {
  const rows = (tag) => `<ol class="g-list">${Array.from({ length: 800 }, (_, i) => `<li><span>row ${i}</span><${tag}>${i}</${tag}></li>`).join('')}</ol>`;
  const cost = async tag => { const page = await open(`<main>${rows(tag)}</main>`); const t = await page.evaluate(() => { const l = document.querySelector('ol'), ts = []; for (let i = 0; i < 15; i++) { l.children[300 + i].firstChild.firstChild.nodeValue = 'changed'; const t = performance.now(); void l.offsetHeight; ts.push(performance.now() - t); } return ts.sort((a, b) => a - b)[7]; }); await page.close(); return t; };
  const plain = await cost('b'), pills = await cost('data');
  assert.ok(pills < Math.max(plain, 1) * 6, `one row: ${pills.toFixed(1)} ms with pills, ${plain.toFixed(1)} ms without`);   /* it was 30 against 1.3: the edge of a pill is positioned, and in columns Chrome lays all such parts out again unless a box clips them */
});

const inline = () => ['glass-ui.css', 'glass-morph.css'].map(f => `<style>${fs.readFileSync(path.join(root, f), 'utf8')}</style>`).join('');
const LIST = (n, hide = []) => `<ul class="g-list">${Array.from({ length: n }, (_, i) => `<li${hide.includes(i) ? ' hidden' : ''}><a href="#">row ${i}</a></li>`).join('')}</ul>`;
const columns = page => page.evaluate(() => [...document.querySelectorAll('main > section')].map(s => new Set([...s.querySelectorAll('li:not([hidden], .g-morph-ghost)')].map(l => Math.round(l.offsetLeft))).size));

test('the columns of a short list: the same before the script runs and after it, when rows come and go, and in the frame of an update', async () => {
  const lists = [...Array.from({ length: 14 }, (_, i) => LIST(i + 1)), LIST(5, [2]), LIST(6, [4, 5]), LIST(4, [2]), LIST(20, Array.from({ length: 20 }, (_, i) => i).filter(i => i !== 13 && i !== 16))], want = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 5, 6, 5, 5, 3, 2, 1, 1];
  const page = await browser.newPage({ viewport: { width: 1500, height: 700 } });
  await page.addInitScript(() => { const has = CSS.supports; CSS.supports = (...a) => a[1] === '-apple-system-body' || has.apply(CSS, a); });   /* as Safari says: the kit counts the rows there only */
  await page.goto(file('test/alone.html')); await page.setContent(`<!doctype html><html><head>${inline()}</head><body class="g-root"><main>${lists.map(l => `<section>${l}</section>`).join('')}</main></body></html>`);
  const css = await columns(page);
  await page.addScriptTag({ url: file('glass-ui.js') }); await page.addScriptTag({ url: file('glass-morph.js') });
  assert.deepEqual(await columns(page), css); assert.deepEqual(css.slice(0, 6), want.slice(0, 6)); assert.deepEqual(css.slice(-2), want.slice(-2), 'a filtered list: the third row itself is asked, not any row after it');
  const rules = await page.evaluate(() => [...document.styleSheets].flatMap(s => [...s.cssRules]).filter(r => r.media && /--g-cap: 99/.test(r.cssText)).map(r => r.media.mediaText));
  assert.deepEqual(rules, ['not all'], 'the rules that count rows are off once the script counts them');
  const at = n => css[n - 1];
  await page.evaluate(() => { const ls = document.querySelectorAll('main > section > ul'); ls[1].append(...[1, 2, 3].map(() => ls[0].firstElementChild.cloneNode(true))); ls[5].children[4].hidden = ls[5].children[5].hidden = true; ls[3].lastElementChild.remove(); ls[3].lastElementChild.remove(); });
  let now = await columns(page); assert.deepEqual([now[1], now[5], now[3]], [at(5), at(4), at(2)], 'rows added, hidden and taken out by a script');
  const soon = await page.evaluate(async ([a, b]) => { Glass.morph.motion(0); const ls = document.querySelectorAll('main > section'), n = s => new Set([...s.querySelectorAll('li:not([hidden], .g-morph-ghost)')].map(l => l.offsetLeft)).size;
    await Promise.all([Glass.morph(ls[0], a), Glass.morph(ls[13], b)]); return [n(ls[0]), n(ls[13])]; }, [LIST(6), LIST(3)]);
  assert.deepEqual(soon, [at(6), at(3)], 'in the frame of an update');
  await page.waitForTimeout(900); now = await columns(page); assert.deepEqual([now[0], now[13]], soon, 'and after it'); await page.close();
});
