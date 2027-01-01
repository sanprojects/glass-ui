/*!
 * Glass UI - optional: time since or until a moment in calendar units, kept running. Include after glass-ui.js.
 *
 *   <time data-g-span datetime="1986-08-03T12:00:00+04:00" data-zone="Europe/Moscow" data-parts="6">40 years ...</time>
 *
 * Years, months, days, hours, minutes and seconds on the calendar of data-zone (by default the visitor's), in the language of the page: months of
 * 28 to 31 days and days of 23 and 25 hours are counted as they are (Temporal). data-parts: how many units at most, zero units are left out.
 * Without Temporal the text stays as the page wrote it, and the element has no data-g-ready: a page with a clock of its own goes on with it.
 */
(function (G) {
	'use strict';
	var T = window.Temporal, UNITS = ['year', 'month', 'day', 'hour', 'minute', 'second'], timer = 0;
	if (!G || !T) return;
	/* Glass.span(at, { zone, parts, lang, now }): the words; at and now in ms */
	function span(at, o) {
		o = o || {};
		var zone = o.zone || T.Now.timeZoneId(), now = o.now == null ? Date.now() : o.now;
		var z = function (ms) { return T.Instant.fromEpochMilliseconds(Math.floor(ms / 1000) * 1000).toZonedDateTimeISO(zone); };
		var d = z(Math.min(at, now)).until(z(Math.max(at, now)), { largestUnit: 'year' }), out = [];
		UNITS.forEach(function (u) { var n = d[u + 's']; if (n && out.length < (o.parts || 6)) out.push(n.toLocaleString(o.lang, { style: 'unit', unit: u, unitDisplay: 'long' })); });
		return out.join(' ') || (0).toLocaleString(o.lang, { style: 'unit', unit: 'second', unitDisplay: 'long' });
	}
	function draw(n) {
		var at = Date.parse(n.getAttribute('datetime')); if (isNaN(at)) return;
		try { var t = span(at, { zone: n.getAttribute('data-zone'), parts: +n.getAttribute('data-parts'), lang: document.documentElement.lang || undefined }); } catch (e) { return; }   /* a zone it does not know */
		if (n.textContent !== t) n.textContent = t;
		n.setAttribute('data-g-ready', '');
	}
	function tick() {
		clearTimeout(timer);
		if (document.hidden) return;
		document.querySelectorAll('time[data-g-span]').forEach(draw);
		timer = setTimeout(tick, 1005 - Date.now() % 1000);
	}
	G.span = span;
	document.addEventListener('visibilitychange', tick);
	tick();
})(window.Glass);
