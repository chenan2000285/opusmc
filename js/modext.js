// ModExtRuntime — 通用模组渲染扩展引擎（WebGL2 / GLSL ES 300 es）
// 目标：把原版 Java 模组的资源（粒子贴图/定义、shader、模型 JSON、特效）接进网页版，并供以后的模组直接复用。
// 用法：
//   ModExt.registerParticle('spark', { textures:['textures/particle/spark.png'], life:[8,16], size:[0.08,0.14], grav:0.01, mode:'add' })
//   ModExt.spawn('spark', x,y,z, vx,vy,vz, { col:[255,180,60], size:0.12, life:12 })
//   ModExt.burst('spark', x,y,z, 20, { col:[...], speed:0.2 })
//   ModExt.registerShader('warden_glow', { fs:'...GLSL ES 300 es...', uniforms:{...} })
//   ModExt.playShader('warden_glow', { dur: 1.2, intensity: 1 })
//   ModExt.registerModel('mymod:my_model', json) → ModExt.bakeModel(key) 得到 {quads,tris}，可用于图标/手持/实体
class ModExtRuntime {
  constructor(renderer) {
    this.r = renderer; this.gl = renderer.gl;
    this.partDefs = new Map(); this.particles = []; this.maxParticles = 6000;
    this.texCache = new Map(); // url -> {tex, ok, w, h}
    this.shaders = new Map(); this.activeShaders = [];
    this.models = new Map(); this.modelCache = new Map();
    this.time = 0; this._last = 0; this.ribbons = [];
    this._initParticleGL(); this._initPostGL(); this._initRibbonGL();
  }
  _compile(type, src, name) {
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('[ModExt] shader compile failed', name, gl.getShaderInfoLog(s)); gl.deleteShader(s); return null; }
    return s;
  }
  _program(vs, fs, name) {
    const gl = this.gl, v = this._compile(gl.VERTEX_SHADER, vs, name + '.vs'), f = this._compile(gl.FRAGMENT_SHADER, fs, name + '.fs');
    if (!v || !f) return null;
    const p = gl.createProgram(); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
    gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { console.warn('[ModExt] link failed', name, gl.getProgramInfoLog(p)); gl.deleteProgram(p); return null; }
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i), nm = info.name.replace(/\[0\]$/, ''); u[nm] = gl.getUniformLocation(p, nm); }
    return { p, u };
  }
  _initParticleGL() {
    const gl = this.gl;
    this.pPart = this._program(`#version 300 es
layout(location=0) in vec3 a_pos; layout(location=1) in vec2 a_uv; layout(location=2) in vec4 a_col;
uniform mat4 u_vp; out vec2 v_uv; out vec4 v_col;
void main(){ v_uv = a_uv; v_col = a_col; gl_Position = u_vp * vec4(a_pos, 1.0); }`,
`#version 300 es
precision highp float;
uniform sampler2D u_tex; uniform vec2 u_fog; uniform vec3 u_fogColor; uniform float u_add;
in vec2 v_uv; in vec4 v_col; out vec4 o;
void main(){
  vec4 t = texture(u_tex, v_uv);
  if (t.a * v_col.a < 0.004) discard;
  vec3 c = t.rgb * v_col.rgb;
  if (u_add > 0.5) o = vec4(c * t.a * v_col.a, 1.0); else o = vec4(c, t.a * v_col.a);
}`, 'particle');
    this.pBuf = gl.createBuffer(); this.pVao = gl.createVertexArray();
    gl.bindVertexArray(this.pVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 20);
    gl.bindVertexArray(null);
    this.pData = new Float32Array(6 * 9 * 2048);
  }
  _initPostGL() {
    const gl = this.gl;
    this.pPost = this._program(`#version 300 es
out vec2 v_uv; void main(){ vec2 p = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); v_uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`,
`#version 300 es
precision highp float;
uniform float u_time; uniform float u_intensity; uniform vec3 u_col; uniform vec2 u_res;
in vec2 v_uv; out vec4 o;
void main(){ o = vec4(u_col * u_intensity * 0.15, 0.0); }`, 'post_default');
    this.postVao = gl.createVertexArray();
  }
  _initRibbonGL() {
    const gl = this.gl;
    this.pRib = this._program(`#version 300 es
layout(location=0) in vec3 a_pos; layout(location=1) in vec2 a_uv; layout(location=2) in vec4 a_col;
uniform mat4 u_vp; out vec2 v_uv; out vec4 v_col; void main(){ v_uv = a_uv; v_col = a_col; gl_Position = u_vp * vec4(a_pos, 1.0); }`,
`#version 300 es
precision highp float; uniform sampler2D u_tex; in vec2 v_uv; in vec4 v_col; out vec4 o;
void main(){ vec4 t = texture(u_tex, v_uv); float g = smoothstep(0.0, 0.25, v_uv.y) * smoothstep(1.0, 0.75, v_uv.y); vec3 c = v_col.rgb * (0.75 + 0.35 * g) * t.rgb; float a = t.a * v_col.a * (0.55 + 0.45 * g); if (a < 0.01) discard; o = vec4(c * a, a); }`, 'ribbon');
    this.rBuf = gl.createBuffer(); this.rVao = gl.createVertexArray(); gl.bindVertexArray(this.rVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 36, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 36, 20);
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); this.rData = new Float32Array(6 * 9 * 128);
  }
  // 三维刀光拖尾：按原版 begin_pos/end_pos + 颜色，沿角色朝向/抬手生成 GPU 条带（无需贴图，白贴图即可）
  addRibbon(trail, ox, oy, oz, yaw, pitch, side, opts) {
    if (!trail) return null;
    const o = opts || {}, rot = o.rot != null ? o.rot : 1, R = Math.random;
    const rec = { begin: trail.begin_pos || [0, 0, -0.2], end: trail.end_pos || [0, 0, -1.5], col: trail.color || [255, 255, 255], ox, oy, oz, yaw, pitch, side: side || 1,
      age: 0, life: o.life || 9, width: o.width || 0.12, sweep: o.sweep != null ? o.sweep : 1.35, rot };
    this.ribbons.push(rec); if (this.ribbons.length > 48) this.ribbons.shift(); return rec;
  }
  // ---------- 贴图 ----------
  texture(url) {
    let t = this.texCache.get(url);
    if (t) return t.ok ? t : null;
    const gl = this.gl, e = { tex: gl.createTexture(), ok: false, w: 16, h: 16 };
    this.texCache.set(url, e);
    const im = new Image();
    im.onload = () => {
      try {
        gl.bindTexture(gl.TEXTURE_2D, e.tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        e.ok = true; e.w = im.width; e.h = im.height;
      } catch (err) { console.warn('[ModExt] texture upload failed', url, err); }
    };
    im.onerror = () => { e.ok = false; };
    im.src = url;
    return null;
  }
  // ---------- 粒子注册与发射 ----------
  registerParticle(name, spec) {
    const s = Object.assign({ textures: [], life: [10, 20], size: [0.06, 0.12], speed: [0.03, 0.15], grav: 0.0, drag: 0.98, mode: 'alpha', col: [255, 255, 255], fade: 1, growth: 0, up: 0, frames: 0 }, spec || {});
    this.partDefs.set(name, s);
    for (const u of s.textures) this.texture(u);
    return s;
  }
  loadParticleDefs(defs, base) {
    // defs: window.AV_PARTICLES 的 {name:{textures:['annoyinglib:xxx']}}；base 是贴图目录 URL 前缀
    for (const name in defs) {
      const d = defs[name], urls = [];
      for (const raw of (d.textures || [])) {
        const fn = raw.split(':').pop();
        urls.push((base || 'mods/annoyingvillagers/assets/') + 'textures/particle/' + fn + '.png');
      }
      const lo = (d.lifetime && d.lifetime[0]) || 8, hi = (d.lifetime && d.lifetime[1]) || 16;
      this.registerParticle(name, { textures: urls, life: [lo, hi] });
    }
  }
  spawn(name, x, y, z, vx, vy, vz, opts) {
    const def = typeof name === 'string' ? this.partDefs.get(name) : null; if (!def || !def.textures.length) return null;
    if (this.particles.length >= this.maxParticles) this.particles.shift();
    const o = opts || {}, R = Math.random, life = o.life != null ? o.life : def.life[0] + R() * Math.max(0, def.life[1] - def.life[0]);
    const tex = o.tex || def.textures[(o.frame != null ? o.frame : (R() * def.textures.length | 0)) % def.textures.length];
    const size = o.size != null ? o.size : def.size[0] + R() * Math.max(0, def.size[1] - def.size[0]);
    const col = o.col || def.col || [255, 255, 255];
    const p = { name, def, tex, x, y, z, vx: vx || 0, vy: vy || 0, vz: vz || 0, age: 0, life: Math.max(1, life), size, size0: size,
      grav: o.grav != null ? o.grav : def.grav, drag: o.drag != null ? o.drag : def.drag, col: [col[0], col[1], col[2]],
      colEnd: o.colEnd || null, alpha: o.alpha != null ? o.alpha : 1, mode: o.mode || def.mode, growth: o.growth != null ? o.growth : def.growth,
      rot: o.rot != null ? o.rot : R() * 6.283, spin: o.spin != null ? o.spin : (R() - 0.5) * 0.12 };
    this.particles.push(p); return p;
  }
  burst(name, x, y, z, count, opts) {
    const o = opts || {}, sp = o.speed != null ? o.speed : 0.18, R = Math.random, out = [];
    for (let i = 0; i < (count || 12); i++) {
      const a = R() * 6.283, ph = (R() - 0.5) * Math.PI, s = sp * (0.35 + R() * 0.85);
      out.push(this.spawn(name, x + (R() - 0.5) * (o.spread || 0.25), y + (R() - 0.5) * (o.spreadY || 0.35), z + (R() - 0.5) * (o.spread || 0.25),
        Math.cos(a) * Math.cos(ph) * s, Math.sin(ph) * s + (o.up || 0), Math.sin(a) * Math.cos(ph) * s, o));
    }
    return out;
  }
  tick(dt) {
    if (!dt || dt <= 0) return;
    const L = this.particles; let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= p.grav * dt; p.vx *= Math.pow(p.drag, dt); p.vy *= Math.pow(p.drag, dt); p.vz *= Math.pow(p.drag, dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      p.size = p.size0 * (1 + p.growth * (p.age / p.life));
      L[w++] = p;
    }
    L.length = w;
    for (let i = this.ribbons.length - 1; i >= 0; i--) { this.ribbons[i].age += dt; if (this.ribbons[i].age >= this.ribbons[i].life) this.ribbons.splice(i, 1); }
    for (let i = this.activeShaders.length - 1; i >= 0; i--) { this.activeShaders[i].t += dt / 60; if (this.activeShaders[i].t >= this.activeShaders[i].dur) this.activeShaders.splice(i, 1); }
  }
  draw(env, camPos, right, up, a) {
    const gl = this.gl, R = this.r, P = this.pPart;
    if (!P || !this.particles.length || !R.vp) return;
    gl.useProgram(P.p);
    gl.uniformMatrix4fv(P.u.u_vp, false, R.vp);
    gl.uniform3fv(P.u.u_fogColor, env.fogColor || [0, 0, 0]); gl.uniform2f(P.u.u_fog, 1e9, 2e9);
    gl.bindVertexArray(this.pVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.pBuf);
    gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.enable(gl.BLEND);
    let curTexUrl = null, curAdd = -1, n = 0, first = 0;
    const flush = () => {
      if (!n) return;
      gl.bufferData(gl.ARRAY_BUFFER, this.pData.subarray(0, n * 6 * 9), gl.STREAM_DRAW);
      gl.uniform1i(P.u.u_tex, 0); gl.uniform1f(P.u.u_add, curAdd > 0 ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, n * 6); n = 0;
    };
    for (const p of this.particles) {
      const te = this.texCache.get(p.tex); if (!te || !te.ok) continue;
      if (curTexUrl !== p.tex) { flush(); curTexUrl = p.tex; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, te.tex); }
      const add = p.mode === 'add' ? 1 : 0; if (curAdd !== add) { flush(); curAdd = add; gl.blendFunc(add ? gl.ONE : gl.SRC_ALPHA, add ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); }
      const k = p.age / p.life, fade = p.def.fade ? Math.max(0, 1 - k) : 1, alpha = p.alpha * fade, sz = p.size * 0.5;
      const c0 = p.col, c1 = p.colEnd;
      const cr = (c1 ? c0[0] + (c1[0] - c0[0]) * k : c0[0]) / 255, cg = (c1 ? c0[1] + (c1[1] - c0[1]) * k : c0[1]) / 255, cb = (c1 ? c0[2] + (c1[2] - c0[2]) * k : c0[2]) / 255;
      const rx = right[0], ry = right[1], rz = right[2], ux = up[0], uy = up[1], uz = up[2];
      const cs = Math.cos(p.rot), sn = Math.sin(p.rot);
      const ax = (rx * cs + ux * sn) * sz, ay = (ry * cs + uy * sn) * sz, az = (rz * cs + uz * sn) * sz;
      const bx = (-rx * sn + ux * cs) * sz, by = (-ry * sn + uy * cs) * sz, bz = (-rz * sn + uz * cs) * sz;
      const x = p.x, y = p.y, z = p.z, D = this.pData, o = n * 54;
      const V = (idx, px, py, pz, u, v) => { const q = o + idx * 9; D[q] = px; D[q + 1] = py; D[q + 2] = pz; D[q + 3] = u; D[q + 4] = v; D[q + 5] = cr; D[q + 6] = cg; D[q + 7] = cb; D[q + 8] = alpha; };
      V(0, x - ax - bx, y - ay - by, z - az - bz, 0, 1); V(1, x - ax + bx, y - ay + by, z - az + bz, 0, 0); V(2, x + ax + bx, y + ay + by, z + az + bz, 1, 0);
      V(3, x - ax - bx, y - ay - by, z - az - bz, 0, 1); V(4, x + ax + bx, y + ay + by, z + az + bz, 1, 0); V(5, x + ax - bx, y + ay - by, z + az - bz, 1, 1);
      n++; if (n >= 2048) flush();
    }
    flush(); gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); curTexUrl = null; curAdd = -1;
    this._drawRibbons();
    // 恢复离开时的 GL 状态（chunk 程序下一帧会重设）
    gl.bindVertexArray(null);
  }
  _drawRibbons() {
    if (!this.ribbons.length || !this.pRib) return;
    const gl = this.gl, R = this.r, P = this.pRib, white = this._whiteTex || (this._whiteTex = (() => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); return t;
    })());
    gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.u_vp, false, R.vp); gl.uniform1i(P.u.u_tex, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, white); gl.bindVertexArray(this.rVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.rBuf);
    gl.disable(gl.CULL_FACE); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (const rb of this.ribbons) {
      const k = rb.age / rb.life, alpha = Math.max(0, 1 - k) * 0.85, sweep = (0.25 + 0.75 * Math.min(1, k * 3)) * rb.sweep;
      const yaw = rb.yaw + (rb.side || 1) * sweep * 0.5, cp = Math.cos(rb.pitch), sp = Math.sin(rb.pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
      const fx = -sy * cp, fy = -sp, fz = -cy * cp, rx = cy, rz = -sy;
      const a = rb.begin, b = rb.end, D = this.rData; let n = 0;
      const P3 = (p, u, v) => { /* attach local point to world */ return [rb.ox + rx * (p[0] * (rb.side || 1) + 0.25) + fx * (-p[2]), rb.oy + p[1] - 0.25 + fy * (-p[2]), rb.oz + rz * (p[0] * (rb.side || 1) + 0.25) + fz * (-p[2])]; };
      const A = P3(a), B = P3(b); const dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = Math.hypot(dx, dy, dz) || 1;
      const nx = cy * rb.width * 0.5, nz = -sy * rb.width * 0.5, ny = 0.06;
      const V = (px, py, pz, u, v) => { const q = n * 9; D[q] = px; D[q + 1] = py; D[q + 2] = pz; D[q + 3] = u; D[q + 4] = v; D[q + 5] = rb.col[0] / 255; D[q + 6] = rb.col[1] / 255; D[q + 7] = rb.col[2] / 255; D[q + 8] = alpha; n++; };
      V(A[0] - nx, A[1] - ny, A[2] - nz, 0, 0); V(A[0] + nx, A[1] + ny, A[2] + nz, 0, 1); V(B[0] + nx, B[1] + ny, B[2] + nz, 1, 1);
      V(A[0] - nx, A[1] - ny, A[2] - nz, 0, 0); V(B[0] + nx, B[1] + ny, B[2] + nz, 1, 1); V(B[0] - nx, B[1] - ny, B[2] - nz, 1, 0);
      gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, n * 9), gl.STREAM_DRAW); gl.drawArrays(gl.TRIANGLES, 0, n);
    }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE);
  }
  // ---------- 后处理 Shader 特效（全屏叠加，注册自己的 GLSL ES 300 es 片段） ----------
  registerShader(name, def) {
    const FS = def.fs || `#version 300 es
precision highp float; uniform float u_time; uniform float u_intensity; uniform vec3 u_col; uniform vec2 u_res; in vec2 v_uv; out vec4 o;
void main(){ vec2 q = v_uv - 0.5; float r = length(q); float g = exp(-r * 9.0) * 0.5 + 0.08; o = vec4(u_col * g * u_intensity, g * u_intensity); }`;
    const prog = def.program || this._program(def.vs || `#version 300 es
out vec2 v_uv; void main(){ vec2 p = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); v_uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`, FS, 'shader:' + name);
    if (!prog) return false;
    this.shaders.set(name, { prog, fs: FS, def });
    return true;
  }
  // 运行期把原版 shader 源码（.fsh）尽量适配成可编译的 GLSL ES 300 es：常见符号替换 + 默认 uniform 注入
  registerVanillaShader(name, src, opts) {
    const o = opts || {};
    let s = String(src || '').replace(/\r/g, '');
    s = s.replace(/^#version[^\n]*\n?/, '').replace(/\btexture\s*\(/g, 'texture(').replace(/\bgcolor\b/g, 'fragColor').replace(/\bin\s+vec4\s+fragColor\b/g, 'in vec4 fragColor');
    if (!/\bout\s+vec4\s+/.test(s)) s = s.replace(/\bvoid\s+main\s*\(/, 'out vec4 _mcOut;\nvoid main(').replace(/\bfragColor\b/g, '_mcOut');
    s = '#version 300 es\nprecision highp float;\nout vec4 _mcOut;\n' + s;
    const prog = this._program(`#version 300 es
out vec2 v_uv; void main(){ vec2 p = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); v_uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`, s, 'vanilla:' + name);
    if (!prog) return false;
    this.shaders.set(name, { prog, fs: s, def: o, vanilla: true });
    return true;
  }
  playShader(name, opts) {
    const o = opts || {}, sh = this.shaders.get(name); if (!sh) return false;
    const dur = (o.dur || 720) / 60;
    this.activeShaders.push({ name, sh, t: 0, dur, col: o.col || [0.45, 0.9, 1.0], intensity: o.intensity != null ? o.intensity : 0.6, x: o.x != null ? o.x : 0.5, y: o.y != null ? o.y : 0.5 });
    return true;
  }
  drawPost(w, h) {
    const gl = this.gl; if (!this.activeShaders.length) return;
    gl.bindVertexArray(this.postVao); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    for (const s of this.activeShaders) {
      const P = s.sh.prog, k = Math.max(0, 1 - s.t / s.dur), a = s.intensity * k;
      gl.useProgram(P.p);
      if (P.u.u_time) gl.uniform1f(P.u.u_time, s.t * 60);
      if (P.u.u_intensity) gl.uniform1f(P.u.u_intensity, a);
      if (P.u.u_col) gl.uniform3f(P.u.u_col, s.col[0], s.col[1], s.col[2]);
      if (P.u.u_res) gl.uniform2f(P.u.u_res, w, h);
      if (P.u.u_center) gl.uniform2f(P.u.u_center, s.x, 1 - s.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.bindVertexArray(null);
  }
  // ---------- 通用原版模型 JSON 烘焙（不依赖 VM；支持 elements/from/to/rotation/faces/uv） ----------
  registerModel(key, json) { this.models.set(key, json); this.modelCache.delete(key); }
  registerModels(dict) { for (const k in dict) this.models.set(k, dict[k]); }
  bakeModel(key) {
    if (this.modelCache.has(key)) return this.modelCache.get(key);
    const m = this.models.get(key); if (!m || !m.elements) { this.modelCache.set(key, null); return null; }
    const quads = [];
    for (const el of m.elements) {
      const f = el.from, t = el.to, rd = Math.PI / 180, rt = el.rotation ? [el.rotation.angle * rd, el.rotation.axis || 'y'] : null;
      for (const dir in (el.faces || {})) {
        const fc = el.faces[dir], uv = fc.uv || [0, 0, 16, 16];
        let vs;
        if (dir === 'north') vs = [[t[0], f[1], f[2]], [t[0], t[1], f[2]], [f[0], t[1], f[2]], [f[0], f[1], f[2]]];
        else if (dir === 'south') vs = [[f[0], f[1], t[2]], [f[0], t[1], t[2]], [t[0], t[1], t[2]], [t[0], f[1], t[2]]];
        else if (dir === 'west') vs = [[f[0], f[1], f[2]], [f[0], t[1], f[2]], [f[0], t[1], t[2]], [f[0], f[1], t[2]]];
        else if (dir === 'east') vs = [[t[0], f[1], t[2]], [t[0], t[1], t[2]], [t[0], t[1], f[2]], [t[0], f[1], f[2]]];
        else if (dir === 'down') vs = [[f[0], f[1], t[2]], [t[0], f[1], t[2]], [t[0], f[1], f[2]], [f[0], f[1], f[2]]];
        else vs = [[f[0], t[1], f[2]], [f[0], t[1], t[2]], [t[0], t[1], t[2]], [t[0], t[1], f[2]]];
        const uvs = [[uv[0], uv[3]], [uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]]];
        for (let i = 0; i < 4; i++) quads.push({ p: vs[i], uv: uvs[i], dir, shade: dir !== 'down', tint: fc.tintindex != null ? fc.tintindex : -1, layer: 0 });
      }
    }
    const res = { quads, json: m };
    this.modelCache.set(key, res); return res;
  }
  stats() { return { particles: this.particles.length, defs: this.partDefs.size, shaders: this.shaders.size, models: this.models.size, activeShaders: this.activeShaders.length }; }
}
window.ModExtRuntime = ModExtRuntime;
