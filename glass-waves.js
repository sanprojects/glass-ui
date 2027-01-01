/* The "Waves" background (#scene[data-scene="waves"]): slow flowing swells of colour with thin light contour lines running along them, drawn by a fragment shader.
   Own code: warped fractal noise, the contour lines are the iso-lines of that noise field. It takes the colours the Appearance panel sets on the scene (--sc0 the dark ground, --sc1..--sc4),
   so the picked background colour and the tone follow. Draws only while the scene is "waves" and the page is visible; WebGL 2 is needed, without it the CSS gradient (site.css) stays. */
(function () {
	'use strict';
	var scene = document.getElementById('scene');
	if (!scene) return;
	var STOCK = ['#1d2b52', '#5ea0ff', '#ff9ec2', '#46d1c1', '#a78bfa'];
	var VS = '#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
	var FS = '#version 300 es\nprecision highp float;\n' +
		'uniform vec2 uRes;uniform float uE;uniform float uT;uniform vec3 uC[5];out vec4 o;\n' +
		'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' +
		'float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.)),f.x),f.y);}\n' +
		'float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<4;i++){s+=a*vn(p);p=m*p;a*=.5;}return s;}\n' +
		'void main(){\n' +
		' vec2 uv=(gl_FragCoord.xy-vec2(0.,uE))/uRes;vec2 p=(uv-.5)*vec2(uRes.x/uRes.y,1.)*1.5;float t=uT*.0015;\n' +
		' vec2 q=vec2(fbm(p+vec2(0.,t)),fbm(p+vec2(5.2,1.3)-t));\n' +
		' vec2 r=vec2(fbm(p+2.5*q+vec2(1.7,9.2)+t*1.3),fbm(p+2.5*q+vec2(8.3,2.8)-t));\n' +
		' float n=fbm(p+2.5*r);float m=fbm(p*.6+r+t);\n' +
		' vec3 c=mix(uC[0],uC[1],smoothstep(.1,.6,m));\n' +
		' c=mix(c,uC[2],smoothstep(.45,.9,length(q))*.5);\n' +
		' c=mix(c,uC[3],smoothstep(.5,.95,r.x)*.35);\n' +
		' float k=3.4,d=abs(fract(n*k)-.5)/k,e=.004,gr=length(vec2(fbm(p+2.5*r+vec2(e,0.))-n,fbm(p+2.5*r+vec2(0.,e))-n))/e*1.5/540.+3e-3,ds=d/gr;\n' +
		' float g=exp(-ds*.1)*.25+exp(-ds*.3)*.45+exp(-ds*.9)*.5;g=min(g,.8);\n' +
		/* on a pale ground (the light theme) added light burns out to white and the dark edges look dirty: the lines only fade towards white there, and there is no vignette */
		' if(dot(uC[0],vec3(1./3.))>.6)c=mix(c,vec3(1.),g*.7);\n' +
		' else{c+=mix(uC[4],vec3(1.),.3)*g*(.4+.6*smoothstep(.1,.6,m));c*=1.-.3*dot(uv-.5,uv-.5)*2.;}\n' +
		' c+=(h(gl_FragCoord.xy+uT)-.5)/255.;\n' +
		' o=vec4(c,1.);}';

	var cv = null, gl = null, prog, loc, off = null, acc = 0, cols = null, colsAt = 0, saveAt = 0, saveTimer = 0, savedR = -1, watch = 0, soft = false;
	/* where the last page (or this one before a reload) left off: its time and its last frame (a small JPEG) are kept in localStorage (it is shared by tabs, so a link opened in a new tab goes on too); the time is taken up here, and the frame is painted
	   before the first paint by an inline script after the scene (--g-waves-poster), so the background goes on from the same moment instead of starting over */
	var KEY = 'g-waves';
	var SLOW = .5;   /* Waves drift at half the kit speed (Calm was too quick for them); every speed step scales with it */
	/* One phase for every page and tab: the record is a line, { t: the time at the moment `at`, r: how fast it runs (the kit speed times SLOW) }, so the time NOW is t + (now - at) * r on any page, whenever it was opened
	   and however long a tab sat hidden. A page that is drawing writes the line (its own time at this moment), the others take it up (the storage event, or when the tab is shown again); a hidden page never writes (it would
	   put a stale time under a fresh `at`). A record without `at` (the old format) is a plain time. */
	function rate() { var k = window.Glass && Glass.scene && Glass.scene.speed ? Glass.scene.speed() : 1; return (typeof k === 'number' ? k : 1) * SLOW; }
	function phase(P) { return P && typeof P.t === 'number' ? (typeof P.at === 'number' && typeof P.r === 'number' ? P.t + Math.max(0, Date.now() - P.at) / 1000 * P.r : P.t) : null; }
	function adopt() { try { var t = phase(JSON.parse(localStorage.getItem(KEY))); if (t !== null) { acc = t; return true; } } catch (e) {} return false; }
	/* no record yet (first visit, cleared storage, another browser): start from the Unix clock, not from a fixed number, so the first phase is the same on every device that starts at the default speed; the time runs at SLOW per second, like the clock,
	   and wraps every 20000 s so the shader's float stays precise */
	function epoch() { return (Date.now() / 1000 % 20000) * SLOW; }
	if (!adopt()) acc = epoch();
	/* a phone draws the page under its bars too (Safari 26: the window's height is only what is between them): the canvas goes on by EDGE px past both
	   ends of the window, the same field continued, or a flat strip of the ground shows there. The scene is taller than that and clips the rest */
	var EDGE = navigator.maxTouchPoints ? 120 : 0;
	var SCALE = .5;   /* the field is soft: half the pixels are enough, the browser smooths it up */

	function rgb(s) {
		var m = /^#([0-9a-f]{6})$/i.exec((s || '').trim());
		if (m) { var n = parseInt(m[1], 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
		m = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/.exec(s || '');
		return m ? [m[1] / 255, m[2] / 255, m[3] / 255] : null;
	}
	function colours() {
		var now = performance.now();
		if (cols && now - colsAt < 400) return cols;
		var cs = getComputedStyle(scene), out = [];
		for (var i = 0; i < 5; i++) out.push(rgb(cs.getPropertyValue('--sc' + i)) || rgb(STOCK[i]));
		colsAt = now; return cols = out;
	}
	function shader(type, src) {
		var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
		return s;   /* a shader that did not compile fails the link: asking here would wait for it */
	}
	/* The shader takes the driver 50-150 ms the first time it meets it (a first visit); asked for the result at once, the page stands still for all of it. So the link is only started here and polled
	   (KHR_parallel_shader_compile; without it the answer is asked for at once, as before), and the poster stays until it is done.
	   data-gpu on the scene: the same picture by WebGPU when glass-gpu.js is on the page and the browser has it; else by WebGL. */
	var live = false, pend = 0, gpu = null, tried = false, dot = null;
	/* a throw half way (a context the browser has already lost: createShader gives null and shaderSource throws, iOS 16 on /balda,
	   19.11.2026) must not leave a canvas with no uniforms behind: the next start() would take it as built and draw() would read loc.res of undefined */
	function build() {
		if (!tried && scene.hasAttribute('data-gpu') && window.Glass && Glass.gpu) {
			tried = true; pend = 1;
			Glass.gpu(Glass.gpu.waves, 96, ungpu).then(function (g) {   /* the device is lost: the next start() is WebGL */
				pend = 0;
				if (g) { gpu = g; cv = g.canvas; cv.className = 'waves-canvas'; cv.setAttribute('aria-hidden', 'true'); live = true; }
				sync();
			});
			return false;
		}
		try { if (make() || pend) return live; } catch (e) {} cv = gl = null; return false;
	}
	function ungpu() {   /* the device is lost, or its picture cannot be read: its canvas goes, WebGL draws from here on */
		if (!gpu) return;
		if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
		gpu = cv = null; live = false; sync();
	}
	function make() {
		cv = document.createElement('canvas');
		cv.className = 'waves-canvas'; cv.setAttribute('aria-hidden', 'true');
		gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
		/* a software rasteriser (SwiftShader, llvmpipe: no GPU, headless browsers, speed-test bots) runs this shader on the CPU and blocks the main thread for seconds; the CSS gradient stays there */
		if (gl) { var ex = gl.getExtension('WEBGL_debug_renderer_info'), rn = ex ? String(gl.getParameter(ex.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|software|softpipe/i.test(rn)) { soft = true; gl = null; } }
		var vs = gl && shader(gl.VERTEX_SHADER, VS), fs = gl && shader(gl.FRAGMENT_SHADER, FS);
		if (!vs || !fs) { cv = gl = null; return false; }
		prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
		var px = gl.getExtension('KHR_parallel_shader_compile');
		if (!px) return linked();
		(function poll() {
			pend = 0;
			if (!gl) return;
			if (!gl.isContextLost() && !gl.getProgramParameter(prog, px.COMPLETION_STATUS_KHR)) { pend = setTimeout(poll, 16); return; }
			try { if (!linked()) soft = true; } catch (e) { cv = gl = null; soft = true; }
			sync();
		})();
		return live;
	}
	function linked() {
		if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { cv = gl = null; return false; }
		gl.useProgram(prog);
		var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
		var a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
		loc = { res: gl.getUniformLocation(prog, 'uRes'), e: gl.getUniformLocation(prog, 'uE'), t: gl.getUniformLocation(prog, 'uT'), c: gl.getUniformLocation(prog, 'uC') };
		cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); }, false);
		return live = true;
	}
	function size() {
		/* one size on every page: the window's, whatever the scene around it (the home page's is taller), centred; the browser stretches the small picture up */
		var w = Math.max(2, Math.round(innerWidth * SCALE)), h = Math.max(2, Math.round((innerHeight + 2 * EDGE) * SCALE));
		cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 2 * EDGE + 'px';
		if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
	}
	function draw() {
		if (!live || !cv || !cv.parentNode) return false;
		size();
		if (gpu) {
			var u = new Float32Array(24); u.set([cv.width, cv.height - 2 * EDGE * SCALE, EDGE * SCALE, acc]);
			colours().forEach(function (c, i) { u.set(c, 4 + i * 4); });
			gpu.draw(u); return true;
		}
		gl.viewport(0, 0, cv.width, cv.height);
		gl.uniform2f(loc.res, cv.width, cv.height - 2 * EDGE * SCALE);
		gl.uniform1f(loc.e, EDGE * SCALE);
		gl.uniform1f(loc.t, acc);
		gl.uniform3fv(loc.c, new Float32Array(colours().reduce(function (a, c) { return a.concat(c); }, [])));
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		return true;
	}
	/* the kit's shared timer (Glass.scene: one clock and one speed for every animated background; speed 0 = still) calls this with the seconds already times the speed */
	/* the poster is only the picture of the colours it was drawn with: the ground it was saved over is recorded, and a poster of another ground is not shown */
	function ground() { var c = getComputedStyle(cv.parentNode); return c.getPropertyValue('--sc0').trim() + c.getPropertyValue('--sc1').trim() + document.documentElement.getAttribute('data-theme'); }
	function save(force) {
		saveTimer = 0;
		if ((!force && document.hidden) || !cv || !cv.parentNode || !draw()) return;
		try { savedR = rate(); localStorage.setItem(KEY, JSON.stringify({ t: acc, at: Date.now(), r: savedR, k: ground(), u: cv.toDataURL('image/jpeg', .72), w: innerWidth, h: innerHeight, e: EDGE })); saveAt = performance.now(); } catch (e) {}
	}
	function later() { if (!saveTimer) saveTimer = setTimeout(save, 600); }
	function step(dt) { cols = null; acc += dt * SLOW; var ok = draw(); if (ok && performance.now() - saveAt > 6000) later(); return ok; }
	/* the colours (--sc0..4) come from an inline script that runs after this file: drawing before that would paint the stock palette (a bluish-pink flash, like Aurora) and save it as the poster;
	   the poster / CSS ground stays until they are there (the style observer calls sync again), and a page that never sets them gets the stock palette once it has loaded */
	function haveColours() { return getComputedStyle(scene).getPropertyValue('--sc1').trim() !== '' || document.readyState === 'complete'; }
	var reduce = matchMedia('(prefers-reduced-motion: reduce)');
	/* data-still="(pointer: coarse)" on the scene: where this media query is true the background is the poster or the plain ground, nothing is drawn. Every frame of a moving
	   background is blurred again under all the glass, and a weak phone answers a press only after the frames it has in hand (up to 7 s, 01.01.2027) */
	var still = matchMedia(scene.getAttribute('data-still') || 'not all');
	/* the colour [r, g, b] 0..1 at a point of the window (glass-tint.js: the browser's bars take it); null when the waves are not drawn */
	function pixel(x, y) {
		if (!cv || !cv.parentNode || (gl && gl.isContextLost()) || !draw()) return null;
		var r = cv.getBoundingClientRect(), d = new Uint8Array(4);
		if (!r.width || !r.height) return null;
		var px = Math.min(cv.width - 1, Math.max(0, Math.floor((x - r.left) / r.width * cv.width))), py = Math.min(cv.height - 1, Math.max(0, Math.floor((1 - (y - r.top) / r.height) * cv.height)));
		if (gpu) {   /* read in the task that drew it, through a 2D canvas: a WebGPU buffer comes back only later */
			dot = dot || document.createElement('canvas').getContext('2d', { willReadFrequently: true }); dot.canvas.width = dot.canvas.height = 1;
			try { dot.drawImage(cv, px, cv.height - 1 - py, 1, 1, 0, 0, 1, 1); d = dot.getImageData(0, 0, 1, 1); } catch (e) { d = null; }
			if (!d) { ungpu(); return null; }   /* Chrome 159 on some Android phones gives null here, 01.01.2027 */
			d = d.data;
			return [d[0] / 255, d[1] / 255, d[2] / 255];
		}
		gl.readPixels(px, py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
		return [d[0] / 255, d[1] / 255, d[2] / 255];
	}
	scene.__waves = { pixel: pixel, kind: function () { return still.matches ? 'still' : live ? (gpu ? 'gpu' : 'gl') : ''; } };
	function start() {
		if (!haveColours()) return;
		if (reduce.matches || still.matches) return;   /* PERF: CSS poster, no WebGL */
		if (soft || pend || (!live && !build()) || !live) return;   /* still being built: sync() comes again when it is */
		if (!cv.parentNode) scene.appendChild(cv);
		scene.classList.add('is-waves');
		draw(); later();
		if (!off && window.Glass && Glass.scene) off = Glass.scene.add(step);
		if (!watch) watch = setInterval(function () { if (rate() !== savedR) later(); }, 1000);   /* a speed picked in the panel changes the line: write it */
	}
	function stop() {
		if (off) off(); off = null;
		clearInterval(watch); watch = 0;
		scene.classList.remove('is-waves');
		if (cv && cv.parentNode) cv.parentNode.removeChild(cv);
	}
	function sync() { cols = null; if (cv) later(); scene.getAttribute('data-scene') === 'waves' ? start() : stop(); }   /* also on the style: a picked colour sets --sc0..4 there, and a still scene must repaint */

	[reduce, still].forEach(function (q) { if (q.addEventListener) q.addEventListener('change', function () { stop(); sync(); }); });
	new MutationObserver(sync).observe(scene, { attributes: true, attributeFilter: ['data-scene', 'style'] });
	window.addEventListener('resize', function () { cols = null; draw(); });
	sync();
	window.addEventListener('load', sync);
	function leave(force) { clearTimeout(saveTimer); save(force === true); }
	window.addEventListener('pagehide', function () { leave(); });
	document.addEventListener('visibilitychange', function () {   /* the frame and the time of this very moment; on return the time of the others */
		if (document.visibilityState === 'hidden') leave(true); else if (adopt() && cv) draw();
	});
	/* Reset in Appearance: the stored time and frame are gone, so this page starts over from the Unix clock with no frame of the old colours */
	window.addEventListener('g:reset', function () { clearTimeout(saveTimer); saveTimer = 0; try { localStorage.removeItem(KEY); } catch (e) {} acc = epoch(); scene.style.removeProperty('--g-waves-poster'); scene.style.removeProperty('--g-waves-poster-size'); cols = null; if (cv) draw(); });
	window.addEventListener('storage', function (e) { if (e.key === KEY && !document.hidden && adopt() && cv) draw(); });
})();
