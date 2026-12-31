/*!
 * Glass Morph — animates what changes on a page. No dependencies: a library of its own (glass-morph.js + glass-morph.css). With Glass UI
 * (glass-ui.js) on the page it also measures the kit's [data-g-fit] columns in an update and ends the kit's busy line.
 *
 * Glass.morph(target, next, opts)
 * Replaces the content of `target` with `next` (an element or an HTML string) and animates the difference, for ANY elements at any depth:
 *   - all at once, nothing waits: an element that is gone fades out where it stood (.g-morph-ghost, out of the flow) while the new ones
 *     slide in (.g-morph-enter, one after another), the rest glides to its new place and the box takes its new height; all end together;
 *     one that something comes over (the new one of its place, one that glides there) is gone the moment that shows: never one under another
 *     (glass shows what is under it);
 *   - an element that is in both trees stays the same node, it is patched in place (attributes, text): nothing replays on it, focus, scroll,
 *     what the user typed and animations that run survive;
 *   - an element that is in both trees but stands in another place (a list that was sorted again) glides there from where it stood (opts.move);
 *   - in a text that changed the new words run a wave of colour, left to right (.g-morph-word); a change that adds no word runs it over the whole text;
 *   - a number that became another number (6 -> 13, 63% -> 71%) turns its changed digits like the reels of an odometer: units first, up when it grew,
 *     down when it fell (.g-reel). Also inside a text: when only its numbers changed ("Осталось 5 мин" -> "6 мин") the words around them stay
 *     and each changed number turns. In a short text where words changed too ("1 minute 59 seconds" -> "2 minutes") the numbers still turn, and of the
 *     words only what is new is marked: a new word, or the new end of a word that is the same but for its end (minute|s).
 * Returns a Promise: true when the DOM is patched, false when a newer call for the same target superseded this one.
 * How an old element is paired with a new one (siblings of one parent): 1) by key: opts.key(el), data-key or id (only when it is unique among
 * the siblings; the same id on every row is ignored), otherwise by tag + text (a list row is its word), and with no text by tag + src / href / name /
 * type / data-icon; what is still the same (two of a kind) is told apart by the order among them; 2) the rest, of one tag: containers
 * (with child elements) in order, they are walked into; a single leaf for a single leaf is the same element with another text. A list row (<li>)
 * is paired that way only when nothing but its numbers changed: a row with other words is another row.
 * Only what is on the screen is animated: an element outside the viewport is patched without an animation and takes no part in the stagger.
 * Hidden tab: patched at once. Reduced motion: patched at once, what is new fades in and new words only tint.
 * opts: key(el) -> string | null; keep(el) -> true: an element (of the box) that is paired stays as it is, nothing in it is patched (the form being sent);
 * leave / enter / flash (the wave of a text) / reel / move / height: false switches a part off.
 * What a script built into the page's markup (a UI kit's controls) is not the page's: the new markup does not have it, and it stays as it is.
 *   data-g-part            an element a script put in or runs (a button, a panel, an ad slot another script fills): left where it stands,
 *                          nothing in it is patched, one in the new markup is not put in (the page's stays, alone), and on a watched page
 *                          what changes in it is not animated;
 *   data-g-wrap            a box a script put around elements of the page (a select in its combobox): left where it stands, and what of the
 *                          page is in it (its children that are not parts) is paired and patched as if it stood in its place;
 *   data-g-attrs="a b"     attributes of the element that a script owns (one it set, one it took away): left as they are.
 * Timing: --g-morph-leave, --g-morph-enter, --g-morph-stagger, --g-morph-reel, --g-morph-reel-stagger, --g-morph-move (CSS, on :root or on the target).
 *
 * <div data-g-morph>   whatever a script, a framework or the page changes in it is animated as Glass.morph does (rows go, come in, glide, a
 *                      number turns); its new nodes stay the page's. Glass.watch(el) for a box made later by hand (returns a function that stops).
 * <body data-g-morph>  the whole page: not while it loads, a box with its own data-g-morph in it animates its own changes, what is not content
 *                      is left out (ASIDE: popover, dialog, svg, edited text, aria-hidden), data-g-no-morph leaves a part out.
 * Glass.morphSkip = 'selector'   parts that are not content for it (a UI kit's widgets that run by themselves, what other scripts put in: ads);
 *                                set it before glass-ui.js loads (window.Glass = { morphSkip: '...' }) or add to it later: glass-ui.js adds its own.
 * The animations are CSS (glass-morph.css): .g-morph-enter (what comes in) and .g-morph-ghost (what goes), their timing in custom properties
 * that inherit (--g-morph-d: when, --g-morph-enter / --g-morph-run: how long). A page can move them to a part of the element in its own CSS
 * (an element that fades is a backdrop root: glass, backdrop-filter, in it blurs nothing until the fade ends; let the glass fade itself).
 */
