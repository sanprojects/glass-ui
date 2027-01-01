/*!
 * Glass UI - optional marks on the words of a text. Include after glass-ui.js.
 *
 *   Glass.mark(root, match)   every word inside root that match takes is marked; match: a word, or a function (word) -> true / false.
 *                             Called again for the same root it marks anew; without a match it takes the marks off. Gives the number of words marked
 *   <article data-g-mark="word">   the same for a page without a script of its own
 *
 * One word, not a phrase; with a hyphen in it ("well-known") it is tried whole, then by its parts. The word comes in lower case, without stress marks, with e for the Russian yo. Nothing is put into the page (CSS Custom Highlight API): no tags, so a selection,
 * a copy, a morph and the events of the text stay as they are. A browser without the API shows the plain text. The look is ::highlight(g-mark) in glass-ui.css.
 */
(function (G) {
	'use strict';
	if (!G) return;
	var can = window.Highlight && window.CSS && CSS.highlights && window.StaticRange, all = can && new Highlight(), of = new WeakMap();
	function plain(word) { return word.replace(/[\u0300\u0301\u00ad]/g, '').toLowerCase().replace(/\u0451/g, '\u0435'); }
	function mark(root, match) {
		if (!can || !root) return 0;
		(of.get(root) || []).forEach(function (r) { all.delete(r); });
		of.delete(root);
		all.forEach(function (r) { if (!r.startContainer.isConnected) all.delete(r); });   /* of a text that has left the page */
		if (!match) return 0;
		var want = typeof match === 'function' ? null : plain(String(match).trim()), seen = new Map(), ranges = [], n, m;
		var WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}\u00ad]*(?:[-'\u2019][\p{L}\p{N}][\p{L}\p{N}\p{M}\u00ad]*)*/gu, PART = /[^-'\u2019]+/g;
		function takes(s) { var w = plain(s), yes = seen.get(w); if (yes === undefined) seen.set(w, yes = want === null ? !!match(w) : w === want); return yes; }   /* a text has far fewer different words than words */
		function add(at, s) { ranges.push(new StaticRange({ startContainer: n, startOffset: at, endContainer: n, endOffset: at + s.length })); }
		var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, function (t) { return t.parentNode.closest('script, style, textarea') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; });
		while ((n = walk.nextNode())) {
			WORD.lastIndex = 0;
			while ((m = WORD.exec(n.data))) {
				if (takes(m[0])) { add(m.index, m[0]); continue; }
				if (!/[-'\u2019]/.test(m[0])) continue;
				for (var p of m[0].matchAll(PART)) if (takes(p[0])) add(m.index + p.index, p[0]);   /* a word with a hyphen: as a whole, else its parts */
			}
		}
		ranges.forEach(function (r) { all.add(r); });
		if (ranges.length) { of.set(root, ranges); CSS.highlights.set('g-mark', all); }
		return ranges.length;
	}
	G.mark = mark; mark.plain = plain;
	function init() { document.querySelectorAll('[data-g-mark]').forEach(function (e) { mark(e, e.getAttribute('data-g-mark')); }); }
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.Glass);
