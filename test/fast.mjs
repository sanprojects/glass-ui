// A faster clock for the browser tests (test/run.mjs): wrap(browser, K) gives a browser whose pages live K times faster.
// Everything a page tells the time by runs so: timers, performance.now, Date, the timestamps of frames, CSS and Web Animations (the timeline of the document),
// and page.waitForTimeout of the tests. A second of the page is then 60 / K frames long: a test that needs more of them takes a browser whose frames are not
// held to 60 a second (FREE), which costs more of the processor.
export const FREE = ['--disable-frame-rate-limit', '--disable-gpu-vsync'];

const clock = K => {
  if (window.__fast) return; window.__fast = K;
  const st = window.setTimeout, si = window.setInterval, raf = window.requestAnimationFrame, perf = performance, now0 = perf.now.bind(perf), D = Date, d0 = D.now(), ric = window.requestIdleCallback;
  const n = () => now0() * K, start = d0 - now0();
  window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / K, ...a);
  window.setInterval = (f, ms, ...a) => si(f, (ms || 0) / K, ...a);
  window.requestAnimationFrame = f => raf(t => f(t * K));
  if (ric) window.requestIdleCallback = (f, o) => ric(f, o && o.timeout ? { timeout: o.timeout / K } : o);
  perf.now = n;
  D.now = () => Math.round(start + n());
  window.Date = new Proxy(D, { construct: (T, a, N) => a.length ? Reflect.construct(T, a, N) : Reflect.construct(T, [D.now()], N), apply: () => new D(D.now()).toString() });
};

/* close() closes only what was opened through it: the browser is one for many test files */
export function wrap(browser, K) {
  const opened = new Set();
  const quicken = async page => {
    if (K === 1) return page;
    const real = page.waitForTimeout.bind(page); page.waitForTimeout = ms => real(ms / K);
    const cdp = await page.context().newCDPSession(page), rate = () => cdp.send('Animation.setPlaybackRate', { playbackRate: K });
    await cdp.send('Animation.enable'); await rate();
    page.on('framenavigated', f => { if (f === page.mainFrame()) rate().catch(() => {}); });
    return page;
  };
  const newContext = async (...a) => {
    const ctx = await browser.newContext(...a), np = ctx.newPage.bind(ctx); opened.add(ctx); ctx.on('close', () => opened.delete(ctx));
    if (K !== 1) { await ctx.addInitScript(clock, K); ctx.setDefaultTimeout(10000); }   /* an action that hangs is told soon: the test is run again on the real clock */
    ctx.newPage = async (...b) => quicken(await np(...b));
    return ctx;
  };
  const newPage = async (...a) => { const ctx = await newContext(...a), p = await ctx.newPage(); p.close = () => ctx.close(); return p; };
  return { newContext, newPage, version: () => browser.version(), contexts: () => [...opened], close: async () => { await Promise.all([...opened].map(c => c.close())); } };
}
