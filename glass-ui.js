/*!
 * Glass UI — vanilla JS for glass-ui.css. No dependencies.
 * Passive: the page is drawn by CSS alone. After first paint the script prepares markup that needs it (builds the select / pager / "more" parts, fills ARIA) in idle time,
 * or on the first pointer / key / focus on a component. ALL behaviour is handled by delegated listeners on `document`, with the state kept in the DOM,
 * so elements added later work the same. Call Glass.init(root) after inserting markup that has to be built (select, pager, more, number, color, file, menu).
 * Markup is plain HTML: native elements, ARIA roles and data- attributes (see glass-ui.css).
 *
 *   <select data-g-select multiple>   -> multi-select: list stays open, toggles options, shows "A, B" or "3 selected"
 *   <select data-g-select>            -> glass dropdown (add data-searchable for a combobox filter)
 *   <option value="bots">Bots <small>12</small></option> -> the markup of an option goes into the list and the trigger, as <selectedcontent> does; a <small> in it is a dimmed side note at the right end, such as a count
 *     (give it a value: without one the value is the whole text, the count too). Options changed by a script are followed
 *   <select data-g-select data-searchable data-load-list="/url" [data-load-with="id1,id2": values of those fields are sent along as name=value, the list is narrowed by them]>  -> the options come from the server: GET /url?value=<typed text> returns [[text, value?], ...] (opens with value=""; the empty <option> is the "any" row, labelled data-clear-label)
 *   (automatic) every text <input> in a .g-field gets this cross; data-g-no-clear on the input or a container turns it off. Written by hand:
 *   <input pattern="…" data-error="Message" required>  -> checks in a .g-field: pattern as you type; empty required after leaving / on submit (data-error-required); red control + message under it
 *   <button class="g-input-end" data-icon="x" data-g-clear-input aria-label="Clear">  -> clear cross inside .g-input-wrap: shown while the <input> has a value, click empties it (fires `input`) and focuses it
 *   <a data-g-reset role="button" data-icon="undo-2" href="/list" data-keep="q">  -> reset of a GET form: inactive (aria-disabled) while every field except those in data-keep is at its default; a click puts those fields back (the kept ones stay, the address follows). href is the way without JS.
 *   <button class="g-input-end" data-g-password>  -> show/hide password (inside .g-input-wrap next to the <input type=password>)
 *   <div class="g-input-wrap g-stepper" data-g-number> -> number field with − / + buttons (data-step="-1" / "1")
 *   <div class="g-input-wrap g-color" data-g-color>    -> colour field: swatch (native picker) + hex text input
 *   <div class="g-file" data-g-file>   -> file upload: dropzone with a file list (add class g-file--field for a compact one-row version; data-max-size="10" in MB; `multiple` on the input accumulates files across picks, data-max-files caps the count)
 *   Glass.fileProgress('#uploader', fileOrIndex, 0..100)  -> show per-file upload progress (bar turns green at 100)
 *   Glass.morph / Glass.watch / data-g-morph -> glass-morph.js (a library of its own; with this file it measures [data-g-fit], highlights with the kit and ends the busy line)
 *   <button data-g-menu="#m" data-g-align="end"> + <div role="menu" id="m"> -> dropdown menu: buttons or links, <hr>; arrow keys, Esc, outside click; add data-g-menu-hover to open it on a mouse hover too
 *   <div role="tablist"><button>…</button>…</div> <div role="tabpanel">…</div>…  -> tabs / segmented control; roles, ids, aria-controls and hidden are filled in
 *   <button command="show-modal" commandfor="dlg"> -> opens <dialog id="dlg" closedby="any"> (closedby="any": a click on the backdrop closes it)
 *   <button command="close" commandfor="dlg" value="ok"> -> closes it (returnValue = button value)
 *   <input type="range">              -> fill is updated automatically
 *   <th aria-sort="none"><button>Name …</button></th> -> sortable column (text, or numeric via data-sort on the cells)
 *   <div class="g-clamp" data-g-clamp="3"><div class="g-clamp__text">…</div><button class="g-clamp__btn" hidden>more</button></div> -> text clamped to 3 lines with an inline more / less pill (hidden when the text fits)
 *   <ol class="g-list" data-g-more="6">  -> shows 6 items and a "Show K more" / "Show less" button (data-more-label="Show {n} more")
 *   <ol class="g-list" data-g-fit>     -> rows as wide as the longest text in the list (also data-g-fit on a box with several lists: the longest of all; or style="--g-chars: 9" for a width you know), as many columns as fit
 *   <table data-g-selectable> -> row selection
 *   <nav data-g-pager data-total="24" data-size="4" data-page="1"> -> pager
 *   <button data-size="sm" data-g-remove>Berlin</button>  -> removable chip: draws a × and removes itself on click (g:remove)
 *   <button data-size="sm" data-g-toggle aria-pressed="false">Design</button>  -> toggle chip
 *   <button data-g-toggle data-icon="eye-off" aria-pressed="true" aria-label="Hide ticked"></button>  -> round icon toggle (the state is aria-pressed; the button fires a non-bubbling `change` after it flips)
 *   <button popovertarget="p"> + <aside popover id="p"> -> native popover panel (top layer, closes on outside click / Esc)
 *   .g-shell--tools / [data-fixed]: the left panel is draggable; below a floor it stacks (html[data-g-stack]); width is kept per path in localStorage (g-shell-side:…)
 *   (automatic) touch hover: a finger on an element is a mouse over it ([data-g-hover] + mouseover/mouseenter for the page's handlers), lifted off it: no click; <html data-g-touch-hover="off"> turns it off
 *   title="…" on any element inside .g-root -> glass tooltip (data-tip-position="bottom" to show it below)
 *   data-icon="play" / data-icon-end="chevron-down" / data-icon="heart" on any element -> icon from glass-icons.css (Lucide subset, CSS masks; no JS involved)
 *   <li data-g-row><h4 data-g-swipe>…</h4><span data-g-actions><button aria-label="Delete" data-icon="trash-2"></button></span></li>  -> row actions: a pill on hover / focus, a swipe to the left on touch, the same buttons as a right-click menu (data-g-peek="name" on the list hints the swipe once)
 *   Glass.toast({ title, text, variant, duration })
 */
