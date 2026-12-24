// What a small change on a page with a long list costs. Chrome keeps one set of "restyle these" for everything a :has() may touch, and one per sibling
// rule: a rule whose styled element is told only by a bare tag (`nav:has(form) > a`) or by nothing (`* + *`) puts every row of every list into it, and each
// class or element that a script adds restyles them all. sanstv.ru/find-words, 24.12.2026: ~3300 elements and 25 ms per change, eight times in one
// animated update of a thousand words. Here the browser itself counts them (the elementCount of UpdateLayoutTree in a trace).
// The second half: Glass.morph leaves the long lists far from the viewport out of the frame an update starts in (data-g-far).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), file = f => 'file://' + path.join(root, f);
let browser;
before(async () => { browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await browser.close(); });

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
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing', transferMode: 'ReportEvents' });
  await page.evaluate(async () => {
    const q = s => document.querySelector(s), m = q('#m'), l = q('#l'), bar = document.createElement('i'), li = document.createElement('li'), h = document.createElement('h2');
    li.innerHTML = '<a href="#n"><span>new</span></a>'; h.textContent = 'x';
    const steps = { 'aria-busy on the box': () => m.setAttribute('aria-busy', 'true'), 'an element put in before the list': () => m.prepend(bar), 'an element taken out': () => bar.remove(), 'a heading before the list': () => m.prepend(h),
      'a class on a row': () => l.children[1].classList.add('g-morph-enter'), 'a row put in': () => l.append(li), 'a row taken out': () => li.remove(), 'an attribute of a checkbox': () => q('#f input').setAttribute('aria-label', 'y') };
    for (const [name, step] of Object.entries(steps)) {
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 30))));
      void document.body.offsetHeight; performance.mark('A:' + name); step(); void document.body.offsetHeight; performance.mark('B:' + name);
    }
  });
  const done = new Promise(r => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done; await page.close();
  const counts = {}; let now = null;
  events.sort((a, b) => a.ts - b.ts).forEach(e => { if (/^A:/.test(e.name)) counts[now = e.name.slice(2)] = 0; else if (/^B:/.test(e.name)) now = null; else if (now && e.ph === 'X' && e.name === 'UpdateLayoutTree') counts[now] += e.args.elementCount; });
  assert.equal(Object.keys(counts).length, 8);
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
      const far = lists().filter(l => l.hasAttribute('data-g-far')), hs = far.map(tall);
      for (let i = 0; i < 100 && box.querySelector('[data-g-far], .g-morph-enter, .g-morph-ghost'); i++) await new Promise(r => setTimeout(r, 50));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const clean = document.createElement('div'); clean.innerHTML = next; box.after(clean);
      out.push({ far: far.length, wrong: far.map((l, i) => [l.dataset.key, hs[i], tall(clean.querySelector(`[data-key=${l.dataset.key}]`))]).filter(x => Math.abs(x[1] - x[2]) > 1),
        left: box.querySelectorAll('[data-g-far]').length, marks: lists().filter(l => /intrinsic/.test(l.getAttribute('style'))).length });
      clean.remove();
    }
    return out;
  }, [groups([[9, 40], [8, 300], [7, 360], [6, 300]]), groups([[9, 12], [8, 150], [7, 400], [6, 380]])]);
  await page.close();
  r.forEach(x => { assert.ok(x.far >= 2, 'lists skipped: ' + JSON.stringify(r)); assert.deepEqual(x.wrong, []); assert.equal(x.left, 0); assert.equal(x.marks, 0); });
});
