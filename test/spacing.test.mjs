// Spacing test: every gap between sibling boxes in the demo is on the rhythm, and the stylesheet keeps its spacing rules.
//   node --test test/spacing.test.mjs     (needs: npm i && npx playwright install chromium; CHROMIUM_PATH optional)
// Rhythm: --g-gap (16px) between elements, 0 for joined groups, --g-gap-inner (8px) inside one component,
// 4px or less for tight segmented groups (tabs, pager pages, nav links). Dialogs and popovers are opened to be measured.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MEASURE = `(() => {
  const ok = e => { const cs = getComputedStyle(e); if (cs.display==='none'||cs.visibility==='hidden'||cs.position==='absolute'||cs.position==='fixed') return false;
    if (e.hasAttribute('data-g-edit')) return false;   // an in-place field is a word inside running text, not a box on the rhythm
    if (e.closest('svg')) return false;   // the marks of a drawing overlap by design
    if (!e.checkVisibility()) return false;   // the body of a closed <details> keeps its box but is not rendered
    if (/^(SCRIPT|STYLE|TEMPLATE|OPTION|LINK|META|BR|COL|COLGROUP)$/.test(e.tagName)) return false; const r=e.getBoundingClientRect(); return r.width>0&&r.height>0; };
  const path = e => { const p=[]; while(e&&e!==document.body&&p.length<4){ p.unshift(e.tagName.toLowerCase()+(e.className&&typeof e.className==='string'?'.'+e.className.trim().split(/\\s+/)[0]:'')); e=e.parentElement;} return p.join(' > '); };
  const st=document.createElement('style'); st.textContent='*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.append(st);
  document.querySelectorAll('dialog').forEach(d=>{ try{ d.show(); d.style.position='static'; d.style.margin='0'; }catch(e){} }); document.querySelectorAll('[popover]').forEach(d=>{ try{ d.showPopover(); }catch(e){} });
  const roots = [...document.querySelectorAll('.demo, .g-shell, [data-code], dialog, [popover]')].filter(e=>!e.closest('.code, pre'));
  const seen = new Set(), out = [];
  const INNER='.tl > li, .g-player-bar, .g-field, hgroup, .g-empty, .g-file__drop, .g-file__main, .g-file__row, .g-file__item, blockquote, .g-list > li, .g-toast, [data-tile], summary, a, button, label, data, th, td, [role=menu], [role=listbox], [role=option], .g-select__value';
  const TIGHT='[role=tablist], .g-pager__pages, nav > ul, .g-shell__head [role=tablist]';
  const allowedIn = c => c.matches(INNER) ? 8 : (c.matches(TIGHT) ? 'tight' : null);
  const visit = c => { if (seen.has(c) || c.closest('pre,.code,[data-code-src]') || c.matches('.g-chart')) return; seen.add(c);   // a chart lays out its drawing, not boxes
   
    const cs0 = getComputedStyle(c);
    if (cs0.display==='grid' || cs0.display==='inline-grid') { const rg=parseFloat(cs0.rowGap)||0, cg=parseFloat(cs0.columnGap)||0; if (c.children.length>1) { out.push({axis:'gv', gap:rg, allowed:allowedIn(c), at:path(c), a:'grid', b:'rows'}); out.push({axis:'gh', gap:cg, allowed:allowedIn(c), at:path(c), a:'grid', b:'cols'}); } c.querySelectorAll(':scope > *').forEach(visit); return; }
    if (c.closest('tfoot')) return;
    const kids = [...c.children].filter(ok).filter(k=>getComputedStyle(k).float==='none' && k.getAttribute('role')!=='progressbar');
    for (let i=1;i<kids.length;i++){ const a=kids[i-1].getBoundingClientRect(), b=kids[i].getBoundingClientRect();
      const vOverlap = Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top) > 1, hOverlap = Math.min(a.right,b.right)-Math.max(a.left,b.left) > 1;
      let axis=null, gap=null;
      if (hOverlap && vOverlap && !/^(grid|inline-grid)$/.test(getComputedStyle(c).display)) out.push({axis:'overlap', gap:-1, allowed:null, at:path(c), a:path(kids[i-1]).split(' > ').pop(), b:path(kids[i]).split(' > ').pop()});
      if (hOverlap && !vOverlap && b.top >= a.bottom-0.5) { axis='v'; gap=b.top-a.bottom; }
      else if (vOverlap && !hOverlap && b.left >= a.right-0.5) { axis='h'; gap=b.left-a.right; }
      const jc = getComputedStyle(c).justifyContent; const dist = /space-(between|around|evenly)/.test(jc); const allowed = kids[i-1].tagName==='LEGEND' ? 8 : allowedIn(c);
      if (axis && !dist) out.push({axis, gap: Math.round(gap*10)/10, allowed, at: path(c), a: path(kids[i-1]).split(' > ').pop(), b: path(kids[i]).split(' > ').pop()}); }
    for (const k of c.children) visit(k); };
  roots.forEach(visit); return out; })()`;
let browser, found, page; const errors = [];

before(async () => {
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.join(root, 'index.html')); await page.waitForTimeout(1200);
  await page.evaluate(() => Glass.init(document));
  found = await page.evaluate(MEASURE);
});
after(async () => { await browser.close(); });

const onRhythm = r => r.gap === 0 || r.gap === 16 || (r.allowed === 8 && r.gap === 8) || (r.allowed === 'tight' && r.gap <= 4);

test('the whole demo page runs without script errors', () => { assert.deepEqual(errors, []); });

test('the demo has measurable layouts', () => { assert.ok(found.length > 150, 'measured ' + found.length + ' pairs'); });

test('every gap between neighbouring boxes is on the rhythm', () => {
  const bad = found.filter(r => !onRhythm(r)).map(r => `${r.at} [${r.axis}] ${r.a} / ${r.b}: ${r.gap}px`);
  assert.deepEqual(bad, []);
});

test('the stylesheet keeps its spacing rules', () => {
  const css = readFileSync(path.join(root, 'glass-ui.css'), 'utf8');
  // gaps are tokens; only 0 and the tight 2px / 4px steps may be literal
  const literalGaps = [...css.matchAll(/(?<![-\w])(?:row-|column-)?gap:\s*(\d+)px/g)].map(m => m[0]).filter(g => !/\b[024]px/.test(g) && !/--g-gap:/.test(g));
  assert.deepEqual(literalGaps, []);
  // margins are not used for spacing between elements: what is left is optical alignment inside a control (icons, range thumb, underline tabs, chip cross, the last closed fold),
  // the card media bleed, the hairlines of a plain list, the menu separator, the listbox search, the legend (outside the fieldset's flow), the offset of a menu / listbox / tooltip
  // from its anchor, the ruler's distance from the edge (Glass.ruler reads it), the touch padding of an editable field, the space before the unit of an age and .g-prose
  const margins = [...css.matchAll(/(?<![-\w])margin(?:-[a-z]+)*:\s*([^;}]+)/g)].filter(m => !/^(0|auto|0 auto)$/.test(m[1].trim()))
    .map(m => css.slice(0, m.index).split('\n').length + ': ' + m[0].trim());   // the line and the margin: a failure names them
  assert.ok(margins.length <= 23, 'non-zero margins: ' + margins.length + ' (expected the known exceptions, at most 23); a box placed absolutely is moved by its inset, not by a margin:\n' + margins.join('\n'));
});

// Flow: kit blocks dropped into a bare container are one gap apart, and a container with a layout of its own is left alone.
test('a plain div of kit blocks is spaced by --g-gap, a container with its own layout is not spaced twice', async () => {
  const p = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await p.goto('file://' + path.join(root, 'test/alone.html'));
  await p.setContent(`<link rel="stylesheet" href="file://${path.join(root, 'glass-ui.css')}"><body class="g-root">
    <div id="plain"><div class="g-alert">one</div><div class="g-alert g-cluster">two</div><div class="g-stack"><p>a</p><p>b</p></div><ul class="g-list"><li>x</li></ul></div>
    <div id="own" style="display:flex;flex-direction:column;gap:8px"><div class="g-alert">one</div><div class="g-alert">two</div></div>
    <div id="prose" class="g-prose"><div class="g-alert">one</div><p>two</p></div>
    <div id="hid" hidden><div class="g-alert">one</div><div class="g-alert">two</div></div>
    <div id="text"><p>a</p><p>b</p></div>
    <div id="wide"><div class="g-alert">one</div><table style="width:2000px"><tr><td>x</td></tr></table></div></body>`);
  await p.waitForFunction(() => [...document.styleSheets].some(s => s.href && s.href.endsWith('glass-ui.css')));
  await p.waitForTimeout(300);
  const gaps = await p.evaluate(() => Object.fromEntries(['plain', 'own', 'prose', 'text'].map(id => {
    const k = [...document.getElementById(id).children], g = [];
    for (let i = 1; i < k.length; i++) g.push(Math.round(k[i].getBoundingClientRect().top - k[i - 1].getBoundingClientRect().bottom));
    return [id, g]; })));
  assert.deepEqual(gaps.plain, [16, 16, 16]);
  assert.deepEqual(gaps.own, [8]);
  assert.ok(gaps.prose[0] <= 0 || gaps.prose[0] === 17, 'a .g-prose keeps its own rhythm: ' + gaps.prose);
  assert.deepEqual(gaps.text, [0]);   // no kit block: plain paragraphs are the business of .g-prose / .g-stack
  assert.equal(await p.evaluate(() => getComputedStyle(document.getElementById('hid')).display), 'none');
  assert.ok(await p.evaluate(() => document.getElementById('wide').getBoundingClientRect().width <= 800), 'a wide table does not widen the container');
  await p.close();
});

// The ends of a bar: a control stands as far from the left edge as from the right one, a word has more room from the curve, on either side.
test('a bar has the same inset at both ends, and a word at an end has more', async () => {
  const p = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  await p.goto('file://' + path.join(root, 'test/alone.html'));
  const btn = '<button type="button" data-icon="house" aria-label="Home"></button>', word = '<a href="#x">Brand</a>', off = ' data-g-overflow="off"';
  const bars = {
    buttons: [btn + word + `<div>${btn}${btn}</div>`, 12, 12],
    link: ['<a href="#x" role="button" data-icon="house" aria-label="Home"></a>' + word + `<div>${btn}</div>`, 12, 12],
    brand: [word + `<div>${btn}</div>`, 24, 12],
    wordLast: [btn + '<span style="margin-left:auto">12:40</span>', 12, 24],
    words: ['<b>Name</b><small style="margin-left:auto">note</small>', 24, 24],
    inDiv: [`<div style="margin-left:0"><b>Name</b>${btn}</div><div style="margin-left:auto">${btn}<span>note</span></div>`, 24, 24],
    field: [`<span class="g-input-wrap"><input type="text" aria-label="Field"></span><div>${btn}</div>`, 12, 12],
    tabs: [`<span role="tablist"><button aria-selected="true">One</button><button>Two</button></span><div style="margin-left:auto">${btn}</div>`, 12, 12],
    twoTabs: [`<span role="tablist"><button aria-selected="true">One</button><button>Two</button></span><div style="margin-left:0"><span role="tablist"><button aria-selected="true">Real</button><button>Nominal</button></span></div><div style="margin-left:auto">${btn}</div>`, 12, 12],   // tabs in a bar do not take its whole width
    iconNote: [`<span data-icon="house">Note</span>${btn}<div style="margin-left:auto">${btn}</div>`, 24, 12],   // an icon with a word is not a button...
    iconLink: [`<a href="#x" data-icon="house">Home</a><div style="margin-left:auto">${btn}</div>`, 12, 12],   // ...but a link with an icon is
    chip: [`<data>Chip</data><div style="margin-left:auto">${btn}</div>`, 12, 12],
    bareDiv: [`<div style="margin-left:0">Name</div><div style="margin-left:auto">12:40</div>`, 24, 24],
    label: [`<label>Name</label><div style="margin-left:auto">${btn}</div>`, 24, 12],
    hiddenFirst: [`<b hidden>Name</b>${btn}<div style="margin-left:auto">${btn}</div>`, 12, 12],
    wordAfterHidden: [`<small hidden>x</small><b>Name</b><div style="margin-left:auto">${btn}</div><span class="g-busy-bar"></span>`, 24, 12],
  };
  await p.setContent(`<link rel="stylesheet" href="file://${path.join(root, 'glass-ui.css')}"><body class="g-root">` + Object.entries(bars).map(([id, [html]]) => `<nav id="${id}"${off}>${html}</nav>`).join('') + '</body>');
  await p.waitForFunction(() => [...document.styleSheets].some(s => s.href && s.href.endsWith('glass-ui.css')));
  // from the edge of the bar to what is seen: the box of a control, the text of a word
  const measure = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll('nav')].map(nav => {
    const bar = nav.getBoundingClientRect(), all = [...nav.querySelectorAll('button, a, b, span, small, input, data, label, div:not(:has(*))')].filter(e => e.checkVisibility() && !e.matches('.g-busy-bar') && !e.parentElement.closest('button, a, data')).map(e => {
      if (e.matches('button, [role], .g-input-wrap, input, data, a[data-icon]')) return e.getBoundingClientRect();
      const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(), icon = e.matches('[data-icon]') ? e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).paddingLeft) : t.left; return { left: icon, right: t.right, width: t.width }; }).filter(r => r.width);
    return [nav.id, [Math.round(Math.min(...all.map(r => r.left)) - bar.left), Math.round(bar.right - Math.max(...all.map(r => r.right)))]]; })));
  assert.deepEqual(await measure(), Object.fromEntries(Object.entries(bars).map(([id, [, l, r]]) => [id, [l, r]])));
  await p.setViewportSize({ width: 600, height: 900 });   // a narrow screen: a word has 6px more, not 12
  assert.deepEqual(await measure(), Object.fromEntries(Object.entries(bars).map(([id, [, l, r]]) => [id, [l, r].map(x => x === 24 ? 18 : x)])));
  await p.close();
});
