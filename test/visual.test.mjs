// How the kit looks: npm run test:visual   (UPDATE_VISUAL=1 npm run test:visual takes what changed as the new look)
// The demo page (index.html) is taken section by section in three variants and compared with the pictures in test/visual/<variant>/<section>.webp (lossless),
// so a change names the section it is in. Animations, the clock and the network are off: a run repeats pixel for pixel.
// The images are compared in the browser (canvas), there is no image library to install. What changed is marked red in <section>.diff.webp next to the picture.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, 'visual'), update = !!process.env.UPDATE_VISUAL;
const url = 'file://' + path.resolve(here, '../index.html');
const variants = {
  'desktop-dark': { viewport: { width: 1400, height: 900 } },
  'desktop-light': { viewport: { width: 1400, height: 900 }, theme: 'light' },
  'phone-dark': { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true },
};
/* nothing is hidden here: without its animation what appears on scrolling (.g-anim-scroll: every section but the first) is simply there, and what the clock drives stands still */
const freeze = `*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; scroll-behavior: auto !important; }`;
const shots = {}, errors = [], pictures = at => fs.readdirSync(at).filter(f => /^[^.]+\.webp$/.test(f)).map(f => f.slice(0, -5));

before(async () => {
  /* a browser for each: in one they wait for each other to be drawn */
  await Promise.all(Object.entries(variants).map(async ([name, { theme, ...opts }]) => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}), at = path.join(dir, name);
    const ctx = await browser.newContext({ ...opts, reducedMotion: 'reduce', locale: 'en-US', timezoneId: 'UTC' }), page = await ctx.newPage();
    page.on('pageerror', e => errors.push(name + ': ' + e.message));
    await page.route(/^https?:/, r => r.abort());   // the web fonts of the font picker: the page itself is in the system's font
    await page.clock.setFixedTime('2026-01-01T12:00:00Z');
    /* what the page does by itself later on (a line that changes every 2.8 s, a button that is done loading after 2.6 s) does not happen: it would be in some runs and not in others */
    await page.addInitScript(theme => { localStorage.setItem('g-theme', theme); const later = window.setTimeout; Math.random = () => 0.5; window.setInterval = () => 0; window.setTimeout = (f, ms, ...a) => ms > 2000 ? 0 : later(f, ms, ...a); }, theme || 'dark');
    await page.goto(url, { waitUntil: 'load' });
    await page.addStyleTag({ content: freeze });
    const parts = await page.evaluate(async () => {
      const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), secs = [...document.querySelectorAll('section.sec')];
      await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); await frame();
      /* the height stands still for ten frames: what the scripts fit after the load is done */
      for (let h = 0, same = 0; same < 10; h = document.documentElement.scrollHeight) { await frame(); same = h === document.documentElement.scrollHeight ? same + 1 : 0; }
      /* each section starts on a whole pixel: a fraction more in one does not move the text of all the ones below it */
      for (const s of secs) { const t = s.getBoundingClientRect().top + scrollY; s.style.marginTop = parseFloat(getComputedStyle(s).marginTop) + Math.ceil(t) - t + 'px'; }
      /* and all of it is drawn anew from where it stands now: what was drawn before it moved by a fraction is rounded one way in one run and the other way in the next */
      const root = document.documentElement; root.style.display = 'none'; root.offsetHeight; await frame(); root.style.display = ''; for (let i = 0; i < 6; i++) await frame();
      const box = secs.map(s => { const r = s.getBoundingClientRect(); return { id: s.id, y: Math.round(r.top + scrollY), end: Math.ceil(r.bottom + scrollY), seen: s.checkVisibility({ opacityProperty: true, visibilityProperty: true }) }; }), all = document.documentElement.scrollHeight;
      return { width: document.documentElement.scrollWidth, list: [{ id: '_top', y: 0, end: box[0].y, seen: true }, ...box, { id: '_bottom', y: box.at(-1).end, end: all, seen: true }].filter(p => p.end > p.y) };
    });
    /* one picture of the whole page, cut into sections when it is compared: a picture of each section makes the browser draw the page every time (15 s and not 6) */
    const whole = (await page.screenshot({ fullPage: true })).toString('base64'); await ctx.close();
    fs.mkdirSync(at, { recursive: true }); const kept = pictures(at);
    shots[name] = { ...parts, changed: await compare(browser, whole, parts.list.map(p => ({ ...p, old: kept.includes(p.id) && fs.readFileSync(path.join(at, p.id + '.webp'), 'base64') }))) };
    await browser.close();
  }));
});