(function (global) {
  'use strict';
  const kit = global.Glass = global.Glass || {};   /* glass-ui.js adds to the same object, whichever of the two comes first (kit.fit, kit.animate, kit.busy are its) */
  const $$ = (sel, root) => [...(root || document).querySelectorAll(sel)];
  /* a [data-g-fit] box of the kit (its columns take the width of the words): measured now, in the reads of an update */
  const fitBox = b => { if (b._gFit) b._gFit(); else if (kit.fit) kit.fit(b); };
  const morph = (() => {
    const SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT']);   /* never paired, never animated */
    const FORM = new Set(['INPUT', 'TEXTAREA', 'SELECT']);               /* the user's value is not touched, they are not walked into */
    const KEEP = new Set(['data-new', 'data-g-new', 'data-g-attrs', 'data-g-far']);    /* entrance markers of the rows; what a script owns; a row that is skipped (parkRows) */
    /* the same but for the mark of a skipped row, which the new markup does not have */
    const equal = (a, b) => {
      if (a.hasAttribute('style') && !b.hasAttribute('style')) { const w = a.style.getPropertyValue('--g-text-w'); if (w) b.style.setProperty('--g-text-w', w); }   /* nor the measure of data-g-fit: the kit's own, not in the new markup */
      const v = a.getAttribute('data-g-far'); if (v === null) return a.isEqualNode(b); b.setAttribute('data-g-far', v); const r = a.isEqualNode(b); b.removeAttribute('data-g-far'); return r;
    };
    const NUM = /^[\d\s., ]*\d[\d\s., ]*%?$/, MAX = 300;   /* a number, with a percent sign after it */
    /* the numbers of a box are the same things with new values only when nothing but digits differs in its text (another row of a list has other words) */
    /* fn takes the parts of an update out of tables, and their columns stay as they are (they were fitted without those parts): no fit after it */
    const sameCols = (ns, fn) => { const ts = new Map(); if (kit.quiet) ns.forEach(n => { const t = n.closest('table'); if (t) ts.set(t, n); }); [...ts.values()].reduce((f, n) => () => kit.quiet(n, f), fn)(); };
    const undigit = e => e.textContent.replace(/[\d\s.,%]/g, '');
    const sameButDigits = (a, b) => undigit(a) === undigit(b);
    /* the paired elements stand in another order than before: they are moved, not only changed */
    const reordered = ps => ps.slice().sort((a, b) => a[0] - b[0]).some((p, k, a) => k && p[1] < a[k - 1][1]);
    const isNum = e => !e.children.length && NUM.test(e.textContent);
    const AUX = /(^|\s)g-morph-ghost(\s|$)/;   /* what fades out of the last update: not content */
    /* the children that are content; a script's part is not, the page's elements in a script's wrap stand in its place */
    /* KIDS: while two trees are paired and neither changes (a watched box's update, the leave phase of Glass.morph), the children of a box and
       the place of each among them are worked out once: path() asks it of every element without a text, and a row of a table of thousands asked it
       of the whole table again (sanstv.ru/admin/online: seconds of script per refresh) */
    let KIDS = null;
    const kids = p => {
      let out = KIDS && KIDS.get(p); if (out) return out;
      out = []; for (const c of p.children) { if (SKIP.has(c.tagName) || AUX.test(c.className) || c.hasAttribute('data-g-part')) continue; if (c.hasAttribute('data-g-wrap')) out.push(...kids(c)); else out.push(c); }
      if (KIDS) KIDS.set(p, out);
      return out;
    };
    const place = (e, p) => { if (!KIDS) return kids(p).indexOf(e); let m = KIDS.get(e.ownerDocument) || new WeakMap(); KIDS.set(e.ownerDocument, m); let at = m.get(p); if (!at) { at = new Map(kids(p).map((c, i) => [c, i])); m.set(p, at); } const i = at.get(e); return i === undefined ? -1 : i; };
    const part = n => !!n && n.nodeType === 1 && n.hasAttribute('data-g-part');
    const up = e => { let p = e.parentElement; while (p && p.hasAttribute('data-g-wrap')) p = p.parentElement; return p; };   /* the parent, a script's wraps left out */
    const later = (el, cls, ms, then) => setTimeout(() => { el.classList.remove(cls); if (!el.className) el.removeAttribute('class'); if (then) then(); }, ms);
    /* the animations of an update start with the first frame drawn after it, up to ~100 ms after the update itself (a large one): what is cleared when they
       are over counts from there, so it neither cuts them short nor lays the page out while they still move */
    const settled = f => requestAnimationFrame(() => requestAnimationFrame(f));
    /* An inactive tab draws nothing, so nothing is animated in it: what changes then is patched at once, and what was moving when the tab went away
       is put at its end at once (an animation in a hidden tab waits and would play when the tab is shown again; a browser may show a hidden tab for
       a moment, to draw its thumbnail). Where things stand is read meanwhile in the background (settle), so the first change once the tab is back
       is animated at once */
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && document.getAnimations) document.getAnimations().forEach(a => { if (a.id === 'g-morph' || /^g-(morph|reel|a-highlight$)/.test(a.animationName || '')) try { a.finish(); } catch (e) { /* one that never ends */ } });
    });
    const quiet = () => document.hidden;
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;   /* less motion: nothing slides, glides or turns; what is new or changed fades */
    /* Does the browser keep up? An update that animates is watched while it plays: how many frames the browser drew (the first two after the update
       are its own layout and are not counted). Under 30 a second, in two updates in a row: one step less motion; five smooth updates in a row: one
       step more again. The steps (MOTION):
         0  all of it
         1  no numbers that turn (their reels run an SVG blur on every frame) and the new words only tint (no blur); no height animation
         2  nothing glides nor fades out where it stood; what is new fades in
         3  nothing is animated: patched at once, as in a hidden tab. A change once a minute plays at step 2, to see whether the browser keeps up again
       The step is kept for the tab (sessionStorage) and shown on <html data-g-motion="1|2|3"> for the page's own CSS; Glass.morph.motion() reads it,
       Glass.morph.motion(n) sets it (a setting of the site, a test) */
    let MOTION = 0, motionAt = 0, BAD = 0, GOOD = 0, gauging = false, RUN = 0, markTimer = 0;   /* RUN: when what the updates play now is over */
    try {
      const nav = performance.getEntriesByType('navigation')[0];
      if (nav && nav.type === 'reload') sessionStorage.removeItem('g-motion');   /* a reload starts at all of it again: the step is the tab's, a reload is the user's retry */
      MOTION = Math.min(3, Math.max(0, parseInt(sessionStorage.getItem('g-motion'), 10) || 0));
    } catch (e) { /* storage off */ }
    /* The page's CSS takes the step between updates only: the step is often told while one plays (the gauge of the last update ends in the next
       one), and its CSS swaps the animation of what comes in (g-morph-fade <-> g-morph-in) and of the new words - a CSS animation whose name changes
       starts again from its first frame: a row that was in jumped back and came in once more */
    const motionMark = () => {
      clearTimeout(markTimer);
      const wait = RUN - performance.now();
      if (wait > 0) { markTimer = setTimeout(motionMark, wait + 20); return; }
      const r = document.documentElement; if (MOTION) r.setAttribute('data-g-motion', String(MOTION)); else r.removeAttribute('data-g-motion');
    };
    function setMotion(m) {
      m = Math.min(3, Math.max(0, m | 0)); BAD = GOOD = 0; motionAt = performance.now();
      if (m === MOTION) return;
      MOTION = m; motionMark();
      try { if (m) sessionStorage.setItem('g-motion', String(m)); else sessionStorage.removeItem('g-motion'); } catch (e) { /* storage off */ }
    }
    if (MOTION) motionMark();
    /* the step an update plays at (at 3, once a minute, 2: a try) */
    const motion = () => MOTION === 3 && !gauging && performance.now() - motionAt > 60000 ? 2 : MOTION;
    const tame = (o, m) => m >= 2 ? Object.assign({}, o, { leave: false, move: false, reel: false, height: false }) : m === 1 ? Object.assign({}, o, { reel: false, height: false }) : o;
    function gauge(ms, probe) {
      if (gauging || quiet()) return;
      gauging = true;
      let from = 0, frames = 0;
      const tick = t => {
        if (quiet()) { gauging = false; return; }   /* hidden meanwhile: it tells nothing */
        if (!from) from = t; else frames++;
        if (t - from < ms) return requestAnimationFrame(tick);
        gauging = false;
        const slow = frames < (t - from) / 33.4;   /* under 30 frames a second on the whole: one long frame (a script of the page, an ad) is not that */
        if (probe) { if (slow) motionAt = performance.now(); else setMotion(2); return; }
        if (slow) { GOOD = 0; if (++BAD >= 2) setMotion(MOTION + 1); }
        else { BAD = 0; if (MOTION && ++GOOD >= 5) setMotion(MOTION - 1); }
      };
      requestAnimationFrame(() => requestAnimationFrame(tick));   /* past the update's own frames */
    }
    /* in the viewport and with a size: one getBoundingClientRect per element, the reads go in a batch */
    const onScreen = r => !!(r.width || r.height) && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
    const inView = el => onScreen(el.getBoundingClientRect());
    /* Before the patch, content the browser skips (in a content-visibility: auto box out of the viewport) is not measured: a read would make it lay all that content out.
       Told by the box (its own rect is there without its content); returns [box, its rect] or null. One per batch of reads: each box is looked up once */
    const skipper = () => {
      const m = new Map();
      return el => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          let v = m.get(p);
          if (v === undefined) { v = false; if (p.hasAttribute('data-g-far')) v = p.getBoundingClientRect(); else if (getComputedStyle(p).contentVisibility === 'auto') { const r = p.getBoundingClientRect(); if (!onScreen(r)) v = r; } m.set(p, v); }
          if (v) return [p, v];
        }
        return null;
      };
    };
    /* The rows of a long list (100 and more) that are out of the viewport, told roughly: one row of 16 is measured, and the rows between two that stand in one
       column (the same left edge), both under the viewport or both above it, are out of it too, without a read of their own: ~60 reads for 1000 rows, and those of the
       rows near the viewport. By the place and not by the number: in five columns row 200 is at the top of the second one. off(e): null when e is to be measured, else the
       rect of the nearer of the two (good for "not on the screen" and which way, not for where); what is in such a row is told by it. One per batch of reads;
       skipped: a skipper, the rows of a box the browser skips are not measured */
    const offscreen = skipped => {
      const out = new Map(), boxes = new Map(), read = new Map(), drawn = r => r.width || r.height;
      const sample = p => {
        const c = p.children, n = c.length, all = [];
        read.set(p, all);
        for (let i = 0, a = c[0].getBoundingClientRect(); i < n - 1;) {
          const k = Math.min(i + 16, n - 1), b = c[k].getBoundingClientRect();
          if (!i) all.push([0, a]); all.push([k, b]);
          if (drawn(a) && drawn(b) && Math.abs(a.left - b.left) <= 1) {
            const r = a.top >= innerHeight && b.top >= innerHeight ? (a.top < b.top ? a : b) : a.bottom <= 0 && b.bottom <= 0 ? (a.bottom > b.bottom ? a : b) : null;
            if (r) for (let j = i; j <= k; j++) out.set(c[j], r);
          }
          i = k; a = b;
        }
      };
      const within = p => {
        if (!p) return null;
        let r = boxes.get(p);
        if (r === undefined) { boxes.set(p, r = within(p.parentElement) || out.get(p) || null); if (!r && p.childElementCount >= 100 && !(skipped && skipped(p.firstElementChild))) sample(p); }
        return r;
      };
      return Object.assign(e => within(e.parentElement) || out.get(e) || null, { read });
    };
    function sig(el) {
      if (FORM.has(el.tagName)) return (el.getAttribute('name') || '') + '|' + (el.getAttribute('type') || '');
      return el.textContent.trim();
    }
    /* a key that is set on purpose is the identity of the element in the whole tree: opts.key(el), data-key, id (an id is unique in a document) */
    function explicitKey(el, o) {
      const k = o.key && o.key(el), d = k != null ? k : el.getAttribute('data-key');
      return d != null && d !== '' ? 'k:' + d : el.id ? 'id:' + el.id : null;
    }
    /* where the element stands, from the container (the box that is morphed) down: TAG[index among the children of its parent]/TAG[...]/... */
    function path(el, root) {
      const p = [];
      for (let e = el; e && e !== root; e = up(e)) p.push(e.tagName + (up(e) ? place(e, up(e)) : ''));
      return p.reverse().join('/');
    }
    /* what an element with no text is told by: the tag, what it points at, and the full path to it, so that no two of them have one key */
    const looks = (el, root) => el.tagName + '|' + ['src', 'href', 'name', 'type', 'data-icon'].map(a => el.getAttribute(a) || '').join('|') + '|' + path(el, root);
    /* The roots of the two trees that are compared (set while a morph runs): the container and the new content */
    let R = null;
    /* the key of every element of a sibling list: a set key, else the tag and the text, else (no text) the tag, what it points at and the path; a key that repeats gets #2, ... */
    function keys(list, o, root) {
      const seen = {}, explicit = [];
      return { explicit, keys: list.map(el => {
        const own = explicitKey(el, o), text = sig(el); explicit.push(own ? (own.startsWith('id:') ? 'id' : 'key') : false);
        const k = own || (text ? el.tagName + '|' + text : looks(el, root));
        seen[k] = (seen[k] || 0) + 1; return k + '#' + seen[k];
      }) };
    }
    /* the same list row or keyed element in the whole old tree and the whole new one: a word that moved to another list (rows grouped by length) is still that word.
       Only what is unique by its key in both trees is paired. G = { map: new element -> old element, claimed: Set of old elements } while a morph runs */
    let G = null;
    function globalPairs(target, next, o) {
      const key = e => { const k = explicitKey(e, o); if (k) return k; const t = e.tagName === 'LI' && sig(e); return t ? 'LI|' + t : null; };   /* a set key or id, else a list row is its text; what repeats is not paired */
      const index = root => { const m = new Map(); root.querySelectorAll('ol > li, ul > li, [data-key], [id]').forEach(e => { const pt = e.closest('[data-g-part]'); if (pt && pt !== root && root.contains(pt)) return; const k = key(e); if (k != null) m.set(k, m.has(k) ? null : e); }); return m; };   /* what is in a script's part is the script's: not paired across the tree */
      const old = index(target), fresh = index(next), g = { map: new Map(), claimed: new Set() };
      fresh.forEach((n, k) => { const e = old.get(k); if (n && e) { g.map.set(n, e); g.claimed.add(e); } });
      return g;
    }
    /* the boxes whose content was all taken out before the patch (what leaves goes first): still boxes, not leaves, when they are paired */
    let HOLLOW = new WeakSet();
    const box = e => e.children.length > 0 || HOLLOW.has(e);
    /* pairs of indexes [old, new] and the unpaired of both sides */
    function match(oldL, newL, o, nums) {   /* nums: a function, asked only when there are numbers left to pair (it reads the text of the whole box) */
      const ok = keys(oldL, o, R && R.old), nk = keys(newL, o, R && R.next), byKey = {}, usedO = {}, usedN = {}, pairs = [], groups = {};
      ok.keys.forEach((k, i) => { byKey[k] = i; });
      nk.keys.forEach((k, j) => { if (k in byKey) { pairs.push([byKey[k], j]); usedO[byKey[k]] = usedN[j] = 1; } });
      const foreign = [];   /* [new index, the old element of another parent that it is] */
      if (G) {
        const at = new Map(oldL.map((e, i) => [e, i]));
        newL.forEach((n, j) => {
          const e = !usedN[j] && G.map.get(n), i = e && at.has(e) ? at.get(e) : -1;
          if (i >= 0 && !usedO[i]) { pairs.push([i, j]); usedO[i] = usedN[j] = 1; } else if (e && i < 0) { foreign.push([j, e]); usedN[j] = 1; }
        });
        oldL.forEach((e, i) => { if (!usedO[i] && G.claimed.has(e)) usedO[i] = 1; });   /* it goes to its new place, it is not removed here */
      }
      const grp = el => groups[el.tagName] || (groups[el.tagName] = { o: [], n: [] });
      /* an id is a key only against the same id: an element whose id is not on the other side (one a script gave, as a UI kit gives its tabs)
         is paired as one with none, by its kind, text and place; a data-key (or opts.key) is a key the page set, it pairs only with itself */
      const loose = (x, i) => x.explicit[i] !== 'key';
      oldL.forEach((el, i) => { if (!usedO[i] && loose(ok, i) && !FORM.has(el.tagName)) grp(el).o.push(i); });
      newL.forEach((el, j) => { if (!usedN[j] && loose(nk, j) && !FORM.has(el.tagName)) grp(el).n.push(j); });
      Object.keys(groups).forEach(tag => {
        const g = groups[tag], oc = g.o.filter(i => box(oldL[i])), nc = g.n.filter(j => newL[j].children.length);
        /* boxes are walked into in order, but only a box of the same kind (its first class): a list does not turn into the "nothing found" card */
        const kind = e => e.classList[0] || '', queue = new Map();
        /* a list row is its text: a row with other words is another row (it slides in, the old one out), not this one with a new text; only its numbers may change (a counter).
           Two elements that each have an id, another one, are two things: never one by its place (sanstv.ru/admin/online: a visitor's row that came from
           far below, not read before, was paired with the row of a visitor who left, and glided from that one's place) */
        const same = (a, b) => !(a.id && b.id && a.id !== b.id) && (a.tagName !== 'LI' || sameButDigits(a, b));
        /* the first of the new ones that is the same thing (same, above), from a queue of those with its words: not each old row against each new one
           (400 changed rows of a list of 1000: 80 ms of the frame an update starts in) */
        const bin = e => kind(e) + (e.tagName === 'LI' ? '|' + undigit(e) : '');
        nc.forEach(j => { const b = bin(newL[j]), q = queue.get(b); if (q) q.push(j); else queue.set(b, [j]); });
        oc.forEach(i => { const q = queue.get(bin(oldL[i])), id = oldL[i].id, k = !q || !q.length ? -1 : id ? q.findIndex(j => !newL[j].id || newL[j].id === id) : 0; if (k >= 0) { const j = q.splice(k, 1)[0]; pairs.push([i, j]); usedO[i] = usedN[j] = 1; } });
        const ol = g.o.filter(i => !usedO[i]), nl = g.n.filter(j => !usedN[j]);
        const one = ol.length === 1 && nl.length === 1 && same(oldL[ol[0]], newL[nl[0]]) && (kind(oldL[ol[0]]) === kind(newL[nl[0]]) || (!oldL[ol[0]].children.length && !newL[nl[0]].children.length));   /* one for one: a leaf, or a box of the same kind */
        if (one) { pairs.push([ol[0], nl[0]]); usedO[ol[0]] = usedN[nl[0]] = 1; }
        else if (ol.length && nl.length && nums()) {   /* a row of numbers (<data>63%</data><data>13</data>): the numbers that changed are the same elements, in order, so their digits turn */
          const on = ol.filter(i => isNum(oldL[i])), nn = nl.filter(j => isNum(newL[j]));
          /* a percent is not a count: the numbers of one class go together */
          new Set(on.map(i => oldL[i].className)).forEach(c => {
            const oi = on.filter(i => oldL[i].className === c), nj = nn.filter(j => newL[j].className === c);
            for (let k = 0; k < Math.min(oi.length, nj.length); k++) { if (!same(oldL[oi[k]], newL[nj[k]])) continue; pairs.push([oi[k], nj[k]]); usedO[oi[k]] = usedN[nj[k]] = 1; }
          });
        }
      });
      return { pairs, foreign, oldL, newL, removed: oldL.filter((_, i) => !usedO[i]) };
    }
    /* phase 1: the old elements that have no pair in the new tree (the top one of a removed subtree) */
    function collect(op, np, o, out, moved, paired) {
      const m = match(kids(op), kids(np), o, () => sameButDigits(op, np));
      paired.set(op, [np, m]);   /* reconcile takes it from here: what has no pair is taken out by then, the pairs are the same */
      out.push(...m.removed);
      if (moved) m.pairs.forEach(([i]) => moved.add(m.oldL[i]));   /* on a level that changes the others may be pushed: their rects are read before the DOM is touched (apply) */
      m.pairs.forEach(([i, j]) => { const a = m.oldL[i], b = m.newL[j]; if (!FORM.has(a.tagName) && !(o.keep && o.keep(a)) && !equal(a, b)) collect(a, b, o, out, moved, paired); });
    }
    function syncAttrs(a, b) {
      const form = FORM.has(a.tagName), own = a.getAttribute('data-g-attrs'), mine = own ? own.split(/\s+/) : [];   /* a script's: left as they are */
      [...b.attributes].forEach(x => { if (!(form && /^(value|checked|selected)$/.test(x.name)) && !mine.includes(x.name) && a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value); });
      [...a.attributes].forEach(x => {
        if (b.hasAttribute(x.name) || KEEP.has(x.name) || mine.includes(x.name) || (x.name === 'style' && a.classList.contains('g-morph-enter'))) return;
        if (x.name === 'style' && a.style.getPropertyValue('--g-text-w')) { const w = a.style.getPropertyValue('--g-text-w'); a.removeAttribute('style'); a.style.setProperty('--g-text-w', w); return; }   /* the measure of data-g-fit is the kit's own, it is not in the new markup and nothing would measure it again */
        a.removeAttribute(x.name);
      });
    }
    /* the SVG filters of the reels: Gaussian blur along Y only, in 3 strengths; added to the page on the first reel */
    function blurFilters() {
      if (document.getElementById('g-reel-blur-1')) return;
      document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute">' +
        [1.5, 3, 5].map((v, i) => `<filter id="g-reel-blur-${i + 1}" x="-20%" y="-50%" width="140%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="0 ${v}"/></filter>`).join('') + '</svg>');
    }
    /* A table of thousands of cells, a list of 100 rows and more: a digit that comes or goes does not widen / narrow its cell during the run (max-width lays the whole table or list out
       every frame: ~12 ms at 4000 rows of a table, ~35 ms at 800 rows of a list in columns, for two such digits): it stands at its full width (the board is .g-reel--still), the digits turn as before */
    const huge = board => {
      const t = board.closest('table'); if (t) return t.rows.length * (t.rows[0] ? t.rows[0].cells.length || 1 : 1) >= 2000;
      for (let p = board.parentElement; p; p = p.parentElement) if (p.childElementCount >= 100) return true;
      return false;
    };
    const el = (cls, text) => { const e = document.createElement('span'); e.className = cls; if (text != null) e.textContent = text; return e; };
    /* Replaces the text node `t` (a number) with a board of reels that shows `to` at the end. The characters are aligned to the right and a reel runs only
       where the digit changed. When it is over, the board is a plain text node again. */
    const lineOf = e => { const cs = getComputedStyle(e); return parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 16) * 1.25; };
    function reel(t, to, T, line) {   /* line: the height of a line of its host, when it was read before the patch */
      blurFilters();
      const from = t.nodeValue, n = Math.max(from.length, to.length), a = from.padStart(n, '\0'), b = to.padStart(n, '\0');
      const up = !(parseFloat(to.replace(/[^\d.]/g, '')) < parseFloat(from.replace(/[^\d.]/g, '')));   /* the number grew, or there was none: the reels run up */
      const board = el('g-reel'); if (line > 0) board.style.setProperty('--g-reel-h', line + 'px'); board.setAttribute('aria-label', to.trim()); board.setAttribute('role', 'text');
      let changed = 0;
      for (let i = n - 1; i >= 0; i--) {   /* right to left: the units run first */
        const o = a[i] === '\0' ? '' : a[i], c = b[i] === '\0' ? '' : b[i], cell = el('g-reel__cell'), size = el('g-reel__size', c || o || ' '), d = changed * T.reelStagger + 'ms';
        cell.setAttribute('aria-hidden', 'true'); cell.appendChild(size);
        if (o !== c && (o === '' || c === '')) { cell.classList.add('g-reel__cell--' + (o === '' ? 'new' : 'gone')); cell.style.setProperty('--g-reel-d', d); }
        if (o !== c && /^\d?$/.test(o) && /^\d?$/.test(c)) {   /* digit to digit (or to nothing): a sign never turns */
          /* the digits the reel passes, as an odometer counts (9 -> 3 goes 9, 0, 1, 2, 3); a digit that appears or goes away: blank -> digit */
          const seq = [o];
          if (o !== '' && c !== '') { for (let k = 0, d2 = +o; k < 10 && d2 !== +c; k++) { d2 = (d2 + (up ? 1 : 9)) % 10; seq.push(String(d2)); } } else seq.push(c);
          if (!up) seq.reverse();   /* the strip always runs up through its list; to go down it is listed the other way round */
          const strip = el('g-reel__strip g-reel__strip--' + (up ? 'up' : 'down'));
          seq.forEach(ch => { const r = document.createElement('i'); r.textContent = ch; strip.appendChild(r); });
          strip.style.setProperty('--g-reel-n', seq.length - 1); strip.style.setProperty('--g-reel-d', d);
          cell.appendChild(strip); changed++;
        } else { size.style.visibility = 'visible'; size.textContent = c || o; }   /* the same character, or a separator that appeared / went away */
        board.insertBefore(cell, board.firstChild);
      }
      /* once it is in the DOM: it measures itself (a cell is as tall as a line of its host; a digit that comes or goes, as wide as it is) and returns
         what it writes. All the boards of an update read first and write after: a read after a write would lay the page out again, once per board
         (sanstv.ru/admin/online: a table of thousands of rows, a few dozen numbers turning, ~4 s of layout) */
      board._arm = () => {   /* a height that was right already is not written again, a width that will not be animated is not read: each of them is one more layout of the whole list */
        const h = board.parentElement ? lineOf(board.parentElement) : 20, cells = $$('.g-reel__cell--new, .g-reel__cell--gone', board), still = cells.length && huge(board);
        const ws = still ? [] : cells.map(c => [c, c.firstChild.getBoundingClientRect().width]);
        return () => { if (h !== line) board.style.setProperty('--g-reel-h', h + 'px'); if (still) board.classList.add('g-reel--still'); ws.forEach(([c, w]) => c.style.setProperty('--g-reel-w', w + 'px')); };
      };
      board._at = () => board.parentNode;
      board._plain = () => { const p = board.parentNode; p._gRun = null; p.replaceChild(document.createTextNode(to), board); p.normalize(); };   /* normalize: the text around a number that turned is one text again */
      board._finish = () => plainAgain([board]);
      settled(() => { if (board.parentNode) finishTogether(board, T.reel + Math.max(changed - 1, 0) * T.reelStagger + 60); });
      return board;
    }
    /* What an update marked in the texts (the boards, the lit words) becomes plain text in one go, with the last of it; the lit words of an update whose numbers still turn wait for them.
       It looks the same (a board that stands, a word whose wave is over); one by one, each of them had the whole list laid out once more (180 numbers in a list of 800 rows:
       a dozen frames of ~30 ms, one after another). A mark: _at() the element its text is in (nothing when it is over), _plain() puts the text back */
    function plainAgain(marks) {
      const on = marks.filter(m => m._at()), ps = [...new Set(on.map(m => m._at()))]; if (!on.length) return;
      sameCols(ps, () => on.forEach(m => { if (m._at()) m._plain(); })); ps.forEach(unseen);
    }
    let ending = null; const ends = new Set();   /* the marks of this frame; those that wait for their end */
    function finishTogether(mark, ms) {
      if (!ending) {
        const e = ending = { marks: [], ms: 0, took: false };
        ends.add(e);
        setTimeout(() => { ending = null; setTimeout(() => {
          ends.delete(e);
          const next = e.took ? null : [...ends].pop();   /* once only: updates one after another would hold the marks for ever */
          if (next) { next.took = true; next.marks.push(...e.marks); } else plainAgain(e.marks);
        }, e.ms); });
      }
      ending.marks.push(mark); ending.ms = Math.max(ending.ms, ms);
    }
    /* A text in which only numbers changed ("5 мин" -> "6 мин", "Загружено 3 из 10" -> "Загружено 4 из 10"): the words and separators around the numbers stay,
       and each number that changed turns as a reel. The split keeps the numbers: the odd places of it are numbers, the even ones the text between them.
       Returns the two splits, or null when a word or a separator differs (the text is then marked, as words are). */
    const NUMBER = /(\d[\d\s.,]*\d|\d)/;
    function numSplit(from, to) {
      const a = from.split(NUMBER), b = to.split(NUMBER);
      if (a.length !== b.length || a.length < 3) return null;
      for (let i = 0; i < a.length; i += 2) if (a[i] !== b[i]) return null;
      return [a, b];
    }
    /* the new text as nodes: the text pieces as they are, a number that changed as a board. frag holds them, nodes and boards are the same things */
    function reelsOf([a, b], T, line) {
      const frag = document.createDocumentFragment(), nodes = [], boards = [];
      a.forEach((x, i) => {
        let n;
        if (i % 2 === 0 || x === b[i]) { if (!x) return; n = document.createTextNode(x); }
        else { n = reel(document.createTextNode(x), b[i], T, line); boards.push(n); }
        nodes.push(n); frag.appendChild(n);
      });
      return { frag, nodes, boards };
    }
    /* A text that changed: what is new in it runs a wave of colour, left to right (.g-morph-word, a span for a moment); the rest stays plain text.
       Only the new words are marked, the words both texts start and end with are not: a log written again with a line more waves its new tail.
       A text where nothing is new (words went away) or that is too long to compare is marked whole. Returns the fragment for the old node `t`,
       or null when the new text is empty. Several marked parts make one wave: each starts where it stands in the text (--g-wave-at, 0..1). */
    /* the kit put its text back (a board that turned, marked words): no change for the boxes that watch it. Seen, the merge of the text nodes
       (normalize) would tell a part of the text as the text the element had, and the words would light up again and again */
    function unseen(node) { WATCHED.forEach(W => { if (W.box.contains(node)) W.mo.takeRecords(); }); }
    function words(t, to, ctx) {
      const a0 = t.nodeValue.split(/(\s+)/), b = to.split(/(\s+)/);
      if (!to.trim()) return null;
      /* the words both texts start and end with are the same words: only what is between them is compared (a text that grows, a log written
         again with a line more, marks its new tail however long it is) */
      let p = 0, q = 0;
      while (p < a0.length && p < b.length && a0[p] === b[p]) p++;
      while (q < a0.length - p && q < b.length - p && a0[a0.length - 1 - q] === b[b.length - 1 - q]) q++;
      const a = a0.slice(p, a0.length - q), m = b.length - p - q;
      let fresh = new Array(b.length).fill(false);
      if (a.length * m <= 40000) {
        const L = Array.from({ length: a.length + 1 }, () => new Uint16Array(m + 1));   /* the longest common run of words */
        for (let i = a.length - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[p + j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
        for (let i = 0, j = 0; j < m;) { if (i < a.length && a[i] === b[p + j]) { i++; j++; } else if (i < a.length && L[i + 1][j] >= L[i][j + 1]) i++; else fresh[p + j++] = true; }
        const word = j => fresh[j] && b[j].trim() !== '';
        b.forEach((x, j) => { if (!x.trim()) fresh[j] = j > 0 && j < b.length - 1 && word(j - 1) && word(j + 1); });   /* a space joins two new words (one wave over the phrase), it does not stand alone */
        if (!b.some((x, j) => word(j))) fresh = fresh.fill(true);
      } else fresh = fresh.fill(true);
      const frag = document.createDocumentFragment(), spans = [];
      const total = to.length || 1;
      let run = '', on = null, at = 0, pos = 0;
      const out = () => { if (!run) return; if (on) { const s = mark(run, at / total); spans.push(s); frag.appendChild(s); } else frag.appendChild(document.createTextNode(run)); run = ''; };
      b.forEach((x, j) => { if (fresh[j] !== on) { out(); on = fresh[j]; at = pos; } run += x; pos += x.length; });
      out();
      lightUp(t.parentElement, spans, ctx);
      return frag;
    }
    /* the marked parts of a text become plain text again, all together, when their wave is over */
    function lightUp(host, spans, ctx) {
      let over = false;
      const lit = { _at: () => over ? null : host, _plain: () => { over = true; host._gRun = null; spans.forEach(s => { if (s.parentNode) s.replaceWith(document.createTextNode(s.textContent)); }); if (host.isConnected) host.normalize(); } };   /* plain text again, one node */
      const finish = () => plainAgain([lit]);
      finishTogether(lit, ctx.T.word + 60);
      spans.forEach(s => { s._finish = finish; });
      ctx.words.push([host, finish]);
    }
    /* A short text in which words changed with the numbers ("1 minute 59 seconds" -> "2 minutes"): a number is paired with the number it was and turns, a number that
       came turns in from nothing, and only what is new of the words is marked (minute|s). The pairs are the best alignment of the two texts: the same piece, then
       a word with another end, then a number with a number. Returns what reelsOf returns; null when no number changed, or when the text is long or has many of
       them (a log, a list in one text): a board is a dozen nodes, words() marks such a text for less. */
    const PIECES = /(\d[\d\s.,]*\d|\d|\s+)/, SHORT = 200, WORD = /^\p{L}+$/u, digit = x => /^\d/.test(x);
    const stem = (x, y) => { let k = 0; while (k < x.length && x[k] === y[k]) k++; return k >= 3 && k * 2 >= Math.max(x.length, y.length) && WORD.test(x) && WORD.test(y) ? k : 0; };   /* how much of the word stays */
    function turned(from, to, o, ctx, host, line) {
      if (from.length > SHORT || to.length > SHORT || !/\d/.test(from) || !/\d/.test(to)) return null;
      const a = from.split(PIECES).filter(x => x.trim()), all = to.split(PIECES).filter(Boolean), b = all.filter(x => x.trim()), n = a.length, m = b.length;
      const like = (x, y) => x === y ? 4 : digit(x) && digit(y) ? 2 : stem(x, y) ? 3 : 0;
      const best = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1)), was = [];   /* was: the old piece of each new one */
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) { const l = like(a[i], b[j]); best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], l && l + best[i + 1][j + 1]); }
      for (let i = 0, j = 0; i < n && j < m;) { const l = like(a[i], b[j]); if (l && best[i][j] === l + best[i + 1][j + 1]) was[j++] = a[i++]; else if (best[i][j] === best[i + 1][j]) i++; else j++; }
      const turns = b.filter((x, j) => digit(x) && was[j] !== x).length;
      if (!turns || turns > 12) return null;
      const frag = document.createDocumentFragment(), nodes = [], boards = [], spans = [];
      let run = '', on = false, at = 0, pos = 0, j = 0;
      const add = e => { nodes.push(e); frag.appendChild(e); return e; };
      const out = () => { if (run) { if (on) spans.push(add(mark(run, at / to.length))); else add(document.createTextNode(run)); } run = ''; };
      const say = (x, lit) => { if (!x) return; if (lit !== on) { out(); on = lit; } if (!run) at = pos; run += x; pos += x.length; };
      const isNew = k => k < m && was[k] === undefined && !digit(b[k]);
      all.forEach(x => {
        if (!x.trim()) return say(x, on && !!run && isNew(j));   /* a space joins two new words, as in words() */
        const old = was[j++];
        if (digit(x) && old !== x) { out(); boards.push(add(reel(document.createTextNode(old || ''), x, ctx.T, line))); pos += x.length; return; }
        const k = old === x ? x.length : old === undefined ? 0 : stem(old, x);
        say(x.slice(0, k), false); say(x.slice(k), o.flash !== false);
      });
      out();
      if (spans.length) lightUp(host, spans, ctx);
      return { frag, nodes, boards };
    }
    /* a marked part of a text: the text itself, in a span the stylesheet runs the wave over; --g-wave-at (0..1) is where in the text it starts */
    function mark(text, at) {
      const s = el('g-morph-word', text);
      s.style.setProperty('--g-wave-at', at.toFixed(3));
      return s;
    }
    const faraway = (ctx, el) => { if (ctx.far) for (let p = el; p; p = p.parentElement) if (ctx.far.has(p)) return true; return false; };
    /* phase 2: patch `op` (live) to look like `np` */
    function reconcile(op, np, o, ctx) {
      const had = ctx.paired && ctx.paired.get(op), m = had && had[0] === np ? had[1] : match(kids(op), kids(np), o, () => sameButDigits(op, np)), { oldL, newL } = m, pairOf = new Map(), oldTexts = [...op.childNodes].filter(n => n.nodeType === 3);
      /* where they stood: ctx.flush slides them from there; read before the patch (ctx.pre), a read here would lay the half-patched page out again */
      if (ctx.play && o.move !== false) {
        const live = m.pairs.length > 1 && reordered(m.pairs);   /* not read before (no leave phase): only a reordered level reads here */
        m.pairs.forEach(([i]) => { const e = oldL[i]; if (FORM.has(e.tagName) || ctx.moves.has(e)) return; const r = ctx.pre.get(e) || (live ? e.getBoundingClientRect() : null); if (r) ctx.moves.set(e, r); });
      }
      m.pairs.forEach(([i, j]) => pairOf.set(newL[j], oldL[i]));
      m.foreign.forEach(([j, e]) => pairOf.set(newL[j], e));
      /* what goes before the cursor is gathered in a fragment and put in with one insert: fewer mutations of the live tree (and fewer records for observers) */
      let cursor = op.firstChild, batch = null;
      const put = () => { if (batch) { op.insertBefore(batch, cursor); batch = null; } };
      /* an element of the page in a script's wrap: the wrap is what is put in place (once), the element stays in it */
      const carrier = n => { for (let c = n; c.parentElement; c = c.parentElement) { if (c.parentElement === op) return c; if (!c.parentElement.hasAttribute('data-g-wrap')) return n; } return n; };
      const placed = new Set();
      let came = 0;   /* how many of its children are new or in another place */
      [...np.childNodes].forEach(nk => {   /* the new children are taken out of `np` as they are placed: a copy */
        if (part(nk)) return;   /* a script's part in the new markup (an ad slot printed with every answer) is not put in: the one on the page is the script's */
        let node = nk;
        if (nk.nodeType === 1 && !SKIP.has(nk.tagName)) {
          if (pairOf.has(nk)) {
            node = pairOf.get(nk);
            if (!equal(node, nk) && !(o.keep && o.keep(node))) { syncAttrs(node, nk); if (!FORM.has(node.tagName)) reconcile(node, nk, o, ctx); }
          } else {
            const rows = G ? [...nk.querySelectorAll('li, [data-key]')] : [], fresh = [];
            rows.forEach(n => {   /* a new box with rows that are old rows: the old ones come to it, they are not drawn again */
              const e = G.map.get(n);
              if (!e || e === n) return fresh.push(n);
              if (!equal(e, n) && !(o.keep && o.keep(e))) { syncAttrs(e, n); if (!FORM.has(e.tagName)) reconcile(e, n, o, ctx); }
              n.replaceWith(e);
            });
            /* animated after, if it is in the viewport (ctx.flush); a box that took old rows does not come in itself (they glide to it), only its new rows do */
            if (ctx.play) { if (fresh.length < rows.length) { const set = new Set(fresh); ctx.entering.push(...fresh.filter(n => { for (let p = n.parentElement; p && p !== nk; p = p.parentElement) if (set.has(p)) return false; return true; })); } else ctx.entering.push(node); }
          }
        } else if (nk.nodeType === 3) {
          const t = oldTexts.shift();
          if (t) {
            node = t;
            if (t.nodeValue !== nk.nodeValue) {
              const host = t.parentElement, turns = ctx.play && o.reel !== false && host && /\d/.test(t.nodeValue) && (ctx.view ? ctx.view.get(host) : inView(host)), line = ctx.view && ctx.view.get(host);
              const parts = turns ? numSplit(t.nodeValue, nk.nodeValue) : null, d = parts ? reelsOf(parts, ctx.T, line) : turns ? turned(t.nodeValue, nk.nodeValue, o, ctx, host, line) : null;   /* the numbers turn, the text around them stays */
              if (d) { node = d.frag; (ctx.arms || (ctx.arms = [])).push(...d.boards); }   /* the old node stays at the cursor and goes below */
              else if (ctx.play && o.flash !== false && t.parentElement && !faraway(ctx, t.parentElement) && (node = words(t, nk.nodeValue, ctx))) { /* the new words (the whole text when none is new) are marked; the old node goes below */ }
              else { node = t; t.nodeValue = nk.nodeValue; }
            }
          }
        }
        const at = node.nodeType === 1 ? carrier(node) : node;
        if (at !== node) { if (placed.has(at)) return; placed.add(at); }
        while (part(cursor)) cursor = cursor.nextSibling;   /* a script's part stays where it stands */
        if (at === cursor) { put(); cursor = cursor.nextSibling; }
        else { if (at.nodeType === 1) came++; (batch || (batch = document.createDocumentFragment())).appendChild(at); }
        if (node._arm) (ctx.arms || (ctx.arms = [])).push(node);   /* a reel measures itself once it is in the page: after the patch, all together */
      });
      put();
      while (cursor) { const next = cursor.nextSibling; if (!part(cursor)) op.removeChild(cursor); cursor = next; }
      if (op.childElementCount >= LONG && came * 4 >= op.childElementCount) (ctx.long || (ctx.long = [])).push(op);   /* parkRows */
    }
    /* What leaves does not hold the update up: it is put back where it stood, in its own parent but out of the flow (it pushes nothing),
       and fades out while the new content comes in and the rest glides. list: [element, parent, x, y, width, height, the parent is static] (all read before the patch:
       a read here, after the writes of the update, would make the page work out its styles once more). They fade out in `ms` and are taken away, all at once,
       at `until`: taking one away lays the page out, so they go when nothing moves any more, and in one go. Each starts with the new one of the
       place it stood (wave: viewport x, y -> ms of delay), on the same curve (ease) and the same way (to the right), and fades out in run(delay) ms. */
    /* the progress of a CSS easing at time x (0..1): cubic-bezier(x1, y1, x2, y2) or a keyword; anything else is taken as linear */
    function bezier(css) {
      const k = { ease: [.25, .1, .25, 1], 'ease-in': [.42, 0, 1, 1], 'ease-out': [0, 0, .58, 1], 'ease-in-out': [.42, 0, .58, 1] }, m = /cubic-bezier\(([^)]*)\)/.exec(css);
      const v = m ? m[1].split(',').map(Number) : k[css.trim()];
      if (!v || v.length !== 4 || v.some(isNaN)) return x => x;
      const at = (a, b, t) => 3 * a * (1 - t) * (1 - t) * t + 3 * b * (1 - t) * t * t + t * t * t;
      return x => { let lo = 0, hi = 1; for (let i = 0; i < 24; i++) { const t = (lo + hi) / 2; if (at(v[0], v[2], t) < x) lo = t; else hi = t; } return at(v[1], v[3], (lo + hi) / 2); };
    }
    function ghost(list, run, until, wave) {
      /* parent -> [how many ghosts it still holds, static, its own isolation]. Meanwhile a static parent is positioned for them, and isolated: the
         ghosts stand under its content (z-index -1) and over its background; one that something comes over is hidden the moment that shows (cut) */
      const held = new Map(), all = [], byParent = new Map();
      list.forEach(([e, p, x, y, w, h, flat, vx, vy, disp, cut]) => {
        if (!p.isConnected) return;
        if (!held.has(p)) { held.set(p, [0, flat, p.style.isolation]); p.style.isolation = 'isolate'; }
        const hp = held.get(p); hp[0]++;
        if (hp[1]) p.style.position = 'relative';
        e.classList.remove('g-morph-leave', 'g-morph-enter'); e.removeAttribute('data-g-new'); e.style.animationDelay = '';   /* a row that was still coming in (newRows) only goes now */
        Object.assign(e.style, { position: 'absolute', left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', margin: '0', pointerEvents: 'none', boxSizing: 'border-box', counterIncrement: 'none', counterSet: 'none', counterReset: 'none', zIndex: '-1' });
        /* it fades out by the CSS of .g-morph-ghost (glass-morph.css): when (--g-morph-d, with the new one of its place) and how long (--g-morph-run).
           Both inherit: a page can put that animation on a part of it instead (the card in a link, ...) */
        /* cut: something comes over it then; it is hidden at once (1 ms: the slide is not seen), not shown under the new one */
        const d = cut == null ? wave(vx, vy) : Math.min(cut, wave(vx, vy));
        e.style.setProperty('--g-morph-d', d + 'ms'); e.style.setProperty('--g-morph-run', (cut == null ? run(d) : 1) + 'ms');
        e.classList.add('g-morph-ghost'); e.setAttribute('aria-hidden', 'true'); e.inert = true;
        /* not a row of the layout: the columns of a .g-list count the rows shown (:nth-child(n):not([hidden]) in glass-ui.css). A ghost that counted
           made the columns follow it, the rows that stay reflowed, and placed() took the ghost away at once. [hidden] would hide it, so its display is put back */
        p.appendChild(e);
        const shown = disp || getComputedStyle(e).display;   /* a copy of a watched box (no read before) is read in its place */
        if (shown) { e.hidden = true; e.style.display = shown; }
        e._done = () => { if (!e.parentNode) return; e.remove(); if (!--hp[0]) { if (hp[1]) p.style.position = ''; p.style.isolation = hp[2]; } };
        all.push(e);
        if (!byParent.has(p)) byParent.set(p, []);
        byParent.get(p).push(e);
      });
      if (all.length) settled(() => setTimeout(() => sameCols([...byParent.keys()], () => all.forEach(e => e._done())), until));   /* a timer, not the end of the animation: one in a hidden pane does not finish */
      return byParent;
    }
    /* The ghosts are back in their parents, out of the flow: they push nothing, but selectors still see them (:has(), :empty, :last-child,
       :nth-child, a sibling combinator), so what stays may stand elsewhere while they are in the tree than once they are gone, and would jump
       then (a list whose columns follow whether a row has a chip: the ghost of the row with the chip keeps the wide columns till it goes; the
       ghost of a chip in a row that stays keeps the word beside it narrow). What stays must stand, now, where it will stand at the end: it is
       read again with the ghosts in (one more layout, only when there are ghosts) against where it was read without them (kept). Where it differs,
       the ghosts of the nearest parent of ghosts around what moved go at once, without their fade; then it is read again (at most 6 times, then
       all of them go). Before anything is animated: the reads see no transform of this update */
    function placed(byParent, kept) {
      kept = kept.filter(k => onScreen(k[1]));   /* a jump out of the viewport is not seen (and one above it moves what is in it) */
      const moved = () => kept.filter(([e, r]) => {
        if (!e.isConnected) return false;
        const b = e.getBoundingClientRect();
        return Math.abs(b.left - r.left) > .5 || Math.abs(b.top - r.top) > .5 || Math.abs(b.width - r.width) > .5 || Math.abs(b.height - r.height) > .5;
      }).map(k => k[0]);
      const drop = p => { byParent.get(p).forEach(g => g._done()); byParent.delete(p); };
      for (let i = 0; byParent.size; i++) {
        const m = moved();
        if (!m.length) return;
        if (i >= 6) { [...byParent.keys()].forEach(drop); return; }
        /* the parent of ghosts that holds what moved, the nearest one; else (a selector further away, :has() on an ancestor) the first */
        let p = null;
        for (const e of m) { for (let a = e; a && !p; a = a.parentElement) if (byParent.has(a)) p = a; if (p) break; }
        drop(p || byParent.keys().next().value);
      }
    }
    /* Long lists far from the viewport (a result of a thousand rows in groups) stay out of an update: laid out with the rest, all their rows would be styled and
       placed in the one frame the update starts in (sanstv.ru/find-words: 35 of its 60 ms), for rows nobody sees. A [data-g-lazy] list that tells its count of
       rows (--g-items) and whose height the kit can tell without them (kit.rowsHeight) is marked data-g-far: skipped by the browser as a whole, at its real
       height. The mark goes once the update has played, one list after another while the browser is idle (release), or before that when the list comes near
       the viewport, or when the next update compares the trees */
    const count = l => +l.style.getPropertyValue('--g-items') || 0;
    /* tells when a list that is skipped comes near the viewport (half a screen before it is there) */
    const near = window.IntersectionObserver ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) unpark(e.target); }), { rootMargin: '50% 0px' }) : null;
    function unpark(l) {
      if (!l.hasAttribute('data-g-far')) return;
      l.removeAttribute('data-g-far'); near.unobserve(l);
      if (l._gStyle != null) l.setAttribute('style', l._gStyle);   /* as the page wrote it: the same markup is the same list */
      l._gStyle = null;
    }
    function park(target) {
      if (!near || !kit.rowsHeight) return;
      const lists = $$('[data-g-lazy]', target).filter(l => count(l) && !l.closest('[data-g-fit]') && !l.querySelector('[data-g-lazy]') && !l.contains(document.activeElement));   /* nothing in a hidden list can hold the focus */
      if (lists.reduce((n, l) => n + count(l), 0) < 200) return;
      lists.forEach(l => { l._gStyle = l.getAttribute('style'); l.setAttribute('data-g-far', ''); });
      const hs = lists.map(l => kit.rowsHeight(l));
      lists.forEach((l, i) => { if (hs[i]) l.style.containIntrinsicBlockSize = hs[i] + 'px'; else unpark(l); });
      const rs = lists.map(l => l.getBoundingClientRect());
      lists.forEach((l, i) => { if (rs[i].bottom > -innerHeight && rs[i].top < innerHeight * 2) unpark(l); else if (l.hasAttribute('data-g-far')) near.observe(l); });
    }
    /* The same for a long list that is not in groups (LONG rows and more, all of one height, a quarter of them new): its rows far from the viewport are skipped one by one
       (data-g-far on the row: its box is there at its height, what is in it is neither styled nor laid out). Which of them are far is worked out from where the rows of before
       stood, then checked against the layout. They are shown again as the lists are: a hundred at a time while the browser is idle, or as they come near the viewport.
       Not a list whose rows only have other numbers in them (to mark a row costs as much as the layout it saves), nor a table or a list in a [data-g-fit] box: the columns are as wide as all of the rows
       ask, so all of them are laid out for the fit anyway (skipped before the fit, the columns jump; after it, nothing is saved) */
    const LONG = 200, FAR = new Map();   /* the parent -> { rows, step, inc, set } */
    const heights = new Set(); let sheet = null;
    /* the height of a skipped row, by the value of its mark: a rule each, so that no style is written on the rows of the page */
    const tall = h => {
      const v = String(Math.round(h * 1000) / 1000);
      if (heights.has(v)) return v;
      try { if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } sheet.insertRule(`[data-g-far="${v}"] { height: ${v}px !important; }`); } catch (e) { return null; }
      heights.add(v); return v;
    };
    const nearRow = window.IntersectionObserver ? new IntersectionObserver(es => { const ps = new Set(); es.forEach(e => { const F = e.isIntersecting && FAR.get(e.target.parentElement); if (F) { showRows(F, F.rows.indexOf(e.target), F.step); ps.add(F); } }); ps.forEach(numbers); }, { rootMargin: '50% 0px' }) : null;
    function showRows(F, i, by) { for (let k = Math.max(0, i - by), n = Math.min(F.rows.length - 1, i + by); k <= n; k++) { const r = F.rows[k]; if (r.hasAttribute('data-g-far')) { r.removeAttribute('data-g-far'); nearRow.unobserve(r); } } }
    /* a skipped row counts for nothing (the stylesheet): the first row after some of them counts for them too (F.inc: the counter of the rows and its step) */
    function numbers(F) {
      F.set.forEach(([r, was]) => { r.style.counterIncrement = was; if (!r.getAttribute('style')) r.removeAttribute('style'); });
      F.set = []; let k = 0, far = 0;
      F.rows.forEach(r => { if (r.hasAttribute('data-g-far')) { k++; far++; return; } if (r.hidden) return; if (k && F.inc && r.isConnected) { F.set.push([r, r.style.counterIncrement]); r.style.counterIncrement = `${F.inc[0]} ${F.inc[1] * (k + 1)}`; } k = 0; });
      if (!far) FAR.forEach((f, p) => { if (f === F) FAR.delete(p); });
    }
    const uncount = target => FAR.forEach((F, p) => { if (target.contains(p) || !p.isConnected) { F.set.forEach(([r, was]) => { r.style.counterIncrement = was; if (!r.getAttribute('style')) r.removeAttribute('style'); }); F.set = []; } });
    /* how the rows of a list stand, from the places read of one of 16 (offscreen): the height of a row, and which numbers are near the viewport; null when they are not all alike */
    function plan(s) {
      const [, a] = s[0], h = a.height, w = a.width, last = s[s.length - 1];
      if (!h || s.some(([, r]) => Math.abs(r.height - h) > .6 || Math.abs(r.width - w) > 1)) return null;
      const lefts = [...new Set(s.map(([, r]) => Math.round(r.left)))].length, down = s.some(([, r], i) => i && r.top < s[i - 1][1].top - 1), lo = -innerHeight / 2 - h, hi = innerHeight * 1.5;
      if (!down) {   /* one column, or cells that run along the lines: the place goes with the number */
        const by = (last[1].top - a.top) / last[0];
        if (!(by > 0) || s.some(([i, r]) => Math.abs(r.top - a.top - i * by) > (lefts > 1 ? h * 2 : 1))) return null;
        return { h, by, near: i => { const t = a.top + i * by; return t > lo - h && t < hi + h; } };
      }
      /* the rows run down the columns */
      let by = 0;
      for (let i = 1; i < s.length; i++) { const [k, r] = s[i], [j, q] = s[i - 1]; if (Math.abs(r.left - q.left) > 1) continue; const d = (r.top - q.top) / (k - j); if (by && Math.abs(d - by) * 16 > 1) return null; by = by || d; }
      return by > 0 ? { h, by, near: (i, n) => { const t = a.top + i % Math.ceil(n / lefts) * by; return t > lo && t < hi; } } : null;
    }
    function parkRows(target, ctx) {
      if (!nearRow || (!ctx.long && !FAR.size)) return;
      const lists = new Map(), far = r => r.hasAttribute('data-g-far'), show = r => { if (far(r)) { r.removeAttribute('data-g-far'); nearRow.unobserve(r); } };
      (ctx.long || []).forEach(p => {
        const s = ctx.rows && ctx.rows.get(p), g = s && s.length > 2 && p.tagName !== 'TBODY' && !p.closest('[data-g-fit], [data-g-far]') && plan(s), v = g && tall(g.h);
        if (v) lists.set(p, [g, v, s.inc]);
      });
      /* what the last update skipped and this one did not touch stays so; of a list that is another one now, it is shown */
      const now = [];
      FAR.forEach((F, p) => {
        if (p.isConnected && !target.contains(p)) return;
        if (!lists.has(p) && p.isConnected && F.rows.length === p.childElementCount && F.rows.every(r => r.parentElement === p)) return now.push(F);
        F.rows.forEach(r => { if (lists.has(r.parentElement)) nearRow.unobserve(r); else show(r); }); FAR.delete(p);
      });
      lists.forEach(([g, v, inc], p) => {
        const rows = [...p.children].filter(r => !SKIP.has(r.tagName) && !part(r)), F = { rows, step: Math.max(2, Math.min(50, Math.floor(innerHeight / 2 / g.by))), inc, set: [] };
        rows.forEach((r, i) => {
          const q = ctx.moves.get(r) || ctx.pre.get(r);
          if (r.hidden || g.near(i, rows.length) || (q && !q.box && onScreen(q)) || r.contains(document.activeElement)) show(r);   /* one that was on the screen is drawn where it stood while it goes (flush, away) */
          else if (r.getAttribute('data-g-far') !== v) r.setAttribute('data-g-far', v);
        });
        FAR.set(p, F); now.push(F);
      });
      now.forEach(numbers);
      /* the check: one of `step` rows, the first and the last of each run; what stands near the viewport after all is shown */
      const watch = now.map(F => F.rows.filter((r, i) => far(r) && (i % F.step === 0 || !F.rows[i - 1] || !F.rows[i + 1] || !far(F.rows[i - 1]) || !far(F.rows[i + 1]))));
      const hit = watch.map(rs => rs.filter(r => { const q = r.getBoundingClientRect(); return q.bottom > -innerHeight / 2 && q.top < innerHeight * 1.5; }));
      now.forEach((F, i) => { if (hit[i].length) { hit[i].forEach(r => showRows(F, F.rows.indexOf(r), F.step)); numbers(F); } watch[i].forEach(r => { if (far(r)) nearRow.observe(r); }); });
    }
    /* what is skipped is shown again: a list, or a hundred rows, each time the browser is idle */
    const release = target => whenIdle(() => {
      const l = !(RUN > performance.now()) && target.querySelector('[data-g-far]'), F = l && FAR.get(l.parentElement);
      if (F) { let n = 100; for (let i = F.rows.indexOf(l); n && i < F.rows.length; i++) if (F.rows[i].hasAttribute('data-g-far')) { showRows(F, i, 0); n--; } numbers(F); }
      else if (l) { if (l.hasAttribute('data-g-lazy')) unpark(l); else l.removeAttribute('data-g-far'); }
      if (!l && !target.querySelector('[data-g-far]')) return;
      if (l) requestAnimationFrame(() => setTimeout(() => release(target))); else setTimeout(() => release(target), Math.max(50, RUN - performance.now()));   /* one a frame: the browser may be idle many times before it draws */
    });
    addEventListener('resize', () => { const ls = $$('[data-g-lazy][data-g-far]'), hs = ls.map(l => kit.rowsHeight(l)); ls.forEach((l, i) => { if (hs[i]) l.style.containIntrinsicBlockSize = hs[i] + 'px'; }); }, { passive: true });
    const least = (...v) => v.reduce((m, x) => Math.abs(x) < Math.abs(m) ? x : m);   /* the value nearest to 0 */
    /* the tuning of a box (its custom properties, in ms), read once per update: a style read among the writes of the update would make the page work out its styles again */
    /* a CSS time in ms: 180ms, .18s (what a minifier makes of 180ms: esbuild, cssnano), a bare number is ms; NaN when it is not a time */
    const time = v => { const m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+))(ms|s)?\s*$/i.exec(v || ''); return m ? parseFloat(m[1]) * (/^s$/i.test(m[2] || '') ? 1000 : 1) : NaN; };
    function timings(target) {
      const cs = getComputedStyle(target), css = (name, def) => time(cs.getPropertyValue(name)) || def;
      return { leave: css('--g-morph-leave', 200), enter: css('--g-morph-enter', 300), stagger: css('--g-morph-stagger', 20), reel: css('--g-morph-reel', 320), reelStagger: css('--g-morph-reel-stagger', 35), move: css('--g-morph-move', 400), word: css('--g-morph-word', 700), ease: cs.getPropertyValue('--g-ease').trim() || 'ease-out' };
    }
    /* What an update of `target` animates and how: filled while the update is read (entering, moves, words, ...), played by flush() once the DOM is in its
       new state. One for Glass.morph (which patches the box itself) and for a watched box (data-g-morph: someone else changed it) */
    function stage(target, o, T, play) {
      const ctx = {
        play, T, entering: [], moves: new Map(), pre: new Map(), words: [], h0: null,
        /* after the DOM is patched: what is new / changed AND on the screen is animated (the stagger counts only those) */
        flush() {
          /* the reads first, all against one layout of the patched page (a read after a write lays the page out again): what is on the screen,
             where the moved rows stand now */
          /* after the patch the browser has not yet told which [data-g-lazy] boxes are on the screen (it does so in the next frame) and lays out
             a new or changed one at a guessed or stale size: while these reads run, all of them are laid out as they are (data-g-measure, the kit's CSS) */
          const scope = ctx.scope || [target];   /* the watched page: only where it changed */
          if (kit.caps && !ctx.patched) scope.forEach(kit.caps);
          const parked = new Set($$('[data-g-far]', target)), far = e => { if (parked.size) for (let p = e; p; p = p.parentElement) if (parked.has(p)) return true; return false; };   /* in a list far from the viewport (park): not on the screen, a read of it would lay it out */
          if (parked.size) ctx.ghosts = ctx.ghosts.filter(g => !far(g[1]));
          /* a lazy list that tells its row count (--g-items) and stands far from the viewport has its real height without being laid out, and nothing in it is read: it stays skipped */
          const lazy = [...new Set(scope.flatMap(s => [...$$('[data-g-lazy]', s), s.closest('[data-g-lazy]')]))].filter(Boolean);
          const measure = lazy.some(l => l.style.getPropertyValue('--g-items')) ? lazy.filter(l => { if (!l.style.getPropertyValue('--g-items')) return true; const r = l.getBoundingClientRect(); return r.bottom > -innerHeight && r.top < innerHeight * 2; }) : lazy;
          measure.forEach(l => l.setAttribute('data-g-measure', ''));
          /* the columns of a [data-g-fit] take the width of the new words first (else they would after this, and the rows would not end where they are read) */
          new Set(scope.flatMap(s => [...$$('[data-g-fit]', s), s.closest('[data-g-fit]')])).forEach(b => { if (b) fitBox(b); });
          /* so do the columns of a table (the kit's colgroup: else the new rows are read at the browser's widths, and the cells jump to the kit's in the next frame) */
          const tables = kit.fitTable ? [...new Set(scope.flatMap(s => [...$$('table', s), s.closest('table')]))].filter(Boolean) : [];
          tables.forEach(t => kit.fitTable(t));
          const at = new Map();   /* where in the viewport each element that is animated starts: the wave reaches it from there */
          const kept = [];   /* [element, its rect]: where what stays stands in the new layout, without the ghosts (see placed) */
          const cover = [];   /* [element, where it ends]: what comes in or glides, the ghosts under it are cut (see ctx.run) */
          const off = offscreen();
          const enter = o.enter !== false ? ctx.entering.filter(e => { if (far(e) || off(e) || (ctx.floats && ctx.floats(e)) || said(e)) return false; const r = e.getBoundingClientRect(); at.set(e, [r.left, r.top]); kept.push([e, r]); if (!onScreen(r)) return false; cover.push([e, r]); return true; }).slice(0, MAX) : [];
          const hidden = ctx.words.filter(([host]) => far(host) || off(host) || !inView(host));   /* marked words out of the viewport: plain text at once */
          const box = target.getBoundingClientRect(), bs = getComputedStyle(target);
          const extra = bs.boxSizing === 'border-box' ? 0 : ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((v, k) => v + (parseFloat(bs[k]) || 0), 0);
          const inline = e => getComputedStyle(e).display === 'inline';   /* takes no transform: it is hidden by visibility */
          const glide = [], away = [];   /* an element that changed its place (moved, or pushed by what came, went or grew) glides from where it stood (FLIP) */
          if (o.move !== false) {
            const raw = new Map(), gliding = new Map(), came = new Set();
            let running = null;   /* what the page moves in the layout: read once per flush (one layout, nothing starts between the rows), not for each row */
            ctx.moves.forEach((f, e) => {
              if (!e.isConnected || !e.animate || far(e) || ((f.box || !onScreen(f)) && off(e)) || said(e, true) || (running || (running = movingNow())).has(e)) return;
              const l = e.getBoundingClientRect();
              kept.push([e, l]);
              /* where it went: by the side of it that stayed (the least of the moves of its two edges and its middle). One that only grew or shrank
                 (a name that got longer at the right of a bar, a box that got taller) did not go anywhere: it does not glide; one that moved, moved all of it */
              if (!f.box) return raw.set(e, [least(f.left - l.left, f.right - l.right, (f.left + f.right - l.left - l.right) / 2), least(f.top - l.top, f.bottom - l.bottom, (f.top + f.bottom - l.top - l.bottom) / 2), l, onScreen(f)]);
              /* it was in a box out of the viewport (not measured): it goes the way its box went, or, in another box now, comes from where that box stood */
              if (e.parentElement === f.box && f.box.isConnected) { const b = f.box.getBoundingClientRect(); raw.set(e, [f.at.left - b.left, f.at.top - b.top, l, false]); }
              else raw.set(e, [0, f.at.top - l.top, l, false]);
            });
            /* parents first: an element inside a gliding box rides with it and glides only by what is its own (else it would go twice the way) */
            const deep = new Map();   /* parents first: by depth (the order among siblings does not matter; a sort by document order costs ~8 ms for 1000 siblings) */
            raw.forEach((r, e) => { let d = 0; for (let p = e; p && p !== target; p = p.parentElement) d++; deep.set(e, d); });
            [...raw.keys()].sort((x, y) => deep.get(x) - deep.get(y)).forEach(e => {
              if (glide.length + away.length >= MAX) return;
              const r = raw.get(e);
              let [dx, dy, l, seen] = r;
              for (let p = e.parentElement; p && p !== target; p = p.parentElement) { if (came.has(p)) return; const a = gliding.get(p); if (a) { dx -= a[0]; dy -= a[1]; break; } }
              if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) return;
              const on = onScreen(l);
              /* only what is on the screen before and after glides: one that comes from out of the viewport comes in as a new one does, one that goes
                 out of it fades out where it stood (a glide over thousands of pixels would only flash across the screen) */
              at.set(e, on && !seen ? [l.left, l.top] : [l.left + r[0], l.top + r[1]]);   /* one that comes in: where it ends; one that glides or goes: where it stood */
              if (on && !seen && o.enter !== false) { came.add(e); enter.push(e); cover.push([e, l]); }
              else if (on) { gliding.set(e, [r[0], r[1]]); glide.push([e, dx, dy]); cover.push([e, l]); }
              else if (seen) { gliding.set(e, [r[0], r[1]]); away.push([e, dx, dy, l, undefined, false, inline(e)]); }
            });
            if (came.size) enter.sort((x, y) => x.compareDocumentPosition(y) & 4 ? -1 : 1).splice(MAX);
          }
          /* where each row that goes is drawn: in its parent, where it stood in it (the parent may have moved with the update), as the new ones are read */
          ctx.ghosts.forEach(g => { const p = g[1]; if (!p.isConnected) return; const pr = p.getBoundingClientRect(); g[7] = pr.left + p.clientLeft - p.scrollLeft + g[2]; g[8] = pr.top + p.clientTop - p.scrollTop + g[3]; });
          /* and the parents the ghosts go back into, with what is in them (their columns, their gaps) */
          new Set(ctx.ghosts.map(g => g[1])).forEach(p => { if (!p.isConnected) return; kept.push([p, p.getBoundingClientRect()]); [...p.children].filter(c => !off(c)).slice(0, MAX).forEach(c => kept.push([c, c.getBoundingClientRect()])); });
          if (ctx.onRead) ctx.onRead();   /* a watched box reads where all of it stands now, against this same layout */
          /* what moves and what comes in finish together: one end for all, the later of the glide and the last staggered entry */
          const lag = Math.min(enter.length - 1, 9) * T.stagger, end = Math.max(enter.length ? T.enter + lag : 0, ctx.moves.size && o.move !== false ? T.move : 0) || T.move;
          ctx.end = end; ctx.fade = Math.max(T.leave, end * .75); ctx.until = Math.max(T.leave, end) + 50;   /* what leaves: faded a little before the rest settles, taken away after it */
          /* When each one starts. A place is where something changes: the row that goes and the row that comes in there are one place and start
             together. The places are counted in lines (top to bottom) and in columns (left to right), only the lines and columns where something
             changes, and one more line or column is one step of the stagger later: the next place starts a little after its neighbour, however far the
             rows that changed stand apart. Many places: a shorter step. The end of all stays where it was (a later start, a shorter run), and the
             last ones still run three quarters of --g-morph-enter. */
          const ranks = (vs, near) => { const m = new Map(); let from = null, i = -1; [...new Set(vs.map(Math.round))].sort((a, b) => a - b).forEach(v => { if (from === null || v - from > near) { from = v; i++; } m.set(v, i); }); return [m, Math.max(i, 0)]; };
          const places = [...enter, ...glide.map(g => g[0]), ...away.map(g => g[0])].map(e => at.get(e)).filter(Boolean).concat(ctx.ghosts.map(g => [g[7], g[8]]));
          const [line, lines] = ranks(places.map(p => p[1]), 12), [col, cols] = ranks(places.map(p => p[0]), 30);
          const step = lines + cols ? Math.min(T.stagger, Math.max(0, end - T.enter * .75) / (lines + cols)) : 0;
          ctx.wave = (x, y) => Math.round(((line.get(Math.round(y)) || 0) + (col.get(Math.round(x)) || 0)) * step);
          ctx.run = d => Math.max(60, ctx.fade - d, (end - d) * .6);   /* how long a row that goes fades out: before the new one of its place is in */
          const late = new Map();   /* what comes in, when it shows: later than its wave when one that glides is still over its place */
          const waveOf = e => { if (late.has(e)) return late.get(e); const p = at.get(e); return p ? ctx.wave(p[0], p[1]) : 0; };
          /* One that glides away from the place of one that comes in is over it for a while (a row that is pushed down by the new ones above it
             starts where they come in). What comes in shows when it has gone by: where its rect no longer meets the rect of the glide on the curve
             of the glide (sampled), but not later than half of the run (the rest of the run it slides in as it does). */
          if (enter.length && glide.length) {
            const ease = bezier(T.ease), part = 16, rects = new Map(cover);
            glide.forEach(([g, dx, dy]) => { const l = rects.get(g), d = waveOf(g), run = end - d;
              enter.forEach(e => {
                if (e === g || e.contains(g) || g.contains(e)) return;
                const r = rects.get(e); if (!r) return;
                const x0 = Math.min(l.left, l.left + dx), x1 = Math.max(l.right, l.right + dx), y0 = Math.min(l.top, l.top + dy), y1 = Math.max(l.bottom, l.bottom + dy);
                if (Math.min(x1, r.right) - Math.max(x0, r.left) <= 2 || Math.min(y1, r.bottom) - Math.max(y0, r.top) <= 2) return;
                for (let i = part - 1; i >= 0; i--) {
                  const k = 1 - ease(i / part);
                  if (Math.min(l.right + dx * k, r.right) - Math.max(l.left + dx * k, r.left) > 2 && Math.min(l.bottom + dy * k, r.bottom) - Math.max(l.top + dy * k, r.top) > 2) {
                    late.set(e, Math.max(late.get(e) ?? 0, waveOf(e), Math.min(d + (i + 1) / part * run, end / 2))); break;
                  }
                }
              }); });
          }
          /* A ghost with something over it (what comes in at its place, what glides there) is gone the moment that shows, without its slide: what
             is new is often glass, and glass shows what is under it, so the old one would be seen through the new one (a menu under a menu). g[10]:
             when the first of them shows; a ghost with nothing over it (a row that is only gone) slides out as before. A parent that glides is not
             over it: the ghost stands over its background */
          ctx.ghosts.forEach(g => { if (g[7] == null) return; cover.forEach(([e, r]) => {
            if (!e.contains(g[1]) &&Math.min(g[7] + g[4], r.right) - Math.max(g[7], r.left) > 2 && Math.min(g[8] + g[5], r.bottom) - Math.max(g[8], r.top) > 2) g[10] = Math.min(g[10] ?? Infinity, waveOf(e));
          }); });
          /* One that goes out of the viewport is held where it stood and drawn as it is now (its new content, its new size: a list of 4 rows that became 58 stands
             over what comes in at its place). It is covered the same way: gone the moment what comes in or glides there shows (a[4]: when) */
          away.forEach(a => { const [e, , , l] = a, p = at.get(e); if (!p) return; cover.forEach(([c, r]) => {
            if (c === e || c.contains(e) || e.contains(c)) return;
            if (Math.min(p[0] + l.width, r.right) - Math.max(p[0], r.left) > 2 && Math.min(p[1] + l.height, r.bottom) - Math.max(p[1], r.top) > 2) a[4] = Math.min(a[4] ?? Infinity, waveOf(c));
          }); });
          /* Held where they stood but drawn as they are now, two of them stand over each other (a 4-row list and a 58-row one, each at the old place of the
             other's rows): they are not drawn at all, from the first frame (a[5]) */
          away.forEach((a, i) => { for (let j = i + 1; j < away.length; j++) { const p = at.get(a[0]), q = at.get(away[j][0]), m = away[j][3];
            if (p && q && Math.min(p[0] + a[3].width, q[0] + m.width) - Math.max(p[0], q[0]) > 2 && Math.min(p[1] + a[3].height, q[1] + m.height) - Math.max(p[1], q[1]) > 2) a[5] = away[j][5] = true; } });
          if (ctx.ghosts.length) placed(ghost(ctx.ghosts, ctx.run, ctx.until, ctx.wave), kept);
          if (ctx.onWrite) ctx.onWrite();
          tables.forEach(t => kit.fitTable(t, true));   /* the ghosts and the markers of this update change no column: no second fit for them */
          /* the entering rows keep their class until two frames and end + 50 ms from now (see below), the new words run --g-morph-word */
          RUN = Math.max(RUN, performance.now() + Math.max(ctx.until, ctx.words.length ? T.word : 0) + 150);
          if (enter.length || glide.length || away.length || ctx.ghosts.length || ctx.words.length || ctx.reels) gauge(Math.max(end, ctx.reels ? T.reel : 0, 300), ctx.probe);   /* does the browser keep up with it */
          measure.forEach(l => l.removeAttribute('data-g-measure'));   /* the reads are done: what is out of the viewport is skipped again in the next frame */
          hidden.forEach(([, finish]) => finish());
          /* the box takes its new height smoothly, so what is below it does not jump (overflow clipped along Y meanwhile; X stays visible for the slides) */
          const h1 = box.height;
          /* its end is under the viewport before and after (a list of a thousand rows): nobody sees it move, and a height is laid out on every frame */
          const under = ctx.h0End > innerHeight && box.bottom > innerHeight;
          if (ctx.h0 != null && !under && o.height !== false && Math.abs(h1 - ctx.h0) > 1 && (onScreen(box) || ctx.h0Seen) && target.animate) {
            if (target._hAnim) target._hAnim.cancel();
            const was = target.style.overflowY;
            target.style.overflowY = 'clip';
            const an = target._hAnim = target.animate([{ height: ctx.h0 - extra + 'px' }, { height: h1 - extra + 'px' }], { id: 'g-morph', duration: end, easing: T.ease });
            target._hFrom = ctx.h0; target._hTo = h1;   /* where it is at any time, without a layout: from + (to - from) * progress */
            const done = target._hDone = () => { if (target._hAnim === an) { target._hAnim = null; target.style.overflowY = was; } };
            an.onfinish = done; an.oncancel = done;
          }
          enter.forEach(e => {
            const d = waveOf(e);
            e.classList.add('g-morph-enter'); e.style.setProperty('--g-morph-d', d + 'ms'); e.style.setProperty('--g-morph-enter', (end - d) + 'ms');   /* a later start, a shorter run: all end at once; both inherit, as for what goes */
          });
          if (enter.length) settled(() => enter.forEach(e => later(e, 'g-morph-enter', end + 50, () => { e.style.removeProperty('--g-morph-enter'); e.style.removeProperty('--g-morph-d'); })));
          glide.forEach(([e, dx, dy]) => { const d = waveOf(e); e.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { id: 'g-morph', duration: end - d, delay: d, easing: T.ease, fill: 'backwards' }); });   /* all in place at once */
          /* gone out of the viewport: held where it stood, it is hidden as a ghost is; then it is in its new place, out of sight */
          /* hidden by a transform that takes it off the screen: a transform alone runs off the main thread, and visibility would have all that is in it styled again (a list of hundreds of rows) */
          away.forEach(([e, dx, dy, , cut, gone, text]) => { const d = cut == null ? waveOf(e) : Math.min(cut, waveOf(e)), from = `translate(${dx}px, ${dy}px)`, to = `translate(${dx + 24}px, ${dy}px)`, run = ctx.until - d, off = Math.min(1, (cut == null ? ctx.run(d) : 1) / run);
            const out = { transform: `translate(-200vw, ${dy}px)` };
            if (gone) return;   /* not drawn at all: it already stands in its new place, out of the viewport */
            e.animate(text ? [{ visibility: 'visible' }, { visibility: 'hidden', offset: off }, { visibility: 'hidden' }] : [{ transform: from, easing: T.ease }, { transform: to, offset: off }, { ...out, offset: off }, out], { id: 'g-morph', duration: run, delay: d, fill: 'backwards' }); });
          ctx.entering = []; ctx.moves = new Map(); ctx.pre = new Map(); ctx.words = []; ctx.h0 = null;
        }
      };
      return ctx;
    }
    /* A morph starts after the next frame is drawn: what the click or the key that asked for it shows at once (a switch that turns, the letter typed)
       is on the screen then and runs on its own while the page is patched. The morphs asked for meanwhile run in that one go, in the order asked */
    let batch = null;
    function afterPaint(run) {
      if (batch) return batch.push(run);
      const frame = f => { let over = false; const once = () => { if (!over) { over = true; f(); } }; requestAnimationFrame(() => setTimeout(once)); setTimeout(once, 100); };   /* 100 ms: a page that draws no frames */
      const b = batch = [run], go = () => {
        batch = null; const at = performance.now(), all = () => b.forEach(f => f());
        b.forEach(f => { if (f.pre) f.pre(); });   /* what each one reads first is read for all before any of them writes */
        /* a long comparison (a list of a thousand rows, 10 ms and more) has a frame of its own: nothing is written yet, the page shows what it showed */
        if (performance.now() - at > 6) frame(all); else all();
      };
      frame(go);
    }
    function morph(target, next, opts) {
      if (typeof target === 'string') target = document.querySelector(target);
      if (!target) return Promise.resolve(false);
      if (quiet() || motion() >= 3) return patch(target, next, opts);
      let T = null, ready = null;
      return new Promise((resolve, reject) => afterPaint(Object.assign(() => { try { patch(target, ready ? ready.next : next, opts, T, ready).then(resolve, reject); } catch (e) { reject(e); } }, { pre: () => { T = timings(target); try { ready = compare(target, next, opts); } catch (e) { ready = null; } } })));
    }
    const treeOf = (target, next) => { if (typeof next === 'string') { const t = target.cloneNode(false); t.innerHTML = next; next = t; } if (kit.caps) kit.caps(next); return next; };   /* caps: as the lists of the page have it: one that did not change is the same */
    /* The two trees compared, before anything is written: what goes, what stays and may move, the pairs of each level. null: patch does it itself (what still plays
       in the box is put at its end first). Stale when the page changed the box since */
    function compare(target, next, opts) {
      const o = tame(opts || {}, motion());
      if (quiet() || calm() || o.leave === false || target.querySelector('.g-reel, .g-morph-word, .g-morph-ghost, .g-morph-leave')) return null;
      next = treeOf(target, next);
      const r = Object.assign({ next, stale: false }, paired(target, next, o));
      const mo = new MutationObserver(() => { r.stale = true; }); mo.observe(target, { childList: true, characterData: true, subtree: true, attributeFilter: ['data-key', 'id'] });
      r.fresh = () => { if (mo.takeRecords().length) r.stale = true; mo.disconnect(); return !r.stale; };
      return r;
    }
    function paired(target, next, o) {
      const gone = [], moved = new Set(), g = globalPairs(target, next, o), levels = new Map();
      G = g; R = { old: target, next };
      KIDS = new WeakMap();   /* nothing changes while what leaves is collected */
      try { collect(target, next, o, gone, o.move !== false ? moved : null, levels); } finally { KIDS = null; G = null; R = null; }
      return { gone, moved, g, levels };
    }
    function patch(target, next, opts, tuned, ready) {
      if (ready && !ready.fresh()) ready = null;
      let o = opts || {};
      if (calm()) o = Object.assign({}, o, { leave: false, move: false, reel: false, height: false });   /* reduced motion: patched at once, the new and the changed fade in */
      const m = motion();
      o = tame(o, m);   /* a browser that does not keep up: less motion */
      if (!ready) next = treeOf(target, next);
      uncount(target);
      if (!target.hasAttribute('data-g-no-enter')) target.setAttribute('data-g-no-enter', '');   /* the morph brings in its own new rows: the generic entrance of .g-list rows stays out */
      $$('.g-reel, .g-morph-word', target).forEach(b => { if (b._finish) b._finish(); });
      $$('.g-morph-ghost', target).forEach(e => { if (e._done) e._done(); else e.remove(); });   /* what was fading out of the last update is gone now */   /* a board that still turns is the plain number now, marked words plain text */
      const prev = target._morph;
      if (prev) { clearTimeout(prev.timer); prev.leaving.forEach(e => { e.classList.remove('g-morph-leave'); e.style.animationDelay = ''; }); prev.resolve(false); target._morph = null; }
      const T = tuned || timings(target), play = !quiet() && m < 3;
      const ctx = stage(target, o, T, play);
      ctx.probe = m !== MOTION;
      return new Promise(resolve => {
        const leave = play && o.leave !== false, { gone, moved, g, levels } = leave && ready || (leave ? paired(target, next, o) : { gone: [], moved: new Set(), g: globalPairs(target, next, o) }), roots = { old: target, next };
        ctx.paired = levels;
        const carries = e => g.claimed.has(e) || [...e.querySelectorAll('li, [data-key]')].some(c => g.claimed.has(c));   /* what goes to another place does not slide out */
        /* what leaves fades out where it stood while the new content comes in: nothing waits (it is not what goes to another place) */
        const leaving = gone.filter(e => !carries(e));
        G = g; R = roots;
        target._morph = null;
        let ghosts = [];
        if (play) {   /* the reads before the patch, one layout for all of them: the height of the box, where the rows stand, where the leaving ones are */
          const skipped = skipper(), off = offscreen(skipped); ctx.rows = off.read;
          const box = target.getBoundingClientRect();
          ctx.h0 = box.height; ctx.h0Seen = onScreen(box); ctx.h0End = box.bottom;
          if (o.move !== false) {
            const at = e => { const r = off(e), s = r ? null : skipped(e); return s ? { box: s[0], at: s[1] } : r || e.getBoundingClientRect(); };
            g.claimed.forEach(e => { if (!ctx.moves.has(e)) ctx.moves.set(e, at(e)); });
            moved.forEach(e => { if (!ctx.moves.has(e) && e.isConnected) ctx.pre.set(e, at(e)); });
          }
          if (o.flash !== false) {   /* what is not on the screen: its words do not light up (they would be put back to plain text in flush, and the page laid out once more for that; what comes onto the screen comes in as a new one does) */
            const far = ctx.far = new WeakSet(), todo = [target];
            for (let p; (p = todo.pop());) for (const c of p.children) {
              const f = off(c), s = f ? null : skipped(c), r = f || (s ? s[1] : c.getBoundingClientRect());
              if ((r.width || r.height) && !onScreen(r)) far.add(c); else if (!s && !f) todo.push(c);
            }
          }
          if (o.reel !== false) {   /* where the numbers stand: asked in reconcile, after the writes, each read would lay the page out again (a table of thousands of cells: seconds) */
            const view = ctx.view = new WeakMap(), w = document.createTreeWalker(target, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, n => n.nodeType === 1 && off(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
            for (let n; (n = w.nextNode());) { const h = n.nodeType === 3 && n.parentElement; if (h && !view.has(h) && /\d/.test(n.nodeValue)) view.set(h, !skipped(h) && inView(h) && lineOf(h)); }
          }
          const flat = new Map(), isFlat = p => { if (!flat.has(p)) flat.set(p, getComputedStyle(p).position === 'static'); return flat.get(p); };
          off.read.forEach((s, p) => { const m = p.children.length >= LONG / 2 && /^(\S+) (-?\d+)$/.exec(getComputedStyle(p.lastElementChild).counterIncrement); s.inc = m && [m[1], +m[2]]; });   /* parkRows */
          ghosts = leaving.map(e => { const p = e.parentElement; if (!p || off(e) || skipped(e) || said(e)) return null; const r = e.getBoundingClientRect(); if (!onScreen(r)) return null; const pr = p.getBoundingClientRect(); return [e, p, r.left - pr.left - p.clientLeft + p.scrollLeft, r.top - pr.top - p.clientTop + p.scrollTop, r.width, r.height, isFlat(p), r.left, r.top, getComputedStyle(e).display]; }).filter(Boolean).slice(0, MAX);
        }
        /* the height of the last update, if it still runs, is let go now (it was read as where this one starts): the new height is then read as it
           is, not halfway, and the box gets its own overflow back at once (an event later, the next height would take the clip for its own) */
        if (target._hAnim) { const an = target._hAnim; target._hDone(); an.cancel(); }
        ctx.ghosts = ghosts;   /* counted into the wave */
        if (kit.busy) kit.busy(target, false);   /* the kit's busy line: the content is here */
        HOLLOW = new WeakSet();
        /* from the last to the first: Safari goes through all the rows after the one taken out, each time (872 rows of a list of 1000: 870 ms from the first on, 200 ms so) */
        for (let i = gone.length; i--;) { const e = gone[i], p = e.parentNode; if (p) { p.removeChild(e); if (!p.children.length) HOLLOW.add(p); } }
        $$('[data-g-lazy][data-g-far]', target).forEach(unpark);
        reconcile(target, next, o, ctx);
        if (kit.caps) kit.caps(target);
        if (play) park(target);   /* before anything is read of the new page */
        parkRows(target, play ? ctx : {});
        if (ctx.arms) { const writes = ctx.arms.map(b => b._arm()); writes.forEach(w => w()); ctx.arms = null; }
        G = null; R = null;
        ctx.patched = true; if (play) { ctx.flush(); if (target.querySelector('[data-g-far]')) release(target); }   /* the ghosts go in there, after its reads */
        wrote(target, ctx.until || 0);
        resolve(true);
      });
    }
    /* ---------- A watched box: data-g-morph, Glass.morph.watch(box) ----------
       Whatever changes in it, whoever changed it (a script that writes innerHTML, a framework, another part of the page), is animated as Glass.morph
       animates: the rows that go fade out where they stood, the new ones come in, the rest glide, a number turns. Its nodes are not touched: the new
       ones are the page's and are only animated from where the old ones stood. A MutationObserver tells what was taken out and what was put in after
       the fact, before the frame is drawn; where things stood is not in the page any more then, so it is read beforehand and kept (W.cache): when the
       box has settled after an update, a scroll, a resize, and against the layout of each update.
       <body data-g-morph> watches the whole page. A box watched by itself in it animates its own changes (the innermost box does); the page is not
       animated while it loads, only what changes once it is loaded and drawn; an element that changes again and again (a clock, a running counter)
       and a page that changes on every frame (a game, a live chart) are left as they are while they run; what is not content (ASIDE) never is. */
    const WATCHED = new Map();   /* box -> watcher */
    const OWN = /(^|\s)(g-morph-ghost|g-reel|g-morph-word)(\s|$)/;   /* the library's own passing parts: their coming and going is not a change */
    const OWN_IN = '.g-reel, .g-morph-word, .g-morph-ghost';
    /* Not the page's content: what floats over the page (popover, dialog), graphics (svg), what the user edits, decoration (aria-hidden) and what
       the page marked data-g-no-morph, what a script runs (data-g-part); plus Glass.morphSkip, a selector the host sets (a UI kit: its widgets
       that run by themselves, glass-ui.js adds its own; a page: what other scripts put in, ad slots). A change in it, or one that only puts it in or
       takes it out, is no change */
    const ASIDE_BASE = '[popover], dialog, svg, [contenteditable]:not([contenteditable="false"]), select, textarea, [aria-hidden="true"], [data-g-no-morph], [data-g-part]';
    const INERT = 'script, style, template, noscript, link, meta, datalist';   /* not drawn: a <style> whose text a script sets is no text to light up */
    /* what the page or a host says is not content (not the generic guesses above): Glass.morph does not animate it either - it is put in or
       taken out at once, it does not come in or fade out (an ad slot, an auto ad that an ad script put among the content). It does not glide
       when it is marked (data-g-no-morph, data-g-part); what only matches Glass.morphSkip (the kit's parts: a select, a pager) still glides with the rest */
    const SAID_BASE = '[data-g-no-morph], [data-g-part]';
    let ASIDE = ASIDE_BASE, NOT_MINE = '', NOT_SHOWN = '', SAID = SAID_BASE, skipOf = null;
    const said = (e, marked) => { skips(); return e.nodeType === 1 && e.matches(marked ? SAID_BASE : SAID); };
    const skips = () => {   /* the selectors, again only when the host's selector changed */
      if (skipOf === (kit.morphSkip || '')) return;
      skipOf = kit.morphSkip || '';
      ASIDE = ASIDE_BASE + (skipOf ? ', ' + skipOf : ''); SAID = SAID_BASE + (skipOf ? ', ' + skipOf : '');
      NOT_MINE = OWN_IN + ', ' + ASIDE + ', ' + INERT; NOT_SHOWN = ASIDE + ', ' + INERT;
    };
    /* a record of what the kit wrote itself or of what is not content: in one of those, or only those came or went (text nodes with them: a board that is a number again) */
    function ownRecord(r, seen) {
      const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (t) { let v = seen.get(t); if (v === undefined) seen.set(t, v = !!t.closest(NOT_MINE)); if (v) return true; }   /* looked up once per target */
      if (r.type !== 'childList') return false;
      const els = [...r.addedNodes, ...r.removedNodes].filter(n => n.nodeType === 1);
      /* a text put in is the page's (the kit puts its text back unseen): the page wrote over a board or marked words */
      return els.length > 0 && els.every(n => OWN.test(n.className) || n.matches(NOT_SHOWN)) && ![...r.addedNodes].some(n => n.nodeType === 3 && n.nodeValue.trim());
    }
    const elOf = n => n.nodeType === 1 ? n : n.parentElement;
    /* the watched box a node is in: the innermost one */
    const owner = n => { for (let e = n && elOf(n); e; e = e.parentElement) if (WATCHED.has(e)) return e; return null; };
    /* the text of an element that holds only text (a board that turns or marked words of the kit are its text, at their end): else null */
    function plain(e) {
      if (!e.children.length) return e.textContent;
      let t = '';
      for (const n of e.childNodes) {
        if (n.nodeType === 3) t += n.nodeValue;
        else if (n.nodeType === 1 && n.classList.contains('g-reel')) t += n.getAttribute('aria-label') || '';
        else if (n.nodeType === 1 && n.classList.contains('g-morph-word')) t += n.textContent;
        else return null;
      }
      return t;
    }
    /* the text the nodes taken out of an element held (a board that turned is its number, marked words their text); null if one was another element */
    function textOfNodes(ns) {
      let t = '';
      for (const n of ns) {
        if (n.nodeType === 3) t += n.nodeValue;
        else if (n.nodeType === 1 && n.classList.contains('g-reel')) t += n.getAttribute('aria-label') || '';
        else if (n.nodeType === 1 && n.classList.contains('g-morph-word')) t += n.textContent;
        else if (n.nodeType !== 8) return null;
      }
      return t;
    }
    /* where all of it stands now (page coordinates: a scroll of the page does not make them old), and the text of what holds only text */
    /* the scroll of the page, kept as it scrolls: read in a change it would lay the changed page out at once (the reads of an update come later, all in one) */
    let PX = 0, PY = 0;
    /* when the page (the window or a box in it) scrolled last: what changes while it scrolls is drawn for the scroll, not changed (see changed()) */
    let SCROLL_AT = -1e9;
    /* what an animation that runs now moves (a glide, an entry, the page's own): element -> [x, y] of its transform. The places kept are where
       things stand in the layout, without it, and a glide starts where that layout plus what runs on it now puts the element: a place read while
       a glide runs would be kept with the glide in it (sanstv.ru/admin/online: the counter in the footer that changed 200 ms after an update
       glided the rows again from where they had been when the update read them, they jumped back and came again) */
    function shifts(box) {
      const m = new Map();
      if (!document.getAnimations) return m;
      for (const a of document.getAnimations()) {
        const t = a.effect && a.effect.target;
        if (!t || t.nodeType !== 1 || a.effect.pseudoElement || m.has(t) || !box.contains(t)) continue;
        if (!a.effect.getKeyframes().some(k => k.transform != null || k.translate != null)) continue;   /* only what moves it (not a fade, not a flash) */
        const x = new DOMMatrixReadOnly(getComputedStyle(t).transform);
        if (x.m41 || x.m42) m.set(t, [x.m41, x.m42]);
      }
      return m;
    }
    /* what a CSS transition or the page's own animation moves in the layout right now (a marker that follows a pointer, a bar that grows):
       it is the page's motion, not a change of its content, and it changes every frame while it runs - a glide would start again on each one.
       Such an element is left out of the moves (the morph's own glides and the animations that are not about the layout are not counted) */
    const LAYOUT = /^(left|top|right|bottom|inset|width|height|margin|padding)/;
    function movingNow() {
      const moving = new Set();
      if (!document.getAnimations) return moving;
      for (const a of document.getAnimations()) {
        const t = a.effect && a.effect.target;
        if (!t || t.nodeType !== 1 || a.effect.pseudoElement || a.id === 'g-morph') continue;
        const props = a.transitionProperty ? [a.transitionProperty] : a.effect.getKeyframes().flatMap(k => Object.keys(k));
        if (props.some(p => LAYOUT.test(p))) moving.add(t);
      }
      return moving;
    }
    /* how far what runs now moves an element: its own animation and the ones of the boxes it is in */
    const shiftOf = (e, sh, box) => { let x = 0, y = 0; for (let p = e; p && p !== box; p = p.parentElement) { const s = sh.get(p); if (s) { x += s[0]; y += s[1]; } } return [x, y]; };
    /* what a row that goes needs of the parent it goes back into: its border, its scroll, whether it is positioned (static: made relative for the ghosts) */
    const frame = (e, pos) => ({ cl: e.clientLeft, ct: e.clientTop, sl: e.scrollLeft, st: e.scrollTop, flat: (pos || getComputedStyle(e).position) === 'static' });
    /* What is kept of a box: its children down to 3 levels, and the rows (li, data-key, id) at any depth, not inside a row; at most 2000. On the
       page the levels count again from <main> and from each element with an id (a place the page writes into). A box watched by itself is kept,
       not what is in it. What is not drawn (display: none, what a closed <details> holds besides its summary, content-visibility: hidden) is not
       gone into: the browser has not worked its styles out, a read would make it work out all of them (~80 ms for a closed <details> with a
       few thousand elements in it) */
    function snapshot(W) {
      if (!W.box.isConnected) return;
      W.dirty = false;
      skips();
      PX = scrollX; PY = scrollY;
      const sx = PX, sy = PY, cache = new Map(), lazy = new Map(), b = W.box.getBoundingClientRect(), stuck = new Set(), floated = new Set(), page = W.page, sh = shifts(W.box);
      W.at = Object.assign({ x: b.left + sx, y: b.top + sy, h: b.height, seen: onScreen(b) }, frame(W.box));
      W.text = plain(W.box);   /* a box that is only text (a status line): its text is kept too */
      W.T = timings(W.box);
      /* in a content-visibility box out of the viewport (s: [box, its rect]): not laid out, its box stands for it */
      (function walk(n, depth, s, ox, oy) {   /* ox, oy: how far the boxes it is in are moved by what runs now (shifts) */
        const shut = n.tagName === 'DETAILS' && !n.open;
        for (const e of n.children) {
          if (cache.size >= 2000) return;
          if (SKIP.has(e.tagName) || OWN.test(e.className) || (page && e.matches(INERT)) || (shut && e.tagName !== 'SUMMARY')) continue;
          const own = WATCHED.has(e), mark = page && (e.id || e.tagName === 'MAIN');
          const keep = own || mark || depth < 3 || e.tagName === 'LI' || e.id || e.hasAttribute('data-key');
          let inner = s;
          const mv = sh.size ? sh.get(e) : null, ex = mv ? ox + mv[0] : ox, ey = mv ? oy + mv[1] : oy;
          if (s) { if (keep) { if (!lazy.has(s[0])) lazy.set(s[0], { x: s[1].left + sx, y: s[1].top + sy, w: s[1].width, h: s[1].height }); cache.set(e, { lazy: s[0] }); } }
          else {
            const rs = e.getClientRects();
            if (!rs.length) continue;   /* not drawn, nor anything in it */
            if (keep) {
              const r = e.getBoundingClientRect(), holds = e.tagName !== 'LI' && e.firstElementChild;   /* a box rows may go back into (not a row: nothing goes back into a row) */
              const c = { x: r.left + sx - ex, y: r.top + sy - ey, w: r.width, h: r.height };   /* in the layout, without what runs on it (shifts) */
              const pos = page || holds ? getComputedStyle(e).position : null;
              if (holds) Object.assign(c, frame(e, pos));
              /* on the page: what stays in the window as the page scrolls (fixed, sticky, or in one of them) is kept where it is in the window; what
                 floats over the page (fixed, or absolute right in it) and what is in it neither glides nor fades out (a cookie banner, a chat, an anchored
                 ad: another script's layer, not the page's content) */
              if (page) {
                let fx = pos === 'fixed' || pos === 'sticky';
                if (!fx && stuck.size) for (let p = e.parentElement; !fx && p && p !== W.box; p = p.parentElement) fx = stuck.has(p);
                if (fx) { stuck.add(e); c.x = r.left - ex; c.y = r.top - ey; c.fx = 1; }
                let out = pos === 'fixed' || (pos === 'absolute' && e.parentElement === W.box);
                if (!out && floated.size) for (let p = e.parentElement; !out && p && p !== W.box; p = p.parentElement) out = floated.has(p);
                if (out) { floated.add(e); c.out = 1; }
              }
              cache.set(e, c);
            }
            if (e.firstElementChild) { const cv = getComputedStyle(e).contentVisibility; if (cv === 'hidden') continue; if (cv === 'auto') { const r = e.getBoundingClientRect(); if (!onScreen(r)) inner = [e, r]; } }
          }
          if (own || e.tagName === 'LI' || FORM.has(e.tagName) || (page && e.matches(ASIDE))) continue;
          walk(e, mark ? 0 : depth + 1, inner, ex, ey);
        }
      })(W.box, 0, skipper()(W.box), 0, 0);
      W.cache = cache; W.lazy = lazy;
    }
    /* read again when the box has settled: after what runs in it now, after the next frame (the layout is there then, the reads cost nothing).
       A hidden tab draws no frames: it is read when the browser is idle, in the background, so it is ready when the tab is shown again */
    const whenIdle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1000 }) : f => setTimeout(f, 50);
    function settle(W, ms) {
      if (!W.live) return;   /* the page still loading: read once it is idle */
      clearTimeout(W.timer);
      W.timer = setTimeout(() => {
        const wait = W.busy - performance.now();
        if (wait > 0) return settle(W, wait + 20);
        if (document.hidden) whenIdle(() => snapshot(W));
        else requestAnimationFrame(() => setTimeout(() => snapshot(W)));
      }, ms || 0);
    }
    /* it changed where nothing is animated (the kit's parts, what runs, what shows or hides): read again soon, not on every such change */
    function stale(W) { if (!W.soon) W.soon = setTimeout(() => { W.soon = 0; settle(W, 0); }, 150); }
    let listening = false;
    function listen() {
      if (listening) return;
      listening = true;
      const all = () => WATCHED.forEach(W => settle(W, 120));   /* once the scroll or the resize stops */
      addEventListener('scroll', () => { PX = scrollX; PY = scrollY; SCROLL_AT = performance.now(); all(); }, { passive: true, capture: true });
      addEventListener('resize', all, { passive: true });
      if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', all);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) all(); });
    }
    /* Glass.morph wrote into a watched box (or around one): that is no change to animate again; read where things stand when it is over */
    function wrote(target, ms) {
      WATCHED.forEach(W => {
        if (W.box !== target && !W.box.contains(target) && !target.contains(W.box)) return;
        W.mo.takeRecords();
        W.dirty = true;   /* what it kept is from before this write: a change before it is read again is not animated from there (see changed()) */
        W.busy = Math.max(W.busy, performance.now() + ms + 100);
        settle(W, 0);
      });
    }
    const textOf = list => list.map(e => e.textContent).join('').replace(/[\d\s.,%]/g, '');
    const HOT = new WeakMap();   /* element -> [when it changed last, how many times in a row it changed again right after that] */
    function changed(W, recs) {
      const box = W.box;
      if (!box.isConnected) return;
      skips();
      const ours = new Map(), aside = new Map();   /* per target: most records of an update have one (the list) */
      recs = recs.filter(r => { const t = elOf(r.target); if (!t) return false; let v = ours.get(t); if (v === undefined) ours.set(t, v = owner(t) === box); return v; });   /* a box watched by itself in this one animates its own */
      const mine = recs.length;
      recs = recs.filter(r => !ownRecord(r, aside));
      if (recs.length < mine) stale(W);   /* the kit's parts may have moved what is around them */
      /* a row that was hidden and is shown (Show more) comes in; anything else that shows or hides only moves things */
      const shownRows = [];
      recs = recs.filter(r => {
        if (r.type !== 'attributes') return true;
        if (r.attributeName === 'hidden' && r.oldValue !== null && !r.target.hidden && r.target.tagName === 'LI') shownRows.push(r.target);
        else stale(W);
        return false;
      });
      if (!recs.length && !shownRows.length) return;
      const added = [];
      recs.forEach(r => r.addedNodes.forEach(n => { if (n.nodeType === 1 && n.isConnected) added.push(n); }));
      const fits = () => (W.page ? added.flatMap(n => [n, ...$$('[data-g-fit]', n)]).filter(n => n.matches('[data-g-fit]')) : $$('[data-g-fit]', box))
        .forEach(b => { if (!b._gFit && kit.fit) kit.fit(b); });   /* what the kit left to the update (a fit box in a watched box) */
      /* While the page scrolls (within 200 ms of the last scroll event of the window or of any box) what changes is drawn for the scroll: a
         virtual list that writes the rows that come into view, rows loaded as the end comes near, a bar that follows the scroll, a panel that
         shows what came under the still pointer. It is not a change of the content: nothing is animated, it is only read again (the scroll
         that stops reads all anyway). The same write at another time animates as ever */
      if (performance.now() - SCROLL_AT < 200) { fits(); stale(W); return; }
      const m = motion();
      if (quiet() || m >= 3) { fits(); settle(W, 0); return; }
      /* Glass.morph wrote into this box and where things stand is not read again yet: the places kept are from before that write, a glide from them
         would take the rows back to where they were and bring them again (sanstv.ru/find-words: an ad slot that a script put in 1 s after the switch) */
      if (W.dirty) { fits(); stale(W); return; }   /* a hidden page draws nothing (nor one that does not keep up): only where things stand is read again */
      /* thousands of elements put in or taken out at once that are most of the box (a long table written anew) are a new picture, not a move:
         not animated, only read again - every frame of it would lay out and paint the thousands of rows (sanstv.ru/admin/online, 4000 rows
         refreshed every 5 s: frames of 0.4-0.7 s in a row, 2.3 s for the refresh). A page that puts in only what changed is animated */
      /* what is new or gone counts, not what was only moved (taken out and put back: the same node) - a page that puts in only what changed
         (new rows, a row moved to its place) is animated, a table written anew is not */
      const outs = new Set(), ins = new Set();
      for (const r of recs) if (r.type === 'childList') { r.removedNodes.forEach(n => { if (n.nodeType === 1) outs.add(n); }); r.addedNodes.forEach(n => { if (n.nodeType === 1) ins.add(n); }); }
      let many = 0;
      for (const set of [ins, outs]) for (const n of set) { if ((set === ins ? outs : ins).has(n)) continue; many += 1 + n.getElementsByTagName('*').length; }
      if (many > 3000 && many * 2 > box.getElementsByTagName('*').length) { fits(); stale(W); return; }
      if (W.page) {
        if (!W.live) { fits(); stale(W); return; }   /* the page is still loading: it is being built, not changed */
        /* an element that changed twice right before (within 80 ms each time) runs (a clock, a counter, a game): left as it is until it pauses.
           The page changing on every frame (many elements, each once in a while) is left as it is too */
        const now = performance.now(), hot = new Set();
        new Set(recs.map(r => elOf(r.target))).forEach(t => { if (!t) return; const h = HOT.get(t) || [-1e9, 0]; h[1] = now - h[0] < 80 ? h[1] + 1 : 0; h[0] = now; HOT.set(t, h); if (h[1] >= 2) hot.add(t); });
        if (hot.size) recs = recs.filter(r => !hot.has(elOf(r.target)));
        if (recs.length || shownRows.length) { W.rush = now - W.last < 60 ? W.rush + 1 : 0; W.last = now; }
        if ((!recs.length && !shownRows.length) || W.rush >= 3) { fits(); stale(W); return; }
      }
      /* what went (top of each subtree taken out, with the parent it was in), what came (top of each subtree put in), whose text changed and what it was */
      const gone = [], came = new Set(), texts = new Set(), olds = new Map();
      const listed = new Set(recs.filter(r => r.type === 'childList').map(r => r.target));   /* the old value of a text node is the text of its element only when it was its one node */
      recs.forEach(r => {
        if (r.type === 'characterData') { const p = r.target.parentElement; if (p) { texts.add(p); if (!olds.has(p) && !listed.has(p) && p.childNodes.length === 1) olds.set(p, r.oldValue); } return; }
        let els = 0;
        r.removedNodes.forEach(n => { if (n.nodeType !== 1 || OWN.test(n.className)) return; els++; if (!box.contains(n)) gone.push([n, r.target]); });
        r.addedNodes.forEach(n => { if (n.nodeType !== 1 || OWN.test(n.className)) return; els++; if (box.contains(n)) came.add(n); });
        if (!els && r.target.nodeType === 1) {   /* only its text nodes: a new text; the one it had is what was taken out, when that was all of it */
          texts.add(r.target);
          if (!olds.has(r.target) && !r.previousSibling && !r.nextSibling) { const t = textOfNodes(r.removedNodes); if (t != null) olds.set(r.target, t); }
        }
      });
      /* The page wrote the same text again while it still turns or lights up (a second write of one click): the animation goes back in, as far as it
         got (a negative delay), instead of being cut */
      texts.forEach(e => {
        const run = e._gRun, t = e.firstChild;
        if (!run || !t || t.nodeType !== 3 || e.childNodes.length !== 1 || t.nodeValue !== run.to) return;
        const late = -Math.round(performance.now() - run.at) + 'ms';
        run.nodes.forEach(n => { if (n.nodeType !== 1) return; if (n.classList.contains('g-reel')) n.style.setProperty('--g-reel-shift', late); else n.style.animationDelay = late; });
        t.replaceWith(...run.nodes);
        texts.delete(e);
      });
      const fresh = [...came].filter(n => !W.cache.has(n));   /* one that only moved is not new: its place is kept */
      const was = e => olds.has(e) ? olds.get(e) : e === box ? W.text : undefined;   /* the text it had: what the records took out of it */
      const retext = [...texts].filter(e => { const t = was(e); return box.contains(e) && !e.children.length && t != null && t !== e.textContent; });
      if (!gone.length && !fresh.length && !retext.length && !shownRows.length && ![...came].some(n => W.cache.has(n))) { fits(); stale(W); return; }   /* nothing that shows (a text that is the same again) */
      let o = {};
      if (calm()) o = { leave: false, move: false, reel: false, height: false };
      o = tame(o, m);   /* a browser that does not keep up: less motion */
      if (W.page) o.height = false;   /* the page has no box to grow: what is below a change glides */
      const T = W.T || timings(box), ctx = stage(box, o, T, true);
      ctx.probe = m !== MOTION;   /* its tuning as read when it settled: read now, after the page's write, it would work the styles out once more */
      /* what was passing from the last update where this one changes is over now: the text of an element whose text changes, what fades out of a
         parent that changes (a change elsewhere does not cut what plays there) */
      texts.forEach(e => $$('.g-reel, .g-morph-word', e).forEach(b => { if (b._finish) b._finish(); }));
      new Set([...gone.map(g => g[1]), ...[...came].map(n => n.parentElement)]).forEach(p => { if (p) [...p.children].forEach(e => { if (AUX.test(e.className)) { if (e._done) e._done(); else e.remove(); } }); });
      /* the height it had: its own, or where its last height animation is (a style read, no layout); that one is let go */
      if (box._hAnim) { const an = box._hAnim, k = an.effect.getComputedTiming().progress; ctx.h0 = k == null ? (W.at ? W.at.h : null) : box._hFrom + (box._hTo - box._hFrom) * k; box._hDone(); an.cancel(); }
      else if (W.at) ctx.h0 = W.at.h;
      ctx.h0Seen = !!(W.at && W.at.seen);
      ctx.h0End = W.at ? W.at.y - scrollY + ctx.h0 : 0;
      /* Pairs, as Glass.morph pairs: a row is its key or its text wherever it went (another list); the rest by the place in its parent, and down
         into what is paired. pairs: new element -> old one, back: old -> new */
      const pairs = new Map(), back = new Map(), oldTops = gone.map(g => g[0]);
      KIDS = new WeakMap();   /* nothing changes while the trees are paired (up to the writes of the texts below) */
      const key = e => { const k = explicitKey(e, o); if (k) return k; const t = e.tagName === 'LI' && sig(e); return t ? 'LI|' + t : null; };
      const index = tops => { const m = new Map(); tops.forEach(t => [t, ...t.querySelectorAll('li, [data-key], [id]')].forEach(e => { const k = key(e); if (k != null) m.set(k, m.has(k) ? null : e); })); return m; };
      const oi = index(oldTops), ni = index(fresh), g = { map: new Map(), claimed: new Set() };
      ni.forEach((n, k) => { const e = oi.get(k); if (n && e) { g.map.set(n, e); g.claimed.add(e); } });
      const pair = (a, b) => { pairs.set(b, a); back.set(a, b); };
      /* two equal subtrees: what is in them is paired one by one only where an element whose place is kept is in them (it may glide); else the new
         one stands for all of the old one (nothing in it goes or comes: eqOld / eqNew) */
      const holds = new Set();
      W.cache.forEach((c, e) => { for (let p = e.parentElement; p && p !== box && !holds.has(p); p = p.parentElement) holds.add(p); });
      const eqOld = new Set(), eqNew = new Set();
      const same = (a, b) => { if (!holds.has(a)) { eqOld.add(a); eqNew.add(b); return; } const x = kids(a), y = kids(b); x.forEach((c, i) => { if (y[i]) { pair(c, y[i]); same(c, y[i]); } }); };
      const walk = (oldL, newL) => {
        const m = match(oldL, newL, o, () => textOf(oldL) === textOf(newL));
        m.pairs.forEach(([i, j]) => { const a = m.oldL[i], b = m.newL[j]; pair(a, b); if (FORM.has(a.tagName)) return; if (a.isEqualNode(b)) same(a, b); else walk(kids(a), kids(b)); });
        m.foreign.forEach(([j, e]) => pair(e, m.newL[j]));
      };
      const byParent = new Map(), side = p => byParent.get(p) || byParent.set(p, [[], []]).get(p);
      gone.forEach(([n, p]) => side(p)[0].push(n));
      fresh.forEach(n => side(n.parentElement)[1].push(n));
      G = g; R = null;
      byParent.forEach(([ol, nl]) => { if (ol.length && nl.length) walk(ol, nl); });
      G = null;
      g.map.forEach((e, n) => { if (!pairs.has(n)) pair(e, n); });   /* a keyed row that went to a parent of its own */
      /* a new text in a place that stays (the same node, or the new one of a pair): a number turns, new words light up (writes, before the reads) */
      KIDS = null;
      const sx = PX, sy = PY, sh = shifts(box);   /* no layout is read before the reads of flush(): the writes here would lay it out again */
      const view = c => c.fx ? { left: c.x, top: c.y, width: c.w, height: c.h, right: c.x + c.w, bottom: c.y + c.h }
        : { left: c.x - sx, top: c.y - sy, width: c.w, height: c.h, right: c.x - sx + c.w, bottom: c.y - sy + c.h };
      /* where it stood: its own place or the old one's it is, else the place of what holds it */
      const near = e => { for (let p = e; p && p !== box; p = p.parentElement) { const c = W.cache.get(p) || W.cache.get(pairs.get(p)); if (c) return c; } return null; };
      /* on the screen: what was read of it (it, or the old one it is) is, or a box no taller than the window that holds it is; a taller box (the
         page, a long table written anew) tells nothing of where a cell of it stands - that is not animated (sanstv.ru/admin/online: a table of
         thousands of rows written anew every 5 s turned the number of every row, ~3700 reels with a blur, the page drew a frame a second) */
      const shown = e => { const c = near(e); if (!c || c.lazy) return false; const v = view(c); return onScreen(v) && (c === W.cache.get(e) || c === W.cache.get(pairs.get(e)) || v.height <= innerHeight); };
      let turns = 0;   /* numbers that turn in this update: a screen holds no more than a few dozen */
      const boards = [];
      const jobs = retext.map(e => [e, was(e)]);
      pairs.forEach((a, b) => { if (!a.children.length && !b.children.length && a.textContent !== b.textContent) jobs.push([b, a.textContent]); });
      jobs.forEach(([e, from]) => {
        const at = near(e); if (at && at.out) return;   /* a text in what floats over the page is not lit up nor turned */
        const t = e.firstChild, to = t && t.nodeValue;
        if (!t || t.nodeType !== 3 || e.childNodes.length !== 1 || from === to) return;
        const seen = shown(e);
        if (!seen) return;   /* not on the screen: the new text is there, nothing turns or lights up */
        const split = o.reel !== false ? numSplit(from, to) : null;
        const d = o.reel === false || turns >= 100 ? null : split ? reelsOf(split, T) : turned(from, to, o, ctx, e);
        if (d) { t.nodeValue = from; t.replaceWith(d.frag); boards.push(...d.boards); turns += d.boards.length; e._gRun = { to, nodes: d.nodes, at: performance.now() }; }   /* measured with the reads of the update */
        else if (o.flash !== false) { t.nodeValue = from; const f = words(t, to, ctx); if (f) { const nodes = [...f.childNodes]; t.replaceWith(f); e._gRun = { to, nodes, at: performance.now() }; } else t.nodeValue = to; }
      });
      /* where each one stood: its own place, or the place of the old one it is (page coordinates to the viewport), and on it what runs now (a glide
         of the last update, its own or of the box it is in: where it is drawn now) */
      const from = e => {
        const c = W.cache.get(e) || (pairs.has(e) ? W.cache.get(pairs.get(e)) : null);
        if (!c || c.out) return null;
        if (c.lazy) { const L = W.lazy.get(c.lazy); return L ? { box: c.lazy, at: view(L) } : null; }
        const v = view(c);
        if (sh.size) { const [x, y] = shiftOf(e, sh, box); if (x || y) { v.left += x; v.right += x; v.top += y; v.bottom += y; } }
        return v;
      };
      /* what may have moved: each element whose place is kept, or the new one of it (in this box, not in a box watched by itself) */
      const force = new Set(shownRows);
      if (o.move !== false) W.cache.forEach((c, e) => {
        const n = e.isConnected && box.contains(e) ? e : back.get(e);
        if (!n || force.has(n) || ctx.moves.has(n) || owner(n.parentElement) !== box) return;
        const f = from(n); if (f) ctx.moves.set(n, f);
      });
      /* what comes in: the top of what is new, but a new box that holds old rows does not come in itself (they glide to it), only its new rows do */
      const carry = new Set();
      pairs.forEach((a, b) => { for (let p = b.parentElement; p && p !== box && !carry.has(p); p = p.parentElement) carry.add(p); });
      W.cache.forEach((c, e) => { if (e.isConnected) for (let p = e.parentElement; p && p !== box && !carry.has(p); p = p.parentElement) carry.add(p); });
      const into = n => { if (OWN.test(n.className) || eqNew.has(n)) return; if (!force.has(n) && (pairs.has(n) || W.cache.has(n) || carry.has(n))) kids(n).forEach(into); else ctx.entering.push(n); };   /* a board that turns or marked words are the kit's, not new content */
      fresh.forEach(into);
      shownRows.forEach(n => { if (!ctx.entering.includes(n)) ctx.entering.push(n); });
      /* what goes: fades out where it stood, in the place of its parent (the parent, or the new one of it); a box that held rows that live on does not */
      const ghosts = [];
      const hasPaired = e => [...e.querySelectorAll('*')].some(d => back.has(d));
      const leave = (e, p, oldParent) => {
        if (ghosts.length >= MAX || !p || !p.isConnected || (W.page && p === box)) return;   /* what goes right out of <body> floated over the page */
        const c = W.cache.get(e), pc = oldParent === box ? W.at : W.cache.get(oldParent);
        if (!c || c.lazy || c.out || !pc || pc.lazy || pc.cl == null || !onScreen(view(c))) return;
        const copy = e.cloneNode(true);   /* a copy: the node that went stays the page's */
        [copy, ...copy.querySelectorAll('[id]')].forEach(x => x.removeAttribute('id'));
        copy.querySelectorAll('input, select, textarea, button').forEach(x => { x.disabled = true; });
        ghosts.push([copy, p, c.x - pc.x - pc.cl + pc.sl, c.y - pc.y - pc.ct + pc.st, c.w, c.h, pc.flat, 0, 0]);   /* the old parent's frame: the new one of it is of its kind */
      };
      const out = (e, p, oldParent) => {
        if (eqOld.has(e)) return;   /* the same again: nothing of it goes */
        if (back.has(e)) { const b = back.get(e); kids(e).forEach(k => out(k, b, e)); return; }
        if (hasPaired(e)) return;
        leave(e, p, oldParent);
      };
      if (o.leave !== false) gone.forEach(([e, p]) => out(e, p, p));
      /* play it: the same as Glass.morph from here; the reads of flush() are where all of it is read again (the cache) */
      ctx.ghosts = ghosts;
      if (W.page) {   /* on the page, only where it changed is measured; what floats over the page (fixed, or absolute right in it), and what comes into it, does not come in */
        const sc = new Set();
        gone.forEach(g => sc.add(g[1])); came.forEach(n => sc.add(n.parentElement)); retext.forEach(e => sc.add(e)); shownRows.forEach(e => sc.add(e.parentElement));
        ctx.scope = [...sc].filter(n => n && n.isConnected);
        /* it floats, or is in what floats - asked of the styles as they are now, not of what was read before: the layer of another script is often
           put in before its stylesheet makes it fixed (a consent banner); one answer per element for the whole update */
        const fl = new Map();
        const floats = p => { if (!p || p === box) return false; if (fl.has(p)) return fl.get(p); const q = getComputedStyle(p).position, v = q === 'fixed' || (q === 'absolute' && p.parentElement === box) || floats(p.parentElement); fl.set(p, v); return v; };
        ctx.floats = floats;
      }
      ctx.reels = boards.length;
      ctx.onRead = () => snapshot(W);
      ctx.onWrite = () => { const writes = boards.map(b => b._arm()); writes.forEach(w => w()); };   /* the boards take their size after the reads (and after the ghosts are checked against them): all read, then all write */
      ctx.flush();   /* the ghosts go in there, after its reads */
      W.mo.takeRecords();   /* the copies, the boards, the marked words: written here, not changes */
      W.busy = performance.now() + (ctx.until || 0) + 100;
      /* where all of it stands was read in the update (onRead: what glides or comes in moves by transform, the layout stays); read again when it is over
         only after numbers turned or words lit up (their text, back in place, may be a little wider or narrower than the board was) */
      if (jobs.length) settle(W, 0);
      /* the boxes it is in: what is below it moves as it grows, they read where all of it stands when it is over */
      WATCHED.forEach(V => { if (V !== W && V.box.contains(box)) { V.busy = Math.max(V.busy, W.busy); settle(V, 0); } });
    }
    /* A [data-g-fit] box that is written anew starts at the width the one before it had measured. Without it a thousand rows are styled and laid out at the default width of a
       column, measured, and all of that once more at their own. It is measured all the same (a row is one line, its text is as wide in any column). An observer of its own, made
       before those of the watched boxes: observers are called in that order, and the first of them to read anything lays the whole page out */
    let WIDTHS = null;
    const inFit = n => n.nodeType !== 1 ? [] : n.matches('[data-g-fit]') ? [n] : n.firstElementChild ? $$('[data-g-fit]', n) : [], widthOf = b => b.style.getPropertyValue('--g-text-w');
    function carry(recs) {
      const at = new Map();   /* parent -> [the new boxes, the ones taken out of it] */
      recs.forEach(r => { if (!r.addedNodes.length && !r.removedNodes.length) return; let v = at.get(r.target); if (!v) at.set(r.target, v = [[], []]); r.addedNodes.forEach(n => { v[0].push(n); }); r.removedNodes.forEach(n => { v[1].push(n); }); });
      at.forEach(([put, out]) => {
        if (!put.length || !out.length) return;
        const fresh = put.filter(n => n.isConnected).flatMap(inFit).filter(b => !widthOf(b)); if (!fresh.length) return;
        const was = out.flatMap(inFit).map(widthOf);
        if (was.length === fresh.length) fresh.forEach((b, i) => { if (was[i]) [b, ...$$('.g-list', b)].forEach(l => l.style.setProperty('--g-text-w', was[i])); });
      });
    }
    function watch(box) {
      if (typeof box === 'string') box = document.querySelector(box);
      if (!box || !window.MutationObserver) return null;
      if (WATCHED.has(box)) return WATCHED.get(box).stop;
      const page = box === document.body || box === document.documentElement;
      const W = { box, page, cache: new Map(), lazy: new Map(), at: null, busy: 0, timer: 0, soon: 0, live: !page, rush: 0, last: 0 };
      if (!WIDTHS) { WIDTHS = new MutationObserver(carry); WIDTHS.observe(document, { childList: true, subtree: true }); }
      W.mo = new MutationObserver(recs => changed(W, recs));
      W.mo.observe(box, { childList: true, subtree: true, characterData: true, characterDataOldValue: true, attributes: true, attributeFilter: ['hidden', 'open'], attributeOldValue: true });
      if (window.ResizeObserver) { W.ro = new ResizeObserver(() => settle(W, 50)); W.ro.observe(box); }
      if (!box.hasAttribute('data-g-no-enter')) box.setAttribute('data-g-no-enter', '');   /* its rows come in here, not by the generic entrance of new rows */
      W.stop = () => { W.mo.disconnect(); if (W.ro) W.ro.disconnect(); clearTimeout(W.timer); clearTimeout(W.soon); WATCHED.delete(box); };
      WATCHED.set(box, W);
      listen();
      if (!page) snapshot(W);
      else {   /* the page as it loads is built, not changed: it is read and animated once it is loaded and the browser is idle (what the page
                  still draws in its first moments, a background, an icon, would make every read of the layout work out all its styles again) */
        const go = () => (window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 200))(() => settled(() => setTimeout(() => { W.live = true; snapshot(W); })));
        if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true });
      }
      return W.stop;
    }
    morph.watch = watch;
    morph.busy = () => { const now = performance.now(); for (const W of WATCHED.values()) if (W.busy > now) return true; return false; };
    morph.busyUntil = () => { let t = 0; for (const W of WATCHED.values()) t = Math.max(t, W.busy); return t; };   /* when what plays now is over (performance.now() time) */
    morph.watching = n => { for (const b of WATCHED.keys()) if (b.contains(n)) return true; return false; };
    morph.motion = n => { if (n != null) setMotion(n); return MOTION; };   /* the step of motion (see gauge): read, or set */
    return morph;
  })();
  kit.morph = morph;
  kit.watch = morph.watch;
  /* <body data-g-still>: the pointer's enter / leave events are not delivered while the page animates (what glides under a still pointer would
     fire them, and a hover that changes the page would answer with another animation). Clicks and moves go on; :hover in CSS is the browser's */
  const HOVER = ['mouseover', 'mouseout', 'mouseenter', 'mouseleave', 'pointerover', 'pointerout', 'pointerenter', 'pointerleave'];
  const moving = () => document.body && document.body.hasAttribute('data-g-still') && morph.busy();
  /* What was held back is given afterwards, as the browser would have given it: once the animation is over, the hover goes from the element the
     page last heard of (hovered) to the one under the pointer (out, leave, over, enter); and a press during the animation first brings the hover
     to what it presses (a click comes after the hover of what it clicks: a page that acts on the hovered item gets the right one). Only after
     something was held back; else the browser's own events are all there is */
  let hovered = null, held = false, px = -1, py = -1, replaying = false, wait = 0;
  addEventListener('pointermove', e => { px = e.clientX; py = e.clientY; }, { capture: true, passive: true });
  HOVER.forEach(t => addEventListener(t, e => {
    if (replaying) return;
    px = e.clientX; py = e.clientY;
    if (moving()) { e.stopImmediatePropagation(); if (!held) { held = true; later(); } return; }
    if (t === 'mouseover') hovered = e.target;
    if (t === 'mouseout' && !e.relatedTarget) hovered = null;   /* the pointer left the window */
  }, true));
  function later() { clearTimeout(wait); wait = setTimeout(() => { if (moving()) later(); else follow(document.elementFromPoint(px, py)); }, Math.max(20, morph.busyUntil() - performance.now() + 20)); }
  function follow(to) {
    held = false; clearTimeout(wait);
    const from = hovered && hovered.isConnected ? hovered : null;
    if (from === to) return;
    const fire = (el, type, rel) => {
      const bubbles = !/enter|leave/.test(type), init = { bubbles, cancelable: bubbles, composed: true, view: window, clientX: px, clientY: py, relatedTarget: rel };
      el.dispatchEvent(type.startsWith('pointer') && window.PointerEvent ? new PointerEvent(type, Object.assign({ pointerId: 1, pointerType: 'mouse', isPrimary: true }, init)) : new MouseEvent(type, init));
    };
    const chain = el => { const a = []; for (let n = el; n; n = n.parentElement) a.push(n); return a; };
    const outOf = from ? chain(from).filter(n => !to || !n.contains(to)) : [], into = to ? chain(to).filter(n => !from || !n.contains(from)).reverse() : [];
    replaying = true;
    try {
      ['pointer', 'mouse'].forEach(k => {   /* the pointer events, then the mouse ones, as the browser gives them */
        if (from) { fire(from, k + 'out', to); outOf.forEach(n => fire(n, k + 'leave', to)); }
        if (to) { fire(to, k + 'over', from); into.forEach(n => fire(n, k + 'enter', from)); }
      });
    } finally { replaying = false; }
    hovered = to;
  }
  addEventListener('pointerdown', e => { if (held) follow(e.target); }, true);
  /* the boxes marked data-g-morph are watched from the start (a change made early is animated too), and those put in later as they come */
  function start() {
    $$('[data-g-morph]').forEach(b => morph.watch(b));
    if (!global.MutationObserver) return;
    new MutationObserver(recs => recs.forEach(r => r.addedNodes.forEach(x => {
      if (x.nodeType !== 1) return;
      if (x.matches('[data-g-morph]')) morph.watch(x);
      if (x.firstElementChild) $$('[data-g-morph]', x).forEach(b => morph.watch(b));
    }))).observe(document.documentElement, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
