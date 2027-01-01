/*!
 * Glass UI - optional voice input. Include after glass-ui.js.
 *
 *   <div class="g-input-wrap"><input type="search" placeholder="Search" data-g-voice></div>
 *
 * A microphone at the end of an empty field: a press listens, the words show as they are said, the last ones are typed into the field (one `input`
 * event, so a form that answers as it is typed in does). Another press, Escape or a pause ends it. With a value in the field the clear cross has the place.
 * A browser without speech recognition gets no button. Where the browser can recognise on the device it does; otherwise its maker's service gets the sound.
 *   data-lang="ru-RU"       the language, by default the page's
 *   data-voice-label="..."  the name of the button, data-voice-denied="..." what is said when the microphone is not allowed
 */
(function (G) {
	'use strict';
	var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
	if (!G || !SR) return;
	var live = null;
	function voice(input) {
		var wrap = input.parentNode;
		if (!wrap || !wrap.classList.contains('g-input-wrap') || wrap.querySelector('.g-voice')) return;
		var b = document.createElement('button');
		b.type = 'button'; b.className = 'g-input-end g-voice'; b.setAttribute('data-icon', 'mic'); b.setAttribute('data-g-part', '');
		b.setAttribute('aria-label', input.getAttribute('data-voice-label') || 'Voice input'); b.setAttribute('aria-pressed', 'false');
		b.addEventListener('click', function () { if (live) live.stop(); else listen(input, b); });
		input.after(b);
	}
	async function listen(input, b) {
		var r = live = new SR(), was = input.value, said = '';
		r.lang = input.getAttribute('data-lang') || document.documentElement.lang || navigator.language; r.interimResults = true;
		function esc(e) { if (e.key === 'Escape') { said = ''; r.abort(); } }
		r.onresult = function (e) {
			said = Array.prototype.map.call(e.results, function (x) { return x[0].transcript; }).join('').trim().replace(/[.!?\u2026]+$/, '');
			input.value = said;
		};
		r.onerror = function (e) { if (e.error === 'not-allowed' && G.toast) G.toast({ title: input.getAttribute('data-voice-denied') || 'The microphone is not allowed', variant: 'warning' }); };
		r.onend = function () {
			live = null; b.setAttribute('aria-pressed', 'false'); document.removeEventListener('keydown', esc);
			input.value = said || was;
			if (said) { input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); }
		};
		b.setAttribute('aria-pressed', 'true'); document.addEventListener('keydown', esc);
		try { if (SR.available && await SR.available({ langs: [r.lang], processLocally: true }) === 'available') r.processLocally = true; } catch (e) { /* only the remote one */ }
		try { r.start(); } catch (e) { r.onend(); }
	}
	function init(root) { Array.prototype.forEach.call((root || document).querySelectorAll('input[data-g-voice]'), voice); }
	G.voice = init;
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { init(); }); else init();
})(window.Glass);
