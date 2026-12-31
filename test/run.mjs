// The browser tests, side by side in one browser and on a faster clock:
//   npm test                   all of them
//   npm test page smoke        only test/page.test.mjs and test/smoke.test.mjs
//   npm test -- -t reel        only the tests with "reel" in their name
//   npm run test:real          the same files by node --test: one after another, each file in its own browser, on the real clock
// A file is cut into parts (neighbours stay together: a test may go on from where the one before it left the page), each a copy of the file with a page of its own.
// A test that fails so is run once more alone with its part on the real clock: only what fails there too is a failure, and it is told ("~").
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AsyncLocalStorage } from 'node:async_hooks';
import { createRequire, syncBuiltinESMExports } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { FREE, wrap } from './fast.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), began = performance.now(), secs = t => ((performance.now() - t) / 1000).toFixed(1) + ' s';
const args = process.argv.slice(2), cut = args.indexOf('-t'), named = cut >= 0 ? args.splice(cut, 2)[1].toLowerCase() : '';
const files = fs.readdirSync(here).filter(f => f.endsWith('.test.mjs') && f !== 'visual.test.mjs' && (!args.length || args.some(a => f.startsWith(path.basename(a).replace(/\.test\.mjs$/, '')))));
/* how a file runs: tests in a part, how many times faster, frames not held to 60 a second (the kit counts the frames it gets) */
const PLAN = { page: [2, 5, 1], address: [2, 5], overflow: [1, 5], smoke: [4, 5], restyle: [1, 5], hash: [3, 5], scrub: [1, 5], tabscroll: [4, 5], spacing: [9, 5], shell: [2, 5], frame: [2, 5], posterror: [2, 5] };

/* a clock of their own: these measure moments shorter than the fast one can tell (1 is the real one). Each is a part by itself */
const OWN = {
  'an answer that differs only by its script': [1], 'typing in it is one request after the pause': [1], 'a select that loads its list (data-load-list): the value': [1],
  'words that change with the numbers': [1], 'a tick that changes the number drums it': [1], 'elapsed and remaining time show their number': [1], 'busy: a quick answer shows nothing': [1],
  'the hover held back while the page animates': [1], 'what changes elsewhere while rows glide': [1], 'a browser that does not keep up': [2, 1],
  'a small change does not restyle the rows': [1], 'numbers that turn in a long list': [1],
};
/* reads a file, no page: what fails fails */
const TEXT = ['the stylesheet keeps its spacing rules', ' minified'];

/* node:test for the files: test() and the hooks go to the part that is being read, chromium.launch to the browser they share */
const nt = createRequire(import.meta.url)('node:test'), run = new AsyncLocalStorage(); let reading = null;
nt.test = (name, o, fn) => { reading.tests.push({ name, fn: fn || o }); };
for (const h of ['before', 'after', 'beforeEach', 'afterEach']) nt[h] = fn => { reading[h].push(fn); };
syncBuiltinESMExports();
const launch = chromium.launch.bind(chromium), BROWSERS = +(process.env.TEST_BROWSERS || 2), own = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}, browsers = {};
chromium.launch = async () => { const { speed, free, slot } = run.getStore(), k = (free ? 'free ' : 'usual ') + slot % BROWSERS; return wrap(await (browsers[k] = browsers[k] || launch({ ...own, args: free ? FREE : [] })), speed); };

let copies = 0;
async function read(file) { reading = { tests: [], before: [], after: [], beforeEach: [], afterEach: [] }; await import(`./${file}?${copies++}`); return reading; }
const limit = (p, ms) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error(`no end after ${ms / 1000} s`)), ms); })]).finally(() => clearTimeout(t)); };

/* one part: a copy of the file, its hooks and the tests with these numbers */
const play = (part, set, out) => run.run(set, async () => {
  const f = part.copy, all = async list => { for (const fn of list) await fn(); }, one = async (i, fn) => { const t = performance.now(), after = []; let error = null; try { await limit(fn({ after: g => after.push(g) }), 90000); } catch (e) { error = e; } try { await all(after); } catch (e) { error = error || e; } out(i, error, performance.now() - t); };
  let broken = null; try { await limit(all(f.before), 60000); } catch (e) { broken = e; }
  for (const i of part.numbers) await one(i, async t => { if (broken) throw broken; await all(f.beforeEach); await f.tests[i].fn(t); await all(f.afterEach); });
  try { await limit(all(f.after), 20000); } catch (e) { /* the page is gone with the browser */ }
});
const pool = async (list, n, each) => { const q = list.slice(); await Promise.all(Array.from({ length: n }, async (_, slot) => { for (let j; (j = q.shift());) await each(j, slot); })); };

const parts = [], results = [];
for (const file of files) {
  const [size = 50, speed = 5, free = 0] = PLAN[file.replace('.test.mjs', '')] || [], first = await read(file), wanted = first.tests.map((t, i) => i).filter(i => !named || first.tests[i].name.toLowerCase().includes(named));
  const own = n => OWN[Object.keys(OWN).find(x => first.tests[n].name.includes(x))], groups = [];
  for (const n of wanted) { const g = groups[groups.length - 1]; if (!g || g.length === size || own(n) || own(g[0])) groups.push([n]); else g.push(n); }
  for (const [i, numbers] of groups.entries()) {
    const mine = own(numbers[0]), [k, f = 0] = mine || [+(process.env.TEST_SPEED || speed), free], part = { file, copy: i ? await read(file) : first, numbers, set: { speed: k, free: f } };
    if (mine) parts.unshift(part); else parts.push(part);
  }
}
const jobs = +(process.env.TEST_JOBS || Math.max(2, Math.round(os.availableParallelism() * 1.3))), slow = [];
await pool(parts, jobs, async (p, slot) => { const t = performance.now(); await play(p, { ...p.set, slot }, (i, error, ms) => results.push({ p, i, file: p.file, name: p.copy.tests[i].name, error, ms })); slow.push([performance.now() - t, p]); });
const first = secs(began), failed = results.filter(r => r.error && !TEXT.some(x => r.name.includes(x)));
await pool(failed, Math.ceil(jobs / 2), async (r, slot) => { r.again = true; await play({ copy: await reread(r.file), numbers: r.p.numbers.filter(i => i <= r.i) }, { speed: 1, free: 0, slot }, (i, error) => { if (i === r.i) r.error = error; }); });
await Promise.all(Object.values(browsers).map(async b => (await b).close()));

if (process.env.TEST_TIMES) { console.log('the first run', first); slow.sort((a, b) => b[0] - a[0]).slice(0, 16).forEach(([ms, p]) => console.log(`  ${(ms / 1000).toFixed(1)} s  ${p.file} ${p.numbers.join()}`)); }
failed.filter(r => !r.error).forEach(r => console.log(`~ ${r.file}: ${r.name} (passed on the real clock)`));
const bad = results.filter(r => r.error);
bad.forEach(r => console.log(`\n✖ ${r.file}: ${r.name}\n${String(r.error.stack || r.error).slice(0, 1800)}`));
console.log(`\n${results.length - bad.length} passed, ${bad.length} failed, ${secs(began)}`);
process.exit(bad.length || !results.length ? 1 : 0);

/* one at a time: read() tells the parts by what is being read */
function reread(file) { const next = (reread.last || Promise.resolve()).then(() => read(file)); reread.last = next.catch(() => {}); return next; }
