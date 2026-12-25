// The demo page (index.html) with only the sections a test file needs: the whole page takes 1.3 s of the processor to open, two sections a third of it.
//   const page = await demo(browser, { width: 1280, height: 900 }, ['forms']);
// The whole page is opened by spacing.test.mjs (it measures every section and tells the script errors).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../index.html');

export function cut(html, keep) {
  const seen = [], out = html.replace(/<section class="sec [^>]*\bid="([\w-]+)"[\s\S]*?<\/section>/g, (all, id) => { seen.push(id); return keep.includes(id) ? all : ''; });
  const lost = keep.filter(id => !seen.includes(id)); if (lost.length) throw new Error('no section in index.html: ' + lost);
  return out;
}

export async function demo(browser, viewport, keep, onerror) {
  const page = await browser.newPage({ viewport });
  if (onerror) page.on('pageerror', onerror);
  const put = (html, a, b) => { if (!html.includes(a)) throw new Error('not in index.html: ' + a); return html.replace(a, () => b); };
  let body = cut(fs.readFileSync(file, 'utf8'), keep);
  /* the script of the page listens to its two dialogs: a page without their section has them empty */
  if (!keep.includes('overlays')) body = put(body, '<script src="glass-ui.js">', '<dialog id="dlg"></dialog><dialog id="dlg2"></dialog><script src="glass-ui.js">');
  /* nobody looks at it: without the moving background and the blur a frame costs a fraction */
  body = put(body, '<script src="glass-waves.js"></script>', '');
  body = put(body, '<div class="scene"', '<style>#scene { display: none; } *, *::before, *::after { backdrop-filter: none !important; }</style>\n<div class="scene"');
  await page.route(u => u.pathname.endsWith('/index.html'), r => r.fulfill({ contentType: 'text/html', body }));
  await page.goto('file://' + file); await page.waitForTimeout(1200);
  return page;
}
