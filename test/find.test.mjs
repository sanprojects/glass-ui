// What the kit hides and the browser finds (hidden="until-found"), and the marks on words (glass-mark.js).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = f => ({ path: path.join(root, f) });
let browser;
before(async () => { browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}); });
after(async () => { await browser.close(); });
async function open(body, files = [], init) {
  const page = await browser.newPage();
  if (init) await page.addInitScript(init);
  await page.goto('file://' + path.join(root, 'test/alone.html'));
  await page.evaluate(b => { document.body.className = 'g-root'; document.body.innerHTML = b; }, body);
  await page.addStyleTag(at('glass-ui.css'));
  for (const f of ['glass-ui.js', ...files]) await page.addScriptTag(at(f));
  return page;
}
const LIST = (n, more) => `<ol class="g-list" id="l"${more ? ` data-g-more="${more}"` : ''}>` + Array.from({ length: n }, (_, i) => `<li><span>row ${i + 1}</span></li>`).join('') + '</ol><p id="after">after</p>';
/* the browser tells the page what it found before it shows it */
const found = sel => { document.querySelector(sel).dispatchEvent(new Event('beforematch', { bubbles: true })); };

test('show more: the hidden rows can be found, take no place, and one that is found opens the list', async () => {
  const page = await open(LIST(9, 3)), plain = await open(LIST(3));
  const top = p => p.evaluate(() => document.getElementById('l').getBoundingClientRect().height);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#l > li')].map(l => l.getAttribute('hidden'))), [null, null, null, ...Array(6).fill('until-found')]);
  assert.equal(await top(page), await top(plain));
  assert.equal(await page.evaluate(() => document.querySelectorAll('#l > li:not([aria-hidden])').length), 3);
  await page.evaluate(() => { window.more = 0; document.addEventListener('g:more', e => { window.more += e.detail.expanded ? 1 : 10; }); });
  await page.evaluate(found, '#l > li:nth-child(7)');
  assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('#l > li[hidden]').length, document.querySelector('.g-more button').getAttribute('aria-expanded'), window.more]), [0, 'true', 1]);
  assert.equal(await page.evaluate(() => document.querySelectorAll('#l > li[aria-hidden]').length), 0);
  await page.click('.g-more button');
  assert.equal(await page.evaluate(() => document.querySelectorAll('#l > li[hidden="until-found"]').length), 6);
  await page.close(); await plain.close();
});

test('show more: a browser without until-found gets plain hidden', async () => {
  const page = await open(LIST(9, 3), [], () => { delete HTMLElement.prototype.onbeforematch; });
  assert.deepEqual(await page.evaluate(() => [...new Set([...document.querySelectorAll('#l > li[hidden]')].map(l => l.getAttribute('hidden') + getComputedStyle(l).display))]), ['none']);
  await page.close();
});

test('tabs without a track: the panel that is found becomes the chosen one', async () => {
  const page = await open('<div role="tablist" data-no-scroll><button>A</button><button>B</button></div><div role="tabpanel" id="a">first</div><div role="tabpanel" id="b">second</div>');
  await page.waitForSelector('#b[hidden="until-found"]', { state: 'attached' });
  assert.equal(await page.evaluate(() => document.getElementById('b').getBoundingClientRect().height), 0);
  await page.evaluate(found, '#b');
  assert.deepEqual(await page.evaluate(() => [document.getElementById('a').getAttribute('hidden'), document.getElementById('b').hidden, document.querySelector('[aria-selected="true"]').textContent]), ['until-found', false, 'B']);
  await page.close();
});

test('mark: the words of a text, whatever their stress marks, with nothing put into it', async () => {
  const page = await open('<article id="t">Ле\u0301с, лесом и <b>ЛЕС</b>; ёлка<script>"лес"</script></article><article data-g-mark="лес">лес</article>', ['glass-mark.js']);
  const r = await page.evaluate(() => { const t = document.getElementById('t'), html = t.innerHTML, size = () => CSS.highlights.get('g-mark').size, out = [size()];
    out.push(Glass.mark(t, 'лес'), size(), Glass.mark(t, w => /^лес/.test(w)), size(), Glass.mark(t, 'елка'), Glass.mark(t), size(), t.innerHTML === html); return out; });
  assert.deepEqual(r, [1, 2, 3, 3, 4, 1, 0, 1, true]);
  await page.close();
});

test('mark: a word with a hyphen is one word, or its parts; a text that left the page keeps no marks', async () => {
  const page = await open('<p id="a">из-за леса, лес-батюшка</p><p id="b">лес</p>', ['glass-mark.js']);
  assert.deepEqual(await page.evaluate(() => { const a = document.getElementById('a'), out = [Glass.mark(a, 'из-за'), Glass.mark(a, 'за'), Glass.mark(a, 'лес')]; a.remove(); Glass.mark(document.getElementById('b'), 'лес'); return [...out, CSS.highlights.get('g-mark').size]; }), [1, 1, 1, 1]);
  await page.close();
});

test('mark: without the Highlight API the text stays plain and nothing throws', async () => {
  const page = await open('<article id="t">word</article>', ['glass-mark.js'], () => { delete window.Highlight; });
  assert.equal(await page.evaluate(() => Glass.mark(document.getElementById('t'), 'word')), 0);
  await page.close();
});

test('a cut table cell: one glass tip at the first entry and no native title; a cell with a whole article gets none', async () => {
  const page = await open(`<div style="width:200px"><table><tr><td id="cut">${'a long name '.repeat(8)}</td></tr><tr><td id="text"><ol><li>${'an article '.repeat(60)}</li></ol></td></tr></table></div>`);
  const tip = () => page.evaluate(() => { const t = document.querySelector('.g-tooltip:popover-open'); return [t && t.textContent.length, document.querySelectorAll('td[title]').length]; });
  await page.hover('#cut'); assert.deepEqual(await tip(), ['a long name '.repeat(8).trim().length, 0]);
  await page.hover('#text'); assert.deepEqual(await tip(), [null, 0]);
  await page.close();
});