// Each section of the whole picture against the one kept. A pixel differs by more than 3/255 in some channel, or is in only one of the two; the diff picture marks it red on the faded section.
const compare = (browser, whole, list) => browser.newPage().then(async page => {
  try {
    return await page.evaluate(async ([whole, list]) => {
      const load = async s => { const i = new Image(); i.src = 'data:image/' + (s.startsWith('iVBOR') ? 'png' : 'webp') + ';base64,' + s; await i.decode(); return i; };
      const canvas = (w, h) => new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
      const file = async g => { const buf = new Uint8Array(await (await g.canvas.convertToBlob({ type: 'image/webp', quality: 1 })).arrayBuffer());   /* 1: lossless */
        let s = ''; for (let k = 0; k < buf.length; k += 8192) s += String.fromCharCode(...buf.subarray(k, k + 8192)); return btoa(s); };
      const all = await load(whole), changed = [];
      await Promise.all(list.map(async ({ id, y, end, old }) => {
        const W = all.width, H = end - y, cut = canvas(W, H); cut.drawImage(all, 0, -y);
        if (!old) return changed.push({ id, now: await file(cut) });
        const was = await load(old), w = Math.max(W, was.width), h = Math.max(H, was.height), a = canvas(w, h), b = canvas(w, h); a.drawImage(was, 0, 0); b.drawImage(cut.canvas, 0, 0);
        const p = a.getImageData(0, 0, w, h).data, q = b.getImageData(0, 0, w, h).data, p1 = new Uint32Array(p.buffer), q1 = new Uint32Array(q.buffer); let bad = 0, top = h, bottom = 0;
        if (p1.every((v, i) => v === q1[i])) return;
        const out = new ImageData(w, h);
        for (let k = 0; k < p.length; k += 4) {
          if (Math.max(Math.abs(p[k] - q[k]), Math.abs(p[k + 1] - q[k + 1]), Math.abs(p[k + 2] - q[k + 2]), Math.abs(p[k + 3] - q[k + 3])) > 3) { bad++; const row = (k / 4 / w) | 0; if (row < top) top = row; if (row > bottom) bottom = row; out.data.set([255, 0, 0, 255], k); }
          else out.data.set([q[k], q[k + 1], q[k + 2], 70], k);
        }
        if (!bad) return;
        const red = canvas(w, h); red.fillStyle = '#fff'; red.fillRect(0, 0, w, h); red.drawImage(await createImageBitmap(out), 0, 0);
        changed.push({ id, now: await file(cut), diff: await file(red), told: `${bad} pixels, rows ${top}-${bottom}` + (W !== was.width || H !== was.height ? `, it is ${W}x${H} and was ${was.width}x${was.height}` : '') });
      }));
      return changed;
    }, [whole, list]);
  } finally { await page.close(); }
});

for (const name of Object.keys(variants)) {
  test(`every section is there to be compared: ${name}`, () => {
    assert.equal(shots[name].width, variants[name].viewport.width, `${name}: the page is as wide as its window`);
    assert.deepEqual(shots[name].list.filter(p => !p.seen).map(p => p.id), [], `${name}: sections that are not drawn`);
  });
  test(`the page looks as it did: ${name}`, async () => {
    const at = path.join(dir, name), file = id => path.join(at, id + '.webp'), { list, changed } = shots[name], told = [];
    for (const f of fs.readdirSync(at)) if (f.endsWith('.diff.webp')) fs.unlinkSync(path.join(at, f));   // of the run before
    for (const c of changed) {
      if (update) fs.writeFileSync(file(c.id), c.now, 'base64');
      else { if (c.diff) fs.writeFileSync(file(c.id + '.diff'), c.diff, 'base64'); told.push(`${c.id}: ${c.told || 'no picture of it yet'}`); }
    }
    for (const id of pictures(at)) if (!list.some(p => p.id === id)) { if (update) fs.unlinkSync(file(id)); else told.push(`${id}: the section is gone`); }
    if (told.length) assert.fail(`${name}: ${told.length} of ${list.length} sections changed (red in test/visual/${name}/*.diff.webp; UPDATE_VISUAL=1 npm run test:visual accepts it)\n  ${told.join('\n  ')}`);
  });
}
test('the page has no script errors', () => assert.deepEqual(errors, []));
