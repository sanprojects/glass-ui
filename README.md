<div align="center">

# Glass UI

**A glass look for the web.** One stylesheet, one small script, plain HTML.<br>
No dependencies, no build step.

[Live demo](https://sanprojects.github.io/glass-ui/) · [npm](https://www.npmjs.com/package/glass-ui-css) · MIT

[<img src="docs/hero.webp" alt="Glass UI demo page" width="100%">](https://sanprojects.github.io/glass-ui/)

</div>

Translucent, blurred panels over a photo, gradient or colour field. Themed through CSS tokens: dark by default, light optional (`Glass.setTheme('light' | 'dark' | 'auto')`, loads `glass-ui-light.css`; the Appearance panel has a Dark / Light switch, remembered in `g-theme`).

## Quick start

```sh
npm i glass-ui-css
```

```html
<link rel="stylesheet" href="glass-ui.min.css">
<link rel="stylesheet" href="glass-icons.min.css" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="glass-icons.min.css"></noscript> <!-- not waited for: icons only -->
<script src="glass-ui.min.js" defer></script>
<link rel="stylesheet" href="glass-morph.min.css"> <!-- optional: Glass.morph, data-g-morph -->
<script src="glass-morph.min.js" defer></script>

<body class="g-root g-scene">
  <button data-variant="primary" data-icon="play">Play</button>
</body>
```

Native elements (`button`, `input`, `table`, `dialog`, `nav`, `article`…) are styled inside `.g-root`. Variants and states are attributes: `data-variant`, `data-size`, `aria-*`. The [live demo](https://sanprojects.github.io/glass-ui/) shows every component with its markup.

## Components

### [Buttons and icons](https://sanprojects.github.io/glass-ui/#buttons)

Primary, glass, light, outline, recessed, plain (an icon or text without a pad: `data-variant="plain"`) and danger variants, three sizes, icon-only and block buttons, toggle and removable chips, plus a Lucide icon pack added with `data-icon`.

<img src="docs/buttons.webp" alt="Buttons and icons" width="100%">

### [Forms](https://sanprojects.github.io/glass-ui/#forms)

Recessed fields with icons and validation states, number stepper, date, time and colour pickers, file drop zone, select with search and multi-select, checkboxes, radios, switches and sliders. All are plain form controls, so they submit and validate natively.

A form is an adaptive grid: any container that holds `.g-field` children lays them out in columns of equal width, never narrower than an input (200px), with one gap between them. The labels, controls and hints of one line share their rows (subgrid), so the controls stand on one line. A lone field takes the whole row. A field without a label (a button: `<div class="g-field"><button>Go</button></div>`) stands at the height of the controls beside it, and in a grid too narrow to put anything beside it becomes a row of its own.

**Address.** A `<form method="get">` whose `action` names the current page (the form of `<main>`, or else one elsewhere, such as the search box in the header) keeps its fields in the address and loads its answer in place, with nothing to set up. The address is built in the browser, at once: `action="/find-words/{word}"` puts that field into the path, every other field goes into the query in the order of the form, and a field at its default is left out (an empty text, an unchecked box, the first option of a select, the first radio of a group; a select that loads its list (`data-load-list`) takes a value of the address it has not loaded as one more option; `data-default="v"` on a field names its default when the server's is another, and an address that does not name the field puts `v` back): `/find-words/апельсин?strong=cities&repeat=1`. A form without a submit button answers as it is filled in (one history entry per edit, one per choice); a form with one waits for it and asks anew on every submit (a random pick, a ping). `data-g-delay="2000"` on the form or a field is the pause in typing before the request (a slow answer), instead of 350 ms. Another GET form with the same `action` (the box in the header that repeats the field of the form in `<main>`) is a copy: its fields stand for the form's fields of the same name and are kept in step both ways (back / forward too), typing in it and its Enter are the form's, and a copy with no submit button answers as it is typed in even when the form has one. The clear cross of a field is one more button: the answer with that field empty comes at once; a value a script puts into a field and announces with `change` (a tile that puts its name into the box) is an entry of its own. The answer is a GET of the same address with the header `X-G-Fetch: 1`; what differs from the last answer is morphed in (`Glass.morph`) by the smallest elements with an `id` that hold the change, so the rest of `<main>` and what other scripts put there are left alone, and `<title>`, canonical and description follow. When the user changed the form (typed, chose, cleared, sent), the request also says `X-G-Form: <its id>`: the form on the page already is what the answer would draw, so the server may send it back empty as `<form id="…" data-g-same>`, holding only what the answer writes into it: its `<output>` elements (results, put in by id) and its hidden fields (by name, remembered with the history entry); a link or back / forward asks for the whole page. Back / forward, and links to addresses of the form, put the fields and the answer back (seen before: no request). The scripts of an answer run once it is in; `<html data-g-script-types="text/delayscript">` names the types a site gives its inline scripts to run them later itself, and those run too. A page that works the answer out itself (a filter over what it already holds) cancels `g:answer` `{ url }` on the form, which comes before every answer and at once on every keystroke: nothing is asked, the page shows the answer from the fields, and the kit keeps the address and the history. A change outside every element with an id, or an error, loads the page the usual way, and without JavaScript it is a plain GET form. A `<form method="post">` whose `action` names the page is sent in the background the same way: its answer is morphed in (a change outside every element with an id morphs `<main>` as a whole), what is typed and the focus stay, the address does not change; an answer that is not HTML (a file) lets the browser send the form itself, and an error with nothing to place (no `<main>`: the edge's own 415 / 502 page) or no answer at all stops the busy line and shows a `g-alert` with the status inside the form (`data-error-answer="…"` is the text before it; `g:error` `{ status, statusText, url }` on the form, cancelable, lets the page show it itself). A form with no `action`, with `data-g-url="off"`, or whose submit a script of the page cancels (from that submit on) is left to the page; `g:navigate` `{ url, title }` on `document` after each answer is for analytics.

**Pull a number.** `data-g-scrub` on any element whose text is a number (and on `<input type=number>` by default): press it and pull down or up, one notch per 16px; the notch follows the size (1, 10, 100…) or `data-step`, `data-min` / `data-max` clamp, ArrowUp/Down steps (Shift ×10). A range such as `8–12` is pulled by the end under the pointer, the other end stays and the low end never passes the high one. With `data-g-edit` the new value saves itself; otherwise the element fires `change` with `{value, was}`. On a touch screen the pulled number stands 36px above the finger on a glass chip while the pull lasts (it is the only copy of the number), and turns its drum a notch at a time. In a longer text (`3 sets of 10 reps`) the number under the pointer, or the nearest one, is pulled. With `data-g-edit="dblclick"` the text is edited only after a double click (or F2), a single click does nothing, and a pull needs no click first. The browser's own drag of the selected text is suppressed on these elements.

<img src="docs/forms-1.webp" alt="Form controls" width="100%">

<img src="docs/forms-2.webp" alt="Form controls" width="100%">

### [Navigation](https://sanprojects.github.io/glass-ui/#navigation)

A floating `<nav>` bar that builds its links from page sections and folds the overflow into a More menu, plus an overflow bar (any plain `<nav>` inside `.g-root`, nothing else needed: its own links and buttons, `<ul>` items and `<div>` children fold into a menu button when they do not fit, in a header or as a toolbar in any container; the first link is the brand and stays; `data-g-overflow="off"` opts out, `<nav data-g-pager>` and a nav with a `data-g-nav-auto` list are left alone. With `<nav data-g-overflow>`: the search field is never narrower than 200px, whatever does not fit beside it moves into a menu, and the menu button is there only while something is in it; the name of the bar, `data-g-title`, is shown whole or not at all, and goes first. A page that wants no change of the bar when the kit comes prints the menu button itself, `<button data-g-overflow-btn>` as the last child of the bar's `<div>`, and lays the bar out in its final shape with its own stylesheet until `<nav data-g-ready>`, which the kit sets right before its first pass: on a phone, hide the title and the buttons that go to the menu), plus pill and underline tabs with arrow-key support.

Tabs turn by a click, the arrow keys, and a sideways swipe over the panels or over the tabs themselves, with two fingers on a trackpad or one on a touch screen: the pill goes along, and the tab it stops at gets a `click`. Over the tabs it is a native scroll too: the script puts the tablist in a scroll box of its own, `.g-tabswipe`, so from then on its parent and its siblings are that box's (`list.closest('.g-tabswipe') || list`), and an outer margin or width goes on the box. Tabs wider than their box scroll instead. `data-g-no-swipe` on the tablist turns it off (no box then); a tab with it (a button that adds one) has no stop.

<img src="docs/navigation.webp" alt="Navigation bar and tabs" width="100%">

### [Data and content](https://sanprojects.github.io/glass-ui/#data)

Cards (static and fully clickable), badges, progress bars, ring and spinner, a sortable table with row selection and pagination, numbered and bulleted lists. A badge is `<data>`, small with `data-size="sm"` (next to a word in a row); `data-variant="success | warning | danger"` gives it a tone, a fill and a text colour worked out from the theme with a little of the accent in it. Anything else that says the same by its colour (a cell of a game, a tag) takes the same pair: `--g-success-soft` / `--g-success-on`, `--g-warning-soft` / `--g-warning-on`, `--g-danger-soft` / `--g-danger-on`. Row actions (`data-g-row`, `data-g-actions`, `data-g-swipe`): one tray of buttons per list row under its right edge, revealed the same way everywhere (the row slides left, like Mail on iOS): a swipe to the left on a touch screen (`data-g-peek` on the list nudges the first row once so the swipe is found), two fingers sideways or Shift + wheel on a trackpad, the `data-g-handle` button (a "⋯" shown on hover), Tab onto the tray, and as a right-click menu; Esc, a press outside or a pressed button closes it.

<img src="docs/data-1.webp" alt="Cards, badges, progress and table" width="100%">

<img src="docs/data-2.webp" alt="Cards, badges, progress and table" width="100%">

### [Overlays](https://sanprojects.github.io/glass-ui/#overlays)

A dialog on the native `<dialog>` element (focus trap, Esc to close), tooltips, menus and toasts triggered from JavaScript (`Glass.toast({ title, text, variant, duration, action: { label, onClick } })`: `action` is one plain small button under the text, never a link). A menu panel (`<div role="menu" id="m">` for `data-g-menu="#m"` or `data-g-overflow="#m"`) carries its `role="menu"` in the markup: the kit's CSS keeps it hidden until the script makes it a popover, so the first paint has no flash of its items and no layout shift.

A long part of a page marked `data-g-lazy` is laid out and painted only when it is near the viewport (until then it stands at `--g-lazy-h`, 500px by default). A lazy `.g-list` is lazy row by row instead (`--g-list-row-h` stands in for each row not yet drawn), so it needs no count of rows and its parent is not made a container; `--g-items` (its count of rows, in the `style` of the list) is only a hint for `glass-morph.js`: while an update of a long result plays, the lists far from the viewport are skipped as a whole, at the height of that many rows. A long list that is not in groups needs no mark at all: from 200 rows of one height, when a quarter of them or more are new, `Glass.morph` (and so the answer of a form in place, but not a watched box) skips its rows far from the viewport while the update plays (`data-g-far` on the row, gone again when the browser is idle or the row comes near). The rows of a table are not skipped, nor those in a `data-g-fit` box: their columns are as wide as all of the rows ask.

<img src="docs/overlays.webp" alt="Dialog over blurred page" width="100%">

### [Layout](https://sanprojects.github.io/glass-ui/#layout)

An app shell with a tool panel, a workspace and an inspector. The inspector uses the stronger glass; below 900 px the panels stack. On `.g-shell--tools` / `[data-fixed]` the left panel is draggable: width (and stacked height) is kept per path (`localStorage` `g-shell-side:…`). Dragged narrow it stacks (`html[data-g-stack]`); stacked, the seam shrinks height, and pulled taller than it is, it is a sidebar again. Click the stacked seam or drag it sideways to restore. Double-click the handle to reset. A page that already has `.g-shell--stack` is left as it is.

<img src="docs/layout.webp" alt="Three-panel app shell" width="100%">

**Ruler**: a section index for a long scrolling box. Put `data-ruler="Name"` on the elements that start a section (without a value the name is the element's `id`, else its text): the nearest scrolling box (a block or flex container) gets the ruler by itself (`data-g-ruler` on a box asks for it explicitly): a hairline with the name under it appears at the right edge, left of the scroll bar, as tall as the section's share of the scroll height; the section in view is lit; a click scrolls there (with reduced motion it jumps). Every mark is a link to its section (`#id`, the id of the marked element, or one made of the name): a click puts it into the address, and an address with `#id` opens that section on load and on back / forward. It floats over the content and does not move it; to keep the content clear of it add `padding-inline-end: calc(var(--g-ruler-w) + 2 * var(--g-gap))` to the box. The standard scroll bar stays. When nothing around the marked elements scrolls, the page does: the ruler is then fixed at the right edge of the window, under a fixed or sticky `<nav>` / `<header>`. For virtual lists pass the sections by hand: `Glass.ruler(box, [{ label, from, to }])` (px of the scrollable height).

### [Motion](https://sanprojects.github.io/glass-ui/#motion)

Seven effects you add with a single class: appear, shimmer, ripple, pulse, highlight, rotate and zoom. Each plays once; add `g-anim--loop` to repeat, `--g-anim-delay` to stagger a list, or call `Glass.animate(el, 'highlight')` from JavaScript.

<img src="docs/motion.webp" alt="Motion effects" width="100%">

**Morph** is a library of its own: `glass-morph.js` + `glass-morph.css`, no dependencies, with or without the kit (with the kit it also measures `[data-g-fit]` columns in an update, highlights with the kit's effect and ends the kit's busy line; the kit's in-place form answers need it). `Glass.morph('#result', html)` swaps the content of a box for new content and animates only the difference: rows that are gone slide out, new rows slide in (the ones on the screen only), a changed text lights up, and a number that changed turns its digits like an odometer (also inside a text; where its words changed too, only what is new of them lights up). It works for any elements, not only lists. Elements that are in both versions stay the same nodes, so focus, scroll and typed values survive. Pair rows with `data-key` (a list row of words: `<li data-key="word">`); without it an element is paired by its text. Returns a Promise. Tune it with `--g-morph-leave`, `--g-morph-enter`, `--g-morph-stagger`, `--g-morph-reel`.

**Watched box.** `<div data-g-morph>` animates whatever changes in it, whoever changed it: a script that writes `innerHTML`, a framework that adds, removes and moves rows, `textContent` of a counter. A `MutationObserver` tells what went and what came; where things stood is kept beforehand (read when the box settles), so the rows that went fade out where they stood, the new ones come in, the rest glide from their old places, a word that went to another list glides there, and a number turns. Pairs are found as `Glass.morph` finds them (`data-key`, `id`, the text of a row). Its nodes are not replaced: the new ones are the page's, so the page's references and listeners stay valid; what went is shown by a copy. `Glass.watch(el)` watches a box made later (a box with `data-g-morph` added later is found by itself); it returns a function that stops watching. `Glass.morph` into a watched box is animated once. Use `Glass.morph` where the box holds what the user is doing (a form being typed in): it keeps the old nodes; in a watched box the page's own write has replaced them already.

**Watched page.** `<body data-g-morph>` watches the whole page: any change anywhere is animated, with no box to mark. What the page writes while it loads is not animated (only what changes once it has loaded and the browser is idle). A box with its own `data-g-morph` in it animates its own changes (it also takes its new height smoothly); the page leaves them to it. Never animated: the kit's parts that run by themselves (select, toast, tooltip, "more", pager, ruler, the cross of a field), what floats over the page and what is in it (`[popover]`, `dialog`, a `fixed` layer, an `absolute` one right in `<body>`: a cookie banner, a chat, an anchored ad), `svg`, what the user edits (`contenteditable`, `textarea`, `select`), `aria-hidden` decoration, whatever is inside `[data-g-no-morph]`, and what another script runs: an element marked `data-g-part` (an ad slot that an ad script fills: `Glass.morph` of new markup also leaves it where it stands, as it is) and what matches `Glass.morphSkip` (the page sets it before `glass-ui.js` loads, `window.Glass = { morphSkip: 'ins.adsbygoogle, .google-auto-placed' }`, and the kit adds its own parts to it). Thousands of elements put in or taken out at once that are most of the page (more than 3000 and more than half: a long table written anew) are a new picture, not a move: they are not animated, only read again; a page that puts in only what changed (new rows, a moved row, a number) is animated however long the table is. An element that changes again within 80 ms twice in a row (a clock, a running counter) is left as it is until it pauses, and so is the page while it changes on every frame (a game, a live chart). A row of a `.g-list` that is shown (its `hidden` removed) comes in. What is below a change glides to its new place. What stays in the window as the page scrolls (fixed, sticky) is measured in the window. What is not drawn (`display: none`, what a closed `<details>` holds) is not read at all: a read would make the browser work out its styles.

**Not in a tab that is not shown.** Nothing is animated in a hidden tab: what changed meanwhile is simply there. What was moving when the tab went away is put at its end at once (an animation in a hidden tab waits, and would play when the tab comes back). Where things stand is read meanwhile in the background, when the browser is idle (a hidden tab draws no frames), so the first change once the tab is back is animated at once and from where things stand now. The kit's own new rows of a `.g-list` follow the same rule.

**Motion for the browser.** With `prefers-reduced-motion` nothing slides, glides or turns: what is new fades in, new words only tint. A browser that does not keep up gets less motion by itself: each animated update is watched while it plays, and when the screen stood still for more than a third of it (frames more than 34 ms apart) in two updates in a row, the motion goes one step down - 1: numbers no longer turn and new words only tint, 2: nothing glides or fades out where it stood, what is new fades in, 3: nothing is animated (once a minute a change tries step 2 again). Five smooth updates in a row take it one step back up. The step is kept for the tab (`sessionStorage`), shown on `<html data-g-motion="1|2|3">` for the page's CSS, read with `Glass.morph.motion()` and set with `Glass.morph.motion(n)`.

**Morph's animations are CSS.** What comes in gets `.g-morph-enter`, what goes `.g-morph-ghost` (glass-morph.css); their timing is in custom properties that inherit (`--g-morph-d` when, `--g-morph-enter` / `--g-morph-run` how long). So a page decides in its own CSS what of the element moves: a fading element is a backdrop root, so glass (`backdrop-filter`) inside a wrapper that fades blurs nothing until the end; let the glass fade itself: `a.g-morph-enter { animation: none !important } a.g-morph-enter > article { animation: g-morph-in var(--g-morph-enter) ease-out var(--g-morph-d) backwards }`. `Glass.morphSkip = 'selector'` names parts that are not content for it (a UI kit's own widgets; glass-ui.js sets its own). What goes fades out in its own parent, out of the flow, under what stays; one that something comes over (the new one of its place, a row that glides there) is hidden the moment that shows, without its slide: new content is often glass, and the old one would be seen through it. Selectors still see it there (`:has()`, `:last-child`, `:empty`), so each update checks that what stays stands where it will stand once the ghosts are gone, and where it would not, the ghosts of that parent go at once instead of fading: nothing jumps at the end. A page that wants those rows to fade too writes the selector so that it skips them (`:not(.g-morph-ghost)`). While the page scrolls (the window or any box in it, within 200 ms of the last scroll event) nothing is animated: what changes then is drawn for the scroll (a virtual list writing the rows that come into view, rows loaded near the end, a panel showing what came under the still pointer).

### Appearance

<table>
<tr>
<td width="34%" valign="top"><img src="docs/appearance.webp" alt="Appearance panel" width="100%"></td>
<td valign="top">

An optional settings panel (`glass-appearance.css` / `.js`) that the demo uses to restyle the page live:

- **Background**: a scene from the set, or your own image
- **Accent colour** and **liquid colour**
- **Liquid speed**: still, calm, mid, lively
- **Glass blur** and **glass opacity**
- **Reset** to defaults

</td>
</tr>
</table>

Also in the demo, without screenshots here:

- **[Type](https://sanprojects.github.io/glass-ui/#type)**: styles for `h1`…`small` and `g-prose`, with a font and language switcher.
- **Empty state**: `<div class="g-empty" data-icon="inbox-fill"><h4>Title</h4><p>Hint</p></div>`, a centred glyph with a title and a hint in one quiet colour, for a search with no results or an error page. What to do next goes last, in `<div class="g-empty__bar">` (buttons, or a form with a field). Alone on a page, in `<div class="g-shell g-shell--tools" data-bare><section>…`, it stands on the background without a panel, and on a phone its bar is at the bottom. Glyphs made for it: `compass-fill`, `hand-fill`, `triangle-alert-fill`, `clock-fill`, `wifi-off-fill`, `inbox-fill`, `lock-fill`.
- **Message**: `<div class="g-alert" data-icon="triangle-alert" data-tone="warning" role="status">Text with <b>emphasis</b>.</div>`, an icon and a text inside the page; `data-tone` is `warning`, `danger` or `success`, no tone is neutral.
- **[Tokens](https://sanprojects.github.io/glass-ui/#tokens)**: `--g-accent`, `--g-fill`, `--g-blur`, `--g-radius-*` and more; override on `:root` or any container to retheme a region.

## Files

| File | Purpose |
|---|---|
| `glass-ui.css` / `.js` | the kit |
| `glass-morph.css` / `.js` | Morph: `Glass.morph`, `Glass.watch`, `data-g-morph` (works on its own too; `node bench/vs-auto-animate.mjs` compares it with auto-animate) |
| `glass-icons.css` | icon pack, used as `data-icon="name"` |
| `glass-ui-liquid.js` | optional animated background |
| `glass-tint.js` | optional: the browser's bars take the colour of the scene (`data-g-tint`) |
| `glass-waves.css` / `.js` | optional "Waves" background (`data-scene="waves"` on the scene, coloured by `--sc0..--sc4`; a panel chip with `data-tinted` keeps it when a colour is picked) |
| `glass-voice.js` | optional voice input: `<input data-g-voice>` in a `.g-input-wrap` gets a microphone where the browser has speech recognition (`data-lang`, `data-voice-label`, `data-voice-denied`) |
| `glass-mark.js` | optional marks on the words of a text, without a tag in it (CSS Custom Highlight API): `Glass.mark(root, word or function)`, `<article data-g-mark="word">`; the look is `::highlight(g-mark)` |
| `glass-span.js` | optional calendar-exact running time since or until a moment: `<time data-g-span datetime="…" data-zone="Europe/Moscow" data-parts="3">`, `Glass.span(ms, { zone, parts, lang })`. Needs `Temporal`; without it the page's own text stays |
| `glass-gpu.js` | optional WebGPU for a full-canvas shader, `Glass.gpu(wgsl, bytes)`; the Waves background uses it with `data-gpu` on the scene, WebGL otherwise |
| `glass-appearance.css` / `.js` | optional settings panel used by the demo |

Each file also ships as `.min.css` / `.min.js`.

**Gradient background across pages.** The WebGL gradient (`data-g-gradient`) goes on from page to page where it was: leaving a page stores its time and pose in `sessionStorage`, and an inline script right after the scene element puts that pose on it before the first paint, so the CSS gradient that stands until the WebGL one is built is the frame the last page left with:

```html
<div class="scene" id="scene" data-scene="gradient" data-g-gradient aria-hidden="true"></div>
<script>try{document.getElementById('scene').style.cssText+=(function(g){return g&&/^[\w\s:;.%#-]*$/.test(g.css)?g.css:''})(JSON.parse(sessionStorage.getItem('g-gradient')))}catch(e){}</script>
```

The CSS gradient of the scene draws what the WebGL one draws at its start (no shade over it, the `--gx`/`--gy` defaults of the demo), so the change from one to the other does not show.

**Browser bars in the scene's colour.** Safari 26 tints its top and bottom bars with the body's background colour, and the bottom one with a fixed box at the bottom edge when there is one. `data-g-tint` on the scene (with `glass-tint.js`) keeps the body's colour equal to the scene's pixel at the top left of the screen (the analytic gradient, the liquid canvas, the waves, a photo or the scene's own colour, with its shade), in `body.style.backgroundColor` and `meta[name=theme-color]`, and gives `.g-tint-edge` (optional: a masked 12px box at the bottom; with it Safari 27 paints a solid strip under its toolbar, without it the page shows through) the pixel at the bottom left. Both are stored in `sessionStorage` so the next page paints its bars in them from the start:

```html
<div class="scene" id="scene" data-scene="gradient" data-g-gradient data-g-tint aria-hidden="true"></div>
<div class="g-tint-edge" aria-hidden="true"></div>
<script>try{var c=sessionStorage.getItem('g-tint'),b=sessionStorage.getItem('g-tint-bottom'),x=/^#[0-9a-f]{6}$/i;if(x.test(c))document.body.style.backgroundColor=c;if(x.test(b))document.currentScript.previousElementSibling.style.backgroundColor=b}catch(e){}</script>
```

The colour is read again when the scene or the theme changes and once a second while the page is visible (the gradient drifts).

**`glass-load.json`** lists the files in the order a page links them (the cascade) and how: `block` (the first paint waits for it), `late` (icons: custom properties only, so the first paint does not wait for it and nothing moves when it comes; linked as above) and `defer` (scripts). A page that generates its `<head>` reads it instead of listing the files by hand; `test/load.test.mjs` keeps it complete and keeps a late file paint-only.

## Good to know

- **Spacing** is one rhythm owned by the parent (`gap`), children carry no outer margin: `--g-gap` (16px) between neighbours, `--g-gap-inner` (8px) inside one component, `--g-inset` (16px) a control's side padding, `--g-pad` (24px) container padding. A bare `div` / `section` / `aside` that holds a kit block (alert, list, table, card, form...) becomes a stack by itself: one column, `--g-gap` between its children (zero specificity, so a container with a layout of its own is never spaced twice). Documented exceptions: optical alignment of icons, the card media bleed, menu separators and `.g-prose`. `test/spacing.test.mjs` measures the gaps in the demo and fails on off-rhythm values.
- **Type scale** is seven steps: `--g-fs-caption` 12, `-footnote` 13, `-subhead` 15 (controls), `-body` 17 (running text), `-title3` 20, `-title1` 28, `-title-lg` 34. Use the tokens, not px values; sizes in `em` (inline code, math) stay relative to their text.
- **Fonts** are not shipped. The kit uses the platform's UI font (SF Pro on Apple, Segoe UI on Windows, Roboto on Android): no download, no render-blocking font CSS. Set `--ui-font` (or `--g-font`) to use your own.
- **Icons** are a subset of [Lucide](https://lucide.dev) (ISC licence, © Lucide Contributors), generated into `glass-icons.css`. Add your own as described in that file.
- **Browsers:** current evergreen browsers.

## Tests

```sh
npm i
npx playwright install chromium
npm test
```

`npm test` runs the parts of the test files side by side on a faster clock; `npm test page` runs one file, `npm test -- -t dialog` the tests with that word in their name. `npm run test:real` runs the same files one test after another on the real clock.

`npm run test:visual` compares how the demo page looks, section by section (dark, light, phone), with the pictures in `test/visual/`; it is not a part of `npm test`. A section that changed is named, and its `.diff.webp` shows where in red. `UPDATE_VISUAL=1 npm run test:visual` takes the new look: commit the pictures with the change. They are of macOS and its system font: elsewhere take your own first.

## Licence

MIT
