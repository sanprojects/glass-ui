/*!
 * Glass UI — optional liquid WebGL background. Include after glass-ui.js.
 * Adds Glass.liquid(host, opts) and auto-mounts every [data-g-liquid]; and a WebGL gradient for every [data-g-gradient].
 */
(function (G) {
  'use strict';
  if (!G || !G.scene) return;   /* an older glass-ui.js (a tab or cache that holds the page of another build) has no Glass.scene: no background, no error */
  /* Liquid background (WebGL, very slow, pauses when hidden) ----------
   * <div class="g-liquid" data-g-liquid data-speed="0.012"><i></i><i></i><i></i><i></i></div>
   * Own palette: data-colors="#dark,#mid,#light,#accent" and data-light="#highlight" (see .g-liquid--gold).
   * Renders a small canvas (about 40% size) at a low frame rate. It stops when the tab is hidden,
   * when the element is off screen or display:none, and when the user prefers reduced motion
   * (one still frame is drawn). If WebGL is unavailable the CSS blobs inside stay as a fallback. */
  var LQ_FRAG = '#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n' +
    'uniform vec2 r; uniform float t; uniform vec3 c0,c1,c2,c3,lc;\n' +
    'float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }\n' +
    'float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y); }\n' +
    'float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<3;i++){ v+=a*noise(p); p=p*2.03+vec2(1.7,9.2); a*=.5; } return v; }\n' +
    'float H(vec2 p){ vec2 q=vec2(fbm(p+vec2(0.,t*.6)),fbm(p+vec2(5.2,1.3)-t*.5)); return fbm(p+2.2*q+t*.3); }\n' +
    'void main(){ vec2 uv=gl_FragCoord.xy/r; vec2 p=(uv-.5)*vec2(r.x/r.y,1.)*1.9; float e=.012;\n' +
    ' float h=H(p), hx=H(p+vec2(e,0.)), hy=H(p+vec2(0.,e));\n' +
    ' vec3 n=normalize(vec3((h-hx)/e*.55,(h-hy)/e*.55,1.));\n' +
    ' vec3 col=mix(c0,c1,smoothstep(.2,.55,h)); col=mix(col,c2,smoothstep(.45,.8,h)*.9); col=mix(col,c3,smoothstep(.2,.0,h)*.6+(1.-uv.y)*.15);\n' +
    ' vec3 hf=normalize(normalize(vec3(-.5,.55,.65))+vec3(0.,0.,1.)); float d=max(dot(n,hf),0.);\n' +
    ' col+=lc*(pow(d,55.)*.42+pow(d,8.)*.12);\n' +
    ' gl_FragColor=vec4(col,1.); }';
  function hex3(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16) / 255, parseInt(h.substr(2, 2), 16) / 255, parseInt(h.substr(4, 2), 16) / 255]; }
  /* The GPU part of a background is built late: after the page has loaded, in idle time, and only for a background that is shown
     (a scene the visitor has not picked costs nothing). Until then the CSS fallback inside the host is what is seen, so the first paint never waits for a shader. */
  var idle = window.requestIdleCallback || function (f) { return setTimeout(f, 1); };
  function later(fn) {
    function go() { idle(fn, { timeout: 2000 }); }
    if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
  }
  /* one full-screen quad and the fragment shader `frag`: { gl, cv, pr } or null when there is no WebGL */
  function quad(frag) {
    var cv = document.createElement('canvas'); cv.className = 'g-liquid__canvas'; cv.setAttribute('aria-hidden', 'true');
    var gl = cv.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return null;
    function sh(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
    var vs = sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'), fs = sh(gl.FRAGMENT_SHADER, frag);
    if (!vs || !fs) return null;
    var pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    return { gl: gl, cv: cv, pr: pr };
  }
  /* Day cycle after the macOS dynamic wallpaper: dawn, noon, afternoon, dusk, night; [dark, mid, light] per keyframe at the hour DAYT (phase 0..1, 0 = 6:00), smoothstep between them */
  var DAY0 = [[[.04,.1,.2],[.3,.34,.5],[.88,.56,.56]], [[.03,.22,.4],[.04,.5,.78],[.7,.9,.97]], [[.12,.24,.3],[.2,.42,.58],[.96,.78,.5]], [[.1,.14,.25],[.52,.28,.3],[.95,.5,.4]], [[.01,.04,.1],[.08,.2,.34],[.2,.38,.55]]], DAYT = [0, .25, .42, .56, .8], DAY = DAY0;   /* DAY is DAY0 as the host's Glass.dayKeys filter (the tone of the Appearance panel) changed it */
  /* Glass.dayKeys(f): every colour [r,g,b] (0..1) of the day keyframes goes through f(colour, role, frame) (role 0 ground, 1 mid, 2 light; frame 0 dawn, 1 noon, 2 afternoon, 3 dusk, 4 night) so that the day follows the same tone as the picked colours; f = null puts the originals back. Every background is drawn again */
  function redrawAll() { Array.prototype.forEach.call(document.querySelectorAll('[data-g-gradient],[data-g-liquid]'), function (h) { if (h.__gradient) h.__gradient.redraw(); if (h.__duo) h.__duo(); if (h.__liquid) h.__liquid.redraw(); }); }
  G.dayKeys = function (f) { DAY = f ? DAY0.map(function (k, i) { return k.map(function (c, j) { return f(c, j, i); }); }) : DAY0; redrawAll(); };

  function dayAt(ph) {   /* keyframes around a phase and the eased blend between them */
    var n = DAYT.length, i0 = n - 1;
    for (var k = 0; k < n; k++) if (ph >= DAYT[k]) i0 = k;
    var i1 = (i0 + 1) % n, a = DAYT[i0], b = DAYT[i1] + (i1 ? 0 : 1), x = ph < a ? ph + 1 : ph, f = (x - a) / (b - a);
    return [i0, i1, f * f * (3 - 2 * f)];
  }
  var DAYLIFT = 0;   /* Glass.dayLift(v): 0..1 lightens the day cycle on every background (the light theme) */
  G.dayLift = function (v) { DAYLIFT = Math.max(0, Math.min(1, +v || 0)); redrawAll(); };
  function dayMix(ph, lift) {   /* [ground, mid, light] of the day cycle at phase 0..1, lifted toward white by `lift` and by the theme's */
    var d = dayAt(ph), i0 = d[0], i1 = d[1], f = d[2]; lift = 1 - (1 - (lift || 0)) * (1 - DAYLIFT);
    return [0, 1, 2].map(function (j) { return DAY[i0][j].map(function (v, n) { v = v + (DAY[i1][j][n] - v) * f; return v + (1 - v) * (lift || 0); }); });
  }
  function avg(a, b) { return a.map(function (v, n) { return (v + b[n]) / 2; }); }
  /* the five colours of the day at a phase: the one palette of the liquid (the first four), the gradient (all five) and the plain gradient (dayDuo) */
  function dayPal(ph, lift) { var m = dayMix(ph, lift); return [m[0], m[1], m[2], avg(m[0], m[1]), avg(m[1], m[2])]; }
  function dayDuo(ph) { var p = dayPal(ph); return [p[0], avg(p[1], p[2])]; }   /* [dark, light] */
  /* one clock for the day on every background (a full day in 280 s at speed 1) */
  var dayPh = .3, real = false;
  function nowPh() { var d = new Date(), h = d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; return (((h - 6) / 24) % 1 + 1) % 1; }   /* 6:00 dawn, 12:00 noon, 16:00 afternoon, 19:30 dusk, 1:00 night */
  /* a photo (or any other scene without its own colours) in the day cycle: --g-day-tint is the colour the scene's ::before multiplies over it (glass-appearance.css), white at noon */
  var DAYTINT = [[1, .84, .86], [1, 1, 1], [1, .94, .82], [1, .7, .62], [.34, .42, .7]], lastTint = '';
  function dayTint() {
    var d = dayAt(dayPh), a = DAYTINT[d[0]], b = DAYTINT[d[1]], v = 'rgb(' + a.map(function (q, n) { return Math.round((q + (b[n] - q) * d[2]) * 255); }).join(',') + ')';
    if (v === lastTint) return; lastTint = v;
    Array.prototype.forEach.call(document.querySelectorAll('[data-day][data-scene]'), function (h) { h.style.setProperty('--g-day-tint', v); });
  }
  G.scene.add(function (dt) { dayPh = real ? nowPh() : (dayPh + dt / 70) % 1; dayTint(); return false; });
  /* Glass.realTime(true): the day is the visitor's local time of day instead of the clock above */
  G.realTime = function (on) { real = !!on; if (real) dayPh = nowPh(); lastTint = ''; dayTint(); redrawAll(); };

  /* Glass.liquid(host, opts) returns its API at once; the canvas comes when the host is first on screen after load */
  function liquid(host, o) {
    if (!host) return null;
    if (host.__liquid) return host.__liquid;
    o = o || {};
    var speed = +(o.speed || host.getAttribute('data-speed') || 0.012);
    var attr = host.getAttribute('data-colors'), pal = o.colors || (attr ? attr.split(',').map(function (s) { return s.trim(); }) : ['#20485e', '#70bbe7', '#bcd2fd', '#76cad6']);
    var light = o.light || host.getAttribute('data-light') || '#fff8f2'; /* colour of the highlights */
    var day = host.hasAttribute('data-day'), lift = +host.getAttribute('data-day') || 0;   /* data-day="0..1": starts in the day cycle (the number lightens it) */
    var gl = null, cv, pr, uR, uT, uC, uL, failed = false;
    var acc = 3.7, off = null, running = false, visible = false, W = 0, H = 0;
    function paint(p, l) { gl.useProgram(pr); uC.forEach(function (u, i) { gl.uniform3fv(u, hex3(p[i])); }); gl.uniform3fv(uL, hex3(l)); }
    function paintDay() { var m = dayPal(dayPh, lift); uC.forEach(function (u, i) { gl.uniform3fv(u, m[i]); }); }
    function colours() { if (day) paintDay(); else paint(pal, light); }
    function build() {   /* false without WebGL: the CSS blobs inside stay as the fallback */
      var q = quad(LQ_FRAG); if (!q) return false;
      gl = q.gl; cv = q.cv; pr = q.pr;
      uR = gl.getUniformLocation(pr, 'r'); uT = gl.getUniformLocation(pr, 't');
      uC = ['c0', 'c1', 'c2', 'c3'].map(function (n) { return gl.getUniformLocation(pr, n); }); uL = gl.getUniformLocation(pr, 'lc');
      colours();
      host.insertBefore(cv, host.firstChild);
      var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { size(); if (!running) still(); }, 200); });
      /* back to the tab: draw the frame again at once. A tab that was away may have lost the canvas's picture, and the glass over it blurs whatever is there in the first frame */
      document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) still(); });
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); host.classList.remove('is-gl'); });
      host.classList.add('is-gl');
      return true;
    }
    function size() {
      var w = host.clientWidth || 1, h = host.clientHeight || 1, s = Math.min(.4, 720 / w);
      var nw = Math.max(64, Math.round(w * s)), nh = Math.max(64, Math.round(h * s));
      if (nw !== W || nh !== H) { W = cv.width = nw; H = cv.height = nh; gl.viewport(0, 0, W, H); }
    }
    function frame() {
      gl.uniform2f(uR, W, H); gl.uniform1f(uT, acc);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function still() { size(); frame(); }
    /* the shared timer of Glass.scene (one for every animated background, with one speed) calls this */
    function step(dt) {
      acc += dt * speed; if (day) paintDay();
      frame(); return true;
    }
    function stop() { running = false; if (off) off(); off = null; }
    function start() {
      if (running || !gl) return; still();
      if (!speed) return;
      running = true; off = G.scene.add(step);
    }
    function show(v) {
      visible = v;
      if (v && !gl && !failed) failed = !build();
      visible ? start() : stop();
    }
    later(function () {
      if (window.IntersectionObserver) new IntersectionObserver(function (e) { show(e[0].isIntersecting); }).observe(host); else show(true);
    });
    var api = {
      start: start, stop: stop,
      redraw: function () { if (gl) { colours(); if (!running) still(); } },
      setColors: function (p, l) { day = false; pal = p; light = l || light; if (gl) { paint(pal, light); if (!running) still(); } },
      setDay: function (on) { day = !!on; if (gl) { colours(); if (!running) still(); } },
      /* the colour at (u, v) of the canvas, 0..1 from its top left, or null before the canvas: a frame is drawn and read back in the same task (the buffer is not kept) */
      pixel: function (u, v) {
        if (!gl || !W) return null;
        var p = new Uint8Array(4); frame();
        gl.readPixels(Math.min(W - 1, Math.max(0, Math.floor(u * W))), Math.min(H - 1, Math.max(0, Math.floor((1 - v) * H))), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p);
        return [p[0] / 255, p[1] / 255, p[2] / 255];
      },
      canvas: function () { return gl ? cv : null; }
    };
    host.__liquid = api; return api;
  }
  G.liquid = liquid;
  G.mount('[data-g-liquid]', function (h) { liquid(h); });

  /* Gradient background (WebGL) ---------------------------------------
   * <div class="scene" data-scene="gradient" data-g-gradient style="--sc0:#20485e; --sc1:#70bbe7; --sc2:#bcd2fd; --sc3:#76cad6; --sc4:#a0ccfa">
   * The same four soft blobs as the CSS gradient, drawn by the GPU so the page can scroll and blur over it cheaply. The blobs drift slowly (the shared timer
   * of Glass.scene, one speed with the liquid). Colours come from --sc0 (ground) and --sc1..--sc4 (blobs); change them any time. It draws only while
   * data-scene="gradient" (or the attribute is absent), and is built after load the first time that is so: the CSS gradient is the first frame.
   * Adds .is-gl to the host so CSS can drop its own gradient; without WebGL the CSS one stays.
   * From page to page it goes on where it was: leaving a page stores its time and its pose (--gx1..--gy4, the colours --sc0..--sc4 when set) in
   * sessionStorage "g-gradient" as { t, css }; the next page puts css on the host before its first paint (an inline script right after it, README)
   * and the drift goes on from t. */
  var GR_FRAG = 'precision mediump float; uniform vec2 r; uniform vec3 c0,c1,c2,c3,c4; uniform vec4 b1,b2,b3,b4;\n' +
    'float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }\n' +
    'float a(vec4 b, vec2 uv){ return 1.-smoothstep(0.,1.,length((uv-b.xy)/b.zw)); }\n' +
    'void main(){ vec2 uv=vec2(gl_FragCoord.x/r.x,1.-gl_FragCoord.y/r.y);\n' +
    ' vec3 col=mix(c0,c4,a(b4,uv)); col=mix(col,c3,a(b3,uv)); col=mix(col,c2,a(b2,uv)); col=mix(col,c1,a(b1,uv));\n' +
    ' col+=(hash(gl_FragCoord.xy)-.5)*2./255.; gl_FragColor=vec4(col,1.); }';
  var GR_BLOBS = [[18, 12, 60, 50, .6], [88, 18, 50, 50, .6], [72, 92, 60, 60, .62], [10, 85, 40, 40, .6]],   /* centre x y %, radii %, where the fade ends: as in the CSS gradient */
    GR_T = [40, 50, 56, 45], GR_A = [[38, 30], [-34, 34], [-38, -28], [34, -34]], GR_OFF = [0, 20, 45, 10],   /* drift: half-period s, reach %, phase s */
    GR_DARK = ['#20485e', '#70bbe7', '#bcd2fd', '#76cad6', '#a0ccfa'], GR_LIGHT = ['#e8f6ff', '#79bfe8', '#d1e0fd', '#89cfda', '#add5fe'];
  function gradient(host) {
    if (!host) return null;
    if (host.__gradient) return host.__gradient;
    duoLive(host);   /* the plain gradient of the same scene host, below */
    var gl = null, cv, uR, uC, uB, ready = false, failed = false;
    var t = 0, W = 0, H = 0, off = null, visible = true, drift = GR_BLOBS.map(function () { return [0, 0]; });
    try { var kept = JSON.parse(sessionStorage.getItem('g-gradient')); if (kept && isFinite(kept.t)) t = +kept.t; } catch (e) {}
    function build() {   /* false without WebGL: the CSS gradient stays */
      var q = quad(GR_FRAG); if (!q) { failed = true; return false; }
      gl = q.gl; cv = q.cv;
      var U = function (n) { return gl.getUniformLocation(q.pr, n); }; uR = U('r'); uC = ['c0', 'c1', 'c2', 'c3', 'c4'].map(U); uB = ['b1', 'b2', 'b3', 'b4'].map(U);
      W = H = 0; host.insertBefore(cv, host.firstChild); host.classList.add('is-gl');
      cv.addEventListener('webglcontextlost', function (e) { e.preventDefault(); if (off) off(); off = null; host.classList.remove('is-gl'); cv.remove(); gl = null; });
      off = G.scene.add(step);
      return true;
    }
    function pal() {
      if (host.hasAttribute('data-day')) return dayPal(dayPh);   /* the day cycle */
      return (document.documentElement.getAttribute('data-theme') === 'light' ? GR_LIGHT : GR_DARK).map(function (c, i) { var v = host.style.getPropertyValue('--sc' + i).trim(); return hex3(/^#[0-9a-f]{6}$/i.test(v) ? v : c); });
    }
    function colours() { var p = pal(); uC.forEach(function (u, i) { gl.uniform3fv(u, p[i]); }); }
    /* what the shader draws at (u, v), 0..1 from the top left, worked out here (no read of the GPU, no grain): the colour of the bars (tint below) */
    function colorAt(u, v) {
      var c = pal(), col = c[0];
      pose();
      for (var i = 3; i >= 0; i--) {
        var b = GR_BLOBS[i], x = (u - (b[0] + drift[i][0]) / 100) / (b[2] / 100 * b[4]), y = (v - (b[1] + drift[i][1]) / 100) / (b[3] / 100 * b[4]),
          s = Math.min(1, Math.sqrt(x * x + y * y)), a = 1 - s * s * (3 - 2 * s), k = c[i + 1];
        col = col.map(function (q, n) { return q + (k[n] - q) * a; });
      }
      return col;
    }
    function size() {
      var w = cv.clientWidth || host.clientWidth || 1, h = cv.clientHeight || host.clientHeight || 1, s = Math.min(1, 1280 / w)   /* the canvas: CSS may draw it past the host */, nw = Math.max(64, Math.round(w * s)), nh = Math.max(64, Math.round(h * s));
      if (nw !== W || nh !== H) { W = cv.width = nw; H = cv.height = nh; gl.viewport(0, 0, W, H); gl.uniform2f(uR, W, H); }
    }
    function frame() {
      GR_BLOBS.forEach(function (b, i) { gl.uniform4f(uB[i], (b[0] + drift[i][0]) / 100, (b[1] + drift[i][1]) / 100, b[2] / 100 * b[4], b[3] / 100 * b[4]); });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    function on() { return host.getAttribute('data-scene') === null || host.getAttribute('data-scene') === 'gradient'; }
    function ease(s, p) { var k = ((s / p) % 2 + 2) % 2, u = k < 1 ? k : 2 - k; return u * u * (3 - 2 * u); }
    function pose() { GR_T.forEach(function (p, i) { var e = ease(t + GR_OFF[i], p); drift[i] = [GR_A[i][0] * e, GR_A[i][1] * e]; }); }
    function still() {
      if (!gl && !(ready && on() && !failed && build())) return;
      cv.style.display = on() ? '' : 'none'; if (!on()) return; size(); colours(); pose(); frame();
    }
    function step(dt) { if (!on() || !visible) return false; t += dt; size(); if (host.hasAttribute('data-day')) colours(); pose(); frame(); return true; }
    function keep() {   /* the pose this page leaves with: the next one starts from it */
      if (!on()) return;
      pose();
      var css = drift.map(function (d, i) { return '--gx' + (i + 1) + ':' + d[0].toFixed(2) + '%;--gy' + (i + 1) + ':' + d[1].toFixed(2) + '%;'; }).join('');
      for (var i = 0; i < 5; i++) { var v = host.style.getPropertyValue('--sc' + i).trim(); if (v) css += '--sc' + i + ':' + v + ';'; }
      try { sessionStorage.setItem('g-gradient', JSON.stringify({ t: t, css: css })); } catch (e) {}
    }
    window.addEventListener('pageswap', keep); window.addEventListener('pagehide', keep);
    new MutationObserver(still).observe(host, { attributes: true, attributeFilter: ['style', 'data-scene', 'data-day'] });
    new MutationObserver(still).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(host);
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(still, 200); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && visible) still(); });   /* see the liquid above */
    later(function () { ready = true; still(); });
    host.__gradient = { redraw: still, on: on, colorAt: colorAt, canvas: function () { return gl && on() ? cv : null; } };
    return host.__gradient;
  }
  G.gradient = gradient;
  G.mount('[data-g-gradient]', function (h) { gradient(h); });

  /* The plain gradient (data-scene="duo") lives too: its angle swings a little (--sda, the shared timer, 90 s a round), and with [data-day] on the scene its
   * two colours follow the day cycle (--sd0 dark, --sd1 light). The CSS reads var(--sda, 210deg) and falls back to the still gradient. */
  function duoLive(host) {
    var t = 0, visible = true;
    function put() {
      host.style.setProperty('--sda', (210 + 16 * Math.sin(t * Math.PI / 45)).toFixed(2) + 'deg');
      if (host.hasAttribute('data-day')) {
        var d = dayDuo(dayPh), c = function (a) { return 'rgb(' + a.map(function (v) { return Math.round(v * 255); }).join(',') + ')'; };
        host.style.setProperty('--sd0', c(d[0])); host.style.setProperty('--sd1', c(d[1]));
      }
    }
    function on() { return host.getAttribute('data-scene') === 'duo'; }
    G.scene.add(function (dt) { if (!on() || !visible) return false; t += dt; put(); return true; });
    host.__duo = function () { if (on()) put(); };
    new MutationObserver(function () { if (on()) put(); }).observe(host, { attributes: true, attributeFilter: ['data-scene', 'data-day'] });
    if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(host);
  }

  /* Colour of the bars (Safari 26 on iOS) -------------------------------
   * <div class="scene" data-g-gradient data-g-tint>
   * Safari tints its status bar and its toolbar with the page's background colour (the body's). With data-g-tint the body takes the colour of the
   * scene at the top left corner of the screen, so the bars go on from the background. The toolbar takes the colour of a fixed box at the bottom edge
   * when there is one: .g-tint-edge (made here when the page has none) is such a box, 12px tall (Safari skips a thinner one), hidden by a mask
   * (Safari still reads it; an opacity of 0 or a pseudo-element it does not), in the scene's colour at the bottom left: the gradient worked out from its blobs, the liquid
   * (a [data-g-liquid] shown in it) read back from its canvas, a photo (background center/cover) from a 1px canvas, else the scene's background colour;
   * under the scene's ::after when that is a plain linear-gradient (a shade). It follows the drift once a second while the page is shown and writes
   * only a colour that changed (and meta theme-color, for the browsers that read it). The last ones are kept in sessionStorage "g-tint" and
   * "g-tint-bottom": an inline script at the top of the body puts them on before the first paint (README), so a page change does not flash the stylesheet's colour.
   * With nothing to take (an image of another origin, a scene not drawn yet) the body keeps what it has. */
  function rgba(s) {   /* "rgb(1, 2, 3)" / "rgba(1, 2, 3, .5)" -> [r, g, b, a], 0..1 */
    var m = /rgba?\(([^)]+)\)/.exec(s || ''), p = m ? m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat) : [];
    return p.length < 3 ? null : [p[0] / 255, p[1] / 255, p[2] / 255, p.length > 3 ? p[3] : 1];
  }
  var PHOTOS = {};
  function photo(host, r, y0, done) {   /* the pixel of a center/cover background image at the screen's left edge, y0 px from its top; null while it loads (done runs then) */
    var cs = getComputedStyle(host), m = /url\((['"]?)(.*?)\1\)/.exec(cs.backgroundImage);
    if (!m || cs.backgroundSize !== 'cover' || cs.backgroundPosition !== '50% 50%') return null;
    var e = PHOTOS[m[2]];
    if (!e) { e = PHOTOS[m[2]] = { img: new Image() }; e.img.onload = function () { e.ok = true; done(); }; e.img.src = m[2]; return null; }
    if (!e.ok) return null;
    var at = [r.left, r.top, r.width, r.height, y0].join(), k = y0 ? 'bottom' : 'top', c = e[k] || (e[k] = {});   /* the last read of each edge is kept */
    if (c.at === at) return c.col;
    var w = e.img.naturalWidth, h = e.img.naturalHeight, s = Math.max(r.width / w, r.height / h),
      x = Math.min(w - 1, Math.max(0, (-r.left - (r.width - w * s) / 2) / s)), y = Math.min(h - 1, Math.max(0, (y0 - r.top - (r.height - h * s) / 2) / s));
    try {
      var cv = e.cv || (e.cv = document.createElement('canvas')); cv.width = cv.height = 1;
      var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(e.img, x, y, 1, 1, 0, 0, 1, 1);
      var d = cx.getImageData(0, 0, 1, 1).data; c.col = [d[0] / 255, d[1] / 255, d[2] / 255];
    } catch (err) { c.col = null; }   /* an image of another origin taints the canvas */
    c.at = at; return c.col;
  }
  function duo(host, r, y) {   /* the colour of a linear-gradient(<angle>deg, a, b) background at the screen's left edge, y px from its top */
    var m = /^linear-gradient\((-?[\d.]+)deg, (rgba?\([^)]*\)), (rgba?\([^)]*\))\)$/.exec(getComputedStyle(host).backgroundImage), a, b, t, q;
    if (!m) return null;
    a = rgba(m[2]); b = rgba(m[3]); q = m[1] * Math.PI / 180;
    t = ((-r.left - r.width / 2) * Math.sin(q) - (y - r.top - r.height / 2) * Math.cos(q)) / (Math.abs(r.width * Math.sin(q)) + Math.abs(r.height * Math.cos(q))) + .5;
    t = Math.min(1, Math.max(0, t));
    return a.map(function (v, n) { return v + (b[n] - v) * t; });
  }
  function tint(host) {
    var last = '', lastB = '', meta = document.querySelector('meta[name="theme-color"]'), qt = 0,
      edge = document.querySelector('body > .g-tint-edge') || document.body.appendChild(Object.assign(document.createElement('div'), { className: 'g-tint-edge' }));
    edge.setAttribute('aria-hidden', 'true');
    function corner(y) {   /* [r, g, b] 0..1 of the scene at the left edge of the screen, y px from its top */
      var r = host.getBoundingClientRect(), g = host.__gradient, col = null, lq, c;
      if (g && g.on()) { c = (g.canvas() || host).getBoundingClientRect(); return g.colorAt(-c.left / c.width, (y - c.top) / c.height); }   /* no shade over it */
      if (host.getAttribute('data-scene') === 'duo') return duo(host, r, y);   /* a plain two-colour linear gradient */
      lq = host.querySelector('[data-g-liquid]');
      if (lq && lq.getClientRects().length) {
        c = lq.__liquid && lq.__liquid.canvas();
        if (c) { var cr = c.getBoundingClientRect(); col = lq.__liquid.pixel(-cr.left / cr.width, (y - cr.top) / cr.height); }
        col = col || rgba(getComputedStyle(lq).backgroundColor);
      } else col = photo(host, r, y, run) || rgba(getComputedStyle(host).backgroundColor);
      if (!col || col[3] === 0) return null;
      var a = getComputedStyle(host, '::after'), m = a.mixBlendMode === 'normal' && /^linear-gradient\((rgba?\([^)]*\)), (rgba?\([^)]*\))\)$/.exec(a.backgroundImage);
      if (m) {
        var v = Math.min(1, Math.max(0, (y - r.top) / r.height)), o0 = rgba(m[1]), o1 = rgba(m[2]), o = o0.map(function (q, n) { return q + (o1[n] - q) * v; });
        col = col.map(function (q, n) { return n < 3 ? q * (1 - o[3]) + o[n] * o[3] : q; });
      }
      return col;
    }
    function hexOf(col) { return '#' + col.slice(0, 3).map(function (q) { return ('0' + Math.round(Math.max(0, Math.min(1, q)) * 255).toString(16)).slice(-2); }).join(''); }
    function run() {
      if (document.hidden) return;
      var col = corner(0), colB = corner(Math.max(0, edge.getBoundingClientRect().bottom - 1));
      if (col) {
        var hex = hexOf(col);
        if (hex !== last) {
          last = hex; document.body.style.backgroundColor = hex;
          if (meta) meta.setAttribute('content', hex);
          try { sessionStorage.setItem('g-tint', hex); } catch (e) {}
        }
      }
      if (colB) {
        var hexB = hexOf(colB);
        if (hexB !== lastB) {
          lastB = hexB; edge.style.backgroundColor = hexB;
          try { sessionStorage.setItem('g-tint-bottom', hexB); } catch (e) {}
        }
      }
    }
    function soon() { cancelAnimationFrame(qt); qt = requestAnimationFrame(run); }   /* after the scene has taken a change in */
    new MutationObserver(soon).observe(host, { attributes: true, attributeFilter: ['style', 'data-scene'] });
    new MutationObserver(soon).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-skin'] });
    window.addEventListener('resize', soon); document.addEventListener('visibilitychange', soon);
    setInterval(run, 1000);
    run();
  }
  G.mount('[data-g-tint]', tint);
})(window.Glass);
