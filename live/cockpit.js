/* The live cockpit: the add-on's own scripts run in a small engine (engine.js / engine.wasm), and this file draws
   the pages they set, MFD and CDU, and passes the key presses on. Nothing here is a recording. */
'use strict';
window.Cockpit = (() => {
  const DIR = 'live/';
  const MFD = [-50.25, -56.6, 50.5, 68.25], CDU = [-38.12, -28.6, 38.12, 28.6];          // glass, mm
  const gun = async f => { const r = await fetch(DIR + f); if (!r.ok) throw new Error(f + ' ' + r.status); return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
  const pic = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(f)); i.src = DIR + f; });
  const txt = b => new TextDecoder().decode(b);
  const fmt = (f, v) => f.replace(/%(0?)(\d*)(?:\.(\d+))?([sdf])/, (_, z, w, p, k) => { let s = k === 's' ? String(v) : Number(v).toFixed(k === 'd' ? 0 : p === undefined ? 6 : +p); return s.padStart(+w || 0, z ? '0' : ' '); });

  /* ---- drawing: the cockpit's page elements with its stencil levels, straight onto the graphics card */
  const VS = 'attribute vec2 p;attribute vec2 t;attribute vec4 c;varying vec2 q;varying vec4 k;uniform vec4 b;void main(){q=t;k=c;gl_Position=vec4((p-b.xy)*b.zw-1.0,0.0,1.0);}';
  const FS = 'precision mediump float;varying vec2 q;varying vec4 k;uniform sampler2D s;uniform float m;void main(){vec4 x=texture2D(s,q,-0.6);gl_FragColor=m<0.5?k:m<1.5?vec4(k.rgb,k.a*smoothstep(0.12,0.78,x.a)):vec4(x.rgb*k.rgb,x.a*k.a);}';
  class Screen {
    constructor(canvas, page, fonts, box, E) {
      const gl = this.gl = canvas.getContext('webgl2', { stencil: true, antialias: true, alpha: false, depth: false });
      if (!gl) throw new Error('no WebGL');
      Object.assign(this, { canvas, page, fonts, box, E, tex: {}, buf: new Float32Array(8 * 6 * 20000) });
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      ['p', 't', 'c'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); gl.useProgram(pr);
      this.ub = gl.getUniformLocation(pr, 'b'); this.um = gl.getUniformLocation(pr, 'm');
      this.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.vb);
      [[0, 2, 0], [1, 2, 8], [2, 4, 16]].forEach(([i, n, o]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, o); });
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.STENCIL_TEST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      const n = page.els.length; this.vis = new Uint8Array(n); this.X = new Float32Array(n); this.Y = new Float32Array(n); this.A = new Float32Array(n); this.ok = new Uint8Array(n);
      /* brightness layers: their darkness counts from the brightest step, which is the page as it is */
      const ls = page.els.filter(e => e.x && e.f).map(e => 1 - e.f[3]); this.top = Math.max(...ls.filter(l => l < 0.62), 0.01);
      fonts.forEach((f, i) => this.texture('f' + i, f.img, true));
    }
    texture(name, src, mip, w, h) {
      const gl = this.gl; let t = this.tex[name]; if (!t) t = this.tex[name] = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    }
    has(name) { return !!this.tex[name]; }
    draw(underlay) {
      const { gl, page, E, vis, X, Y, A, fonts, canvas, box } = this, els = page.els, G = page.G, N = E.num;
      const r = canvas.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1), W = Math.max(50, Math.round(r.width * d)), H = Math.max(50, Math.round(r.height * d));
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const px = (box[2] - box[0]) / W;                                                // mm of one pixel
      let B = this.buf, o = 0, cur = null; const runs = [];
      const room = n => { if (o + n * 8 > B.length) { const b = new Float32Array(B.length * 2); b.set(B); B = this.buf = b; } };
      const vert = (x, y, u, v, c) => { B[o] = x; B[o + 1] = y; B[o + 2] = u; B[o + 3] = v; B[o + 4] = c[0]; B[o + 5] = c[1]; B[o + 6] = c[2]; B[o + 7] = c[3]; o += 8; };
      const line = (x0, y0, x1, y1, w, c) => { const l = Math.hypot(x1 - x0, y1 - y0) || 1, a = (y0 - y1) / l * w / 2, b = (x1 - x0) / l * w / 2; vert(x0 + a, y0 + b, 0, 0, c); vert(x0 - a, y0 - b, 0, 0, c); vert(x1 + a, y1 + b, 0, 0, c); vert(x1 + a, y1 + b, 0, 0, c); vert(x0 - a, y0 - b, 0, 0, c); vert(x1 - a, y1 - b, 0, 0, c); };
      const start = (e, m, t, hide) => { const k = (e.k || 0) * 4096 + (e.l || 0) * 16 + m * 2 + (hide ? 1 : 0); if (!cur || cur.k !== k || cur.t !== t || e.k > 2) { cur = { k, t, m, c: e.k || 0, l: e.l || 0, hide, a: o / 8, n: 0 }; runs.push(cur); } };
      for (let i = 0; i < els.length; i++) {
        const e = els[i], p = e.p;
        if (p >= 0 && !vis[p]) { vis[i] = 0; continue; }
        let on = 1, lx = e.o ? e.o[0] * G : 0, ly = e.o ? e.o[1] * G : 0, a = e.r ? e.r * Math.PI / 180 : 0, col = e.c0, s = e.s, q0, q1;
        const cs = e.c;
        if (cs) for (let j = 0; j < cs.length; j++) {
          const c = cs[j];
          switch (c[0]) {
            case 0: { const v = N(c[1]); if (v < c[2] || v > c[3]) on = 0; break; }
            case 1: { const v = N(c[1]) * c[2] * 1000; lx += v * Math.cos(a); ly += v * Math.sin(a); break; }
            case 2: { const v = N(c[1]) * c[2] * 1000; lx -= v * Math.sin(a); ly += v * Math.cos(a); break; }
            case 3: a += N(c[1]) * c[2]; break;
            case 4: if (N(c[1]) === c[2] && col) col = c.rgb || (c.rgb = [c[3] / 255, c[4] / 255, c[5] / 255, e.f[3]]); break;
            case 5: { const v = E.val(c[1]); s = v === undefined ? (c[2].includes('%s') ? '' : fmt(c[2], 0)) : fmt(c[2], v); break; }
            case 6: { const q = [N(c[2]) * c[4] * 1000, N(c[3]) * c[5] * 1000]; if (c[1]) q1 = q; else q0 = q; break; }
          }
          if (!on) break;
        }
        vis[i] = on; if (!on) continue;
        if (p >= 0) { const ca = Math.cos(A[p]), sa = Math.sin(A[p]); X[i] = X[p] + lx * ca - ly * sa; Y[i] = Y[p] + lx * sa + ly * ca; A[i] = A[p] + a; } else { X[i] = lx; Y[i] = ly; A[i] = a; }
        if (i === page.bg + 1 && underlay && this.has('relief')) { start({ k: 1, l: 9 }, 2, 'relief'); room(6); const g = [1.2 * G, 1.6 * G], w = [1, 1, 1, 1]; const Q = [[-1, 1, 0, 0], [1, 1, 1, 0], [-1, -1, 0, 1], [1, 1, 1, 0], [-1, -1, 0, 1], [1, -1, 1, 1]]; Q.forEach(z => vert(z[0] * g[0], z[1] * g[1], z[2], z[3], w)); cur.n += 6; }
        if (!e.t) continue;
        const x = X[i], y = Y[i], ca = Math.cos(A[i]), sa = Math.sin(A[i]);
        if (e.x) { const l = Math.min(1, (1 - e.f[3]) / this.top); if (l >= 0.995) continue; col = [0, 0, 0, 1 - l]; }
        if (e.t === 1) {
          const v = e.v, ix = e.i; if (!ix.length) continue;
          start(e, 0, null, e.h); const o0 = o;
          if (e.n) { room(ix.length * 3); const w = Math.max(0.25, px); for (let k = 0; k + 1 < ix.length; k += 2) { const a0 = ix[k] * 2, b0 = ix[k + 1] * 2, ax = v[a0] * G, ay = v[a0 + 1] * G, bx = v[b0] * G, by = v[b0 + 1] * G; line(x + ax * ca - ay * sa, y + ax * sa + ay * ca, x + bx * ca - by * sa, y + bx * sa + by * ca, w, col || BLK); } }
          else { room(ix.length); for (let k = 0; k < ix.length; k++) { const q = ix[k] * 2, ax = v[q] * G, ay = v[q + 1] * G; vert(x + ax * ca - ay * sa, y + ax * sa + ay * ca, 0, 0, col || BLK); } }
          cur.n += (o - o0) / 8;
        } else if (e.t === 3) {
          if (!q0 || !q1) continue; start(e, 0, null, e.h); room(6);
          line(x + q0[0] * ca - q0[1] * sa, y + q0[0] * sa + q0[1] * ca, x + q1[0] * ca - q1[1] * sa, y + q1[0] * sa + q1[1] * ca, Math.max(0.35, px), col); cur.n += 6;
        } else if (e.t === 2) {
          if (!s) continue; s = String(s); if (this.seen) this.seen.push(s); if (!s.trim()) continue;
          const f = fonts[e.g], h = e.z[0], w = e.z[1] * f.cw / f.ch, ls = s.split('\n'); let cols = 0; for (const l of ls) cols = Math.max(cols, l.length);
          const tw = cols * w, th = ls.length * h, al = e.a, left = al.startsWith('Left'), right = al.startsWith('Right');
          const x0 = left ? 0 : right ? -tw : -tw / 2, y0 = al.endsWith('Top') ? 0 : al.endsWith('Bottom') ? th : th / 2;
          start(e, 1, 'f' + e.g); room(s.length * 6); const o0 = o;
          ls.forEach((l, r) => {
            const xr = x0 + (left ? 0 : (cols - l.length) * w / (al.startsWith('Center') ? 2 : 1)), yt = y0 - r * h;
            for (let k = 0; k < l.length; k++) {
              const c = f.pos[l.charCodeAt(k)]; if (!c || l[k] === ' ') continue;
              const ax = xr + k * w, bx = ax + w, ay = yt, by = yt - h, u0 = c[0] / f.W, v0 = c[1] / f.H, u1 = (c[0] + f.cw) / f.W, v1 = (c[1] + f.ch) / f.H;
              const P = (a_, b_, u, v) => vert(x + a_ * ca - b_ * sa, y + a_ * sa + b_ * ca, u, v, col);
              P(ax, ay, u0, v0); P(bx, ay, u1, v0); P(ax, by, u0, v1); P(bx, ay, u1, v0); P(ax, by, u0, v1); P(bx, by, u1, v1);
            }
          });
          cur.n += (o - o0) / 8;
        } else if (e.t === 4) {
          if (!this.has(e.m)) continue; start(e, 2, e.m); room(6); const v = e.v, u = e.u, w = [1, 1, 1, 1];
          for (const k of [0, 1, 2, 0, 2, 3]) { const ax = v[k * 2] * G, ay = v[k * 2 + 1] * G; vert(x + ax * ca - ay * sa, y + ax * sa + ay * ca, u[k * 2], u[k * 2 + 1], w); } cur.n += 6;
        }
      }
      gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.stencilMask(255); gl.colorMask(true, true, true, true); gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.uniform4f(this.ub, box[0], box[1], 2 / (box[2] - box[0]), 2 / (box[3] - box[1]));
      gl.bufferData(gl.ARRAY_BUFFER, B.subarray(0, o), gl.DYNAMIC_DRAW);
      for (const r of runs) {
        if (!r.n) continue; gl.colorMask(!r.hide, !r.hide, !r.hide, false); gl.uniform1f(this.um, r.m); if (r.t) gl.bindTexture(gl.TEXTURE_2D, this.tex[r.t]);
        const c = r.c; gl.stencilFunc(c === 1 || c === 4 || c === 6 ? gl.EQUAL : gl.ALWAYS, r.l, 255);
        gl.stencilOp(gl.KEEP, gl.KEEP, c === 2 ? gl.REPLACE : c === 3 || c === 4 ? gl.INCR : c === 5 || c === 6 ? gl.DECR : gl.KEEP);
        gl.drawArrays(gl.TRIANGLES, r.a, r.n);
      }
    }
  }
  const BLK = [0, 0, 0, 1];

  /* ---- pictures behind the pages */
  function hudPicture() {                                                              // what the HUD repeater shows here
    const c = document.createElement('canvas'), n = 900, m = n / 2; c.width = c.height = n; const d = c.getContext('2d'), g = '#46ff6e';
    d.fillStyle = '#040a06'; d.fillRect(0, 0, n, n); d.strokeStyle = d.fillStyle = g; d.lineWidth = 4; d.textAlign = 'center'; d.textBaseline = 'middle';
    const T = (s, x, y, z) => { d.font = `${z}px "Share Tech Mono",monospace`; d.fillText(s, x, y); }, L = (...p) => { d.beginPath(); for (let i = 0; i < p.length; i += 2) d[i ? 'lineTo' : 'moveTo'](p[i], p[i + 1]); d.stroke(); };
    for (let k = -3; k < 4; k++) { const x = m + k * 80; L(x, 120, x, k % 2 ? 140 : 150); if (!(k % 2)) T('0' + (4 + k / 2), x, 92, 38); }
    L(m, 158, m - 12, 180, m + 12, 180, m, 158); T('798', 150, 168, 50); T('1500', n - 150, 168, 50);
    for (const p of [-10, -5, 5, 10]) { const y = m + 30 - p * 26; for (const s of [-1, 1]) L(m + s * 90, y, m + s * 200, y, m + s * 200, y + (p > 0 ? 14 : -14)); T(p, m + 235, y, 30); }
    L(m - 290, m + 30, m - 70, m + 30); L(m + 70, m + 30, m + 290, m + 30); d.lineWidth = 5; const y = m - 22; d.beginPath(); d.arc(m, y, 16, 0, 7); d.stroke(); L(m - 60, y, m - 16, y); L(m + 16, y, m + 60, y); L(m, y - 44, m, y - 16);
    d.lineWidth = 4; L(140, 300, 140, 640); for (let k = 0; k < 5; k++) { L(140, 300 + k * 85, 160, 300 + k * 85); T(40 - k * 10, 104, 300 + k * 85, 28); } T('W1  7.6', m, 800, 42); T('\u041d\u0410\u0412', m, 852, 42); return c;
  }
  const ST = [0, 150, 500, 1000, 1700, 2500, 3600], CO = [[196, 214, 178], [206, 218, 176], [226, 220, 172], [222, 198, 148], [204, 170, 126], [190, 160, 134], [240, 238, 236]];
  function relief(E, out) {                                                            // the ground under the MAP key, from real heights
    const [cx, cz, k, ch, sh, oy] = ['cx', 'cz', 'k', 'ch', 'sh', 'oy'].map(n => E.num(E.web['WEB_' + n])), w = 480, h = 640, I = out || new Uint8ClampedArray(w * h * 4), m = 2.4 / w / k;   // metres of one picture point
    const H = new Float32Array((w + 1) * (h + 1)), g = (x, z) => { const a = (x - E.X0) / E.sp + E.nx / 2, b = (z - E.Z0) / E.sp + E.nz / 2; if (a < 1 || b < 1 || a >= E.nx - 2 || b >= E.nz - 2) return NaN; const i = a | 0, j = b | 0, u = a - i, v = b - j, q = E.dem + i * E.nz + j, D = E.M.HEAP16; return (D[q] * (1 - u) + D[q + E.nz] * u) * (1 - v) + (D[q + 1] * (1 - u) + D[q + E.nz + 1] * u) * v; };
    for (let y = 0; y <= h; y++) for (let x = 0; x <= w; x++) { const r = (x / w * 2.4 - 1.2) / k, f = (1.6 - y / h * 3.2 - oy) / k; H[y * (w + 1) + x] = g(cx + f * ch - r * sh, cz + f * sh + r * ch); }
    for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
      const q = y * (w + 1) + x, a = H[q], b = H[q + 1], c = H[q + w + 1]; if (!(a === a && b === b && c === c)) { I[o + 3] = 0; continue; }
      let R, V, B; if (a <= 0.5) { R = 164; V = 196; B = 218; if (b > 0.5 || c > 0.5) { R = 70; V = 104; B = 140; } }
      else { let s = 1; while (s < 6 && a > ST[s]) s++; const t = Math.min(1, (a - ST[s - 1]) / (ST[s] - ST[s - 1])), p = CO[s - 1], n = CO[s]; const e = Math.min(1.28, Math.max(0.62, 1 + 1.1 * ((b - a) * 0.6 + (c - a) * 0.5) / m)) * (m < 250 && a > 200 && (Math.floor(a / 250) !== Math.floor(b / 250) || Math.floor(a / 250) !== Math.floor(c / 250)) ? 0.87 : 1); R = (p[0] + (n[0] - p[0]) * t) * e; V = (p[1] + (n[1] - p[1]) * t) * e; B = (p[2] + (n[2] - p[2]) * t) * e; }
      I[o] = R; I[o + 1] = V; I[o + 2] = B; I[o + 3] = 255;
    }
    return [I, w, h];
  }

  /* ---- the engine with the add-on's scripts */
  async function boot(mfd, cdu) {
    if (!window.DecompressionStream || !window.WebAssembly) throw new Error('browser too old');
    const engine = window.CollarEngine ? 0 : new Promise((ok, no) => { const s = document.createElement('script'); s.src = DIR + 'engine.js'; s.onload = ok; s.onerror = () => no(new Error('engine.js')); document.head.append(s); });
    const [pb, sb, db, own, ownN] = await Promise.all([gun('pages.bin'), gun('scripts.bin'), gun('dem.bin'), pic('own.webp'), pic('own_n.webp'), engine]), P = JSON.parse(txt(pb));
    const fonts = await Promise.all(P.fonts.map(async (f, i) => ({ ...f, img: await pic(`font${i}.webp`) })));
    const M = await window.CollarEngine({ locateFile: f => DIR + f });
    const n = new DataView(sb.buffer).getUint32(0, true); let o = 4 + n;
    for (const [f, l] of JSON.parse(txt(sb.subarray(4, o)))) { const d = f.slice(0, f.lastIndexOf('/')); if (d) M.FS.mkdirTree(d); M.FS.writeFile(f, sb.subarray(o, o + l)); o += l; }
    for (const d of ['/wd/Logs', '/wd/Vitezovi-MFD-MFI', '/wd/Vitezovi-MFD-Addon', '/wd/SLS']) M.FS.mkdirTree(d);
    const [nx, nz, sp] = P.dem, dem = M._e_dem(nx, nz, sp) >> 1, NN = nx * nz, H = M.HEAP16;
    for (let i = 0, k = 0; i < nx; i++) { let r = 0; for (let j = 0; j < nz; j++, k++) { const q = db[k] | db[k + NN] << 8; r += (q >>> 1) ^ -(q & 1); H[dem + k] = r + (i ? H[dem + k - nz] : 0); } }
    const call = (f, a = 0, b = 0) => { if (M.ccall('e_call', 'number', ['string', 'number', 'number'], [f, a, b])) throw new Error(f + ': ' + M.UTF8ToString(M._e_err())); };
    M._e_start(); for (const f of ['/pidx.lua', '/stand.lua']) if (M.ccall('e_file', 'number', ['string'], [f])) throw new Error(M.UTF8ToString(M._e_err()));
    const nb = M._e_num() >> 3, tb = M._e_ty(), st = M._e_str() >> 2;
    const E = { M, web: P.web, nx, nz, sp, dem, num: i => M.HEAPU8[tb + i] === 1 ? M.HEAPF64[nb + i] : 0, val: i => { const t = M.HEAPU8[tb + i]; return t === 1 ? M.HEAPF64[nb + i] : t ? M.UTF8ToString(M.HEAPU32[st + i]) : undefined; }, w: n => E.val(P.web[n]) };
    for (const p of Object.values(P.pages)) for (const e of p.els) { if (e.f) e.c0 = [e.f[0] / 255, e.f[1] / 255, e.f[2] / 255, e.f[3]]; if (e.s !== undefined) e.s = String(e.s); }
    const A = new Screen(mfd, P.pages.mfd, fonts, MFD, E), B = new Screen(cdu, P.pages.cdu, fonts, CDU, E);
    A.texture('MIG29_DL_OWN', own, true); A.texture('MIG29_DL_OWN_N', ownN, true);
    const idle = () => new Promise(r => setTimeout(r));
    call('BOOT', 0); await idle(); for (let i = 0; i < 5; i++) { call('STEP', 40, 0.05); await idle(); }
    call('BOOT', 1); for (let i = 0; i < 5; i++) { call('STEP', 40, 0.05); await idle(); }
    call('BOOT', 2); call('STEP', 20, 0.05); call('BOOT', 3); call('STEP', 160, 0.05); call('BUTTONS'); call('VIEW');
    E.X0 = E.w('WEB_X0'); E.Z0 = E.w('WEB_Z0');
    const btn = Object.fromEntries(E.w('WEB_BTN').split(' ').map(x => x.split('=')).map(([a, b]) => [a, +b]));
    for (let i = 1; i < 6; i++) { btn['CL' + i] = 6100 + i; btn['CR' + i] = 6105 + i; btn['CB' + i] = 6110 + i; } btn['C+'] = 6116; btn['C-'] = 6117;
    const down = (k, v) => call('CMD', btn[k], v), tap = k => { down(k, 1); call('STEP', 3, 0.05); down(k, 0); call('STEP', 3, 0.05); };
    for (let i = 0; i < 10; i++) { tap('BRT+'); tap('C+'); } tap('T2'); tap('B1'); call('STEP', 70, 0.05);
    let ver = -1, gg = -1, tg = -1, rk = '', sub = 0; const gp = new Uint8Array(512 * 512 * 4), tp = new Uint8Array(768 * 768 * 4); let rb;
    /* one picture of the cockpit: time runs in steps of 1/20 s, drawing only when something changed */
    E.step = n => { call('STEP', n, 0.05); call('VIEW'); };
    E.draw = force => {
      const mode = E.w('WEB_MODE'); let f = force || M._e_ver() !== ver; ver = M._e_ver();
      if (mode === 20 && (f || ++sub % 2)) { const s = M._e_gimg(), q = M._e_gpal() >> 2, c = M.HEAP32.subarray(q, q + 3), U = M.HEAPU8; for (let i = 0, o = 0; i < 262144; i++, o += 4) { const v = U[s + i]; gp[o] = v * c[0] / 255; gp[o + 1] = v * c[1] / 255; gp[o + 2] = v * c[2] / 255; gp[o + 3] = 255; } A.texture('VZ_GMR_MARK', gp, false, 512, 512); f = true; }
      if (mode === 21) { const s = M._e_timg(), q = M._e_tpal(), U = M.HEAPU8; for (let i = 0, o = 0; i < 589824; i++, o += 4) { const v = q + U[s + i] * 3; tp[o] = U[v]; tp[o + 1] = U[v + 1]; tp[o + 2] = U[v + 2]; tp[o + 3] = 255; } A.texture('VZ_TER_MARK', tp, false, 768, 768); f = true; }
      if (mode === 18 && !A.has('HDD_bake')) A.texture('HDD_bake', hudPicture());
      const map = mode === 1 && E.w('DL_MAP_ON') === 1;
      if (map) { const k = ['k', 'cx', 'cz', 'ch', 'oy'].map(n => E.w('WEB_' + n).toPrecision(7)).join(); if (k !== rk) { rk = k; const r = relief(E, rb); rb = r[0]; A.texture('relief', rb, false, r[1], r[2]); f = true; } }
      if (f) { A.draw(map); B.draw(); } return f;
    };
    E.text = p => { const S = p === 'cdu' ? B : A; S.seen = []; S.draw(); const t = S.seen; S.seen = null; return t; };
    E.down = down; E.tap = tap; E.where = () => [E.w('WEB_MODE'), E.w('DLP_MFI_TAB'), E.w('DLP_MFI_SUB')]; E.entry = () => E.w('CDU_ENT') === 1; E.call = call; return E;
  }
  return { boot };
})();
