/*!
 * Glass UI - optional WebGPU drawing for a full-canvas shader. Include after glass-ui.js, before glass-waves.js.
 *
 *   Glass.gpu(wgsl, bytes, lost) -> Promise of { canvas, draw(Float32Array) }, or null where there is no WebGPU (then draw it with WebGL)
 *     wgsl   the code with a fragment function `f`; its uniforms are @group(0) @binding(0), `bytes` long. The vertex stage is added here
 *     lost   called once if the device goes away: the canvas is dead, build another
 *
 * The Waves background takes it with data-gpu on its scene: <div class="scene" data-scene="waves" data-gpu>. Nothing here waits on the main thread:
 * the adapter, the device and the pipeline are asked for asynchronously. Needs https (or localhost).
 */
(function (G) {
	'use strict';
	if (!G) return;
	var VERTEX = '@vertex fn v(@builtin(vertex_index)i:u32)->@builtin(position)vec4f{let p=array(vec2f(-1,-1),vec2f(3,-1),vec2f(-1,3));return vec4f(p[i],0,1);}\n';
	G.gpu = async function (wgsl, bytes, lost) {
		try {
			var ad = navigator.gpu && await navigator.gpu.requestAdapter({ powerPreference: 'low-power' });
			if (!ad || (ad.info && ad.info.isFallbackAdapter)) return null;   /* a software one draws on the processor */
			var dev = await ad.requestDevice(), cv = document.createElement('canvas'), cx = cv.getContext('webgpu'), format = navigator.gpu.getPreferredCanvasFormat();
			if (!cx) return null;
			cx.configure({ device: dev, format: format, alphaMode: 'opaque' });
			var mod = dev.createShaderModule({ code: VERTEX + wgsl });
			var pipe = await dev.createRenderPipelineAsync({ layout: 'auto', vertex: { module: mod }, fragment: { module: mod, targets: [{ format: format }] } });
			var buf = dev.createBuffer({ size: bytes, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
			var bind = dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: buf } }] });
			dev.lost.then(function () { if (lost) lost(); });
			return {
				canvas: cv, device: dev,
				draw: function (data) {
					dev.queue.writeBuffer(buf, 0, data);
					var en = dev.createCommandEncoder(), ps = en.beginRenderPass({ colorAttachments: [{ view: cx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store' }] });
					ps.setPipeline(pipe); ps.setBindGroup(0, bind); ps.draw(3); ps.end();
					dev.queue.submit([en.finish()]);
				}
			};
		} catch (e) { return null; }
	};
	/* the shader of glass-waves.js in WGSL; u: size, edge, time, five colours */
	G.gpu.waves = 'struct U{res:vec2f,e:f32,t:f32,c:array<vec4f,5>};@group(0)@binding(0)var<uniform>u:U;\n' +
		'fn h(q:vec2f)->f32{var p=fract(q*vec2f(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n' +
		'fn vn(p:vec2f)->f32{let i=floor(p);var f=fract(p);f=f*f*(3-2*f);return mix(mix(h(i),h(i+vec2f(1,0)),f.x),mix(h(i+vec2f(0,1)),h(i+vec2f(1,1)),f.x),f.y);}\n' +
		'fn fbm(q:vec2f)->f32{var p=q;var a=.5;var s=0.;let m=mat2x2f(1.6,1.2,-1.2,1.6);for(var i=0;i<4;i++){s+=a*vn(p);p=m*p;a*=.5;}return s;}\n' +
		'@fragment fn f(@builtin(position)b:vec4f)->@location(0)vec4f{\n' +
		' let fc=vec2f(b.x,u.res.y+2*u.e-b.y);let uv=(fc-vec2f(0,u.e))/u.res;let p=(uv-.5)*vec2f(u.res.x/u.res.y,1)*1.5;let t=u.t*.0015;\n' +
		' let q=vec2f(fbm(p+vec2f(0,t)),fbm(p+vec2f(5.2,1.3)-t));\n' +
		' let r=vec2f(fbm(p+2.5*q+vec2f(1.7,9.2)+t*1.3),fbm(p+2.5*q+vec2f(8.3,2.8)-t));\n' +
		' let n=fbm(p+2.5*r);let m=fbm(p*.6+r+t);\n' +
		' var c=mix(u.c[0].rgb,u.c[1].rgb,smoothstep(.1,.6,m));\n' +
		' c=mix(c,u.c[2].rgb,smoothstep(.45,.9,length(q))*.5);\n' +
		' c=mix(c,u.c[3].rgb,smoothstep(.5,.95,r.x)*.35);\n' +
		' let k=3.4;let d=abs(fract(n*k)-.5)/k;let e=.004;let gr=length(vec2f(fbm(p+2.5*r+vec2f(e,0))-n,fbm(p+2.5*r+vec2f(0,e))-n))/e*1.5/540.+3e-3;let ds=d/gr;\n' +
		' var g=exp(-ds*.1)*.25+exp(-ds*.3)*.45+exp(-ds*.9)*.5;g=min(g,.8);\n' +
		' if(dot(u.c[0].rgb,vec3f(1./3.))>.6){c=mix(c,vec3f(1),g*.7);}\n' +
		' else{c+=mix(u.c[4].rgb,vec3f(1),.3)*g*(.4+.6*smoothstep(.1,.6,m));c*=1-.3*dot(uv-.5,uv-.5)*2;}\n' +
		' c+=(h(fc+u.t)-.5)/255;return vec4f(c,1);}';
})(window.Glass);