(global => {
  'use strict';
  let uid = 0;
  /* toast icon per variant: names from glass-icons.css */
  const ICONS = { info: 'info', success: 'check', warning: 'triangle-alert', danger: 'x' };

  /* element that an attribute such as data-g-menu="#id" points to */
  function target(el, attr) { return document.querySelector(el.getAttribute(attr)); }
  function $$(sel, root) { return [...(root || document).querySelectorAll(sel)]; }
  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  /* per-element state lives in a WeakMap, not on the DOM node: mem(node, key) reads, mem(node, key, value) writes */
  const state = new WeakMap();
  function mem(node, key, value) {
    let m = state.get(node);
    if (arguments.length < 3) return m && m[key];
    if (!m) state.set(node, m = {});
    return (m[key] = value);
  }
  /* attrs(el, { name: value, … }): several attributes at once */
  function attrs(node, o) { for (const k in o) node.setAttribute(k, o[k]); return node; }
  /* what the kit builds into the page's markup is not the page's: a morph of the page (glass-morph.js: the answer of a form, a framework's render)
     leaves it as it is. part: an element the kit put in; wrap: a box it put around elements of the page; owns: attributes it set or took away */
  function part(n) { n.setAttribute('data-g-part', ''); return n; }
  function wrapper(n) { n.setAttribute('data-g-wrap', ''); return n; }
  function owns(n, ...names) { const had = (n.getAttribute('data-g-attrs') || '').split(' ').filter(Boolean), add = names.filter(x => !had.includes(x)); if (add.length) n.setAttribute('data-g-attrs', had.concat(add).join(' ')); return n; }
  /* data(el, 'more-label', 'Show more'): the data-* attribute, or the default */
  function data(node, key, def) { return node.getAttribute('data-' + key) || def; }
  /* num(el, 'data-g-more', 5): an integer attribute, or the default */
  function num(node, attr, def) { return parseInt(node.getAttribute(attr), 10) || def; }
  function isDisabled(node) { return node.getAttribute('aria-disabled') === 'true'; }
  /* named controls of a form that go into its address (not buttons, files) */
  function fieldsOf(f) { return [...f.elements].filter(e => e.name && !e.disabled && /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/^(submit|button|reset|image|file)$/.test(e.type)); }
  /* true when e is at the value the kit leaves out of the address (empty text, unchecked box, first option / first radio, or data-default) */
  function atDefault(e) {
    const f = e.form, d = e.getAttribute('data-default');
    if (d !== null && e.type !== 'checkbox' && e.type !== 'radio' && !e.multiple) return e.value === d;
    if (e.type === 'checkbox') return !e.checked;
    if (e.type === 'radio') {
      if (!f) return !e.checked;
      const rs = fieldsOf(f).filter(r => r.type === 'radio' && r.name === e.name);
      return !e.checked || rs[0] === e;
    }
    if (e.tagName === 'SELECT') return e.selectedIndex <= 0;
    return e.value === '';
  }
  /* commit(field): a value changed by script gets the same input + change events as one typed by the user */
  function commit(node) { fire(node, 'input'); fire(node, 'change'); }
  function once(node, key) { const d = mem(node, 'done') || mem(node, 'done', {}); if (d[key]) return false; d[key] = 1; return true; }
  /* on(type, selector, fn, capture): one delegated listener on `document`; fn(event, matchedElement) runs when the target is inside `selector` */
  function on(type, sel, fn, capture) {
    document.addEventListener(type, e => { const t = e.target; let n; try { n = t.closest && t.closest(sel); } catch (err) { return; } if (n) fn(e, n); }, capture);   /* a selector the browser cannot parse (:is() before Chrome 88, :has() before Safari 15.4) leaves that handler off, as mount() does, instead of a SyntaxError on every event */
  }
  function fire(el, type, detail) { el.dispatchEvent(new CustomEvent(type, { bubbles: true, detail })); }
  /* aria(el, 'expanded' | 'selected' | 'pressed' | 'current', bool) */
  function aria(el, name, on) { el.setAttribute('aria-' + name, on ? 'true' : 'false'); }
  /* mount(selector, fn, root): runs fn once for every matching element (safe to call again after new markup is added) */
  function mount(sel, fn, root) { $$(sel, root).forEach(n => { if (once(n, sel)) fn(n); }); }
  /* ---------- Floating panel: shared by select, menu and nav "More" ----------
   * A native popover (top layer, so its blur sees the real page) placed by CSS anchor positioning: the trigger gets an anchor-name, the panel a position-anchor,
   * and glass-ui.css flips it above the trigger when there is no room below. JS only keeps the open state, outside press, Esc and arrow keys.
   * o: { anchor, align: 'start' | 'end', menu: arrow-key menu, items: close on item click, focusBack, onClose } */
  const floats = [];
  function floatPanel(trigger, panel, o) {
    o = o || {};
    const name = '--g-a' + (++uid);
    (o.anchor || trigger).style.setProperty('anchor-name', name); panel.style.setProperty('position-anchor', name);
    if (o.align === 'end') panel.style.setProperty('position-area', 'block-end span-inline-start');
    panel.setAttribute('popover', o.auto ? 'auto' : 'manual');
    const f = {
      trigger, panel, o,
      isOpen() { return floats.includes(f); },
      open() {
        if (f.isOpen()) return; floats.push(f);
        const host = trigger.closest('dialog, [popover]') || document.body;   // inside a modal dialog or popover the panel must stay in it
        if (panel.parentNode !== host) host.appendChild(panel);
        if (panel.showPopover) panel.showPopover();   /* a browser without the Popover API (iOS < 17): the panel is not raised, but nothing throws */
        aria(trigger, 'expanded', true);
      },
      close(focus) {
        const i = floats.indexOf(f); if (i < 0) return; floats.splice(i, 1);
        if (panel.hidePopover) panel.hidePopover();
        aria(trigger, 'expanded', false); if (o.onClose) o.onClose();
        if (focus) trigger.focus();
      }
    };
    if (o.auto) {   // popover="auto" + popovertarget: the browser toggles it, dismisses it on an outside click / Esc and returns the focus; here only the bookkeeping follows
      (trigger.closest('dialog, [popover]') || document.body).appendChild(panel); trigger.setAttribute('popovertarget', panel.id);
      panel.addEventListener('toggle', e => {
        if (e.newState === 'open' && !f.isOpen()) { floats.push(f); aria(trigger, 'expanded', true); const first = menuItems(panel).find(enabled); if (first) first.focus(); }
        else if (e.newState === 'closed' && f.isOpen()) { floats.splice(floats.indexOf(f), 1); aria(trigger, 'expanded', false); if (o.onClose) o.onClose(); }
      });
    }
    return f;
  }
  document.addEventListener('mousedown', e => {
    const t = e.target; if (!t.closest) return;
    const opt = t.closest('[role="option"]'); if (opt && mem(opt.closest('[role="listbox"]'), 'st')) e.preventDefault();   // keep the focus where it is
    floats.slice().forEach(f => { if (!f.o.auto && !f.trigger.contains(t) && !f.panel.contains(t)) f.close(false); });
  });
  /* the items of a menu: its buttons and links (or anything with role="menuitem") */
  function menuItems(panel) { return [...panel.children].filter(c => !c.hidden && (/^(BUTTON|A)$/.test(c.tagName) || c.getAttribute('role') === 'menuitem')); }
  function enabled(i) { return !isDisabled(i) && !i.disabled; }
  /* Esc closes the top panel (focus back on the trigger); in a menu Arrow / Home / End move between the items and Tab closes */
  document.addEventListener('keydown', e => {
    const k = e.key, top = floats[floats.length - 1];
    if (k === 'Escape' && top && !top.o.auto) { e.preventDefault(); e.stopPropagation(); top.close(true); return; }
    const f = floats.find(x => x.o.menu && x.panel.contains(document.activeElement)); if (!f) return;
    const items = menuItems(f.panel).filter(enabled), n = items.indexOf(document.activeElement);
    if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); if (items.length) items[n < 0 ? (k === 'ArrowDown' ? 0 : items.length - 1) : (n + (k === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus(); }
    else if (k === 'Home' && items.length) { e.preventDefault(); items[0].focus(); }
    else if (k === 'End' && items.length) { e.preventDefault(); items[items.length - 1].focus(); }
    else if (k === 'Tab') f.close(false);
  });
  document.addEventListener('click', e => {   // a click on a menu item closes its menu
    const t = e.target; if (!t.closest) return;
    floats.slice().forEach(f => { if (f.o.items && f.panel.contains(t)) { const i = t.closest('button, a, [role="menuitem"]'); if (i && i.parentNode === f.panel) f.close(!!f.o.focusBack); } });
  });

  /* <button data-g-menu="#m" data-g-align="end"> + <div role="menu" id="m"> with buttons or links and <hr> separators.
   * data-g-menu-hover: a mouse pointer over the trigger or the menu opens it too (no focus move), a click then keeps it open; a touch or the keyboard works as without it */
  function initMenu(trigger) {
    const panel = target(trigger, 'data-g-menu'); if (!panel) return;
    const id = panel.id || (panel.id = 'g-menu-' + (++uid));
    const fp = mem(trigger, 'fp', floatPanel(trigger, panel, { auto: trigger.localName === 'button', align: trigger.getAttribute('data-g-align') || 'start', menu: true, items: true, focusBack: true, onClose: () => { fp.byHover = false; } }));
    if (trigger.hasAttribute('data-g-menu-hover')) hoverIntent([trigger, panel], () => { if (!fp.isOpen()) { fp.byHover = true; fp.open(); } }, () => { if (fp.byHover) fp.close(false); });
    panel.setAttribute('role', 'menu'); trigger.setAttribute('aria-haspopup', 'menu'); trigger.setAttribute('aria-controls', id); aria(trigger, 'expanded', false);
    menuItems(panel).forEach(i => { if (!i.hasAttribute('role')) i.setAttribute('role', 'menuitem'); i.tabIndex = -1; });
    $$('hr', panel).forEach(i => { i.setAttribute('role', 'separator'); });
  }
  function openMenu(fp, last) {
    if (fp.isOpen()) return; fp.open();
    const items = menuItems(fp.panel).filter(enabled), f = last ? items[items.length - 1] : items[0]; if (f) f.focus();
  }
  on('click', '[data-g-menu]', (e, t) => {
    const fp = mem(t, 'fp');
    if (fp && fp.byHover) { fp.byHover = false; e.preventDefault(); return; }   /* a click on a hover-opened menu pins it open */
    if (fp && !fp.o.auto) fp.isOpen() ? fp.close(true) : openMenu(fp);
  });
  on('keydown', '[data-g-menu]', (e, t) => {
    const fp = mem(t, 'fp');
    if (fp && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openMenu(fp, e.key === 'ArrowUp'); }
  });

  /* ---------- Row actions: one set of buttons, three ways to reach it ----------
   * <li data-g-row> <h4 data-g-swipe>…</h4> <span data-g-actions><button aria-label="Delete" data-icon="trash-2">…</button>…</span> </li>
   *   one tray of buttons under the right edge of the row, shown the same way everywhere: [data-g-swipe] slides left and the tray is revealed (like Mail on iOS)
   *   a finger: swipe left; a trackpad: two fingers sideways (or Shift + wheel); a mouse: the [data-g-handle] handle (shown on hover); a keyboard: Tab onto the tray (Esc closes)
   *   closing: a swipe back, a press outside, Esc, a pressed button (unless data-g-keep), or Glass.rowActions.close(row)
   *   everywhere: the same buttons as a menu on a right click, the menu key or Shift+F10 (data-g-nomenu on a button keeps it out of the menu: a drag handle)
   *   data-g-peek="name" on the list: once, the first row slides a little and back on a touch screen, so the swipe is found (remembered in localStorage under g-peek:name)
   * A swipe does not start on a link, a field, a contenteditable or inside [data-g-actions]. Glass.rowActions.open(row) / close(row) do it from a script. */
  const rowOf = n => n.closest && n.closest('[data-g-row]');
  const actionsOf = row => row.querySelector('[data-g-actions]');
  const reach = row => { const a = actionsOf(row); return a ? a.offsetWidth : 0; };
  function rowOpen(row, open) {
    if (!open) row.removeAttribute('data-g-hov');
    if (open) {
      if (!actionsOf(row)) return;
      $$('[data-g-row][data-g-open]').forEach(r => r !== row && rowOpen(r, false));
      row.setAttribute('data-g-open', ''); row.style.setProperty('--g-swipe', -reach(row) + 'px');
    } else { row.removeAttribute('data-g-open'); row.style.removeProperty('--g-swipe'); }
    fire(row, 'g:rowactions', { open: !!open });
  }
  let swipe = null, swiped = 0;
  const NO_SWIPE = 'a, input, textarea, select, [data-g-actions], [data-g-no-swipe], [role="menu"]';
  document.addEventListener('pointerdown', e => {
    const row = rowOf(e.target);
    $$('[data-g-row][data-g-open]').forEach(r => { if (r !== row) rowOpen(r, false); });   /* a press outside the open row hides its actions */
    if (row && row.hasAttribute('data-g-open') && !e.target.closest('[data-g-actions], [data-g-handle]')) { rowOpen(row, false); swiped = Date.now(); }   /* a press on the open row itself only closes it */
  }, true);
  /* the swipe runs on touch events, not pointer events: a row inside a horizontal scroll box (the workouts of /gym) loses its pointer events to that scroll on iOS (pointercancel), while a touchmove that is cancelled keeps both the events and the page still */
  document.addEventListener('touchstart', e => {
    swipe = null;
    const t = e.target, row = rowOf(t), c = e.touches[0];
    if (e.touches.length !== 1 || !row || !t.closest || t.closest(NO_SWIPE) || t.isContentEditable || !actionsOf(row)) return;
    const W = reach(row);
    swipe = { row, W, id: c.identifier, x: c.clientX, y: c.clientY, base: row.hasAttribute('data-g-open') ? -W : 0, on: false, v: 0, lx: c.clientX, lt: e.timeStamp, vel: 0 };
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', e => {
    if (!swipe) return;
    const c = [...e.changedTouches].find(x => x.identifier === swipe.id); if (!c) return;
    const dx = c.clientX - swipe.x, dy = c.clientY - swipe.y;
    if (!swipe.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { swipe = null; return; }   /* a scroll */
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (!swipe.base && dx > 0) { swipe = null; return; }   /* a closed row takes only a swipe to the left: one to the right is the page's (tabs that turn sideways) */
      swipe.on = true; swipe.row.setAttribute('data-g-dragging', '');
      const sel = getSelection && getSelection(); if (sel && !sel.isCollapsed) sel.empty();
    }
    if (e.cancelable) e.preventDefault();   /* the page (the workout tabs) does not turn under the swipe */
    swipe.v = Math.min(0, Math.max(-swipe.W, swipe.base + dx)); swipe.row.style.setProperty('--g-swipe', swipe.v + 'px');
    const dt = e.timeStamp - swipe.lt; if (dt > 0) { swipe.vel = (c.clientX - swipe.lx) / dt; swipe.lx = c.clientX; swipe.lt = e.timeStamp; }
  }, { capture: true, passive: false });
  function swipeEnd(cancel) {
    const s = swipe; swipe = null; if (!s || !s.on) return;
    s.row.removeAttribute('data-g-dragging'); swiped = Date.now();   /* the click that follows the lift is not a tap on the row */
    const open = !cancel && (s.vel < -.4 || (s.vel <= .4 && s.v < -s.W * .4));
    if (open) { s.row.removeAttribute('data-g-open'); rowOpen(s.row, true); } else rowOpen(s.row, false);
  }
  document.addEventListener('touchend', () => swipeEnd(false), true);
  document.addEventListener('touchcancel', () => swipeEnd(true), true);
  document.addEventListener('click', e => { if (Date.now() - swiped < 400 && rowOf(e.target)) { e.stopPropagation(); e.preventDefault(); } }, true);
  /* a trackpad (two fingers, sideways) or Shift + wheel moves the same tray: it follows the fingers and, when they lift (no wheel event for 140ms), opens or closes by where it is and which way it went.
     A sideways move that would only scroll the page (to the right on a closed row, to the left on an open one) is left to the page. */
  let wheel = null;
  const wheelEnd = () => {
    const w = wheel; if (!w) return; wheel = null; w.row.removeAttribute('data-g-dragging'); swiped = Date.now();
    if (w.dir > 0 ? w.off < -w.W * .25 : w.off < -w.W * .75) { w.row.removeAttribute('data-g-open'); rowOpen(w.row, true); } else rowOpen(w.row, false);
  };
  document.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey) return;
    const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1; let dx = e.deltaX * k; const dy = e.deltaY * k;
    if (e.shiftKey && !dx) dx = dy;
    if (!wheel) {
      const row = rowOf(e.target); if (!row || !actionsOf(row) || e.target.closest('input, textarea, select, [data-g-no-swipe], [role="menu"]') || e.target.isContentEditable) return;
      const open = row.hasAttribute('data-g-open'), W = reach(row);
      if (!W || Math.abs(dx) < 2 || (!e.shiftKey && Math.abs(dx) < Math.abs(dy) * 1.2) || (open ? dx > 0 : dx < 0)) return;
      wheel = { row, W, off: open ? -W : 0, dir: 0, tm: 0 };
      $$('[data-g-row][data-g-open]').forEach(r => r !== row && rowOpen(r, false)); row.setAttribute('data-g-dragging', '');
    }
    if (e.cancelable) e.preventDefault();
    wheel.off = Math.min(0, Math.max(-wheel.W, wheel.off - dx)); if (dx) wheel.dir = Math.sign(dx);
    wheel.row.style.setProperty('--g-swipe', wheel.off + 'px'); clearTimeout(wheel.tm); wheel.tm = setTimeout(wheelEnd, 140);
  }, { capture: true, passive: false });
  /* the handle and the keyboard: [data-g-handle] toggles the tray; Tab onto a button of the tray opens it (Tab away or Esc closes); a button of the tray that was pressed closes it again unless it has data-g-keep */
  on('click', '[data-g-handle]', (e, h) => { const row = rowOf(h); if (row && actionsOf(row)) { e.preventDefault(); if (row.hasAttribute('data-g-hov')) row.removeAttribute('data-g-hov'); else rowOpen(row, !row.hasAttribute('data-g-open')); } });
  /* a mouse over the handle shows the tray; leaving the row hides it again (a click on the handle keeps it open) */
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const h = e.target.closest && e.target.closest('[data-g-handle]'); const row = h && rowOf(h);
    if (row && actionsOf(row) && !row.hasAttribute('data-g-open')) { rowOpen(row, true); row.setAttribute('data-g-hov', ''); row._gHovAt = Date.now(); }
  });
  /* the tray slides in under a cursor that is still on the handle: a click right then must not hit its first button */
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-g-actions] button'); const row = b && rowOf(b); if (row && row._gHovAt && Date.now() - row._gHovAt < 450) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('pointerout', e => {
    if (e.pointerType !== 'mouse') return;
    const row = e.target.closest && e.target.closest('[data-g-row][data-g-hov]');
    if (row && !(e.relatedTarget && row.contains(e.relatedTarget))) { row.removeAttribute('data-g-hov'); rowOpen(row, false); }
  });
  document.addEventListener('focusin', e => {
    const a = e.target.closest && e.target.closest('[data-g-actions]'), row = a && rowOf(a);
    if (row && !row.hasAttribute('data-g-open') && e.target.matches(':focus-visible')) { rowOpen(row, true); row.setAttribute('data-g-kb', ''); }
  });
  document.addEventListener('focusout', e => {
    const row = rowOf(e.target);
    if (row && row.hasAttribute('data-g-kb') && !row.contains(e.relatedTarget)) { row.removeAttribute('data-g-kb'); rowOpen(row, false); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const row = document.querySelector('[data-g-row][data-g-open]'); if (!row) return;
    row.removeAttribute('data-g-kb'); rowOpen(row, false);
    const f = document.activeElement; if (f && f.closest && f.closest('[data-g-actions]')) { const h = row.querySelector('[data-g-handle]'); if (h) h.focus(); else if (f.blur) f.blur(); }
  });
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-g-actions] button, [data-g-actions] a'), row = b && rowOf(b);
    if (row && !b.closest('[data-g-keep]')) setTimeout(() => { row.removeAttribute('data-g-kb'); rowOpen(row, false); }, 0);
  });
  /* the same actions as a menu at the pointer: a throw-away 1px anchor and a role="menu" copy of the buttons; an item runs the original button */
  on('contextmenu', '[data-g-row]', (e, row) => {
    const acts = actionsOf(row); if (!acts || e.target.closest('input, textarea, select, a, [role="menu"]') || e.target.isContentEditable) return;
    const src = $$('button, a', acts).filter(b => !b.closest('[data-g-nomenu]') && !b.disabled); if (!src.length) return;
    e.preventDefault();
    const r = row.getBoundingClientRect(), x = e.clientX || r.left + 24, y = e.clientY || r.top + 16;
    const anchor = attrs(el('button'), { type: 'button', tabindex: '-1', 'aria-hidden': 'true' }), menu = el('div'); menu.id = 'g-ctx-' + (++uid);
    anchor.style.cssText = 'position:fixed;left:' + x + 'px;top:' + y + 'px;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none';
    src.forEach(b => {
      const c = attrs(el('button'), { type: 'button' }); c.textContent = b.getAttribute('aria-label') || b.title || b.textContent.trim();
      ['data-icon', 'data-variant'].forEach(k => { if (b.hasAttribute(k)) c.setAttribute(k, b.getAttribute(k)); });
      c.addEventListener('click', () => b.click()); menu.appendChild(c);
    });
    anchor.setAttribute('data-g-menu', '#' + menu.id); menu.setAttribute('role', 'menu'); document.body.append(anchor, menu);
    initMenu(anchor);
    menu.addEventListener('toggle', ev => { if (ev.newState === 'closed') setTimeout(() => { anchor.remove(); menu.remove(); }, 0); });
    anchor.click();
  });
  function initPeek(list) {
    const key = 'g-peek:' + (list.getAttribute('data-g-peek') || 'rows');
    if (!matchMedia('(hover: none)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    try { if (localStorage.getItem(key)) return; } catch (e) { return; }
    setTimeout(() => {
      const row = $$('[data-g-row]', list).find(r => actionsOf(r) && r.getBoundingClientRect().top >= 0 && r.getBoundingClientRect().bottom <= innerHeight); if (!row || document.hidden) return;
      row.setAttribute('data-g-peeking', '');
      row.addEventListener('animationend', () => { row.removeAttribute('data-g-peeking'); try { localStorage.setItem(key, '1'); } catch (e) {} }, { once: true });
    }, 900);
  }

  /* ---------- Select / combobox: initSelect builds the parts once (state lives in st); all events are delegated below ---------- */
  function selectParts(sel, id) {   // <div.g-select> around the <select>: a combobox button and a listbox panel (with a filter field when data-searchable)
    const wrap = el('div', 'g-select'), trigger = el('button', 'g-select__trigger', '<span class="g-select__value"></span>'), list = el('div'), holder = el('div');
    sel.parentNode.insertBefore(wrapper(wrap), sel); wrap.appendChild(sel);
    sel.tabIndex = -1; aria(sel, 'hidden', true); owns(sel, 'tabindex', 'aria-hidden', 'data-icon'); part(trigger); part(list);
    attrs(trigger, { type: 'button', role: 'combobox', 'aria-haspopup': 'listbox', 'aria-controls': id, 'data-icon-end': 'chevron-down' }); aria(trigger, 'expanded', false);
    if (sel.hasAttribute('data-icon')) { trigger.setAttribute('data-icon', sel.getAttribute('data-icon')); sel.removeAttribute('data-icon'); }   /* <select data-icon="x"> puts an icon at the start of the trigger */
    const lab = sel.id && document.querySelector('label[for="' + sel.id + '"]');
    if (lab) { if (!lab.id) owns(lab, 'id').id = id + '-lbl'; trigger.setAttribute('aria-labelledby', lab.id); }
    attrs(list, { id, role: 'listbox' }); if (sel.multiple) list.setAttribute('aria-multiselectable', 'true');
    let search = null;
    if (sel.hasAttribute('data-searchable')) {
      search = attrs(el('input', 'g-select__search'), { type: 'search', placeholder: data(sel, 'search-placeholder', 'Search…'), 'aria-label': 'Filter options' });
      list.appendChild(search);
    }
    list.appendChild(holder); wrap.append(trigger, list);
    return { wrap, trigger, list, holder, search };
  }
  function initSelect(sel) {
    const id = 'g-sel-' + (++uid), multi = sel.multiple, { wrap, trigger, list, holder, search } = selectParts(sel, id);
    const valueEl = trigger.firstChild, st = { sel, wrap, trigger, list, holder, search };
    let opts = [], active = -1;
    [sel, trigger, list].forEach(n => mem(n, 'st', st));
    const optOf = d => mem(d, 'o');   // an option element of the list -> its <option>
    const visible = () => opts.filter(d => !d.hidden && !isDisabled(d));
    const placeholder = () => sel.querySelector('option[value=""]')?.textContent.trim() || data(sel, 'placeholder', 'Select…');
    const copy = o => [...o.childNodes].map(n => n.cloneNode(true));   // an option as it is written: its text and its markup
    const content = o => {   // ... and with a side note (<small>) the text in a span of its own, which gives way with an ellipsis, the note after it at the right end
      const c = copy(o); if (!o.querySelector(':scope > small')) return c;
      const t = el('span', 'g-select__text'); t.append(...c); return [t, ...t.querySelectorAll(':scope > small')];
    };

    const url = sel.getAttribute('data-load-list'); let seq = 0, timer = 0;   /* remote options: the server filters, the kit only draws */
    function build() {   // the options are read from the <select> each time it opens
      holder.innerHTML = ''; opts = [];
      $$('option', sel).forEach((o, i) => {
        if (o.hidden || (o.value === '' && !(url && search))) return;
        const d = attrs(el('div'), { id: id + '-o' + i, role: 'option', tabindex: -1 });
        if (o.value === '') d.textContent = data(sel, 'clear-label', '—'); else d.append(...content(o)); if (o.disabled) d.setAttribute('aria-disabled', 'true');
        mem(d, 'o', o); mem(d, 'label', o.textContent.toLowerCase());
        holder.appendChild(d); opts.push(d);
      });
      paint();
    }
    function paint() {   // the trigger text and the selected marks
      const on = $$('option', sel).filter(o => o.selected && o.value !== ''), ph = !on.length;
      if (ph || on.length > 2) valueEl.textContent = ph ? placeholder() : on.length + ' ' + data(sel, 'selected-label', 'selected');
      else { valueEl.textContent = ''; valueEl.append(...(on.length > 1 ? on.flatMap((o, i) => i ? [', ', ...copy(o)] : copy(o)) : content(on[0]))); }   /* two of a multi-select: their notes stay inline */
      valueEl.classList.toggle('is-placeholder', ph);
      opts.forEach(d => aria(d, 'selected', optOf(d).selected && !ph));
    }
    function setActive(d) {
      opts.forEach(o => o.classList.remove('is-active'));
      active = d ? opts.indexOf(d) : -1;
      if (!d) { trigger.removeAttribute('aria-activedescendant'); return; }
      d.classList.add('is-active'); trigger.setAttribute('aria-activedescendant', d.id); d.scrollIntoView({ block: 'nearest' });
    }
    const fp = floatPanel(trigger, list, { onClose: () => { wrap.classList.remove('is-open'); setActive(null); } });
    const isOpen = () => fp.isOpen(), close = focus => fp.close(focus);
    function open() {
      if (sel.disabled || isOpen()) return;
      build(); fp.open(); wrap.classList.add('is-open');
      if (search) { search.value = ''; url ? load('') : filter(); setTimeout(() => search.focus(), 30); }
      if (!multi) setActive(opts.find(d => optOf(d).selected && d.getAttribute('aria-selected') === 'true') || visible()[0]);
    }
    function choose(d) {
      if (isDisabled(d)) return;
      optOf(d).selected = multi ? !optOf(d).selected : true; paint();   /* by option, not by value: values may repeat */
      if (!multi) close(true);
      commit(sel);
    }
    function load(q) {   // replace the options by the server's list, keeping the empty one and the chosen one
      const n = ++seq, done = () => { if (n === seq) busy(list, false); };   /* the busy line along the list while the server answers (it shows when that is slow); a newer request keeps it */
      busy(list, true);
      /* data-load-with="id1,id2": the other fields whose values narrow this list (regions of the chosen country) go with the request, each under its name */
      const with_ = (sel.getAttribute('data-load-with') || '').split(',').map(i => document.getElementById(i.trim())).filter(f => f && f.value !== '' && f.value != null).map(f => '&' + encodeURIComponent(f.name || f.id) + '=' + encodeURIComponent(f.value)).join('');
      fetch(url + (url.includes('?') ? '&' : '?') + 'value=' + encodeURIComponent(q) + with_).then(r => r.json()).then(rows => {
        done();
        if (n !== seq || !isOpen()) return;
        const empty = sel.querySelector('option[value=""]'), cur = sel.value;
        sel.textContent = ''; sel.append(...(empty ? [empty] : []));
        const seen = new Set(['']);
        const add = (text, value) => { if (seen.has(value)) return; seen.add(value); sel.appendChild(new Option(text, value, false, value === cur)); };
        (rows || []).forEach(r => add(String(r[0]), String(r[1] ?? r[0])));
        if (cur && !seen.has(cur)) { const o = new Option(cur, cur, true, true); sel.appendChild(o); }
        sel.value = cur; build(); setActive(visible()[0]);
      }).catch(done);
    }
    function filter() {
      if (url) { clearTimeout(timer); timer = setTimeout(() => load((search.value || '').trim()), 200); return; }
      const q = (search.value || '').toLowerCase().trim();
      opts.forEach(d => { d.hidden = !!q && !mem(d, 'label').includes(q); });
      const n = opts.filter(d => !d.hidden).length, none = holder.querySelector('.g-select__empty');
      if (!n && !none) holder.appendChild(el('div', 'g-select__empty', 'No matches')); else if (n && none) none.remove();
      setActive(visible()[0]);
    }
    function move(dir) {
      const v = visible(); if (!v.length) return;
      const i = v.indexOf(opts[active]);
      setActive(v[i < 0 ? (dir > 0 ? 0 : v.length - 1) : (i + dir + v.length) % v.length]);
    }
    function typeahead(ch, o) {   // a letter jumps to the first option that starts with it
      const hit = opts.find(d => mem(d, 'label').charAt(0) === ch && !isDisabled(d)); if (!hit) return;
      if (o || multi) setActive(hit); else { optOf(hit).selected = true; paint(); fire(sel, 'change'); }
    }
    function onKey(e) {
      const o = isOpen(), k = e.key, onTrigger = e.target === trigger;
      if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); o ? move(k === 'ArrowDown' ? 1 : -1) : open(); }
      else if ((k === 'Enter' || k === ' ') && (o ? k === 'Enter' || onTrigger : onTrigger)) { e.preventDefault(); if (!o) open(); else if (opts[active]) choose(opts[active]); }
      else if (k === 'Tab') close(false);
      else if (o && onTrigger && (k === 'Home' || k === 'End')) { e.preventDefault(); const v = visible(); setActive(v[k === 'Home' ? 0 : v.length - 1]); }
      else if (!search && k.length === 1 && (!multi || o) && !e.metaKey && !e.ctrlKey) typeahead(k.toLowerCase(), o);
    }
    Object.assign(st, { open, close, choose, filter, paint, setActive, onKey, isOpen });
    if (search) ['input', 'change'].forEach(t => search.addEventListener(t, e => { e.stopPropagation(); if (t === 'input') filter(); }));   /* the filter text is not a field of the form: its events stay here, so a form that submits on input does not see it */
    trigger.disabled = sel.disabled;
    build();
    /* options changed by a script (a count in them, another list): the trigger follows at once, an open list is built again with the same option active.
       A list from the server builds itself (load) */
    if (window.MutationObserver) new MutationObserver(() => {
      if (!isOpen()) { paint(); return; }
      if (url) return;
      const was = opts[active] && optOf(opts[active]);
      build(); if (search) filter(); setActive(opts.find(d => optOf(d) === was) || null);
    }).observe(sel, { childList: true, subtree: true, characterData: true });
  }
  (() => {   // delegated select events
    const stOf = (node, q) => { const n = node.closest(q); return n && mem(n, 'st'); };
    document.addEventListener('click', e => {
      const t = e.target; if (!t.closest) return;
      let st = stOf(t, '.g-select__trigger');
      if (st) { st.isOpen() ? st.close(true) : st.open(); return; }
      const opt = t.closest('[role="option"]'); st = opt && stOf(opt, '[role="listbox"]'); if (st) { st.choose(opt); return; }
      const c = t.closest('label')?.control, s = c && mem(c, 'st');   // a <label for> of the hidden <select> focuses the trigger
      if (s && !t.closest('.g-select') && !t.closest('a[href]')) { e.preventDefault(); s.trigger.focus(); }   // a link inside the label is a link: it is followed
    });
    on('keydown', '.g-select__trigger, .g-select__search', (e, n) => (stOf(n, '.g-select__trigger') || stOf(n, '[role="listbox"]'))?.onKey(e));
    document.addEventListener('change', e => { const st = mem(e.target, 'st'); if (st && st.sel === e.target) st.paint(); });
    on('pointerover', '[role="listbox"]', (e, l) => {   // the highlight follows the pointer
      const o = e.target.closest('[role="option"]'); if (o && !isDisabled(o)) mem(l, 'st')?.setActive(o);
    });
    on('pointerout', '[role="listbox"]', (e, l) => {   // ... and never gets stuck when it leaves the options
      const st = mem(l, 'st');
      if (st && st.holder.contains(e.target) && !(e.relatedTarget && st.holder.contains(e.relatedTarget))) st.setActive(null);
    });
  })();
  document.addEventListener('reset', e => {   // a form reset: repaint the custom controls once the browser has reset the values
    const f = e.target; setTimeout(() => { $$('select[data-g-select], [data-g-file]', f).forEach(n => { if (mem(n, 'st')) mem(n, 'st').paint(); if (mem(n, 'f')) mem(n, 'f').reset(); }); }, 0);
  });

  /* ---------- Tabs: one delegated click / keydown handler; the roles and ids are (re)written from the DOM whenever it is needed ----------
     The address: a tab with an id of its own names itself in the hash (#visitors), and so does its panel (its id), and any place inside the panel
     (a section, a link to it: #svc-shop opens the tab that holds it). On load, on a change of the hash and when the markup is written again, that tab is
     the one shown. A click writes the tab's id into the address with replaceState (no history entry), unless the address already names a place in that
     panel. A hash that names no tab is left to the control it belongs to (the ruler's sections, an anchor). */
  function tabsOf(list) { return [...list.children].filter(c => c.getAttribute('role') === 'tab' || c.tagName === 'BUTTON'); }
  function curHash() { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch (e) {} return h; }
  function tabOfHash(list, h) {
    if (!h) return null;
    const tabs = tabsOf(list), place = document.getElementById(h);
    return tabs.find(t => t.id === h || (mem(t, 'panel') && mem(t, 'panel').id === h)) || (place && tabs.find(t => mem(t, 'panel') && mem(t, 'panel').contains(place))) || null;
  }
  function writeHash(t) {
    const p = mem(t, 'panel'), h = curHash(), place = h && document.getElementById(h);
    if (!history.replaceState || !p || !t.id || mem(t, 'idGen') || h === t.id || h === p.id || (place && p.contains(place))) return;
    history.replaceState(history.state, '', '#' + encodeURIComponent(t.id));
  }
  /* A tablist wider than its box scrolls sideways (no scrollbar): the wheel moves it, the chosen tab is brought into view, and a soft edge shows where more tabs are (data-g-edge="start|end|both") */
  function revealTab(list, t, smooth) {
    if (list.scrollWidth <= list.clientWidth + 1 || !t) return;
    const pad = 24;
    let to = list.scrollLeft;
    if (t.offsetLeft - pad < list.scrollLeft) to = t.offsetLeft - pad;
    else if (t.offsetLeft + t.offsetWidth + pad > list.scrollLeft + list.clientWidth) to = t.offsetLeft + t.offsetWidth + pad - list.clientWidth;
    if (Math.abs(to - list.scrollLeft) > 1) list.scrollTo({ left: Math.max(0, to), behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
  }
  function edgesOf(list) {
    const max = list.scrollWidth - list.clientWidth, x = list.scrollLeft, a = max > 1 && x > 1, b = max > 1 && x < max - 1;
    if (a && b) list.setAttribute('data-g-edge', 'both'); else if (a) list.setAttribute('data-g-edge', 'start'); else if (b) list.setAttribute('data-g-edge', 'end'); else list.removeAttribute('data-g-edge');
  }
  function scrollableTabs(list) {
    if (mem(list, 'sc')) return; mem(list, 'sc', 1);
    const f = () => edgesOf(list);
    list.addEventListener('scroll', f, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(f).observe(list);
    if (window.MutationObserver) new MutationObserver(f).observe(list, { childList: true, subtree: true, characterData: true });
    list.addEventListener('wheel', e => {   // a mouse wheel over the tabs turns the tabs sideways, only the tabs: the pages turn by a swipe or a scroll on the page itself
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = list.scrollWidth - list.clientWidth; if (max <= 1) return;
      const x = list.scrollLeft + e.deltaY; if ((e.deltaY < 0 && list.scrollLeft <= 0) || (e.deltaY > 0 && list.scrollLeft >= max)) return;
      e.preventDefault(); list.scrollLeft = Math.min(Math.max(x, 0), max);
    }, { passive: false });
    f(); swipeTabs(list);
  }
  /* The pill of a tablist at the place x (1.4: between the tab 1 and the tab 2). data-g-follow: CSS takes --g-pl / --g-pw; --g-t is how much of the chosen tab each one is, its letters take that share of the chosen colour */
  function pillAt(list, x) {
    if (Math.abs(x - Math.round(x)) < .003) x = Math.round(x);   // at a tab: a scroll stops on whole pixels, its box may be wider by a part of one
    const tabs = tabsOf(list), i = Math.floor(x), f = x - i, a = tabs[i], b = tabs[Math.min(i + 1, tabs.length - 1)];
    /* in fractions of a pixel (offsetLeft is rounded), so that the pill does not twitch when the scroll lets it go to its tab */
    const box = list.getBoundingClientRect(), k = Math.abs(list.offsetWidth - box.width) < 1 ? 1 : list.offsetWidth / box.width || 1, ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect(), la = (ra.left - box.left) * k, lb = (rb.left - box.left) * k;
    const left = la + (lb - la) * f - list.clientLeft + list.scrollLeft, width = (ra.width + (rb.width - ra.width) * f) * k;
    list.style.setProperty('--g-pl', left + 'px'); list.style.setProperty('--g-pw', width + 'px');
    tabs.forEach((t, k) => t.style.setProperty('--g-t', Math.max(0, 1 - Math.abs(x - k)).toFixed(3)));
    if (!list.hasAttribute('data-g-follow')) list.setAttribute('data-g-follow', '');
  }
  function pillFree(list) { list.removeAttribute('data-g-follow'); list.style.removeProperty('--g-pl'); list.style.removeProperty('--g-pw'); tabsOf(list).forEach(t => t.style.removeProperty('--g-t')); }
  /* A sideways swipe over the tabs themselves, by two fingers on a trackpad or by one on a touch screen, is a native scroll, the same as over the panels: the tablist lies (sticky, so it stands still) in a scroll box
     with one snap stop per tab, as far apart as the tablist (or the panel) is wide. The pill, and the box of the panels if there are any, go in step with that scroll, and the tab it stops at is clicked.
     Tabs wider than their box scroll themselves instead (no stops then). A tab with data-g-no-swipe (a button that adds one) has no stop; on the tablist it turns this off. */
  function swipeTabs(list) {
    if (list.hasAttribute('data-g-no-swipe') || !list.parentNode) return;
    const box = wrapper(document.createElement(list.tagName === 'SPAN' ? 'span' : 'div')), focused = list.contains(document.activeElement) && document.activeElement;
    box.className = 'g-tabswipe'; list.parentNode.insertBefore(box, list); box.appendChild(list); if (focused) focused.focus({ preventScroll: true });
    let user = false, on = false, touching = false, timer = 0, known = null;
    const chosen = () => tabsOf(list).find(t => t.getAttribute('aria-selected') === 'true');
    const open = () => tabsOf(list).filter(t => t.offsetWidth && !t.disabled && t.getAttribute('aria-disabled') !== 'true' && !t.hasAttribute('data-g-no-swipe'));
    const step = () => (mem(list, 'track') || box).clientWidth || 1;   // with panels the swipe is as long as theirs: they go under the fingers one to one
    const home = () => { const i = open().indexOf(chosen()), x = box.children.length > 1 ? Math.max(i, 0) * step() : 0; if (Math.abs(box.scrollLeft - x) > 1) box.scrollTo({ left: x, behavior: 'instant' }); };
    const release = keep => {
      clearTimeout(timer); user = on = false; const track = mem(list, 'track');
      if (track && mem(track, 'held')) { mem(track, 'held', false); track.style.removeProperty('scroll-snap-type'); }
      if (!keep) pillFree(list);
    };
    const fit = () => {   // as many stops as there are tabs to stop at
      const t = chosen(); if (!t && known && known.isConnected) return;   // a refresh has taken the mark off for a moment
      const other = t !== known; known = t; if (on && !other) return; if (on) release();   // chosen by something else meanwhile: the swipe is over
      const tabs = open(), n = list.scrollWidth > list.clientWidth + 1 || tabs.length < 2 || !tabs.includes(t) ? 0 : tabs.length;
      while (box.children.length - 1 > n) box.lastChild.remove();
      while (box.children.length - 1 < n) box.appendChild(part(document.createElement('i')));
      for (let i = 1; i <= n; i++) box.children[i].style.left = (i - 1) * step() + 'px';
      home();
    };
    const settle = () => {
      if (!on) return;
      const t = open()[Math.round(box.scrollLeft / step())]; release(true);
      if (t && t !== chosen()) t.click();
      pillFree(list); fit();   // after the click: let go before it, the pill would set off for the tab before, and a page that measures itself in the click would show that
    };
    box.addEventListener('wheel', e => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) user = true; }, { passive: true });
    box.addEventListener('touchstart', () => { user = touching = true; }, { passive: true });
    ['touchend', 'touchcancel'].forEach(n => box.addEventListener(n, () => { touching = false; }, { passive: true }));
    box.addEventListener('scroll', e => {
      if (e.target !== box || !user || !box.clientWidth) return;
      const tabs = tabsOf(list), stops = open(), x = Math.min(Math.max(box.scrollLeft / step(), 0), stops.length - 1), i = Math.floor(x), track = mem(list, 'track'); if (!stops.length) return;
      const a = tabs.indexOf(stops[i]), at = a + (tabs.indexOf(stops[Math.min(i + 1, stops.length - 1)]) - a) * (x - i);
      on = true;
      if (track) { mem(track, 'held', true); mem(track, 'auto', false); track.style.scrollSnapType = 'none'; track.scrollTo({ left: at * track.clientWidth, behavior: 'instant' }); }
      pillAt(list, at);
      if (!('onscrollend' in window)) { clearTimeout(timer); timer = setTimeout(function wait() { if (touching) timer = setTimeout(wait, 160); else settle(); }, 160); }
    }, { passive: true });
    box.addEventListener('scrollend', e => { if (e.target === box) settle(); });
    if (window.ResizeObserver) { const r = new ResizeObserver(fit); r.observe(box); r.observe(list); }
    if (window.MutationObserver) new MutationObserver(fit).observe(list, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-selected', 'aria-disabled', 'disabled', 'hidden', 'data-g-no-swipe'] });
    fit();
  }
  function initTabs(list) {   // idempotent wiring of roles / ids / panels; run at idle, on first touch, or by Glass.init
    const tabs = tabsOf(list), n = mem(list, 'n') || mem(list, 'n', ++uid);
    /* panels: role="tabpanel" siblings of the tablist, matched to the tabs by order (or by aria-controls when given) */
    const host = list.parentNode.classList.contains('g-tabswipe') ? list.parentNode.parentNode : list.parentNode, panels = [...host.children, ...((mem(list, 'track') || { children: [] }).children)].filter(c => c.getAttribute('role') === 'tabpanel');
    owns(list, 'data-g-ready');
    tabs.forEach((t, i) => {
      if (t.getAttribute('role') !== 'tab') owns(t, 'role').setAttribute('role', 'tab');
      owns(t, 'tabindex');
      if (!t.id) { owns(t, 'id').id = 'g-tab-' + n + '-' + i; mem(t, 'idGen', 1); }
      const p = (t.getAttribute('aria-controls') && document.getElementById(t.getAttribute('aria-controls'))) || (panels.length === tabs.length ? panels[i] : null);
      mem(t, 'panel', p);
      if (p) { if (!p.id) owns(p, 'id').id = 'g-panel-' + n + '-' + i; owns(t, 'aria-controls').setAttribute('aria-controls', p.id); owns(p, 'aria-labelledby').setAttribute('aria-labelledby', t.id); }
    });
    if (!list.hasAttribute('data-no-scroll') && !mem(list, 'track') && panels.length === tabs.length && tabs.every(t => mem(t, 'panel') && panels.includes(mem(t, 'panel')))) trackOf(list, tabs.map(t => mem(t, 'panel')));
    selectTab(list, tabOfHash(list, curHash()) || tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0], false, true);
    scrollableTabs(list);
    list.setAttribute('data-g-ready', '');   // from here on JS owns the panels (before: CSS shows the first one)
  }
  /* The panels of a tablist are one horizontal scroll box (a hidden scrollbar, scroll-snap): a tab scrolls to its panel, and a swipe or a drag scrolls to the tab. Native,
     so nothing is animated by script. The other panels are inert (no focus, out of the accessibility tree); the box is as high as its highest panel (a flex row stretches its items), so nothing under it moves when a tab is chosen.
     Not for reduced motion (the jump is instant then) and not with data-no-scroll on the tablist (then the others are hidden). */
  function trackOf(list, panels) {
    let track = mem(list, 'track'); if (track || !panels.length) return track;
    track = wrapper(document.createElement('div')); track.className = 'g-tabtrack';
    panels[0].parentNode.insertBefore(track, panels[0]); panels.forEach(p => { p.hidden = false; track.appendChild(p); });
    /* the pill of the tablist is the scroll's thumb: it sits between the tab before and the tab after in step with the scroll (pillAt), and lets go when the scroll ends */
    let t0 = 0, peeked = null, touch = null, follow = () => {
      const w = track.clientWidth, tabs = tabsOf(list); if (!w || !tabs.length) return;
      const x = Math.min(Math.max(track.scrollLeft / w, 0), tabs.length - 1); pillAt(list, x);
      tabs.forEach((t, k) => {   // what the scroll brings into view is drawn from its first pixel, not when the scroll has stopped
        const p = mem(t, 'panel'); if (!p || !p.inert || Math.abs(x - k) >= 1) return;
        wake(p); doze(track, p);
        if (peeked !== t && !mem(track, 'auto')) { peeked = t; fire(list, 'g:tabpeek', { tab: t, index: k }); }   // a page that loads a panel when its tab opens can start now
      });
    }, ahead = dx => {   // a sideways gesture has begun: the panel it goes to is woken before the first frame of the scroll
      const tabs = tabsOf(list), t = tabs[tabs.findIndex(t => t.getAttribute('aria-selected') === 'true') + (dx > 0 ? 1 : -1)], p = t && mem(t, 'panel');
      if (p && p.inert) { wake(p); doze(track, p); }
    }, settle = end => {
      if (mem(track, 'auto') || mem(track, 'held')) return;   // held: a swipe over the tabs moves the box (swipeTabs)
      track.style.removeProperty('scroll-snap-type');
      const w = track.clientWidth, i = w ? Math.round(track.scrollLeft / w) : 0, tabs = tabsOf(list), t = tabs[i]; peeked = null;
      if (t && t.getAttribute('aria-selected') !== 'true') { selectTab(list, t, false, false, true); writeHash(t); }
      if (end || Math.abs(track.scrollLeft - i * w) < 1) pillFree(list);
    };
    mem(track, 'follow', follow);
    track.addEventListener('wheel', e => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) ahead(e.deltaX); }, { passive: true });
    track.addEventListener('touchstart', e => { touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
    track.addEventListener('touchmove', e => {
      if (!touch) return; const dx = touch.x - e.touches[0].clientX, dy = touch.y - e.touches[0].clientY; if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;
      touch = null; if (Math.abs(dx) > Math.abs(dy)) ahead(dx);
    }, { passive: true });
    track.addEventListener('scroll', () => { follow(); clearTimeout(t0); t0 = setTimeout(settle, 140); }, { passive: true });   // scrollend where there is one, else the pause of the scroll
    track.addEventListener('scrollend', () => { if (mem(track, 'held')) return; clearTimeout(t0); mem(track, 'auto', false); settle(true); });
    if (window.ResizeObserver) new ResizeObserver(() => alignTrack(list)).observe(track);
    mem(list, 'track', track); return track;
  }
  function alignTrack(list) {   // the box got another width (a resize): it stays on the chosen panel
    const track = mem(list, 'track'), t = tabsOf(list).find(x => x.getAttribute('aria-selected') === 'true'), p = t && mem(t, 'panel'); if (!track || !p) return;
    if (!mem(track, 'auto') && Math.abs(track.scrollLeft - p.offsetLeft) > 1) track.scrollTo({ left: p.offsetLeft, behavior: 'instant' });
  }
  function goTo(list, t, smooth) {
    const track = mem(list, 'track'), p = mem(t, 'panel'); if (!track || !p) return;
    const far = Math.abs(track.scrollLeft - p.offsetLeft) > 1;
    smooth = smooth && far && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    mem(track, 'auto', smooth); clearTimeout(mem(track, 'autoT'));
    if (smooth) mem(track, 'autoT', setTimeout(() => { mem(track, 'auto', false); if (!mem(track, 'held')) track.style.removeProperty('scroll-snap-type'); }, 900));   // no scrollend: the flag does not stay
    if (smooth) mem(track, 'follow')();   // the pill is the scroll's from this very moment, not from its first frame
    track.scrollTo({ left: p.offsetLeft, behavior: smooth ? 'smooth' : 'instant' });
  }
  /* A panel that is out of sight is not rendered (content-visibility, data-g-off): every restyle of a tab click or of a refresh skips it. It is woken before it comes into view,
     by a click and by a swipe alike, and goes off half a second after it has left it: a panel held half way by a finger stays. */
  function wake(p) { clearTimeout(mem(p, 'offT')); if (!p.hasAttribute('data-g-off')) return false; p.removeAttribute('data-g-off'); p.style.removeProperty('contain-intrinsic-block-size'); return true; }
  function doze(track, p) {
    clearTimeout(mem(p, 'offT'));
    mem(p, 'offT', setTimeout(() => {
      if (!p.inert || !p.isConnected || p.hasAttribute('data-g-off')) return;
      if (Math.abs(track.scrollLeft - p.offsetLeft) < track.clientWidth - 1) return doze(track, p);
      const cs = getComputedStyle(p); p.style.setProperty('contain-intrinsic-block-size', (p.getBoundingClientRect().height - ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((a, k) => a + parseFloat(cs[k] || 0), 0)) + 'px'); p.setAttribute('data-g-off', '');   // its height stays: the box is as high as the highest panel
    }, 500));
  }
  function selectTab(list, t, focus, silent, fromScroll) {
    const tabs = tabsOf(list), track = mem(list, 'track');
    tabs.forEach(x => {
      const on = x === t; aria(x, 'selected', on); x.tabIndex = on ? 0 : -1;
      const p = mem(x, 'panel'); if (!p) return;
      if (track) {
        p.inert = !on;
        if (on) wake(p); else doze(track, p);
      } else hide(p, !on);
    });
    revealTab(list, t, !silent);   // the chosen tab is brought into the strip, by a click or by a swipe of the page alike; the strip itself only scrolls, smoothly
    if (track && !fromScroll) goTo(list, t, !silent);
    if (track && mem(t, 'panel')) ageAll.forEach(n => { if (mem(t, 'panel').contains(n)) ageDraw(n, false); });   // the times of the panel coming in are brought up to date at once, not when the scroll reaches them
    if (focus) t.focus();
    if (!silent) fire(list, 'g:tabchange', { tab: t, index: tabs.indexOf(t) });
  }
  on('click', '[role="tablist"] > *', (e, t) => {
    const list = t.parentNode; if (!list.hasAttribute('data-g-ready')) initTabs(list);
    if (tabsOf(list).includes(t)) { selectTab(list, t, false); writeHash(t); }
  });
  on('keydown', '[role="tablist"] > *', (e, t) => {
    const list = t.parentNode, tabs = tabsOf(list), i = tabs.indexOf(t); if (i < 0) return;
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!list.hasAttribute('data-g-ready')) initTabs(list);
    let to = null;
    if (k) to = tabs[(i + k + tabs.length) % tabs.length];
    else if (e.key === 'Home') to = tabs[0];
    else if (e.key === 'End') to = tabs[tabs.length - 1];
    if (!to) return;
    e.preventDefault(); selectTab(list, to, true); writeHash(to);
  });
  addEventListener('hashchange', () => {   // a link, the ruler or the back button named another tab (or a place in one)
    const h = curHash();
    $$('[role="tablist"][data-g-ready]').forEach(list => { const t = tabOfHash(list, h); if (t && t.getAttribute('aria-selected') !== 'true') selectTab(list, t, false); });
  });

  /* ---------- Delegated behaviour: toggle button, removable button, dialog helpers (no per-element setup) ---------- */
  on('click', '[data-g-toggle]', (e, p) => { aria(p, 'pressed', p.getAttribute('aria-pressed') !== 'true'); p.dispatchEvent(new Event('change')); });   // `change` does not bubble: only a listener on the button hears it, a form's submit-on-change does not
  on('click', '[data-g-remove]', (e, x) => { fire(x, 'g:remove'); x.remove(); });
  /* Dialogs: <button command="show-modal" commandfor="dlg">, <button command="close" commandfor="dlg" value="ok">, <dialog closedby="any"> are native (focus returns by itself).
     Left for JS: the accessible name from the heading, the zoom-from-the-button origin, and a fallback for browsers without invoker commands / closedby. */
  function initDialog(d) {
    if (d.hasAttribute('aria-label') || d.hasAttribute('aria-labelledby')) return;
    const h = d.querySelector('h1,h2,h3'); if (h) { h.id = h.id || 'g-dlg-' + (++uid); d.setAttribute('aria-labelledby', h.id); }
  }
  document.addEventListener('command', e => {
    if (e.command !== 'show-modal' || !e.source) return;
    const d = e.target, o = e.source;
    requestAnimationFrame(() => { const dr = d.getBoundingClientRect(), r = o.getBoundingClientRect(); d.style.transformOrigin = Math.round(r.left + r.width / 2 - dr.left) + 'px ' + Math.round(r.top + r.height / 2 - dr.top) + 'px'; });
  }, true);/* the command event does not bubble */
  /* iOS: focusing a field scrolls the page to it and leaves it scrolled after the keyboard closes, even when the page is made not to scroll (body { overflow: hidden }):
     the sticky bar stays, the content slides under it. A page that does not scroll is put back. */
  const unscroll = () => { const s = document.scrollingElement; if (s && s.scrollTop && getComputedStyle(document.body).overflow === 'hidden') s.scrollTop = 0; };
  document.addEventListener('focusout', () => setTimeout(unscroll, 100));
  if (window.visualViewport) visualViewport.addEventListener('resize', unscroll);
  if (!('command' in HTMLButtonElement.prototype)) document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('button[commandfor]'), d = b && document.getElementById(b.getAttribute('commandfor')); if (!d || !d.showModal) return;
    const c = b.getAttribute('command'); if (c === 'show-modal') d.showModal(); else if (c === 'close') d.close(b.value); else if (c === 'request-close') d.requestClose ? d.requestClose(b.value) : d.close(b.value);
  });
  if (!('closedBy' in HTMLDialogElement.prototype)) document.addEventListener('click', e => { const d = e.target; if (d.localName === 'dialog' && d.open && d.getAttribute('closedby') === 'any') d.close(); });

  /* ---------- Slider fill ---------- */
  function initSlider(s) { const min = +s.min || 0, max = s.max === '' ? 100 : +s.max; owns(s, 'style').style.setProperty('--p', ((s.value - min) / (max - min) * 100) + '%'); }
  on('input', 'input[type="range"]', (e, s) => { initSlider(s); });

  /* ---------- Tooltip: one glass element in <body> (or the open <dialog> / popover), positioned next to the element ---------- */
  (() => {
    let tip, cur, prev, timer;
    function popOpen(el) { try { return el.matches(':popover-open'); } catch (err) { return false; } }   /* a browser with showPopover/hidePopover (a polyfill, Iron/Chrome 109) but no :popover-open throws SyntaxError from matches() */
    function host(t) { let n; try { n = t.closest('dialog[open], [popover]:popover-open'); } catch (err) { n = t.closest('dialog[open]'); } return n || document.body; }   /* :popover-open is unknown before Safari 17 */
    function show(t) {
      if (t.getAttribute('aria-expanded') === 'true') return;   /* its menu or list is open: the tip would take the anchor-name the panel hangs on */
      clearTimeout(timer); cur = t;
      if (!tip) { tip = document.createElement('div'); tip.className = 'g-tooltip'; tip.setAttribute('role', 'tooltip'); tip.setAttribute('popover', 'manual'); }
      const h = host(t); if (tip.parentNode !== h) h.appendChild(tip);
      tip.textContent = t.getAttribute('data-g-tip'); tip.id = tip.id || 'g-tooltip'; t.setAttribute('aria-describedby', tip.id);
      tip.setAttribute('data-pos', t.getAttribute('data-tip-position') === 'bottom' ? 'bottom' : 'top');   // CSS flips it when there is no room
      if (prev !== t) { if (prev) drop(prev); kept.set(t, list(t.style.getPropertyValue('anchor-name'))); }
      name(t); prev = t; watch.disconnect(); watch.observe(t, { attributes: true, attributeFilter: ['aria-selected', 'aria-current', 'aria-pressed', 'class'] });
      if (tip.showPopover && !popOpen(tip)) tip.showPopover();
    }
    /* the tip adds its name to the element's own (a selected tab keeps --g-tab, its pill hangs on it). Clicking the tab under the pointer makes it selected
       while the tip is still up: the names are read again then, or the inline --g-tip alone would cut the pill loose from the tab. */
    const ofTabs = t => t.parentNode && t.parentNode.getAttribute && t.parentNode.getAttribute('role') === 'tablist' && !t.style.getPropertyValue('anchor-name');   // a tab names the tip in CSS (data-g-tipping): an inline anchor-name on it kills the pill's glide to the right
    function name(t) {   // the names the element keeps: the ones set inline by others (a panel's --g-a*) and the stylesheet's (a selected tab's --g-tab); the tip adds its own
      if (ofTabs(t)) { t.setAttribute('data-g-tipping', ''); return; }
      const own = list(t.style.getPropertyValue('anchor-name'));
      t.style.removeProperty('anchor-name');
      const names = [...own, ...list(getComputedStyle(t).anchorName)];
      t.style.setProperty('anchor-name', [...new Set([...names, '--g-tip'])].join(', '));
    }
    const kept = new WeakMap(), list = s => (s || '').split(',').map(n => n.trim()).filter(n => n && n !== 'none' && n !== '--g-tip');
    function drop(t) { t.removeAttribute('data-g-tipping'); const own = kept.get(t); if (own && own.length) t.style.setProperty('anchor-name', own.join(', ')); else t.style.removeProperty('anchor-name'); }   /* the tip leaves: the names others set inline come back */
    const watch = new MutationObserver(() => { if (prev) name(prev); });   /* prev keeps the name after the tip is hidden (it fades out on it), so it is watched until the next tip */
    function hide() { if (!tip) return; if (cur) cur.removeAttribute('aria-describedby'); cur = null; if (tip.hidePopover && popOpen(tip)) tip.hidePopover(); }
    /* <button title="Duplicate project">: the native title of any element inside .g-root is taken over (moved to data-g-tip, so the browser does not show its own tip).
       Icon-only elements keep their accessible name through aria-label. Without JS the native title still works. */
    const SEL = '.g-root [title], [data-g-tip]';
    function take(t) {
      if (!t.hasAttribute('title') || t.tagName === 'IFRAME' || t.closest('svg')) return;
      markHint(t);
      const v = t.getAttribute('title');
      if (v) { t.setAttribute('data-g-tip', v); if (!t.hasAttribute('aria-label') && !t.textContent.trim()) t.setAttribute('aria-label', v); }
      t.removeAttribute('title');
    }
    function find(e) { const t = e.target.closest && e.target.closest(SEL); if (t) take(t); return t && t.hasAttribute('data-g-tip') ? t : null; }
    document.addEventListener('mouseover', e => { const t = find(e); if (t && t !== cur) show(t); });
    document.addEventListener('mouseout', e => { const t = find(e); if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) hide(); });
    /* a quick flick can skip the mouseout (the element under the pointer changes or goes away first, a disabled button sends none): the tip must not outlive the pointer */
    document.addEventListener('pointermove', e => { if (cur && e.pointerType !== 'touch' && !(e.target.closest && cur.contains(e.target)) && !(tip && tip.contains(e.target))) hide(); }, true);
    document.documentElement.addEventListener('pointerleave', hide);
    window.addEventListener('blur', hide);
    document.addEventListener('focusin', e => { const t = find(e); if (t && e.target.matches(':focus-visible')) show(t); });
    document.addEventListener('focusout', hide);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
    window.addEventListener('scroll', hide, true);
  })();

  /* ---------- Motion: Glass.animate(el, name) replays an effect; data-g-anim-loop="ms" replays it on a timer; g-anim-ripple starts at the pointer ---------- */
  function animate(el, name, o) {
    const cls = 'g-anim-' + name; o = o || {};
    if (o.x != null) { el.style.setProperty('--x', o.x + 'px'); el.style.setProperty('--y', o.y + 'px'); }
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  }
  function animName(el) { for (let i = 0; i < el.classList.length; i++) { const m = /^g-anim-([a-z]+)$/.exec(el.classList[i]); if (m) return m[1]; } return null; }
  on('pointerdown', '.g-anim-ripple', (e, el) => {
    const r = el.getBoundingClientRect(); animate(el, 'ripple', { x: e.clientX - r.left, y: e.clientY - r.top });
  });
  function initAnimLoop(el) {
    const name = animName(el), ms = +el.getAttribute('data-g-anim-loop') || 2400; if (!name) return;
    setInterval(() => { if (!document.hidden) animate(el, name); }, ms);
  }

  /* Long list labels and table cells end with an ellipsis (CSS); show the full text as a tooltip only when it is cut. In the capture phase: the glass tooltip takes the title over in the same event,
     or the browser's own tip would come up next to it. A cell that holds a whole article is no label: its text is not put into a tip */
  document.addEventListener('mouseover', e => {
    const l = e.target.closest && e.target.closest('.g-list > li > span, .g-list > li > a, td, [role="option"]');
    if (!l || l.title || l.hasAttribute('data-g-tip') || l.scrollWidth <= l.clientWidth) return;
    const text = l.textContent.trim(); if (!text || text.length > 300) return;
    l.setAttribute('data-no-hint', ''); l.title = text;   /* a cut label is no "?" field: the tip alone */
  }, true);

  /* initX(el) only prepares the markup / ARIA once (no listeners); the behaviour is delegated on `document` (see on) and reads its state from the DOM or from mem(). */
  /* Hidden from the eye, found by the browser's search in the page (Ctrl+F) and by a link to a text: the browser opens what it finds (beforematch, below). Without hidden="until-found" it is plain hidden */
  const FINDS = 'onbeforematch' in document.documentElement;
  function hide(n, off) {
    if (!FINDS) { n.hidden = off; return; }
    if (off) { n.setAttribute('hidden', 'until-found'); n.setAttribute('aria-hidden', 'true'); } else { n.hidden = false; n.removeAttribute('aria-hidden'); }   /* its box is still there: a screen reader would count empty rows */
  }
  on('beforematch', '.g-list[data-g-more] > li, [role="tabpanel"]', (e, n) => {
    if (e.target !== n) return;   // something of the page's own inside
    if (n.matches('li')) { moreSet(n.parentNode, true); fire(n.parentNode, 'g:more', { expanded: true }); return; }
    const t = n.id && $$('[role="tablist"][data-g-ready] > *').find(x => mem(x, 'panel') === n); if (t) { selectTab(t.parentNode, t, false); writeHash(t); }
  });
  /* "Show K more": the button lives in .g-more right after the list */
  function moreSet(list, open) {
    const n = num(list, 'data-g-more', 5), items = [...list.children], btn = list.nextElementSibling.querySelector('button');
    const rest = items.length - n, tpl = data(list, 'more-label', 'Show {n} more'), less = data(list, 'less-label', 'Show less');
    items.forEach((li, i) => { hide(li, !open && i >= n); });
    aria(btn, 'expanded', open);
    btn.setAttribute('data-icon', 'chevron-down'); btn.textContent = open ? less : tpl.replace('{n}', rest);
  }
  /* The width that the text of the nodes takes in one line (the widest of them), in px: the one measure behind data-g-fit and the ruler's width. A node that is not shown measures 0 */
  const fitRange = document.createRange();
  function textWidth(nodes) {
    let w = 0;
    nodes.forEach(n => { fitRange.selectNodeContents(n); w = Math.max(w, fitRange.getBoundingClientRect().width); });
    return w;
  }
  /* data-g-fit on a .g-list, or on a box with lists in it (a result made of several lists): the columns are as wide as the longest text of all the rows, measured, not counted in characters
     (sets --g-text-w; follows rows that are added, removed or changed, and fonts that load late; a list that is shown later is measured when it is shown) */
  function initFit(box) {
    const row = (box.classList.contains('g-list') ? ':scope > li' : '.g-list > li') + ':not(.g-morph-ghost) > ', sel = row + 'span, ' + row + 'a';   /* a row that fades out (Glass.morph) is not measured */
    let ro = null;
    const fit = () => {
      const w = textWidth($$(sel, box)), v = (Math.ceil(w) + 1) + 'px';
      if (w) { [box, ...$$('.g-list', box)].forEach(l => { if (l.style.getPropertyValue('--g-text-w') !== v) l.style.setProperty('--g-text-w', v); }); if (ro) { ro.disconnect(); ro = null; } }   /* on each list: it does not inherit (the stylesheet) */
      else if (!ro && window.ResizeObserver) { ro = new ResizeObserver(fit); ro.observe(box); }
    };
    fit();
    /* a row that fades out coming or going changes nothing: every measure lays the page out, and a morph takes away its faded rows at the end */
    const faded = n => n.nodeType === 1 && n.classList.contains('g-morph-ghost');
    const mo = new MutationObserver(recs => { if (recs.some(r => r.type !== 'childList' || [...r.addedNodes, ...r.removedNodes].some(n => !faded(n)))) fit(); });
    mo.observe(box, { childList: true, characterData: true, subtree: true });
    box._gFit = () => { mo.takeRecords(); fit(); };   /* Glass.morph: the new width is set before it reads where the rows end up */
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(fit);   /* fonts still on their way: measured again when they are in (the getter of ready alone costs ~10 ms) */
  }
  function initMore(list) {
    const n = num(list, 'data-g-more', 5);
    if (list.children.length <= n) return;
    if (!list.id) owns(list, 'id').id = 'g-list-' + (++uid);
    const wrap = part(el('div', 'g-more')), btn = el('button'); btn.type = 'button'; btn.setAttribute('aria-controls', list.id);
    wrap.appendChild(btn); list.parentNode.insertBefore(wrap, list.nextSibling);
    moreSet(list, false);
  }
  on('click', '.g-more > button', (e, b) => {
    const list = b.parentNode.previousElementSibling;
    if (!list || !list.hasAttribute('data-g-more')) return;
    const open = b.getAttribute('aria-expanded') !== 'true'; moreSet(list, open); fire(list, 'g:more', { expanded: open });
  });

  /* text clamped to N lines with an inline more / less pill; ONE ResizeObserver shows / hides the pill */
  const clampRO = window.ResizeObserver ? new ResizeObserver(es => { es.forEach(x => { clampCheck(x.target); }); }) : null;
  function clampCheck(c) {
    const text = c.querySelector('.g-clamp__text'), btn = c.querySelector('.g-clamp__btn'); if (!text || !btn || c.classList.contains('is-open')) return;
    btn.hidden = !(text.scrollHeight > text.clientHeight + 1);
  }
  function initClamp(c) {
    const text = c.querySelector('.g-clamp__text'), btn = c.querySelector('.g-clamp__btn'); if (!text || !btn) return;
    owns(c, 'style').style.setProperty('--lines', num(c, 'data-g-clamp', 3));
    if (!text.id) owns(text, 'id').id = 'g-clamp-' + (++uid);
    owns(btn, 'aria-controls', 'aria-expanded'); btn.setAttribute('aria-controls', text.id); aria(btn, 'expanded', false); btn.textContent = data(c, 'more-label', 'more');
    if (clampRO) clampRO.observe(c); clampCheck(c);
  }
  on('click', '.g-clamp__btn', (e, btn) => {
    const c = btn.closest('.g-clamp'); if (!c) return;
    const open = !c.classList.contains('is-open'), text = c.querySelector('.g-clamp__text');
    if (text && !matchMedia('(prefers-reduced-motion: reduce)').matches) {   /* animate the height between the clamped and the full text */
      const from = text.getBoundingClientRect().height; c.classList.toggle('is-open', open);
      const to = open ? text.scrollHeight : num(c, 'data-g-clamp', 3) * parseFloat(getComputedStyle(text).lineHeight);
      text.style.maxHeight = from + 'px'; text.offsetHeight; text.style.maxHeight = to + 'px';
      const done = () => { text.style.maxHeight = ''; text.removeEventListener('transitionend', done); if (!open) clampCheck(c); };
      text.addEventListener('transitionend', done); setTimeout(done, 600);
    } else { c.classList.toggle('is-open', open); if (!open) clampCheck(c); }
    aria(btn, 'expanded', open); btn.textContent = open ? data(c, 'less-label', 'less') : data(c, 'more-label', 'more');
    fire(c, 'g:more', { expanded: open });
  });

  /* sortable columns: <th aria-sort="none"><button>Name</button></th> */
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  function initSort(t) { $$('thead th > button', t).forEach(b => { const th = b.parentNode; if (!th.hasAttribute('aria-sort')) th.setAttribute('aria-sort', 'none'); }); }
  on('click', 'thead th > button', (e, b) => {
    const th = b.parentNode, t = th.closest('table'), body = t && t.tBodies[0]; if (!body) return;
    const idx = th.cellIndex, dir = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
    $$('thead th', t).forEach(x => { if (x.querySelector('button')) x.setAttribute('aria-sort', 'none'); });
    th.setAttribute('aria-sort', dir);
    function key(r) { const c = r.cells[idx]; return c.hasAttribute('data-sort') ? c.getAttribute('data-sort') : c.textContent.trim(); }
    [...body.rows].sort((a, b2) => (dir === 'ascending' ? 1 : -1) * collator.compare(key(a), key(b2))).forEach(r => { body.appendChild(r); });
    fire(t, 'g:sort', { column: idx, direction: dir });
  });

  /* selectable rows: <table data-g-selectable[="multiple"]>, optional selection status in the <tfoot> (<output> with the count, <button data-g-clear>) */
  function pickedRows(t) { return $$('tbody tr', t).filter(x => x.getAttribute('aria-selected') === 'true'); }
  function tableSync(t) {
    const n = t.tFoot && t.tFoot.querySelector('output'), c = t.tFoot && t.tFoot.querySelector('[data-g-clear]'), sel = pickedRows(t);
    if (n) n.textContent = sel.length; if (c) c.disabled = !sel.length;
    return sel;
  }
  function initTable(t) {   // idempotent (Glass.init runs it again for rows added later)
    $$('tbody tr', t).forEach(r => { owns(r, 'tabindex').tabIndex = 0; if (!r.hasAttribute('aria-selected')) aria(r, 'selected', false); });
    tableSync(t);
  }
  function tableToggle(r) {
    const t = r.closest('table'), on = r.getAttribute('aria-selected') !== 'true';
    if (t.getAttribute('data-g-selectable') !== 'multiple') $$('tbody tr', t).forEach(x => { aria(x, 'selected', false); });
    aria(r, 'selected', on); fire(t, 'g:select', { rows: tableSync(t) });
  }
  document.addEventListener('click', e => {
    const t = e.target; if (!t.closest) return;
    const r = t.closest('table[data-g-selectable] tbody tr');
    if (r && !t.closest('a,button,input,select')) { tableToggle(r); return; }
    const clr = t.closest('[data-g-clear]'), tb = clr && clr.closest('table[data-g-selectable]');
    if (tb) { $$('tbody tr', tb).forEach(x => { aria(x, 'selected', false); }); fire(tb, 'g:select', { rows: tableSync(tb) }); }
  });
  on('keydown', 'table[data-g-selectable] tbody tr', (e, r) => {
    if (e.target === r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tableToggle(r); }
  });

  /* ---------- Pager: <nav data-g-pager data-total data-size data-page>; the page lives in data-page ---------- */
  function pageWindow(page, pages) {   // the page numbers to show; 0 is a gap (…)
    if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
    const from = Math.max(2, page - 1), to = Math.min(pages - 1, page + 1), a = [1];
    if (from > 2) a.push(0);
    for (let i = from; i <= to; i++) a.push(i);
    if (to < pages - 1) a.push(0);
    return a.concat(pages);
  }
  function pagerRender(g) {
    const total = +g.getAttribute('data-total') || 0, size = +g.getAttribute('data-size') || 10, page = +g.getAttribute('data-page') || 1, pages = Math.max(1, Math.ceil(total / size));
    const range = g.querySelector('.g-pager__range') || g.appendChild(el('span', 'g-pager__range')), box = g.querySelector('.g-pager__pages') || g.appendChild(el('span', 'g-pager__pages'));
    const btn = (label, html, p, extra = '') => '<button class="g-pager__btn" type="button" data-p="' + p + '" aria-label="' + label + '"' + extra + '>' + html + '</button>';
    range.textContent = (total ? (page - 1) * size + 1 : 0) + '–' + Math.min(total, page * size) + ' of ' + total;
    box.innerHTML = btn('Previous page', '', page - 1, ' data-icon="chevron-left"' + (page <= 1 ? ' disabled' : ''))
      + pageWindow(page, pages).map(n => n ? btn('Page ' + n, n, n, n === page ? ' aria-current="page"' : '') : '<span aria-hidden="true">…</span>').join('')
      + btn('Next page', '', page + 1, ' data-icon="chevron-right"' + (page >= pages ? ' disabled' : ''));
  }
  on('click', '.g-pager__btn', (e, b) => {
    const g = b.closest('[data-g-pager]'); if (!g || b.disabled) return;
    const page = +b.getAttribute('data-p'); g.setAttribute('data-page', page); pagerRender(g);
    const nb = g.querySelector('[aria-current="page"]'); if (nb) nb.focus();
    fire(g, 'g:page', { page, size: +g.getAttribute('data-size') || 10 });
  });

  function initRing(r) { r.style.setProperty('--value', r.getAttribute('aria-valuenow')); }/* fallback only: CSS reads aria-valuenow itself via attr() */

  /* ---------- Toast ---------- */
  function toastHost(pos) {
    const cls = 'g-toasts' + (pos === 'bottom' ? ' g-toasts--bottom' : '');
    let h = document.querySelector('.g-toasts' + (pos === 'bottom' ? '.g-toasts--bottom' : ':not(.g-toasts--bottom)'));
    if (!h) { h = el('div', cls); h.setAttribute('role', 'region'); h.setAttribute('aria-label', 'Notifications'); h.setAttribute('aria-live', 'polite'); document.body.appendChild(h); }
    return h;
  }
  function toast(o) {
    o = typeof o === 'string' ? { title: o } : (o || {});
    const v = o.variant || 'info', t = el('div', 'g-toast' + (v !== 'info' ? ' g-toast--' + v : ''));
    t.setAttribute('role', v === 'danger' ? 'alert' : 'status');
    t.innerHTML = '<div class="g-toast__icon" data-icon="' + (ICONS[v] || ICONS.info) + '"></div>' +
      '<div class="g-toast__main"><p class="g-toast__title"></p><p class="g-toast__text"></p></div>' +
      '<button class="g-toast__close" type="button" data-icon="x" aria-label="Dismiss"></button>';
    t.querySelector('.g-toast__title').textContent = o.title || '';
    const tx = t.querySelector('.g-toast__text'); if (o.text) tx.textContent = o.text; else tx.remove();
    if (o.action && o.action.label) {   // one plain kit button under the text, never a link
      const ab = el('button', 'g-toast__action'); ab.type = 'button'; ab.textContent = o.action.label; ab.setAttribute('data-size', 'sm');
      ab.addEventListener('click', () => { dismiss(); if (o.action.onClick) o.action.onClick(); });
      t.querySelector('.g-toast__main').appendChild(ab);
    }
    const host = toastHost(o.position);
    let timer;
    function dismiss() { clearTimeout(timer); if (!t.parentNode) return; t.hidden = true; if (t.getAnimations().length) t.addEventListener('transitionend', () => { t.remove(); }, { once: true }); else t.remove(); }
    mem(t, 'dismiss', dismiss); mem(t, 'pause', hold => { clearTimeout(timer); if (!hold && o.duration !== 0) timer = setTimeout(dismiss, 1800); });
    host.appendChild(t);
    if (o.duration !== 0) timer = setTimeout(dismiss, o.duration || 4500);
    return { dismiss, el: t };
  }

  on('click', '.g-toast__close', (e, b) => { const d = mem(b.closest('.g-toast'), 'dismiss'); if (d) d(); });
  [['pointerover', true], ['pointerout', false]].forEach(x => {   // the pointer over a toast holds its timer
    on(x[0], '.g-toast', (e, t) => { const pause = mem(t, 'pause'); if (pause && !(e.relatedTarget && t.contains(e.relatedTarget))) pause(x[1]); });
  });

  /* ---------- Auto navigation ----------
   * <nav><a href="/">Brand</a><ul data-g-nav-auto data-sections=".sec[id]"></ul></nav>
   * Builds links from page sections (default selector [data-g-section]). A section's title comes from
   * data-title, then data-g-section, then its first heading. Highlights the section in view. Links that do
   * not fit move into a "More" menu; on a narrow screen everything moves there and the button shows
   * the current section. New or renamed sections are picked up automatically. */
  /* mouse hover opens a panel (no focus move); it closes shortly after the pointer leaves all the nodes */
  function hoverIntent(nodes, enter, leave) {
    let timer; const mouse = e => !e.pointerType || e.pointerType === 'mouse';
    nodes.forEach(n => {
      n.addEventListener('pointerenter', e => { if (mouse(e)) { clearTimeout(timer); enter(); } });
      n.addEventListener('pointerleave', e => { if (mouse(e)) { clearTimeout(timer); timer = setTimeout(leave, 180); } });
    });
  }
  function navAuto(ul) {
    if (mem(ul, 'nav')) return mem(ul, 'nav');
    const nav = ul.closest('nav'), sel = ul.getAttribute('data-sections') || '[data-g-section]';
    let items = [], sig = null, more, btn, menu, fp, shown = 0, activeId = '', byHover = false;
    const titleOf = s => (s.getAttribute('data-title') || s.getAttribute('data-g-section') || (s.querySelector('h1,h2,h3') || {}).textContent || s.id).trim();
    const isOpen = () => fp && fp.isOpen();
    const closeMenu = focus => { if (isOpen()) fp.close(focus); };
    const showMenu = () => { fp.open(); more.classList.add('is-open'); };

    function buildLinks(secs) {
      ul.innerHTML = '';
      items = secs.map(s => {
        const li = el('li'), a = el('a'); a.href = '#' + s.id; a.textContent = titleOf(s); li.appendChild(a); ul.appendChild(li);
        return { sec: s, li, a, id: s.id, title: a.textContent };
      });
    }
    function buildMore() {   // the "More" item: a button and its menu
      more = el('li', 'g-nav__more'); btn = el('button', 'g-nav__morebtn'); menu = el('div'); byHover = false;
      attrs(btn, { type: 'button', 'aria-haspopup': 'true', 'aria-label': 'More', 'data-icon': 'chevron-down', 'data-g-menu-btn': '' }); aria(btn, 'expanded', false);   // a round button with the icon only, as the menu button of every bar
      menu.setAttribute('role', 'menu'); more.appendChild(btn); ul.appendChild(more);
      fp = floatPanel(btn, menu, { anchor: nav, align: 'end', menu: true, items: true, onClose: () => { byHover = false; more.classList.remove('is-open'); } });
      mem(btn, 'toggle', () => {   /* a click on a hover-opened menu pins it open; the click itself is delegated (.g-nav__morebtn) */
        if (byHover) byHover = false; else if (isOpen()) closeMenu(true); else { showMenu(); menu.querySelector('a')?.focus(); }
      });
      hoverIntent([btn, menu], () => { if (!isOpen()) { showMenu(); byHover = true; } }, () => { if (byHover) closeMenu(false); });
    }
    function build() {   // (re)builds the links when the sections or their titles change
      const secs = $$(sel); secs.forEach((s, i) => { if (!s.id) s.id = 'g-sec-' + (i + 1); });
      const nsig = secs.map(s => s.id + '|' + titleOf(s)).join('~');
      if (nsig === sig) return; sig = nsig;
      buildLinks(secs); buildMore(); layout(); spy();
    }
    function fit() {   // how many links fit before "More"
      const gap = parseFloat(getComputedStyle(ul).columnGap) || 0, avail = ul.clientWidth, w = items.map(i => i.li.offsetWidth);
      if (w.reduce((a, b) => a + b, 0) + gap * (items.length - 1) <= avail) return items.length;
      more.hidden = false;
      let used = more.offsetWidth, n = 0;
      while (n < items.length && used + gap + w[n] <= avail) used += gap + w[n++];
      return n;
    }
    function layout() {
      if (!items.length) return;
      closeMenu(false); items.forEach(i => { i.li.hidden = false; }); more.hidden = true;
      shown = fit(); items.forEach((i, k) => { i.li.hidden = k >= shown; });
      menu.innerHTML = '';
      items.slice(shown).forEach(i => { const a = attrs(el('a'), { role: 'menuitem', tabindex: -1, href: '#' + i.id, 'data-id': i.id }); a.textContent = i.title; menu.appendChild(a); });
      paint();
    }
    function paint() {   // the current section: aria-current on its link, and on the "More" button when it sits inside the menu
      items.forEach(i => { if (i.id === activeId) i.a.setAttribute('aria-current', 'page'); else i.a.removeAttribute('aria-current'); });
      $$('a', menu).forEach(a => aria(a, 'current', a.getAttribute('data-id') === activeId));
      const idx = items.findIndex(i => i.id === activeId);
      aria(btn, 'current', idx >= shown && idx > -1);
    }
    function spy() {   // the section in view
      if (!items.length) return;
      const y = nav.getBoundingClientRect().bottom + 40; let cur = items[0];
      items.forEach(i => { if (i.sec.getBoundingClientRect().top <= y) cur = i; });
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = items[items.length - 1];
      if (cur.id !== activeId) { activeId = cur.id; paint(); }
    }
    let ticking = false;
    window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; spy(); }); } }, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(() => layout()).observe(nav); else window.addEventListener('resize', layout);
    document.fonts?.ready?.then(layout);
    build();
    return mem(ul, 'nav', { refresh: build });
  }

  on('click', '.g-nav__morebtn', (e, b) => { const toggle = mem(b, 'toggle'); if (toggle) toggle(); });

  /* ---------- Overflow bar ----------
   * A plain <nav> inside .g-root needs nothing: it gets the same bar (not <nav data-g-pager>, not a <nav> with a data-g-nav-auto list; data-g-overflow="off" opts out). Its own <a> and <button>
   * are items too, except a first <a> without role="button" (the brand). With the attribute, only <ul>, <div> and data-g-collapse items count, as before.
   * <nav data-g-overflow="#menu"><a>…</a> <form class="g-input-wrap">…</form> <ul><li><a>…</a></li></ul> <div><button>…</button> <a role="button">…</a></div></nav>
   * The field of the bar (a direct child .g-input-wrap) is never narrower than --g-nav-field-min (200px). What does not fit beside it moves into a menu, one row per item;
   * its button (the last of the bar's <div>, made if there is none) is on the bar only while there is something in the menu. The items are the <li> of a <ul>, the children of a <div>
   * and the direct children with data-g-collapse. The one with the lowest data-g-priority goes first (a number; the later in the bar, the lower by default). A row is named by
   * data-g-label, aria-label, title or the text of its item; a link is a link, anything else presses the item. #menu is a menu of the page (data-g-items marks where the rows go, at its start
   * by default): its own rows are always there, so the button stays while one of them is shown (not hidden, not display: none). Without a name the kit makes the menu.
   * <nav data-g-overflowing> while an item is in the menu. data-g-overflow-label / data-g-overflow-icon name the button ("More", chevron-down).
   * A page that wants no change of the bar when the kit comes prints the button itself (<button data-g-overflow-btn> as the last of the bar's <div>) and lays the bar out
   * in its final shape with a stylesheet until <nav data-g-ready> (set before the first pass; a phone: hide the title and the buttons that go to the menu). */
  function navOverflow(nav) {
    const bare = !nav.hasAttribute('data-g-overflow'); if (bare) { nav.setAttribute('data-g-overflow', ''); owns(nav, 'data-g-overflow'); }   // a plain <nav> takes the attribute: the CSS of the bar is on it
    const named = nav.getAttribute('data-g-overflow'), find = named && document.querySelector(named);
    const menu = find || part(el('div')); if (!menu.parentNode) document.body.appendChild(menu);
    const id = menu.id || (menu.id = 'g-menu-' + (++uid));
    let box = $$(':scope > div', nav).filter(d => d !== menu).pop(); if (!box) box = nav.appendChild(part(el('div')));
    // the button of the menu: the page's own (<button data-g-overflow-btn> in the bar's <div>, there from the first paint, so the bar does not change when the kit comes), or made here
    const given = box.querySelector(':scope > [data-g-overflow-btn]'), btn = given || part(el('button'));
    attrs(btn, { type: 'button', 'data-icon': data(nav, 'overflow-icon', btn.getAttribute('data-icon') || 'chevron-down'), 'aria-label': data(nav, 'overflow-label', btn.getAttribute('aria-label') || 'More'), 'data-g-menu': '#' + id, 'data-g-menu-hover': '', 'data-g-align': 'end', 'data-g-menu-btn': '' });
    if (given) owns(btn, 'data-g-menu', 'data-g-menu-hover', 'data-g-align', 'data-g-menu-btn');
    const sib = box.querySelector(':scope > [data-size]'); if (sib && sib !== btn) btn.setAttribute('data-size', sib.getAttribute('data-size'));
    if (!given) box.appendChild(btn); mount1(btn, MOUNTS.find(m => m[0] === '[data-g-menu]'));
    const fp = mem(btn, 'fp'); let busy = false;
    const hide = n => { owns(n, 'data-g-off'); n.setAttribute('data-g-off', ''); };
    const shown = n => getComputedStyle(n).display !== 'none';
    const own = () => [...menu.children].filter(c => !c.hasAttribute('data-g-auto') && !c.hasAttribute('data-g-items') && c.localName !== 'hr' && !c.hidden && shown(c));
    function collect() {
      const brand = bare && nav.firstElementChild?.matches('a:not([role="button"])') ? nav.firstElementChild : null;   // a plain <nav>: its own a / button are items, but the link that opens it is the brand
      const out = [], push = n => { const t = n.matches('a, button') ? n : n.querySelector('a, button'); if (t) out.push({ node: n, t }); };
      [...nav.children].forEach(c => {
        if (c === menu) return;
        if (c.hasAttribute('data-g-title')) out.push({ node: c, drop: true });   // the name of the bar: whole or gone, the first to go, no row in the menu
        else if (c.localName === 'ul' && !c.hasAttribute('data-g-nav-auto')) [...c.children].forEach(push);
        else if (c.localName === 'div') [...c.children].forEach(x => { if (x !== btn) push(x); });
        else if (c.hasAttribute('data-g-collapse') || (bare && c.matches('a, button') && c !== brand)) push(c);
      });
      out.forEach((o, i) => { o.order = i; o.prio = o.drop ? -Infinity : parseFloat(o.node.getAttribute('data-g-priority')); if (isNaN(o.prio)) o.prio = -i; });
      return out;
    }
    function measure() {   // one read of the laid out bar: does something stick out at the right end, and how wide the bar has to be for it not to
      const box = nav.getBoundingClientRect(), pad = parseFloat(getComputedStyle(nav).paddingRight) || 0;
      let right = 0; for (const c of nav.children) if (c.getClientRects().length) right = Math.max(right, c.getBoundingClientRect().right);
      return { over: right > box.right - pad + 1, need: right - box.left + pad - 1 };   // the 1px of slack is the one of `over`: a bar that was kept with it comes back by the same count
    }
    function row(it) {
      const t = it.t, lab = it.node.getAttribute('data-g-label') || t.getAttribute('data-g-label'), href = t.localName === 'a' && !t.hasAttribute('onclick') ? t.getAttribute('href') : null;
      const r = href ? el('a') : el('button'); part(r); r.setAttribute('data-g-auto', ''); r.setAttribute('role', 'menuitem'); r.tabIndex = -1;
      if (href) { r.href = href; ['target', 'rel', 'download'].forEach(k => { if (t.hasAttribute(k)) r.setAttribute(k, t.getAttribute(k)); }); } else { r.type = 'button'; r.addEventListener('click', () => t.click()); }
      r.textContent = (lab || t.getAttribute('aria-label') || t.getAttribute('title') || t.textContent).trim();
      if (t.hasAttribute('data-icon')) r.setAttribute('data-icon', t.getAttribute('data-icon'));
      if (t.getAttribute('aria-current')) r.setAttribute('aria-current', t.getAttribute('aria-current'));
      if (t.disabled || t.getAttribute('aria-disabled') === 'true') r.setAttribute('aria-disabled', 'true');
      return r;
    }
    /* The bar is measured as little as it can be. A full pass (after a change of the items, the fonts or the menu's own rows) cuts the items in the order of their priority until nothing sticks out and
     * remembers how wide the bar was needed with k items gone (need[k]). A pass after a resize starts from what is cut now: it reads the bar once, brings back what the width now allows by the
     * remembered need (and checks), or cuts more. A resize that changes nothing costs one read and no change of the page. */
    let seq = null, need = [], k = 0, keep = false, built = [], lists = [];
    const setOff = (n, on) => { if (on) hide(n); else n.removeAttribute('data-g-off'); };
    function put() {   // the first k of seq are in the menu; the button is on the bar while the menu has anything
      seq.forEach((it, i) => { if (it.node.hasAttribute('data-g-off') !== i < k) setOff(it.node, i < k); });
      lists.forEach(u => { const all = [...u.children].every(li => li.hasAttribute('data-g-off')); if (u.hasAttribute('data-g-off') !== all) setOff(u, all); });
      const rows = keep || seq.slice(0, k).some(i => !i.drop); if (btn.hasAttribute('data-g-off') === rows) setOff(btn, !rows);
    }
    function fit() {   // cut while something sticks out
      let m = measure();
      while (m.over && k < seq.length) { need[k] = m.need; k++; put(); m = measure(); }
      if (nav.hasAttribute('data-g-squeeze') !== m.over) { nav.toggleAttribute('data-g-squeeze', m.over); owns(nav, 'data-g-squeeze'); }   // nothing left to cut: the title is clipped, the field stays
    }
    function commit() {   // the rows of the menu, when the items in it are not the ones it has
      const cut = seq.slice(0, k).filter(i => !i.drop).sort((a, b) => a.order - b.order);
      if (cut.length === built.length && cut.every((it, i) => it === built[i])) return;
      built = cut;
      if (fp && fp.isOpen()) fp.close(false);
      $$(':scope > [data-g-auto]', menu).forEach(r => r.remove());
      const at = menu.querySelector(':scope > [data-g-items]'), ref = at || menu.firstChild;
      cut.forEach(it => menu.insertBefore(row(it), ref));
      nav.toggleAttribute('data-g-overflowing', cut.length > 0); owns(nav, 'data-g-overflowing');
    }
    function layout(full) {
      if (busy) return; busy = true;
      const own1 = own().length > 0;
      if (full === true || !seq || own1 !== keep) {
        $$('[data-g-off]', nav).forEach(n => n.removeAttribute('data-g-off')); nav.removeAttribute('data-g-squeeze');
        seq = collect().filter(i => shown(i.node)).sort((a, b) => a.prio - b.prio || b.order - a.order); need = []; k = 0; keep = own1; lists = $$(':scope > ul:not([data-g-nav-auto])', nav);
        put();
      } else {
        const w = nav.offsetWidth;
        if (nav.hasAttribute('data-g-squeeze')) nav.removeAttribute('data-g-squeeze');
        let back = false; while (k > 0 && need[k - 1] <= w) { k--; back = true; }
        if (back) put();
      }
      fit(); commit();
      busy = false;
    }
    if (window.ResizeObserver) new ResizeObserver(() => layout()).observe(nav); else window.addEventListener('resize', () => layout());
    new MutationObserver(rs => { if (rs.some(r => r.target !== menu)) layout(true); }).observe(menu, { attributes: true, attributeFilter: ['hidden', 'class', 'style'], subtree: true });   // a row of the page shown or hidden
    document.fonts?.ready?.then(() => layout(true));
    nav.setAttribute('data-g-ready', ''); owns(nav, 'data-g-ready');   // from here on the kit lays the bar out: a stylesheet that held the bar in its final shape before (a phone: no title, the buttons in the menu) lets go, in the same frame
    layout(true);
    return mem(nav, 'overflow', { refresh: () => layout(true) });
  }

  /* ---------- Popover panel: the native popover attribute (<button popovertarget="p"> + <aside popover id="p">) ----------
   * The browser does the toggling, the top layer, the outside click and Esc. We only report open / close as g:popoveropen / g:popoverclose. */
  document.addEventListener('toggle', e => {
    if (e.target.matches && e.target.matches('[popover]')) fire(e.target, e.newState === 'open' ? 'g:popoveropen' : 'g:popoverclose');
  }, true);

  /* ---------- File upload: initFile builds the list once; its state sits in mem(w, 'f'); the events are delegated below ---------- */
  const fileKey = f => f.name + '|' + f.size + '|' + f.lastModified;
  const fileSize = n => n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  function setFiles(inp, files) {   // a FileList cannot be edited: build a new one; false when the browser refuses
    try { const dt = new DataTransfer(); files.forEach(f => dt.items.add(f)); inp.files = dt.files; return true; } catch { return false; }
  }
  function fileItem(f, pc, bad) {   // one row of the list: name, size, progress bar, remove button
    const hasP = typeof pc === 'number', li = el('li', 'g-file__item' + (bad ? ' is-error' : '') + (hasP && !bad ? ' has-progress' : '') + (hasP && pc >= 100 ? ' is-done' : ''));
    const main = el('div', 'g-file__main'), row = el('div', 'g-file__row'), name = el('span', 'g-file__fname'), size = el('span', 'g-file__size');
    name.textContent = f.name;
    size.textContent = bad ? 'Too large · ' + fileSize(f.size) : hasP && pc < 100 ? Math.round(pc) + '% · ' + fileSize(f.size) : fileSize(f.size);
    row.append(name, size); main.appendChild(row);
    if (hasP && !bad) { const bar = el('progress', 'g-file__bar'); bar.max = 100; bar.value = Math.min(100, pc); main.appendChild(bar); }
    li.setAttribute('data-icon', 'file');
    li.append(main, attrs(el('button', 'g-file__remove'), { type: 'button', 'data-icon': 'x', 'aria-label': 'Remove ' + f.name }));
    return li;
  }
  function initFile(w) {
    const inp = w.querySelector('input[type="file"]'), list = w.querySelector('.g-file__list'), nameEl = w.querySelector('.g-file__name'); if (!inp) return;
    const empty = nameEl ? nameEl.textContent : '', max = parseFloat(w.getAttribute('data-max-size')) * 1048576 || 0;
    const prog = {}; let kept = [];   /* progress by file key, so it survives the list being rebuilt; kept = files chosen so far (multiple) */
    const files = () => [...(inp.files || [])];
    function render() {
      const fs = files(); let tooBig = false;
      if (nameEl) { nameEl.textContent = !fs.length ? empty : fs.length === 1 ? fs[0].name : fs.length + ' files'; nameEl.classList.toggle('has-file', !!fs.length); }
      if (!list) return;
      list.innerHTML = ''; list.hidden = !fs.length;
      fs.forEach(f => { const bad = max && f.size > max; if (bad) tooBig = true; list.appendChild(fileItem(f, prog[fileKey(f)], bad)); });
      inp.setCustomValidity(tooBig ? 'A file is larger than ' + (max / 1048576) + ' MB' : '');
    }
    mem(w, 'f', {
      render,
      reset() { kept = []; render(); },
      progress(f, pct) { if (typeof f === 'number') f = files()[f]; if (f) { prog[fileKey(f)] = pct; render(); } },
      remove(i) { if (!setFiles(inp, files().filter((x, k) => k !== i))) inp.value = ''; kept = files(); render(); fire(inp, 'change'); },
      change() {   /* multiple: every new pick or drop is added to the files already chosen (duplicates skipped) */
        if (inp.multiple) {
          const seen = new Set(), mx = num(w, 'data-max-files', 0);
          let merged = kept.concat(files()).filter(f => !seen.has(fileKey(f)) && seen.add(fileKey(f)));
          if (mx > 0) merged = merged.slice(0, mx);
          setFiles(inp, merged); kept = merged;
        }
        render();
      }
    });
    render();
  }
  (() => {   // delegated file events
    const fileOf = n => mem(n.closest('[data-g-file]'), 'f');
    on('change', 'input[type="file"]', (e, i) => fileOf(i)?.change());
    on('click', '.g-file__remove', (e, b) => { const li = b.closest('li'); fileOf(b)?.remove([...li.parentNode.children].indexOf(li)); });
    ['dragenter', 'dragover'].forEach(t => on(t, '.g-file__drop', (e, d) => d.classList.add('is-drag')));
    ['dragleave', 'drop'].forEach(t => on(t, '.g-file__drop', (e, d) => d.classList.remove('is-drag')));
  })();

  /* number field with − / + buttons (data-step on the buttons) */
  const limits = inp => ({ v: parseFloat(inp.value), mn: parseFloat(inp.min), mx: parseFloat(inp.max) });   // NaN when not set
  function numSync(w) {   // disables − / + at the ends of the range
    const inp = w.querySelector('input'); if (!inp) return;
    const { v, mn, mx } = limits(inp);
    $$('[data-step]', w).forEach(b => { const d = +b.getAttribute('data-step'); b.disabled = inp.disabled || (d < 0 && !isNaN(mn) && v <= mn) || (d > 0 && !isNaN(mx) && v >= mx); });
  }
  on('click', '[data-g-number] [data-step]', (e, b) => {
    const w = b.closest('[data-g-number]'), inp = w.querySelector('input'); if (!inp) return;
    if (inp.value === '') inp.value = '0';   /* an empty field counts as 0, so + gives 1 */
    try { (+b.getAttribute('data-step') > 0 ? inp.stepUp : inp.stepDown).call(inp); } catch {}
    const { v, mn, mx } = limits(inp);
    if (!isNaN(mn) && v < mn) inp.value = inp.min; else if (!isNaN(mx) && v > mx) inp.value = inp.max;
    commit(inp); numSync(w);
  });
  ['input', 'change'].forEach(t => { on(t, '[data-g-number]', (e, w) => { if (e.target.matches('input')) numSync(w); }); });
  /* scrub: drag a number up or down to change it, one notch per 16px. Works on <input type="number">, on a number field's input ([data-g-number]), on
     any [data-g-scrub] element with numeric text (a [data-g-edit] one saves itself; others get a "change" with { value, was }). The notch follows the size of the number (0-99: 1, 100-999: 10, 1000-9999: 100 ...; a number with decimals steps by its last digit), so a small
     value moves gently and a big one quickly; data-step sets a fixed notch, min / max (or data-min / data-max on text) clamp. A tap still focuses, and a focused number is scrubbed too: tap it, then pull it. */
  const SCRUB_SEL = 'input[type=number], [data-g-number] input, [data-g-scrub]', SCRUB_PX = 16, SCRUB_HOLD = 220, SCRUB_NUM = /^-?\d+(?:[.,]\d+)?$/;
  const SCRUB_RANGE = /^(\d+(?:[.,]\d+)?)(\s*[–—-]\s*)(\d+(?:[.,]\d+)?)$/;   /* "8–12": the end under the finger is pulled, the other stays (the low end never passes the high one) */
  const scrubRead = n => (n.matches('input') ? n.value : n._gScrub != null ? n._gScrub : n.textContent).trim();   /* _gScrub: the number the drum is turning to (the text is the old one until the morph has started); typing clears it */
  ['input', 'focusin', 'focusout'].forEach(t => document.addEventListener(t, e => { if (e.target._gScrub != null) e.target._gScrub = null; }, true));
  const scrubAttr = (n, k) => { const v = parseFloat(n.getAttribute(n.matches('input') ? k : 'data-' + k)); return isNaN(v) ? null : v; };
  function scrubStep(n, v, dec) {
    const fixed = parseFloat(n.getAttribute('data-step')) || 0; if (fixed > 0) return fixed;
    const base = dec ? Math.pow(10, -dec) : 1, mag = Math.abs(v) >= 100 ? Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - 1) : 1;
    return Math.max(base, mag);
  }
  function scrubMove(n, v, dec, k) {
    for (let i = Math.abs(k); i > 0; i--) { const d = scrubStep(n, v, dec), x = Math.round(v / d * 1e6) / 1e6, g = Math.sign(k); v = Math.round((Number.isInteger(x) ? x + g : g > 0 ? Math.ceil(x) : Math.floor(x)) * d * 1e6) / 1e6; }   /* a number off the grid (47.5 on a notch of 1) first lands on the grid in the direction pulled (48 up, 47 down), then moves by whole notches */
    return v;
  }
  /* the one way a number moves, by a drag or by the arrow keys: k notches from state st ({ v, dec, comma }), clamped, written back, "input" fired on a real input */
  /* what a press on n pulls: a plain number, or one end of a range such as 8–12 (the end the finger is on); null when the text is neither */
  /* a number inside a longer text ("3 x 10", "20 kg + 5"): the one under the pointer, else the nearest on the line; { a, b, s } is its place in the text. A minus
     counts only at the start or after a space ("10-12" is two numbers, not 10 and -12). Only for a text of one text node, so the markup around it stays. */
  function scrubToken(n, e, t) {
    const tn = n.firstChild; if (!tn || tn.nodeType !== 3 || n.childNodes.length !== 1) return null;
    let best = null, bd = 1e9;
    for (const m of t.matchAll(/\d+(?:[.,]\d+)?/g)) {
      let a = m.index; const b = a + m[0].length; if (t[a - 1] === '-' && (a === 1 || /\s/.test(t[a - 2]))) a--;
      const r = document.createRange(); r.setStart(tn, a); r.setEnd(tn, b); const bx = r.getBoundingClientRect();
      const d = e.clientX < bx.left ? bx.left - e.clientX : e.clientX > bx.right ? e.clientX - bx.right : 0;
      if (d < bd) { bd = d; best = { a, b, s: t.slice(a, b) }; }
    }
    return best;
  }
  function scrubState(n, e) {
    const t = scrubRead(n), num = x => ({ v: parseFloat(x.replace(',', '.')), dec: (x.split(/[.,]/)[1] || '').length, comma: x.includes(',') });
    if (!t && !n.matches('input') && n.hasAttribute('data-g-scrub')) return { t, v: 0, dec: 0, comma: false };   /* an empty field is pulled from 0 */
    if (SCRUB_NUM.test(t)) return { t, ...num(t) };
    const m = !n.matches('input') && SCRUB_RANGE.exec(t);
    if (!m) { const tk = !n.matches('input') && n.hasAttribute('data-g-scrub') && scrubToken(n, e, t); return tk ? { t, ...num(tk.s), tok: tk } : null; }
    let side = 0; const tn = n.firstChild;
    if (tn && tn.nodeType === 3 && n.childNodes.length === 1) { const r = document.createRange(); r.setStart(tn, m[1].length); r.setEnd(tn, m[1].length + m[2].length); const b = r.getBoundingClientRect(); side = e.clientX > b.left + b.width / 2 ? 1 : 0; }
    else { const b = n.getBoundingClientRect(); side = e.clientX > b.left + b.width * (m[1].length + m[2].length / 2) / t.length ? 1 : 0; }
    const mine = m[side ? 3 : 1], other = m[side ? 1 : 3];
    return { t, ...num(mine), rng: { side, sep: m[2], other, otherV: parseFloat(other.replace(',', '.')) } };
  }
  function scrubSet(n, st, k) {
    const v0 = scrubMove(n, st.v, st.dec, k); let v = v0;
    const mn = scrubAttr(n, 'min'), mx = scrubAttr(n, 'max');
    if (mn !== null) v = Math.max(mn, v); if (mx !== null) v = Math.min(mx, v);
    if (st.rng) v = st.rng.side ? Math.max(v, st.rng.otherV) : Math.min(v, st.rng.otherV);
    const sd = ((String(parseFloat(n.getAttribute('data-step')) || '').split('.')[1]) || '').length;   /* a fixed notch of 2.5 on 55 reaches 57.5: the decimals are shown while the number needs them */
    const fs = parseFloat(n.getAttribute('data-step')) || 0, dec = fs ? (Number.isInteger(v) ? 0 : Math.max(st.dec, sd)) : st.dec; if (fs) st.dec = dec;
    let t = v.toFixed(dec); if (st.comma) t = t.replace('.', ',');
    if (st.rng) t = st.rng.side ? st.rng.other + st.rng.sep + t : t + st.rng.sep + st.rng.other;
    else if (st.tok) { const cur = scrubRead(n), tk = st.tok, nt = t; t = cur.slice(0, tk.a) + nt + cur.slice(tk.b); tk.b = tk.a + nt.length; }   /* the number is replaced inside the text; its place follows its new length */
    if (t !== scrubRead(n)) {
      if (n.matches('input')) { n.value = t; n.dispatchEvent(new Event('input', { bubbles: true })); } else { const m = global.Glass && global.Glass.morph; n._gScrub = t; const now = performance.now(), fast = now - (n._gScrubAt || 0) < 220; n._gScrubAt = now;
        n.querySelectorAll('.g-reel').forEach(r => r._finish && r._finish());   /* a drum is never restarted in the middle of its run: it is finished (the plain number), then the next one turns */
        if (m && !document.hidden && !fast) m(n, t.replace(/&/g, '&amp;').replace(/</g, '&lt;')); else n.textContent = t; }   /* a long pull (notches faster than the drum turns) shows the plain numbers, the drum comes back when the finger slows down */   /* the same drum as every number of the kit */
      try { navigator.vibrate && navigator.vibrate(7); } catch {}
    }
    return v;
  }
  /* the arrow keys step a focused number the same way: ArrowUp / ArrowDown one notch, Shift ten; it is saved on leaving (Enter, blur), Esc brings the old one back */
  on('keydown', SCRUB_SEL, (e, n) => {
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.altKey || e.ctrlKey || e.metaKey || n.disabled || n.readOnly) return;
    n.querySelectorAll('.g-reel').forEach(b => b._finish && b._finish());   /* a drum still turning is the plain number now */
    const t = scrubRead(n); if (!SCRUB_NUM.test(t)) return;
    e.preventDefault();
    scrubSet(n, { v: parseFloat(t.replace(',', '.')), dec: (t.split(/[.,]/)[1] || '').length, comma: t.includes(',') }, (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1));
    if (!n.matches('input')) { const r = document.createRange(); r.selectNodeContents(n); const g = getSelection(); g.removeAllRanges(); g.addRange(r); }
  });
  on('keyup', SCRUB_SEL, (e, n) => {
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || n.matches('[data-g-edit]')) return;
    if (n.matches('input')) { n.dispatchEvent(new Event('change', { bubbles: true })); const w = n.closest('[data-g-number]'); if (w) numSync(w); } else fire(n, 'change', { value: scrubRead(n) });
  });
  /* a number inside a text: the caret on (or right after) a digit of a text field, a textarea or an editable text, and ArrowUp / ArrowDown step that number in place
     by the same notch (Shift: ten); anywhere else the arrows keep moving the caret. data-g-no-step on the field leaves it alone. */
  const NUMTOK = /-?\d+(?:[.,]\d+)?/g;
  function tokenAt(text, pos) {
    NUMTOK.lastIndex = 0; let m;
    while ((m = NUMTOK.exec(text))) { const a = m.index, b = a + m[0].length; if (pos >= a && pos <= b && (/\d/.test(text[pos] || '') || /\d/.test(text[pos - 1] || ''))) return { a, b, s: m[0] }; if (a > pos) break; }
    return null;
  }
  on('keydown', 'input:not([type=number], [type=range], [type=password], [type=email], [type=date], [type=time], [type=color], [type=file], [type=checkbox], [type=radio]), textarea, [contenteditable]:not([contenteditable=false])', (e, n) => {
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || n.disabled || n.readOnly || n.closest('[data-g-no-step]')) return;
    const field = n.matches('input, textarea'); let node, pos, text;
    if (field) { if (n.selectionStart !== n.selectionEnd) return; node = n; pos = n.selectionStart; text = n.value; }
    else { const g = getSelection(); if (!g.rangeCount || !g.isCollapsed || g.anchorNode.nodeType !== 3 || !n.contains(g.anchorNode)) return; node = g.anchorNode; pos = g.anchorOffset; text = node.data; }
    const tk = tokenAt(text, pos); if (!tk) return;
    e.preventDefault();
    const dec = (tk.s.split(/[.,]/)[1] || '').length, k = (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
    let v = scrubMove(n, parseFloat(tk.s.replace(',', '.')), dec, k), t = v.toFixed(dec); if (tk.s.includes(',')) t = t.replace('.', ',');
    const lead = /^-?(0+)\d/.exec(tk.s); if (lead && v >= 0 && !dec) t = t.padStart(tk.s.replace('-', '').length, '0');   /* 007 stays three digits wide */
    if (t === tk.s) return;
    const next = text.slice(0, tk.a) + t + text.slice(tk.b), at = Math.min(pos + t.length - tk.s.length, tk.a + t.length);
    if (field) { n.value = next; n.setSelectionRange(at, at); n.dispatchEvent(new Event('input', { bubbles: true })); }
    else { node.data = next; const r = document.createRange(); r.setStart(node, at); r.collapse(true); const g = getSelection(); g.removeAllRanges(); g.addRange(r); n.dispatchEvent(new Event('input', { bubbles: true })); }
    try { navigator.vibrate && navigator.vibrate(7); } catch {}
  });
  let scrub = null, scrubbedAt = 0;
  /* how far the number may stand above the finger: as far as there is room before the edge of the box that clips it (or of the screen), at most 36px */
  function scrubLift(n) {
    let top = 0; for (let p = n.parentElement; p && p !== document.documentElement; p = p.parentElement) { const o = getComputedStyle(p); if (o.overflowY !== 'visible' || o.clipPath !== 'none') top = Math.max(top, p.getBoundingClientRect().top); }
    n.style.setProperty('--g-lift', Math.max(0, Math.min(36, Math.floor(n.getBoundingClientRect().top - top - 8))) + 'px');
  }
  document.addEventListener('click', e => { if (Date.now() - scrubbedAt < 400 && e.target.closest(SCRUB_SEL)) { scrubbedAt = 0; e.stopImmediatePropagation(); e.preventDefault(); } }, true);   /* the click after a drag is not a tap */
  on('pointerdown', SCRUB_SEL, (e, n) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || n.disabled || n.readOnly) return;   /* a focused number is scrubbed too: tap it, then pull it */
    const st = scrubState(n, e); if (!st) return;
    scrub = { n, id: e.pointerId, y: e.clientY, x: e.clientX, on: false, armed: e.pointerType !== 'touch', ...st };
    if (!scrub.armed) { const s = scrub; s.hold = setTimeout(() => { if (scrub !== s) return; s.armed = true; s.y = s.cy != null ? s.cy : s.y; n.setAttribute('data-g-armed', ''); try { navigator.vibrate && navigator.vibrate(10); } catch {} }, SCRUB_HOLD); }   /* a finger: a short hold first, so a swipe that starts on a number is the page's scroll */
  });
  window.addEventListener('pointermove', e => {
    const s = scrub; if (!s || e.pointerId !== s.id) return;
    if (!s.armed) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) > 6) { clearTimeout(s.hold); scrub = null; } else s.cy = e.clientY; return; }   /* it moved before the hold: a scroll or a swipe, not a pull */
    let dy = s.y - e.clientY;
    if (!s.on) { if (Math.abs(dy) < 7) return; s.on = true; scrubLift(s.n); s.n.setAttribute('data-g-scrubbing', ''); if (document.activeElement === s.n) s.n.blur(); getSelection().removeAllRanges(); try { s.n.setPointerCapture(e.pointerId); } catch {} }
    e.preventDefault();
    const k = Math.trunc(dy / SCRUB_PX);
    if (k) { s.y -= k * SCRUB_PX; s.v = scrubSet(s.n, s, k); }   /* the notches are spent: the next ones count from here, with the step of the new value */
  }, { passive: false });
  document.addEventListener('touchmove', e => { if (scrub && scrub.armed && e.cancelable) e.preventDefault(); }, { passive: false });   /* held: the finger pulls the number, the page stays put */
  document.addEventListener('dragstart', e => { const t = e.target, el = t && t.nodeType === 3 ? t.parentElement : t; if (scrub || (el && el.closest && el.closest(SCRUB_SEL))) e.preventDefault(); }, true);   /* a pull is never the browser's drag of the selected text (a focused number is selected whole) */
  function scrubEnd(e) {
    const s = scrub; if (!s || e.pointerId !== s.id) return; scrub = null; clearTimeout(s.hold); s.n.removeAttribute('data-g-armed');
    if (!s.on) return;
    s.n.removeAttribute('data-g-scrubbing'); s.n.style.removeProperty('--g-lift');
    scrubbedAt = Date.now();
    s.n.querySelectorAll('.g-reel').forEach(b => b._finish && b._finish());   /* a drum still turning is the plain number now: that is what is saved */
    if (s.n.matches('input')) { s.n.dispatchEvent(new Event('change', { bubbles: true })); const w = s.n.closest('[data-g-number]'); if (w) numSync(w); } else if (s.n.matches('[data-g-edit]')) editCommit(s.n); else fire(s.n, 'change', { value: scrubRead(s.n), was: s.t });
  }
  window.addEventListener('pointerup', scrubEnd); window.addEventListener('pointercancel', scrubEnd);

  /* date / time inputs open their picker on a click anywhere in the field */
  document.addEventListener('click', e => {
    const i = e.target; if (i.matches && i.matches('input[type="date"], input[type="time"], input[type="datetime-local"], input[type="month"]') && i.showPicker && !i.readOnly && !i.disabled) { try { i.showPicker(); } catch (x) {} }
  });

  /* colour field: swatch (native picker) + hex text input */
  function colorParts(n) { const w = n.closest && n.closest('[data-g-color]'); return w && { c: w.querySelector('input[type="color"]'), t: w.querySelector('input:not([type="color"])'), sw: w.querySelector('.g-color__swatch') }; }
  function colorNorm(v) { v = (v || '').trim(); if (v.charAt(0) !== '#') v = '#' + v; if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v.slice(1).replace(/./g, '$&$&'); return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : null; }
  function initColor(w) { const p = colorParts(w); if (p && p.c && p.t) { p.t.value = p.c.value.toUpperCase(); owns(p.sw, 'style').style.setProperty('--c', p.c.value); } }
  document.addEventListener('input', e => {
    const p = colorParts(e.target); if (!p || !p.c || !p.t) return;
    if (e.target === p.c) { p.t.value = p.c.value.toUpperCase(); p.sw.style.setProperty('--c', p.c.value); p.t.removeAttribute('aria-invalid'); fire(p.t, 'input'); }
    else if (e.target === p.t) { const v = colorNorm(p.t.value); if (v) { p.c.value = v; p.sw.style.setProperty('--c', v); p.t.removeAttribute('aria-invalid'); } else p.t.setAttribute('aria-invalid', 'true'); }
  });
  document.addEventListener('focusout', e => {
    const p = colorParts(e.target); if (!p || !p.c || e.target !== p.t) return;
    const v = colorNorm(p.t.value); p.t.value = (v || p.c.value).toUpperCase(); p.t.removeAttribute('aria-invalid'); p.sw.style.setProperty('--c', p.c.value);
  });
  /* in-place text: <span data-g-edit data-placeholder="Add a name"> inside any text. Enter or leaving saves, Esc brings back what it was, paste is plain text on one line,
     data-max limits the length, data-required refuses an empty text. A save fires "change" ({ value, was }) on the element; the native "input" fires as you type. */
  function initEdit(n) {
    if (n.getAttribute('data-g-edit') === 'dblclick') { mem(n, 'v', n.textContent); return; }   // text until a double click (or F2): a single click goes to whatever the text sits in (a tab, a link), at once
    owns(n, 'contenteditable', 'role', 'tabindex', 'spellcheck');
    n.setAttribute('contenteditable', 'plaintext-only' in document.createElement('i') || CSS.supports('-webkit-user-modify', 'read-write-plaintext-only') ? 'plaintext-only' : 'true');
    if (!n.hasAttribute('role')) n.setAttribute('role', 'textbox');
    if (!n.hasAttribute('tabindex')) n.tabIndex = 0;
    n.spellcheck = false; mem(n, 'v', n.textContent);
  }
  const editText = n => n.textContent.replace(/\s*\n\s*/g, ' ');
  /* data-g-edit="dblclick": not editable until a double click (or F2 on it / on the box it is the only text of); it is editable until it loses focus, then plain text again */
  function editStart(n) {
    if (n.isContentEditable) return;
    mem(n, 'v', n.textContent); owns(n, 'contenteditable', 'role', 'spellcheck');
    n.setAttribute('contenteditable', 'plaintext-only' in document.createElement('i') || CSS.supports('-webkit-user-modify', 'read-write-plaintext-only') ? 'plaintext-only' : 'true');
    n.setAttribute('role', 'textbox'); n.spellcheck = false; n.setAttribute('data-g-editing', ''); n.focus();
    const r = document.createRange(); r.selectNodeContents(n); const g = getSelection(); g.removeAllRanges(); g.addRange(r);
  }
  const editEnd = n => { if (n.getAttribute('data-g-edit') === 'dblclick') { n.removeAttribute('contenteditable'); n.removeAttribute('role'); n.removeAttribute('data-g-editing'); } };
  function editCommit(n) {
    n.querySelectorAll('.g-reel').forEach(b => b._finish && b._finish());   /* a number whose drum is still turning is read as the plain number */
    let v = editText(n).trim(); const was = mem(n, 'v');
    if (!v && n.hasAttribute('data-required')) v = was;
    if (n.textContent !== v) n.textContent = v;
    editEnd(n);
    if (v === was) return;
    mem(n, 'v', v); fire(n, 'change', { value: v, was });
    n.setAttribute('data-saved', ''); setTimeout(() => n.removeAttribute('data-saved'), 650);
  }
  on('dblclick', '[data-g-edit="dblclick"]', (e, n) => { e.preventDefault(); editStart(n); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'F2' || e.target.isContentEditable) return;
    const t = e.target.closest ? e.target.closest('[data-g-edit="dblclick"]') || e.target.querySelector('[data-g-edit="dblclick"]') : null;
    if (t) { e.preventDefault(); editStart(t); }
  });
  on('focusin', '[data-g-edit]', (e, n) => { mem(n, 'v', n.textContent); });
  on('focusout', '[data-g-edit]', (e, n) => editCommit(n));
  on('keydown', '[data-g-edit]', (e, n) => {
    if (!n.isContentEditable) return;
    if (e.key === 'Enter') { e.preventDefault(); n.blur(); editCommit(n); }   // (a window without focus sends no focusout: commit here too, it is idempotent)
    else if (e.key === 'Escape') { n.textContent = mem(n, 'v'); n.blur(); editEnd(n); }
  });
  on('paste', '[data-g-edit]', (e, n) => {
    e.preventDefault();
    const t = (e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' '), max = +n.getAttribute('data-max') || 0;
    const ins = max ? t.slice(0, Math.max(0, max - (n.textContent.length - (getSelection().toString().length)))) : t;
    let ok = false; try { ok = document.execCommand('insertText', false, ins); } catch (x) {}
    if (!ok) {   // execCommand is refused (iOS Safari on a plaintext-only box, an empty selection): put the text in by hand
      const g = getSelection(); let r = g.rangeCount && n.contains(g.getRangeAt(0).commonAncestorContainer) ? g.getRangeAt(0) : null;
      if (!r) { r = document.createRange(); r.selectNodeContents(n); r.collapse(false); }
      r.deleteContents(); const tn = document.createTextNode(ins); r.insertNode(tn); r.setStartAfter(tn); r.collapse(true); g.removeAllRanges(); g.addRange(r);
      n.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  on('input', '[data-g-edit]', (e, n) => {
    const max = +n.getAttribute('data-max') || 0;
    if (max && n.textContent.length > max) { n.textContent = n.textContent.slice(0, max); const r = document.createRange(); r.selectNodeContents(n); r.collapse(false); const g = getSelection(); g.removeAllRanges(); g.addRange(r); }
  });
  function initPassword(b) { owns(b, 'aria-pressed', 'aria-label'); aria(b, 'pressed', false); b.setAttribute('aria-label', b.getAttribute('aria-label') || 'Show password'); }
  on('click', '[data-g-password]', (e, b) => {
    const inp = b.parentNode.querySelector('input'); if (!inp) return;
    const show = inp.type === 'password'; inp.type = show ? 'text' : 'password';
    aria(b, 'pressed', show); b.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); inp.focus();
  });
  /* clear cross: <button class="g-input-end" data-icon="x" data-g-clear-input> next to the input; visible only while the field has a value */
  const clearInput = b => b.parentNode.querySelector('input, textarea');
  function clearSync(b) { const i = clearInput(b); b.hidden = !i || !i.value; }
  function initClearInput(b) { if (!b.hasAttribute('type')) owns(b, 'type').type = 'button'; if (!b.hasAttribute('aria-label')) owns(b, 'aria-label').setAttribute('aria-label', 'Clear'); clearSync(b); }
  on('input', '.g-input-wrap > :is(input, textarea)', (e, i) => { const b = i.parentNode.querySelector('[data-g-clear-input]'); if (b) clearSync(b); });
  on('change', '.g-input-wrap > :is(input, textarea)', (e, i) => { const b = i.parentNode.querySelector('[data-g-clear-input]'); if (b) clearSync(b); });
  /* a script that sets input.value does not fire `input`: the cross follows the property itself, so a field filled by code shows its cross at once */
  (function () {
    const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    if (!d || !d.set || d.set.__gClear) return;
    const set = function (v) { d.set.call(this, v); const w = this.parentNode; if (w && w.classList && w.classList.contains('g-input-wrap')) { const b = w.querySelector('[data-g-clear-input]'); if (b) clearSync(b); } };
    set.__gClear = true;
    Object.defineProperty(HTMLInputElement.prototype, 'value', { get: d.get, set, configurable: true, enumerable: d.enumerable });
  })();
  on('click', '[data-g-clear-input]', (e, b) => { const i = clearInput(b); if (!i) return; i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); i.focus(); clearSync(b); });
  /* reset of a form: <a data-g-reset href="…" data-keep="q,lang"> (or a <button>). Inactive while every visible field except those in data-keep is at its default.
     A click puts those fields back; data-keep stays (a search that the filters narrowed). href is the way without JS, and for a modified click (a new tab). */
  function resetKeep(a) { return new Set((a.getAttribute('data-keep') || '').split(/[\s,]+/).filter(Boolean)); }
  function resetDirty(f, keep) { return fieldsOf(f).some(e => e.type !== 'hidden' && !keep.has(e.name) && !atDefault(e)); }
  function toDefault(e) {
    const d = e.getAttribute('data-default');
    if (e.type === 'checkbox') e.checked = false;
    else if (e.type === 'radio') {
      const rs = fieldsOf(e.form).filter(r => r.type === 'radio' && r.name === e.name);
      rs.forEach(r => { r.checked = r === rs[0]; });
    } else if (e.tagName === 'SELECT' && e.multiple) [...e.options].forEach(o => { o.selected = false; });
    else if (e.tagName === 'SELECT') e.selectedIndex = d !== null ? Math.max(0, [...e.options].findIndex(o => o.value === d)) : 0;
    else e.value = d !== null ? d : '';
  }
  function resetSync(a) {
    const f = a.closest('form'); if (!f) return;
    const keep = resetKeep(a), dirty = resetDirty(f, keep);
    if (dirty) a.removeAttribute('aria-disabled'); else a.setAttribute('aria-disabled', 'true');
    if (mem(a, 'tab') === undefined) mem(a, 'tab', a.hasAttribute('tabindex') ? a.tabIndex : null);
    if (dirty) { const t = mem(a, 'tab'); if (t == null) a.removeAttribute('tabindex'); else a.tabIndex = t; } else a.tabIndex = -1;
    if (a.tagName !== 'A') return;
    const base = mem(a, 'href') || mem(a, 'href', a.getAttribute('href') || '');
    const u = new URL(base, location.href);
    keep.forEach(name => {
      const e = fieldsOf(f).find(x => x.name === name);
      if (e && !atDefault(e)) u.searchParams.set(name, e.value); else u.searchParams.delete(name);
    });
    const next = u.pathname + u.search + u.hash;
    if (a.getAttribute('href') !== next) a.setAttribute('href', next);
  }
  function initReset(a) { resetSync(a); }
  let resetQuiet = false;   /* while a reset puts the fields back: the kit's select paints, the address waits for the last field */
  on('input', 'form', (e, f) => $$('[data-g-reset]', f).forEach(resetSync));
  on('change', 'form', (e, f) => $$('[data-g-reset]', f).forEach(resetSync));
  on('click', '[data-g-reset]', (e, a) => {
    const f = a.closest('form'); if (f) resetSync(a);
    if (isDisabled(a)) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    if (!f) return;
    e.preventDefault(); e.stopPropagation();
    const keep = resetKeep(a); let last = null;
    resetQuiet = true;
    try {
      fieldsOf(f).forEach(el => { if (el.type === 'hidden' || keep.has(el.name) || atDefault(el)) return; toDefault(el); commit(el); last = el; });
    } finally { resetQuiet = false; }
    if (last) commit(last);
    resetSync(a);
  }, true);
  /* every text field of a .g-field gets the clear cross by default (shown only while it has a value). Opt out: data-g-no-clear on the input or any ancestor.
     Readonly / disabled fields have it too, but CSS hides it while the field is not writable (a script may lift readonly later). Left alone: fields that already have an end control (password, stepper, colour, own cross), and inputs outside a .g-field. */
  function initAutoClear(i) {
    if (i.closest('[data-g-no-clear], [role="listbox"], [role="menu"]')) return;
    let w = i.parentNode; if (!w || !w.classList) return;
    if (w.classList.contains('g-input-wrap')) { if (w.querySelector('.g-input-end, [data-g-clear-input], [data-g-number], [data-g-color]') || w.matches('[data-g-number], [data-g-color]')) return; }
    else if (w.classList.contains('g-field')) { const n = wrapper(document.createElement('span')); n.className = 'g-input-wrap'; w.insertBefore(n, i); n.appendChild(i); w = n; }
    else return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'g-input-end'; b.setAttribute('data-icon', 'x'); b.setAttribute('data-g-clear-input', ''); b.setAttribute('aria-label', 'Clear');
    i.after(part(b)); initClearInput(b);
  }
  /* the note of a search field (a count of results): the page just writes the number (note.textContent = 12) and it turns its digits like an odometer (Glass.morph).
     The field is not content for a watched page (Glass.morphSkip), so the note is watched here: the new text is taken back and morphed in */
  function initNote(n) {
    let shown = n.textContent;
    new MutationObserver(function () {
      if (n.querySelector('.g-reel, .g-morph-word, .g-morph-ghost')) return;   // glass-morph's own board, it is turning
      const now = n.textContent, prev = shown, m = global.Glass && global.Glass.morph;
      if (now === prev) return;
      shown = now;
      if (!prev || !now || !m || document.hidden) return;
      n.textContent = prev;
      m(n, now.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
      this.takeRecords();
    }).observe(n, { childList: true, characterData: true, subtree: true });
  }
  function initAnimRandom(w) { const max = +w.getAttribute('data-g-anim-random') || 800; [...w.children].forEach(c => { c.style.setProperty('--g-anim-delay', (Math.random() * max / 1000).toFixed(2) + 's'); }); }

  /* selector -> initialiser; each runs once per element (see mount) */
  const MOUNTS = [
    ['[data-g-fit]', initFit], ['input:not([type="number"]) ~ .g-input-note', initNote],
    ['dialog', initDialog],
    ['[data-g-file]', initFile], ['[data-g-number]', numSync],
    ['[data-g-edit]', initEdit], ['[data-g-color]', initColor], ['[data-g-password]', initPassword], ['[data-g-clear-input]', initClearInput], ['[data-g-reset]', initReset],
    ['.g-root input:not([type]), .g-root input:is([type="text"], [type="search"], [type="email"], [type="url"], [type="tel"])', initAutoClear], ['select[data-g-select]', initSelect],
    ['[data-g-menu]', initMenu], ['[data-g-peek]', initPeek], ['nav[data-g-overflow]:not([data-g-overflow="off"]), .g-root nav:not([data-g-pager], [data-g-overflow], :has(> ul[data-g-nav-auto]))', navOverflow], ['[role="tablist"]', initTabs], ['input[type="range"]', initSlider],
    ['table[data-g-selectable]', initTable], ['table', initSort], ['[data-g-more]', initMore], ['[data-g-pager]', pagerRender],
    ['[data-g-anim-loop]', initAnimLoop], ['[data-g-anim-random]', initAnimRandom], ['[data-g-clamp]', initClamp], ['[data-g-ruler]', n => ruler(n)], ['[data-ruler]', rulerOf], ['time:not([data-g-span])', initAge]
  ];
  if (!(window.CSS && CSS.supports && CSS.supports('width', 'attr(x type(<length>))'))) MOUNTS.push(['[role="progressbar"][aria-valuenow]', initRing]);
  /* a browser that does not know a selector of the list (:has, :is, :popover-open in Safari 16, Huawei Browser) throws SyntaxError from closest()/querySelectorAll; it skips that mount instead of breaking all of them */
  for (let i = MOUNTS.length; i--;) { try { document.createDocumentFragment().querySelector(MOUNTS[i][0]); } catch (err) { MOUNTS.splice(i, 1); } }
  /* The "?" marker (data-hint) by default on every element whose title becomes a tooltip, so the tooltip can be found. Left out where a marker
     would only get in the way: icon-only controls (their title is their name), navigation, tabs, menus, summaries, abbreviations, inline text,
     void / replaced elements (no ::before), and anything with data-no-hint or inside an element that has it. */
  function hintable(t) {
    if (t.hasAttribute('data-hint') || t.closest('[data-no-hint]') || !t.closest('.g-root')) return false;
    if (/^(ABBR|IFRAME|IMG|INPUT|TEXTAREA|SELECT|SVG|BR|HR)$/i.test(t.tagName) || t.closest('svg, nav, [role="tablist"], [role="menu"], [role="menuitem"], [role="tab"], summary')) return false;
    if (t.tagName === 'BUTTON' && [...t.textContent.trim()].length <= 3) return false;   /* a round / square button with one glyph (a mark, a symbol): the marker would not fit in it */
    return !!t.textContent.trim() || t.classList.contains('g-input-wrap');
  }
  function boxed(t) { const d = getComputedStyle(t).display; return d !== 'inline' && d !== 'contents' && d !== 'none'; }
  function markHint(t) { if (hintable(t) && boxed(t)) t.setAttribute('data-hint', ''); }
  /* all the display values are read first and the markers written after, so the page is styled once, not once per marker */
  function hints(root) { $$('[title], [data-g-tip]', root).filter(hintable).filter(boxed).forEach(t => { t.setAttribute('data-hint', ''); }); }
  function tail(root) {   // cosmetic / a11y extras, never needed for first paint
    hints(root);
    $$('svg:not([role]):not([aria-label]):not([aria-labelledby]):not([aria-hidden])', root).forEach(s => { if (!s.querySelector('title')) s.setAttribute('aria-hidden', 'true'); });
    $$('[data-g-nav-auto]', root).forEach(u => { if (mem(u, 'nav')) mem(u, 'nav').refresh(); else navAuto(u); });
  }
  function init(root) {   // synchronous: Glass.init(root) for markup added later
    MOUNTS.forEach(m => { mount(m[0], m[1], root); });
    $$('[role="tablist"][data-g-ready]', root).forEach(l => { if (tabsOf(l).some(t => !mem(t, 'panel') || !mem(t, 'panel').isConnected)) initTabs(l); });   // tabs added or replaced later: initTabs is idempotent, it maps the new ones to their panels
    $$('table[data-g-selectable]', root).forEach(initTable);   // rows added later
    tail(root);
  }
  /* Passive start: nothing runs while the page loads. After first paint the mounts run one by one in idle time;
     if the user touches a component before that, it (and its ancestors) is mounted right then. */
  const idle = window.requestIdleCallback || (f => { setTimeout(() => { f(); }, 1); });
  let allMounts = '';/* one selector for every mount: most events hit nothing and cost a single closest() */
  function mount1(n, m) { if (once(n, m[0])) m[1](n); }
  function lazy(e) {
    const t = e.target; if (!t.closest) return;
    if (!allMounts) allMounts = MOUNTS.map(m => m[0]).join(',');
    for (let n = t.closest(allMounts); n; n = n.parentElement && n.parentElement.closest(allMounts))
      MOUNTS.forEach(m => { if (n.matches(m[0])) mount1(n, m); });
  }
  /* .g-list rows that are added (or revealed with "Show more") after load slide in one after another; the rows already on the page do not move.
     The observer only marks them (data-g-new, --g-i = place in this batch); the animation itself is CSS.
     Put data-g-no-enter on a container to switch this off inside it and mark the rows yourself. */
  function newRows() {
    if (!window.MutationObserver || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const done = e => { e.target.removeAttribute('data-g-new'); };
    /* a tab that is not shown draws nothing: its new rows do not come in (they would when it is shown again), and the ones coming in are put in place */
    document.addEventListener('visibilitychange', () => { if (document.hidden && document.getAnimations) document.getAnimations().forEach(a => { if (a.animationName === 'g-slide-in') a.finish(); }); });
    new MutationObserver(recs => {
      if (document.hidden) return;
      const n = new Map();
      function mark(li) {
        if (li.closest('[data-g-no-enter], [data-g-morph]')) return;   /* a container that plays its own entrance (e.g. only the rows that really changed; a box glass-morph.js watches) */
        const l = li.parentNode, i = n.get(l) || 0; n.set(l, i + 1);
        li.style.setProperty('--g-i', i); li.setAttribute('data-g-new', ''); li.addEventListener('animationend', done, { once: true });
      }
      recs.forEach(r => {
        if (r.type === 'attributes') { if (r.oldValue !== null && !r.target.hidden && r.target.matches('.g-list > li')) mark(r.target); return; }
        [...r.addedNodes].forEach(x => {
          if (x.nodeType !== 1) return;
          if (x.matches('.g-list > li')) mark(x); else $$('.g-list > li', x).forEach(mark);
        });
      });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });
  }
  /* a [data-g-fit] that is added to the page later is set up at once (a result written by a script needs no Glass.init); one in a box that
     glass-morph.js watches is measured by that box's update, in the one layout of its reads */
  const morphed = n => { const m = global.Glass && global.Glass.morph; return !!(m && m.watching && m.watching(n)); };
  function fitLate() {
    if (!window.MutationObserver) return;
    const one = n => { if (!morphed(n)) mount1(n, ['[data-g-fit]', initFit]); };
    new MutationObserver(recs => recs.forEach(r => [...r.addedNodes].forEach(x => {
      if (x.nodeType !== 1) return;
      if (x.matches('[data-g-fit]')) one(x);
      if (x.firstElementChild) $$('[data-g-fit]', x).forEach(one);
    }))).observe(document.documentElement, { childList: true, subtree: true });
  }
  /* A short list in columns: no more of them than keep two rows in each (1-2 rows: 1 column, 3-4: 2 ... 11-12: 6), as data-g-cap; from 13 rows on as many as fit, no attribute.
     Counted by the rows that are shown, a hidden one is the last (the rules of the stylesheet that do it without a script: the 3rd, 5th ... 13th row is there and is shown).
     Safari only: there those rules make every row that comes or goes slow, so they are turned off once the lists are counted (the page is styled once more for it, which
     no other browser needs). A stylesheet of another origin cannot be read: its rules stay on and say the same */
  const COLS = '.g-list:not([data-grid]), [data-columns]';
  const cap = l => {
    let n = 7; for (; n > 1; n--) { const r = l.children[2 * n - 2]; if (r && !r.hidden) break; }
    if (n > 6) l.removeAttribute('data-g-cap'); else if (l.getAttribute('data-g-cap') !== String(n)) l.setAttribute('data-g-cap', n);
  };
  let caps = root => {};
  function listCaps() {
    if (!window.MutationObserver || !window.CSS || !CSS.supports('font', '-apple-system-body')) return;
    caps = root => { const up = root.closest && root.closest(COLS); if (up) cap(up); $$(COLS, root).forEach(cap); };
    const off = () => { for (const s of document.styleSheets) try { for (const r of s.cssRules) if (r.media && /^\(min-width:\s*0?\.13px\)$/.test(r.media.mediaText)) r.media.mediaText = 'not all'; } catch (e) { /* another origin */ } };
    new MutationObserver(recs => {
      const ls = new Set();
      recs.forEach(r => {
        const l = r.type === 'attributes' ? r.target.parentElement : r.target; if (l && l.matches && l.matches(COLS)) ls.add(l);
        r.addedNodes.forEach(n => { if (n.nodeType !== 1) return; if (n.matches(COLS)) ls.add(n); if (n.firstElementChild) $$(COLS, n).forEach(x => ls.add(x)); });
      });
      ls.forEach(cap);
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    caps(document); off();
    if (document.readyState !== 'complete') addEventListener('load', off, { once: true });   /* a stylesheet that came later */
  }
  /* Table columns fit their box (every table of a .g-root; data-no-fit, data-wrap and data-scroll-body leave it alone). A table that fits shows its columns as the browser sizes them.
     One that is wider than its box is cut the fair way (one that fits keeps the proportions of its columns): a column that needs less than its equal share keeps all of its width (an address, a count, a flag),
     the room that is left is shared between the wide columns (a URL, a title) in proportion to the width they ask for, and what does not fit ends with an ellipsis.
     It is a <colgroup> with percentages and table-layout: fixed, so it follows the box; it is made again when the box is resized, rows come or go, the fonts load. */
  const FIT_T = '.g-root table:not([data-scroll-body]):not([data-no-fit]):not([data-wrap])';
  function tableFit(t, room) {   /* room: the width of its box, when it is known without a layout */
    if (!t.isConnected || !t.parentElement || !t.tBodies[0] || t.closest('[data-no-fit], [data-wrap]')) return;
    /* the cells of a row that the table lays out: not the ghosts of cells that go (glass-morph puts them in the row, out of the flow, while they fade) */
    const cells = r => [...r.cells].filter(c => !c.classList.contains('g-morph-ghost'));
    const row = [...t.tBodies[0].rows].find(r => !r.hidden && cells(r).length > 1 && !cells(r).some(c => c.colSpan > 1)); if (!row) return;
    /* the room is read while the last fit still holds the table: its columns take what the box has and ask for nothing (an update has dropped the inline style) */
    const old = t.querySelector(':scope > colgroup[data-g-fit]'); if (old && t.style.tableLayout !== 'fixed') t.style.tableLayout = 'fixed';
    let avail = room; if (avail === undefined) { const cs = getComputedStyle(t.parentElement); avail = t.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); }
    if (old) old.remove();
    t.style.tableLayout = '';
    if (avail <= 0) { t.removeAttribute('data-g-cols'); return; }
    if (!t.hasAttribute('data-g-cols')) owns(t, 'data-g-cols').setAttribute('data-g-cols', '');
    t.setAttribute('data-g-fit-measure', '');   /* CSS: as wide as the content asks, no cell is cut (not glass-morph's data-g-measure: the same name on <main> invalidated every cell under it) */
    const w = cells(row).map(c => c.getBoundingClientRect().width);
    t.removeAttribute('data-g-fit-measure');
    const need = w.reduce((a, b) => a + b, 0), out = w.slice();   /* it fits: the columns keep their proportions and share the spare room (no equal split by a wide colspan header) */
    let free = avail, rest = need <= avail + 1 ? [] : w.map((_, i) => i);
    for (; rest.length;) {
      const share = free / rest.length, small = rest.filter(i => w[i] <= share);
      if (!small.length) break;
      small.forEach(i => { out[i] = w[i]; free -= w[i]; }); rest = rest.filter(i => !small.includes(i));
      if (!rest.length) break;
    }
    const sum = rest.reduce((a, i) => a + w[i], 0); if (sum) rest.forEach(i => { out[i] = Math.max(free * w[i] / sum, 40); });
    const cg = part(document.createElement('colgroup')); cg.setAttribute('data-g-fit', '');   /* the kit's part: a watched page does not bring it in */
    const tot = out.reduce((a, b) => a + b, 0);
    out.forEach(x => { const c = document.createElement('col'); c.style.width = (x / tot * 100).toFixed(3) + '%'; cg.appendChild(c); });
    t.insertBefore(cg, t.firstChild); t.style.tableLayout = 'fixed';
  }
  /* a table that glass-morph has just fitted in an update: what changed in it so far is in that fit, the frame after it need not fit it again (4000 rows: ~230 ms of layout) */
  let fitted = t => {}, quiet = (n, fn) => fn(), roomOf = t => undefined;
  function fitTables() {
    const todo = new Set(); let raf = 0; const watchers = new WeakMap();
    /* box -> the width of its content and the height of its table, as the ResizeObserver told them last; fits: the tables fitted for the frame that is about to be laid out */
    const sizes = new WeakMap(), fits = new Set();
    fitted = t => {
      todo.delete(t); const mo = watchers.get(t); if (mo) mo.takeRecords();
      if (fits.has(t)) return;
      fits.add(t);   /* after that frame its height is the one it was fitted at (the box, whose height is animated, may not have told of it) */
      requestAnimationFrame(() => setTimeout(() => { fits.delete(t); const s = sizes.get(t.parentElement); if (s) s[1] = t.offsetHeight; }));
    };
    roomOf = t => { const s = sizes.get(t.parentElement); return s && s[0] > 0 ? s[0] : undefined; };
    /* fn changes the content of a table in a way that cannot change its columns (a number that has turned goes back to the plain text of the same width): no fit for it.
       What was waiting in the observer before fn is not fn's: it still brings the fit */
    quiet = (n, fn) => {
      const t = n.closest && n.closest('table'), mo = t && watchers.get(t);
      if (!mo) return fn();
      if (mo.takeRecords().length) later(t);
      fn(); mo.takeRecords();
    };
    const later = t => { todo.add(t); if (!raf) raf = requestAnimationFrame(() => { raf = 0; const l = [...todo]; todo.clear(); l.forEach(t => { tableFit(t); fits.add(t); }); setTimeout(() => l.forEach(t => fits.delete(t))); }); };
    /* its box took another width: a new fit. Another height of the table (rows were hidden or shown) too, unless the table was fitted for this very frame;
       not another height of the box alone (glass-morph.js animates it: a fit in every frame) */
    const ro = window.ResizeObserver ? new ResizeObserver(es => es.forEach(e => {
      const t = e.target.querySelector(':scope > table'); if (!t) return;
      const was = sizes.get(e.target), now = [e.contentRect.width, t.offsetHeight]; sizes.set(e.target, now);
      if (!was || Math.abs(was[0] - now[0]) > .5 || (was[1] !== now[1] && !fits.has(t))) later(t);
    })) : null;
    const seen = new WeakSet();
    const one = t => {
      if (!t.matches(FIT_T)) return;
      if (!seen.has(t)) {
        seen.add(t);
        if (ro) ro.observe(t.parentElement);
        if (window.MutationObserver) { const mo = new MutationObserver(recs => { if (recs.some(r => ![...r.addedNodes, ...r.removedNodes].every(n => n.nodeName === 'COLGROUP'))) later(t); }); mo.observe(t, { childList: true, subtree: true, characterData: true }); watchers.set(t, mo); }
      }
      later(t);
    };
    $$('table').forEach(one);
    if (window.MutationObserver) new MutationObserver(recs => recs.forEach(r => [...r.addedNodes].forEach(x => {
      if (x.nodeType !== 1) return;
      if (x.nodeName === 'TABLE') one(x); else if (x.firstElementChild) $$('table', x).forEach(one);
    }))).observe(document.documentElement, { childList: true, subtree: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { $$('table').forEach(one); });
  }
  /* <body class="g-root"> with a fixed shell in it (.g-shell--tools, .g-shell[data-fixed]) is one screen tall: the CSS names it by data-g-fixed, and this puts the attribute on.
     Not a :has() on <body> in the CSS: that restyles every element of the page on each change in it (4000 table rows: 520 ms of style per refresh, 25 ms without). A body that has the attribute from the server keeps it. */
  function fixedFrame() {
    const SHELL = '.g-shell--tools, .g-shell[data-fixed]', body = document.body;
    if (!body || !body.classList.contains('g-root')) return;
    let auto = false;
    const check = () => {
      const has = !!body.querySelector(SHELL);
      if (has && !body.hasAttribute('data-g-fixed')) { body.setAttribute('data-g-fixed', ''); auto = true; }
      else if (!has && auto) { body.removeAttribute('data-g-fixed'); auto = false; }
    };
    const shell = n => n.nodeType === 1 && (n.matches(SHELL) || (!!n.firstElementChild && !!n.querySelector(SHELL)));
    check();
    if (window.MutationObserver) new MutationObserver(recs => {
      if (recs.some(r => r.type === 'attributes' ? r.target.matches('.g-shell') : [...r.addedNodes, ...(auto ? r.removedNodes : [])].some(shell))) check();
    }).observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-fixed'] });
  }
  /* A tools panel the visitor can drag: --g-shell-w / --g-shell-head on <html> (remembered per path as g-shell-side:…).
     Too narrow → stacks (html[data-g-stack]); stacked, the seam shrinks height, pulled taller than it is → sidebar. A page that already has .g-shell--stack is left as it is. */
  const SHELL_FLOOR = 220, SHELL_HEAD_MIN = 72;
  const shellKey = () => 'g-shell-side:' + location.pathname;
  function shellStored() {
    try {
      const v = JSON.parse(localStorage.getItem(shellKey()) || 'null');
      if (!v || typeof v !== 'object') return null;
      const w = +v.w, h = +v.h;
      return { w: w >= 100 && w <= 2000 ? Math.round(w) : 0, stack: !!v.stack, h: h >= SHELL_HEAD_MIN && h <= 2000 ? Math.round(h) : 0 };
    } catch (e) { return null; }
  }
  function shellApply(v) {
    const r = document.documentElement;
    if (v && v.stack) r.setAttribute('data-g-stack', ''); else r.removeAttribute('data-g-stack');
    if (v && v.w) r.style.setProperty('--g-shell-w', v.w + 'px'); else r.style.removeProperty('--g-shell-w');
    if (v && v.stack && v.h) r.style.setProperty('--g-shell-head', v.h + 'px'); else r.style.removeProperty('--g-shell-head');
  }
  function shellSave(v) {
    try {
      if (!v || (!v.w && !v.stack)) localStorage.removeItem(shellKey());
      else localStorage.setItem(shellKey(), JSON.stringify(v.stack ? { w: v.w || 0, stack: 1, ...(v.h ? { h: v.h } : {}) } : { w: v.w }));
    } catch (e) {}
  }
  shellApply(shellStored());
  addEventListener('g:reset', () => { try { Object.keys(localStorage).filter(k => k.indexOf('g-shell-side:') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) {} shellApply(null); });
  document.addEventListener('g:navigate', () => shellApply(shellStored()));
  function shellResize() {
    const SEL = '.g-shell--tools, .g-shell[data-fixed]';
    const narrow = window.matchMedia ? matchMedia('(max-width: 900px)') : { matches: false };
    function one(shell) {
      if (!shell.matches(SEL) || shell.classList.contains('g-shell--stack')) return;
      const kids = [...shell.children].filter(n => n.nodeType === 1);
      if (!kids.length || kids[0].tagName !== 'ASIDE' || !once(shell, 'resize')) return;
      const h = part(attrs(el('div', 'g-shell-resize'), { role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Panel size' }));
      shell.appendChild(h);
      let drag = null;
      h.addEventListener('pointerdown', e => {
        if (e.button || narrow.matches) return;
        const min = parseFloat(getComputedStyle(shell).getPropertyValue('--g-shell-min')) || 0;
        const floor = Math.max(SHELL_FLOOR, min);
        const cur = shellStored() || {};
        const aside = shell.querySelector(':scope > aside');
        const stacked = document.documentElement.hasAttribute('data-g-stack');
        const head = stacked ? (cur.h || Math.round(aside.getBoundingClientRect().height)) : (cur.h || 0);
        drag = { id: e.pointerId, floor, max: Math.max(floor, shell.clientWidth - 240), last: cur.w || Math.round(aside.getBoundingClientRect().width) || 300, head, cap: stacked ? Math.round(aside.getBoundingClientRect().height) : 0, x: e.clientX, y: e.clientY, moved: false, axis: stacked ? '' : 'x' };
        h.setAttribute('data-g-on', '');
        document.documentElement.setAttribute('data-g-resize', stacked ? 'y' : 'x');
        try { h.setPointerCapture(e.pointerId); } catch (err) {}
        e.preventDefault();
      });
      h.addEventListener('pointermove', e => {
        if (!drag || e.pointerId !== drag.id) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
        drag.moved = true;
        if (!drag.axis) drag.axis = Math.abs(e.clientX - drag.x) >= Math.abs(e.clientY - drag.y) ? 'x' : 'y';
        document.documentElement.setAttribute('data-g-resize', drag.axis);
        const box = shell.getBoundingClientRect();
        if (drag.axis === 'y') {
          const head = Math.max(SHELL_HEAD_MIN, Math.round(e.clientY - box.top));
          if (head > drag.cap) shellApply({ w: drag.last });
          else { drag.head = head; shellApply({ w: drag.last, stack: 1, h: drag.head }); }
          return;
        }
        const x = e.clientX - box.left;
        if (x < drag.floor) shellApply({ w: drag.last, stack: 1, h: drag.head });
        else { drag.last = Math.min(drag.max, Math.max(drag.floor, Math.round(x))); shellApply({ w: drag.last }); }
      });
      const end = e => {
        if (!drag || (e && e.pointerId !== drag.id)) return;
        const was = drag;
        drag = null;
        h.removeAttribute('data-g-on');
        document.documentElement.removeAttribute('data-g-resize');
        const stacked = document.documentElement.hasAttribute('data-g-stack');
        if (!was.moved && stacked) {
          const w = was.last || 300;
          shellApply({ w }); shellSave({ w });
          return;
        }
        shellSave(stacked ? { w: was.last, stack: 1, h: was.head } : { w: was.last });
      };
      h.addEventListener('pointerup', end);
      h.addEventListener('pointercancel', end);
      h.addEventListener('dblclick', () => { shellSave(null); shellApply(null); });
    }
    $$(SEL).forEach(one);
    if (window.MutationObserver) new MutationObserver(recs => recs.forEach(r => [...r.addedNodes].forEach(n => {
      if (n.nodeType !== 1) return;
      if (n.matches && n.matches(SEL)) one(n);
      else if (n.querySelector) $$(SEL, n).forEach(one);
    }))).observe(document.documentElement, { childList: true, subtree: true });
  }
  function start() {
    addressForms();   /* first: its snapshot of <main> is the markup as it came, before anything here builds its parts */
    listCaps(); fixedFrame(); shellResize(); fitLate(); newRows(); busyForms(); fitTables();
    hints(document);   // the "?" markers take room in their elements: add them before the first paint, so nothing shifts when they would appear later
    ['pointerover', 'pointerdown', 'keydown', 'focusin', 'click'].forEach(t => { document.addEventListener(t, lazy, true); });
    requestAnimationFrame(() => {
      let i = 0;
      (function step(dl) {
        while (i < MOUNTS.length) { mount(MOUNTS[i][0], MOUNTS[i][1]); i++; if (dl && dl.timeRemaining && dl.timeRemaining() < 3) break; }
        if (i < MOUNTS.length) idle(step, { timeout: 500 }); else idle(() => { tail(); }, { timeout: 1000 });
      })();
    });
  }
  /* Glass.setProgress(el, 0..100): a <progress> gets its value; any other element (a role=progressbar ring) gets the --value variable and the progressbar role */
  function setProgress(p, v) {
    v = Math.max(0, Math.min(100, +v));
    if (p.tagName === 'PROGRESS') { p.max = 100; p.value = v; return; }
    p.style.setProperty('--value', v);
    p.setAttribute('role', 'progressbar'); p.setAttribute('aria-valuemin', '0'); p.setAttribute('aria-valuemax', '100'); p.setAttribute('aria-valuenow', v);
  }
  function validate(field) { // sets aria-invalid on the control of a .g-field from its validity (true = red, false = green)
    const c = field.querySelector('input,textarea,select'); if (!c) return true;
    const bad = !c.validity.valid; c.setAttribute('aria-invalid', bad ? 'true' : 'false');   /* validity, not checkValidity(): that fires invalid, which the kit handles (below) */
    const m = field.querySelector('small[role="alert"]'); if (m && bad && c.validationMessage && !m.hasAttribute('data-custom')) m.textContent = c.validationMessage;
    return !bad;
  }

  /* Field checks, built in (a text <input>/<textarea> inside a .g-field):
       pattern="…" data-error="Message"   checked on every keystroke and when the field is left; wrong -> red control and the message in red under it
       required [data-error-required="…"]  an empty field is not an error until it is left (or the form is submitted); then "Fill in the field" (or the text) appears
                                          under it, and goes as soon as typing starts
     The message replaces the hint (a <small role="alert"> is added to the field when it has none). The browser's own bubble is not shown. */
  // No :is() / :not(list) here: these go to matches() and closest(), and a browser before Chrome 88 (Yandex Browser 20.85, Android 10-11 WebViews) throws
  // SyntaxError on a selector it cannot parse, which stopped the whole handler (Sentry JAVASCRIPT-VM/VK/VN, 14-15.12.2026)
  const CHK = ['input', 'textarea'].flatMap(t => ['[pattern]', '[data-g-validate]', '[required]'].map(a => `.g-root ${t}${a}:not([type="checkbox"]):not([type="radio"]):not([type="file"]):not([type="hidden"])`)).join(',');
  function chkMsg(c) {
    const f = c.closest('.g-field'); if (!f) return null;
    let m = f.querySelector(':scope > small[role="alert"]');
    if (!m) { m = document.createElement('small'); m.setAttribute('role', 'alert'); f.appendChild(m); }
    return m;
  }
  function fieldCheck(c, strict) { // strict: an empty required field counts as an error (it was left, or the form was submitted)
    const m = chkMsg(c); if (!m) return;
    const bad = t => { c.setAttribute('aria-invalid', 'true'); m.setAttribute('data-custom', ''); m.textContent = t; };
    if (!c.value) { if (strict && c.required) bad(c.getAttribute('data-error-required') || 'Fill in the field'); else c.removeAttribute('aria-invalid'); return; }
    if (c.hasAttribute('pattern') || c.hasAttribute('data-g-validate')) {
      if (!c.validity.valid) bad(c.getAttribute('data-error') || c.title || c.validationMessage); else c.setAttribute('aria-invalid', 'false');   /* not checkValidity(): it fires invalid again, and the invalid handler below calls this - Safari ran out of stack (RangeError), Chrome cut it after ~40 */
    } else c.removeAttribute('aria-invalid');
  }
  document.addEventListener('focusout', e => { const c = e.target; if (c.matches && c.matches(CHK)) fieldCheck(c, true); });
  document.addEventListener('input', e => { const c = e.target; if (c.matches && c.matches(CHK)) fieldCheck(c, false); });
  let invalidTimer;
  document.addEventListener('invalid', e => { // form submit with a wrong field: our message instead of the browser bubble, focus on the first one
    const c = e.target; if (!c.matches || !c.matches(CHK)) return;
    e.preventDefault(); fieldCheck(c, true);
    clearTimeout(invalidTimer); invalidTimer = setTimeout(() => { const f = c.form && c.form.querySelector('[aria-invalid="true"]'); if (f) f.focus(); }, 0);
  }, true);

  function fileProgress(sel, file, pct) { const w = typeof sel === 'string' ? document.querySelector(sel) : sel; if (w && mem(w, 'f')) mem(w, 'f').progress(file, pct); }

  /* ---------- Ruler: a section index inside a scrolling box ----------
   <div style="overflow:auto"> … <h3 data-ruler="Food">…</h3> … </div>  -> the [data-ruler] elements alone switch it on for their nearest scrolling ancestor (data-g-ruler on a box asks for it explicitly): a hairline + name per [data-ruler] element, as tall as the section's share of the scroll height (re-read when the box or its content changes)
   Glass.ruler(box, [{ label, from, to, title? (the spoken name), weight? (the share of the ruler's height; by default the section's length, a root of it makes a few huge sections not crowd out the small ones) }, …])  -> the sections given by hand, from / to in px of the scrollable height (for virtual lists, where the sections are not in the DOM); Glass.ruler(box) returns the ruler
   A click on the name scrolls to the start of the section (reduced motion: is there at once), a click lower to the same share of it (data-ruler-offset="n": px kept above the target, default half a gap). Fires `g:ruler` on the box with { index, id }.
   Every mark is a link to its section: <a href="#id">, the id being the element's own (an element without one gets one made of the name; sections given by hand take { id } or one made of the label). A click puts it into the address (a new history entry), and an address with #id opens that section when the page loads and on back / forward. */
  function slug(t) { return String(t).trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'section'; }
  function freeId(base, taken) { let id = base, n = 2; while (taken(id)) id = base + '-' + n++; return id; }
  function ruler(box, list) {
    box.setAttribute('data-g-ruler', box.getAttribute('data-g-ruler') || '');
    let r = mem(box, 'ruler');
    if (!r) r = mem(box, 'ruler', makeRuler(box));
    if (list) r.set(list);
    return r;
  }
  function makeRuler(box) {
    const root = el('div', 'g-ruler'), track = el('div', 'g-ruler__track');
    // the box is an element that scrolls, or the page itself (nothing scrolls inside the page): then the ruler is fixed at the right edge of the window, under a fixed or sticky bar
    const page = box === document.scrollingElement || box === document.documentElement || box === document.body;
    const sTop = () => page ? scrollY : box.scrollTop, sHeight = () => page ? document.documentElement.scrollHeight : box.scrollHeight, cHeight = () => page ? innerHeight : box.clientHeight;
    let lead = 0;   // where the top of the view is, in px from the top of the ruler's track: the content lands there after a jump
    let list = [], manual = false, segs = [], h = 1, gap = 16, timer = 0, now = -1, shown = [], eff = [];
    attrs(root, { role: 'navigation', 'aria-label': box.getAttribute('aria-label') || 'Sections' });
    root.appendChild(track);
    root.setAttribute('data-g-part', '');   // the kit's own part: a morph of the box (a refresh) leaves it where it stands, not in the content it compares
    if (page) { root.classList.add('g-ruler--page'); document.body.appendChild(root); } else box.insertBefore(root, box.firstChild);
    function anchors() {   // the sections written in the markup
      const top = page ? -scrollY : box.getBoundingClientRect().top - box.scrollTop, all = $$('[data-ruler]', page ? document : box).filter(a => a.getClientRects().length && !a.closest('[inert], [hidden]'));   // a section that is not shown (a hidden tab, an inert panel of the tab scroll) has no mark
      return all.map((a, i) => {
        const y = a.getBoundingClientRect().top - top, next = all[i + 1];
        return { label: a.getAttribute('data-ruler') || (a.hasAttribute('data-ruler-auto') ? '' : a.id) || a.textContent.trim() || a.id, id: a.id, el: a, from: y, to: next ? next.getBoundingClientRect().top - top : sHeight() };
      });
    }
    function relabel(n, label) {   // a mark that keeps its place takes its new name through Glass.morph: a number in it turns like an odometer (a new mark has no text yet: it is set at once)
      if (n.textContent === label) return;
      const m = global.Glass && global.Glass.morph;
      if (n.textContent && m && !document.hidden) m(n, label.replace(/&/g, '&amp;').replace(/</g, '&lt;')); else n.textContent = label;
    }
    function build() {
      if (!manual) {
        const next = anchors();
        if (next.length === list.length && next.every((s, i) => s.label === list[i].label)) { list = next; place(); openByHash(); return; }   // same names: only the places moved, the marks stay (no redraw)
        if (segs.length === next.length && next.every((s, i) => s.id && s.id === list[i].id)) {   // the same sections with other names (a count went up): the marks take the new names in place, and glide
          list = next; segs.forEach((n, i) => { relabel(n, list[i].label); n.setAttribute('aria-label', list[i].label); }); place(); openByHash(); return;
        }
        list = next;
        list.forEach(s => { if (!s.id) { s.id = s.el.id = freeId(slug(s.label), n => document.getElementById(n)); s.el.setAttribute('data-ruler-auto', ''); } });   // an element without an id gets one: it is the section's link (#id)
      } else {
        const used = {}; list.forEach(s => { if (s.id) used[s.id] = 1; });
        list.forEach(s => { if (!s.id) s.id = freeId(slug(s.label), n => used[n]); used[s.id] = 1; });
      }
      // marks of sections that stay are the same elements (they glide to their new place), a new one fades in, one that is gone fades out
      const had = new Map(segs.map(n => [n.getAttribute('href'), n])), fresh = [];
      now = -1; segs = list.map((s, i) => {
        const href = '#' + encodeURIComponent(s.id); let n = had.get(href);
        if (n) had.delete(href); else { n = el('a', 'g-ruler__seg g-ruler__seg--new'); n.href = href; fresh.push(n); }
        relabel(n, s.label);
        n.setAttribute('aria-label', s.title || s.label); n.setAttribute('data-i', i); track.appendChild(n); return n;
      });
      had.forEach(n => { n.classList.add('g-ruler__seg--new'); n.style.pointerEvents = 'none'; n.removeAttribute('href'); n.removeAttribute('data-i'); setTimeout(() => n.remove(), 600); });
      place();
      if (fresh.length) { void track.offsetWidth; fresh.forEach(n => n.classList.remove('g-ruler__seg--new')); }   // a reflow in between: the fade starts from the hidden state
      openByHash();   // a no-op until the address names one of these marks
    }
    const maxW = parseFloat(getComputedStyle(box).getPropertyValue('--g-ruler-w')) || 96;   // the width in the stylesheet is the widest the ruler gets
    function fitWidth() {   // as wide as the longest name, but not over the width of the stylesheet
      const w = textWidth(segs.filter(n => !n.hidden));
      const fit = w ? Math.min(maxW, Math.ceil(w) + 1) : maxW;
      if (parseFloat(box.style.getPropertyValue('--g-ruler-w')) !== fit) box.style.setProperty('--g-ruler-w', fit + 'px');
    }
    function place() {
      if (!root.isConnected) (page ? document.body : box).insertBefore(root, page ? null : box.firstChild);   // the box's markup was written again (a refresh replaces its content): the ruler goes back in, its marks stay
      fitWidth();
      const cs = getComputedStyle(box), t = getComputedStyle(track);
      gap = parseFloat(t.marginRight) || 0;
      if (page) {
        const bar = [...document.body.children].find(n => /^(NAV|HEADER)$/.test(n.tagName) && /fixed|sticky/.test(getComputedStyle(n).position)), top = (bar ? bar.getBoundingClientRect().bottom : 0) + gap;
        h = Math.max(1, innerHeight - top - gap); lead = top;
        root.style.setProperty('--g-ruler-top', top + 'px');
        root.style.setProperty('--g-ruler-h', h + 'px');
      } else {
        h = Math.max(1, box.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0)); lead = gap / 2;   // a sticky item stops at the box's padding, so the track runs exactly along the content, from its top padding edge to the bottom one
        root.style.setProperty('--g-ruler-h', h + 'px');
        root.style.setProperty('--g-ruler-x', (box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(t.width) || 0) - gap) + 'px');
        if (/flex|grid/.test(cs.display)) { root.style.marginRight = '-' + (parseFloat(cs.columnGap) || 0) + 'px'; root.style.marginBottom = '-' + (parseFloat(cs.rowGap) || 0) + 'px'; }
      }
      const total = sHeight() || 1;
      // each mark is as tall as its section's share, but never under one text line plus a gap (24 px): the short ones take it and the long ones give up the same amount.
      // When even that does not fit (hundreds of sections), only the marks that are at least 24 px apart are drawn; a hidden section belongs to the mark before it
      const MIN = 24, weighed = list.some(s => s.weight != null), wsum = list.reduce((a, s) => a + (weighed ? s.weight || 0 : Math.max(0, s.to - s.from)), 0) || 1;
      const raw = list.map(s => (weighed ? s.weight || 0 : Math.max(0, s.to - s.from)) / (weighed ? wsum : total) * h);   // with weights the marks are as tall as the weights say, not as the sections are long
      const ys = []; let acc = weighed || !list.length ? 0 : list[0].from / total * h; raw.forEach(v => { ys.push(acc); acc += v; });
      let need = raw.reduce((a, v) => a + Math.max(0, MIN - v), 0), spare = raw.reduce((a, v) => a + Math.max(0, v - MIN), 0);
      shown = list.map(() => true);
      if (need > spare) { let last = -MIN; list.forEach((s, i) => { if (ys[i] - last >= MIN) last = ys[i]; else shown[i] = false; }); }
      eff = list.map(s => ({ from: s.from, to: s.to }));
      let p = -1; list.forEach((s, i) => { if (shown[i]) { p = i; } else if (p >= 0) eff[p].to = Math.max(eff[p].to, s.to); });
      const rawSum = (i, j) => { let v = 0; for (let n = i; n <= j; n++) v += raw[n]; return v; };
      let nextShown = list.length; const hs = list.map(() => 0);
      for (let i = list.length - 1; i >= 0; i--) { if (shown[i]) { hs[i] = rawSum(i, nextShown - 1); nextShown = i; } }
      need = hs.reduce((a, v, i) => a + (shown[i] ? Math.max(0, MIN - v) : 0), 0); spare = hs.reduce((a, v) => a + Math.max(0, v - MIN), 0);
      const k = spare > need ? 1 - need / spare : 0;
      let y = ys.length ? ys[0] : 0;
      list.forEach((s, i) => { segs[i].hidden = !shown[i]; if (!shown[i]) return; const v = hs[i] < MIN ? MIN : MIN + (hs[i] - MIN) * k; put(segs[i], 'top', y); put(segs[i], 'height', v); y += v; });
      mark();
    }
    function put(n, p, v) {   // a mark moves only when its place really changes: a drift under a pixel (the rounding of a refresh) is no change, so it does not glide
      const cur = parseFloat(n.style[p]);
      if (Number.isFinite(cur) && Math.abs(cur - v) < 1) return;
      n.style[p] = v + 'px';
    }
    function mark() {   // the section at the top of the view (the last one when the box is scrolled to its end) is the current one
      const at = sTop() + lead + 1, end = sTop() + cHeight() >= sHeight() - 1;
      let cur = -1;
      if (list.length) { cur = end && sTop() > 0 ? list.length - 1 : 0; if (!end || !sTop()) list.forEach((s, i) => { if (s.from <= at) cur = i; }); }
      while (cur > 0 && shown[cur] === false) cur--;   // a section without a mark of its own is lit through the mark before it
      if (cur !== now) { if (segs[now]) segs[now].removeAttribute('aria-current'); if (segs[cur]) segs[cur].setAttribute('aria-current', 'true'); now = cur; }
    }
    function later() { clearTimeout(timer); timer = setTimeout(manual ? place : settle, 30); }
    function settle() {   // a morph fades its new sections in: the marks are measured when those animations have ended, not in the middle of their movement
      const moving = box.getAnimations({ subtree: true }).filter(a => a.playState === 'running' && !root.contains(a.effect && a.effect.target) && Number.isFinite(a.effect.getComputedTiming().endTime));
      if (!moving.length) return build();
      Promise.all(moving.map(a => a.finished.catch(() => {}))).then(later);
    }
    function jump(i, y, own, smooth) {   // y: the click's distance from the top of the section's mark, in px; own: the section itself, not the group of hidden ones that its mark stands for; smooth: it scrolls there (a click, back / forward), else it is there at once (the page opens on it)
      const s = own ? list[i] : eff[i] || list[i], k = segs[i].getBoundingClientRect().height || 1, offset = num(box, 'data-ruler-offset', lead);
      const at = y <= 14 ? s.from : s.from + Math.min(.999, y / k) * (s.to - s.from);
      (page ? window : box).scrollTo({ top: Math.max(0, at - offset), behavior: smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant' });
      fire(box, 'g:ruler', { index: i, id: list[i].id });
    }
    function indexOfHash() { let h = location.hash.slice(1); try { h = decodeURIComponent(h); } catch (e) {} return h ? list.findIndex(s => s.id === h) : -1; }
    function go(i, y) {   // a click on a mark: jump and put the section's id into the address
      jump(i, y, false, true); const h = '#' + encodeURIComponent(list[i].id);
      if (location.hash !== h && history.pushState) history.pushState(null, '', h);
    }
    if (window.ResizeObserver) { const ro = new ResizeObserver(later); ro.observe(page ? document.body : box); [...(page ? document.body : box).children].forEach(c => { if (c !== root) ro.observe(c); }); }
    // a section that gets shown or hidden (a tab) changes the marks: its hidden attribute is watched, the ruler's own marks are not
    if (window.MutationObserver) new MutationObserver(recs => {
      const host = page ? document.body : box;
      if (!root.isConnected) host.insertBefore(root, page ? null : box.firstChild);   // a refresh replaces the box's content: the ruler goes back in at once, before a frame is painted without it
      if (!manual && recs.some(r => !root.contains(r.target) && !(r.target === host && [...r.addedNodes, ...r.removedNodes].every(n => n === root)))) later();
    }).observe(page ? document.body : box, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'inert', 'data-ruler'] });
    (page ? window : box).addEventListener('scroll', mark, { passive: true });
    addEventListener('resize', later); addEventListener('load', later);
    addEventListener('hashchange', () => {   // the marks may be behind the tab that the address has just opened: they are read again before the address is given up
      let i = indexOfHash(); if (i < 0) { build(); i = indexOfHash(); }
      if (i >= 0) jump(i, 0, true, true);
    });
    let opened = false;   // the address of the page names a section: it is shown once, when the section is among the marks
    function openByHash() {
      if (opened || !list.length) return;
      const i = indexOfHash(); if (i < 0) return; opened = true;
      let moved = false; const stop = () => { moved = true; };
      ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(t => addEventListener(t, stop, { once: true, passive: true, capture: true }));
      const again = () => { if (moved || indexOfHash() !== i) return; (manual ? place : build)(); jump(i, 0, true); };   // the page settles (fonts, images) and moves the section: aim again, unless the reader has taken over
      setTimeout(() => { jump(i, 0, true); setTimeout(again, 500); setTimeout(again, 1500); }, 0);
    }
    build();
    return { set(l) { manual = true; list = l; build(); }, refresh: later, jump, go };
  }
  function rulerOf(a) {   // a [data-ruler] element anywhere: the nearest scrolling ancestor gets the ruler
    for (let p = a.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      if (mem(p, 'ruler') || p.hasAttribute('data-g-ruler')) return ruler(p);
      const o = getComputedStyle(p).overflowY; if (o === 'auto' || o === 'scroll') return ruler(p);
    }
    return ruler(document.scrollingElement || document.documentElement);   // nothing in between scrolls: the page does
  }
  /* The distance from now to a moment, on the standard <time>: <time datetime="2026-10-19T09:00:00.000Z"> or <time datetime="1760864400.123">
     (Unix seconds). The kit writes the distance (45 s, 3 min, 2 h, 11 d). The number is its own span (.g-age__n) and drums only when a tick changes it;
     a re-sync or a fresh render moves it silently. One timer for the page, and it counts only the times on screen (one IntersectionObserver for all of
     them): a hidden tab or a scrolled-away row costs nothing. The distance is on the server's clock (Glass.syncClock). Hovering a time shows the moment by the
     visitor's own clock and zone in the glass tooltip. */
  let ageSkew = 0, ageTimer = 0;
  const ageSamples = [], ageShown = new Set(), ageAll = new Set();
  const ageIO = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const e of entries) { if (e.isIntersecting && !e.target.closest('[inert]')) { ageShown.add(e.target); ageDraw(e.target, false); } else ageShown.delete(e.target); }
    ageSchedule();
  });
  function ageNow() { return Date.now() - ageSkew; }
  // the page gives the server's time (the Date of a response, to the second): the skew is the median of the last five samples, so one noisy sample moves nothing
  function syncClock(serverMs, browserMs) {
    ageSamples.push(browserMs - serverMs); if (ageSamples.length > 5) ageSamples.shift();
    const s = ageSamples.slice().sort((a, b) => a - b);
    ageSkew = s[s.length >> 1];
    ageShown.forEach(node => ageDraw(node, false));   // a correction is not a tick: the numbers move without a drum
  }
  function ageParts(ms) {
    const a = Math.max(0, Math.abs(ms));
    return a < 60000 ? [Math.round(a / 1000), 's'] : a < 3600000 ? [Math.round(a / 60000), 'min'] : a < 86400000 ? [Math.round(a / 3600000), 'h'] : [Math.round(a / 86400000), 'd'];
  }
  function ageAt(s) { return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) * 1000 : Date.parse(s); }
  function ageDraw(node, tick) {
    const [n, u] = ageParts(ageNow() - mem(node, 'at'));
    const digit = mem(node, 'num'), unit = mem(node, 'unit'), was = mem(node, 'shown');
    if (was === n && unit.textContent === u) return;
    digit.textContent = n; unit.textContent = u; mem(node, 'shown', n);
    if (tick && was !== undefined) { digit.classList.remove('g-drum'); void digit.offsetWidth; digit.classList.add('g-drum'); }
  }
  // the next tick lands just after the next whole second of the server's clock; no timer runs with nothing on screen or a hidden page
  function ageSchedule() {
    if (ageTimer || document.hidden || !ageShown.size) return;
    ageTimer = setTimeout(ageTick, 1005 - (ageNow() % 1000));
  }
  function ageTick() {
    ageTimer = 0;
    for (const node of ageShown) {
      if (node.isConnected) ageDraw(node, true);
      else { ageShown.delete(node); ageAll.delete(node); if (ageIO) ageIO.unobserve(node); }
    }
    ageSchedule();
  }
  function initAge(node) {
    const at = ageAt(node.getAttribute('datetime') || '');
    if (isNaN(at)) return;   // not a moment the browser can read: the text stays as the author wrote it
    mem(node, 'at', at);
    // the tooltip: the moment itself, by the visitor's own clock and zone (the author's own title / tip stays)
    if (!node.hasAttribute('title') && !node.hasAttribute('data-g-tip')) {
      node.setAttribute('data-g-tip', new Date(at).toLocaleString(undefined, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }));
      node.setAttribute('data-no-hint', '');   // a number in a line of text, not a control: no "?" marker
    }
    node.textContent = '';
    node.append(mem(node, 'num', el('span', 'g-age__n')), mem(node, 'unit', el('span', 'g-age__u')));
    ageDraw(node, false);
    for (const n of ageAll) if (!n.isConnected) { ageAll.delete(n); ageShown.delete(n); if (ageIO) ageIO.unobserve(n); }   // the nodes a refresh replaced
    ageAll.add(node);
    if (ageIO) ageIO.observe(node); else ageShown.add(node);
    ageSchedule();
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { clearTimeout(ageTimer); ageTimer = 0; return; }   // a hidden page counts nothing
    ageShown.forEach(node => ageDraw(node, false)); ageSchedule();
  });

  on('click', '.g-ruler__seg', (e, n) => { const q = n.closest('.g-ruler'), b = q.parentNode === document.body ? (document.scrollingElement || document.documentElement) : q.parentNode, r = mem(b, 'ruler'); if (r) { e.preventDefault(); r.go(+n.getAttribute('data-i'), e.clientY - n.getBoundingClientRect().top); } });

  /* Busy box: Glass.busy(box, true) the moment its new content is asked for (the click, the submit); Glass.busy(box, false), or Glass.morph into the box,
   * when all of it is there. Glass.busy(box, promise): until the promise settles (returns the promise).
   * The rest is the kit's: an answer that comes within --g-busy-box-delay changes nothing on the screen; a slower one gets a thin line that fades in and runs
   * along the top edge of the box (the old content stays as it is; an empty box also gets a few placeholder lines) and fades out when the box is done.
   * aria-busy="true" is on the box from the start, [data-g-busy] only while the line is on the screen.
   * A wait in steps is one line: a box that starts waiting where a line is, or was a moment ago (it is still fading out), goes on with that line - with no
   * new delay and no gap (the form's request, then the request its answer starts, then a map that loads its tiles). */
  /* A form waits on the box its answer goes to (data-g-busy-for="#sel") while that box shows something, else on its own card. data-g-no-busy: no line */
  function formBox(form) {
    let t = null;
    try { t = form.getAttribute('data-g-busy-for') && document.querySelector(form.getAttribute('data-g-busy-for')); } catch (_) { /* not a selector */ }
    if (t && (t.children.length || t.textContent.trim())) return t;
    return form.closest('article, aside, dialog, .g-panel') || form;
  }
  function busy(el, on) {
    if (typeof el === 'string') el = document.querySelector(el);
    if (!el || !el.setAttribute) return on;
    if (on && typeof on.then === 'function') { const p = on, off = () => hold(el, p, false); hold(el, p, true); p.then(off, off); if (busyJoin) busyJoin(p); return p; }
    if (el.tagName === 'FORM') {   /* a form: the line goes on its box (formBox), and goes away from that same box */
      const b = el._gBusyBox;
      if (!on) { el._gBusyBox = null; if (b) busyEnd(b); return; }
      if (el.hasAttribute('data-g-no-busy') || (b && WAITS.has(b))) return;   /* already waiting (a box that Glass.morph has filled is not) */
      el = el._gBusyBox = formBox(el);
    }
    if (on) busyStart(el); else busyEnd(el);
  }
  const WAITS = new Map();   /* box -> its wait: { t0: when it was asked for, timer: until the line shows, bar: the line once it shows } */
  let ended = [];            /* the waits that ended a moment ago, while their line fades out: { t0, rect, bar, shown, at, fade } */
  const msVar = (el, name, def) => { const v = getComputedStyle(el).getPropertyValue(name).trim(), n = parseFloat(v); return isNaN(n) ? def : /ms$/.test(v) ? n : n * 1000; };   /* "300ms", or ".3s" from a minifier */
  const meets = (a, b) => a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top <= b.bottom && b.top <= a.bottom;
  function busyStart(el) {
    if (WAITS.has(el)) return;
    WAITS.forEach((w, b) => { if (!b.isConnected) busyEnd(b); });   /* a box that left the page waiting (its content replaced with it) waits no more */
    /* read while the style is clean (just laid out): after the attribute below the read would compute it again at once */
    const now = performance.now(), r = el.getBoundingClientRect(), delay = msVar(el, '--g-busy-box-delay', 300);
    ended = ended.filter(e => now - e.at < e.fade);
    /* the same wait going on in the same place: a box that waits, or did a moment ago, where this one is (a box around it, in it, the old content it replaces) */
    let prev = null;
    WAITS.forEach((w, b) => { if (!prev && meets(b.getBoundingClientRect(), r)) prev = { t0: w.t0, shown: !!w.bar, bar: null }; });
    for (let i = ended.length; !prev && i--;) if (meets(ended[i].rect, r)) prev = ended[i];
    const w = { t0: prev ? prev.t0 : now, timer: 0, bar: null };
    WAITS.set(el, w);
    el.setAttribute('aria-busy', 'true');
    if (prev && prev.shown) {   /* its line is on the screen: this box goes on with it, from where its fade-out has got to */
      let from = 1;
      if (prev.bar && prev.bar.isConnected && prev.bar.parentNode !== el) { from = +getComputedStyle(prev.bar).opacity; prev.bar.remove(); }
      prev.bar = null;
      return busyShow(el, w, from);
    }
    const left = w.t0 + delay - now;
    if (left <= 0) busyShow(el, w); else w.timer = setTimeout(() => busyShow(el, w), left);
  }
  function busyShow(el, w, from) {
    w.timer = 0;
    const empty = !el.children.length && !el.textContent.trim(), run = msVar(el, '--g-busy-run', 1600);   /* read before the attributes below change the style */
    el.removeAttribute('data-g-busy-out');
    el.setAttribute('data-g-busy', empty ? 'empty' : '');
    let bar = el.querySelector(':scope > .g-busy-bar');
    if (bar) { bar._gOut = null; bar.classList.remove('g-busy-out'); }   /* it was fading out of this box: it comes back from where it got to */
    else {
      bar = document.createElement('i'); bar.className = 'g-busy-bar'; bar.setAttribute('aria-hidden', 'true');
      bar.setAttribute('data-g-part', '');   /* a morph into the box leaves it to fade out */
      /* every line keeps one beat (a running time of the page): one that takes over from another goes on from where that one was */
      bar.style.setProperty('--g-busy-at', -(performance.now() % run) + 'ms');
      if (from != null) bar.style.opacity = from;   /* instead of fading in from nothing (@starting-style) */
      el.prepend(bar);
      if (from != null) { getComputedStyle(bar).opacity; bar.style.opacity = ''; }
    }
    w.bar = bar;
    if (empty) { const ph = document.createElement('div'); ph.className = 'g-busy-lines'; ph.setAttribute('aria-hidden', 'true'); ph.setAttribute('data-g-part', ''); ph.innerHTML = '<i></i><i></i><i></i>'; el.append(ph); }
  }
  function busyEnd(el) {
    const w = WAITS.get(el);
    if (!w) return;
    WAITS.delete(el);
    clearTimeout(w.timer);
    el.removeAttribute('data-g-busy'); el.removeAttribute('aria-busy');
    [...el.children].forEach(x => { if (/(^|\s)g-busy-lines(\s|$)/.test(x.className)) x.remove(); });   /* the content takes their place */
    const bar = w.bar && w.bar.parentNode === el ? w.bar : null, now = performance.now(), fade = msVar(el, '--g-busy-fade', 400);
    ended = ended.filter(e => now - e.at < e.fade);
    ended.push({ t0: w.t0, rect: el.getBoundingClientRect(), bar, shown: !!w.bar, at: now, fade });
    if (!bar) return;
    el.setAttribute('data-g-busy-out', '');   /* keeps the box the line is placed by while it fades out */
    bar.classList.add('g-busy-out');
    const out = bar._gOut = {};
    setTimeout(() => { if (bar._gOut !== out) return; bar.remove(); if (!WAITS.has(el)) el.removeAttribute('data-g-busy-out'); }, fade);
  }
  /* The line of a form is on while anything of it is on its way: the requests of each of its submits (busyForms), the kit's own load of its answer
     (Address: 'load', 'post'). It goes off when the last of them is in, not when one of them is: a submit sent again while the first one is on its way
     (typing in a live form; a page that aborts its older request and sends a newer one) left the newer answer with no line. */
  const holds = new WeakMap();   /* form (or box: Glass.busy(box, promise)) -> what holds its line */
  function hold(form, key, on) {
    let s = holds.get(form);
    if (!s) holds.set(form, s = new Set());
    if (on) { s.add(key); busy(form, true); }
    else if (s.delete(key) && !s.size) busy(form, false);
  }
  /* Every form waits for the server with the busy line, nothing to set up: from its submit until the requests that submit started (fetch, XMLHttpRequest)
     are answered - the whole body of a fetch, a reply that streams is in when its last part is; a form the browser sends itself, until the next page.
     A quick answer shows nothing (the line comes after --g-busy-box-delay).
     A form sent by a script with no submit event (form.submit(), a request of its own): Glass.busy(form, true / false). A script of the answer that goes on
     after its requests (draws a map of what came) says so with Glass.busy(box, promise) as it runs: the form waits for that promise too */
  let answerWait = null;   /* busyForms: answerWait(form) -> { run(fn), close() }: what the scripts of an answer request as they run (Address) is the form's answer too */
  let busyJoin = null;     /* busyForms: Glass.busy(box, promise) from a script of an answer (the map it draws after its report) holds the answer's form too */
  function busyForms() {
    let watch = null;   /* the form whose submit is running now: what is requested meanwhile is its answer */
    const done = w => { if (w.over) return; w.over = true; hold(w.form, w, false); if (w.then) w.then(w.bad); };
    const end = w => { if (--w.n <= 0 && !w.open) done(w); };
    const take = () => { const w = watch; if (w) w.n++; return w; };
    /* a request that failed (no answer, or an error status; not one the page aborted) is a failed answer: w.bad */
    const failed = (w, e) => { if (!e || e.name !== 'AbortError') w.bad = true; };
    busyJoin = p => { const w = take(); if (w) p.catch(e => failed(w, e)).then(() => setTimeout(() => end(w))); };
    if (window.XMLHttpRequest) {
      const send = XMLHttpRequest.prototype.send;
      XMLHttpRequest.prototype.send = function () {
        const w = take();
        if (w) {
          let cut = false;
          this.addEventListener('abort', () => { cut = true; }, { once: true });
          this.addEventListener('loadend', () => { if (!cut && (!this.status || this.status >= 400)) w.bad = true; setTimeout(() => end(w)); }, { once: true });
        }
        return send.apply(this, arguments);
      };
    }
    if (window.fetch) {
      const f = window.fetch;
      window.fetch = function () {
        const w = take(), p = f.apply(this, arguments);
        /* its body is read here too (a copy of it): the page reads its own as it comes */
        if (w) p.then(r => { if (!r.ok) w.bad = true; return r.body && !r.bodyUsed && !r.body.locked ? r.clone().arrayBuffer() : null; }).catch(e => failed(w, e)).then(() => setTimeout(() => end(w)));
        return p;
      };
    }
    answerWait = form => {
      const w = { form, n: 0, open: true, bad: false };
      hold(form, w, true);
      return {
        run(fn) { const was = watch; watch = w; try { return fn(); } finally { watch = was; } },
        close() { return new Promise(r => { w.then = r; w.open = false; if (w.n <= 0) done(w); }); },
      };
    };
    document.addEventListener('submit', e => {   /* capture: before the page's own handlers, which start the requests */
      const form = e.target;
      if (!(form instanceof HTMLFormElement) || form.hasAttribute('data-g-no-busy')) return;
      const w = watch = { form, n: 0, open: true };
      hold(form, w, true);
      setTimeout(() => {   /* the submit and its handlers are over */
        if (watch === w) watch = null;
        w.open = false;
        if (w.n) return;
        const blank = ((e.submitter && e.submitter.getAttribute('formtarget')) || form.target) === '_blank';
        if (e.defaultPrevented || blank) done(w);   /* handled by the page with no request (or one the line cannot see), or opened elsewhere: nothing to wait for */
        else setTimeout(() => done(w), 30000);   /* the browser sends it: the next page ends it; an answer that is a download leaves this page as it is */
      });
    }, true);
    addEventListener('pageshow', e => { if (e.persisted) $$('form').forEach(f => { holds.delete(f); busy(f, false); }); });   /* back to a page kept in memory: it waits for nothing */
  }

  /* ---------- Address: a GET form and the address of the page are one state ----------
   * A <form method="get"> whose action names this page keeps its fields in the address and gets its answer without leaving the page. Nothing to set up. The form
   * of <main>, or else one elsewhere (the search box in the header):
   *   action="/find-words/{word}"  the field `word` is a path segment (/find-words/апельсин); every other field goes into the query, in the order of the form.
   *                                A field at its default is left out: an empty text, an unchecked box, the first option of a select, the first radio of a group.
   *                                data-default="v" on a field (a select, a text, a hidden one) names its default when the server's is another: at v it is left out,
   *                                and an address that does not name it puts v back.
   *   typing                       a form with no submit button answers as it is filled in: the address follows every keystroke (the first one of an edit adds
   *                                a history entry, the next ones replace it), a choice (select, box, a step of a number) is an entry of its own. A form with a
   *                                submit button (a slow or not idempotent action: ping, a random pick) waits for it: each submit is an entry and is asked
   *                                anew. The clear cross of a field is one more button: the answer with that field empty comes at once. Back / forward
   *                                and an address opened by a link put the fields back. data-g-delay="2000" on the form or a field: the pause in typing
   *                                before the request (a slow answer: a real ping), instead of the kit's 350 ms.
   *   copies                       another GET form with the same action (the box in the header that repeats a field of the form in <main>) is a copy:
   *                                its fields stand for the fields of the form with the same name and are kept in step with them both ways. Typing in it,
   *                                a choice in it and its submit are the form's; a copy with no submit button answers as it is typed in, as the form does.
   *   answer                       GET of the same address with the header X-G-Fetch: 1 (the server may answer with just <title> and <main>): after a pause in
   *                                typing, at once for a choice or a submit. What differs from the last answer is morphed in (Glass.morph): the smallest elements with an id
   *                                that hold the change, so the rest of <main> and what other scripts put there stay as they are. <title>, canonical and
   *                                description follow; the scripts that came in run. A change outside every element with an id, an error or an answer that is not
   *                                HTML: the page is loaded the usual way. Back to an address seen before: no request.
   *                                The scripts of an answer run once it is in; <html data-g-script-types="text/delayscript"> names the types a site gives
   *                                its inline scripts to run them later itself (they are run as scripts too). A script whose text alone is new (the box is the
   *                                same, it asks another address) changes no markup: it runs over the box as it is, and what it writes there is the page's own
   *                                change (a watched page morphs it). What the scripts request as they run is the answer too: the form's line and the
   *                                spinner of its field stay until it is in, and a request of theirs that fails marks the field (the kit's error, below).
   *                                When the user changed the form (typed, chose, cleared, sent) the request also says X-G-Form: <its id>: the form on the
   *                                page is what the answer would draw, so the server may send it back empty as <form id="..." data-g-same>, with only its
   *                                <output> elements (results, put in by id) and hidden fields (put in by name). Not after a link or back / forward.
   *                                A page that works the answer out itself (a filter over what it already holds) cancels g:answer { url } on the form, which comes
   *                                before each answer, at once on every keystroke: nothing is asked, the page shows it (from the fields), the address is kept here.
   *   reset                        <a data-g-reset href="…" data-keep="q"> (or a button) is inactive while every field except those in data-keep is at its default.
   *                                A click puts those fields back; the kept ones stay (a search the filters narrowed). href is the way without JS.
   *   links                        a click on a link to an address of this form is followed in place. A value a script puts into a field (a tile that puts its
   *                                name into the box) and announces with `change` is a choice, an entry of its own.
   *   POST                         a <form method="post"> whose action names this page is sent in the background as well (with X-G-Fetch: 1), and its answer is
   *                                morphed in the same way; a change outside every element with an id morphs <main> as a whole. What is typed, the focus and
   *                                the scroll stay; the address stays. An error or an answer that is not HTML (a file): the browser sends the form itself.
   * Left alone: a form with no action, data-g-url="off" on it, and a form whose submit a script of the page cancels (from that submit on).
   * After an answer is on the page, document gets g:navigate { url, title } (analytics). */
  function addressForms() {
    const DELAY = 350;   /* ms of quiet in typing before the request */
    const TEXT = /^(text|search|email|tel|url|number|password)$/;
    const cache = new Map();   /* address -> Promise of { url, html } */
    const theirs = new WeakSet();   /* forms whose submit a script of the page cancelled: that script runs them */
    let form = null, tpl = null, live = true, copies = [], snap = null, ctl = null, timer = 0, editing = false, applying = false, shown = '', pending = '', restored = '';
    const here = () => location.pathname + location.search;
    const enc = v => encodeURIComponent(v);
    const dec = v => { try { return decodeURIComponent(v); } catch (_) { return v; } };
    const isText = e => e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && TEXT.test(e.type));
    const radios = e => fieldsOf(form).filter(r => r.type === 'radio' && r.name === e.name);
    /* action="/section/{a}/{b}" -> { base: '/section', vars: ['a', 'b'] } (the base as the address carries it, percent-encoded); null: another site, or a {name} that is not a whole trailing segment */
    function template(f) {
      const raw = (f.getAttribute('data-g-action') || f.getAttribute('action') || '').trim();   /* the template lives in data-g-action once the form is bound: a `{name}` in the real action would be an invalid character of an href */
      const t = template1(f, raw), i = raw.indexOf('{');
      if (t && i > 0 && f.getAttribute('action') === raw) { f.setAttribute('data-g-action', raw); f.setAttribute('action', raw.slice(0, i)); }   /* the action the browser sends to without the kit: the path up to the first {name} */
      return t;
    }
    function template1(f, raw) {
      const vars = [], a = raw.replace(/\{([^{}/]+)\}/g, (_, n) => '__g' + (vars.push(n) - 1) + '__');
      if (!a) return null;   /* no action: the form does not say what address it stands for (such a form is usually run by a script of the page) */
      let u; try { u = new URL(a, location.href); } catch (_) { return null; }
      if (u.origin !== location.origin) return null;
      const segs = u.pathname.split('/'), isVar = s => /^__g\d+__$/.test(s), at = segs.findIndex(isVar);
      if (segs.some((s, i) => at < 0 || i < at ? s.indexOf('__g') !== -1 : !isVar(s))) return null;
      return { base: (at < 0 ? segs : segs.slice(0, at)).join('/').replace(/\/$/, ''), vars: at < 0 ? [] : segs.slice(at).map(s => vars[+s.slice(3, -2)]) };
    }
    /* the template of f when it is a form of this page sent with `method` ('get' | 'post'): its action names this page (a POST form: in <main>), not opted out, not run by a script of the page */
    function pageForm(f, method) {
      if (theirs.has(f) || (f.getAttribute('method') || 'get').toLowerCase() !== method || f.getAttribute('data-g-url') === 'off' || (f.target && f.target !== '_self') || (method === 'post' && !f.closest('main'))) return null;
      const t = template(f), p = location.pathname;
      return t && (!t.base || p === t.base || p.startsWith(t.base + '/')) ? t : null;
    }
    const hasButton = f => [...f.elements].some(e => e.type === 'submit' || e.type === 'image');   /* a <button> with no type is a submit button */
    const sameTpl = (a, b) => !!a && !!b && a.base === b.base && a.vars.join('/') === b.vars.join('/');
    function bind() {
      form = tpl = null; copies = [];
      for (const f of [...$$('main form'), ...$$('form')]) {   /* the form of <main> first */
        const t = pageForm(f, 'get');
        if (t) {
          form = f; tpl = t;
          live = !hasButton(f);
          copies = $$('form').filter(c => c !== f && sameTpl(pageForm(c, 'get'), t));
          return true;
        }
      }
      return false;
    }
    const liveOf = f => f === form ? live : !hasButton(f);
    const named = (f, name) => fieldsOf(f).find(e => e.name === name);
    const same = (a, b) => (a.type === 'checkbox' || a.type === 'radio') ? a.checked === b.checked : a.value === b.value;
    /* a field of a copy -> the field of the form it stands for, which takes its value; null: the form has no such field */
    /* the copy's field t writes the form's field; the page hears it (input, change), the form does not take that change for a choice of its own: the copy's event says when to ask */
    function lead(t) {
      const m = named(form, t.name);
      if (m && !same(m, t)) { if (t.type === 'checkbox' || t.type === 'radio') m.checked = t.checked; else m.value = t.value; applying = true; commit(m); applying = false; }
      return m || null;
    }
    /* the copies follow the form; the field the user is typing in is left as it is, unless the address put the form back (all: back, forward, a link) */
    function mirror(all) {
      copies.forEach(c => fieldsOf(c).forEach(e => {
        const m = (all || e !== document.activeElement) && named(form, e.name);
        if (!m || same(e, m)) return;
        if (e.type === 'checkbox' || e.type === 'radio') e.checked = m.checked; else e.value = m.value;
        commit(e);
      }));
    }
    const ready = () => (form && form.isConnected) || bind();
    /* the address of what the form holds now */
    function address() {
      const path = [], q = [];
      for (const e of fieldsOf(form)) {
        if (e.tagName === 'SELECT' && e.multiple) { [...e.selectedOptions].forEach(o => q.push([e.name, o.value])); continue; }
        if (atDefault(e)) continue;
        const i = tpl.vars.indexOf(e.name);
        if (i !== -1 && path[i] === undefined && e.value.indexOf('/') === -1) path[i] = e.value;   /* a slash cannot stand in a segment: that value goes into the query */
        else q.push([e.name, e.value]);
      }
      let url = tpl.base, i = 0;
      for (; i < tpl.vars.length && path[i] !== undefined; i++) url += '/' + enc(path[i]);
      for (; i < tpl.vars.length; i++) if (path[i] !== undefined) q.push([tpl.vars[i], path[i]]);   /* a segment after a missing one: into the query */
      return (url || '/') + (q.length ? '?' + q.map(([k, v]) => enc(k) + '=' + enc(v)).join('&') : '');
    }
    /* an address of this form -> Map name -> [values]; null: not an address of this form */
    function read(href) {
      const u = new URL(href, location.href), p = u.pathname.replace(/\/$/, '');
      if (u.origin !== location.origin || (tpl.base && p !== tpl.base && !p.startsWith(tpl.base + '/'))) return null;
      const segs = p.slice(tpl.base.length).split('/').filter(Boolean), m = new Map();
      if (segs.length > tpl.vars.length) return null;
      const add = (k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
      segs.forEach((s, i) => add(tpl.vars[i], dec(s)));
      u.searchParams.forEach((v, k) => add(k, v));
      return m;
    }
    /* the fields take the values; a field the values do not name goes back to its default */
    function fill(values) {
      applying = true;
      const seen = new Map(), changed = new Set();
      for (const e of fieldsOf(form)) {
        const vs = values.get(e.name) || [];
        if (e.type === 'checkbox' || e.type === 'radio') {
          const on = vs.length ? vs.includes(e.value) : e.type === 'radio' && radios(e)[0] === e;
          if (e.checked !== on) { e.checked = on; changed.add(e); }
        } else if (e.tagName === 'SELECT') {
          const opts = [...e.options];
          if (e.multiple) opts.forEach(o => { const on = vs.includes(o.value); if (o.selected !== on) { o.selected = on; changed.add(e); } });
          else {
            const want = vs.length ? vs[0] : e.getAttribute('data-default');
            /* a list the server fills (data-load-list) holds only what was loaded: the value of the address is one more option of it */
            if (want && e.hasAttribute('data-load-list') && !opts.some(o => o.value === want)) opts.push(e.appendChild(new Option(want, want)));
            const i = Math.max(0, opts.findIndex(o => o.value === want));
            if (e.selectedIndex !== i) { e.selectedIndex = i; changed.add(e); }
          }
        } else {
          const n = seen.get(e.name) || 0, v = vs[n] !== undefined ? vs[n] : (e.getAttribute('data-default') || '');
          seen.set(e.name, n + 1);
          if (e.value !== v) { e.value = v; changed.add(e); }
        }
      }
      changed.forEach(commit);   /* the kit's select, stepper and cross, and the page, see the new values */
      mirror(true);
      applying = false;
    }
    /* the fields, kept in the history entry: back to an address this form cannot read (an old format, a default the server picked) still restores them */
    const remember = () => Object.assign({}, history.state && typeof history.state === 'object' ? history.state : null, { gForm: [...new FormData(form)].filter(p => typeof p[1] === 'string') });
    const toMap = pairs => pairs.reduce((m, [k, v]) => (m.has(k) ? m.get(k).push(v) : m.set(k, [v]), m), new Map());
    function write(push) {
      const url = address();
      history[push && url !== here() ? 'pushState' : 'replaceState'](remember(), '', url);
      if (!applying) { applying = true; mirror(); applying = false; }
      return url;
    }
    /* mine: the user changed this form (typed, chose, cleared, sent): it stands as the answer would draw it, so the request names it (X-G-Form: its id)
       and the server may send it back as <form id="..." data-g-same></form>, "as you have it". Not after a link or back / forward: the kit only
       puts the values in then, the server draws the rest of the form (the tab that is chosen).
       fresh: a new pick (submit button, clear cross, refresh): the browser's own HTTP cache is skipped too (cache: 'reload' sends Cache-Control: no-cache),
       a plain link / back / forward / typing keeps it */
    function fetchPage(url, signal, mine, fresh) {
      const key = (mine && form.id ? 'mine|' : '') + url;
      if (cache.has(key)) return cache.get(key);
      const headers = { 'X-G-Fetch': '1' };
      if (mine && form.id) headers['X-G-Form'] = form.id;
      const p = fetch(url, fresh ? { headers, signal, credentials: 'same-origin', cache: 'reload' } : { headers, signal, credentials: 'same-origin' }).then(res => {
        const u = new URL(res.url);
        if (res.status >= 500 || u.origin !== location.origin || !/html/i.test(res.headers.get('content-type') || '')) return null;
        return res.text().then(html => ({ url: u.pathname + u.search, html }));
      });
      cache.set(key, p);
      /* an answer with the whole form is as good for back / forward (the plain address); one with the form left out is not (the form is drawn by it then) */
      p.then(r => { if (!r) cache.delete(key); else if (key !== url && !/\bdata-g-same\b/.test(r.html)) cache.set(url, p); }, () => cache.delete(key));
      if (cache.size > 30) cache.delete(cache.keys().next().value);
      return p;
    }
    /* outermost descendants with an id */
    function regions(root) {
      const out = [];
      (function walk(n) { for (const c of n.children) { if (c.id) out.push(c); else walk(c); } })(root);
      return out;
    }
    /* an element as markup to compare two answers by: the values of the fields are the user's, not the answer's; cut: the regions inside are empty */
    function flat(el, cut) {
      const c = el.cloneNode(true);
      if (cut) regions(c).forEach(r => { const p = document.createElement(r.tagName); p.id = r.id; r.replaceWith(p); });
      $$('form[data-g-action]', c).forEach(f => { f.setAttribute('action', f.getAttribute('data-g-action')); f.removeAttribute('data-g-action'); });   /* a bound form keeps its {name} template in data-g-action (d893dc6): the answer has it in action, as the page was sent */
      $$('input', c).forEach(i => { i.removeAttribute('value'); i.removeAttribute('checked'); });
      $$('option', c).forEach(o => o.removeAttribute('selected'));
      $$('textarea', c).forEach(t => { t.textContent = ''; });
      $$('script', c).forEach(s => { if (runnable(s) && !s.src) s.textContent = ''; s.removeAttribute('type'); });   /* a script is not drawn: one whose text alone is new is run, not morphed in (apply) */
      return c.outerHTML;
    }
    /* a and b: one element in the last answer and in the new one. true when they differ only inside elements with an id; the new ones of those go to out */
    function differ(a, b, out) {
      if (flat(a) === flat(b)) return true;
      if (flat(a, true) !== flat(b, true)) return false;
      const x = regions(a), y = regions(b);
      x.forEach((e, i) => { if (!differ(e, y[i], out)) out.push(y[i]); });
      return true;
    }
    /* <html data-g-script-types="text/delayscript">: the types a site gives its scripts to run them later itself are scripts too */
    const extraTypes = () => (document.documentElement.getAttribute('data-g-script-types') || '').split(/\s+/).filter(Boolean);
    const runnable = s => !s.type || /javascript|module/i.test(s.type) || extraTypes().includes(s.type);
    function runScripts(list, wait) {   /* a script that came with markup does not run: a new one with the same source and attributes does, in order; wait: what it requests is the answer's */
      return list.reduce((p, s) => p.then(() => {
        const n = document.createElement('script');
        [...s.attributes].forEach(a => n.setAttribute(a.name, a.value));
        if (extraTypes().includes(s.type)) n.removeAttribute('type');
        if (!s.src) { n.textContent = s.textContent; const put = () => { document.head.appendChild(n); n.remove(); }; if (wait) wait.run(put); else put(); return; }
        n.async = false;
        return new Promise(done => { n.onload = n.onerror = done; document.head.appendChild(n); });
      }), Promise.resolve());
    }
    /* the answer onto the page; false when it cannot be placed. sent: the POST form whose answer it is - it cannot be asked again the usual way, so a change
       outside every element with an id morphs <main> as a whole, and that form stays as it is (what is typed in it, the kit's parts of its fields).
       fresh: asked anew (a submit button): its scripts run again even where they are the same.
       The answer is in when the requests its scripts start as they run are answered too (a page that fills its box itself: a report it streams):
       `answered` is then a promise of true when one of them failed */
    let answered = Promise.resolve(false);
    function apply(html, sent, fresh) {
      const doc = new DOMParser().parseFromString(html, 'text/html'), main = document.querySelector('main');
      const next = main && ((main.id && doc.getElementById(main.id)) || doc.querySelector('main'));
      if (!snap || !next || next.tagName !== 'MAIN') return false;
      const morph = global.Glass && global.Glass.morph;
      if (!morph) return false;   /* no glass-morph.js: the answer cannot be patched in (what is typed, the focus): the page the usual way */
      /* what the server sends back as "as you have it" (data-g-same with an id: the form that asked) is the last answer's again, so it is no change
         and the page's own stays as it is; its markup as the server would draw it now is not known: the next answer that sends it in full redraws it */
      /* it may still carry what is the server's in it: its results (<output>, by id) and its hidden fields (by name), they are put in */
      const parts = [];
      const same = $$('[data-g-same][id]', next).map(e => {
        parts.push(...$$('output[id], input[type="hidden"][name]', e).map(x => [e.id, x]));
        const was = snap.querySelector('#' + CSS.escape(e.id)) || document.getElementById(e.id);
        if (was) e.replaceWith(was.cloneNode(true));
        return e.id;
      });
      /* the hidden fields of this form are the server's in a whole answer too (a morph leaves what a field holds to the user): a link to the bare
         address empties them (a field the address does not name is at its default), the server's defaults come back with the answer */
      const whole = form && form.id && !same.includes(form.id) && next.querySelector('form#' + CSS.escape(form.id));
      if (whole) parts.push(...$$('input[type="hidden"][name]', whole).map(x => [form.id, x]));
      let out = [];
      if (!differ(snap, next, out)) { if (!sent) return false; out = [next]; }   /* a change in <main> outside every element with an id */
      const live = out.map(n => [n === next ? main : document.getElementById(n.id), n]);
      if (live.some(([l]) => !l || !main.contains(l))) return false;
      if (same.length) live.splice(0, live.length, ...live.filter(([l]) => !same.includes(l.id)));   /* the form itself, if it is one of the regions, is not patched at all */
      /* the scripts outside what is morphed in (that markup is the same as the last answer's, script by script): one whose text is new runs (the same box,
         other data: the address its script asks), and every one when the answer was asked anew. The box stays as it is: what the script writes into it
         comes in as the page's own change (a watched page: data-g-morph) */
      const outside = (root, rs) => $$('script', root).filter(x => !rs.some(r => r && r.contains(x)));
      const was = outside(snap, out.map(n => n === next ? snap : snap.querySelector('#' + CSS.escape(n.id)))), now = outside(next, out);
      const again = out.includes(next) ? [] : now.filter((x, i) => runnable(x) && !x.closest('[data-g-part]') && (fresh || !was[i] || was[i].textContent !== x.textContent || was[i].getAttribute('src') !== x.getAttribute('src')));
      snap = next.cloneNode(true);
      same.forEach(id => { const e = snap.querySelector('#' + CSS.escape(id)); if (e) { const u = document.createElement(e.tagName); u.id = id; u.setAttribute('data-g-same', ''); e.replaceWith(u); } });   /* not known: an empty one, the next full answer differs from it */
      const t = doc.querySelector('title');
      if (t) document.title = t.textContent;
      [['link[rel=canonical]', 'href'], ['meta[name=description]', 'content']].forEach(([s, a]) => { const o = document.head.querySelector(s), n = doc.querySelector(s); if (o && n) o.setAttribute(a, n.getAttribute(a)); });
      const wait = answerWait && (sent || form) ? answerWait(sent || form) : null;
      const jobs = live.map(([l, n]) => {
        const run = $$('script', n).filter(s => runnable(s) && !s.closest('[data-g-part]'));   /* a script's part is not put in (glass-morph): nor is its script run */
        return Promise.resolve(morph(l, n, sent || same.length ? { keep: e => e === sent || (!!e.id && same.includes(e.id)) } : undefined)).then(() => { init(l); return runScripts(run, wait); });   /* a form sent back as it is stays as it is, inside a region that changes too */
      });
      const all = Promise.all(jobs).then(() => runScripts(again, wait)).catch(() => {});
      answered = wait ? all.then(() => wait.close()) : all.then(() => false);
      let wrote = false;
      parts.forEach(([id, x]) => {
        const f = document.getElementById(id);
        if (!f) return;
        if (x.tagName === 'OUTPUT') { const o = f.querySelector('#' + CSS.escape(x.id)); if (o && o.innerHTML !== x.innerHTML) morph(o, x.innerHTML); return; }
        const h = [...f.querySelectorAll('input[type="hidden"]')].find(i => i.name === x.name);
        if (h && h.value !== x.value) { h.value = x.value; wrote = wrote || f === form; }
      });
      return wrote ? 'fields' : true;   /* 'fields': the server wrote hidden fields of this form */
    }
    const go = () => location.replace(here());   /* what cannot be done in place: the page the usual way */
    /* The field the answer is about (the one the user changed last, else the first one of the address) waits with it: aria-busy (the kit's spinner after
       --g-busy-delay) from the request until the answer is in, the requests of its scripts too. An answer that failed there (no answer, an error status):
       the old one stays and the field shows the kit's error, data-error-answer="…" on the field or the form (else "No answer, try again"); typing in
       it, or the next answer, takes it away */
    let asked = null, spun = null, failed = null, asking = 0;
    function answerField() {
      if (asked && asked.form === form && asked.isConnected) return asked;
      return (tpl && tpl.vars.length && named(form, tpl.vars[0])) || fieldsOf(form).find(isText) || null;
    }
    function spin(on) {
      if (spun) { spun.removeAttribute('aria-busy'); spun = null; }
      const c = on && answerField();
      if (c && !c.hasAttribute('aria-busy')) { c.setAttribute('aria-busy', 'true'); spun = c; }
    }
    function unfail() {
      if (failed && failed.getAttribute('aria-invalid') === 'true') failed.removeAttribute('aria-invalid');
      failed = null;
    }
    function fail() {
      const c = answerField(), m = c && chkMsg(c);
      if (!m) return;
      m.setAttribute('data-custom', '');
      m.textContent = c.getAttribute('data-error-answer') || form.getAttribute('data-error-answer') || 'No answer, try again';
      c.setAttribute('aria-invalid', 'true');
      failed = c;
    }
    /* true when the page shows the answer to url itself: it cancelled g:answer */
    function own(url) {
      if (form.dispatchEvent(new CustomEvent('g:answer', { bubbles: true, cancelable: true, detail: { url: new URL(url, location.href).href } }))) return false;
      clearTimeout(timer);
      if (ctl) { ctl.abort(); ctl = null; pending = ''; }
      shown = url;
      asking++; spin(false); unfail();
      hold(form, 'load', false);
      fire(document, 'g:navigate', { url: location.href, title: document.title });
      return true;
    }
    /* fresh: asked anew even when this address is on the screen or seen before (the submit button of a form: a random pick, a ping); told: g:answer has been sent */
    function load(url, fresh, told, mine) {
      clearTimeout(timer);
      if (url === pending) return;
      if (ctl) { ctl.abort(); ctl = null; pending = ''; }
      if (url === shown && !fresh) { hold(form, 'load', false); return; }
      if (!told && own(url)) return;
      if (fresh) { cache.delete(url); cache.delete('mine|' + url); }
      const c = ctl = new AbortController(), t = ++asking;
      pending = url;
      hold(form, 'load', true);
      unfail(); spin(true);
      fetchPage(url, c.signal, mine, fresh).then(r => {
        if (ctl !== c) return;   /* a newer one is on its way */
        ctl = null; pending = '';
        const put = r && apply(r.html, null, fresh);
        if (!put) return go();
        answered.then(bad => { if (t !== asking) return; spin(false); if (bad) fail(); });
        shown = url;
        if (r.url !== url && here() === url) { history.replaceState(history.state, '', r.url); shown = r.url; }   /* the server put the address right (a redirect) */
        if (put === 'fields' && here() === shown) history.replaceState(remember(), '');   /* what the server wrote into hidden fields: back to this address puts it back too */
        hold(form, 'load', false);
        fire(document, 'g:navigate', { url: new URL(shown, location.href).href, title: document.title });
      }, () => { if (ctl === c) { ctl = null; pending = ''; go(); } });
    }
    const schedule = (url, ms) => { clearTimeout(timer); if (url === shown || !own(url)) timer = setTimeout(() => load(url, false, true, true), ms || DELAY); };   /* the page's own answer: at once */
    /* A POST form of this page is sent in the background too: what is typed, the focus and the scroll stay. The address stays (an answer that redirects
       to this page puts the new address into the history; one that redirects elsewhere is loaded there); a newer submit of the form cancels the older
       one. An answer that is not HTML and not an error (a file), or from another site: the browser sends the form itself. An error with nothing to place (no <main>), or no
       answer: the line stops and the form shows an alert with the status (g:error, see fail below). */
    const posts = new WeakMap(), passing = new WeakSet();   /* form -> the AbortController of its request on the way; a form the browser is sending itself (while its submit runs) */
    function post(f, by) {
      if (posts.has(f)) posts.get(f).abort();
      const c = new AbortController(); posts.set(f, c);
      by = by && by.form === f ? by : null;
      const data = by ? new FormData(f, by) : new FormData(f);
      const body = (f.enctype || '').toLowerCase() === 'multipart/form-data' ? data : new URLSearchParams([...data].filter(p => typeof p[1] === 'string'));
      const native = () => { if (posts.get(f) !== c) return; posts.delete(f); hold(f, 'post', false); passing.add(f); try { if (by) f.requestSubmit(by); else f.requestSubmit(); } finally { passing.delete(f); } };
      /* No usable answer (a network failure, an error status with nothing to place - the edge's own 415 / 502 page): the line stops and the form shows the
         status, never a line that runs on. g:error (cancelable; detail: status, statusText, url) first: a page that shows it itself cancels it.
         data-error-answer="…" on the form is the text before the status. */
      const fail = (status, statusText) => {
        if (posts.get(f) !== c) return;
        posts.delete(f); hold(f, 'post', false);
        if (!f.dispatchEvent(new CustomEvent('g:error', { bubbles: true, cancelable: true, detail: { status, statusText: statusText || '', url: f.action } }))) return;
        const a = el('div', 'g-alert');
        a.setAttribute('data-tone', 'danger'); a.setAttribute('data-icon', 'triangle-alert'); a.setAttribute('role', 'alert'); a.setAttribute('data-g-error', '');
        const lead = f.getAttribute('data-error-answer') || (status ? 'The server could not answer' : 'No answer from the server, try again');
        a.textContent = lead + (status ? ' (' + status + (statusText ? ' ' + statusText : '') + ')' : '');
        f.insertBefore(a, f.firstChild);
      };
      const old = f.querySelector(':scope > [data-g-error]'); if (old) old.remove();
      hold(f, 'post', true);
      fetch(f.action, { method: 'POST', body, headers: { 'X-G-Fetch': '1' }, signal: c.signal, credentials: 'same-origin' }).then(res => {
        const u = new URL(res.url), to = u.pathname + u.search;
        if (posts.get(f) !== c) return;
        const html = /html/i.test(res.headers.get('content-type') || '');
        if (u.origin !== location.origin || (res.ok && !html)) return native();   /* another site, a file: the browser's */
        if (!res.ok && !html) return fail(res.status, res.statusText);
        if (res.redirected && u.pathname !== location.pathname) { posts.delete(f); return location.assign(to); }   /* a GET: safe to ask again */
        return res.text().then(text => {
          if (posts.get(f) !== c) return;
          if (!apply(text, f)) return res.ok ? native() : fail(res.status, res.statusText);   /* an error page of the site with its <main> is placed as any answer */
          posts.delete(f);
          if (res.redirected && to !== here()) history.pushState(null, '', to);
          hold(f, 'post', false);
          fire(document, 'g:navigate', { url: location.href, title: document.title });
        });
      }).catch(err => { if (err && err.name !== 'AbortError') fail(0, ''); });
    }
    /* the field of the form an event of the page is about: one of the form, or the one a field of a copy stands for; null: not this form's */
    function ours(e) {
      const t = e.target;
      if (applying || resetQuiet || !t || !t.name || !ready()) return null;
      if (t.form === form) return (asked = t);
      const m = copies.includes(t.form) && t.isConnected ? lead(t) : null;
      return m ? (asked = m) : null;
    }
    /* the fields are kept in step whether or not the form answers as it is typed in; true: it does, the event is the form's to answer */
    function step(e) {
      const f = e.target.form;
      if (!f || !ours(e)) return false;
      if (f === form) { applying = true; mirror(); applying = false; }
      return liveOf(f);
    }
    const delayOf = t => +((t.closest && t.closest('[data-g-delay]')) || { getAttribute: () => 0 }).getAttribute('data-g-delay') || DELAY;

    const hasGet = bind();
    if (!hasGet && !$$('main form').some(f => pageForm(f, 'post'))) return;
    const main = document.querySelector('main');
    /* the markup of <main> as the server sent it: taken before anything here builds its parts, it is what the first answer is compared with */
    snap = main && main.cloneNode(true);
    shown = here();
    if (hasGet) history.replaceState(remember(), '');
    if (snap) {   /* back to the first address: its answer is the page as it came */
      const d = document.implementation.createHTMLDocument(document.title);
      ['link[rel=canonical]', 'meta[name=description]'].forEach(s => { const n = document.head.querySelector(s); if (n) d.head.appendChild(n.cloneNode(true)); });
      d.body.appendChild(snap.cloneNode(true));
      cache.set(shown, Promise.resolve({ url: shown, html: d.documentElement.outerHTML }));
    }
    document.addEventListener('input', e => {
      if (failed && e.target.name === failed.name && (e.target === failed || copies.includes(e.target.form))) unfail();   /* the field is being put right */
      if (!isText(e.target) || !step(e)) return;   /* a box or a select: its change */
      const was = here(), url = write(!editing || !e.isTrusted);   /* a value a script put in (a cell of the page that keeps the field) is a pick, like a change: its own entry, not a key of an edit */
      if (url !== was && e.isTrusted) editing = true;   /* the edit's entry is made by the first key that changes the address: a key that leaves it as it is (a field the server filled, cleared) made none */
      schedule(url, delayOf(e.target));
    });
    document.addEventListener('change', e => {
      if (!step(e)) return;
      const url = write(!isText(e.target) || !e.isTrusted);   /* a choice is an entry (a value a script put in too); the end of an edit is the entry the edit made */
      editing = false;
      load(url, false, false, true);
    });
    document.addEventListener('focusout', e => { if (ours(e) && isText(e.target)) editing = false; });
    /* the clear cross of a field is one more button of the form: at once, the answer with that field empty (with a submit button: asked anew, as the button does) */
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-g-clear-input]'), i = b && clearInput(b);
      if (!i || !ours({ target: i })) return;
      editing = false;
      load(write(true), !liveOf(i.form), false, true);
    });
    /* on window, last: a script of the page that cancels the submit runs this form itself, and from then on it is left to that script */
    addEventListener('submit', e => {
      const f = e.target;
      if (ready() && copies.includes(f)) {   /* a copy is sent as the form: its fields are the form's, the answer and the address are the form's */
        if (e.defaultPrevented) return;
        e.preventDefault();
        fieldsOf(f).forEach(c => { if (named(form, c.name)) lead(c); });
        const url = write(true);
        editing = false;
        load(url, !liveOf(f) || (e.isTrusted && !!e.submitter), false, true);
        return;
      }
      if (ready() && f === form) {
        if (e.defaultPrevented) {
          theirs.add(form); form = null;
          clearTimeout(timer); if (ctl) { ctl.abort(); ctl = null; pending = ''; }
          return;
        }
        e.preventDefault();
        const url = write(!live || (e.isTrusted && !editing));   /* in a live form a submit sent by a script (submit on change) is not the end of an edit */
        if (e.isTrusted) editing = false;
        const again = !live && ((e.isTrusted && !!e.submitter) || url !== restored);   /* a submit a script sends (no button: requestSubmit() or a submit event) for the fields back / forward put back (submit on change) is not a new pick */
        restored = '';
        load(url, again, false, true);
        return;
      }
      if (!(f instanceof HTMLFormElement) || passing.has(f) || !snap || !pageForm(f, 'post')) return;
      if (e.defaultPrevented) { theirs.add(f); return; }
      e.preventDefault();
      post(f, e.submitter);
    });
    document.addEventListener('click', e => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !ready()) return;
      /* a link inside a shadow root (a widget on the page) is seen from here as its host: the click's own path has the link */
      const a = (e.composedPath ? e.composedPath().find(n => n.tagName === 'A' && n.hasAttribute && n.hasAttribute('href')) : null) || (e.target.closest && e.target.closest('a[href]'));
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const u = new URL(a.href, location.href);
      if (u.hash && u.pathname + u.search === here()) return;   /* an anchor on this page */
      const values = read(u.href), names = new Set(fieldsOf(form).map(f => f.name));
      if (!values || [...values.keys()].some(k => !names.has(k))) return;   /* it carries something this form does not hold */
      e.preventDefault();
      fill(values);
      editing = false;
      load(write(true));
    });
    addEventListener('popstate', e => {
      if (!ready()) return;
      const url = here();
      if (url === shown && !pending) return;   /* only the fragment changed */
      const st = e.state && e.state.gForm, values = st ? toMap(st) : read(location.href);
      if (!values) return location.reload();
      fill(values);
      editing = false;
      restored = url;
      load(url);
    });
  }

  /* Theme: Glass.setTheme('dark' | 'light' | 'auto') sets data-theme on <html> (glass-ui-light.css styles the light one) and follows the system in 'auto'; dark is the default.
     g:themechange {theme, mode} fires on document when it changes */
  const themeMq = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;
  let themeMode = 'dark';
  function applyTheme() { const t = themeMode === 'auto' ? (themeMq && themeMq.matches ? 'light' : 'dark') : themeMode; if (document.documentElement.getAttribute('data-theme') !== t) document.documentElement.setAttribute('data-theme', t); fire(document, 'g:themechange', { theme: t, mode: themeMode }); }
  function setTheme(m) { themeMode = m === 'light' || m === 'auto' ? m : 'dark'; applyTheme(); }
  if (themeMq && themeMq.addEventListener) themeMq.addEventListener('change', () => { if (themeMode === 'auto') applyTheme(); });
  if (!document.documentElement.hasAttribute('data-theme')) document.documentElement.setAttribute('data-theme', 'dark');
  else if (document.documentElement.getAttribute('data-theme') === 'light') themeMode = 'light';   /* a page that starts light (its first script) */
  function popBy(sel) { return document.querySelector(sel); }
  /* glass-morph.js (Glass.morph, Glass.watch) may be on the page before or after this file: both add to one Glass */
  global.Glass = Object.assign(global.Glass || {}, {
    init, animate, busy, fileProgress, ruler, setTheme, toast, setProgress, validate, nav: navAuto, syncClock,
    fit: box => { if (box._gFit) box._gFit(); else mount1(box, ['[data-g-fit]', initFit]); },   /* measure a [data-g-fit] box now (glass-morph.js, in the reads of an update) */
    caps: root => caps(root),   /* the columns of the short lists in a box are counted now (glass-morph.js, before the reads of an update) */
    quiet: (n, fn) => quiet(n, fn),   /* fn changes a table in a way that cannot change its columns: it needs no fit (glass-morph.js, a reel that is over) */
    /* the height of a list of rows (.g-list with its count in --g-items) with nothing in it laid out: the columns that fit in its box, as the list lays them
       out, --g-list-row-h a row; 0 when it cannot be told (glass-morph.js: a list far from the viewport is not laid out for an update) */
    rowsHeight: l => {
      const cs = getComputedStyle(l), px = k => parseFloat(cs[k]) || 0, n = +cs.getPropertyValue('--g-items'), h = cs.getPropertyValue('--g-list-row-h').trim();
      if (!n || !/^[\d.]+px$/.test(h) || !l.matches('.g-list')) return 0;
      const w = l.clientWidth - px('paddingLeft') - px('paddingRight'), cw = px('columnWidth'), gap = px('columnGap'), cap = px('columnCount'), grid = /grid/.test(cs.display);
      const cols = grid ? cs.gridTemplateColumns.split(' ').length : Math.max(1, Math.min(cap || Infinity, cw ? Math.floor((w + gap) / (cw + gap) + .001) : cap || 1)), rows = Math.ceil(n / cols);
      return w > 0 ? rows * parseFloat(h) + (grid ? (rows - 1) * px('rowGap') : 0) : 0;
    },
    /* the columns of a table fit its box now (glass-morph.js, in the reads of an update). The width of the box is the one of the last frame: reading it would lay the
       patched page out once more, and if the update changes it, the ResizeObserver brings another fit. done: only what was put in since the fit is told off
       (the rows that fade out, out of the flow) */
    fitTable: (t, done) => { if (t.matches(FIT_T)) { if (!done) tableFit(t, roomOf(t)); fitted(t); } },
    /* for glass-morph.js: the kit's parts that run by themselves (their own animations, built and changed by the kit): not content to animate */
    morphSkip: (global.Glass && global.Glass.morphSkip ? global.Glass.morphSkip + ', ' : '') +   /* what the page set before (ads, other scripts' widgets) stays */
      '.g-select, .g-tooltip, .g-toasts, .g-more, .g-clamp__btn, .g-ruler, .g-shell-resize, .g-input-wrap, .g-busy-bar, .g-busy-lines, [data-g-pager], [data-g-file], ' +
      '[data-g-nav-auto], [data-g-liquid], [data-g-anim-loop], [data-g-anim-random], [role="alert"]',
    popover: { open(sel) { const p = popBy(sel); if (p && p.showPopover) p.showPopover(); }, close(sel) { const p = popBy(sel); if (p && p.hidePopover) p.hidePopover(); } },
    mount(sel, fn) { MOUNTS.push([sel, fn]); allMounts = ''; mount(sel, fn); }   /* for plugins such as glass-ui-liquid.js */
  });
  /* Animated backgrounds (the gradient and the liquid, both in glass-ui-liquid.js) share ONE timer and one speed. 20 fps; it does not run while the tab is hidden, reduced motion is on or nothing wants frames
     Glass.scene.add(fn): fn(dt) gets the seconds since the last frame, already times the speed; return true when it drew something. Returns a function that unsubscribes
     Glass.scene.speed(k): 1 = calm, 0 = still; speed() with no argument returns it */
  const scene = (() => {
    const subs = new Set(), mq = matchMedia('(prefers-reduced-motion: reduce)');
    let k = 1, last = 0, timer = 0;
    const stop = () => { clearTimeout(timer); timer = 0; };
    function tick() {
      timer = 0;
      if (!subs.size || document.hidden || mq.matches) return;
      const now = performance.now(), dt = Math.min((now - last) / 1000, .25); last = now;
      let busy = false;
      if (k) subs.forEach(f => { if (f(dt * k)) busy = true; });
      timer = setTimeout(tick, busy ? 50 : 500);
    }
    function run() { if (!timer && subs.size && !document.hidden && !mq.matches) { last = performance.now(); timer = setTimeout(tick, 50); } }
    document.addEventListener('visibilitychange', () => document.hidden ? stop() : run());
    mq.addEventListener('change', () => mq.matches ? stop() : run());
    return { add(f) { subs.add(f); run(); return () => subs.delete(f); }, speed(v) { if (v === undefined) return k; k = Math.max(0, +v || 0); } };
  })();
  global.Glass.scene = scene;
  global.Glass.rowActions = { open: r => rowOpen(r, true), close: r => rowOpen(r, false) };

  /* Touch hover. A finger on an element is a mouse over it: the element and its ancestors get [data-g-hover] (the kit's :hover rules have a twin with it) and the page gets
     mouseover / mouseenter (and mouseout / mouseleave when the finger leaves or lifts), so hover handlers of the page (a preview, a highlight) run on a touch screen too.
     The finger is not captured by the element it went down on: sliding it moves the hover. Lifted on the touched clickable thing: a click, as usual.
     Lifted off it (or the touch became a scroll): no click. Safari's own mouse events after a tap are swallowed: they came late, and a hover handler changing the page
     made iOS cancel the click. Off for a page: <html data-g-touch-hover="off"> */
  (() => {
    const off = () => document.documentElement.getAttribute('data-g-touch-hover') === 'off';
    const CLICKABLE = 'a[href], button, summary, label, select, [role="button"], [role="link"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="switch"], input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"]';
    let zone = null, kill = false, quietTill = 0, upAt = 0;
    const chain = (el, rel) => { const a = []; for (; el && el.nodeType === 1; el = el.parentElement) if (!(rel && rel.nodeType === 1 && el.contains(rel))) a.push(el); return a; };
    const fire = (el, type, rel, e) => el.dispatchEvent(new MouseEvent(type, { bubbles: type === 'mouseover' || type === 'mouseout', cancelable: true, view: window,
      clientX: e.clientX, clientY: e.clientY, screenX: e.screenX, screenY: e.screenY, relatedTarget: rel && rel.nodeType === 1 ? rel : null }));
    function zoneOf(el) {   // what the finger presses: a control, or the outermost box of a run of cursor:pointer (a word of a list with a click handler); none: plain content
      const c = el.closest(CLICKABLE); if (c) return c;
      if (el.closest('input, textarea, [contenteditable]') || getComputedStyle(el).cursor !== 'pointer') return null;
      while (el.parentElement && el.parentElement !== document.body && getComputedStyle(el.parentElement).cursor === 'pointer') el = el.parentElement;
      return el;
    }
    const touch = e => e.pointerType === 'touch' && e.isPrimary && !off();
    addEventListener('pointerdown', e => {
      if (!touch(e)) return;
      const t = e.target; if (t.hasPointerCapture && t.hasPointerCapture(e.pointerId)) t.releasePointerCapture(e.pointerId);
      kill = false; quietTill = Infinity; if (zone) zone.removeAttribute('data-g-touch');
      zone = t.nodeType === 1 ? zoneOf(t) : null; if (zone) zone.setAttribute('data-g-touch', '');
    }, true);
    addEventListener('pointerover', e => {
      if (!touch(e) || e.target.nodeType !== 1) return;
      const add = chain(e.target, e.relatedTarget); add.forEach(n => n.setAttribute('data-g-hover', ''));
      fire(e.target, 'mouseover', e.relatedTarget, e); add.reverse().forEach(n => fire(n, 'mouseenter', e.relatedTarget, e));
    }, true);
    addEventListener('pointerout', e => {
      if (!touch(e) || e.target.nodeType !== 1) return;
      const gone = chain(e.target, e.relatedTarget); gone.forEach(n => n.removeAttribute('data-g-hover'));
      fire(e.target, 'mouseout', e.relatedTarget, e); gone.forEach(n => fire(n, 'mouseleave', e.relatedTarget, e));
    }, true);
    const end = e => {
      if (!touch(e)) return;
      upAt = performance.now(); quietTill = upAt + 800;
      const at = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY);
      kill = e.type !== 'pointerup' || !!(zone && !(at && zone.contains(at)));
      if (zone) { zone.removeAttribute('data-g-touch'); zone = null; }
      document.querySelectorAll('[data-g-hover]').forEach(n => n.removeAttribute('data-g-hover'));   // a hover a lost pointerout left behind
    };
    addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
    ['mouseover', 'mouseout', 'mouseenter', 'mouseleave', 'mousemove'].forEach(t => addEventListener(t, e => {
      if (e.isTrusted && performance.now() < quietTill) e.stopImmediatePropagation();
    }, true));
    addEventListener('click', e => {
      if (kill && e.isTrusted && performance.now() - upAt < 800) { kill = false; e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
  })();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(window);
