'use strict';
// 烦人的村民（Annoying Villagers）× OpusMC —— 代码部分
// 参考/搬运自 PlaIsMe/AnnoyingLib 与 PlaIsMe/HerobrineVessels（1.21.1，GPL-3.0）的武器数值、冷却与技能设定，
// 并用 OpusMC 的 JS 模组 API 重写了技能逻辑与屏幕/世界特效。
(function () {
  const S = self;
  if (!S.OpusMC || !S.OpusMC.code) return;
  S.OpusMC.code('annoyingvillagers', function (api) {
    if (typeof ITEMS === 'undefined' || typeof BLOCKS === 'undefined') return;

    // ================= 基础工具 =================
    const PI = Math.PI, TAU = Math.PI * 2;
    const rnd = Math.random;
    const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    function live() {
      const g = api.raw.game;
      if (!g || g.state !== 'play' || !g.world || g.net || g.p2pGuest) return null;
      return g;
    }
    function heldKey(g) { const h = g && g.player && g.player.inv && g.player.inv.held; return h && ITEMS[h.id] ? ITEMS[h.id].key : null; }
    function look(g) { const y = g.player.yaw, pt = g.player.pitch, cp = Math.cos(pt); return [-Math.sin(y) * cp, -Math.sin(pt), -Math.cos(y) * cp]; }
    function nearby(g, cx, cy, cz, r, filter) {
      const r2 = r * r, out = [];
      for (const e of g.entities) {
        if (!e || e === g.player || e.dead || (e.deathTime || 0) > 0 || !e.pos || !e.hurt) continue;
        const dx = e.pos[0] - cx, dy = e.pos[1] - cy, dz = e.pos[2] - cz;
        if (dx * dx + dy * dy + dz * dz <= r2) { if (!filter || filter(e, dx, dy, dz)) out.push({ e: e, d: Math.sqrt(dx * dx + dy * dy + dz * dz), dx: dx, dy: dy, dz: dz }); }
      }
      out.sort((a, b) => a.d - b.d);
      return out;
    }
    function hurt(g, e, amount, opts) {
      if (!e || e.dead || !e.hurt) return false;
      try {
        const prev = e.invuln; e.invuln = 0;
        e.hurt(amount, { type: 'mod', attacker: g.player, byPlayer: true, bypass: opts && opts.bypass });
        e.invuln = prev; return true;
      } catch (err) { return false; }
    }
    function launch(g, e, vx, vy, vz) {
      if (!e || !e.vel) return;
      try { e.vel[0] += vx; e.vel[1] += vy; e.vel[2] += vz; if (e.onGround !== undefined) e.onGround = false; if (e.hurtMarked !== undefined) e.hurtMarked = true; } catch (err) { }
    }
    function dropLoot(g, x, y, z, itemKey, count) {
      try { api.world.dropItem(x, y + ((g.world && g.world.minY) || 0), z, itemKey, count || 1); } catch (e) { }
    }
    // 声音：自己的 ogg 素材
    function snd(file, vol, pitch) { try { api.playSound('sounds/' + file, vol === undefined ? 0.9 : vol, pitch || 1); } catch (e) { } }
    function sndAv(file, vol, pitch) { snd('avlib/' + file, vol, pitch); }
    function sndHv(file, vol, pitch) { snd('hbv/' + file, vol, pitch); }
    let lastSwingSnd = 0, lastHitSnd = 0;
    function swingSnd(heavy) {
      const t = now(); if (t - lastSwingSnd < 120) return; lastSwingSnd = t;
      try { sndAv('entity/weapon/sword_swing' + (1 + Math.floor(rnd() * 18)) + '.ogg', 0.5, 0.95 + rnd() * 0.2); } catch (e) { }
      if (heavy) sndAv('entity/weapon/whoosh_sharp.ogg', 0.45, 0.9);
    }
    function hitSnd(heavy) {
      const t = now(); if (t - lastHitSnd < 70) return; lastHitSnd = t;
      try {
        if (heavy) sndAv(pick(['entity/hit/blunt_hit_hard.ogg', 'heavy_hit.ogg']), 0.65, 0.9 + rnd() * 0.15);
        else sndAv('entity/hit/blade_hit' + (1 + Math.floor(rnd() * 11)) + '.ogg', 0.55, 0.92 + rnd() * 0.2);
      } catch (e) { }
    }
    // 世界粒子
    function pc(g, type, x, y, z, vx, vy, vz, col) {
      try { g.particles.spawn(type, x, y, z, vx || 0, vy || 0, vz || 0, col ? { col: col } : undefined); } catch (e) { }
    }
    function burst(g, x, y, z, col, n, speed, type, up) {
      for (let i = 0; i < (n || 16); i++) {
        const a = rnd() * TAU, ph = (rnd() - 0.5) * PI, s = (speed || 0.18) * (0.4 + rnd() * 0.8);
        pc(g, type || 'effect', x + (rnd() - 0.5) * 0.5, y + (rnd() - 0.5) * 0.8, z + (rnd() - 0.5) * 0.5,
          Math.cos(a) * Math.cos(ph) * s, Math.sin(ph) * s + (up || 0), Math.sin(a) * Math.cos(ph) * s, col);
      }
    }
    function ringP(g, x, y, z, r, col, n) {
      for (let i = 0; i < (n || 28); i++) {
        const a = i / (n || 28) * TAU;
        pc(g, 'effect', x + Math.cos(a) * r, y + 0.1 + rnd() * 0.15, z + Math.sin(a) * r, Math.cos(a) * 0.04, 0.03, Math.sin(a) * 0.04, col);
      }
    }
    function bolt(g, x, y, z) { try { if (g.strikeLightning) g.strikeLightning(x, y, z); } catch (e) { } }

    // ================= 屏幕特效层（HUD canvas 绘制，纯矢量光效，不依赖外部图片）=================
    const fx = [];
    let uiRef = null;
    function vfx(o) { o.t0 = now(); o.dur = o.dur || 450; fx.push(o); if (fx.length > 48) fx.shift(); }
    const AV_VFX_IMG = {};
    function avVfxImg(src) { var im = AV_VFX_IMG[src]; if (!im) { im = new Image(); im.src = api.assetUrl(src); AV_VFX_IMG[src] = im; } return (im.complete && im.naturalWidth) ? im : null; }
    function vfxImg(src, o) { o = o || {}; o.type = 'img'; o.src = src; o.dur = o.dur || 420; vfx(o); }
    const rgba = (c, a) => 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + clamp(a, 0, 1).toFixed(3) + ')';
    const COL = {
      cyan: [90, 220, 255], white: [235, 245, 255], purple: [175, 90, 255], violet: [135, 70, 255], crimson: [255, 45, 70],
      red: [255, 90, 70], gold: [255, 205, 70], green: [90, 255, 150], gray: [190, 195, 205], jade: [80, 235, 170],
      pink: [255, 110, 190], orange: [255, 140, 50], dark: [150, 60, 230]
    };
    function glow(c, col, blur) { c.shadowColor = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')'; c.shadowBlur = blur; }
    function noGlow(c) { c.shadowBlur = 0; c.shadowColor = 'transparent'; }
    function lightningPts(x0, y0, x1, y1, seg, amp) {
      const pts = [[x0, y0]], dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (let i = 1; i < seg; i++) { const t = i / seg, o = (rnd() - 0.5) * amp; pts.push([x0 + dx * t + nx * o, y0 + dy * t + ny * o]); }
      pts.push([x1, y1]); return pts;
    }
    function strokePts(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }

    function drawFx(c, ui, f, k) {
      const W = ui.width, H = ui.height, cx = W / 2, cy = H / 2, S0 = Math.min(W, H), e = 1 - Math.pow(1 - k, 2);
      const col = f.col || COL.cyan, al = 1 - k;
      c.save();
      if (f.blend !== 'over') c.globalCompositeOperation = 'lighter';
      switch (f.type) {
        case 'slash': {
          const sweep = f.sweep || 2.4, a0 = (f.angle === undefined ? -0.6 : f.angle) - sweep / 2;
          const R = S0 * (f.size || 0.34), ox = cx + (f.ox || 0), oy = cy + (f.oy || 0) + S0 * 0.02;
          for (let j = 0; j < 3; j++) {
            const kk = clamp(k * 1.15 - j * 0.1, 0, 1), a1 = a0 + sweep * clamp(0.15 + kk * 1.05, 0, 1);
            c.beginPath(); c.ellipse(ox, oy, R * (f.aspectX || 1), R * (f.aspectY || 0.92), f.rot || 0, a0, a1);
            const lw = S0 * (f.thick || 0.055) * (1 - kk * 0.8) * (j === 0 ? 1 : 0.55); c.lineWidth = Math.max(1.5, lw); c.lineCap = 'round';
            c.strokeStyle = rgba(col, al * (j === 0 ? 0.95 : 0.45)); glow(c, col, j === 0 ? 28 : 14); c.stroke();
          }
          c.beginPath(); const aEnd = a0 + sweep * clamp(0.1 + e, 0, 1); c.ellipse(ox, oy, R, R * (f.aspectY || 0.92), f.rot || 0, aEnd - sweep * 0.55, aEnd);
          c.lineWidth = Math.max(1, S0 * 0.012 * (1 - k * 0.7)); c.strokeStyle = rgba([255, 255, 255], al * 0.9); glow(c, [255, 255, 255], 16); c.stroke();
          break;
        }
        case 'cross': {
          for (let j = 0; j < 2; j++) {
            const ang = (f.angle || -0.75) + j * (f.spread || 1.5), a0 = ang - 0.9, a1 = ang + 0.9 - (1 - k) * 0.4;
            c.beginPath(); c.arc(cx + (f.ox || 0), cy + (f.oy || 0), S0 * (f.size || 0.36) * (0.75 + e * 0.3), a0, a1);
            c.lineWidth = Math.max(1.5, S0 * 0.04 * (1 - k * 0.85)); c.lineCap = 'round'; c.strokeStyle = rgba(col, al); glow(c, col, 26); c.stroke();
            c.beginPath(); c.arc(cx + (f.ox || 0), cy + (f.oy || 0), S0 * (f.size || 0.36) * (0.75 + e * 0.3), a1 - 0.5, a1);
            c.lineWidth = Math.max(1, S0 * 0.01); c.strokeStyle = rgba([255, 255, 255], al * 0.9); c.stroke();
          }
          break;
        }
        case 'thrust': {
          const dx = (f.dx === undefined ? 1 : f.dx), dy = (f.dy === undefined ? 0 : f.dy), len = S0 * (f.len || 0.7), w = S0 * (f.w || 0.035) * (1 - k * 0.75);
          const x0 = cx - dx * len * 0.55 * (0.4 + e), y0 = cy - dy * len * 0.55 * (0.4 + e), x1 = cx + dx * len * 0.45 * (0.4 + e), y1 = cy + dy * len * 0.45 * (0.4 + e);
          const gr = c.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(0.55, rgba(col, al * 0.85)); gr.addColorStop(1, rgba([255, 255, 255], al * 0.95));
          c.strokeStyle = gr; c.lineCap = 'round'; c.lineWidth = Math.max(1.5, w); glow(c, col, 24);
          c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
          c.lineWidth = Math.max(1, w * 0.25); c.strokeStyle = rgba([255, 255, 255], al); c.stroke();
          break;
        }
        case 'ring': {
          const ox = cx + (f.ox || 0), oy = cy + (f.oy === undefined ? H * 0.16 : f.oy), maxR = S0 * (f.maxR || 0.62), ratio = f.ratio || 0.32;
          for (let j = 0; j < 3; j++) {
            const kk = clamp(k * 1.25 - j * 0.16, 0, 1); if (kk <= 0) continue;
            const R = maxR * (0.15 + kk * 0.95);
            c.beginPath(); c.ellipse(ox, oy, R, R * ratio, 0, 0, TAU); c.lineWidth = Math.max(1.2, S0 * (f.thick || 0.032) * (1 - kk) + 1);
            c.strokeStyle = rgba(col, (1 - kk) * 0.9); glow(c, col, 22); c.stroke();
            c.lineWidth = Math.max(1, S0 * 0.008 * (1 - kk)); c.strokeStyle = rgba([255, 255, 255], (1 - kk) * 0.55); c.stroke();
          }
          const n = f.spikes === undefined ? 22 : f.spikes;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * TAU + (f.seed || 0), r0 = maxR * (0.1 + e * 0.85), r1 = r0 + S0 * (f.spike || 0.085) * al * (0.5 + rnd() * 0.8);
            const sx = Math.cos(a), sy = Math.sin(a) * ratio;
            c.beginPath(); c.moveTo(ox + sx * r0, oy + sy * r0); c.lineTo(ox + sx * r1, oy + sy * r1);
            c.lineWidth = Math.max(1, S0 * 0.006); c.strokeStyle = rgba(col, al * 0.85); glow(c, col, 10); c.stroke();
          }
          break;
        }
        case 'burst': {
          const ox = cx + (f.ox || 0), oy = cy + (f.oy || 0), maxR = S0 * (f.size || 0.14);
          for (let i = 0; i < 14; i++) {
            const a = i / 14 * TAU + (f.seed || 0) * 7, r0 = maxR * (0.15 + e * 0.55), r1 = r0 + maxR * 0.45 * al;
            c.beginPath(); c.moveTo(ox + Math.cos(a) * r0, oy + Math.sin(a) * r0); c.lineTo(ox + Math.cos(a) * r1, oy + Math.sin(a) * r1);
            c.lineWidth = Math.max(1.2, S0 * 0.011 * al + 0.5); c.lineCap = 'round'; c.strokeStyle = rgba(i % 2 ? col : [255, 255, 255], al * 0.9); glow(c, col, 14); c.stroke();
          }
          const rr = maxR * 0.35 * (1 - k * 0.6); c.beginPath(); c.arc(ox, oy, Math.max(1, rr), 0, TAU); c.lineWidth = Math.max(1.2, S0 * 0.01 * al + 0.5); c.strokeStyle = rgba(col, al * 0.8); glow(c, col, 16); c.stroke();
          break;
        }
        case 'flash': {
          c.globalCompositeOperation = 'source-over';
          c.fillStyle = rgba(col, (f.a === undefined ? 0.55 : f.a) * al * al); c.fillRect(0, 0, W, H);
          break;
        }
        case 'flashLight': {
          c.fillStyle = rgba(col, (f.a === undefined ? 0.35 : f.a) * al * al); c.fillRect(0, 0, W, H);
          break;
        }
        case 'bolt': {
          const x0 = cx + (f.x0 || 0), y0 = (f.y0 === undefined ? -10 : f.y0), x1 = cx + (f.x1 || 0), y1 = cy + (f.y1 === undefined ? 0 : f.y1);
          for (let j = 0; j < 2; j++) {
            const pts = lightningPts(x0, y0, x1, y1, 12, S0 * 0.07);
            c.lineJoin = 'miter'; c.lineCap = 'round';
            c.lineWidth = Math.max(2, S0 * 0.02 * al + 1.5); c.strokeStyle = rgba(col, al * 0.85); glow(c, col, 30); strokePts(c, pts);
            c.lineWidth = Math.max(1, S0 * 0.008 * al); c.strokeStyle = rgba([255, 255, 255], al); c.stroke();
          }
          for (let b = 0; b < 3; b++) {
            const t = 0.25 + rnd() * 0.55, bx = x0 + (x1 - x0) * t, by = y0 + (y1 - y0) * t;
            const pts = lightningPts(bx, by, bx + (rnd() - 0.5) * S0 * 0.22, by + S0 * 0.12 + rnd() * S0 * 0.1, 6, S0 * 0.04);
            c.lineWidth = Math.max(1, S0 * 0.006); c.strokeStyle = rgba(col, al * 0.7); glow(c, col, 12); strokePts(c, pts);
          }
          break;
        }
        case 'beam': {
          const x0 = cx + (f.x0 || 0), y0 = H * (f.y0 === undefined ? 0.86 : f.y0), x1 = cx + (f.x1 || 0), y1 = cy + (f.y1 || 0);
          const w0 = S0 * (f.w || 0.085) * (0.45 + e * 0.75) * al;
          const lay = [[1, rgba(col, 0.35), 34], [0.55, rgba(col, 0.8), 26], [0.22, rgba([255, 255, 255], 0.95), 18]];
          c.lineCap = 'round';
          for (const L of lay) {
            const gr = c.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, L[1]); gr.addColorStop(1, rgba(col, 0.15));
            c.strokeStyle = gr; c.lineWidth = Math.max(1.2, w0 * L[0]); glow(c, col, L[2]);
            c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
          }
          for (let i = 0; i < 5; i++) {
            const t = clamp((k * 1.6 + i * 0.22) % 1, 0, 1), rx = x0 + (x1 - x0) * t, ry = y0 + (y1 - y0) * t, rr = S0 * (0.02 + 0.08 * (1 - t)) * (0.6 + e * 0.6);
            c.beginPath(); c.ellipse(rx, ry, rr, rr * 0.55, 0, 0, TAU); c.lineWidth = Math.max(1, S0 * 0.01 * al); c.strokeStyle = rgba([255, 255, 255], al * 0.8); glow(c, col, 14); c.stroke();
          }
          const rr = S0 * 0.16 * e * al, g2 = c.createRadialGradient(x1, y1, 0, x1, y1, Math.max(1, rr));
          g2.addColorStop(0, rgba([255, 255, 255], al)); g2.addColorStop(0.35, rgba(col, al * 0.85)); g2.addColorStop(1, rgba(col, 0));
          c.fillStyle = g2; c.beginPath(); c.arc(x1, y1, Math.max(1, rr), 0, TAU); c.fill();
          break;
        }
        case 'vortex': {
          const ox = cx, oy = cy + S0 * 0.02, maxR = S0 * 0.55;
          // 原版吸引剑的 VFX 贴图（avlib textures/vfx/attractor_detail.png）
          const img = api.image('vfx/attractor_detail.png');
          if (img) { const sz = S0 * 0.5 * (0.5 + e * 0.7); c.save(); c.translate(ox, oy); c.rotate(now() / 900 % TAU); c.globalAlpha = al * 0.75; c.drawImage(img, -sz / 2, -sz / 2, sz, sz); c.restore(); }
          c.lineCap = 'round';
          for (let i = 0; i < 20; i++) {
            const a = i / 20 * TAU + now() / 500, r = maxR * ((1 - k * 0.85) * (0.45 + 0.55 * ((i * 7) % 13) / 13));
            c.beginPath(); c.arc(ox, oy, Math.max(1, r), a, a + 0.9 + k * 0.6);
            c.lineWidth = Math.max(1.2, S0 * 0.012 * al + 0.6); c.strokeStyle = rgba(i % 3 ? col : COL.pink, al * 0.85); glow(c, col, 16); c.stroke();
          }
          const g2 = c.createRadialGradient(ox, oy, 0, ox, oy, S0 * 0.22 * e);
          g2.addColorStop(0, rgba([255, 255, 255], al)); g2.addColorStop(0.4, rgba(col, al * 0.7)); g2.addColorStop(1, rgba(col, 0));
          c.fillStyle = g2; c.beginPath(); c.arc(ox, oy, Math.max(1, S0 * 0.22 * e), 0, TAU); c.fill();
          break;
        }
        case 'pillar': {
          const n = f.n || 5, baseY = H * 0.86, rise = Math.sin(clamp(k, 0, 1) * PI) * 0.85 + 0.1;
          for (let i = 0; i < n; i++) {
            const t = n === 1 ? 0.5 : i / (n - 1), x = W * (0.18 + t * 0.64) + (f.jitter ? (i % 2 ? 1 : -1) * S0 * 0.03 : 0);
            const hh = S0 * (0.25 + ((i * 37) % 10) / 10 * 0.24) * rise, ww = S0 * 0.055 * (0.75 + ((i * 13) % 7) / 10);
            const g2 = c.createLinearGradient(x, baseY, x, baseY - hh);
            g2.addColorStop(0, rgba(col, 0.15)); g2.addColorStop(0.25, 'rgba(20,8,34,0.92)'); g2.addColorStop(1, rgba(col, 0.85));
            c.fillStyle = g2; c.beginPath(); c.moveTo(x - ww, baseY); c.lineTo(x - ww * 0.65, baseY - hh * 0.86); c.lineTo(x, baseY - hh); c.lineTo(x + ww * 0.65, baseY - hh * 0.86); c.lineTo(x + ww, baseY); c.closePath();
            c.fill(); c.lineWidth = Math.max(1.2, S0 * 0.008); c.strokeStyle = rgba(col, al); glow(c, col, 20); c.stroke();
            c.beginPath(); c.moveTo(x, baseY - hh * 0.15); c.lineTo(x - ww * 0.3, baseY - hh * 0.4); c.lineTo(x + ww * 0.2, baseY - hh * 0.58); c.lineTo(x - ww * 0.1, baseY - hh * 0.8);
            c.lineWidth = Math.max(1, S0 * 0.005); c.strokeStyle = rgba([255, 255, 255], al * 0.7); c.stroke();
          }
          break;
        }
        case 'crack': {
          const ox = cx + (f.ox || 0), oy = cy + (f.oy === undefined ? S0 * 0.2 : f.oy);
          for (let i = 0; i < 12; i++) {
            const a = i / 12 * TAU + 0.2, r0 = S0 * 0.05, r1 = S0 * (0.2 + ((i * 29) % 10) / 10 * 0.24) * (0.4 + e * 0.7);
            const x0 = ox + Math.cos(a) * r0, y0 = oy + Math.sin(a) * r0 * 0.38, x1 = ox + Math.cos(a + 0.18) * r1, y1 = oy + Math.sin(a + 0.18) * r1 * 0.38;
            c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x1 + Math.cos(a + 0.5) * S0 * 0.04, y1 + Math.sin(a + 0.5) * S0 * 0.016);
            c.lineWidth = Math.max(1, S0 * 0.009 * al + 0.6); c.strokeStyle = rgba(col, al * 0.95); glow(c, col, 18); c.stroke();
          }
          break;
        }
        case 'sparkle': {
          const ox = cx + (f.ox || 0), oy = cy + (f.oy === undefined ? H * 0.12 : f.oy);
          for (let i = 0; i < (f.n || 26); i++) {
            const a = rnd() * TAU, r = S0 * (0.05 + rnd() * 0.36) * (0.3 + e * 0.9), sz = S0 * (0.004 + rnd() * 0.012) * al;
            const x = ox + Math.cos(a) * r, y = oy + Math.sin(a) * r * 0.75 - k * S0 * 0.08;
            c.fillStyle = rgba(i % 4 ? col : [255, 255, 255], al * (0.5 + rnd() * 0.5)); glow(c, col, 10);
            c.beginPath(); c.moveTo(x, y - sz * 2); c.lineTo(x + sz * 0.5, y); c.lineTo(x, y + sz * 2); c.lineTo(x - sz * 0.5, y); c.closePath(); c.fill();
          }
          break;
        }
        case 'shield': {
          const R = S0 * 0.28 * (0.8 + e * 0.3), ox = cx, oy = cy;
          for (let j = 0; j < 2; j++) {
            c.beginPath(); c.arc(ox, oy, R + j * S0 * 0.055, -PI * 0.9, PI * 0.9);
            c.lineWidth = Math.max(1.5, S0 * (j ? 0.012 : 0.022) * al + 1); c.strokeStyle = rgba(j ? col : [255, 255, 255], al * (j ? 0.8 : 0.5)); glow(c, col, 26); c.stroke();
          }
          c.beginPath();
          for (let i = 0; i <= 6; i++) { const a = -PI / 2 + i / 6 * TAU, x = ox + Math.cos(a) * R * 0.72, y = oy + Math.sin(a) * R * 0.72; if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
          c.closePath(); c.fillStyle = rgba(col, al * 0.12); c.fill(); c.lineWidth = Math.max(1.5, S0 * 0.009); c.strokeStyle = rgba(col, al * 0.85); c.stroke();
          break;
        }
        case 'dragon': {
          const t = k, ox = -S0 * 0.3 + W * 1.1 * t, oy = H * (f.y === undefined ? 0.24 : f.y) + Math.sin(k * PI) * S0 * 0.06, sz = S0 * 0.12 * (f.s || 1);
          c.strokeStyle = rgba(col, al * 0.9); c.lineWidth = Math.max(2, S0 * 0.016); c.lineCap = 'round'; glow(c, col, 30);
          const flap = Math.sin(t * 26) * 0.35;
          c.beginPath();
          c.moveTo(ox - sz * 2.4, oy + sz * 0.15); c.quadraticCurveTo(ox - sz * 0.6, oy + sz * 0.35, ox + sz * 0.4, oy); c.quadraticCurveTo(ox + sz * 1.3, oy - sz * 0.1, ox + sz * 2.6, oy + sz * 0.35); c.stroke();
          c.beginPath(); c.moveTo(ox + sz * 2.5, oy + sz * 0.32); c.lineTo(ox + sz * 3.2, oy + sz * 0.12); c.lineTo(ox + sz * 3.0, oy + sz * 0.5); c.closePath(); c.fillStyle = rgba(col, al * 0.9); c.fill();
          c.beginPath(); c.moveTo(ox - sz * 0.2, oy); c.quadraticCurveTo(ox - sz * 1.2, oy - sz * (1.3 + flap), ox - sz * 2.8, oy - sz * (1.0 + flap)); c.quadraticCurveTo(ox - sz * 1.4, oy - sz * 0.25, ox - sz * 0.2, oy + sz * 0.1); c.stroke();
          c.beginPath(); c.moveTo(ox + sz * 0.3, oy - sz * 0.05); c.quadraticCurveTo(ox + sz * 0.9, oy - sz * (1.5 + flap), ox + sz * 2.6, oy - sz * (1.2 + flap)); c.quadraticCurveTo(ox + sz * 1.2, oy - sz * 0.35, ox + sz * 0.3, oy + sz * 0.05); c.stroke();
          for (let i = 0; i < 16; i++) { const px = ox - sz * (0.5 + i * 0.2) + (rnd() - 0.5) * sz * 0.5, py = oy + (rnd() - 0.5) * sz * 0.9; c.fillStyle = rgba(i % 3 ? COL.violet : COL.pink, al * 0.55); c.beginPath(); c.arc(px, py, S0 * 0.007 * (1 + rnd()), 0, TAU); c.fill(); }
          break;
        }
        case 'img': {
          const im = avVfxImg(f.src); if (!im) break;
          const sz = S0 * (f.size || 0.5) * (0.7 + e * 0.5), ang = (f.angle || 0) + (f.spin || 0) * e;
          c.translate(cx + (f.ox || 0), cy + (f.oy || 0)); c.rotate(ang);
          if (f.tint) { try { c.filter = 'brightness(0) saturate(100%)'; } catch (err) { } }
          c.globalAlpha = al * (f.a || 1); c.drawImage(im, -sz, -sz * (f.aspect || 1), sz * 2, sz * 2 * (f.aspect || 1));
          break;
        }
        default: break;
      }
      noGlow(c);
      c.restore();
    }

    // ================= 状态（每个世界一份） =================
    function ST() {
      const s = api.store;
      if (!s.av) s.av = { cd: {}, nullCharge: 0, aegisCharge: 0, awakenUntil: 0, secondUntil: 0, dragonUntil: 0, dragonNext: 0, guardUntil: 0 };
      const a = s.av, t = now(), FAR = 3600000;
      if (a.cd) { for (const k in a.cd) if (!(a.cd[k] > t - 60000 && a.cd[k] < t + FAR)) delete a.cd[k]; }
      for (const k of ['awakenUntil', 'secondUntil', 'dragonUntil', 'dragonNext', 'guardUntil']) if (!(a[k] > 0 && a[k] < t + FAR)) a[k] = 0;
      return a;
    }
    function cdLeft(id) { return Math.max(0, ((ST().cd[id] || 0) - now()) / 1000); }
    function setCd(id, sec) { ST().cd[id] = now() + sec * 1000; }
    const isAwake = () => ST().awakenUntil > now();
    const isSecond = () => ST().secondUntil > now();
    const isDragon = () => ST().dragonUntil > now();

    // ================= 战斗动作（第一人称 + 第三人称） =================
    // 按 Java 版 AnnoyingLib 的 RigCombatStyle / RigCombatProfiles / RigAnimationId 以及每个物品的
    // getRigCombatStyle() 一一对应：每种战斗风格都有 5 段连击（对应 ATTACK1..ATTACK5），另有冲刺攻击、空中攻击、
    // 终极技姿势；第三人称改写玩家四肢/躯干/头部姿势，第一人称用引擎原生手持武器动画按各风格的出招节奏播放，
    // 并画出与连击对应的刀光。所有姿势角度以“度”写在表里，计算时转弧度。
    const ANIM = (function () {
      const D = Math.PI / 180;
      // [rrx,rry,rrz, lrx,lry,lrz, bodyRy,bodyRx, headRx,headRy, rleg,lleg]
      const POSE = {
        ready:       [65, 0, -10, 30, 0, 10, 0, 0, 0, 0, 0, 0],
        ohWind:      [158, 6, -8, 152, -6, 8, 0, 12, -10, 0, -6, 6],
        ohHit:       [48, 4, -6, 48, -4, 6, 0, -28, 16, 0, 24, -22],
        diagWind:    [152, -35, -18, 28, 0, 10, -35, 8, -6, -12, -4, 4],
        diagHit:     [52, 45, 12, 28, 0, 10, 42, -22, 8, 15, 20, -18],
        wideWind:    [92, -95, -15, 25, 0, 15, -65, 4, 0, -32, -8, 8],
        wideHit:     [92, 80, -10, 30, 0, 15, 65, -8, 0, 32, 12, -10],
        thrustWind:  [-25, 15, -5, 80, -15, 5, 25, -6, 0, 15, -6, 6],
        thrustHit:   [92, 0, 0, -30, 25, -10, -28, -14, 0, -8, 32, -26],
        upWind:      [62, 25, -10, 25, 0, 10, 15, -6, 8, 0, 0, 0],
        upHit:       [155, -8, -15, 25, 0, 10, -20, 12, -14, 0, 6, -5],
        slashRevWind:[150, 32, 12, 25, 0, 10, 40, 8, 5, 12, 0, 0],
        slashRevHit: [48, -45, -10, 25, 0, 10, -45, -20, 6, -15, 20, -18],
        spinWind:    [88, -130, -10, 88, 130, 10, -75, 0, 0, -35, -6, 6],
        spinHit:     [88, 120, -10, 88, -120, 10, 300, -4, 0, 20, 8, -8],
        lowHit:      [30, -15, 0, 25, 0, 8, 30, -26, 12, -10, 26, -24],
        hookWind:    [80, -70, 0, 35, 0, 10, -45, 2, 0, -22, 0, 0],
        hookHit:     [88, 15, 0, 25, 15, 0, 15, -8, 0, 0, 14, -12],
        hookPull:    [38, -25, 8, 25, 0, 10, 10, -12, 0, 0, 6, -5],
        shieldGuard: [72, -45, -20, 78, 42, 18, 0, -6, 0, 0, 10, -8],
        shieldBash:  [85, -5, 0, 88, 10, 0, -15, -18, 0, 5, 26, -22],
        clawWindR:   [150, -40, -15, 25, 0, 10, -32, 4, 0, -16, 0, 0],
        clawHitR:    [48, 55, 12, 25, 0, 10, 42, -18, 0, 16, 16, -15],
        clawWindL:   [25, 0, 10, 150, 40, 15, 32, 4, 0, 16, 0, 0],
        clawHitL:    [25, 0, 10, 48, -55, -12, -42, -18, 0, -16, 16, -15],
        crossWind:   [150, -50, -15, 150, 50, 15, -15, 8, -5, 0, 0, 0],
        crossHit:    [55, 38, 10, 55, -38, -10, 5, -26, 12, 0, 22, -20],
        highWind:    [-40, 0, -5, 20, 10, 0, 20, 6, -10, 0, 0, 0],
        highHit:     [125, -5, 0, -35, 15, -8, -20, -14, -8, 0, 30, -25],
        palmWind:    [50, -50, -15, 50, 50, 15, -30, 6, 0, 0, 0, 0],
        palmPush:    [88, 0, 0, 88, 0, 0, 0, -18, 0, 0, 22, -20],
        pullPose:    [68, -15, -10, 88, 12, 0, 22, -6, 0, 0, 0, 0],
        pullGather:  [38, -25, -10, 62, 5, 0, -24, 6, 0, 0, 0, 0],
        glitchWind:  [150, -20, -18, 25, 0, 10, -26, 8, 8, -22, 0, 0],
        glitchHit:   [78, 10, 10, 25, 0, 10, 26, -22, -8, 10, 20, -20],
        slamWind:    [165, 0, -8, 160, 0, 8, 0, 12, -12, 0, -10, 10],
        slamHit:     [50, 0, -5, 50, 0, 5, 0, -36, 18, 0, 30, -30],
        skyPoint:    [168, 0, -8, 95, 25, 15, 0, 10, -25, 0, 0, 0],
        burst:       [40, -70, -55, 40, 70, 55, 0, 10, -15, 0, 0, 0]
      };
      // 关键帧：起手 ready → 蓄力/预备(26%) → 命中(48%) → 停顿(66%) → 收招 ready
      const K = (wind, hit) => [[0, 'ready'], [0.26, wind], [0.48, hit], [0.66, hit], [1, 'ready']];
      const K3 = (wind, mid, hit) => [[0, 'ready'], [0.22, wind], [0.44, mid], [0.62, hit], [0.78, hit], [1, 'ready']];
      // Java RigCombatProfiles 的五段连击 + 每种风格的节奏（tick，20 tick = 1 秒）
      const STYLES = {
        SWORD:        { dur: [6, 6, 6, 6, 7],  list: [K('diagWind', 'diagHit'), K('slashRevWind', 'slashRevHit'), K('upWind', 'upHit'), K('thrustWind', 'thrustHit'), K('wideWind', 'wideHit')] },
        LONGSWORD:    { dur: [7, 8, 7, 8, 8],  list: [K('thrustWind', 'thrustHit'), K('highWind', 'highHit'), K('diagWind', 'diagHit'), K('wideWind', 'wideHit'), K3('thrustWind', 'thrustHit', 'highHit')] },
        DAGGER:       { dur: [5, 5, 5, 5, 5],  list: [K('thrustWind', 'thrustHit'), K('clawWindL', 'clawHitL'), K('slashRevWind', 'slashRevHit'), K3('thrustWind', 'thrustHit', 'thrustHit'), K('diagWind', 'diagHit')] },
        SICKLE:       { dur: [7, 7, 7, 7, 8],  list: [K('wideWind', 'lowHit'), K('hookWind', 'hookHit'), K('slashRevWind', 'wideHit'), K('upWind', 'upHit'), K('spinWind', 'spinHit')] },
        TACHI:        { dur: [6, 6, 6, 6, 8],  list: [K('diagWind', 'diagHit'), K('slashRevWind', 'slashRevHit'), K('wideWind', 'wideHit'), K('thrustWind', 'thrustHit'), K('spinWind', 'spinHit')] },
        AXE:          { dur: [9, 8, 8, 9, 10], list: [K('ohWind', 'ohHit'), K('wideWind', 'wideHit'), K('slashRevWind', 'wideHit'), K('ohWind', 'ohHit'), K('spinWind', 'spinHit')] },
        GREATAXE:     { dur: [11, 10, 12, 10, 12], list: [K('ohWind', 'ohHit'), K('wideWind', 'wideHit'), K('slamWind', 'slamHit'), K('slashRevWind', 'wideHit'), K('spinWind', 'spinHit')] },
        GREATSWORD:   { dur: [9, 9, 8, 9, 11], list: [K('diagWind', 'diagHit'), K('wideWind', 'wideHit'), K('thrustWind', 'thrustHit'), K('upWind', 'upHit'), K('ohWind', 'ohHit')] },
        STAFF:        { dur: [8, 9, 8, 8, 11], list: [K('thrustWind', 'thrustHit'), K('spinWind', 'spinHit'), K('highWind', 'highHit'), K('wideWind', 'wideHit'), K3('spinWind', 'spinWind', 'slamHit')] },
        HOOKED_SWORD: { dur: [6, 7, 6, 7, 7],  list: [K('hookWind', 'hookHit'), K3('hookWind', 'hookHit', 'hookPull'), K('diagWind', 'diagHit'), K('wideWind', 'wideHit'), K('hookWind', 'hookPull')] },
        DUAL_HOOKED_SWORD: { dur: [6, 6, 7, 6, 8], list: [K('hookWind', 'hookHit'), K('clawWindL', 'clawHitL'), K('slashRevWind', 'slashRevHit'), K('wideWind', 'wideHit'), K('crossWind', 'crossHit')] },
        UNARMED:      { dur: [5, 5, 5, 6, 7],  list: [K('clawWindR', 'clawHitR'), K('clawWindL', 'clawHitL'), K('upWind', 'upHit'), K('crossWind', 'crossHit'), K('spinWind', 'spinHit')] },
        DUAL_SWORD:   { dur: [6, 6, 6, 6, 7],  list: [K('clawWindR', 'clawHitR'), K('clawWindL', 'clawHitL'), K('diagWind', 'diagHit'), K('slashRevWind', 'slashRevHit'), K('crossWind', 'crossHit')] },
        DIAMOND_ATTRACTOR: { dur: [8, 7, 8, 8, 8], list: [K('pullPose', 'pullGather'), K('diagWind', 'diagHit'), K('pullPose', 'palmPush'), K('wideWind', 'wideHit'), K('pullPose', 'pullGather')] },
        DIAMOND_BLASTER:   { dur: [8, 8, 9, 8, 10], list: [K('diagWind', 'diagHit'), K('thrustWind', 'palmPush'), K('ohWind', 'ohHit'), K('wideWind', 'wideHit'), K('slamWind', 'palmPush')] },
        OBSIDIAN_WEAPON:   { dur: [10, 11, 9, 9, 11], list: [K('ohWind', 'ohHit'), K('slamWind', 'slamHit'), K('wideWind', 'wideHit'), K('slashRevWind', 'wideHit'), K('spinWind', 'spinHit')] },
        OBSIDIAN_SWORD:    { dur: [8, 8, 9, 8, 10], list: [K('diagWind', 'diagHit'), K('wideWind', 'wideHit'), K('ohWind', 'ohHit'), K('slashRevWind', 'slashRevHit'), K('spinWind', 'spinHit')] },
        DUAL_OBSIDIAN_SWORD: { dur: [7, 7, 8, 8, 10], list: [K('clawWindR', 'clawHitR'), K('clawWindL', 'clawHitL'), K('wideWind', 'wideHit'), K('ohWind', 'ohHit'), K('crossWind', 'crossHit')] },
        NULL_HEROBRINE:    { dur: [7, 6, 8, 9, 10], list: [K('glitchWind', 'glitchHit'), K3('thrustWind', 'thrustHit', 'glitchHit'), K('glitchWind', 'palmPush'), K('spinWind', 'spinHit'), K('ohWind', 'slamHit')] },
        SWORDSMAN_HEROBRINE:{ dur: [6, 7, 6, 6, 8], list: [K('diagWind', 'diagHit'), K('wideWind', 'wideHit'), K('thrustWind', 'thrustHit'), K('upWind', 'upHit'), K('spinWind', 'spinHit')] },
        GLAIVE_HEROBRINE:  { dur: [8, 8, 8, 9, 10], list: [K('thrustWind', 'thrustHit'), K('wideWind', 'wideHit'), K('highWind', 'highHit'), K('spinWind', 'spinHit'), K('ohWind', 'slamHit')] },
        REAPER_HEROBRINE:  { dur: [9, 8, 9, 8, 11], list: [K('wideWind', 'lowHit'), K('hookWind', 'hookPull'), K('slashRevWind', 'wideHit'), K('upWind', 'upHit'), K('spinWind', 'slamHit')] },
        SLEDGEHAMMER_HEROBRINE: { dur: [12, 11, 10, 12, 13], list: [K('slamWind', 'slamHit'), K('ohWind', 'ohHit'), K('wideWind', 'slamHit'), K('slamWind', 'palmPush'), K('spinWind', 'spinHit')] },
        AEGIS_HEROBRINE:   { dur: [7, 7, 8, 7, 10], list: [K('shieldGuard', 'shieldBash'), K('diagWind', 'diagHit'), K('shieldGuard', 'wideHit'), K('thrustWind', 'thrustHit'), K3('shieldGuard', 'shieldBash', 'slamHit')] }
      };
      // 物品 → Java RigCombatStyle（来自各 Item 的 getRigCombatStyle / 原版工具类别）
      const KEY_STYLE = {
        av_diamond_claw: 'UNARMED',
        av_diamond_falchion: 'TACHI', av_diamond_warblade: 'TACHI', av_diamond_great_falchion: 'TACHI', av_diamond_sabre: 'TACHI', av_diamond_laevateinn: 'TACHI',
        av_hooked_diamond_sword: 'HOOKED_SWORD', av_hooked_iron_sword: 'HOOKED_SWORD', av_hooked_golden_sword: 'HOOKED_SWORD',
        av_diamond_knight_sword: 'SWORD', av_red_diamond_sword: 'SWORD', av_jade_sword: 'SWORD', av_golden_mace: 'SWORD', av_diamond_mace: 'SWORD',
        av_diamond_halberd: 'AXE',
        av_diamond_knife: 'DAGGER', av_knife: 'DAGGER', av_diamond_armblade: 'DAGGER', av_diamond_moon_blade: 'DAGGER', av_golden_moon_blade: 'DAGGER',
        av_diamond_attractor_sword: 'DIAMOND_ATTRACTOR', av_diamond_blaster_sword: 'DIAMOND_BLASTER',
        av_diamond_longsword: 'LONGSWORD', av_diamond_chipped_longsword: 'LONGSWORD', av_golden_longsword: 'LONGSWORD', av_iron_longsword: 'LONGSWORD', av_ruby_longsword: 'LONGSWORD',
        av_diamond_greataxe: 'GREATAXE', av_diamond_battleaxe: 'GREATAXE',
        av_diamond_sickle: 'SICKLE', av_iron_sickle: 'SICKLE',
        av_double_diamond_glaive: 'STAFF', av_twin_diamond_spear: 'STAFF',
        av_iron_cleaver: 'GREATSWORD', av_diamond_greatsword: 'GREATSWORD', av_ruby_greatsword: 'GREATSWORD',
        av_jessica_the_dark_shield: 'AEGIS_HEROBRINE',
        hv_shadow_obsidian_weapon: 'OBSIDIAN_WEAPON', hv_obsidian_weapon: 'OBSIDIAN_WEAPON', hv_shadow_obsidian_pillar: 'OBSIDIAN_WEAPON', hv_bedrock_weapon: 'OBSIDIAN_WEAPON',
        hv_null_weapon: 'NULL_HEROBRINE', hv_null_sword: 'SWORD', hv_null_axe: 'AXE', hv_null_pickaxe: 'AXE', hv_null_shovel: 'AXE', hv_null_hoe: 'SICKLE',
        hv_ender_glaive: 'GLAIVE_HEROBRINE', hv_ender_slayer_scythe: 'REAPER_HEROBRINE', hv_demoniac_voltage_reaver: 'SWORDSMAN_HEROBRINE',
        hv_obsidian_sledgehammer: 'SLEDGEHAMMER_HEROBRINE', hv_ender_aegis: 'AEGIS_HEROBRINE',
        hv_shadow_obsidian_sword: 'OBSIDIAN_SWORD', hv_warden_axe: 'AXE'
      };
      const DUAL_MAP = { av_hooked_diamond_sword: 'DUAL_HOOKED_SWORD', av_hooked_iron_sword: 'DUAL_HOOKED_SWORD', av_hooked_golden_sword: 'DUAL_HOOKED_SWORD', av_diamond_knight_sword: 'DUAL_SWORD', av_red_diamond_sword: 'DUAL_SWORD', av_jade_sword: 'DUAL_SWORD', av_golden_mace: 'DUAL_SWORD', av_diamond_mace: 'DUAL_SWORD', av_diamond_longsword: 'DUAL_SWORD', av_diamond_chipped_longsword: 'DUAL_SWORD', av_golden_longsword: 'DUAL_SWORD', av_iron_longsword: 'DUAL_SWORD', av_ruby_longsword: 'DUAL_SWORD', hv_shadow_obsidian_sword: 'DUAL_OBSIDIAN_SWORD', hv_null_sword: 'DUAL_SWORD' };
      function shortKey(key) { return key ? key.replace(/^annoyingvillagers_/, '') : ''; }
      function styleOfKey(key, dual) {
        const sk = shortKey(key);
        if (dual && DUAL_MAP[sk]) return DUAL_MAP[sk];
        return KEY_STYLE[sk] || null;
      }
      function weaponStyle(key) {
        const sk = shortKey(key);
        if (!KEY_STYLE[sk]) return null;
        let style = KEY_STYLE[sk];
        // 副手同握一把可双持武器 → 切到 Java 的 getDualRigCombatStyle（Dual* 风格）
        try { const g = (typeof window !== 'undefined' && (window.game || (window.OpusMC && window.OpusMC.game))) || (typeof api !== 'undefined' && api.raw && api.raw.game); const p = g && g.player; if (p && DUAL_MAP[sk] && p.inv && p.inv.slots) { const off = p.inv.slots[40]; const ok = off && ITEMS[off.id] && shortKey(ITEMS[off.id].key) === sk; if (ok && DUAL_MAP[sk] !== style) { const dual = DUAL_MAP[sk]; if (STYLES[dual]) style = dual; } } } catch (e) { }
        return style;
      }
      function tickNow() { return performance.now(); }
      function findFrames(list, t) {
        for (let i = 0; i < list.length - 1; i++) {
          const a = list[i], b = list[i + 1];
          if (t <= b[0]) { const pa = POSE[a[1]], pb = POSE[b[1]]; const u = clamp((t - a[0]) / Math.max(1e-4, b[0] - a[0]), 0, 1); const out = new Array(12); for (let j = 0; j < 12; j++) out[j] = pa[j] + (pb[j] - pa[j]) * u; return out; }
        }
        return POSE.ready;
      }
      function applyPose(P, v, p) {
        const d = D;
        P.rarm = { rx: v[0] * d, ry: v[1] * d, rz: v[2] * d };
        P.larm = { rx: v[3] * d, ry: v[4] * d, rz: v[5] * d };
        P.body = { ry: v[6] * d, rx: v[7] * d };
        P.head = { rx: (p.pitch || 0) + v[8] * d, ry: ((P.head && P.head.ry) || 0) + v[9] * d };
        P.rleg = { rx: v[10] * d }; P.lleg = { rx: v[11] * d };
      }
      function firstPersonCurve(style, t) {
        if (style === 'chop') return t < 0.45 ? (t / 0.45) * 0.3 : 0.3 + Math.pow((t - 0.45) / 0.55, 1.7) * 0.7;
        if (style === 'thrust') return Math.min(1, t * 1.5);
        if (style === 'cleave') return t < 0.25 ? (t / 0.25) * 0.2 : 0.2 + Math.pow((t - 0.25) / 0.75, 1.25) * 0.8;
        if (style === 'fast') return Math.sqrt(t);
        if (style === 'spin') return t;
        return t;
      }
      function category(style) {
        if (style === 'GREATAXE' || style === 'OBSIDIAN_WEAPON' || style === 'SLEDGEHAMMER_HEROBRINE' || style === 'GREATSWORD') return 'chop';
        if (style === 'STAFF' || style === 'GLAIVE_HEROBRINE' || style === 'LONGSWORD') return 'thrust';
        if (style === 'AXE' || style === 'REAPER_HEROBRINE' || style === 'SICKLE' || style === 'OBSIDIAN_SWORD') return 'cleave';
        if (style === 'DAGGER') return 'fast';
        return 'slash';
      }
      return { POSE, STYLES, KEY_STYLE, DUAL_MAP, styleOfKey, weaponStyle, findFrames, applyPose, firstPersonCurve, category, shortKey };
    })();
    // 供攻击事件 / 测试读取当前连击对应的风格与段数
    function avAtkInfo(p) {
      const key = p && p.inv && p.inv.held && ITEMS[p.inv.held.id] ? ITEMS[p.inv.held.id].key : null;
      const style = key ? ANIM.weaponStyle(key) : null;
      if (!style) return null;
      const st = ANIM.STYLES[style], idx = Math.max(0, ((p.avCombo || 1) - 1) % st.list.length);
      return { style: style, idx: idx, dur: st.dur[idx], frames: st.list[idx] };
    }
    function applyCombatAnim() {
      if (typeof Player === 'undefined' || typeof Game === 'undefined' || typeof ITEMS === 'undefined') return;
      if (Player.prototype.__avAnim) return;
      const _swing = Player.prototype.swing;
      Player.prototype.swing = function () {
        try {
          const held = this.inv && this.inv.held, k = held && ITEMS[held.id] ? ITEMS[held.id].key : null;
          const style = k ? ANIM.weaponStyle(k) : null;
          if (style && ANIM.STYLES[style]) {
            const st = ANIM.STYLES[style];
            this.swingN = (this.swingN || 0) + 1;
            if (!(this.swingT > 3)) {
              if (this.avHeldKey !== k) { this.avHeldKey = k; this.avCombo = 0; }
              this.avCombo = (this.avCombo || 0) + 1;
              const idx = (this.avCombo - 1) % st.list.length, dur = st.dur[idx];
              this.swingT = dur; this.swingDur = dur; this.swingStab = style === 'STAFF' || style === 'GLAIVE_HEROBRINE' || style === 'LONGSWORD';
              this.swingHand = this.offSwing ? 'off' : 'main';
              this.avStyle = style; this.avIdx = idx;
            }
            return;
          }
        } catch (e) { }
        return _swing.apply(this, arguments);
      };
      const _pose = Game.prototype.playerPose;
      Game.prototype.playerPose = function (a) {
        const P = _pose.call(this, a), p = this.player;
        try {
          const info = avAtkInfo(p);
          if (info && p.swingT > 0) {
            const dur = p.swingDur || info.dur, t = clamp((dur - p.swingT + (a || 0)) / dur, 0, 1);
            const v = ANIM.findFrames(info.frames, t);
            ANIM.applyPose(P, v, p);
            // 空中攻击（Java * _JUMP_ATTACK）：双腿收起，上身前压加强下劈
            if (p.onGround === false) { P.rleg = { rx: -0.75 }; P.lleg = { rx: -0.35 }; P.body.rx = (P.body.rx || 0) + 0.22; P.rarm.rx += 0.35; P.larm.rx += 0.35; }
            // 冲刺攻击（Java * _DASH_ATTACK）：身体前倾弓步突进
            else if (p.sprinting) { P.body.rx = (P.body.rx || 0) + 0.3; P.rleg = { rx: 0.55 }; P.lleg = { rx: -0.5 }; P.rarm.rx += 0.28; P.larm.rx += 0.2; }
            return P;
          }
          // 技能动作（对应 Java 各技能的挥砍 / 引导 / 格挡 / 举天召唤 / 变身解放）
          const nowT = now(), heldK = p.inv && p.inv.held && ITEMS[p.inv.held.id] ? ITEMS[p.inv.held.id].key : null;
          // 末影之盾 / 黑暗之盾持续格挡
          try { const s = ST(); if (s && s.guardUntil > nowT && /hv_ender_aegis|av_jessica_the_dark_shield/.test(heldK || '')) { ANIM.applyPose(P, ANIM.POSE.shieldGuard, p); return P; } } catch (e) { }
          if (p.avAction && p.avActionUntil > nowT) {
            const k2 = 1 - clamp((p.avActionUntil - nowT) / 500, 0, 1), w = Math.sin(k2 * Math.PI);
            let v = null;
            if (p.avAction === 'guard') v = ANIM.POSE.shieldGuard;
            else if (p.avAction === 'pull') v = k2 < 0.5 ? ANIM.POSE.pullPose : ANIM.POSE.pullGather;
            else if (p.avAction === 'push') v = k2 < 0.4 ? ANIM.POSE.palmWind : ANIM.POSE.palmPush;
            else if (p.avAction === 'slam') v = k2 < 0.45 ? ANIM.POSE.slamWind : ANIM.POSE.slamHit;
            else if (p.avAction === 'summon') v = ANIM.POSE.skyPoint;
            else if (p.avAction === 'transform') v = ANIM.POSE.burst;
            else if (p.avAction === 'slash') v = ANIM.findFrames(K_SAFE(), k2);
            if (v) { const vv = v.slice(); vv[7] += 4 * w; ANIM.applyPose(P, vv, p); return P; }
          }
        } catch (e) { }
        return P;
      };
      function K_SAFE() { return [[0, 'ready'], [0.26, 'diagWind'], [0.48, 'diagHit'], [0.66, 'diagHit'], [1, 'ready']]; }
      const _dhs = Game.prototype.drawHandStack;
      Game.prototype.drawHandStack = function (st, left, a, env) {
        const p = this.player; let savedT = 0, savedDur = 6, changed = false;
        try {
          if (!left && p && p.swingT > 0 && st && ITEMS[st.id]) {
            const key = ITEMS[st.id].key, style = ANIM.weaponStyle(key);
            if (style && ANIM.STYLES[style]) {
              const idx = Math.max(0, ((p.avCombo || 1) - 1) % ANIM.STYLES[style].list.length);
              const dur = p.swingDur || ANIM.STYLES[style].dur[idx], prog = clamp((dur - p.swingT + (a || 0)) / dur, 0, 1);
              savedT = p.swingT; savedDur = p.swingDur || 6; changed = true;
              p.swingT = Math.max(0.001, 6 * (1 - ANIM.firstPersonCurve(ANIM.category(style), prog))); p.swingDur = 6;
            }
          }
        } catch (e) { }
        try { return _dhs.call(this, st, left, a, env); }
        finally { if (changed) { p.swingT = savedT; p.swingDur = savedDur; } }
      };
      // 普通（非长矛/盾/弓类）模组武器的第一人称手持动画在 Game.prototype.drawHand 里（内部硬编码 6 tick），
      // 这里按武器风格的出招曲线临时换算 swingT，再交给引擎原生手持动画去画。
      const _drawHand = Game.prototype.drawHand;
      Game.prototype.drawHand = function (a, env) {
        const p = this.player; let savedT = 0, savedDur = 6, changed = false;
        try {
          const held = p && p.inv && p.inv.held, def = held && ITEMS[held.id];
          if (held && def && p.swingT > 0 && p.swingHand !== 'off') {
            const style = ANIM.weaponStyle(def.key), stl = ANIM.STYLES[style];
            if (stl) {
              const idx = Math.max(0, ((p.avCombo || 1) - 1) % stl.list.length), dur = p.swingDur || stl.dur[idx], prog = clamp((dur - p.swingT + (a || 0)) / dur, 0, 1);
              savedT = p.swingT; savedDur = p.swingDur || 6; changed = true;
              p.swingT = Math.max(0.001, 6 * (1 - ANIM.firstPersonCurve(ANIM.category(style), prog))); p.swingDur = 6;
            }
          }
        } catch (e) { }
        try { return _drawHand.call(this, a, env); }
        finally { if (changed) { p.swingT = savedT; p.swingDur = savedDur; } }
      };
      Player.prototype.__avAnim = true;
    }
    applyCombatAnim();

    // ================= 村民 / Herobrine 战士 NPC（原版模组实体战斗的还原：剑士、神盾、长戟、死神、重锤、Null） =================
    // 原版 Java RigAnimationSpecs 逐动画曲线（由 tools/export_rig_curves.py 从 AnnoyingLib 源码抽取）：
    // [时长秒, right_hand.x, left_hand.x, right_lower_leg.x, left_lower_leg.x]，各 21 个采样点
    var AV_CURVES = {"SWORD":[[1.15,[-11.9,-18.3,-25.4,-34.4,-43.4,-37.2,-36.2,-39.0,-41.7,-42.8,-40.0,-37.2,-34.3,-31.5,-28.7,-25.9,-23.1,-20.3,-17.5,-14.7,-11.9],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.6,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,1.1,1.2,1.3],[-12.9,-42.8,-67.7,-53.6,-31.9,-38.1,-44.3,-42.7,-40.4,-38.1,-35.8,-33.5,-31.2,-28.9,-26.6,-24.3,-22.0,-19.7,-17.5,-15.2,-12.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,7.3,20.2,71.3,80.5,77.1,73.7,70.3,66.7,62.3,58.0,53.6,49.2,44.9,40.5,36.1,31.8,27.4,23.0,18.7,14.3],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.9,-0.2,0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.2,-0.4,-0.5,-0.7,-0.8,-0.9,-1.1,-1.2,-1.3,-1.5,-1.6,-1.7],[17.6,18.9,24.2,22.3,12.6,22.5,32.5,32.0,30.5,25.2,17.4,17.4,17.4,17.4,17.5,17.5,17.5,17.5,17.5,17.6,17.6],[-0.1,-0.1,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,0.8,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.3,0.4,0.6,0.7,0.9,1.0,1.2,1.3,1.5,1.6],[6.4,21.4,38.0,22.0,-41.7,2.9,9.0,19.5,-66.1,-81.3,-108.7,-121.9,-131.4,-137.8,-143.6,-148.4,-153.2,-158.2,-163.3,-168.4,-173.6],[0.0,11.6,19.8,60.9,106.1,91.6,86.9,88.7,95.1,101.5,107.1,114.3,121.7,129.4,137.0,144.6,152.1,159.3,166.2,173.1,180.0],[0.0,-17.0,-13.0,-17.5,-107.1,-80.8,-82.4,-71.6,-152.5,-161.2,-183.4,-191.4,-195.5,-196.3,-196.2,-194.5,-192.8,-190.2,-186.8,-183.4,-180.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.0,[-21.4,-66.1,-102.5,-83.8,-69.7,-61.6,-85.1,-66.2,-36.6,-36.2,-47.4,-58.6,-69.7,-80.9,-92.1,-93.3,-93.2,-82.3,-62.0,-41.7,-21.4],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-22.3,-47.2,-67.5,-60.7,-53.9,-92.0,-8.3,-10.4,-8.2,-42.4,-49.1,-46.7,-44.4,-48.6,-59.3,-70.1,-54.6,-29.5,-27.1,-24.7,-22.3],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.0,0.0,0.0],[21.0,41.9,62.7,63.4,56.4,31.6,7.3,97.0,73.8,93.7,96.2,96.0,95.8,95.5,91.7,87.8,72.0,64.1,49.7,35.4,21.0],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,0.0],[24.9,35.8,42.2,57.3,113.6,102.9,84.1,79.9,65.3,58.6,57.6,56.6,55.5,49.5,43.4,39.2,53.8,55.9,45.6,35.2,24.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,-0.0,-0.0,-0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.9,43.6,63.7,62.3,55.1,42.0,-39.5,-79.0,-1.3,75.0,74.3,76.1,77.9,80.5,67.9,60.3,46.5,30.6,30.7,26.3,21.9],[0.0,14.0,25.4,25.5,36.4,58.1,114.4,138.1,104.7,97.8,103.1,108.5,113.9,120.1,117.4,101.1,65.2,39.7,26.0,13.0,0.0],[0.0,-2.4,0.1,0.9,-1.3,-6.5,-86.1,-98.0,-53.5,16.4,12.6,10.3,8.1,-1.7,-24.4,-42.8,-36.6,-31.3,-20.3,-10.1,0.0],[28.1,43.8,59.9,52.4,41.0,46.1,65.1,91.6,64.9,64.7,62.3,59.9,60.4,66.1,74.0,84.4,78.5,55.0,46.1,37.1,28.1],[0.0,17.4,30.7,23.7,-1.3,4.9,2.8,10.1,3.8,0.3,-1.5,-3.3,-3.7,-2.6,-1.3,3.8,4.1,1.4,1.0,0.5,0.0],[0.0,10.4,22.8,32.5,14.0,8.6,-0.8,1.4,-7.1,-4.7,-1.8,1.1,4.3,6.2,6.3,2.1,1.9,4.3,2.9,1.4,0.0]],[1.5,[-11.9,-40.1,-65.6,-86.5,-78.3,-63.4,-58.4,-34.3,-17.6,-33.2,-39.8,-40.6,-38.7,-34.2,-24.7,-25.7,-31.3,-26.5,-21.6,-16.7,-11.9],[0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1],[1.3,0.5,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3,0.6,1.0,1.3],[-12.9,-33.1,-53.3,-86.7,-66.7,-59.1,-86.9,-70.6,-50.6,-60.3,-70.1,-72.5,-74.9,-77.6,-80.7,-83.8,-79.2,-62.6,-46.1,-29.5,-12.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,56.8,89.9,93.0,101.9,44.7,0.3,29.3,28.4,32.4,33.7,32.4,28.2,20.4,18.8,26.5,34.2,29.2,24.3,19.3,14.3],[0.1,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1],[-1.7,-0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.4,-0.9,-1.3,-1.7],[17.6,8.9,0.3,8.8,52.7,51.9,30.3,68.9,70.6,72.2,72.7,72.6,72.5,74.0,75.4,76.8,68.8,56.0,43.2,30.4,17.6],[-0.1,-0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.1,-0.1,-0.1],[1.6,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.6,0.9,1.3,1.6],[6.4,61.0,121.3,109.0,86.2,69.7,74.1,66.0,54.3,65.4,73.3,79.6,81.1,76.8,65.8,60.1,57.6,44.6,31.5,18.7,6.4],[0.0,36.1,41.1,13.6,12.2,24.2,-7.2,13.3,69.8,62.5,57.7,54.3,51.1,48.0,44.6,33.4,23.0,17.5,12.0,6.2,0.0],[0.0,19.8,57.7,29.5,-3.9,-11.5,0.1,23.9,30.3,38.1,43.6,47.9,45.9,36.7,19.6,10.7,7.8,4.9,2.1,0.1,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.0,[-21.4,-29.4,-37.4,-45.4,-53.4,-59.4,-56.0,-50.3,-68.8,-55.7,-16.0,-17.0,-36.8,-56.5,-76.3,-88.7,-83.6,-68.0,-52.5,-36.9,-21.4],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-22.3,-30.8,-39.4,-48.0,-56.5,-75.1,-18.9,-70.0,-72.7,-91.2,-9.1,-7.8,-31.2,-73.0,-104.8,-125.4,-119.5,-103.0,-76.1,-49.2,-22.3],[0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.0,0.0,0.0,0.1,0.1,0.1,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.0,44.2,67.3,90.5,92.6,73.7,62.4,58.6,54.8,62.0,44.3,40.7,37.1,40.6,51.2,55.7,45.6,34.1,29.8,25.4,21.0],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[24.9,37.1,49.4,61.6,68.2,58.1,54.4,61.1,78.0,101.2,98.9,96.5,94.2,88.8,80.6,65.6,50.6,44.2,37.8,31.3,24.9],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.9,25.5,29.0,5.3,30.1,27.4,11.4,5.2,22.3,-11.0,88.3,87.3,97.6,107.9,116.3,92.7,47.0,17.9,19.3,20.6,21.9],[0.0,25.0,50.1,73.4,52.6,-6.6,-12.2,-5.9,4.6,17.8,16.2,2.3,1.9,1.4,-6.1,-11.9,13.1,23.1,15.4,7.7,0.0],[0.0,-15.1,-30.2,-67.5,-40.5,-1.1,14.2,-4.1,-18.0,-11.2,-6.1,-7.2,-4.9,-2.5,11.6,33.9,25.6,1.2,0.8,0.4,0.0],[28.1,39.0,53.3,72.9,23.6,9.8,15.9,-19.0,-57.1,-102.7,84.0,93.9,48.4,7.2,-27.3,-70.4,-115.0,-142.0,-145.3,-148.6,-151.9],[0.0,-20.4,-40.3,-59.3,-118.0,-140.3,-170.0,-140.4,-121.3,-135.6,-109.6,-111.6,-115.1,-129.2,-139.4,-143.7,-152.1,-163.5,-169.0,-174.5,-180.0],[0.0,1.6,-3.5,-14.5,23.9,-49.7,-47.2,-32.0,34.9,72.7,-13.6,-24.6,19.3,54.9,86.5,128.6,162.7,176.6,177.8,178.9,180.0]],[1.25,[-11.9,-20.6,-29.3,-36.4,-42.4,-50.7,-62.4,-30.9,-9.4,-19.4,-29.3,-41.4,-55.0,-68.6,-79.1,-85.0,-82.4,-64.8,-47.2,-29.5,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.1,0.1,0.1,0.1],[1.3,0.8,0.4,0.1,0.1,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.1,0.4,0.7,1.0,1.3],[-12.9,-44.4,-75.9,-93.7,-92.6,-89.1,-79.0,-49.5,-30.6,-33.6,-36.6,-36.3,-33.7,-31.1,-28.5,-25.9,-23.3,-20.7,-18.1,-15.5,-12.9],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,47.0,79.7,101.6,109.7,108.8,81.7,76.4,82.3,85.8,89.3,91.1,91.8,89.7,86.2,80.8,75.3,60.1,44.8,29.5,14.3],[0.1,0.1,0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.1,0.1,0.1],[-1.7,-1.1,-0.4,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.1,-0.5,-0.9,-1.3,-1.7],[17.6,53.6,89.7,110.3,109.3,103.1,77.2,41.6,33.5,42.2,50.9,54.4,54.5,55.2,58.3,61.4,59.7,49.2,38.6,28.1,17.6],[-0.1,-0.1,-0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.1,-0.1],[1.6,1.0,0.4,0.1,0.0,0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.5,0.8,1.2,1.6],[6.4,14.1,21.7,23.6,10.1,44.7,38.5,62.1,71.2,56.2,48.1,46.0,92.8,26.2,27.5,27.3,26.1,21.2,16.3,11.4,6.4],[0.0,0.7,1.4,21.2,71.8,113.4,122.6,109.0,106.8,114.1,115.5,106.3,92.0,73.5,57.7,44.7,33.5,25.1,16.8,8.4,0.0],[0.0,-9.2,-18.5,-20.8,-24.8,18.3,10.6,5.0,2.4,-11.9,-18.0,-17.8,31.3,-33.4,-30.1,-27.5,-25.2,-18.9,-12.6,-6.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"LONGSWORD":[[1.4,[-11.9,-81.8,-89.5,-56.1,-42.7,-48.4,-45.9,-45.9,-55.8,-65.6,-68.6,-66.5,-62.9,-62.6,-62.4,-62.1,-61.9,-61.6,-46.7,-29.3,-11.9],[0.1,0.3,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.3,0.0,0.0,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.4,0.8,1.3],[-12.9,-88.4,-114.2,-117.6,-120.7,-102.1,-104.4,-104.9,-104.0,-103.1,-102.3,-101.4,-94.9,-84.9,-79.3,-73.6,-68.0,-62.4,-47.0,-29.9,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,46.4,46.5,42.3,72.5,54.9,98.2,106.7,103.5,100.3,94.4,86.3,75.4,65.8,63.9,62.1,60.2,52.2,39.6,26.9,14.3],[0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.4,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.3,-0.8,-1.3,-1.7],[17.6,64.2,82.6,83.4,46.1,27.7,48.2,55.8,53.7,51.6,49.5,48.5,50.2,52.6,59.1,65.5,72.0,70.0,53.5,35.5,17.6],[-0.1,-0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.1],[1.6,0.4,-0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.5,1.1,1.6],[6.4,11.2,35.3,32.7,34.6,61.7,95.8,61.8,60.4,56.9,57.6,58.9,56.1,50.3,44.1,38.0,31.8,26.3,19.8,13.1,6.4],[0.0,50.4,63.1,57.5,41.0,57.5,66.1,55.0,47.5,37.9,34.1,41.3,43.1,41.3,41.6,41.9,42.2,38.0,25.9,12.9,0.0],[0.0,6.5,20.1,7.6,0.5,30.8,50.9,22.6,30.4,31.9,30.9,30.6,26.0,18.3,11.7,5.1,-1.6,-6.8,-5.2,-2.6,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.65,[-21.4,-39.9,-56.4,-53.6,-59.8,-73.5,-70.9,-66.4,-65.8,-56.7,-40.7,-29.3,-31.3,-33.3,-35.3,-38.4,-43.0,-51.4,-61.9,-52.0,-21.4],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0],[-22.3,-40.3,-58.3,-76.4,-81.2,-82.1,-74.3,-75.4,-73.7,-37.3,-14.8,-11.6,-13.5,-20.7,-27.9,-35.1,-44.9,-55.1,-65.3,-54.5,-22.3],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0],[21.0,43.9,66.7,86.7,100.2,92.4,73.1,20.1,26.3,50.9,57.2,48.9,43.3,40.5,37.7,34.9,32.2,29.4,26.6,23.8,21.0],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0],[0.0,-0.0,-0.0,-0.0,0.0,0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[24.9,30.6,37.8,57.2,74.4,74.7,72.9,91.8,94.1,92.7,80.6,73.2,67.9,62.5,57.1,51.8,46.4,41.0,35.7,30.3,24.9],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.9,14.9,49.4,-20.3,-13.9,-62.1,-120.7,-159.6,-160.6,-119.4,-114.6,-107.1,-102.9,-102.2,-101.6,-100.9,-113.5,-128.1,-131.4,-138.2,-158.1],[0.0,62.4,120.0,112.0,115.3,128.5,159.8,175.0,175.7,182.0,180.0,181.4,182.2,182.2,182.3,182.4,181.0,179.3,178.6,178.3,180.0],[0.0,-25.1,-3.0,-73.2,-81.9,-141.9,-173.8,-168.2,-172.3,-177.5,-171.3,-169.5,-169.1,-170.5,-171.8,-173.1,-173.7,-174.2,-174.6,-175.9,-180.0],[28.1,29.5,30.9,39.1,41.4,49.2,46.8,46.3,53.3,42.3,56.7,65.2,68.3,65.9,63.4,60.9,56.4,51.5,49.7,44.7,28.1],[0.0,-2.0,-4.0,-5.7,-4.9,-13.3,-21.2,-21.2,-20.0,-5.1,-0.3,0.0,1.0,2.7,4.4,6.1,-0.3,-7.9,-7.6,-6.1,0.0],[0.0,2.2,4.5,4.6,5.3,2.4,-0.4,-4.5,-10.5,-5.2,-4.0,0.7,1.5,-1.8,-5.1,-8.5,-10.3,-11.9,-10.9,-8.4,0.0]],[1.55,[-11.9,-67.1,-84.0,-61.8,-64.5,-31.4,-26.7,-27.2,-23.8,-20.4,-17.0,-29.3,-53.8,-63.2,-62.1,-60.9,-59.8,-55.6,-41.0,-26.5,-11.9],[0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,0.0,0.1,0.1,0.1],[1.3,0.3,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.5,0.9,1.3],[-12.9,-49.7,-68.1,-96.5,-90.8,-85.9,-90.2,-96.9,-103.7,-104.9,-101.5,-98.0,-94.5,-90.6,-82.7,-74.9,-67.1,-57.6,-42.7,-27.8,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,50.2,74.4,99.5,42.4,84.5,92.7,92.5,89.5,86.6,83.7,80.8,77.2,72.6,68.0,63.4,58.8,52.3,39.7,27.0,14.3],[0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.4,0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.2,-0.7,-1.2,-1.7],[17.6,68.5,98.1,67.4,74.7,37.3,22.0,28.1,41.0,44.0,47.0,54.2,60.3,61.5,62.0,61.7,61.4,58.2,44.6,31.1,17.6],[-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,0.0,0.1,0.1,0.0,-0.1,-0.1],[1.6,0.4,-0.0,0.0,0.0,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,0.1,0.6,1.1,1.6],[6.4,6.8,0.8,-27.3,-2.6,113.9,126.4,129.9,130.8,131.7,108.0,111.4,105.8,87.3,67.4,51.0,37.9,28.0,20.8,13.6,6.4],[0.0,4.8,0.9,-0.1,16.1,73.6,76.2,76.6,79.4,82.3,84.9,80.1,63.6,48.0,43.5,36.5,27.3,17.6,11.8,5.9,0.0],[0.0,-9.4,-13.1,-8.1,-4.8,43.3,54.4,58.3,58.7,59.1,35.5,43.9,52.0,47.1,29.4,13.4,0.4,-7.3,-4.8,-2.4,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.35,[-21.4,-28.3,-35.3,-60.2,-93.2,-20.8,-86.7,-68.4,-27.9,-44.3,-71.1,-50.6,-52.4,-52.2,-62.4,-70.5,-61.8,-67.5,-67.9,-44.6,-21.4],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.1,0.0,0.0,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-22.3,-37.9,-53.5,-66.2,-101.1,-99.2,-107.7,-80.8,-36.7,-73.0,-7.1,-7.1,-7.1,-7.1,-11.4,-71.8,-110.0,-106.8,-78.9,-50.6,-22.3],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,0.0,0.1,0.0,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.0,40.4,59.7,68.3,63.6,66.6,72.5,78.0,50.8,42.6,79.0,78.9,70.7,68.1,65.5,54.4,29.5,41.9,48.1,34.5,21.0],[0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,0.0],[24.9,34.1,43.4,56.9,67.8,64.4,49.0,35.7,49.8,77.9,73.1,83.6,84.3,80.3,72.2,60.8,46.1,31.7,22.0,23.5,24.9],[0.0,0.0,0.1,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0],[0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.0,0.0],[21.9,36.0,50.1,89.7,85.9,14.8,15.9,18.1,80.1,136.2,41.5,-2.7,5.3,13.1,28.4,41.5,42.8,39.8,34.2,28.1,21.9],[0.0,8.4,16.8,28.3,28.8,32.4,54.5,30.5,-39.4,64.1,59.6,52.7,55.6,53.7,47.8,29.2,18.7,22.4,23.0,11.5,0.0],[0.0,0.7,1.3,4.0,6.9,-13.7,-12.1,-26.3,10.5,102.6,5.6,-37.5,-28.8,-19.9,-3.2,14.4,28.6,32.8,27.1,13.6,0.0],[28.1,35.3,42.4,35.0,72.4,96.1,69.3,11.7,-20.0,34.4,72.2,83.6,86.7,83.1,78.2,94.8,75.9,36.7,16.7,22.4,28.1],[0.0,-5.4,-10.8,-2.1,14.6,17.5,29.8,10.9,3.9,-4.7,39.5,15.7,-4.3,-1.8,3.9,1.7,-3.5,-12.1,-8.9,-4.5,0.0],[0.0,-2.9,-5.8,-14.3,-22.7,-9.1,16.6,21.5,15.1,-11.3,-8.3,-0.5,1.6,-4.0,-10.8,-22.8,-42.3,-24.2,0.2,0.1,0.0]],[1.9,[-11.9,-56.7,-94.1,-83.0,-49.2,-40.4,-34.8,-32.9,-40.4,-50.1,-46.9,-43.6,-40.4,-37.1,-33.8,-33.6,-33.0,-27.7,-22.4,-17.2,-11.9],[0.1,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.5,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,-0.0,0.0,0.0,0.1,0.1,0.1,0.4,0.7,1.0,1.3],[-12.9,-93.9,-103.6,-101.3,-95.6,-112.5,-97.8,-98.4,-94.3,-90.3,-86.3,-82.3,-78.2,-74.2,-70.2,-61.6,-51.9,-42.1,-32.4,-22.6,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,0.0],[0.0,0.0,-0.0,-0.0,0.0,-0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[14.3,62.6,79.4,80.8,65.8,74.0,83.4,76.3,79.9,79.9,73.0,62.6,52.1,41.6,31.2,48.4,53.4,43.6,33.8,24.1,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.5,-0.9,-1.3,-1.7],[17.6,29.1,22.9,53.7,119.6,83.3,79.9,65.4,72.5,75.0,75.3,73.5,71.7,70.0,68.2,61.0,52.3,43.6,34.9,26.3,17.6],[-0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.0,-0.1,-0.1],[1.6,0.0,-0.1,-0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.2,0.5,0.8,1.1,1.3,1.6],[6.4,17.2,73.6,73.2,40.1,66.8,55.7,36.3,34.5,32.7,31.6,31.1,30.5,27.8,24.7,21.5,18.2,15.3,12.3,9.4,6.4],[0.0,48.4,-14.0,-8.8,-12.7,4.3,3.7,-0.5,-17.2,-25.7,-19.9,-6.5,7.0,20.4,33.9,34.0,29.6,22.2,14.8,7.4,0.0],[0.0,7.1,23.5,-1.8,23.1,9.9,18.6,5.8,10.0,13.8,13.7,10.2,6.7,2.0,-2.9,-9.1,-13.6,-10.2,-6.8,-3.4,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"DAGGER":[[1.15,[-11.9,-18.3,-25.4,-34.4,-43.4,-37.2,-36.2,-39.0,-41.7,-42.8,-40.0,-37.2,-34.3,-31.5,-28.7,-25.9,-23.1,-20.3,-17.5,-14.7,-11.9],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.6,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.1,0.2,0.3,0.4,0.5,0.6,0.7,0.8,0.9,1.1,1.2,1.3],[-12.9,-42.8,-67.7,-53.6,-31.9,-38.1,-44.3,-42.7,-40.4,-38.1,-35.8,-33.5,-31.2,-28.9,-26.6,-24.3,-22.0,-19.7,-17.5,-15.2,-12.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,7.3,20.2,71.3,80.5,77.1,73.7,70.3,66.7,62.3,58.0,53.6,49.2,44.9,40.5,36.1,31.8,27.4,23.0,18.7,14.3],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.9,-0.2,0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.2,-0.4,-0.5,-0.7,-0.8,-0.9,-1.1,-1.2,-1.3,-1.5,-1.6,-1.7],[17.6,18.9,24.2,22.3,12.6,22.5,32.5,32.0,30.5,25.2,17.4,17.4,17.4,17.4,17.5,17.5,17.5,17.5,17.5,17.6,17.6],[-0.1,-0.1,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,0.8,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.3,0.4,0.6,0.7,0.9,1.0,1.2,1.3,1.5,1.6],[6.4,21.4,38.0,22.0,-41.7,2.9,9.0,19.5,-66.1,-81.3,-108.7,-121.9,-131.4,-137.8,-143.6,-148.4,-153.2,-158.2,-163.3,-168.4,-173.6],[0.0,11.6,19.8,60.9,106.1,91.6,86.9,88.7,95.1,101.5,107.1,114.3,121.7,129.4,137.0,144.6,152.1,159.3,166.2,173.1,180.0],[0.0,-17.0,-13.0,-17.5,-107.1,-80.8,-82.4,-71.6,-152.5,-161.2,-183.4,-191.4,-195.5,-196.3,-196.2,-194.5,-192.8,-190.2,-186.8,-183.4,-180.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[0.85,[-11.9,-14.4,-17.0,-19.6,-22.1,-19.7,-7.4,-11.6,-15.8,-18.2,-20.2,-22.1,-24.0,-25.7,-23.8,-21.8,-19.8,-17.8,-15.8,-13.9,-11.9],[0.1,0.4,0.7,0.9,1.2,1.2,0.7,0.5,0.4,0.2,-0.0,-0.3,-0.5,-0.7,-0.6,-0.5,-0.4,-0.2,-0.1,-0.0,0.1],[1.3,-0.3,-1.9,-3.5,-5.1,-5.2,-1.8,-1.1,-0.5,-1.6,-3.3,-4.9,-6.5,-8.0,-6.7,-5.4,-4.0,-2.7,-1.4,-0.0,1.3],[-12.9,-29.9,-47.0,-63.9,-69.4,-61.3,-51.7,-42.2,-36.0,-35.5,-36.7,-37.9,-39.1,-40.0,-36.3,-32.6,-29.0,-25.1,-21.0,-16.9,-12.9],[0.0,-1.6,-3.2,-1.4,-4.1,-9.3,-3.5,2.2,3.3,3.0,2.3,1.7,1.0,0.4,-0.0,-0.5,-0.9,-0.9,-0.6,-0.3,0.0],[0.0,9.7,19.4,28.8,31.1,25.9,21.8,17.8,14.7,14.9,16.2,17.5,18.7,19.8,17.1,14.5,11.8,9.0,6.0,3.0,0.0],[14.3,22.7,31.1,39.5,48.0,60.3,80.8,91.9,88.4,83.9,79.3,74.8,70.3,65.7,58.3,51.0,43.7,36.3,29.0,21.6,14.3],[0.1,-0.3,-0.8,-1.3,-1.8,-3.3,-7.0,-7.8,-6.3,-4.6,-2.9,-1.2,0.5,2.1,1.8,1.5,1.3,1.0,0.7,0.4,0.1],[-1.7,-2.3,-2.8,-3.4,-3.9,-4.0,-3.1,-2.7,-2.6,-2.4,-2.2,-2.1,-1.9,-1.8,-1.8,-1.7,-1.7,-1.7,-1.7,-1.7,-1.7],[17.6,19.8,22.0,24.2,26.8,32.9,45.3,50.4,44.0,44.1,46.6,49.0,51.4,53.4,48.3,43.1,38.0,32.9,27.8,22.7,17.6],[-0.1,-0.9,-1.7,-2.4,-0.1,3.8,3.1,-0.3,-2.0,-2.8,-3.4,-3.9,-4.5,-4.9,-4.2,-3.6,-2.9,-2.2,-1.5,-0.8,-0.1],[1.6,2.3,3.0,3.7,3.3,2.5,3.2,3.3,2.9,2.7,2.8,2.8,2.8,2.8,2.6,2.5,2.3,2.1,2.0,1.8,1.6],[6.4,4.9,3.4,1.9,9.5,25.6,35.3,26.6,22.9,19.6,16.3,12.9,9.6,6.5,6.5,6.5,6.5,6.5,6.4,6.4,6.4],[0.0,0.0,0.0,0.0,0.2,0.6,0.8,0.8,0.7,0.6,0.5,0.4,0.3,0.2,0.1,0.1,0.1,0.1,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,-0.3,-0.7,-0.9,-1.0,-0.5,-0.0,0.5,1.0,1.5,1.9,1.6,1.4,1.1,0.8,0.5,0.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.0,[-11.9,-24.1,-36.3,-37.7,-39.2,-40.6,-30.4,-38.1,-54.6,-57.4,-60.1,-62.8,-65.6,-68.3,-68.3,-68.3,-60.3,-48.2,-36.1,-24.0,-11.9],[0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1],[1.3,0.7,0.2,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.4,0.7,1.0,1.3],[-12.9,-20.2,-27.5,-30.0,-32.5,-55.3,-48.2,-27.8,-23.3,-25.4,-27.5,-29.5,-31.6,-31.7,-31.8,-31.8,-28.0,-24.2,-20.4,-16.7,-12.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,17.8,21.3,43.9,44.8,108.3,96.4,74.5,74.7,75.0,75.2,75.5,75.8,77.9,80.1,82.2,72.5,58.0,43.4,28.9,14.3],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1],[-1.7,-1.0,-0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.2,-0.6,-1.0,-1.4,-1.7],[17.6,20.9,24.3,32.5,66.8,90.7,64.1,48.7,42.3,42.0,41.7,41.5,41.2,31.4,21.6,20.9,20.2,19.6,18.9,18.2,17.6],[-0.1,-0.1,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1],[1.6,0.9,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3,0.5,0.8,1.1,1.4,1.6],[6.4,23.1,39.8,53.0,92.5,32.8,-24.7,-78.6,-83.6,-94.2,-110.2,-110.6,-117.7,-206.0,-258.8,-277.1,-269.8,-248.6,-219.9,-192.7,-173.6],[0.0,-4.4,-8.9,30.6,95.9,132.1,122.9,123.8,124.2,110.5,106.8,106.1,103.2,100.2,128.6,173.1,174.5,157.9,152.6,161.3,180.0],[0.0,1.7,3.5,-9.7,34.5,3.0,-46.3,-108.9,-111.3,-129.0,-147.4,-148.3,-154.2,-235.7,-276.5,-291.1,-285.4,-261.8,-231.0,-201.7,-180.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.0,[-11.9,-44.0,-76.0,-61.0,-46.0,-30.9,-38.2,-45.4,-45.6,-45.8,-46.0,-46.2,-46.4,-46.6,-41.7,-36.7,-31.7,-26.8,-21.8,-16.9,-11.9],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1],[1.3,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.4,0.5,0.7,0.9,1.1,1.3],[-12.9,-21.9,-30.9,-33.7,-54.3,-48.0,-41.6,-42.5,-43.4,-44.2,-45.1,-46.0,-44.9,-43.7,-39.3,-34.9,-30.5,-26.1,-21.7,-17.3,-12.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,53.3,92.3,115.9,139.6,72.6,45.8,42.3,38.9,39.4,39.9,40.5,29.1,17.8,17.3,16.8,16.3,15.8,15.3,14.8,14.3],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.9,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.2,-0.5,-0.7,-1.0,-1.2,-1.5,-1.7],[17.6,36.3,55.1,58.8,114.2,57.8,59.4,61.1,62.8,64.4,66.1,67.7,78.2,88.7,84.0,72.9,61.8,50.8,39.7,28.6,17.6],[-0.1,-0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,0.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.4,0.6,0.9,1.1,1.4,1.6],[6.4,32.4,65.8,58.4,65.7,56.8,52.8,53.2,53.6,51.6,49.6,47.6,43.8,40.0,34.3,29.7,25.0,20.4,15.7,11.1,6.4],[0.0,21.0,36.9,-3.4,7.1,8.5,-2.1,1.4,4.8,4.0,3.3,2.5,8.4,14.2,13.8,11.5,9.2,6.9,4.6,2.3,0.0],[0.0,5.1,22.0,-17.6,-1.8,-1.3,4.3,6.1,8.0,7.2,6.5,5.8,2.5,-0.8,-3.7,-3.1,-2.5,-1.9,-1.2,-0.6,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.0,[-11.9,-24.9,-37.9,-45.4,-38.3,-18.5,-41.4,-82.4,-16.2,-19.1,-34.2,-31.4,-28.6,-25.8,-35.5,-45.2,-38.6,-31.9,-25.2,-18.6,-11.9],[0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1],[1.3,0.8,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3,0.5,0.8,1.0,1.3],[-12.9,-25.5,-38.2,-50.9,-68.5,-96.9,-79.8,-44.4,-44.3,-44.3,-44.2,-44.1,-44.1,-44.0,-43.9,-43.9,-37.7,-31.5,-25.3,-19.1,-12.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,15.0,15.8,21.3,102.8,65.4,66.8,83.2,49.6,32.5,32.7,32.9,33.1,33.3,37.3,41.4,35.9,30.5,25.1,19.7,14.3],[0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1],[-1.7,-1.1,-0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.3,-0.7,-1.0,-1.4,-1.7],[17.6,51.7,85.7,119.8,120.5,85.1,39.2,43.8,67.1,57.6,48.0,48.1,48.2,48.3,44.3,47.4,41.4,35.5,29.5,23.5,17.6],[-0.1,-0.1,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.1,-0.1,-0.1],[1.6,1.1,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3,0.7,1.0,1.3,1.6],[6.4,20.1,45.7,80.7,80.7,80.7,80.7,80.7,80.7,80.7,80.7,80.7,80.7,80.7,80.7,80.7,58.5,36.0,22.6,14.5,6.4],[0.0,28.1,52.6,61.5,61.5,61.5,61.5,61.5,61.5,61.5,61.5,61.5,61.5,61.5,61.5,61.5,57.7,46.4,32.0,16.0,0.0],[0.0,6.9,27.6,59.6,59.6,59.6,59.6,59.6,59.6,59.6,59.6,59.6,59.6,59.6,59.6,59.6,39.1,19.2,8.7,4.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"TACHI":[[1.55,[-53.9,-55.9,-57.9,-70.8,-82.3,-97.0,-70.8,-50.1,-51.4,-35.7,-41.8,-47.2,-51.9,-57.4,-69.7,-80.2,-81.7,-75.7,-68.5,-61.3,-54.1],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-67.8,-68.5,-69.2,-55.3,-63.6,-47.9,-64.5,-92.3,-79.7,-63.0,-67.7,-73.0,-77.4,-81.9,-86.3,-89.4,-85.1,-80.8,-76.5,-72.2,-68.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[19.9,30.2,40.4,47.4,7.7,89.2,67.2,83.4,94.0,89.2,84.5,83.0,84.2,87.1,90.1,87.2,83.0,68.5,52.4,36.4,20.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.1,15.3,9.4,8.3,65.0,68.9,53.6,73.0,70.1,56.5,44.5,35.9,29.8,28.3,31.3,28.0,25.1,24.1,23.1,22.1,21.2],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[155.4,146.8,121.7,149.4,185.8,135.4,137.9,118.4,169.4,189.2,178.8,161.7,142.0,105.5,65.4,44.5,39.0,63.6,108.6,139.2,155.1],[38.1,60.9,82.3,103.9,89.1,59.3,55.8,53.7,54.0,55.8,55.1,57.3,61.0,64.6,56.1,48.2,51.8,63.6,66.3,54.8,38.6],[163.2,155.1,130.6,141.3,169.6,124.7,130.1,90.2,142.0,163.6,162.5,154.3,141.4,107.1,66.3,43.3,37.4,64.1,111.5,144.5,162.9],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.5,[-53.9,-63.0,-66.0,-48.0,-98.0,-49.2,-77.5,-79.6,-17.0,-15.3,-34.1,-36.1,-38.1,-42.6,-51.9,-63.6,-75.3,-70.0,-64.6,-59.3,-53.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-67.8,-88.0,-97.8,-48.3,-46.5,-68.5,-78.5,-70.7,-47.9,-44.6,-37.1,-23.1,-8.8,-8.2,-7.6,-7.0,-6.4,-28.4,-41.6,-54.7,-67.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[19.9,60.7,85.7,91.0,99.4,103.4,81.1,59.0,51.7,46.7,46.2,45.8,42.9,38.9,29.2,8.4,10.7,13.0,15.3,17.6,19.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.1,31.1,37.4,41.9,59.8,101.8,72.3,62.6,69.1,63.9,60.4,58.7,58.8,59.5,61.7,63.8,58.3,49.0,39.7,30.4,21.1],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[155.4,143.1,136.2,139.3,50.0,49.6,126.8,138.1,81.8,42.7,40.1,34.0,31.6,33.2,38.5,52.2,65.9,81.2,99.5,127.6,155.4],[38.1,38.1,39.4,64.9,56.5,32.2,10.6,10.4,64.6,63.0,47.1,40.6,36.5,33.4,30.1,25.1,20.1,21.7,36.5,40.9,38.1],[163.2,148.7,139.4,142.9,50.6,11.3,1.0,44.4,67.3,36.8,39.7,38.6,39.3,42.1,47.5,61.1,74.7,89.7,107.8,135.6,163.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.5,[-53.9,-58.8,-63.7,-117.4,-127.1,-123.0,-85.9,-73.6,-62.8,-60.5,-56.1,-49.6,-48.1,-52.3,-56.4,-60.5,-60.8,-59.1,-57.4,-55.6,-53.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-67.8,-58.6,-49.3,-66.9,-55.1,-73.4,-93.6,-61.2,-71.4,-95.6,-108.2,-110.4,-112.7,-114.9,-117.2,-106.4,-97.8,-90.3,-82.8,-75.3,-67.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[19.9,34.2,48.5,54.3,81.4,78.1,77.1,78.5,93.7,97.0,98.9,100.0,101.1,102.2,103.3,101.8,88.2,71.1,54.1,37.0,19.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.1,43.0,64.9,105.9,127.9,71.3,25.2,56.9,71.1,72.4,73.7,75.0,76.3,76.2,73.2,60.8,52.9,44.9,37.0,29.1,21.1],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[155.4,104.0,52.1,79.3,85.7,94.8,125.9,142.1,175.2,187.9,181.0,186.5,191.2,192.6,188.1,173.2,166.4,163.7,160.9,158.1,155.4],[38.1,56.3,40.0,40.5,24.2,26.8,32.3,20.3,41.5,38.7,38.4,34.5,31.0,29.8,32.9,40.7,42.6,41.5,40.4,39.2,38.1],[163.2,106.0,48.4,67.5,71.7,93.1,157.4,149.2,161.5,174.7,172.1,175.9,176.0,171.9,163.0,156.2,155.2,157.2,159.2,161.2,163.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.0,[-12.1,-116.1,-160.7,-90.7,-127.1,-223.9,-190.2,-125.0,-98.9,-97.6,-97.3,-97.3,-97.2,-97.2,-96.2,-95.2,-94.2,-93.3,-74.4,-60.5,-53.9],[290.2,275.6,279.6,267.9,269.5,268.4,208.4,88.4,67.9,52.4,41.9,35.4,31.0,28.9,28.9,28.8,28.7,28.7,26.3,15.5,0.0],[-51.0,55.8,101.9,32.2,87.7,203.6,178.6,241.3,267.6,269.0,269.3,269.5,269.5,269.6,270.0,270.4,270.8,271.3,304.7,334.4,360.0],[-70.7,-90.1,-99.7,-99.6,-82.9,-45.1,-6.1,-6.1,-6.2,-6.2,-6.2,-6.2,-6.3,-6.5,-6.7,-6.9,-7.0,-7.2,-27.4,-47.6,-67.8],[-6.3,-10.7,-9.8,-3.7,-35.4,-61.4,-58.1,-43.9,-29.7,-19.1,-12.2,-8.2,-5.9,-5.4,-4.8,-4.2,-3.7,-3.1,-2.1,-1.0,0.0],[67.8,78.4,79.8,72.2,65.6,35.3,-0.2,-0.1,-0.1,-0.0,-0.0,-0.0,0.2,0.7,1.1,1.6,2.0,2.5,1.7,0.8,0.0],[73.3,85.0,69.9,28.0,42.9,57.7,64.2,62.4,60.7,58.9,57.1,57.1,57.1,57.0,57.0,57.0,56.9,56.9,44.6,32.3,19.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[35.1,32.6,59.3,115.0,81.6,48.1,31.2,30.8,30.4,30.0,29.6,29.2,28.8,28.5,28.8,29.1,29.4,29.7,26.8,24.0,21.1],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[19.9,26.0,32.1,38.2,59.3,80.5,91.0,91.0,59.8,36.1,20.1,10.4,4.0,1.0,1.0,1.0,1.0,1.0,9.3,96.2,155.4],[0.0,0.1,0.1,0.2,0.1,0.0,1.9,5.6,3.8,2.3,1.2,0.6,0.2,0.0,0.0,0.0,0.0,0.0,45.2,75.8,38.1],[0.0,0.2,0.3,0.5,0.3,0.1,0.2,0.6,-0.4,-0.8,-0.6,-0.3,-0.1,0.0,0.0,0.0,0.0,0.0,11.9,101.3,163.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.5,[-53.9,-75.0,-97.6,-96.4,-89.9,-93.7,-190.2,-181.8,-187.1,-197.9,-204.8,-209.2,-199.1,-168.4,-165.2,-170.9,-205.8,-220.2,-226.6,-230.3,-233.9],[0.0,34.0,26.1,20.3,48.8,71.7,67.5,-71.7,-91.5,-91.5,-91.5,-91.5,-91.8,-95.1,-99.5,-104.6,-114.7,-130.1,-146.5,-163.2,-180.0],[0.0,-61.6,-99.2,-93.5,-77.0,-83.6,-182.3,-184.8,-191.3,-192.2,-192.8,-191.9,-205.3,-239.0,-244.9,-241.3,-206.9,-192.8,-186.7,-183.4,-180.0],[-67.8,-25.8,-14.0,-27.0,27.0,20.2,-10.2,-18.8,-63.1,-97.2,-97.2,-97.1,-97.0,-94.3,-89.6,-82.1,-70.7,-65.2,-63.5,-64.9,-67.8],[0.0,-2.9,11.8,46.2,89.6,87.6,77.6,12.5,-51.8,-61.7,-61.7,-61.7,-61.7,-61.0,-59.5,-56.8,-48.3,-36.6,-24.3,-12.1,0.0],[0.0,0.3,-0.9,-1.3,66.2,74.2,55.3,39.7,56.2,84.0,84.0,83.9,83.8,81.5,77.3,70.1,51.4,35.9,23.1,11.4,0.0],[19.9,53.0,86.1,10.1,28.4,7.1,42.7,64.4,78.0,82.5,82.3,82.1,81.9,81.7,81.5,81.3,71.0,58.3,45.5,32.7,19.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.1,46.6,72.1,63.1,123.2,69.5,11.3,11.2,20.4,24.0,22.4,20.7,15.8,5.9,0.1,0.5,4.0,8.3,12.6,16.8,21.1],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-204.6,-162.3,-169.3,-179.0,-172.9,-127.9,-89.0,-92.7,-117.7,-133.6,-138.5,-141.0,-143.5,-146.1,-148.6,-151.0,-149.5,-137.5,-102.6,-47.5,-24.6],[38.1,134.9,178.0,178.7,177.7,177.9,178.7,178.7,178.5,178.5,178.6,178.7,178.7,178.8,178.9,177.2,155.1,131.3,113.4,120.5,141.9],[-196.8,-186.8,-199.8,-188.9,-186.5,-182.9,-180.0,-180.1,-180.4,-180.4,-180.3,-180.2,-180.1,-180.1,-180.0,-179.2,-168.8,-149.4,-107.9,-46.5,-16.8],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"AXE":[[1.25,[-11.9,-24.1,-32.4,-35.0,-37.6,-42.1,-17.4,-11.9,-14.0,-16.1,-18.2,-20.2,-22.3,-24.4,-26.5,-28.6,-30.7,-31.1,-24.7,-18.3,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.5,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.5,0.9,1.3],[-12.9,-71.8,-108.2,-101.2,-88.0,-76.3,-70.4,-64.6,-58.7,-60.4,-62.1,-63.9,-65.6,-67.3,-69.0,-70.7,-70.1,-66.6,-51.1,-32.0,-12.9],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0],[0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[14.3,68.4,94.7,79.3,53.3,32.8,49.6,67.2,67.0,63.3,59.6,55.9,52.2,48.5,44.8,36.7,35.1,45.4,38.5,26.4,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.2,0.1],[-1.7,-0.6,0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.6,-1.2,-1.7],[17.6,54.7,80.0,79.8,63.8,39.8,64.3,93.7,98.3,98.9,98.3,96.1,93.9,88.7,83.4,78.2,72.9,65.5,49.5,33.6,17.6],[-0.1,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.1],[1.6,0.6,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.6,1.1,1.6],[6.4,34.8,70.7,60.4,55.0,52.1,60.5,63.9,53.2,54.3,50.6,47.0,42.8,38.7,35.2,31.7,28.2,23.5,17.8,12.1,6.4],[0.0,58.8,83.2,37.4,1.5,-17.1,-8.5,8.0,11.1,15.7,19.2,22.6,26.2,29.7,33.1,36.4,39.8,36.4,24.2,12.1,0.0],[0.0,-12.9,0.6,-8.7,-1.7,6.4,8.7,-0.1,-8.2,-9.6,-10.4,-11.1,-10.2,-8.6,-5.6,-2.6,0.4,-3.3,-2.2,-1.1,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.3,[-11.9,-58.7,-87.0,-92.8,-62.4,-30.2,-25.8,-21.3,-18.7,-20.4,-22.1,-23.8,-25.5,-27.2,-35.4,-44.2,-53.0,-59.9,-43.9,-27.9,-11.9],[0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.4,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.5,0.9,1.3],[-12.9,-65.6,-86.8,-87.1,-81.8,-77.1,-74.0,-70.9,-67.9,-64.8,-61.7,-58.6,-58.5,-61.6,-62.2,-62.6,-62.9,-62.0,-45.6,-29.2,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,49.4,59.8,64.1,86.4,76.9,79.3,109.2,110.4,111.6,110.1,107.1,101.7,96.2,90.8,85.3,78.7,70.5,51.8,33.0,14.3],[0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.5,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.1,-0.6,-1.2,-1.7],[17.6,45.1,50.0,38.9,32.4,26.3,42.7,45.9,36.3,37.8,39.3,40.9,37.7,28.9,40.3,65.8,84.5,86.2,63.3,40.5,17.6],[-0.1,-0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.1,-0.1],[1.6,0.4,-0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,0.1,0.6,1.1,1.6],[6.4,18.7,25.2,21.0,54.3,84.4,51.5,45.8,52.8,61.4,51.8,11.2,3.8,38.9,53.3,56.6,48.3,37.5,25.1,15.8,6.4],[0.0,5.8,12.5,28.0,56.4,41.4,69.7,69.5,61.8,55.4,61.8,69.3,69.5,66.5,61.9,55.5,55.7,54.2,36.3,18.1,0.0],[0.0,-3.7,-4.2,2.4,42.9,76.6,22.3,-1.8,-1.8,-1.6,-19.6,-67.4,-78.8,-33.8,-5.9,10.9,7.7,1.0,-2.6,-1.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.1,[-11.9,-37.2,-62.6,-85.9,-94.0,-85.2,-66.7,-48.2,-44.8,-35.3,-37.3,-32.8,-30.3,-36.4,-42.5,-47.1,-49.7,-43.9,-33.2,-22.6,-11.9],[0.1,0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.1,0.1],[1.3,0.8,0.3,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,-0.0,0.2,0.6,0.9,1.3],[-12.9,-66.3,-98.8,-102.2,-103.8,-102.3,-97.3,-95.4,-109.0,-112.0,-98.6,-98.7,-98.4,-95.8,-93.2,-90.6,-88.0,-76.6,-56.3,-34.6,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,46.1,66.1,72.6,83.3,82.2,73.5,64.7,68.3,76.4,84.6,83.3,76.8,78.6,80.4,80.7,79.0,69.5,51.9,33.1,14.3],[0.1,0.3,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.2,0.2,0.1],[-1.7,-0.6,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.2,-0.7,-1.2,-1.7],[17.6,24.3,30.0,27.9,24.3,45.6,90.7,120.3,93.5,84.9,83.8,73.4,65.6,69.6,72.7,74.1,75.5,68.3,52.3,35.0,17.6],[-0.1,-0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,-0.0,-0.1,-0.1,-0.1],[1.6,0.7,-0.1,-0.1,-0.1,-0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.2,0.6,1.1,1.6],[6.4,13.1,22.3,52.5,81.1,75.8,56.5,40.7,55.0,70.5,62.0,48.0,37.2,35.9,34.6,33.4,32.4,27.6,20.5,13.5,6.4],[0.0,33.3,43.8,5.7,-12.8,-6.1,-14.6,-12.1,-0.9,6.1,2.3,5.3,0.9,-8.6,-18.2,-24.4,-26.4,-22.4,-14.9,-7.5,0.0],[0.0,3.3,12.9,30.4,9.6,-4.3,15.5,21.3,12.9,8.5,20.5,14.6,6.1,8.2,10.3,12.4,14.7,12.8,8.5,4.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.0,[-11.9,-43.0,-74.1,-43.6,-58.4,-42.2,-53.3,-43.0,-43.4,-50.1,-56.7,-63.3,-70.0,-67.5,-65.0,-63.6,-62.1,-49.6,-37.0,-24.5,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.7,0.0,0.1,0.0,0.1,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3,0.7,1.0,1.3],[-12.9,-62.7,-112.6,-118.1,-123.7,-108.9,-102.1,-103.7,-105.4,-104.8,-104.3,-103.8,-103.3,-102.8,-102.3,-95.3,-88.4,-69.5,-50.6,-31.7,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,24.6,34.9,62.2,73.7,59.7,74.0,104.0,108.4,105.5,102.5,99.5,96.6,90.5,84.4,76.4,68.3,54.8,41.3,27.8,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.9,-0.1,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.5,-0.9,-1.3,-1.7],[17.6,51.6,85.6,76.0,39.1,28.0,34.0,53.0,52.3,51.6,51.0,50.5,49.9,49.3,48.8,49.8,50.9,42.6,34.2,25.9,17.6],[-0.1,-0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.1,-0.1],[1.6,0.8,0.0,-0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.4,0.8,1.2,1.6],[6.4,21.5,50.9,23.5,50.8,51.9,127.4,72.5,61.7,60.7,59.8,58.1,56.4,58.3,60.2,56.5,52.7,39.9,27.0,16.7,6.4],[0.0,30.7,58.0,54.2,32.4,50.0,61.1,67.9,55.4,50.8,46.2,40.1,34.1,38.4,42.8,42.2,41.7,32.8,23.8,11.9,0.0],[0.0,4.1,25.3,-4.6,9.3,19.7,85.2,27.7,21.3,27.5,33.7,32.1,30.4,31.0,31.7,26.5,21.3,13.4,5.4,2.7,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.4,[-11.9,-46.3,-47.9,-42.0,-33.5,-21.8,-15.7,-24.0,-22.9,-23.0,-26.8,-30.7,-33.2,-34.6,-36.0,-39.2,-43.1,-46.9,-50.4,-51.5,-52.6],[0.1,0.1,0.0,0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.3,0.2,0.0,0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0],[-12.9,-51.8,-58.9,-58.9,-57.8,-55.4,-53.1,-50.7,-52.2,-54.4,-59.6,-65.9,-70.9,-75.0,-79.0,-78.8,-76.9,-75.1,-73.2,-71.4,-69.5],[0.0,-0.0,-0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,34.6,70.9,73.8,50.2,90.8,89.9,79.7,76.5,68.1,52.9,51.4,50.0,48.6,47.1,45.7,43.1,37.5,32.0,26.5,30.2],[0.1,0.1,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.3,0.0,0.0,-0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1],[17.6,66.5,78.6,66.3,63.4,60.5,88.5,70.5,66.5,86.6,94.1,92.2,90.4,88.5,86.7,84.8,83.0,80.1,76.4,71.4,64.7],[-0.1,-0.1,0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,0.2,0.0,0.0,0.0,0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[6.4,13.7,15.0,16.4,22.7,35.5,48.2,50.6,54.2,59.3,57.0,50.2,39.3,28.5,21.4,19.3,18.3,19.8,21.7,25.1,28.5],[0.0,8.0,7.7,7.3,2.7,-7.6,8.7,15.1,17.3,20.0,16.6,11.9,9.9,7.9,8.1,11.3,15.2,20.5,25.5,28.1,30.6],[0.0,3.4,2.2,1.0,5.2,16.6,9.0,-2.8,-2.2,0.9,3.7,4.8,1.9,-0.9,-3.4,-5.2,-6.9,-8.1,-9.0,-8.5,-8.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"GREATAXE":[[1.25,[-11.9,-24.1,-32.4,-35.0,-37.6,-42.1,-17.4,-11.9,-14.0,-16.1,-18.2,-20.2,-22.3,-24.4,-26.5,-28.6,-30.7,-31.1,-24.7,-18.3,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.5,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.5,0.9,1.3],[-12.9,-71.8,-108.2,-101.2,-88.0,-76.3,-70.4,-64.6,-58.7,-60.4,-62.1,-63.9,-65.6,-67.3,-69.0,-70.7,-70.1,-66.6,-51.1,-32.0,-12.9],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0],[0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[14.3,68.4,94.7,79.3,53.3,32.8,49.6,67.2,67.0,63.3,59.6,55.9,52.2,48.5,44.8,36.7,35.1,45.4,38.5,26.4,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.2,0.1],[-1.7,-0.6,0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.6,-1.2,-1.7],[17.6,54.7,80.0,79.8,63.8,39.8,64.3,93.7,98.3,98.9,98.3,96.1,93.9,88.7,83.4,78.2,72.9,65.5,49.5,33.6,17.6],[-0.1,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.1],[1.6,0.6,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.6,1.1,1.6],[6.4,34.8,70.7,60.4,55.0,52.1,60.5,63.9,53.2,54.3,50.6,47.0,42.8,38.7,35.2,31.7,28.2,23.5,17.8,12.1,6.4],[0.0,58.8,83.2,37.4,1.5,-17.1,-8.5,8.0,11.1,15.7,19.2,22.6,26.2,29.7,33.1,36.4,39.8,36.4,24.2,12.1,0.0],[0.0,-12.9,0.6,-8.7,-1.7,6.4,8.7,-0.1,-8.2,-9.6,-10.4,-11.1,-10.2,-8.6,-5.6,-2.6,0.4,-3.3,-2.2,-1.1,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.3,[-11.9,-58.7,-87.0,-92.8,-62.4,-30.2,-25.8,-21.3,-18.7,-20.4,-22.1,-23.8,-25.5,-27.2,-35.4,-44.2,-53.0,-59.9,-43.9,-27.9,-11.9],[0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.4,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.5,0.9,1.3],[-12.9,-65.6,-86.8,-87.1,-81.8,-77.1,-74.0,-70.9,-67.9,-64.8,-61.7,-58.6,-58.5,-61.6,-62.2,-62.6,-62.9,-62.0,-45.6,-29.2,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,49.4,59.8,64.1,86.4,76.9,79.3,109.2,110.4,111.6,110.1,107.1,101.7,96.2,90.8,85.3,78.7,70.5,51.8,33.0,14.3],[0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.5,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.1,-0.6,-1.2,-1.7],[17.6,45.1,50.0,38.9,32.4,26.3,42.7,45.9,36.3,37.8,39.3,40.9,37.7,28.9,40.3,65.8,84.5,86.2,63.3,40.5,17.6],[-0.1,-0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.1,-0.1],[1.6,0.4,-0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,0.1,0.6,1.1,1.6],[6.4,18.7,25.2,21.0,54.3,84.4,51.5,45.8,52.8,61.4,51.8,11.2,3.8,38.9,53.3,56.6,48.3,37.5,25.1,15.8,6.4],[0.0,5.8,12.5,28.0,56.4,41.4,69.7,69.5,61.8,55.4,61.8,69.3,69.5,66.5,61.9,55.5,55.7,54.2,36.3,18.1,0.0],[0.0,-3.7,-4.2,2.4,42.9,76.6,22.3,-1.8,-1.8,-1.6,-19.6,-67.4,-78.8,-33.8,-5.9,10.9,7.7,1.0,-2.6,-1.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.1,[-11.9,-37.2,-62.6,-85.9,-94.0,-85.2,-66.7,-48.2,-44.8,-35.3,-37.3,-32.8,-30.3,-36.4,-42.5,-47.1,-49.7,-43.9,-33.2,-22.6,-11.9],[0.1,0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.1,0.1],[1.3,0.8,0.3,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,-0.0,0.2,0.6,0.9,1.3],[-12.9,-66.3,-98.8,-102.2,-103.8,-102.3,-97.3,-95.4,-109.0,-112.0,-98.6,-98.7,-98.4,-95.8,-93.2,-90.6,-88.0,-76.6,-56.3,-34.6,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,46.1,66.1,72.6,83.3,82.2,73.5,64.7,68.3,76.4,84.6,83.3,76.8,78.6,80.4,80.7,79.0,69.5,51.9,33.1,14.3],[0.1,0.3,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.2,0.2,0.1],[-1.7,-0.6,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.2,-0.7,-1.2,-1.7],[17.6,24.3,30.0,27.9,24.3,45.6,90.7,120.3,93.5,84.9,83.8,73.4,65.6,69.6,72.7,74.1,75.5,68.3,52.3,35.0,17.6],[-0.1,-0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,-0.0,-0.1,-0.1,-0.1],[1.6,0.7,-0.1,-0.1,-0.1,-0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.2,0.6,1.1,1.6],[6.4,13.1,22.3,52.5,81.1,75.8,56.5,40.7,55.0,70.5,62.0,48.0,37.2,35.9,34.6,33.4,32.4,27.6,20.5,13.5,6.4],[0.0,33.3,43.8,5.7,-12.8,-6.1,-14.6,-12.1,-0.9,6.1,2.3,5.3,0.9,-8.6,-18.2,-24.4,-26.4,-22.4,-14.9,-7.5,0.0],[0.0,3.3,12.9,30.4,9.6,-4.3,15.5,21.3,12.9,8.5,20.5,14.6,6.1,8.2,10.3,12.4,14.7,12.8,8.5,4.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.0,[-11.9,-43.0,-74.1,-43.6,-58.4,-42.2,-53.3,-43.0,-43.4,-50.1,-56.7,-63.3,-70.0,-67.5,-65.0,-63.6,-62.1,-49.6,-37.0,-24.5,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.7,0.0,0.1,0.0,0.1,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3,0.7,1.0,1.3],[-12.9,-62.7,-112.6,-118.1,-123.7,-108.9,-102.1,-103.7,-105.4,-104.8,-104.3,-103.8,-103.3,-102.8,-102.3,-95.3,-88.4,-69.5,-50.6,-31.7,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,24.6,34.9,62.2,73.7,59.7,74.0,104.0,108.4,105.5,102.5,99.5,96.6,90.5,84.4,76.4,68.3,54.8,41.3,27.8,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.9,-0.1,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.5,-0.9,-1.3,-1.7],[17.6,51.6,85.6,76.0,39.1,28.0,34.0,53.0,52.3,51.6,51.0,50.5,49.9,49.3,48.8,49.8,50.9,42.6,34.2,25.9,17.6],[-0.1,-0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,-0.0,-0.1,-0.1],[1.6,0.8,0.0,-0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.4,0.8,1.2,1.6],[6.4,21.5,50.9,23.5,50.8,51.9,127.4,72.5,61.7,60.7,59.8,58.1,56.4,58.3,60.2,56.5,52.7,39.9,27.0,16.7,6.4],[0.0,30.7,58.0,54.2,32.4,50.0,61.1,67.9,55.4,50.8,46.2,40.1,34.1,38.4,42.8,42.2,41.7,32.8,23.8,11.9,0.0],[0.0,4.1,25.3,-4.6,9.3,19.7,85.2,27.7,21.3,27.5,33.7,32.1,30.4,31.0,31.7,26.5,21.3,13.4,5.4,2.7,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.4,[-11.9,-46.3,-47.9,-42.0,-33.5,-21.8,-15.7,-24.0,-22.9,-23.0,-26.8,-30.7,-33.2,-34.6,-36.0,-39.2,-43.1,-46.9,-50.4,-51.5,-52.6],[0.1,0.1,0.0,0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.3,0.2,0.0,0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0],[-12.9,-51.8,-58.9,-58.9,-57.8,-55.4,-53.1,-50.7,-52.2,-54.4,-59.6,-65.9,-70.9,-75.0,-79.0,-78.8,-76.9,-75.1,-73.2,-71.4,-69.5],[0.0,-0.0,-0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,34.6,70.9,73.8,50.2,90.8,89.9,79.7,76.5,68.1,52.9,51.4,50.0,48.6,47.1,45.7,43.1,37.5,32.0,26.5,30.2],[0.1,0.1,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.3,0.0,0.0,-0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1],[17.6,66.5,78.6,66.3,63.4,60.5,88.5,70.5,66.5,86.6,94.1,92.2,90.4,88.5,86.7,84.8,83.0,80.1,76.4,71.4,64.7],[-0.1,-0.1,0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,0.2,0.0,0.0,0.0,0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[6.4,13.7,15.0,16.4,22.7,35.5,48.2,50.6,54.2,59.3,57.0,50.2,39.3,28.5,21.4,19.3,18.3,19.8,21.7,25.1,28.5],[0.0,8.0,7.7,7.3,2.7,-7.6,8.7,15.1,17.3,20.0,16.6,11.9,9.9,7.9,8.1,11.3,15.2,20.5,25.5,28.1,30.6],[0.0,3.4,2.2,1.0,5.2,16.6,9.0,-2.8,-2.2,0.9,3.7,4.8,1.9,-0.9,-3.4,-5.2,-6.9,-8.1,-9.0,-8.5,-8.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"GREATSWORD":[[2.1,[-73.5,-109.8,-53.8,-44.6,-24.5,-32.9,-38.2,-34.1,-74.1,-68.6,-58.7,-46.2,-44.5,-42.8,-42.3,-48.6,-59.5,-64.1,-85.4,-107.9,-130.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-115.0,-38.6,-16.9,-39.2,-9.6,-7.0,-45.1,-47.7,-33.8,-65.3,-64.7,-62.3,-63.7,-67.9,-72.1,-76.3,-73.6,-74.5,-71.2,-61.0,-50.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[55.1,43.4,6.9,7.0,75.4,112.3,11.2,68.9,77.6,76.9,78.8,80.7,82.6,86.1,90.8,97.0,103.1,91.0,67.5,44.0,20.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[58.8,1.5,11.4,80.6,64.1,0.3,22.9,52.5,32.1,15.7,23.0,26.3,29.6,32.9,36.2,38.2,36.1,33.9,31.8,29.7,27.5],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-10.7,-11.4,-78.4,-49.3,58.2,25.1,75.6,86.0,126.1,119.3,130.8,147.5,144.3,137.8,134.3,132.3,132.5,142.4,111.2,54.9,17.8],[45.1,120.5,118.4,107.5,107.9,78.8,37.6,61.7,52.6,49.8,53.7,57.0,58.5,59.9,57.3,52.7,48.1,41.1,49.8,50.6,28.2],[30.5,-19.5,-45.3,-39.2,42.5,-13.0,27.0,49.4,93.1,89.0,104.6,125.8,126.9,123.9,121.6,119.8,120.9,137.8,118.6,75.0,51.7],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.9,[-104.4,-62.7,-69.7,-74.8,-40.4,-30.7,-7.3,-6.6,-18.4,-6.4,-39.6,-67.6,-63.3,-49.7,-41.0,-46.9,-58.4,-69.9,-81.4,-92.9,-104.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-52.2,-8.2,-6.4,-58.5,-79.5,-77.3,-96.2,-34.8,-67.5,-49.3,-35.2,-6.9,-6.4,-6.4,-6.4,-6.4,-16.5,-35.6,-41.1,-46.7,-52.2],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[20.9,65.7,78.1,2.3,0.3,0.3,11.5,77.6,41.3,22.5,38.7,54.3,61.7,65.2,65.1,64.3,63.5,55.4,43.9,32.4,20.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[24.4,41.4,66.1,97.3,95.1,38.4,5.1,62.2,34.7,26.6,36.2,49.4,62.5,71.0,78.9,72.9,63.2,53.5,43.8,34.1,24.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-5.8,95.2,98.0,78.8,25.5,11.3,-7.5,18.2,40.8,37.0,47.8,61.3,66.9,63.3,59.2,56.8,56.7,48.8,30.4,12.2,-5.8],[27.8,45.3,-43.8,11.2,5.8,-18.7,-96.5,-216.3,-340.8,-338.0,-352.9,-362.8,-363.8,-364.4,-367.8,-378.9,-393.9,-392.7,-372.4,-352.2,-332.2],[30.1,39.7,15.3,-10.7,-2.9,12.5,11.3,-1.8,28.1,16.3,20.8,20.6,17.0,17.3,19.9,25.7,30.4,32.4,37.2,35.9,30.1],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.95,[-104.4,-59.6,-68.8,-6.4,-6.4,-44.6,-8.2,-6.4,-28.5,-58.2,-11.4,-24.7,-49.5,-53.8,-70.4,-76.0,-81.7,-87.4,-93.1,-98.8,-104.5],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-52.2,-7.9,-61.2,-36.7,-29.5,-43.3,-72.6,-142.1,-82.7,-102.4,-95.0,-82.8,-81.8,-62.2,-44.7,-60.6,-59.0,-57.4,-55.8,-54.1,-52.5],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[20.9,59.8,70.5,97.9,6.0,53.2,83.3,60.6,94.2,2.7,1.6,0.6,27.8,46.6,47.9,53.3,46.8,40.4,33.9,27.4,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[24.4,48.3,93.4,129.6,99.1,17.4,0.3,61.1,102.4,91.8,84.9,80.0,80.9,78.2,73.9,61.6,54.2,46.7,39.3,31.8,24.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-5.8,52.2,35.7,31.4,55.3,120.9,64.4,158.6,80.9,60.3,46.1,64.6,78.4,66.0,53.2,22.0,10.6,5.9,1.2,-4.2,-9.5],[27.8,17.8,-35.2,-5.3,-1.1,64.6,-28.0,-47.3,9.4,22.9,-3.2,-30.1,-48.8,-58.1,-51.7,-39.2,-24.9,-12.5,-0.1,12.0,24.2],[30.1,24.7,21.8,10.7,6.0,48.5,-26.7,-120.0,-3.5,-1.2,-4.6,-1.6,-7.7,1.1,9.7,25.2,26.4,26.0,25.5,22.7,19.9],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.6,[-104.5,-94.6,-111.2,-177.4,-187.1,-188.7,-190.2,-159.4,-110.5,-98.8,-98.7,-98.8,-98.9,-99.3,-100.1,-100.8,-101.5,-102.3,-103.0,-103.8,-104.5],[0.0,30.9,60.8,61.9,53.4,45.9,38.3,52.4,39.1,11.5,6.9,4.7,2.5,1.3,1.1,0.9,0.8,0.6,0.4,0.2,0.0],[0.0,-30.0,-76.2,-167.8,-176.0,-172.4,-168.7,-120.7,-51.1,-18.8,-14.8,-13.0,-11.1,-9.5,-8.2,-6.8,-5.4,-4.1,-2.7,-1.4,0.0],[-52.5,-35.7,-18.9,-2.2,-1.7,-3.6,-5.4,-6.1,-6.3,-6.5,-6.7,-6.9,-7.1,-7.2,-9.5,-17.7,-25.9,-32.9,-39.4,-46.0,-52.5],[0.0,0.2,0.3,0.5,14.5,30.4,46.4,50.3,50.1,50.0,49.9,49.7,49.6,49.4,47.4,39.5,31.5,23.7,15.8,7.9,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.1,-0.0,-0.1,-0.2,-0.3,-0.4,-0.5,-0.6,-1.1,-3.2,-5.3,-4.7,-3.1,-1.6,0.0],[21.0,24.7,28.4,32.1,45.1,59.5,73.9,87.2,52.8,65.6,68.8,71.9,74.3,61.9,44.7,40.8,36.8,32.9,28.9,24.9,21.0],[0.0,-5.6,-11.1,-16.7,-17.2,-16.9,-16.7,-10.3,-1.1,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.2,0.4,0.6,0.5,0.3,0.1,0.7,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[24.3,37.7,51.1,64.5,51.9,35.6,19.3,32.6,55.7,73.4,75.2,76.9,78.6,69.5,53.4,48.5,43.7,38.9,34.0,29.2,24.3],[0.0,0.0,0.0,0.0,0.6,1.2,1.9,2.1,2.3,2.4,2.5,2.6,2.8,2.2,1.3,1.1,0.8,0.6,0.4,0.2,0.0],[0.0,0.0,0.0,0.0,-0.3,-0.6,-0.9,-1.1,-1.2,-1.2,-1.3,-1.3,-1.3,-1.1,-0.8,-0.6,-0.5,-0.4,-0.3,-0.1,0.0],[-9.5,-5.3,-1.1,3.0,22.5,44.1,62.8,32.1,16.5,7.7,7.1,6.5,5.8,5.2,4.1,1.9,-0.4,-2.7,-4.9,-7.2,-9.5],[24.2,17.6,11.1,4.6,4.7,4.2,2.4,1.7,1.7,1.8,1.9,1.9,2.0,2.1,3.1,6.6,10.1,13.6,17.1,20.6,24.2],[19.9,10.4,0.8,-8.7,-5.5,-0.6,3.8,4.9,4.8,4.8,4.9,5.0,5.0,5.1,5.8,8.1,10.5,12.8,15.2,17.5,19.9],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.1,[-104.5,-72.2,-58.1,-63.2,-47.8,-34.5,-29.6,-29.4,-29.9,-31.3,-33.9,-37.6,-42.8,-49.1,-55.3,-61.6,-69.7,-78.4,-87.1,-95.8,-104.5],[0.0,20.7,34.2,33.5,30.1,26.7,24.0,23.2,21.6,18.5,15.6,12.8,10.3,8.0,5.8,3.5,2.5,1.9,1.3,0.6,0.0],[0.0,-17.8,-26.8,-26.3,-24.0,-22.1,-21.4,-21.3,-20.9,-20.2,-19.4,-18.6,-17.4,-16.0,-14.5,-13.0,-10.6,-8.0,-5.3,-2.7,0.0],[-52.5,-93.4,-117.9,-117.6,-117.3,-117.0,-116.7,-116.5,-116.2,-115.9,-112.5,-109.0,-105.2,-99.2,-93.3,-87.3,-80.6,-73.8,-66.8,-59.7,-52.5],[0.0,0.0,0.0,0.1,0.3,0.4,0.5,0.7,0.8,0.9,2.0,3.1,4.1,4.0,3.9,3.8,2.4,0.5,-0.5,-0.3,0.0],[0.0,0.0,0.0,0.4,0.7,1.0,1.4,1.7,2.1,2.4,6.4,10.5,14.9,21.0,27.1,33.2,29.2,22.0,14.8,7.4,0.0],[21.0,55.2,67.4,57.2,64.1,56.0,50.3,50.8,53.1,58.4,63.8,69.1,74.1,75.5,76.9,78.3,69.4,57.3,45.2,33.1,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[24.3,34.9,39.9,44.3,76.5,88.5,90.9,91.8,92.6,93.4,93.7,93.4,93.1,92.8,92.0,88.8,77.8,64.5,51.1,37.7,24.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-9.5,-3.2,1.0,6.8,32.3,54.3,62.0,61.5,61.0,60.5,57.4,54.1,50.9,46.4,41.2,36.0,27.7,18.5,9.2,-0.1,-9.5],[24.2,8.9,1.4,0.0,0.0,0.0,-0.0,-0.1,-0.1,-0.2,-0.4,-0.6,-0.8,-0.6,-0.2,0.3,3.9,8.6,13.6,18.9,24.2],[19.9,7.6,1.4,0.0,0.0,0.0,0.1,0.3,0.6,0.8,2.3,3.7,5.2,7.2,9.5,11.8,14.3,16.8,18.7,19.3,19.9],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"UNARMED":[[0.85,[-11.9,-35.6,-59.3,-78.7,-87.7,-87.7,-87.7,-87.7,-87.7,-87.7,-87.7,-86.0,-80.8,-72.2,-63.6,-55.0,-46.4,-37.7,-29.1,-20.5,-11.9],[0.1,0.2,0.2,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.9,0.4,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.2,0.4,0.5,0.7,0.8,1.0,1.1,1.3],[-12.9,-43.6,-74.3,-82.7,-48.4,0.0,-1.3,-12.6,-32.1,-44.3,-47.7,-46.7,-45.0,-41.0,-37.0,-33.0,-28.9,-24.9,-20.9,-16.9,-12.9],[0.0,-0.1,-0.2,-0.2,-0.1,0.0,0.0,0.1,0.2,0.3,0.3,0.3,0.3,0.3,0.2,0.2,0.2,0.1,0.1,0.0,0.0],[0.0,-0.0,-0.1,-0.1,-0.1,0.0,0.0,0.1,0.3,0.4,0.4,0.4,0.4,0.4,0.3,0.3,0.2,0.2,0.1,0.1,0.0],[14.3,13.8,13.3,13.8,14.7,12.8,5.1,5.2,10.0,15.1,17.1,16.8,16.5,16.2,16.0,15.7,15.4,15.1,14.8,14.6,14.3],[0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-1.2,-0.7,-0.3,-0.1,0.0,0.0,0.0,0.0,0.0,-0.1,-0.3,-0.4,-0.6,-0.8,-0.9,-1.1,-1.2,-1.4,-1.6,-1.7],[17.6,41.1,64.6,75.1,60.6,36.7,38.4,40.0,37.4,34.6,33.2,32.7,32.0,30.2,28.4,26.6,24.8,23.0,21.2,19.4,17.6],[-0.1,-0.2,-0.2,-0.1,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,1.1,0.6,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.3,0.5,0.7,0.9,1.1,1.3,1.4,1.6],[6.4,4.6,2.8,1.0,0.0,0.1,0.1,0.2,0.2,0.3,0.3,0.4,0.6,1.3,2.0,2.8,3.5,4.2,5.0,5.7,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,0.7,0.5,0.2,0.0,0.1,0.2,0.2,0.3,0.3,0.4,0.5,0.5,0.6,0.7,0.7,0.8,0.8,0.9,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[1.25,[-29.5,-65.0,-83.9,-65.1,-38.0,-31.3,-31.5,-31.6,-31.8,-33.8,-35.9,-39.6,-44.3,-49.0,-53.8,-58.5,-59.7,-59.9,-60.2,-60.5,-60.8],[-3.1,-2.2,-2.2,-4.4,-7.1,-8.0,-7.9,-7.9,-7.9,-7.9,-7.8,-6.3,-3.8,-1.2,1.3,3.8,4.4,4.5,4.7,4.8,4.9],[5.4,3.1,2.0,3.3,4.7,5.1,5.2,5.3,5.4,5.7,5.9,5.8,5.6,5.3,5.0,4.7,4.6,4.6,4.5,4.5,4.4],[-40.8,-59.0,-72.3,-70.3,-51.2,-52.9,-51.5,-45.7,-39.8,-52.9,-66.0,-71.8,-72.5,-73.3,-74.1,-74.9,-75.0,-75.0,-75.0,-75.0,-75.0],[0.0,-4.1,-7.1,-6.4,0.7,-2.3,-4.7,-6.1,-7.4,-7.1,-6.8,-5.1,-2.6,0.0,2.6,5.1,5.8,5.9,6.1,6.2,6.4],[0.0,-3.4,-5.7,-7.3,-11.6,-3.8,2.8,7.7,12.5,5.5,-1.4,-4.4,-4.7,-5.0,-5.3,-5.7,-5.7,-5.7,-5.7,-5.7,-5.7],[4.0,37.5,74.7,100.7,66.2,25.2,26.5,56.3,86.2,92.8,99.4,96.8,82.1,65.9,49.7,33.5,26.4,27.2,28.0,28.9,29.7],[-0.1,3.9,4.2,0.5,-0.2,-0.4,-0.5,0.3,1.1,-0.7,-2.5,-3.3,-2.9,-2.4,-1.9,-1.4,-1.5,-1.8,-2.0,-2.3,-2.5],[0.0,6.0,9.7,6.7,2.3,-1.4,-2.3,-2.3,-2.4,-0.3,1.9,2.9,2.3,1.4,0.5,-0.4,-0.8,-0.8,-0.8,-0.8,-0.8],[45.7,28.2,15.4,13.1,13.1,13.1,13.1,13.1,13.1,12.8,12.4,12.1,11.8,11.5,11.2,10.9,10.8,10.8,10.7,10.7,10.6],[0.5,1.3,1.7,1.7,1.7,1.7,1.7,1.7,1.7,1.4,1.1,0.8,0.4,0.1,-0.2,-0.5,-0.6,-0.6,-0.7,-0.7,-0.7],[-0.4,-3.2,-5.3,-5.7,-5.7,-5.7,-5.7,-5.7,-5.7,-4.6,-3.5,-2.3,-1.2,-0.0,1.1,2.3,2.6,2.6,2.7,2.8,2.9],[0.0,40.7,67.1,59.0,31.1,7.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,-1.3,3.8,19.0,23.6,10.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,-2.4,0.4,12.3,21.3,7.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,6.3,33.4,25.4,19.2,25.6,31.9,19.9,8.0,4.9,13.7,24.0,34.3,44.6,47.1,47.7,48.3,48.9,49.4],[0.0,0.0,0.0,-0.5,-1.5,1.5,3.1,2.3,1.5,0.9,0.3,-0.5,-1.4,-2.4,-3.4,-4.4,-4.6,-4.6,-4.6,-4.7,-4.7],[0.0,0.0,0.0,-0.8,-4.7,-3.5,-3.1,-4.3,-5.5,-3.4,-1.4,-0.3,-0.9,-1.8,-2.6,-3.5,-3.7,-3.8,-3.8,-3.9,-4.0]],[0.85,[-11.9,-30.6,-49.3,-68.1,-61.1,-26.9,0.0,0.0,-16.4,-33.8,-41.9,-43.4,-43.6,-39.6,-35.7,-31.7,-27.7,-23.8,-19.8,-15.9,-11.9],[0.1,0.1,0.1,0.0,0.0,-0.0,0.0,0.0,0.1,0.3,0.4,0.4,0.4,0.4,0.3,0.3,0.3,0.2,0.2,0.2,0.1],[1.3,0.9,0.6,0.3,0.0,-0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.2,0.3,0.5,0.6,0.8,1.0,1.1,1.3],[-12.9,-32.3,-51.8,-71.2,-87.6,-97.9,-101.2,-101.2,-101.2,-101.2,-101.2,-101.2,-98.6,-87.9,-77.2,-66.5,-55.7,-45.0,-34.3,-23.6,-12.9],[0.0,-0.0,-0.0,-0.1,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,-0.0,-0.1,-0.1,-0.1,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,28.8,43.4,57.9,60.7,50.0,41.1,45.1,45.2,45.0,44.8,44.6,43.6,39.9,36.2,32.6,28.9,25.3,21.6,17.9,14.3],[0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-1.3,-0.9,-0.4,-0.1,-0.1,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.3,-0.5,-0.7,-0.9,-1.1,-1.3,-1.5,-1.7],[17.6,14.0,10.4,6.7,3.1,0.6,0.6,0.6,0.6,0.6,0.6,0.6,1.1,3.1,5.2,7.3,9.3,11.4,13.5,15.5,17.6],[-0.1,-0.1,-0.1,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,1.3,0.9,0.6,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.4,0.6,0.8,1.0,1.2,1.4,1.6],[6.4,5.1,3.7,2.3,1.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2,1.0,1.7,2.5,3.3,4.1,4.9,5.7,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,0.8,0.6,0.4,0.2,0.0,0.1,0.2,0.2,0.3,0.4,0.4,0.5,0.6,0.6,0.7,0.8,0.8,0.9,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[0.85,[-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9,-21.9],[4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2,4.2],[-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6,-8.6],[-27.4,-39.3,-51.2,-63.0,-71.2,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0,-74.0],[0.1,0.7,1.4,2.1,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4,2.4],[-1.3,-2.9,-4.6,-6.3,-7.5,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9,-7.9],[29.7,29.6,29.5,29.4,26.9,21.8,16.8,11.7,6.6,5.4,5.4,5.4,5.4,5.4,5.4,5.4,5.4,5.4,5.4,5.4,5.4],[-2.5,-2.5,-2.5,-2.5,-2.3,-1.7,-1.2,-0.7,-0.2,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1],[-0.8,-0.8,-0.8,-0.8,-1.0,-1.5,-2.0,-2.5,-3.0,-3.1,-3.1,-3.1,-3.1,-3.1,-3.1,-3.1,-3.1,-3.1,-3.1,-3.1,-3.1],[10.6,34.0,57.3,80.6,89.6,77.8,55.2,32.6,9.9,11.0,19.3,27.6,35.9,44.2,52.5,50.7,43.5,34.6,25.7,16.9,8.0],[-0.7,-1.7,-2.7,-3.6,-4.0,-3.5,-2.7,-2.0,-1.3,-0.3,0.7,1.8,2.8,3.8,4.8,4.9,4.3,3.6,2.8,2.0,1.3],[2.9,3.4,4.0,4.5,4.8,4.5,3.7,2.9,2.1,2.2,2.5,2.8,3.1,3.4,3.7,3.6,3.2,2.8,2.4,2.0,1.6],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0.0,20.0,40.0,60.1,68.1,58.9,40.7,22.5,4.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,-0.9,-1.8,-2.7,-3.3,-3.1,-2.2,-1.2,-0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,-2.8,-5.7,-8.5,-9.7,-8.3,-5.7,-3.2,-0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[0.85,[-11.9,-27.4,-43.0,-58.5,-70.8,-79.6,-87.2,-86.7,-86.3,-85.8,-85.3,-84.9,-84.4,-83.7,-78.7,-68.2,-57.0,-45.7,-34.4,-23.2,-11.9],[0.1,0.2,0.2,0.2,0.2,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,0.9,0.6,0.3,0.1,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.2,0.5,0.7,0.9,1.1,1.3],[-12.9,-34.2,-55.5,-76.8,-80.0,-57.7,-26.7,-20.0,-25.9,-41.3,-59.3,-73.9,-80.5,-78.2,-75.8,-66.1,-55.5,-44.8,-34.2,-23.5,-12.9],[0.0,0.1,0.2,0.3,0.4,0.4,0.2,0.1,0.2,0.3,0.4,0.4,0.4,0.4,0.4,0.4,0.3,0.2,0.2,0.1,0.0],[0.0,-0.6,-1.1,-1.7,-1.7,-1.1,-0.3,-0.1,-0.2,-0.4,-0.7,-1.0,-1.1,-1.1,-1.0,-0.9,-0.7,-0.5,-0.3,-0.2,0.0],[14.3,11.4,8.5,5.5,2.6,0.6,0.7,0.8,0.9,1.1,1.2,1.3,1.4,1.5,1.6,3.5,5.7,7.8,10.0,12.1,14.3],[0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1],[-1.7,-1.4,-1.0,-0.6,-0.3,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.4,-0.7,-0.9,-1.2,-1.5,-1.7],[17.6,30.4,43.1,55.9,61.5,56.9,47.7,45.3,43.0,40.6,38.2,36.5,35.7,34.9,34.1,31.5,28.7,26.0,23.2,20.4,17.6],[-0.1,-0.1,-0.1,-0.1,-0.1,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1],[1.6,1.2,0.8,0.4,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.4,0.6,0.9,1.1,1.4,1.6],[6.4,5.1,3.7,2.3,1.0,0.0,0.1,0.1,0.2,0.2,0.3,0.3,0.4,0.5,0.5,1.4,2.4,3.4,4.4,5.4,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]]],"OBSIDIAN_WEAPON":[[1.75,[-11.9,-6.1,-26.8,-95.3,-100.3,-99.3,-67.4,-98.0,-108.6,-108.6,-108.6,-92.5,-30.0,-24.1,-23.4,-23.6,-22.2,-19.6,-17.0,-14.5,-11.9],[0.1,24.8,52.0,33.0,48.0,74.1,84.5,83.8,83.0,83.0,83.0,81.3,64.9,43.7,22.5,1.4,-6.7,-5.0,-3.3,-1.6,0.1],[1.3,-10.7,-39.0,-94.6,-108.3,-102.0,-64.0,-95.0,-106.0,-106.0,-106.0,-89.5,-24.5,-15.8,-11.2,-7.3,-4.8,-3.3,-1.7,-0.2,1.3],[-12.9,-9.3,-6.7,-6.5,-6.4,-6.6,-39.4,-44.0,-44.1,-50.8,-57.5,-62.5,-57.2,-51.8,-46.4,-41.0,-35.5,-29.8,-24.2,-18.5,-12.9],[0.0,-25.3,-32.8,-1.0,0.0,-5.0,0.6,4.9,7.9,11.0,14.0,16.3,13.9,11.5,9.1,6.7,4.9,3.7,2.5,1.2,0.0],[0.0,0.2,0.2,-0.3,-0.4,-0.2,6.9,12.5,16.1,19.0,21.9,24.0,21.7,19.5,17.2,14.9,12.2,9.1,6.1,3.0,0.0],[14.3,40.2,60.9,67.2,66.0,54.2,66.5,77.4,78.1,75.5,72.8,70.6,70.8,71.1,57.1,40.7,42.9,59.0,63.4,38.9,14.3],[0.1,-2.7,-5.4,-5.3,8.5,-1.9,-9.1,-9.4,-9.5,-9.3,-9.0,-8.9,-9.4,-9.9,-7.7,-4.9,-2.3,0.4,2.0,1.1,0.1],[-1.7,-1.4,-1.3,-1.7,-2.3,-4.9,-1.6,-2.0,-2.4,-2.5,-2.6,-2.5,-1.8,-1.1,-1.0,-1.0,-1.1,-1.3,-1.5,-1.6,-1.7],[17.6,62.5,93.1,81.0,27.3,33.6,51.8,49.8,46.5,45.6,44.7,46.5,64.4,82.4,86.2,87.6,82.0,71.2,57.7,37.6,17.6],[-0.1,3.6,6.9,7.6,0.8,-0.8,7.5,6.3,4.5,4.4,4.3,3.9,1.4,-1.1,-0.7,0.1,0.3,-0.1,-0.4,-0.3,-0.1],[1.6,1.5,1.3,1.3,1.9,3.1,1.0,3.5,5.1,5.3,5.5,5.7,5.7,5.8,4.9,3.8,2.9,2.0,1.4,1.5,1.6],[6.4,29.8,37.4,-14.1,-21.7,-50.3,-14.4,0.3,4.6,5.2,5.9,9.9,33.8,57.6,61.0,61.0,54.2,42.3,30.3,18.4,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[1.25,[-21.4,-24.6,-27.8,-29.0,-29.0,-29.0,-29.0,-29.0,-29.0,-29.0,-28.9,-28.9,-28.9,-28.0,-27.0,-26.1,-25.1,-24.2,-23.3,-22.3,-21.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-22.3,-46.1,-69.1,-77.3,-77.5,-77.1,-76.8,-80.6,-94.7,-86.2,-83.8,-81.4,-73.3,-58.1,-46.1,-38.8,-31.5,-29.2,-26.9,-24.6,-22.3],[0.0,-5.7,1.2,2.5,-3.8,-38.1,-59.1,-55.1,-4.9,-22.7,-37.1,-51.4,-62.8,-57.7,-51.6,-43.8,-36.0,-27.0,-18.0,-9.0,0.0],[0.0,32.0,63.1,74.4,74.1,71.6,70.1,73.9,88.3,83.4,79.5,75.7,66.2,49.5,35.9,27.0,18.0,13.5,9.0,4.5,0.0],[21.0,50.8,80.6,86.3,75.9,28.5,1.2,4.3,43.4,81.9,82.2,82.4,82.7,75.0,67.3,59.6,51.9,44.1,36.4,28.7,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[24.9,17.6,10.3,25.6,56.1,55.9,57.3,61.1,68.6,74.3,69.1,63.9,58.7,54.5,50.3,46.1,41.8,37.6,33.4,29.1,24.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.9,13.2,4.6,3.4,7.3,28.0,40.3,40.1,29.8,18.5,12.8,7.2,1.5,4.1,6.6,9.2,11.7,14.3,16.8,19.4,21.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[28.1,29.2,30.3,43.8,72.2,60.7,64.1,81.6,72.4,66.2,41.4,16.7,-3.5,0.4,4.4,8.4,12.3,16.3,20.2,24.2,28.1],[0.0,5.2,10.3,22.5,30.0,7.8,-14.2,-6.3,0.1,-0.8,-0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,3.8,7.6,37.0,83.3,94.1,77.2,11.0,-5.3,1.6,0.9,0.2,-0.5,-0.4,-0.4,-0.3,-0.2,-0.2,-0.1,-0.1,0.0]],[1.85,[-11.9,-40.2,-51.5,-25.8,-28.0,-26.6,-16.1,-14.9,-14.9,-14.9,-14.9,-19.3,-25.3,-26.4,-23.7,-21.3,-19.4,-17.5,-15.6,-13.8,-11.9],[0.1,35.8,32.2,3.9,3.2,2.0,-0.8,-2.8,-2.8,-2.8,-2.8,-7.7,-14.4,-14.8,-10.4,-7.1,-5.7,-4.2,-2.8,-1.3,0.1],[1.3,-47.3,-61.8,-16.8,-5.8,3.6,-0.2,-5.9,-6.0,-6.0,-6.0,-5.3,-4.3,-4.9,-6.7,-7.2,-5.5,-3.8,-2.1,-0.4,1.3],[-12.9,-9.0,-6.6,-6.6,-6.6,-6.7,-6.7,-6.7,-6.7,-6.7,-6.6,-7.1,-7.7,-8.4,-9.0,-9.7,-10.3,-10.9,-11.6,-12.2,-12.9],[0.0,4.8,8.4,8.4,4.1,-0.2,-3.7,6.1,6.7,7.0,7.3,6.8,6.1,5.3,4.5,3.8,3.0,2.3,1.5,0.8,0.0],[0.0,0.1,0.1,0.1,0.1,0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0],[14.3,48.6,75.8,88.1,84.8,57.6,64.4,59.6,57.4,55.4,53.3,49.9,45.9,42.0,38.0,34.0,30.1,26.1,22.2,18.2,14.3],[0.1,-6.1,-6.3,1.7,3.6,-2.0,-6.4,5.1,6.8,8.2,9.6,9.3,8.2,7.2,6.2,5.2,4.2,3.2,2.2,1.2,0.1],[-1.7,-1.3,-1.5,-2.9,-3.9,-3.0,-1.1,-3.9,-4.9,-5.9,-7.0,-6.8,-6.3,-5.7,-5.1,-4.6,-4.0,-3.4,-2.9,-2.3,-1.7],[17.6,31.9,39.2,48.4,75.7,56.2,67.5,75.8,76.4,76.8,77.2,72.8,66.7,60.5,54.4,48.3,42.1,36.0,29.9,23.7,17.6],[-0.1,-2.3,-4.4,-3.1,1.6,-5.8,4.4,-4.1,-4.6,-4.9,-5.2,-4.9,-4.4,-3.8,-3.3,-2.8,-2.2,-1.7,-1.2,-0.7,-0.1],[1.6,7.0,11.4,13.7,13.2,8.1,4.8,3.0,3.0,3.1,3.1,3.1,2.9,2.7,2.6,2.4,2.3,2.1,1.9,1.8,1.6],[6.4,28.1,31.8,19.7,30.2,12.4,43.5,35.4,35.6,36.0,36.4,36.7,37.1,35.6,32.6,29.0,24.5,20.0,15.4,10.9,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[2.15,[-21.4,-69.4,-95.7,-25.6,-21.8,-26.7,-9.2,-37.1,-26.5,-28.3,-29.7,-29.8,-29.8,-29.8,-35.0,-40.4,-41.5,-40.5,-39.4,-38.4,-37.3],[0.0,-0.1,-0.1,-0.1,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[-22.3,-62.0,-92.8,-124.1,-130.1,-106.6,-16.1,-42.7,-68.0,-69.4,-70.7,-76.2,-82.8,-88.1,-91.1,-85.4,-75.2,-65.1,-54.9,-44.8,-34.6],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,0.0],[0.0,-0.0,-0.0,0.0,0.0,0.0,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.0,69.7,99.2,104.8,41.4,42.4,56.7,49.1,37.7,36.3,34.9,40.7,48.6,67.5,82.0,77.4,68.6,57.4,46.2,35.0,23.8],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.0,0.1],[0.0,0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.1],[24.9,71.5,88.9,76.8,78.8,65.1,109.7,95.4,89.1,88.8,89.1,91.9,94.7,95.6,94.1,85.0,61.0,42.0,37.4,32.9,28.4],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.1],[0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,-0.0,-0.1],[21.9,33.9,44.6,25.5,22.4,13.7,13.0,21.1,59.8,59.1,55.5,51.2,46.7,36.3,25.4,23.5,23.8,24.8,34.4,43.9,53.5],[0.0,12.6,-3.4,5.2,-4.7,11.0,23.2,-19.4,-29.9,-27.6,-22.5,-21.2,-21.0,-14.0,-6.3,-1.0,3.2,5.0,-1.6,-8.2,-14.8],[0.0,23.9,44.6,24.2,-4.8,9.4,1.8,-2.2,-4.4,2.3,11.4,16.4,20.2,16.6,12.3,4.8,1.0,1.0,2.1,3.3,4.4],[28.1,0.0,-115.4,-69.9,-50.5,-105.9,-114.7,-171.6,-98.2,-107.3,-117.8,-112.3,-78.8,-39.0,-16.8,-11.6,-14.7,-105.4,-131.7,-129.5,-123.6],[0.0,-63.0,-74.6,-105.4,-104.0,-144.7,-121.1,-104.2,-121.0,-123.3,-120.7,-114.6,-110.0,-115.5,-129.7,-122.2,-106.7,-101.8,-127.6,-154.5,-181.0],[0.0,26.8,105.8,31.3,-8.9,39.4,114.9,179.6,98.8,101.8,106.0,95.0,57.1,13.2,-10.7,-4.2,14.9,121.7,158.9,170.0,180.1]],[2.1,[-11.9,-116.9,-93.4,-101.7,-82.0,-11.4,-33.4,-31.3,-38.2,-47.8,-60.7,-67.7,-66.3,-65.2,-85.9,-79.3,-65.8,-52.3,-38.9,-25.4,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,-0.0,-0.0,-0.0,0.0,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.4,0.6,0.8,1.1,1.3],[-12.9,-113.3,-95.7,-104.0,-71.6,-44.9,-52.3,-58.6,-69.1,-76.7,-81.7,-80.1,-73.9,-67.6,-80.6,-73.0,-61.0,-48.9,-36.9,-24.9,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0],[0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,28.2,21.4,49.5,59.4,55.7,80.8,77.6,75.8,76.0,76.3,76.4,73.4,67.6,59.9,52.3,44.7,37.1,29.5,21.9,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.2,-0.4,-0.6,-0.9,-1.1,-1.3,-1.5,-1.7],[17.6,36.2,38.1,56.8,51.7,54.7,51.8,49.1,47.1,45.1,47.4,50.2,59.6,61.0,56.8,50.3,43.8,37.2,30.7,24.1,17.6],[-0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,-0.0,-0.1,-0.1,-0.1],[1.6,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.3,0.6,0.8,1.1,1.4,1.6],[6.4,67.3,48.0,71.0,68.7,41.3,106.9,110.9,118.2,126.1,123.9,120.5,102.3,68.2,56.2,41.7,26.6,18.6,11.8,8.9,6.4],[0.0,48.8,70.0,38.5,31.1,49.0,56.2,54.1,61.1,69.6,63.9,58.1,64.9,69.1,62.6,55.5,47.0,36.1,24.7,12.4,0.0],[0.0,42.1,25.8,65.8,69.5,25.0,108.6,113.1,119.4,126.1,126.4,126.0,115.6,86.9,70.2,51.4,33.7,22.7,13.0,6.3,0.0],[1.0,177.7,168.4,159.1,149.8,140.5,131.2,121.9,112.6,103.3,94.0,84.7,75.4,66.1,56.8,47.5,38.2,28.9,19.6,10.3,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]]],"OBSIDIAN_SWORD":[[1.75,[-11.9,-6.1,-26.8,-95.3,-100.3,-99.3,-67.4,-98.0,-108.6,-108.6,-108.6,-92.5,-30.0,-24.1,-23.4,-23.6,-22.2,-19.6,-17.0,-14.5,-11.9],[0.1,24.8,52.0,33.0,48.0,74.1,84.5,83.8,83.0,83.0,83.0,81.3,64.9,43.7,22.5,1.4,-6.7,-5.0,-3.3,-1.6,0.1],[1.3,-10.7,-39.0,-94.6,-108.3,-102.0,-64.0,-95.0,-106.0,-106.0,-106.0,-89.5,-24.5,-15.8,-11.2,-7.3,-4.8,-3.3,-1.7,-0.2,1.3],[-12.9,-9.3,-6.7,-6.5,-6.4,-6.6,-39.4,-44.0,-44.1,-50.8,-57.5,-62.5,-57.2,-51.8,-46.4,-41.0,-35.5,-29.8,-24.2,-18.5,-12.9],[0.0,-25.3,-32.8,-1.0,0.0,-5.0,0.6,4.9,7.9,11.0,14.0,16.3,13.9,11.5,9.1,6.7,4.9,3.7,2.5,1.2,0.0],[0.0,0.2,0.2,-0.3,-0.4,-0.2,6.9,12.5,16.1,19.0,21.9,24.0,21.7,19.5,17.2,14.9,12.2,9.1,6.1,3.0,0.0],[14.3,40.2,60.9,67.2,66.0,54.2,66.5,77.4,78.1,75.5,72.8,70.6,70.8,71.1,57.1,40.7,42.9,59.0,63.4,38.9,14.3],[0.1,-2.7,-5.4,-5.3,8.5,-1.9,-9.1,-9.4,-9.5,-9.3,-9.0,-8.9,-9.4,-9.9,-7.7,-4.9,-2.3,0.4,2.0,1.1,0.1],[-1.7,-1.4,-1.3,-1.7,-2.3,-4.9,-1.6,-2.0,-2.4,-2.5,-2.6,-2.5,-1.8,-1.1,-1.0,-1.0,-1.1,-1.3,-1.5,-1.6,-1.7],[17.6,62.5,93.1,81.0,27.3,33.6,51.8,49.8,46.5,45.6,44.7,46.5,64.4,82.4,86.2,87.6,82.0,71.2,57.7,37.6,17.6],[-0.1,3.6,6.9,7.6,0.8,-0.8,7.5,6.3,4.5,4.4,4.3,3.9,1.4,-1.1,-0.7,0.1,0.3,-0.1,-0.4,-0.3,-0.1],[1.6,1.5,1.3,1.3,1.9,3.1,1.0,3.5,5.1,5.3,5.5,5.7,5.7,5.8,4.9,3.8,2.9,2.0,1.4,1.5,1.6],[6.4,29.8,37.4,-14.1,-21.7,-50.3,-14.4,0.3,4.6,5.2,5.9,9.9,33.8,57.6,61.0,61.0,54.2,42.3,30.3,18.4,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[1.25,[-21.4,-24.6,-27.8,-29.0,-29.0,-29.0,-29.0,-29.0,-29.0,-29.0,-28.9,-28.9,-28.9,-28.0,-27.0,-26.1,-25.1,-24.2,-23.3,-22.3,-21.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-22.3,-46.1,-69.1,-77.3,-77.5,-77.1,-76.8,-80.6,-94.7,-86.2,-83.8,-81.4,-73.3,-58.1,-46.1,-38.8,-31.5,-29.2,-26.9,-24.6,-22.3],[0.0,-5.7,1.2,2.5,-3.8,-38.1,-59.1,-55.1,-4.9,-22.7,-37.1,-51.4,-62.8,-57.7,-51.6,-43.8,-36.0,-27.0,-18.0,-9.0,0.0],[0.0,32.0,63.1,74.4,74.1,71.6,70.1,73.9,88.3,83.4,79.5,75.7,66.2,49.5,35.9,27.0,18.0,13.5,9.0,4.5,0.0],[21.0,50.8,80.6,86.3,75.9,28.5,1.2,4.3,43.4,81.9,82.2,82.4,82.7,75.0,67.3,59.6,51.9,44.1,36.4,28.7,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[24.9,17.6,10.3,25.6,56.1,55.9,57.3,61.1,68.6,74.3,69.1,63.9,58.7,54.5,50.3,46.1,41.8,37.6,33.4,29.1,24.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.9,13.2,4.6,3.4,7.3,28.0,40.3,40.1,29.8,18.5,12.8,7.2,1.5,4.1,6.6,9.2,11.7,14.3,16.8,19.4,21.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[28.1,29.2,30.3,43.8,72.2,60.7,64.1,81.6,72.4,66.2,41.4,16.7,-3.5,0.4,4.4,8.4,12.3,16.3,20.2,24.2,28.1],[0.0,5.2,10.3,22.5,30.0,7.8,-14.2,-6.3,0.1,-0.8,-0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,3.8,7.6,37.0,83.3,94.1,77.2,11.0,-5.3,1.6,0.9,0.2,-0.5,-0.4,-0.4,-0.3,-0.2,-0.2,-0.1,-0.1,0.0]],[1.85,[-11.9,-40.2,-51.5,-25.8,-28.0,-26.6,-16.1,-14.9,-14.9,-14.9,-14.9,-19.3,-25.3,-26.4,-23.7,-21.3,-19.4,-17.5,-15.6,-13.8,-11.9],[0.1,35.8,32.2,3.9,3.2,2.0,-0.8,-2.8,-2.8,-2.8,-2.8,-7.7,-14.4,-14.8,-10.4,-7.1,-5.7,-4.2,-2.8,-1.3,0.1],[1.3,-47.3,-61.8,-16.8,-5.8,3.6,-0.2,-5.9,-6.0,-6.0,-6.0,-5.3,-4.3,-4.9,-6.7,-7.2,-5.5,-3.8,-2.1,-0.4,1.3],[-12.9,-9.0,-6.6,-6.6,-6.6,-6.7,-6.7,-6.7,-6.7,-6.7,-6.6,-7.1,-7.7,-8.4,-9.0,-9.7,-10.3,-10.9,-11.6,-12.2,-12.9],[0.0,4.8,8.4,8.4,4.1,-0.2,-3.7,6.1,6.7,7.0,7.3,6.8,6.1,5.3,4.5,3.8,3.0,2.3,1.5,0.8,0.0],[0.0,0.1,0.1,0.1,0.1,0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0],[14.3,48.6,75.8,88.1,84.8,57.6,64.4,59.6,57.4,55.4,53.3,49.9,45.9,42.0,38.0,34.0,30.1,26.1,22.2,18.2,14.3],[0.1,-6.1,-6.3,1.7,3.6,-2.0,-6.4,5.1,6.8,8.2,9.6,9.3,8.2,7.2,6.2,5.2,4.2,3.2,2.2,1.2,0.1],[-1.7,-1.3,-1.5,-2.9,-3.9,-3.0,-1.1,-3.9,-4.9,-5.9,-7.0,-6.8,-6.3,-5.7,-5.1,-4.6,-4.0,-3.4,-2.9,-2.3,-1.7],[17.6,31.9,39.2,48.4,75.7,56.2,67.5,75.8,76.4,76.8,77.2,72.8,66.7,60.5,54.4,48.3,42.1,36.0,29.9,23.7,17.6],[-0.1,-2.3,-4.4,-3.1,1.6,-5.8,4.4,-4.1,-4.6,-4.9,-5.2,-4.9,-4.4,-3.8,-3.3,-2.8,-2.2,-1.7,-1.2,-0.7,-0.1],[1.6,7.0,11.4,13.7,13.2,8.1,4.8,3.0,3.0,3.1,3.1,3.1,2.9,2.7,2.6,2.4,2.3,2.1,1.9,1.8,1.6],[6.4,28.1,31.8,19.7,30.2,12.4,43.5,35.4,35.6,36.0,36.4,36.7,37.1,35.6,32.6,29.0,24.5,20.0,15.4,10.9,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[2.15,[-21.4,-69.4,-95.7,-25.6,-21.8,-26.7,-9.2,-37.1,-26.5,-28.3,-29.7,-29.8,-29.8,-29.8,-35.0,-40.4,-41.5,-40.5,-39.4,-38.4,-37.3],[0.0,-0.1,-0.1,-0.1,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[-22.3,-62.0,-92.8,-124.1,-130.1,-106.6,-16.1,-42.7,-68.0,-69.4,-70.7,-76.2,-82.8,-88.1,-91.1,-85.4,-75.2,-65.1,-54.9,-44.8,-34.6],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,0.0],[0.0,-0.0,-0.0,0.0,0.0,0.0,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.0,69.7,99.2,104.8,41.4,42.4,56.7,49.1,37.7,36.3,34.9,40.7,48.6,67.5,82.0,77.4,68.6,57.4,46.2,35.0,23.8],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.0,0.1],[0.0,0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.1],[24.9,71.5,88.9,76.8,78.8,65.1,109.7,95.4,89.1,88.8,89.1,91.9,94.7,95.6,94.1,85.0,61.0,42.0,37.4,32.9,28.4],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.1],[0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,-0.0,-0.1],[21.9,33.9,44.6,25.5,22.4,13.7,13.0,21.1,59.8,59.1,55.5,51.2,46.7,36.3,25.4,23.5,23.8,24.8,34.4,43.9,53.5],[0.0,12.6,-3.4,5.2,-4.7,11.0,23.2,-19.4,-29.9,-27.6,-22.5,-21.2,-21.0,-14.0,-6.3,-1.0,3.2,5.0,-1.6,-8.2,-14.8],[0.0,23.9,44.6,24.2,-4.8,9.4,1.8,-2.2,-4.4,2.3,11.4,16.4,20.2,16.6,12.3,4.8,1.0,1.0,2.1,3.3,4.4],[28.1,0.0,-115.4,-69.9,-50.5,-105.9,-114.7,-171.6,-98.2,-107.3,-117.8,-112.3,-78.8,-39.0,-16.8,-11.6,-14.7,-105.4,-131.7,-129.5,-123.6],[0.0,-63.0,-74.6,-105.4,-104.0,-144.7,-121.1,-104.2,-121.0,-123.3,-120.7,-114.6,-110.0,-115.5,-129.7,-122.2,-106.7,-101.8,-127.6,-154.5,-181.0],[0.0,26.8,105.8,31.3,-8.9,39.4,114.9,179.6,98.8,101.8,106.0,95.0,57.1,13.2,-10.7,-4.2,14.9,121.7,158.9,170.0,180.1]],[2.1,[-11.9,-116.9,-93.4,-101.7,-82.0,-11.4,-33.4,-31.3,-38.2,-47.8,-60.7,-67.7,-66.3,-65.2,-85.9,-79.3,-65.8,-52.3,-38.9,-25.4,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,-0.0,-0.0,-0.0,0.0,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.4,0.6,0.8,1.1,1.3],[-12.9,-113.3,-95.7,-104.0,-71.6,-44.9,-52.3,-58.6,-69.1,-76.7,-81.7,-80.1,-73.9,-67.6,-80.6,-73.0,-61.0,-48.9,-36.9,-24.9,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0],[0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,28.2,21.4,49.5,59.4,55.7,80.8,77.6,75.8,76.0,76.3,76.4,73.4,67.6,59.9,52.3,44.7,37.1,29.5,21.9,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.2,-0.4,-0.6,-0.9,-1.1,-1.3,-1.5,-1.7],[17.6,36.2,38.1,56.8,51.7,54.7,51.8,49.1,47.1,45.1,47.4,50.2,59.6,61.0,56.8,50.3,43.8,37.2,30.7,24.1,17.6],[-0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,-0.0,-0.1,-0.1,-0.1],[1.6,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.3,0.6,0.8,1.1,1.4,1.6],[6.4,67.3,48.0,71.0,68.7,41.3,106.9,110.9,118.2,126.1,123.9,120.5,102.3,68.2,56.2,41.7,26.6,18.6,11.8,8.9,6.4],[0.0,48.8,70.0,38.5,31.1,49.0,56.2,54.1,61.1,69.6,63.9,58.1,64.9,69.1,62.6,55.5,47.0,36.1,24.7,12.4,0.0],[0.0,42.1,25.8,65.8,69.5,25.0,108.6,113.1,119.4,126.1,126.4,126.0,115.6,86.9,70.2,51.4,33.7,22.7,13.0,6.3,0.0],[1.0,177.7,168.4,159.1,149.8,140.5,131.2,121.9,112.6,103.3,94.0,84.7,75.4,66.1,56.8,47.5,38.2,28.9,19.6,10.3,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]]],"DUAL_OBSIDIAN_SWORD":[[1.75,[-11.9,-6.1,-26.8,-95.3,-100.3,-99.3,-67.4,-98.0,-108.6,-108.6,-108.6,-92.5,-30.0,-24.1,-23.4,-23.6,-22.2,-19.6,-17.0,-14.5,-11.9],[0.1,24.8,52.0,33.0,48.0,74.1,84.5,83.8,83.0,83.0,83.0,81.3,64.9,43.7,22.5,1.4,-6.7,-5.0,-3.3,-1.6,0.1],[1.3,-10.7,-39.0,-94.6,-108.3,-102.0,-64.0,-95.0,-106.0,-106.0,-106.0,-89.5,-24.5,-15.8,-11.2,-7.3,-4.8,-3.3,-1.7,-0.2,1.3],[-12.9,-9.3,-6.7,-6.5,-6.4,-6.6,-39.4,-44.0,-44.1,-50.8,-57.5,-62.5,-57.2,-51.8,-46.4,-41.0,-35.5,-29.8,-24.2,-18.5,-12.9],[0.0,-25.3,-32.8,-1.0,0.0,-5.0,0.6,4.9,7.9,11.0,14.0,16.3,13.9,11.5,9.1,6.7,4.9,3.7,2.5,1.2,0.0],[0.0,0.2,0.2,-0.3,-0.4,-0.2,6.9,12.5,16.1,19.0,21.9,24.0,21.7,19.5,17.2,14.9,12.2,9.1,6.1,3.0,0.0],[14.3,40.2,60.9,67.2,66.0,54.2,66.5,77.4,78.1,75.5,72.8,70.6,70.8,71.1,57.1,40.7,42.9,59.0,63.4,38.9,14.3],[0.1,-2.7,-5.4,-5.3,8.5,-1.9,-9.1,-9.4,-9.5,-9.3,-9.0,-8.9,-9.4,-9.9,-7.7,-4.9,-2.3,0.4,2.0,1.1,0.1],[-1.7,-1.4,-1.3,-1.7,-2.3,-4.9,-1.6,-2.0,-2.4,-2.5,-2.6,-2.5,-1.8,-1.1,-1.0,-1.0,-1.1,-1.3,-1.5,-1.6,-1.7],[17.6,62.5,93.1,81.0,27.3,33.6,51.8,49.8,46.5,45.6,44.7,46.5,64.4,82.4,86.2,87.6,82.0,71.2,57.7,37.6,17.6],[-0.1,3.6,6.9,7.6,0.8,-0.8,7.5,6.3,4.5,4.4,4.3,3.9,1.4,-1.1,-0.7,0.1,0.3,-0.1,-0.4,-0.3,-0.1],[1.6,1.5,1.3,1.3,1.9,3.1,1.0,3.5,5.1,5.3,5.5,5.7,5.7,5.8,4.9,3.8,2.9,2.0,1.4,1.5,1.6],[6.4,29.8,37.4,-14.1,-21.7,-50.3,-14.4,0.3,4.6,5.2,5.9,9.9,33.8,57.6,61.0,61.0,54.2,42.3,30.3,18.4,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[1.25,[-21.4,-24.6,-27.8,-29.0,-29.0,-29.0,-29.0,-29.0,-29.0,-29.0,-28.9,-28.9,-28.9,-28.0,-27.0,-26.1,-25.1,-24.2,-23.3,-22.3,-21.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-22.3,-46.1,-69.1,-77.3,-77.5,-77.1,-76.8,-80.6,-94.7,-86.2,-83.8,-81.4,-73.3,-58.1,-46.1,-38.8,-31.5,-29.2,-26.9,-24.6,-22.3],[0.0,-5.7,1.2,2.5,-3.8,-38.1,-59.1,-55.1,-4.9,-22.7,-37.1,-51.4,-62.8,-57.7,-51.6,-43.8,-36.0,-27.0,-18.0,-9.0,0.0],[0.0,32.0,63.1,74.4,74.1,71.6,70.1,73.9,88.3,83.4,79.5,75.7,66.2,49.5,35.9,27.0,18.0,13.5,9.0,4.5,0.0],[21.0,50.8,80.6,86.3,75.9,28.5,1.2,4.3,43.4,81.9,82.2,82.4,82.7,75.0,67.3,59.6,51.9,44.1,36.4,28.7,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[24.9,17.6,10.3,25.6,56.1,55.9,57.3,61.1,68.6,74.3,69.1,63.9,58.7,54.5,50.3,46.1,41.8,37.6,33.4,29.1,24.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.9,13.2,4.6,3.4,7.3,28.0,40.3,40.1,29.8,18.5,12.8,7.2,1.5,4.1,6.6,9.2,11.7,14.3,16.8,19.4,21.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[28.1,29.2,30.3,43.8,72.2,60.7,64.1,81.6,72.4,66.2,41.4,16.7,-3.5,0.4,4.4,8.4,12.3,16.3,20.2,24.2,28.1],[0.0,5.2,10.3,22.5,30.0,7.8,-14.2,-6.3,0.1,-0.8,-0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,3.8,7.6,37.0,83.3,94.1,77.2,11.0,-5.3,1.6,0.9,0.2,-0.5,-0.4,-0.4,-0.3,-0.2,-0.2,-0.1,-0.1,0.0]],[1.85,[-11.9,-40.2,-51.5,-25.8,-28.0,-26.6,-16.1,-14.9,-14.9,-14.9,-14.9,-19.3,-25.3,-26.4,-23.7,-21.3,-19.4,-17.5,-15.6,-13.8,-11.9],[0.1,35.8,32.2,3.9,3.2,2.0,-0.8,-2.8,-2.8,-2.8,-2.8,-7.7,-14.4,-14.8,-10.4,-7.1,-5.7,-4.2,-2.8,-1.3,0.1],[1.3,-47.3,-61.8,-16.8,-5.8,3.6,-0.2,-5.9,-6.0,-6.0,-6.0,-5.3,-4.3,-4.9,-6.7,-7.2,-5.5,-3.8,-2.1,-0.4,1.3],[-12.9,-9.0,-6.6,-6.6,-6.6,-6.7,-6.7,-6.7,-6.7,-6.7,-6.6,-7.1,-7.7,-8.4,-9.0,-9.7,-10.3,-10.9,-11.6,-12.2,-12.9],[0.0,4.8,8.4,8.4,4.1,-0.2,-3.7,6.1,6.7,7.0,7.3,6.8,6.1,5.3,4.5,3.8,3.0,2.3,1.5,0.8,0.0],[0.0,0.1,0.1,0.1,0.1,0.1,0.2,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0],[14.3,48.6,75.8,88.1,84.8,57.6,64.4,59.6,57.4,55.4,53.3,49.9,45.9,42.0,38.0,34.0,30.1,26.1,22.2,18.2,14.3],[0.1,-6.1,-6.3,1.7,3.6,-2.0,-6.4,5.1,6.8,8.2,9.6,9.3,8.2,7.2,6.2,5.2,4.2,3.2,2.2,1.2,0.1],[-1.7,-1.3,-1.5,-2.9,-3.9,-3.0,-1.1,-3.9,-4.9,-5.9,-7.0,-6.8,-6.3,-5.7,-5.1,-4.6,-4.0,-3.4,-2.9,-2.3,-1.7],[17.6,31.9,39.2,48.4,75.7,56.2,67.5,75.8,76.4,76.8,77.2,72.8,66.7,60.5,54.4,48.3,42.1,36.0,29.9,23.7,17.6],[-0.1,-2.3,-4.4,-3.1,1.6,-5.8,4.4,-4.1,-4.6,-4.9,-5.2,-4.9,-4.4,-3.8,-3.3,-2.8,-2.2,-1.7,-1.2,-0.7,-0.1],[1.6,7.0,11.4,13.7,13.2,8.1,4.8,3.0,3.0,3.1,3.1,3.1,2.9,2.7,2.6,2.4,2.3,2.1,1.9,1.8,1.6],[6.4,28.1,31.8,19.7,30.2,12.4,43.5,35.4,35.6,36.0,36.4,36.7,37.1,35.6,32.6,29.0,24.5,20.0,15.4,10.9,6.4],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]],[2.15,[-21.4,-69.4,-95.7,-25.6,-21.8,-26.7,-9.2,-37.1,-26.5,-28.3,-29.7,-29.8,-29.8,-29.8,-35.0,-40.4,-41.5,-40.5,-39.4,-38.4,-37.3],[0.0,-0.1,-0.1,-0.1,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.0,-0.0,-0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[-22.3,-62.0,-92.8,-124.1,-130.1,-106.6,-16.1,-42.7,-68.0,-69.4,-70.7,-76.2,-82.8,-88.1,-91.1,-85.4,-75.2,-65.1,-54.9,-44.8,-34.6],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,0.0],[0.0,-0.0,-0.0,0.0,0.0,0.0,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0],[21.0,69.7,99.2,104.8,41.4,42.4,56.7,49.1,37.7,36.3,34.9,40.7,48.6,67.5,82.0,77.4,68.6,57.4,46.2,35.0,23.8],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.0,0.1],[0.0,0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.1],[24.9,71.5,88.9,76.8,78.8,65.1,109.7,95.4,89.1,88.8,89.1,91.9,94.7,95.6,94.1,85.0,61.0,42.0,37.4,32.9,28.4],[0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,0.0,0.1],[0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,-0.0,-0.1],[21.9,33.9,44.6,25.5,22.4,13.7,13.0,21.1,59.8,59.1,55.5,51.2,46.7,36.3,25.4,23.5,23.8,24.8,34.4,43.9,53.5],[0.0,12.6,-3.4,5.2,-4.7,11.0,23.2,-19.4,-29.9,-27.6,-22.5,-21.2,-21.0,-14.0,-6.3,-1.0,3.2,5.0,-1.6,-8.2,-14.8],[0.0,23.9,44.6,24.2,-4.8,9.4,1.8,-2.2,-4.4,2.3,11.4,16.4,20.2,16.6,12.3,4.8,1.0,1.0,2.1,3.3,4.4],[28.1,0.0,-115.4,-69.9,-50.5,-105.9,-114.7,-171.6,-98.2,-107.3,-117.8,-112.3,-78.8,-39.0,-16.8,-11.6,-14.7,-105.4,-131.7,-129.5,-123.6],[0.0,-63.0,-74.6,-105.4,-104.0,-144.7,-121.1,-104.2,-121.0,-123.3,-120.7,-114.6,-110.0,-115.5,-129.7,-122.2,-106.7,-101.8,-127.6,-154.5,-181.0],[0.0,26.8,105.8,31.3,-8.9,39.4,114.9,179.6,98.8,101.8,106.0,95.0,57.1,13.2,-10.7,-4.2,14.9,121.7,158.9,170.0,180.1]],[2.1,[-11.9,-116.9,-93.4,-101.7,-82.0,-11.4,-33.4,-31.3,-38.2,-47.8,-60.7,-67.7,-66.3,-65.2,-85.9,-79.3,-65.8,-52.3,-38.9,-25.4,-11.9],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[1.3,-0.0,-0.0,-0.0,0.0,0.1,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.4,0.6,0.8,1.1,1.3],[-12.9,-113.3,-95.7,-104.0,-71.6,-44.9,-52.3,-58.6,-69.1,-76.7,-81.7,-80.1,-73.9,-67.6,-80.6,-73.0,-61.0,-48.9,-36.9,-24.9,-12.9],[0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,0.0],[0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[14.3,28.2,21.4,49.5,59.4,55.7,80.8,77.6,75.8,76.0,76.3,76.4,73.4,67.6,59.9,52.3,44.7,37.1,29.5,21.9,14.3],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[-1.7,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.2,-0.4,-0.6,-0.9,-1.1,-1.3,-1.5,-1.7],[17.6,36.2,38.1,56.8,51.7,54.7,51.8,49.1,47.1,45.1,47.4,50.2,59.6,61.0,56.8,50.3,43.8,37.2,30.7,24.1,17.6],[-0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.0,0.0,-0.0,-0.1,-0.1,-0.1],[1.6,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.1,0.3,0.6,0.8,1.1,1.4,1.6],[6.4,67.3,48.0,71.0,68.7,41.3,106.9,110.9,118.2,126.1,123.9,120.5,102.3,68.2,56.2,41.7,26.6,18.6,11.8,8.9,6.4],[0.0,48.8,70.0,38.5,31.1,49.0,56.2,54.1,61.1,69.6,63.9,58.1,64.9,69.1,62.6,55.5,47.0,36.1,24.7,12.4,0.0],[0.0,42.1,25.8,65.8,69.5,25.0,108.6,113.1,119.4,126.1,126.4,126.0,115.6,86.9,70.2,51.4,33.7,22.7,13.0,6.3,0.0],[1.0,177.7,168.4,159.1,149.8,140.5,131.2,121.9,112.6,103.3,94.0,84.7,75.4,66.1,56.8,47.5,38.2,28.9,19.6,10.3,1.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0]]],"NULL_HEROBRINE":[[1.0,[-13.8,-12.7,-11.7,-10.7,-11.5,-12.4,-39.4,-38.2,-28.8,-19.4,-10.0,-10.0,-10.0,-10.0,-10.0,-10.0,-10.1,-11.0,-11.9,-12.8,-13.8],[9.7,6.6,3.4,0.2,-3.1,-6.3,-5.2,-6.6,-5.6,-4.5,-3.4,-3.0,-2.6,-2.1,-1.7,-1.2,-0.8,1.8,4.5,7.1,9.7],[-71.2,-58.2,-45.2,-32.2,-19.3,-6.3,-58.8,-82.1,-76.7,-71.2,-65.8,-65.9,-66.0,-66.1,-66.2,-66.4,-66.5,-67.7,-68.8,-70.0,-71.2],[-4.7,-3.1,-1.5,0.1,1.7,3.2,2.3,1.3,1.2,1.0,0.8,0.6,0.4,0.3,0.1,-0.1,-0.3,-1.4,-2.5,-3.6,-4.7],[13.3,12.1,10.9,9.7,8.5,7.3,8.2,9.1,9.3,9.4,9.5,9.7,9.8,10.0,10.1,10.3,10.4,11.1,11.8,12.5,13.3],[66.4,69.7,73.0,76.2,79.5,82.7,80.6,78.5,78.2,77.8,77.4,77.1,76.7,76.3,75.9,75.6,75.2,73.0,70.8,68.6,66.4],[9.7,13.4,17.0,20.7,24.3,28.0,39.6,44.3,45.0,45.6,46.3,46.9,47.6,48.3,45.8,43.4,41.0,33.2,25.4,17.5,9.7],[1.6,1.6,1.6,1.6,1.6,1.6,-1.2,-2.4,-2.6,-2.8,-3.0,-3.2,-3.5,-3.7,-3.3,-3.0,-2.6,-1.6,-0.5,0.5,1.6],[-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,0.1,0.2,0.3,0.3,0.3,0.3,0.3,0.3,0.3,0.4,0.4,0.2,-0.1,-0.3,-0.5],[21.5,23.6,25.7,27.8,29.8,31.9,30.4,29.0,28.7,28.5,28.3,28.1,27.9,27.7,27.5,27.3,27.1,25.7,24.3,22.9,21.5],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.1,[-13.8,-11.3,-9.1,-8.1,-7.8,-4.5,-1.4,-15.6,2.8,9.0,9.1,4.1,-0.7,-4.6,-7.3,-7.9,-8.9,-10.1,-11.3,-12.5,-13.8],[9.7,2.5,-3.6,-4.2,-4.3,-1.6,-5.2,-33.7,-3.7,4.7,2.6,1.2,0.6,4.1,6.3,6.5,7.0,7.7,8.4,9.0,9.7],[-71.2,-68.0,-68.6,-82.5,-86.9,-118.4,-59.9,-53.9,-92.6,-88.3,-78.0,-35.1,-9.6,-62.7,-95.6,-93.3,-89.7,-85.1,-80.5,-75.9,-71.2],[-4.7,-1.7,0.7,0.7,0.7,1.7,3.9,4.4,3.9,3.4,5.2,-1.6,-4.5,4.3,-1.7,3.4,8.8,5.4,2.0,-1.3,-4.7],[13.3,11.3,9.6,9.6,9.6,9.0,7.5,7.4,8.0,8.7,3.9,2.3,0.2,-2.8,-3.2,-1.2,4.6,6.8,9.0,11.1,13.3],[66.4,72.4,77.3,77.3,77.3,79.1,83.2,82.4,78.7,75.0,78.1,88.8,104.3,96.1,35.0,82.5,93.9,87.1,80.2,73.3,66.4],[9.7,30.9,46.0,35.6,32.2,31.8,31.4,35.8,48.1,46.3,41.0,35.6,30.9,29.2,27.6,25.9,23.3,19.9,16.5,13.1,9.7],[1.6,-1.3,-3.7,-3.7,-3.0,-1.0,0.9,1.5,1.2,1.2,1.3,1.5,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6],[-0.5,-0.1,0.3,0.3,0.2,-0.1,-0.4,0.1,1.6,1.4,0.7,0.0,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5],[21.5,25.3,27.1,21.4,19.6,32.8,64.0,66.1,39.9,32.2,29.6,34.8,44.6,60.8,38.4,25.6,24.8,24.0,23.1,22.3,21.5],[0.1,0.1,0.1,0.1,0.1,2.1,6.5,5.6,1.2,0.3,0.1,0.1,0.1,-1.3,-2.7,0.1,0.1,0.1,0.1,0.1,0.1],[0.4,0.4,0.4,0.4,0.4,-3.6,-12.3,-12.9,-4.5,-1.8,-0.9,-0.2,0.4,0.9,1.5,0.4,0.4,0.4,0.4,0.4,0.4],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.7,[-13.8,-38.8,-66.3,-99.2,-101.1,-101.3,-99.8,-117.4,-61.0,-15.4,-5.7,-59.0,-69.4,-70.6,-71.8,-62.9,-52.6,-41.9,-32.5,-23.1,-13.8],[9.7,13.2,13.1,-16.5,-19.5,-19.9,-20.9,-7.1,0.8,0.1,0.0,0.0,-0.1,-0.2,-0.3,-2.8,-5.3,-4.8,-0.1,4.8,9.7],[-71.2,-70.6,-74.2,-96.4,-97.6,-97.8,-97.6,-18.3,-1.1,0.0,0.0,0.0,-0.2,-0.4,-0.7,-11.5,-23.9,-36.5,-48.1,-59.7,-71.2],[-4.7,-28.7,-45.7,-10.7,-40.4,-41.4,-49.5,-9.9,-6.1,-6.2,-8.0,-22.0,-28.9,-34.0,-39.2,-35.1,-29.9,-24.7,-18.1,-11.4,-4.7],[13.3,8.7,4.2,-5.2,17.3,1.4,6.0,-2.9,0.3,0.4,-0.1,-0.5,0.7,0.5,0.3,3.8,7.7,11.7,12.3,12.8,13.3],[66.4,76.0,85.9,92.8,64.9,1.2,13.3,94.5,96.5,98.5,91.9,17.8,4.0,2.4,0.8,10.1,20.8,31.6,43.1,54.8,66.4],[9.7,19.6,27.0,15.8,16.4,27.5,31.2,31.2,31.2,31.2,31.1,31.1,31.1,31.1,31.0,27.8,24.2,20.6,17.0,13.3,9.7],[1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6,1.6],[-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5,-0.5],[21.5,47.5,73.5,82.9,83.1,83.3,83.5,83.7,83.9,84.1,84.3,84.5,84.7,84.9,85.1,75.6,64.8,53.9,43.1,32.3,21.5],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4,0.4],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.0,[-13.8,-53.5,-43.1,-11.8,-43.6,-91.3,-128.0,-124.9,-131.2,-114.7,-32.7,-30.6,-82.3,-6.4,-7.4,-8.5,-9.5,-10.6,-11.7,-12.7,-13.8],[9.7,-7.0,0.0,0.0,0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,1.4,2.8,4.2,5.6,7.0,8.3,9.7],[-71.2,-29.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-10.2,-20.3,-30.5,-40.7,-50.9,-61.0,-71.2],[-4.7,-40.1,-56.9,-69.8,-97.5,-67.6,-63.6,-59.1,-78.8,-27.5,-9.6,-29.0,-6.4,-6.4,-6.7,-7.0,-7.4,-7.1,-6.3,-5.5,-4.7],[13.3,10.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,2.0,3.9,5.9,7.8,9.6,11.4,13.3],[66.4,25.4,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,-0.0,0.0,0.0,9.4,18.8,28.2,37.7,47.3,56.9,66.4],[9.7,41.2,0.1,10.0,49.8,31.4,86.6,104.0,121.5,127.4,52.6,29.3,78.2,95.5,83.3,71.0,58.8,46.5,34.2,22.0,9.7],[1.6,0.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.5,0.7,0.9,1.1,1.4,1.6],[-0.5,-0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.1,-0.1,-0.2,-0.3,-0.4,-0.4,-0.5],[21.5,60.4,121.2,49.0,70.5,113.9,32.0,17.0,63.5,10.7,106.3,132.9,20.2,101.7,90.3,78.8,67.3,55.9,44.4,33.0,21.5],[0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1],[0.4,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.2,0.2,0.3,0.3,0.4],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[3.0,[-13.8,-8.1,-6.1,-1.6,4.7,6.9,-62.4,-92.4,-75.0,-44.5,-44.3,-44.2,-44.0,-43.8,-37.4,-30.9,-24.2,-19.0,-17.2,-15.5,-13.8],[9.7,-8.5,-14.6,-34.4,-51.3,-55.0,-45.8,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.2,-0.4,1.8,4.6,6.3,8.0,9.7],[-71.2,-71.1,-71.4,-76.8,-83.7,-86.0,-23.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-14.1,-28.2,-43.7,-56.2,-61.2,-66.2,-71.2],[-4.7,-18.5,-21.1,-21.1,-21.1,-21.1,-26.0,-33.4,-40.9,-44.8,-41.9,-39.0,-36.1,-33.1,-28.5,-23.8,-17.6,-12.1,-9.6,-7.2,-4.7],[13.3,4.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,4.3,8.7,11.7,13.3,13.3,13.3,13.3],[66.4,15.9,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,12.5,24.9,39.3,51.2,56.3,61.4,66.4],[9.7,32.4,42.5,57.1,71.4,74.5,47.4,16.4,46.7,4.6,19.8,31.6,41.2,42.8,36.1,29.3,22.5,17.1,14.7,12.2,9.7],[1.6,1.1,0.9,0.5,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.3,0.7,1.0,1.3,1.4,1.5,1.6],[-0.5,-0.1,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.1,-0.2,-0.3,-0.3,-0.4,-0.5,-0.5],[21.5,42.6,49.7,37.2,26.4,23.9,26.2,28.7,31.6,40.6,31.5,25.3,19.7,15.2,16.1,17.0,17.9,18.8,19.7,20.6,21.5],[0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1],[0.4,0.4,0.4,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.2,0.2,0.3,0.3,0.4],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"SWORDSMAN_HEROBRINE":[[1.05,[-102.2,-68.8,-35.3,-4.7,1.9,-4.4,0.2,3.8,5.4,6.2,5.9,5.7,5.4,5.2,4.9,4.6,-12.7,-35.3,-57.6,-79.9,-102.2],[-15.5,-7.8,-0.6,0.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.2,-0.2,-0.7,-5.2,-10.3,-15.5],[-21.9,-17.0,-11.6,-3.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.1,-0.2,-0.2,-0.3,-0.4,-0.5,-5.3,-11.6,-15.3,-18.6,-21.9],[47.3,13.3,9.4,6.1,6.3,6.3,6.3,6.3,6.3,6.3,6.3,6.3,6.3,6.3,6.3,6.3,7.3,8.8,10.2,18.2,47.3],[76.3,54.9,30.3,7.8,0.0,0.1,0.2,0.4,0.5,0.6,0.7,0.8,0.9,1.0,1.1,1.2,13.8,30.3,46.8,62.8,76.3],[56.7,18.7,9.8,1.9,0.0,0.0,0.1,0.1,0.1,0.1,0.2,0.2,0.2,0.3,0.3,0.3,4.1,9.2,14.2,25.0,56.7],[29.7,38.8,47.8,59.4,83.7,92.9,92.0,100.9,108.2,97.9,79.1,65.2,55.9,46.6,37.3,28.0,26.4,27.3,28.1,28.9,29.7],[0.2,0.1,0.1,-0.0,-0.3,-0.9,-1.1,0.6,2.7,3.7,4.2,4.4,4.3,4.2,4.1,4.0,3.3,2.5,1.7,1.0,0.2],[0.0,0.0,0.0,-0.0,-0.3,-1.0,-1.2,1.0,3.8,4.2,3.3,2.5,2.0,1.5,0.9,0.4,0.2,0.2,0.1,0.1,0.0],[29.6,34.4,39.1,41.0,25.6,13.9,17.4,33.1,55.0,77.0,95.6,91.1,69.1,47.7,26.6,5.5,5.1,11.2,17.4,23.5,29.6],[0.0,-0.3,-0.5,-0.8,-0.8,-0.8,-0.8,0.1,3.0,6.0,9.9,10.6,7.5,4.9,2.7,0.5,0.0,0.0,0.0,0.0,0.0],[0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.5,-2.1,-3.6,-4.7,-5.2,-5.7,-4.6,-2.5,-0.5,0.0,0.0,0.0,0.0,0.0],[18.1,32.1,46.1,58.9,64.8,70.7,77.8,87.7,95.7,98.5,98.5,98.7,99.1,99.5,99.9,100.3,86.2,67.4,50.8,34.4,18.1],[4.5,-0.2,-4.9,-9.3,-11.6,-13.9,-14.0,-8.7,-4.2,-1.9,-1.3,3.1,10.9,18.7,26.5,34.3,31.4,25.3,18.4,11.5,4.5],[19.3,19.4,19.5,19.6,19.5,19.4,18.8,16.6,15.0,14.6,14.8,15.8,17.7,19.5,21.4,23.2,20.4,16.2,16.7,18.0,19.3],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.65,[-92.7,-120.9,-151.0,-163.4,-170.3,-171.5,-135.9,-57.3,-13.2,-18.9,-32.6,-35.8,-34.3,-51.8,-71.3,-82.3,-84.4,-83.4,-84.6,-88.6,-92.7],[0.0,16.9,16.9,37.8,61.7,78.4,83.0,82.6,70.9,56.3,48.2,47.6,59.5,54.8,47.5,36.0,27.0,19.5,12.5,6.3,0.0],[0.0,-42.1,-82.5,-93.4,-108.7,-146.3,-143.8,-67.3,-17.8,-19.1,-32.6,-37.0,-40.5,-57.0,-74.6,-83.3,-74.0,-55.0,-36.4,-18.2,0.0],[-60.8,-37.4,-17.4,-17.5,-32.6,-61.7,-47.2,-42.3,-39.2,-37.0,-35.4,-32.2,-18.6,-21.8,-27.4,-32.9,-38.5,-44.1,-49.6,-55.2,-60.8],[0.0,8.9,16.6,18.4,18.0,15.5,15.5,19.3,26.6,23.5,13.0,12.5,31.1,29.8,25.7,21.7,17.6,13.2,8.8,4.4,0.0],[0.0,0.6,1.4,2.8,3.4,3.4,1.8,0.4,-1.6,2.9,10.6,10.3,-2.3,-4.4,-5.0,-5.7,-5.8,-4.3,-2.9,-1.4,0.0],[43.3,46.3,51.7,68.7,85.7,91.0,17.1,24.1,76.9,116.4,102.8,91.8,75.8,70.4,66.6,62.7,58.8,54.9,51.1,47.2,43.3],[0.0,-1.0,-1.6,-1.1,-0.6,-0.1,0.0,-0.3,-0.9,-0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.9,1.6,1.1,0.5,0.0,0.0,0.1,-0.1,-0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,43.6,51.5,87.0,45.9,101.9,93.3,57.6,59.5,78.0,77.2,76.3,75.4,71.6,67.4,63.1,58.9,54.6,50.4,46.1,41.9],[0.0,8.2,12.0,-3.5,6.0,-10.5,-6.0,2.1,7.3,5.1,5.9,6.7,7.5,6.7,5.7,4.8,3.8,2.9,1.9,1.0,0.0],[0.0,7.2,13.9,18.7,13.7,15.3,6.5,-0.5,0.9,5.4,5.4,5.3,5.2,4.6,4.0,3.3,2.6,2.0,1.3,0.7,0.0],[-15.1,-9.6,-3.6,4.4,12.7,21.1,26.9,18.7,1.5,-8.7,-8.1,-7.3,-6.8,-6.3,-5.8,-5.3,-7.0,-9.0,-11.1,-13.1,-15.1],[-0.8,8.4,14.5,6.6,1.1,0.0,0.1,0.2,1.0,5.6,11.6,13.4,11.7,10.0,8.3,6.6,5.1,3.6,2.1,0.7,-0.8],[9.2,6.6,4.1,1.9,0.4,0.0,0.1,1.7,7.6,21.1,21.2,19.5,15.3,11.1,6.9,2.7,3.3,4.7,6.2,7.7,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.8,[-92.7,-43.1,-26.5,-51.4,-146.2,-158.5,-151.2,-137.6,-133.2,-134.5,-134.1,-133.6,-133.2,-132.8,-131.2,-120.5,-112.3,-107.1,-98.3,-88.6,-92.7],[0.0,20.8,63.3,88.8,88.0,83.2,83.9,85.8,81.4,71.3,71.1,70.9,70.8,70.6,69.6,62.2,54.5,46.4,36.0,19.0,0.0],[0.0,-23.5,-10.6,14.3,-84.2,-128.8,-119.8,-95.3,-96.7,-117.1,-116.7,-116.3,-115.9,-115.5,-114.1,-105.2,-98.7,-95.4,-76.4,-35.2,0.0],[-60.8,-28.7,-8.7,-12.8,-22.9,-36.0,-62.6,-62.4,-10.4,-9.3,-93.6,-115.5,-124.2,-126.8,-125.0,-102.6,-83.1,-72.2,-63.7,-60.7,-60.8],[0.0,-4.0,-13.3,-33.1,-54.8,-77.4,-79.2,-71.2,-42.2,-83.4,-83.3,-75.4,-67.0,-59.2,-52.6,-54.2,-48.4,-38.0,-26.6,-13.4,0.0],[0.0,-2.1,-5.7,-12.2,-20.7,-30.1,9.3,34.2,0.7,2.9,87.1,108.8,117.4,119.4,116.3,86.6,59.9,41.0,24.2,11.5,0.0],[43.3,29.3,33.1,72.4,95.8,94.6,91.1,89.8,80.0,43.2,28.3,33.4,38.4,43.5,51.5,83.0,76.1,45.5,41.0,42.2,43.3],[0.0,-0.6,-1.9,-4.7,-4.2,2.0,4.0,0.6,-2.7,-4.1,3.5,3.2,2.9,2.5,1.9,-1.3,0.4,4.0,3.1,1.6,0.0],[0.0,0.6,1.4,2.5,3.3,2.6,0.9,-0.2,-0.4,2.6,2.2,4.1,5.9,7.7,9.3,8.7,5.9,2.1,0.8,0.4,0.0],[41.9,32.4,21.2,6.7,4.4,8.1,12.8,17.6,34.2,52.9,60.8,63.7,66.5,69.4,71.7,69.4,67.1,64.8,74.6,74.7,41.9],[0.0,-1.8,-2.4,-0.6,-0.9,-2.3,-1.2,-0.2,0.2,0.8,4.6,4.4,4.3,4.1,3.9,3.6,3.4,3.1,2.5,1.5,0.0],[0.0,7.9,10.7,3.4,0.7,0.1,0.1,0.1,0.0,-0.3,-2.5,-2.3,-2.0,-1.7,-1.5,-1.6,-1.6,-1.6,-1.4,-1.1,0.0],[-15.1,12.9,47.1,58.9,35.3,47.5,40.8,26.6,19.8,29.7,29.6,29.5,29.3,29.2,28.3,21.1,13.8,6.6,-0.7,-7.9,-15.1],[-0.8,-4.0,-3.2,0.0,0.8,-6.6,-4.4,-0.2,4.3,15.2,15.5,15.8,16.0,16.3,16.2,13.4,10.5,7.7,4.9,2.0,-0.8],[9.2,3.9,0.0,0.0,0.8,4.9,3.0,-0.5,-4.8,-5.2,-4.9,-4.6,-4.3,-4.0,-3.5,-1.4,0.7,2.8,4.9,7.0,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.5,[-92.7,-65.4,-38.2,-34.8,-49.1,-68.9,-88.7,-66.3,-32.1,-28.0,-28.5,-31.5,-34.4,-38.9,-46.6,-54.3,-61.9,-69.6,-77.3,-85.0,-92.7],[0.0,-0.9,-1.7,-1.8,-1.6,-0.9,-0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,-0.5,-1.0,-1.0,-0.4,0.0,0.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-60.8,-50.5,-40.2,-32.8,-31.3,-29.8,-31.3,-33.3,-33.3,-33.3,-33.3,-33.3,-33.3,-43.1,-57.2,-71.2,-78.0,-73.7,-69.4,-65.1,-60.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[43.3,65.1,86.9,82.1,71.7,93.4,88.5,66.3,26.2,6.7,0.6,1.1,1.7,3.9,9.5,15.2,20.8,26.4,32.1,37.7,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,58.6,75.3,87.1,89.3,65.1,34.6,44.3,62.8,76.5,80.5,79.7,78.8,76.6,71.7,66.7,61.7,56.8,51.8,46.8,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,15.6,46.4,49.7,33.7,21.5,9.2,1.5,2.8,8.5,11.9,14.2,16.4,16.4,11.9,7.4,2.9,-1.6,-6.1,-10.6,-15.1],[-0.8,-1.2,-1.6,-0.5,0.1,0.1,0.0,0.0,0.0,0.0,-0.0,-0.1,-0.1,-0.2,-0.3,-0.4,-0.5,-0.6,-0.7,-0.7,-0.8],[9.2,6.3,3.4,1.6,0.5,0.3,0.1,0.0,0.0,0.0,0.1,0.2,0.3,0.8,2.0,3.2,4.4,5.6,6.8,8.0,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.7,[-92.7,-46.3,-9.4,-27.6,-45.8,-53.3,-52.2,-41.3,-30.5,-31.3,-30.2,-29.1,-28.0,-26.9,-25.5,-23.3,-22.0,-40.8,-58.5,-75.4,-92.7],[0.0,0.0,0.0,0.0,0.0,-0.1,-0.5,-1.2,-1.8,-1.7,-1.8,-1.8,-1.9,-1.9,-1.2,0.5,2.8,4.4,2.3,-1.5,0.0],[0.0,0.0,0.0,0.0,0.0,-0.0,-0.1,-0.3,-0.9,-0.7,-0.9,-1.0,-1.2,-1.4,-3.7,-8.0,-14.8,-32.0,-30.8,-16.8,0.0],[-60.8,-47.9,-38.1,-46.8,-55.4,-60.1,-62.6,-62.6,-62.6,-62.7,-62.7,-62.7,-62.7,-62.6,-59.5,-53.5,-45.1,-34.3,-36.9,-48.9,-60.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[43.3,48.3,63.8,133.3,31.4,17.5,10.7,9.5,48.5,56.6,51.4,46.2,41.0,36.0,36.2,38.1,41.5,44.9,45.6,44.5,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,63.3,85.6,111.2,69.7,86.1,90.4,59.9,72.1,76.6,74.1,71.5,69.0,66.5,64.5,62.6,60.6,58.6,54.2,48.0,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,16.7,44.7,48.9,53.2,44.3,31.8,21.0,18.0,18.9,17.8,16.7,15.6,14.6,14.6,14.7,14.8,14.9,8.1,-3.5,-15.1],[-0.8,-6.5,-11.0,-8.1,-5.2,-3.5,-2.4,-1.9,-1.2,-1.2,-1.1,-1.1,-1.0,-0.9,-0.4,0.6,2.2,3.7,3.1,1.2,-0.8],[9.2,10.6,9.0,5.3,1.5,0.9,1.5,2.4,2.0,2.0,2.0,2.1,2.2,2.2,0.5,-3.2,-8.4,-13.6,-10.0,-0.4,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"GLAIVE_HEROBRINE":[[2.1,[-92.7,-17.5,-17.5,-73.2,-17.5,-17.5,-45.2,-21.1,-19.8,-25.9,-32.0,-38.0,-44.1,-50.2,-56.2,-62.3,-68.4,-74.5,-80.5,-86.6,-92.7],[0.0,0.0,0.0,-3.2,0.0,0.0,4.2,0.2,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,-4.7,0.0,0.0,5.1,0.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-60.8,-91.8,-65.3,-36.5,-36.5,-36.5,-42.5,-48.2,-49.3,-50.3,-51.2,-52.2,-53.2,-54.1,-55.1,-56.0,-57.0,-57.9,-58.9,-59.8,-60.8],[0.0,14.8,18.8,0.0,0.0,0.0,5.5,10.8,11.1,10.2,9.2,8.3,7.4,6.5,5.5,4.6,3.7,2.8,1.8,0.9,0.0],[0.0,-2.6,-1.8,0.0,0.0,0.0,-1.1,-2.2,-2.3,-2.1,-1.9,-1.7,-1.5,-1.3,-1.1,-1.0,-0.8,-0.6,-0.4,-0.2,0.0],[43.3,82.1,45.2,32.0,26.4,33.8,64.7,90.7,89.1,82.5,75.9,69.2,64.9,62.2,59.5,56.8,54.1,51.4,48.7,46.0,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,47.4,99.2,98.9,92.7,101.2,75.0,49.0,42.6,32.1,21.6,11.1,8.9,13.1,17.2,21.3,25.4,29.5,33.6,37.8,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,-52.4,-43.6,29.9,66.2,70.1,-13.3,-36.1,-15.2,-15.2,-15.2,-15.2,-15.2,-15.2,-15.2,-15.2,-15.2,-15.2,-15.2,-15.2,-15.1],[-0.8,-3.4,-0.7,-7.4,0.0,0.0,-0.3,-0.0,-0.0,-0.1,-0.2,-0.2,-0.3,-0.4,-0.4,-0.5,-0.6,-0.6,-0.7,-0.8,-0.8],[9.2,4.6,1.1,2.8,0.0,0.0,-0.1,0.0,0.3,1.0,1.8,2.5,3.2,4.0,4.7,5.5,6.2,6.9,7.7,8.4,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.05,[-92.7,-43.4,-42.8,-42.2,-41.5,-40.9,-40.2,-39.6,-49.9,-83.5,-49.7,-39.1,-41.6,-44.2,-69.7,-105.8,-115.2,-116.6,-109.1,-101.0,-92.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-60.8,-85.4,-77.1,-75.1,-78.0,-78.9,-58.9,-29.7,-29.1,-43.6,-93.7,-109.1,-107.6,-106.1,-101.5,-96.3,-91.1,-86.0,-77.8,-69.3,-60.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[43.3,97.7,120.4,99.6,68.3,0.3,1.8,74.5,10.5,27.8,43.1,56.7,69.4,66.5,63.6,60.7,64.5,69.3,61.4,52.4,43.5],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,30.9,57.2,58.2,24.6,87.0,96.8,54.8,34.0,25.1,16.1,7.2,9.2,12.1,8.8,5.5,46.8,71.6,62.8,52.5,42.1],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,48.3,23.1,-0.4,-24.2,-33.1,91.8,232.1,338.4,230.3,203.9,205.1,211.0,211.0,185.6,195.0,219.4,224.5,205.5,185.4,165.3],[-0.8,147.7,147.3,137.7,126.6,122.0,163.7,181.2,142.0,171.5,170.4,178.8,187.3,178.6,166.2,143.0,155.1,167.2,171.9,176.4,180.8],[9.2,-15.3,-29.3,-41.7,-47.1,-48.6,18.6,9.0,75.5,-26.1,17.3,31.8,30.0,28.0,27.8,105.5,161.7,179.2,182.6,185.8,189.1],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.5,[-92.7,-73.4,-69.7,-69.8,-75.8,-87.7,-119.1,-113.8,-114.6,-112.5,-111.5,-98.7,-105.9,-107.4,-108.8,-115.7,-120.2,-121.0,-113.0,-102.9,-92.7],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-60.8,-34.0,-27.8,-33.2,-46.2,-61.2,-73.9,-61.8,-84.9,-68.9,-77.3,-63.5,-67.5,-70.6,-70.2,-69.8,-69.4,-69.0,-66.6,-63.7,-60.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[43.3,67.8,79.2,87.5,95.7,80.7,49.4,25.8,16.5,71.1,55.4,22.1,21.7,25.0,23.1,29.9,65.0,60.4,53.4,48.4,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,40.7,0.3,0.3,0.3,77.6,118.3,84.5,71.6,81.2,40.3,44.5,64.4,67.2,70.1,74.0,81.8,66.3,56.3,49.1,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,9.5,11.6,11.8,-15.7,-20.3,6.3,-53.0,3.4,26.5,97.8,104.5,101.9,100.5,102.0,105.6,108.8,102.6,50.7,16.6,-15.1],[-0.8,-0.1,9.9,-7.3,-17.5,8.1,78.4,51.4,55.7,43.3,78.1,67.4,60.2,57.0,57.6,61.1,67.9,71.6,53.7,24.2,-0.8],[9.2,-111.2,-150.7,-106.9,-43.1,-66.1,-31.6,-104.6,-45.3,-6.3,40.9,63.1,63.2,63.2,59.1,52.7,47.5,27.7,-9.0,-7.0,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.35,[-92.7,-100.6,-103.8,-85.2,-66.6,-105.1,-111.9,-97.1,-102.3,-117.7,-113.4,-80.7,-109.7,-113.9,-114.4,-113.5,-109.4,-105.2,-101.0,-96.8,-92.7],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-60.8,-67.2,-73.6,-81.0,-89.8,-74.9,-36.1,-65.5,-90.0,-49.8,-32.1,-41.7,-42.6,-42.9,-43.2,-45.1,-48.2,-51.3,-54.5,-57.6,-60.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[43.3,30.2,6.5,47.3,43.5,63.9,84.3,77.1,98.3,93.8,82.5,52.2,53.0,63.8,71.6,83.2,89.4,82.7,69.7,56.5,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,57.4,62.8,25.7,34.2,53.0,63.9,0.3,99.6,52.2,91.6,81.3,81.0,79.5,78.1,74.3,70.4,63.7,56.4,49.2,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,41.5,95.8,75.7,68.4,91.1,59.7,79.6,97.9,108.7,43.5,106.2,115.8,105.6,94.3,79.9,67.2,70.5,45.9,15.4,-15.1],[-0.8,48.3,50.6,18.0,6.8,-22.6,-36.3,10.0,15.7,-22.0,-25.3,36.5,26.7,28.0,22.5,4.8,-10.3,-6.5,-3.9,-2.4,-0.8],[9.2,32.9,66.8,14.5,-4.1,3.9,43.6,34.1,35.0,32.3,31.3,44.8,55.9,47.9,37.8,31.9,30.6,12.9,9.5,9.3,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.1,[-92.7,-30.8,-32.8,-33.0,-15.2,-21.0,-30.6,-5.1,-0.2,-0.4,-0.7,-0.9,-1.4,-6.2,-18.6,-30.9,-43.3,-55.6,-68.0,-80.3,-92.7],[0.0,-0.4,-4.7,-1.5,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.7,0.4,1.7,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-60.8,-46.7,-45.8,-44.9,-36.9,-60.4,-59.1,-42.7,-32.6,-30.8,-29.7,-28.7,-27.6,-26.5,-24.8,-22.7,-20.6,-23.4,-35.8,-48.3,-60.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.2,0.4,0.6,0.8,1.0,3.0,6.0,9.0,9.9,6.6,3.3,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.1,-0.1,-0.2,-0.2,-0.5,-0.9,-1.3,-1.5,-1.0,-0.5,0.0],[43.3,32.1,4.5,33.6,0.7,2.8,19.3,42.6,28.5,18.3,19.3,31.7,41.6,51.8,75.3,90.7,80.4,70.0,61.0,52.1,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,18.8,45.9,25.7,36.2,45.5,55.8,41.7,52.6,53.9,53.9,53.8,53.8,53.8,53.7,53.2,50.9,48.7,46.4,44.1,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,-6.2,46.0,-6.3,36.6,10.0,12.5,50.8,54.3,53.8,53.3,52.9,52.4,51.0,43.9,38.5,38.5,33.2,17.3,1.5,-15.1],[-0.8,5.7,60.2,5.8,61.1,6.3,0.0,0.0,-0.1,-0.1,-0.2,-0.3,-0.4,-0.8,-3.1,-4.9,-4.9,-4.9,-4.8,-4.6,-0.8],[9.2,-78.3,-28.2,-98.3,-40.6,-7.3,0.0,0.0,-0.4,-0.9,-1.4,-1.9,-2.3,-3.8,-11.2,-16.8,-16.8,-14.2,-6.3,1.5,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"REAPER_HEROBRINE":[[2.1,[-67.9,-42.3,-43.5,-39.3,-58.9,-93.5,-100.3,-59.7,-39.5,-42.7,-44.8,-45.5,-46.2,-47.8,-54.8,-61.8,-66.9,-67.1,-67.4,-67.7,-67.9],[0.3,0.1,0.0,0.0,0.0,0.0,0.0,0.1,0.7,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.2,0.2,0.3],[-3.5,-0.4,0.0,0.0,0.0,0.0,0.0,-0.1,-0.3,-0.1,-0.0,-0.0,-0.0,-0.0,-0.0,-0.1,-0.3,-1.1,-1.9,-2.7,-3.5],[-31.9,-49.4,-52.6,-55.9,-59.1,-61.7,-62.4,-83.5,-82.0,-82.5,-86.1,-85.3,-81.9,-72.2,-59.7,-48.6,-42.7,-40.0,-37.3,-34.6,-31.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[13.6,24.5,26.6,16.6,40.1,70.2,39.2,75.1,67.0,78.5,81.0,83.2,82.1,77.9,69.2,64.5,72.5,66.4,48.8,31.2,13.6],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.0,75.2,63.2,54.9,77.4,74.0,42.1,7.5,28.8,41.1,42.0,42.4,40.1,35.7,35.2,36.7,34.9,25.0,22.8,21.9,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,58.8,70.8,64.4,142.3,115.4,68.3,156.2,178.1,181.8,173.4,170.4,169.5,172.0,181.0,179.5,263.7,319.4,337.7,350.7,360.0],[0.0,19.5,13.5,26.1,38.1,1.5,9.4,48.9,43.7,34.1,31.1,28.5,27.2,29.2,44.4,56.2,39.2,31.9,26.2,14.5,0.0],[0.0,7.9,17.5,-2.2,62.1,133.2,89.5,145.2,165.2,175.8,173.1,173.8,175.4,180.6,193.8,199.5,257.8,297.1,321.9,342.4,360.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.65,[-67.9,-58.3,-52.7,-65.1,-56.5,-33.8,-10.8,-9.1,-8.7,-8.3,-7.9,-8.2,-14.8,-21.5,-28.1,-34.7,-41.4,-48.0,-54.6,-61.3,-67.9],[0.3,-1.9,-5.2,-14.3,-12.6,0.3,-0.8,-0.7,-0.5,-0.3,-0.1,0.0,0.1,0.1,0.1,0.2,0.2,0.2,0.2,0.3,0.3],[-3.5,-0.9,2.7,11.2,21.4,-1.6,0.1,0.1,0.1,0.1,0.1,0.0,-0.4,-0.7,-1.1,-1.5,-1.9,-2.3,-2.7,-3.1,-3.5],[-31.9,-22.3,-14.5,-14.5,-17.0,-35.4,-42.0,-41.6,-41.6,-41.6,-41.6,-41.5,-40.5,-39.4,-38.3,-37.3,-36.2,-35.1,-34.0,-33.0,-31.9],[0.0,0.0,0.0,0.0,-21.6,-37.3,5.1,7.4,7.5,7.5,7.6,7.5,6.7,5.9,5.0,4.2,3.4,2.5,1.7,0.8,0.0],[0.0,0.0,0.0,0.0,3.2,34.7,86.3,88.8,88.9,89.0,89.1,88.3,78.5,68.7,58.9,49.0,39.2,29.4,19.6,9.8,0.0],[13.6,60.0,72.9,28.2,18.6,39.6,60.6,61.4,60.8,60.2,59.7,58.7,53.7,48.7,43.7,38.6,33.6,28.6,23.6,18.6,13.6],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.0,54.2,85.2,106.3,108.5,94.3,80.1,78.8,78.4,78.0,77.5,76.6,70.4,64.2,58.0,51.8,45.7,39.5,33.3,27.1,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,11.6,20.5,17.7,29.5,53.8,76.4,77.7,77.7,77.7,77.7,76.2,60.0,42.3,21.2,3.2,-11.7,-16.0,-6.7,-2.8,0.0],[0.0,2.6,4.8,4.8,1.8,-8.7,4.6,5.1,4.7,4.4,4.1,4.7,15.2,24.6,30.7,31.2,30.7,27.1,20.3,10.5,0.0],[0.0,6.0,10.9,10.9,11.3,14.8,3.1,2.2,2.1,2.0,1.9,1.2,-6.2,-15.2,-28.8,-45.2,-60.9,-73.2,-46.9,-23.2,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.45,[-67.9,-70.5,-88.5,-86.5,-62.8,-13.2,-18.3,-21.6,-32.2,-59.1,-54.9,-9.1,-19.4,-17.4,-15.4,-19.5,-29.2,-38.9,-48.5,-58.2,-67.9],[0.3,31.6,46.0,52.8,60.7,42.3,2.2,-2.9,-4.1,-4.7,-5.6,-7.5,-3.9,-3.5,-3.1,-2.6,-2.0,-1.5,-0.9,-0.3,0.3],[-3.5,-75.1,-127.6,-131.2,-104.4,-31.6,-14.7,-14.2,-12.0,-6.6,1.3,4.4,0.9,0.8,0.6,0.1,-0.6,-1.3,-2.1,-2.8,-3.5],[-31.9,-24.6,-17.2,-7.3,-1.5,1.0,2.3,2.5,2.6,2.7,0.9,-4.7,-1.5,0.0,1.6,-12.7,-27.8,-31.3,-32.1,-32.0,-31.9],[0.0,-0.5,4.8,16.2,28.2,40.7,47.6,48.3,49.0,49.7,54.7,67.7,79.4,80.3,81.2,77.2,63.0,47.4,31.6,15.8,0.0],[0.0,-11.9,-15.3,-5.3,1.3,4.6,6.3,6.5,6.7,6.8,11.1,23.1,41.0,43.7,46.3,32.1,15.2,9.4,5.8,2.9,0.0],[13.6,33.7,44.1,40.8,50.5,64.5,53.8,50.5,45.5,38.1,34.0,36.0,37.4,36.9,36.5,34.2,30.0,25.9,21.8,17.7,13.6],[0.0,5.0,8.3,9.5,8.7,6.2,4.8,4.8,5.4,6.7,6.7,4.0,2.1,2.0,1.9,1.7,1.3,1.0,0.7,0.3,0.0],[0.0,0.7,1.4,1.3,2.9,5.8,7.3,7.4,6.9,5.5,3.9,1.9,0.4,0.2,-0.0,-0.1,-0.1,-0.1,-0.1,-0.0,0.0],[21.0,75.4,94.1,64.0,31.9,25.3,71.6,78.9,77.5,76.1,67.3,19.5,25.6,27.4,29.2,29.3,27.6,25.9,24.3,22.6,21.0],[0.0,0.8,1.1,1.6,2.1,3.2,4.6,5.0,5.2,5.4,6.9,8.1,4.0,3.0,1.9,1.3,1.0,0.8,0.5,0.3,0.0],[0.0,0.5,1.4,2.8,4.2,7.0,8.7,9.2,9.6,10.0,7.7,0.8,-2.7,-1.9,-1.1,-0.6,-0.5,-0.4,-0.3,-0.1,0.0],[0.0,-4.1,-5.8,-6.2,5.0,34.2,58.2,69.9,69.3,35.9,16.5,44.2,47.8,50.4,53.0,49.1,39.3,29.5,19.7,9.8,0.0],[0.0,8.1,9.8,7.6,6.0,4.2,2.4,2.0,1.3,0.2,-0.2,0.6,1.1,1.6,2.1,2.1,1.7,1.3,0.8,0.4,0.0],[0.0,-8.3,-10.9,-10.0,-7.7,-4.1,-3.1,-6.5,-8.4,-4.5,-0.6,-0.8,-1.0,-1.3,-1.5,-1.5,-1.2,-0.9,-0.6,-0.3,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[3.2,[-67.9,-54.4,-46.8,-46.9,-47.0,-38.0,-14.1,-24.3,-29.8,-30.4,-26.1,-20.8,-30.2,-50.9,-53.3,-55.7,-58.2,-60.6,-63.0,-65.5,-67.9],[0.3,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.2,0.2,0.2,0.3],[-3.5,-1.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.2,-0.7,-1.2,-1.6,-2.1,-2.6,-3.1,-3.5],[-31.9,-72.8,-70.2,-53.5,-63.4,-56.4,-74.2,-71.5,-77.2,-82.8,-88.4,-91.2,-89.2,-80.4,-62.4,-44.6,-35.6,-33.7,-39.0,-36.0,-31.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,-0.2,-0.3,-0.2,-0.1,-0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[13.6,64.4,59.9,105.8,133.5,74.8,77.9,74.2,72.5,70.9,54.0,39.4,56.0,36.4,54.2,47.9,10.9,15.7,27.6,21.5,13.6],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.0,37.2,55.2,0.3,37.4,61.3,64.8,70.2,69.3,71.7,83.8,88.1,54.8,2.4,32.4,49.0,38.0,31.8,25.6,23.0,21.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,-23.1,-65.8,-120.4,-150.0,-157.8,-120.7,-124.7,-126.3,-122.4,-62.2,-134.6,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0],[0.0,110.7,136.5,165.4,181.1,187.5,185.6,136.6,131.8,126.4,123.9,147.0,180.0,180.0,180.0,180.0,180.0,180.0,180.0,180.0,180.0],[0.0,-23.6,-68.4,-161.0,-170.3,-171.7,-213.3,-209.4,-209.7,-201.4,-133.8,-172.1,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0,-180.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.0,[-67.9,-53.7,-39.4,-33.4,-35.5,-37.6,-39.8,-41.9,-69.2,-34.7,-6.9,-6.5,-6.0,-10.3,-19.3,-28.3,-37.3,-44.9,-52.6,-60.3,-67.9],[0.3,0.2,0.1,0.1,0.1,0.1,0.0,0.0,-0.1,-0.0,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.2,0.2,0.2,0.3],[-3.5,-2.0,-0.4,0.3,0.2,0.1,-0.0,-0.1,0.5,0.3,0.1,0.1,0.1,0.0,0.0,-0.0,-0.1,-0.9,-1.8,-2.7,-3.5],[-31.9,-35.8,-39.6,-41.7,-41.9,-41.1,-39.1,-37.2,-31.4,-25.7,-22.8,-22.7,-22.7,-22.7,-22.6,-19.7,-13.8,-18.3,-22.9,-27.4,-31.9],[0.0,3.2,6.5,4.8,-1.8,-7.9,-13.7,-19.5,-24.7,-29.9,-32.5,-32.5,-32.5,-32.5,-32.6,-26.0,-12.9,-9.6,-6.4,-3.2,0.0],[0.0,35.9,71.9,85.3,76.2,67.2,58.2,49.3,36.6,23.8,17.4,17.3,17.2,17.2,17.1,14.4,8.9,6.7,4.5,2.2,0.0],[13.6,8.0,2.4,-0.3,-0.1,0.1,0.3,0.5,0.5,0.6,0.6,0.6,0.7,1.5,3.3,5.0,6.7,8.4,10.1,11.8,13.6],[0.0,-3.0,-5.9,-6.6,-4.9,-3.3,-1.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.1,0.2,0.3,0.2,0.1,0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[21.0,37.6,54.1,73.8,75.9,57.3,65.7,74.0,0.3,30.3,82.6,82.3,82.0,77.8,69.7,61.6,53.4,45.3,37.2,29.1,21.0],[0.0,-4.2,-8.3,-8.7,-4.7,-0.2,3.9,8.1,7.5,1.3,-6.6,-6.6,-6.6,-6.1,-5.2,-4.4,-3.5,-2.6,-1.7,-0.9,0.0],[0.0,8.3,16.6,12.5,4.9,5.9,3.7,1.5,-0.2,3.9,5.8,5.8,5.8,5.4,4.6,3.9,3.1,2.3,1.5,0.8,0.0],[0.0,21.9,43.8,43.2,35.0,26.8,23.6,20.4,32.1,58.1,70.8,70.0,69.3,64.8,56.7,26.9,-15.2,1.6,8.4,6.1,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.2,-0.1,0.4,1.3,2.1,14.4,38.1,56.3,54.4,43.7,29.3,14.3,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.5,0.2,-0.2,-0.7,-1.1,-9.6,-26.0,-62.5,-108.2,-72.5,-45.0,-22.0,0.0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"SLEDGEHAMMER_HEROBRINE":[[2.1,[-51.0,-46.2,-41.5,-47.7,-60.8,-61.0,-45.9,-32.3,-30.0,-29.4,-30.5,-31.8,-34.7,-38.8,-43.3,-49.7,-56.1,-59.4,-56.6,-53.8,-51.0],[-18.8,2.1,22.9,31.9,33.7,33.4,30.3,25.6,24.4,23.7,20.9,17.9,15.1,12.3,9.7,7.4,5.1,1.4,-5.4,-12.1,-18.8],[-16.6,-20.7,-24.8,-26.5,-26.7,-25.9,-23.6,-21.9,-21.5,-21.4,-20.7,-20.1,-19.3,-18.4,-17.4,-15.9,-14.4,-13.7,-14.7,-15.7,-16.6],[-60.8,-83.3,-105.7,-117.9,-117.6,-117.3,-117.1,-116.8,-116.5,-116.3,-116.0,-115.6,-111.9,-108.3,-104.2,-98.2,-92.2,-85.4,-77.2,-69.0,-60.8],[0.0,0.0,0.0,0.0,0.1,0.3,0.4,0.5,0.6,0.8,0.9,1.0,2.2,3.3,4.2,4.4,4.5,4.1,2.7,1.4,0.0],[0.0,0.0,0.0,0.0,0.4,0.7,1.0,1.3,1.6,2.0,2.3,2.8,7.1,11.3,16.1,23.1,30.2,31.3,20.9,10.4,0.0],[43.3,66.2,89.0,89.5,65.7,58.7,62.9,52.7,50.6,49.9,54.8,59.9,65.1,70.3,74.8,77.1,79.3,77.0,65.8,54.6,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,46.8,51.7,47.0,42.6,46.5,79.4,89.7,91.4,92.1,92.8,93.5,93.5,93.0,92.4,91.9,91.3,86.0,71.3,56.6,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,-8.8,-2.4,1.1,2.8,8.2,35.3,57.8,60.6,60.5,60.4,60.2,56.8,53.5,50.2,45.7,40.7,32.2,16.4,0.6,-15.1],[-0.8,-0.5,-0.2,-0.1,-0.0,0.0,0.0,0.0,-0.1,-0.1,-0.2,-0.2,-0.4,-0.6,-0.8,-0.8,-0.6,-0.5,-0.6,-0.7,-0.8],[9.2,5.6,1.9,0.4,0.2,0.0,0.0,0.0,0.2,0.4,0.7,1.0,2.5,4.0,5.5,7.6,9.8,11.1,10.5,9.8,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.65,[-58.7,-49.6,-47.7,-47.7,-47.8,-47.8,-47.8,-47.8,-49.3,-51.4,-53.5,-55.6,-57.7,-61.8,-66.2,-70.6,-75.0,-79.4,-83.9,-88.3,-92.7],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.0,-0.0,-0.0,-0.0,0.0],[0.0,0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.2,-0.5,-0.7,-1.0,-1.2,-1.1,-1.0,-0.8,-0.6,-0.5,-0.3,-0.2,0.0],[-117.9,-117.9,-117.9,-117.9,-117.8,-117.8,-117.8,-117.8,-116.5,-114.7,-112.4,-108.8,-105.3,-99.9,-94.3,-88.7,-83.1,-77.6,-72.0,-66.4,-60.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.6,1.4,2.2,3.0,3.9,3.6,3.1,2.6,2.1,1.5,1.0,0.5,0.0],[0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,1.6,3.7,6.4,10.2,14.0,12.8,11.0,9.2,7.3,5.5,3.7,1.8,0.0],[0.0,0.6,50.4,91.6,96.3,96.2,96.1,96.1,96.0,95.9,94.6,93.2,91.7,86.2,80.1,73.9,67.8,61.7,55.6,49.5,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[82.0,65.3,59.7,65.5,59.8,54.5,54.4,54.4,58.5,64.3,67.7,71.0,74.2,70.9,66.8,62.6,58.5,54.3,50.2,46.0,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[35.5,35.7,35.9,36.1,43.8,61.4,62.4,63.3,62.6,61.3,60.0,58.7,57.4,49.2,40.0,30.8,21.6,12.4,3.2,-6.0,-15.1],[0.0,0.0,0.0,0.0,0.0,-0.0,-0.0,-0.0,-0.1,-0.3,-0.5,-0.7,-0.8,-0.8,-0.8,-0.8,-0.8,-0.8,-0.8,-0.8,-0.8],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,1.1,2.5,3.9,5.3,6.7,7.1,7.4,7.7,8.0,8.3,8.6,8.9,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[2.3,[-51.0,-46.8,-42.6,-40.0,-40.0,-40.0,-40.0,-41.3,-73.6,-105.5,-107.6,-107.6,-107.6,-107.6,-107.6,-107.6,-107.6,-104.1,-100.3,-96.5,-92.7],[-18.8,-11.6,-4.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-16.6,-10.3,-3.9,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-60.8,-39.9,-18.9,-6.2,-6.2,-6.2,-6.3,-6.3,-6.3,-6.3,-6.2,-6.2,-6.2,-6.2,-6.2,-6.2,-6.3,-18.3,-32.9,-47.9,-60.8],[0.0,1.4,0.9,0.0,-0.0,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,-0.1,6.7,10.4,7.9,0.0],[0.0,5.8,11.6,20.4,43.5,75.3,95.3,100.9,100.9,100.9,76.0,65.8,69.8,73.9,77.9,81.9,86.0,66.6,44.1,21.4,0.0],[43.3,46.4,49.5,58.2,80.8,100.3,109.4,130.5,140.0,82.4,65.6,62.0,62.4,62.8,63.3,63.7,64.1,59.3,54.0,48.7,43.3],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,69.9,97.8,116.5,120.7,124.8,122.3,123.8,45.7,69.1,120.8,131.5,130.8,130.1,129.5,128.8,128.1,108.0,85.9,63.9,41.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-15.1,-3.6,7.9,15.0,15.0,15.0,15.0,15.0,15.0,15.0,22.2,25.8,25.8,25.8,25.8,25.8,25.8,16.3,5.8,-4.7,-15.1],[-0.8,-0.1,0.6,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.1,1.1,1.1,1.1,1.1,1.1,1.1,0.7,0.2,-0.3,-0.8],[9.2,4.8,0.5,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,-2.1,0.5,3.4,6.3,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.75,[-51.0,-51.1,-79.4,-180.2,-187.7,-190.0,-184.6,-134.0,-100.1,-98.7,-98.8,-98.9,-91.0,-77.7,-65.1,-64.5,-68.6,-73.6,-80.0,-86.3,-92.7],[-18.8,24.8,65.2,63.9,51.2,42.1,41.9,51.6,21.5,7.6,5.2,2.7,5.0,13.0,24.0,23.0,17.2,12.1,8.1,4.0,0.0],[-16.6,-29.4,-66.0,-172.4,-176.3,-173.2,-158.4,-86.3,-27.9,-15.5,-13.4,-11.3,-18.2,-31.5,-44.1,-42.3,-34.8,-26.7,-17.8,-8.9,0.0],[-60.8,-40.6,-20.5,-3.4,-4.2,-4.9,-5.5,-5.6,-5.7,-5.7,-5.8,-5.9,-10.4,-18.3,-25.0,-31.5,-37.7,-43.4,-49.2,-55.0,-60.8],[0.0,0.0,0.0,2.4,19.2,36.0,48.1,48.5,49.0,49.4,49.8,50.2,47.3,41.8,35.8,29.7,23.7,17.8,11.8,5.9,0.0],[0.0,0.0,0.0,0.0,0.1,0.2,0.2,0.2,0.2,0.1,0.1,0.1,-1.6,-4.6,-5.7,-6.6,-6.1,-4.6,-3.0,-1.5,0.0],[43.3,39.6,35.9,34.8,49.2,63.6,80.4,74.2,60.4,69.6,72.1,74.6,61.9,47.8,47.2,46.6,45.9,45.3,44.6,44.0,43.3],[0.0,-5.8,-11.5,-16.5,-16.8,-17.0,-15.2,-5.9,-0.6,-0.0,-0.0,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.2,0.4,0.5,0.4,0.2,0.2,1.4,0.3,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[41.9,50.1,58.4,63.9,48.4,29.7,20.4,42.5,67.7,77.3,79.3,81.2,69.5,56.1,54.0,52.0,50.0,48.0,45.9,43.9,41.9],[0.0,0.0,0.0,0.1,0.7,1.5,1.9,1.9,2.0,2.6,2.8,2.9,2.2,1.4,1.2,1.0,0.8,0.6,0.4,0.2,0.0],[0.0,0.0,0.0,-0.0,-0.3,-0.7,-0.9,-1.0,-1.1,-1.3,-1.3,-1.4,-1.1,-0.8,-0.7,-0.6,-0.5,-0.3,-0.2,-0.1,0.0],[-15.1,-9.2,-3.2,5.2,27.7,50.3,56.0,23.1,12.5,6.2,5.8,5.3,6.8,9.8,12.7,15.7,13.0,5.9,-1.1,-8.1,-15.1],[-0.8,0.6,2.1,3.3,2.9,2.5,2.1,1.7,1.7,1.7,1.7,1.7,1.9,2.2,2.4,2.7,2.3,1.5,0.7,-0.0,-0.8],[9.2,2.8,-3.6,-8.4,-3.7,0.9,4.4,4.9,4.8,4.8,4.8,4.8,5.8,7.7,9.5,11.3,11.8,11.1,10.5,9.8,9.2],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.6,[29.7,-31.2,-98.2,-136.1,-118.6,-83.2,-35.8,-40.2,-40.6,-36.7,-32.9,-29.0,-25.9,-31.1,-39.4,-47.8,-56.1,-64.5,-72.8,-81.2,-89.6],[70.6,82.9,75.2,60.1,58.0,55.3,7.3,-0.8,-0.5,-1.7,-2.9,-4.1,-5.1,-4.5,-3.6,-2.6,-1.7,-1.5,-1.5,-1.5,-1.5],[97.6,17.0,-67.5,-119.3,-124.8,-43.3,-1.8,18.3,18.4,16.2,14.0,11.7,9.6,8.0,6.4,4.8,3.2,1.5,-0.3,-2.2,-4.0],[-6.0,-6.0,79.4,149.1,159.9,169.2,163.7,162.4,162.4,162.3,162.3,162.3,162.5,164.4,166.2,168.0,171.8,175.6,182.0,193.0,219.3],[31.4,63.6,80.7,69.5,67.8,94.9,127.6,136.1,136.5,136.9,137.3,137.7,137.4,132.4,127.4,122.4,116.9,111.4,106.0,100.9,96.7],[-0.1,21.2,123.4,177.7,181.4,190.9,185.6,184.2,184.2,184.2,184.2,184.2,184.3,184.6,185.0,185.3,187.7,190.0,194.9,204.5,229.3],[67.6,29.9,2.9,46.8,78.5,46.6,68.0,86.6,84.8,83.1,81.3,79.6,77.1,69.8,52.0,32.6,13.3,34.0,68.0,58.9,29.9],[-0.1,2.3,1.6,-0.4,-3.2,-6.0,-9.8,-13.0,-12.7,-12.4,-12.1,-11.8,-11.3,-9.3,-7.0,-4.7,-2.3,-1.4,-0.9,-0.4,0.0],[0.1,-2.6,-1.8,-3.9,-3.5,0.7,5.6,9.9,9.8,9.8,9.8,9.7,9.6,9.0,6.4,3.5,0.6,-0.1,-0.2,-0.0,0.0],[24.2,63.2,56.3,24.4,8.9,26.8,51.6,66.9,65.4,64.0,62.6,61.2,61.2,77.8,82.1,69.6,57.2,49.4,43.2,37.0,30.8],[-19.4,-18.9,-18.4,-18.3,-17.7,-19.5,-18.9,-20.7,-20.3,-19.9,-19.6,-19.2,-19.1,-21.9,-20.7,-15.4,-10.1,-7.0,-4.7,-2.3,0.0],[5.7,5.5,4.3,3.4,6.3,16.7,18.1,19.5,19.3,19.1,18.9,18.7,18.6,18.5,17.0,13.9,10.9,8.1,5.4,2.7,0.0],[84.8,71.3,57.8,48.4,45.8,74.0,70.1,61.9,61.5,61.0,60.6,60.2,59.2,54.0,48.8,43.6,38.4,32.9,27.3,21.7,16.1],[2.6,2.6,2.6,12.7,3.1,-14.2,-0.4,2.2,2.3,2.4,2.4,2.5,2.6,2.3,2.0,1.8,1.5,1.7,2.2,2.6,3.1],[5.2,5.2,5.2,-1.9,4.9,3.9,8.3,5.9,5.8,5.6,5.5,5.3,5.4,7.2,9.0,10.8,12.5,14.4,16.3,18.2,20.1],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]],"AEGIS_HEROBRINE":[[1.65,[-64.7,-69.8,-77.3,-77.2,-77.2,-77.2,-77.2,-77.2,-77.2,-77.2,-77.2,-77.1,-77.0,-76.3,-73.9,-71.6,-69.5,-68.3,-67.1,-65.9,-64.7],[-15.0,3.6,1.4,-5.4,-5.5,-5.6,-5.7,-5.8,-5.9,-6.0,-6.1,-6.1,-5.3,-4.9,-5.3,-5.6,-6.5,-8.6,-10.7,-12.9,-15.0],[39.0,-37.5,-72.0,-74.2,-74.0,-73.8,-73.6,-73.4,-73.3,-73.1,-72.9,-72.2,-66.0,-57.8,-44.2,-30.6,-16.9,-2.9,11.1,25.1,39.0],[-30.0,-57.3,-50.5,-31.7,-31.3,-30.9,-30.5,-30.0,-29.6,-29.2,-28.8,-28.2,-26.1,-24.0,-21.9,-19.8,-17.7,-15.9,-20.6,-25.3,-30.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.1,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1],[15.0,30.7,61.7,93.2,99.9,100.1,96.2,93.6,93.2,92.9,92.5,91.9,88.7,80.3,70.9,56.6,42.2,27.9,18.7,16.1,15.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[9.9,71.1,73.8,38.5,33.8,31.1,37.3,41.8,42.8,43.7,44.7,45.6,46.6,44.3,41.4,34.9,28.4,21.9,16.7,13.3,9.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-49.9,-3.7,-4.1,-4.1,-4.1,-4.1,-4.1,-4.0,-4.1,-4.2,-4.3,-4.4,-4.4,-4.5,-4.6,-4.7,-4.8,-6.6,-9.3,-14.0,-49.9],[87.4,25.8,0.1,0.5,1.0,1.5,2.0,2.5,7.6,14.3,21.0,27.7,34.5,41.2,47.9,54.6,61.4,68.0,74.7,81.4,87.4],[-51.8,-1.5,0.5,0.4,0.4,0.4,0.3,0.3,-0.2,-0.8,-1.4,-2.0,-2.6,-3.2,-3.9,-4.5,-5.1,-7.3,-10.4,-15.6,-51.8],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.15,[-64.7,-73.6,-77.3,-77.6,-77.3,-76.9,-76.7,-94.2,-88.1,-81.4,-77.3,-76.5,-72.4,-66.8,-59.4,-53.1,-50.5,-50.3,-52.8,-58.2,-64.7],[-15.0,-5.8,-4.0,10.8,43.0,57.1,59.8,12.6,17.9,36.0,50.2,59.4,62.1,61.8,53.4,43.8,31.5,19.2,6.9,-4.3,-15.0],[39.0,-51.6,-74.5,-73.7,-71.5,-70.4,-70.0,-87.4,-85.1,-80.1,-75.4,-71.2,-62.2,-51.1,-35.7,-20.6,-7.6,4.3,15.2,26.9,39.0],[-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[15.0,10.2,30.0,53.8,55.7,57.7,59.7,67.7,74.5,72.5,68.5,61.6,54.8,48.0,41.1,34.9,30.9,26.9,22.9,19.0,15.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[9.9,75.7,89.1,68.2,22.0,2.3,0.2,29.9,79.1,83.1,83.3,83.6,81.2,77.6,68.1,58.4,48.7,39.0,29.3,19.6,9.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-49.9,25.8,47.7,67.2,60.9,59.2,84.3,74.3,72.1,56.4,25.4,1.9,-3.8,-4.1,-4.5,-4.9,-5.2,-5.6,-6.0,-9.9,-49.9],[87.4,7.1,-23.6,-26.1,-8.4,16.4,7.4,-0.5,0.7,0.6,0.1,-0.1,7.0,17.1,27.2,37.3,47.4,57.6,67.7,77.9,87.4],[-51.8,-5.9,-42.8,-80.0,-98.9,-83.7,-12.9,5.7,-0.5,-1.4,-0.5,0.3,-0.3,-1.3,-2.4,-3.5,-4.5,-5.6,-6.7,-11.2,-51.8],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.15,[-64.7,-68.6,-71.6,-71.6,-71.6,-71.6,-58.7,-42.2,-29.3,-33.4,-37.5,-41.5,-45.6,-49.7,-54.9,-60.1,-65.4,-67.6,-66.6,-65.6,-64.7],[-15.0,-6.4,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,-2.1,-6.4,-10.7,-15.0],[39.0,16.6,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,5.4,16.6,27.8,39.0],[-30.0,-32.3,-34.0,-34.0,-34.0,-34.0,-20.5,-4.8,-19.0,-20.3,-20.1,-20.0,-19.8,-18.7,-17.5,-16.2,-14.9,-16.4,-21.0,-25.5,-30.0],[0.0,-34.4,-59.8,-59.8,-59.8,-59.8,-52.0,-41.7,-28.7,-21.3,-18.4,-15.5,-12.6,-10.0,-7.6,-5.1,-2.6,-1.2,-0.8,-0.4,0.0],[0.1,0.4,0.7,0.7,0.7,0.7,-1.9,-5.1,-6.1,-6.1,-5.6,-5.1,-4.5,-3.7,-2.8,-1.9,-1.0,-0.5,-0.3,-0.1,0.1],[15.0,17.4,20.5,25.5,19.5,3.5,0.0,0.0,0.0,0.0,0.0,14.0,38.8,44.3,45.3,39.1,27.9,21.1,19.0,17.0,15.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[9.9,76.5,125.3,123.7,123.7,125.1,126.6,121.0,109.0,98.7,92.2,83.8,73.9,68.4,63.1,50.3,37.6,28.1,22.0,16.0,9.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-49.9,-89.4,-120.7,-120.7,-120.7,-120.7,-128.9,-139.4,-144.0,-113.4,-70.8,-52.1,-46.0,-39.9,-31.0,-22.0,-13.0,-8.2,-7.9,-7.6,-49.9],[87.4,31.8,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,-0.0,0.0,0.1,0.1,0.1,0.0,0.0,-0.0,12.1,37.5,62.8,87.4],[-51.8,-30.5,0.3,0.3,0.3,0.3,0.3,0.3,0.3,0.2,0.2,0.2,0.2,0.3,0.3,0.4,0.4,-1.0,-4.0,-7.0,-51.8],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[1.85,[-64.7,-56.4,-78.3,-83.1,-85.2,-85.7,-57.2,-51.6,-28.9,-6.2,-41.4,-44.7,-44.7,-44.6,-44.6,-44.6,-44.5,-45.9,-42.1,-48.1,-64.7],[-15.0,49.3,59.8,45.5,-14.6,8.7,75.8,77.2,79.7,82.0,79.2,78.5,78.4,78.2,78.0,77.9,73.2,63.7,39.7,10.3,-15.0],[39.0,-35.0,-71.8,-77.9,-90.1,-85.1,-49.1,-43.3,-21.5,-0.1,-33.4,-36.3,-36.2,-36.1,-36.0,-35.8,-33.1,-28.9,-7.1,14.6,39.0],[-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0,-30.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1,0.1],[15.0,61.0,65.4,56.6,34.1,93.8,109.9,109.0,108.2,103.8,108.6,109.4,108.8,108.1,107.5,104.9,99.7,81.2,59.1,37.0,15.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[9.9,84.2,104.8,115.4,100.0,42.5,23.9,22.9,48.4,71.2,48.1,40.0,59.2,61.3,63.4,63.3,63.1,62.8,49.0,29.5,9.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-49.9,-106.3,-93.8,-92.4,-95.4,-111.3,-86.2,-87.2,-88.1,-88.7,-88.4,-88.1,-87.9,-87.6,-87.4,-85.1,-80.0,-74.8,-68.1,-55.6,-85.5],[87.4,-8.7,-30.2,-21.1,0.6,10.2,8.2,7.3,6.3,5.7,5.7,5.7,5.6,5.6,5.6,8.5,15.8,23.2,29.1,29.0,36.8],[-51.8,-151.4,-162.5,-157.4,-144.8,-72.6,8.3,6.4,4.5,3.1,2.8,2.5,2.2,1.9,1.6,-2.3,-11.3,-20.4,-28.2,-32.9,-82.5],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]],[4.0,[-64.7,-24.7,-19.9,-3.3,-3.1,-3.0,-2.9,-37.0,-37.5,-38.0,-38.4,-38.9,-41.3,-44.4,-47.5,-50.6,-53.5,-56.3,-59.1,-61.9,-64.7],[-15.0,-11.4,-11.2,-6.2,-6.2,-6.1,-6.0,-22.8,-21.7,-20.7,-19.7,-18.7,-18.9,-19.4,-20.0,-20.6,-20.2,-18.9,-17.6,-16.3,-15.0],[39.0,-14.9,-43.2,-58.0,-58.0,-58.1,-58.2,-39.9,-38.7,-37.5,-36.2,-35.0,-28.3,-19.8,-11.3,-2.8,5.7,14.0,22.3,30.7,39.0],[-30.0,-25.8,-34.4,-42.0,-37.5,-30.2,-24.7,-22.8,-22.8,-22.8,-22.7,-22.7,-23.3,-24.2,-25.0,-25.8,-26.7,-27.5,-28.3,-29.2,-30.0],[0.0,-0.1,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.1,-0.0,-0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.1,0.1,0.1,0.1,0.1,0.1],[15.0,62.6,64.0,68.4,87.4,33.4,1.5,100.0,107.1,109.0,110.3,109.6,106.4,100.7,95.0,83.3,69.6,56.0,42.3,28.6,15.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[9.9,47.6,67.2,86.3,82.1,39.1,16.3,91.3,97.1,98.0,98.9,99.8,95.3,90.9,86.5,81.6,75.3,69.0,58.3,34.1,9.9],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],[-49.9,22.7,63.5,92.0,87.2,97.3,97.3,91.0,90.9,90.7,90.6,90.4,82.4,73.9,63.6,53.4,43.1,33.7,26.7,18.0,-49.9],[87.4,17.7,-0.1,-2.8,3.6,-23.1,-23.1,-1.5,-1.1,-0.7,-0.4,0.0,-0.0,-0.1,-0.1,-0.1,-0.1,6.7,33.9,61.3,87.4],[-51.8,1.2,0.1,-2.1,15.7,-18.1,-18.1,-1.0,-0.8,-0.5,-0.3,0.0,0.0,0.1,0.1,0.2,0.2,1.5,6.3,7.8,-51.8],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]]]};
    var AV_NPCS = {
      swordsman: { cn: '剑士 Herobrine', style: 'SWORDSMAN_HEROBRINE', weapon: 'annoyingvillagers_hv_demoniac_voltage_reaver', hp: 140, atk: 9, speed: 0.27 },
      aegis:     { cn: '神盾 Herobrine', style: 'AEGIS_HEROBRINE', weapon: 'annoyingvillagers_hv_ender_aegis', hp: 180, atk: 8, speed: 0.24 },
      glaive:    { cn: '长戟 Herobrine', style: 'GLAIVE_HEROBRINE', weapon: 'annoyingvillagers_hv_ender_glaive', hp: 150, atk: 9, speed: 0.27 },
      reaper:    { cn: '死神 Herobrine', style: 'REAPER_HEROBRINE', weapon: 'annoyingvillagers_hv_ender_slayer_scythe', hp: 200, atk: 12, speed: 0.25 },
      sledge:    { cn: '重锤 Herobrine', style: 'SLEDGEHAMMER_HEROBRINE', weapon: 'annoyingvillagers_hv_obsidian_sledgehammer', hp: 220, atk: 14, speed: 0.22 },
      null:      { cn: 'Null 战士', style: 'NULL_HEROBRINE', weapon: 'annoyingvillagers_hv_null_weapon', hp: 160, atk: 10, speed: 0.26 },
      herobrine: { cn: 'Herobrine', style: 'SWORDSMAN_HEROBRINE', weapon: 'annoyingvillagers_hv_demoniac_voltage_reaver', hp: 420, atk: 15, speed: 0.28 },
      shadow:    { cn: '暗影 Herobrine', style: 'REAPER_HEROBRINE', weapon: 'annoyingvillagers_hv_shadow_obsidian_sword', hp: 340, atk: 13, speed: 0.28 },
      clone:     { cn: 'Herobrine 分身', style: 'NULL_HEROBRINE', weapon: 'annoyingvillagers_hv_null_sword', hp: 160, atk: 10, speed: 0.3 },
      infected:  { cn: '被感染的村民', style: 'SWORD', weapon: 'annoyingvillagers_av_diamond_longsword', hp: 80, atk: 6, speed: 0.28 },
      elite:     { cn: '精英 Herobrine', style: 'SWORDSMAN_HEROBRINE', weapon: 'annoyingvillagers_hv_demoniac_voltage_reaver', hp: 520, atk: 16, speed: 0.29, ability: 'swordsman' },
      armored:   { cn: '重甲 Herobrine', style: 'AEGIS_HEROBRINE', weapon: 'annoyingvillagers_hv_ender_aegis', hp: 420, atk: 14, speed: 0.23, skin: 'herobrine', ability: 'aegis' },
      greg:      { cn: 'Herobrine Greg', style: 'NULL_HEROBRINE', weapon: 'annoyingvillagers_hv_null_weapon', hp: 300, atk: 12, speed: 0.27, ability: 'sledge' },
      transporter: { cn: '传送者 Herobrine', style: 'GLAIVE_HEROBRINE', weapon: 'annoyingvillagers_hv_ender_glaive', hp: 320, atk: 12, speed: 0.28, ability: 'glaive' },
      herobrine7: { cn: 'Herobrine 7', style: 'REAPER_HEROBRINE', weapon: 'annoyingvillagers_hv_shadow_obsidian_sword', hp: 480, atk: 17, speed: 0.29, skin: 'herobrine', ability: 'reaper' },
      colossus:  { cn: '容器巨像', style: 'SLEDGEHAMMER_HEROBRINE', weapon: 'annoyingvillagers_hv_obsidian_sledgehammer', hp: 800, atk: 20, speed: 0.2, skin: 'herobrine', scale: 1.8, ability: 'sledge' },
      watcher:   { cn: '观察者', style: 'REAPER_HEROBRINE', weapon: 'annoyingvillagers_hv_ender_slayer_scythe', hp: 260, atk: 11, speed: 0.27, skin: 'shadow', scale: 1.12, ability: 'shadow' },
      warden:    { cn: '深渊守卫', style: 'NULL_HEROBRINE', weapon: 'annoyingvillagers_hv_warden_axe', hp: 500, atk: 18, speed: 0.24, skin: 'shadow', scale: 1.35, ability: 'sledge' }
    };
    var AV_NPC_DROPS = { swordsman: ['hv_demoniac_voltage_reaver', 'av_diamond_knight_sword'], aegis: ['hv_ender_aegis', 'av_jessica_the_dark_shield'], glaive: ['hv_ender_glaive', 'av_golden_moon_blade'], reaper: ['hv_ender_slayer_scythe', 'av_diamond_moon_blade'], sledge: ['hv_obsidian_sledgehammer', 'hv_demoniac_voltage_reaver_hilt'], null: ['hv_null_weapon', 'hv_null_sword', 'hv_null_axe', 'hv_null_pickaxe', 'hv_null_shovel', 'hv_null_hoe'], herobrine: ['hv_demoniac_voltage_reaver', 'hv_herobrine_ender_eye', 'hv_obsidian_weapon', 'hv_herobrine_cape', 'hv_enchanted_ender_pearl', 'hv_elite_obsidian', 'hv_elite_obsidian_long', 'hv_elite_obsidian_big', 'hv_elite_obsidian_body'], shadow: ['hv_shadow_obsidian_sword', 'hv_shadow_obsidian_weapon', 'hv_shadow_obsidian_pillar'], clone: ['hv_null_sword', 'av_diamond_armblade'], infected: ['av_diamond_longsword'], elite: ['hv_demoniac_voltage_reaver', 'hv_herobrine_ender_eye', 'hv_bedrock_weapon', 'av_red_diamond_sword'], armored: ['hv_ender_aegis', 'hv_herobrine_obsidian_diamond_chestplate', 'hv_herobrine_obsidian_diamond_helmet'], greg: ['hv_null_weapon'], transporter: ['hv_ender_glaive', 'hv_transporter_fragment'], herobrine7: ['hv_shadow_obsidian_sword', 'hv_shadow_obsidian_weapon'], colossus: ['hv_obsidian_sledgehammer', 'hv_obsidian_weapon'], watcher: ['hv_ender_slayer_scythe', 'hv_shadow_obsidian_pillar'], warden: ['hv_warden_axe', 'hv_elite_obsidian'] };
    var AvNpc = null;
    var AV_SKINS = {};
    function avLoadSkin(id) {
      if (AV_SKINS[id]) return AV_SKINS[id];
      var im = new Image(); im.src = api.assetUrl('skins/' + id + '.png');
      return (AV_SKINS[id] = { img: im, key: 'av_npc_skin_' + id });
    }
    function avSkinTex(r, id) {
      var s = AV_SKINS[id] || avLoadSkin(id);
      if (!s || !s.img.complete || !s.img.naturalWidth || !r || !r.entityTex || !r.tex2D) return 'steve';
      try { if (!r.entityTex[s.key]) r.entityTex[s.key] = r.tex2D(s.img, false); return r.entityTex[s.key] ? s.key : 'steve'; } catch (e) { return 'steve'; }
    }
    function initNpcSystem() {
      if (typeof Mob === 'undefined' || typeof MOB_TYPES === 'undefined' || !MOB_TYPES) return;
      if (!MOB_TYPES.av_npc) MOB_TYPES.av_npc = { cn: 'Herobrine 战士', hp: 140, w: 0.6, h: 1.95, speed: 0.26, model: 'steve', hostile: true, attack: 9, drops: [], scale: 0.9375 };
      if (typeof MOB_TYPES.av_npc_villager === 'undefined') MOB_TYPES.av_npc_villager = { cn: '战斗村民', hp: 60, w: 0.6, h: 1.95, speed: 0.28, model: 'steve', hostile: true, attack: 5, drops: [], scale: 0.9375 };
      // Herobrine 本体 15 种能力（对照 Java HerobrineEntity.performAbility 的 0~14 顺序）
      function avObsidianAt(g, x, y, z) { try { return avPlaceObsidian(g, x, y, z); } catch (e) { return false; } }
      function avGodAbility(g, self, ab, target) {
        var p = target.pos, px = p[0], py = p[1], pz = p[2];
        var C = COL.crimson || [255, 70, 90], V = COL.violet || [190, 120, 255], K = COL.dark || [20, 20, 26];
        var hurtP = function (d, k) { try { target.hurt(d, { type: 'mob', attacker: self, knockFrom: k ? self.pos : undefined }); } catch (e) { } };
        var col = function (x, y, z) { return g.world ? false : false; };
        switch (ab) {
          case 0: { // 黑曜石立方困住目标
            for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++) for (var dy = 0; dy <= 2; dy++) if (!(dx === 0 && dz === 0 && dy < 2)) avObsidianAt(g, px + dx, py + dy, pz + dz);
            burst(g, px, py + 1, pz, C, 24, 0.3, 'poof'); vfx({ type: 'flash', col: C, dur: 400, a: 0.35 }); sndAv('ground_slam1.ogg', 0.8); break; }
          case 1: { // 陨石雨：真实下落的火球弹射物
            for (var mi = 0; mi < 4; mi++) { try { var ma = Math.random() * 6.283, mr = Math.random() * 4, mxx = px + Math.cos(ma) * mr, mzz = pz + Math.sin(ma) * mr; var mvx = (px - mxx) * 0.05, mvy = -1.05, mvz = (pz - mzz) * 0.05; g.addEntity(new AvProjectile(g, mxx, py + 11 + mi * 1.5, mzz, [mvx, mvy, mvz], self, 'annoyingvillagers_hv_herobrine_ender_eye', { dmg: 4, aoe: 8, r: 2.4, burn: true, trail: [255, 130, 40], col: [255, 130, 40], ptype: 'flame', tp: 'flame', snd: 'avlib/ground_slam1.ogg', vfx: { type: 'flash', col: [255, 130, 40], dur: 380 } })); } catch (e) { } }
            for (var i = 0; i < 10; i++) { var a = Math.random() * 6.283, r = Math.random() * 5; var mx = px + Math.cos(a) * r, mz = pz + Math.sin(a) * r; burst(g, mx, py + 4 + Math.random() * 3, mz, [255, 130, 40], 18, 0.4, 'flame'); burst(g, mx, py + 0.3, mz, [255, 90, 30], 16, 0.35, 'explosion'); }
            hurtP(8); vfx({ type: 'flash', col: [255, 120, 40], dur: 600, a: 0.45 }); sndAv('ground_slam1.ogg', 0.9); break; }
          case 2: { // 黑曜石十字架
            for (var d = -2; d <= 2; d++) { avObsidianAt(g, px + d, py, pz); avObsidianAt(g, px, py + d, pz); }
            burst(g, px, py + 1, pz, V, 26, 0.3, 'portal'); sndAv('ob_place1.ogg', 0.8); break; }
          case 3: { // 近身锁喉
            if (Math.hypot(self.pos[0] - px, self.pos[2] - pz) < 6) { hurtP(14, true); try { target.vel[1] = 0.25; } catch (e) { } vfx({ type: 'slash', col: C, dur: 300 }); sndAv('heavy_hit.ogg', 0.9); }
            break; }
          case 4: { // 瞬移到玩家身后 + 黑曜石
            var yaw = target.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
            self.pos[0] = px - fx * 2.5; self.pos[1] = py; self.pos[2] = pz - fz * 2.5;
            try { self.savePrev && self.savePrev(); } catch (e) { }
            avObsidianAt(g, px, py, pz); avObsidianAt(g, px, py + 1, pz);
            burst(g, self.pos[0], self.pos[1] + 1, self.pos[2], K, 22, 0.3, 'poof'); sndAv('teleport.ogg', 0.8); break; }
          case 5: { // 黑曜石柱群
            for (var j = 0; j < 6; j++) { var a2 = j * 1.047, r2 = 2 + (j % 2) * 2; var sx = px + Math.cos(a2) * r2, sz = pz + Math.sin(a2) * r2;
              for (var y2 = 0; y2 < 6; y2++) avObsidianAt(g, sx, py + y2, sz); }
            burst(g, px, py + 1, pz, V, 30, 0.3, 'poof'); sndAv('ground_slam1.ogg', 0.8); break; }
          case 6: { // 暗影黑曜石十字
            for (var d2 = -3; d2 <= 3; d2++) { avObsidianAt(g, px + d2, py, pz); avObsidianAt(g, px, py + 1, pz + d2); }
            burst(g, px, py + 1, pz, K, 30, 0.35, 'portal'); sndAv('ob_place2.ogg', 0.85); break; }
          case 7: case 14: { // 黑曜石连射：真实弹射物
            for (var k = 0; k < 3; k++) { try { avShoot(g, self, 'annoyingvillagers_hv_obsidian_weapon', { dmg: 3, aoe: 4, r: 1.6, speed: 1.1 + k * 0.1, trail: K, col: K, ptype: 'poof', snd: 'avlib/electric_shoot.ogg', vfx: { type: 'flash', col: K, dur: 360 } }); } catch (e) { } }
            vfx({ type: 'flash', col: K, dur: 420, a: 0.3 }); sndAv('heavy_hit.ogg', 0.8); break; }
          case 8: { // 万剑齐发
            for (var w = 0; w < 6; w++) { burst(g, px, py + 1 + Math.random(), pz, [200, 220, 255], 10, 0.25, 'critical'); hurtP(3); }
            vfx({ type: 'slash', col: [200, 220, 255], dur: 380 }); sndAv('heavy_hit.ogg', 0.9); break; }
          case 9: { // 黑洞吸引
            var dx = self.pos[0] - px, dz = self.pos[2] - pz, dl = Math.hypot(dx, dz) || 1;
            try { target.vel[0] += dx / dl * 0.55; target.vel[2] += dz / dl * 0.55; target.vel[1] += 0.12; } catch (e) { }
            for (var q = 0; q < 12; q++) burst(g, px + (Math.random() - 0.5) * 4, py + 1 + Math.random() * 2, pz + (Math.random() - 0.5) * 4, K, 6, 0.15, 'portal');
            hurtP(5); spawnAvFx(g, px, py + 1.2, pz, 'blackhole', 180, 'annoyingvillagers_hv_herobrine_ender_eye'); vfx({ type: 'flash', col: [20, 10, 40], dur: 700, a: 0.5 }); vfxImg('vfx/entities/black_hole/centre.png', { dur: 700, size: 0.45, spin: 2.4, a: 0.9 }); sndAv('teleport.ogg', 0.9); break; }
          case 10: { // 召唤分身
            var cnt = 0; for (var z = 0; z < g.entities.length; z++) if (g.entities[z] && g.entities[z].isAvNpc && g.entities[z].npcId === 'clone') cnt++;
            if (cnt < 6) for (var c = 0; c < 2; c++) { try { var cxx = self.pos[0] + (Math.random() - 0.5) * 3, czz = self.pos[2] + (Math.random() - 0.5) * 3; spawnAvFx(g, cxx, self.pos[1] + 1.2, czz, 'portal', 60, 'annoyingvillagers_hv_transporter_fragment'); spawnAvNpc(g, 'clone', cxx, self.pos[1], czz); } catch (e) { } }
            burst(g, self.pos[0], self.pos[1] + 1, self.pos[2], V, 26, 0.3, 'portal'); sndAv('teleport.ogg', 0.8); break; }
          case 11: { // 践踏
            if (Math.hypot(self.pos[0] - px, self.pos[2] - pz) < 7) { hurtP(10, true); try { target.vel[1] = 0.6; } catch (e) { } }
            burst(g, self.pos[0], self.pos[1] + 0.3, self.pos[2], [120, 120, 130], 36, 0.4, 'poof'); vfx({ type: 'crack', col: [120, 120, 130], dur: 800 }); sndAv('ground_slam1.ogg', 1.0); break; }
          case 12: case 13: { // 黑曜石尖刺
            var rad = ab === 12 ? 2.5 : 4.5;
            for (var s2 = 0; s2 < 8; s2++) { var a3 = s2 * 0.785, sx2 = px + Math.cos(a3) * rad, sz2 = pz + Math.sin(a3) * rad;
              for (var h2 = 0; h2 < (ab === 12 ? 2 : 3); h2++) avObsidianAt(g, sx2, py + h2, sz2); }
            if (Math.hypot(self.pos[0] - px, self.pos[2] - pz) < rad + 2) hurtP(ab === 12 ? 6 : 9, true);
            burst(g, px, py + 0.5, pz, V, 24, 0.3, 'poof'); sndAv('ground_slam1.ogg', 0.9); break; }
        }
      }
      // 传送门 / 黑洞：独立实体（可被渲染、存在寿命、持续粒子），使用原版物品贴图作为实体精灵
      class AvFx extends Entity {
        constructor(g, x, y, z, kind, life, itemId) {
          super(g, x, y, z, 2.2, 2.2);
          this.avFx = kind; this.life = life || 160; this.age = 0; this.pull = kind === 'blackhole'; this.noGravity = true;
          try { var it = ITEMS[itemId]; if (it) this.spriteLayer = it.tex; } catch (e) { }
        }
        tick() {
          this.age++;
          try {
            if (this.pull) {
              var g = this.game, p = g.player, dx = this.pos[0] - p.pos[0], dz = this.pos[2] - p.pos[2], dl = Math.hypot(dx, dz) || 1;
              if (dl < 12) { p.vel[0] += dx / dl * 0.035; p.vel[2] += dz / dl * 0.035; }
            }
            if (this.age % 4 === 0) burst(this.game, this.pos[0], this.pos[1], this.pos[2], this.avFx === 'blackhole' ? [20, 10, 40] : [150, 90, 255], 3, 0.12, 'portal');
          } catch (e) { }
          if (this.age > this.life) this.dead = true;
        }
      }
      function spawnAvFx(g, x, y, z, kind, life, itemId) { try { var e = new AvFx(g, x, y, z, kind, life, itemId); g.addEntity(e); return e; } catch (e) { return null; } }
      // 真实弹射物：继承引擎 Arrow 的实体（会飞行、命中实体/方块、可被格挡），贴图用对应物品的原版贴图
      class AvProjectile extends Arrow {
        constructor(g, x, y, z, vel, owner, itemId, opt) {
          super(g, x, y, z, vel, owner);
          opt = opt || {};
          this.avProj = true; this.avOpt = opt; this.avItem = itemId;
          this.snowball = undefined; this.noPickup = true; this.fromPlayer = false;
          this.baseDmg = opt.dmg || 4;
          try { var it = ITEMS[itemId]; if (it) this.spriteLayer = it.tex; } catch (e) { }
          try { this.avNumId = (typeof ITEM_KEY !== 'undefined' && ITEM_KEY[itemId] !== undefined) ? ITEM_KEY[itemId] : -1; } catch (e) { this.avNumId = -1; }
        }
        // 三维弹射物模型：在世界里以真实朝向旋转的物品/方块三维模型（不再是平面广告牌）
        drawSelf(g, ip, a, env, l) {
          try {
            var r = g.renderer; if (!r) return;
            var m = M4.create();
            M4.translate(m, ip[0], ip[1], ip[2]);
            M4.rotY(m, (this.yaw || 0) + (this.age || 0) * 0.05);
            M4.rotX(m, (this.pitch || 0) + 0.5);
            M4.scale(m, 0.9, 0.9, 0.9);
            M4.translate(m, -0.5, -0.5, -0.5);
            if (this.avNumId >= 0) g.drawItemModel(this.avNumId, m, l, env, 'fixed', { id: this.avNumId, count: 1, dmg: 0 });
            else if (this.spriteLayer) { var sm = this.spriteMesh ? null : null; }
          } catch (e) { }
        }
        burstAt(x, y, z) {
          var o = this.avOpt, g = this.game, r = o.r || 2.4;
          burst(g, x, y + 0.5, z, o.col || [200, 120, 255], 28, 0.35, o.ptype || 'portal');
          if (o.vfx) vfx(o.vfx); if (o.snd) try { snd(o.snd, 0.9); } catch (e) { }
          if (o.aoe) {
            var src = { type: 'mob', attacker: this.shooter };
            try { var p = g.player; if (p && p.pos && Math.hypot(p.pos[0] - x, p.pos[2] - z) <= r && Math.abs(p.pos[1] - y) < 4) { p.hurt(o.aoe, src); if (o.kb) { p.vel[1] = 0.4; } } } catch (e) { }
            if (o.burn) try { g.player.fire = Math.max(g.player.fire || 0, 80); } catch (e) { }
            try { if (this.shooter && this.shooter.npcId !== 'villager') for (var i = 0; i < g.entities.length; i++) { var v = g.entities[i]; if (v && v.isAvNpc && v.npcId === 'villager' && Math.hypot(v.pos[0] - x, v.pos[2] - z) <= r) v.hurt(o.aoe, src); } } catch (e) { }
          }
          if (o.obsidian) { try { avPlaceObsidian(g, Math.floor(x), Math.floor(y), Math.floor(z)); } catch (e) { } }
        }
        tick() {
          if (!this.avProj) return super.tick();
          try {
            if (!this.dead && (++this._t || (this._t = 1)) % 2 === 0) { var c = this.avOpt.trail || [200, 120, 255]; burst(this.game, this.pos[0], this.pos[1], this.pos[2], c, 4, 0.08, this.avOpt.tp || 'portal'); }
            super.tick();
            if ((this.stuck || this.dead) && !this._avBoom) {
              this._avBoom = true; this.burstAt(this.pos[0], this.pos[1], this.pos[2]);
              if (this.avOpt.dieOnHit !== false) { var g = this.game; setTimeout(function () { }, 0); this.dead = true; }
            }
          } catch (e) { try { super.tick(); } catch (e2) { } }
        }
      }
      function avShoot(g, self, itemId, opt) {
        try {
          var p = g.player.pos, sx = self.pos[0], sy = self.pos[1] + 1.6, sz = self.pos[2];
          var tx = p[0], ty = p[1] + 1.2, tz = p[2];
          var dx = tx - sx, dy = ty - sy, dz = tz - sz, l = Math.hypot(dx, dy, dz) || 1, sp = opt.speed || 0.9;
          var a = new AvProjectile(g, sx, sy, sz, [dx / l * sp, dy / l * sp, dz / l * sp], self, itemId, opt);
          g.addEntity ? g.addEntity(a) : g.entities.push(a);
          return a;
        } catch (e) { return null; }
      }
      // Boss 专属技能（剑士/神盾/长戟/死神/重锤/暗影/Null），与原版各实体武器能力对应的简化版实体效果
      function avBossAbility(g, self, target) {
        var px = target.pos[0], py = target.pos[1], pz = target.pos[2];
        var V = COL.violet || [190, 120, 255], K = COL.dark || [20, 20, 26], G = [255, 210, 90];
        var hurtP = function (d, k) { try { target.hurt(d, { type: 'mob', attacker: self, knockFrom: k ? self.pos : undefined }); } catch (e) { } };
        var dist = Math.hypot(target.pos[0] - self.pos[0], target.pos[2] - self.pos[2]);
        switch (self.npc.ability || self.npcId) {
          case 'swordsman': { // 恶魔伏特斩：瞬斩到玩家身侧并放电
            var yaw = target.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
            self.pos[0] = px - fx * 1.8; self.pos[2] = pz - fz * 1.8;
            burst(g, px, py + 1, pz, [255, 90, 70], 22, 0.3, 'critical');
            hurtP(11); vfx({ type: 'slash', col: [255, 90, 70], dur: 320 }); vfxImg('vfx/entities/void_slash.png', { dur: 360, size: 0.42, angle: 0.4, a: 0.9 }); sndAv('teleport.ogg', 0.85); break; }
          case 'aegis': { // 神盾格挡：回复护盾并震退
            self.health = Math.min(self.maxHealth, (self.health || 0) + 18);
            if (dist < 7) { hurtP(6, true); try { target.vel[1] = 0.35; } catch (e) { } }
            for (var i = 0; i < 16; i++) { var a = i * 0.3927; burst(g, self.pos[0] + Math.cos(a) * 1.6, self.pos[1] + 1, self.pos[2] + Math.sin(a) * 1.6, G, 6, 0.25, 'end_rod'); }
            vfx({ type: 'flash', col: G, dur: 420, a: 0.3 }); sndAv('heavy_hit.ogg', 0.8); break; }
          case 'glaive': { // 末影长戟投掷：贯穿直线
            var dx = px - self.pos[0], dz = pz - self.pos[2], dl = Math.hypot(dx, dz) || 1;
            avShoot(g, self, 'annoyingvillagers_hv_ender_glaive', { dmg: 4, aoe: 9, r: 2.6, speed: 1.05, trail: V, col: V, ptype: 'portal', snd: 'avlib/ender_shot.ogg', vfx: { type: 'slash', col: V, dur: 340 }, vt: 1 });
            vfxImg('vfx/entities/void_slash.png', { dur: 340, size: 0.46, angle: -0.35, a: 0.85 }); sndAv('teleport.ogg', 0.55); break; }
          case 'reaper': { // 死神镰刀：横扫 / 半血召唤末影龙阶段
            if (self.health < self.maxHealth * 0.5) {
              if (!self._dragonSpawned) {
                self._dragonSpawned = true;
                try { if (typeof EnderDragon !== 'undefined') { var dr = new EnderDragon(g, self.pos[0] + 5, self.pos[1] + 16, self.pos[2] + 5); try { dr.avDragonImg = new Image(); dr.avDragonImg.src = api.assetUrl('vfx/entities/body.png'); dr.avDragonTex = 'av_dragon_body'; } catch (e) { } g.addEntity(dr); burst(g, dr.pos[0], dr.pos[1], dr.pos[2], [255, 220, 80], 40, 0.5, 'portal'); vfxImg('vfx/entities/dragon_thunder.png', { dur: 700, size: 0.9, a: 0.85 }); sndAv('ground_slam1.ogg', 1.0); } } catch (e) { }
              }
              for (var pd = 0; pd < 3; pd++) avShoot(g, self, 'annoyingvillagers_hv_herobrine_ender_eye', { dmg: 4, aoe: 9, r: 3.2, speed: 0.95 + pd * 0.12, burn: true, trail: [255, 220, 80], col: [255, 220, 80], ptype: 'flame', snd: 'avlib/ender_shot.ogg', vfx: { type: 'flash', col: [255, 220, 80], dur: 500 } });
              for (var r = 0; r < 5; r++) { var rx = px + (Math.random() - 0.5) * 7, rz = pz + (Math.random() - 0.5) * 7; burst(g, rx, py + 5, rz, [255, 220, 80], 20, 0.35, 'flame'); burst(g, rx, py + 4.5, rz, V, 12, 0.3, 'dragon_breath'); }
              if (dist < 16) hurtP(10); vfx({ type: 'flash', col: [255, 220, 80], dur: 600, a: 0.3 }); vfxImg('vfx/entities/dragon_thunder.png', { dur: 560, size: 0.7, angle: 0, a: 0.8 }); sndAv('ground_slam1.ogg', 0.9);
            } else { if (dist < 8) hurtP(8); vfx({ type: 'slash', col: [120, 90, 160], dur: 380 }); sndAv('heavy_hit.ogg', 0.8); }
            break; }
          case 'sledge': { // 重力重砸：跳跃落地冲击波
            if (dist < 9) { hurtP(13, true); try { target.vel[1] = 0.4; } catch (e) { } }
            avShoot(g, self, 'annoyingvillagers_hv_obsidian_sledgehammer', { dmg: 5, aoe: 12, r: 3.2, speed: 0.72, kb: true, trail: [150, 140, 130], col: [150, 140, 130], ptype: 'poof', snd: 'avlib/ground_slam1.ogg', vfx: { type: 'crack', col: [150, 140, 130], dur: 650 }, obsidian: false });
            for (var j = 0; j < 20; j++) { var aj = j * 0.314, rj = 2.5; burst(g, self.pos[0] + Math.cos(aj) * rj, self.pos[1] + 0.2, self.pos[2] + Math.sin(aj) * rj, [150, 140, 130], 8, 0.35, 'poof'); }
            vfx({ type: 'crack', col: [150, 140, 130], dur: 700 }); sndAv('ground_slam1.ogg', 1.0); break; }
          case 'shadow': { // 暗影十字 + 暗影分身
            for (var d = -2; d <= 2; d++) { avPlaceObsidian(g, px + d, py, pz); avPlaceObsidian(g, px, py + d, pz); }
            var cnt = 0; for (var z = 0; z < g.entities.length; z++) if (g.entities[z] && g.entities[z].isAvNpc && g.entities[z].npcId === 'clone') cnt++;
            if (cnt < 4) for (var c = 0; c < 2; c++) { try { var sxx = self.pos[0] + (Math.random() - 0.5) * 3, szz = self.pos[2] + (Math.random() - 0.5) * 3; spawnAvFx(g, sxx, self.pos[1] + 1.2, szz, 'portal', 60, 'annoyingvillagers_hv_transporter_fragment'); spawnAvNpc(g, 'clone', sxx, self.pos[1], szz); } catch (e) { } }
            burst(g, px, py + 1, pz, K, 26, 0.3, 'portal'); vfxImg('vfx/entities/portal.png', { dur: 520, size: 0.5, angle: 0, spin: 0.5, a: 0.7 }); sndAv('teleport.ogg', 0.8); break; }
          case 'null': { // 虚空突袭
            self.pos[0] += (px - self.pos[0]) * 0.75; self.pos[2] += (pz - self.pos[2]) * 0.75;
            burst(g, self.pos[0], self.pos[1] + 1, self.pos[2], K, 18, 0.25, 'portal');
            avShoot(g, self, 'annoyingvillagers_hv_null_sword', { dmg: 4, aoe: 8, r: 2.2, speed: 1.1, trail: K, col: K, ptype: 'portal', snd: 'avlib/heavy_hit.ogg', vfx: { type: 'slash', col: K, dur: 300 } });
            if (dist < 10) hurtP(8); vfx({ type: 'slash', col: K, dur: 300 }); vfxImg('vfx/entities/void_slash.png', { dur: 300, size: 0.4, angle: 0.2, a: 0.85 }); sndAv('heavy_hit.ogg', 0.75); break; }
        }
      }
      class AvNpcCls extends Mob {
        constructor(g, npcId, x, y, z) {
          var isVillager = npcId === 'villager';
          super(g, isVillager ? 'av_npc_villager' : 'av_npc', x, y, z);
          var D = isVillager ? { cn: '战斗村民', style: 'SWORD', weapon: 'annoyingvillagers_av_diamond_longsword', hp: 60, atk: 5, speed: 0.28 } : AV_NPCS[npcId];
          if (!D) D = AV_NPCS.swordsman;
          this.npcId = npcId; this.npc = D;
          this.T = Object.assign({}, this.T, { hp: D.hp, attack: D.atk, speed: D.speed, hostile: true, model: 'steve', drops: [], scale: D.scale || 0.9375 });
          this.maxHealth = this.health = D.hp;
          this.w = 0.6; this.h = 1.95; this.persistent = true;
          this.heldId = (typeof ITEM_KEY !== 'undefined' && ITEM_KEY[D.weapon] !== undefined) ? ITEM_KEY[D.weapon] : null;
          this.avStyle = D.style; this.avCombo = 0; this.avIdx = 0; this.swingT = 0; this.swingDur = 6;
          this.attackCd = 10; this.pitch = 0; this.headYaw = 0; this.castCd = 60 + Math.floor(Math.random() * 50); this.castIdx = 0; this.castT = 0; this.castTotal = 0; this.castKind = null;
          var sid = isVillager ? 'villager' : (D.skin || npcId); if (!AV_SKINS[sid] && sid === 'villager') sid = 'villager'; if (!AV_SKINS[sid] && !AV_SKINS.steve) avLoadSkin('steve'); avLoadSkin(sid);
          this.avSkinId = sid;
          this.skin = (function (self) { return function (r) { return avSkinTex(r, self.avSkinId); }; })(this);
          this.isAvNpc = true;
          if (npcId !== 'villager') this.avRig = true; // 使用引擎 av_rig 分段骨架（标准 64×64 UV + 肘/膝两段）
        }
        pose(a) {
          var P = { head: { ry: this.headYaw || 0, rx: this.pitch || 0 }, body: { ry: 0, rx: 0 }, rarm: { rx: 0, ry: 0, rz: 0 }, larm: { rx: 0, ry: 0, rz: 0 }, rleg: { rx: 0 }, lleg: { rx: 0 } };
          var st = ANIM.STYLES[this.avStyle];
          if (this.swingT > 0 && st) {
            var dur = this.swingDur || 6, t = clamp((dur - this.swingT + (a || 0)) / dur, 0, 1);
            var v = ANIM.findFrames(st.list[this.avIdx % st.list.length], t);
            ANIM.applyPose(P, v, this);
            P.head.ry = (this.headYaw || 0) + (v[9] || 0) * (Math.PI / 180);
            return this.avCastPose(P);
          }
          // 待机战斗架势 + 行走摆腿摆臂
          var sw = Math.sin((this.limbSwing || 0) * 0.6662) * 0.9 * (this.limbAmt || 0);
          ANIM.applyPose(P, ANIM.POSE.ready, this);
          P.rarm.rx += sw * 0.35; P.larm.rx -= sw * 0.25;
          P.rleg.rx = sw; P.lleg.rx = -sw;
          P.head.ry = (this.headYaw || 0);
          return this.avCastPose(P);
        }
        avCastPose(P) {
          if (this.castT > 0 && this.castTotal > 0) {
            var t = clamp(1 - this.castT / this.castTotal, 0, 1), shake = Math.sin(now() * 0.03) * 0.04;
            // 原版施法前摇：双臂抬起蓄力，头微仰，随进度抬高
            P.rarm.rx = -1.15 - 1.25 * t + shake; P.rarm.ry = 0.25; P.rarm.rz = 0.18;
            P.larm.rx = -1.15 - 1.25 * t - shake; P.larm.ry = -0.25; P.larm.rz = -0.18;
            P.head.rx = -0.18 * t; P.body.rx = -0.06 * t;
          }
          // 分段骨架：前臂/小腿独立关节（Java ModelRig 的 right_hand/left_hand/lower_leg）
          P.rhand = { rx: 0.18 + Math.max(0, P.rarm.rx) * 0.5 + (this.castT > 0 ? -0.35 : 0) + (this.swingT > 0 ? Math.sin((this.swingDur - this.swingT) / (this.swingDur || 6) * Math.PI) * 0.45 : 0) };
          P.lhand = { rx: 0.18 + Math.max(0, P.larm.rx) * 0.5 + (this.castT > 0 ? -0.35 : 0) };
          P.rleg_l = { rx: Math.max(0, -P.rleg.rx) * 0.9 + 0.04 };
          P.lleg_l = { rx: Math.max(0, -P.lleg.rx) * 0.9 + 0.04 };
          // 攻击时使用从 Java 原版逐动画曲线抽出的肘/膝数值
          if (this.swingT > 0 && this.swingDur > 0) {
            var rows = AV_CURVES[this.avStyle];
            if (rows && rows.length) {
              var row = rows[(this.avIdx || 0) % rows.length];
              var tt = clamp(1 - this.swingT / this.swingDur, 0, 1), fi = tt * 20, i0 = Math.floor(fi), i1 = Math.min(20, i0 + 1), fu = fi - i0;
              var smp = function (arr) { return arr ? (arr[i0] + (arr[i1] - arr[i0]) * fu) * Math.PI / 180 : 0; };
              P.rhand = { rx: smp(row[1]), ry: smp(row[2]), rz: smp(row[3]) };
              P.lhand = { rx: smp(row[4]), ry: smp(row[5]), rz: smp(row[6]) };
              P.rleg_l = { rx: smp(row[7]), ry: smp(row[8]), rz: smp(row[9]) };
              P.lleg_l = { rx: smp(row[10]), ry: smp(row[11]), rz: smp(row[12]) };
              this.avToolRot = [[smp(row[13]), smp(row[14]), smp(row[15])], [smp(row[16]), smp(row[17]), smp(row[18])]];
            }
          }
          return P;
        }
        tick() {
          var prev = this.swingT;
          // 村民阵营 vs Herobrine 阵营：互相索敌、真正打起来（原版村民与 Herobrine 入侵者交战）
          try {
            if ((this.age || 0) % 10 === 0) {
              var gg = this.game, best = null, bd = 400;
              var iAmVillager = this.npcId === 'villager';
              for (var i = 0; i < gg.entities.length; i++) {
                var o = gg.entities[i];
                if (!o || o === this || o.dead || (o.deathTime || 0) > 0 || !o.isAvNpc) continue;
                if (iAmVillager ? o.npcId === 'villager' : o.npcId !== 'villager') continue;
                var dd = (o.pos[0] - this.pos[0]) * (o.pos[0] - this.pos[0]) + (o.pos[2] - this.pos[2]) * (o.pos[2] - this.pos[2]);
                if (dd < bd) { bd = dd; best = o; }
              }
              if (best && (!this._target || this._target.dead || (this._target.deathTime || 0) > 0)) this._target = best;
            }
          } catch (e) { }
          var _lockCast = this.castT > 0;
          if (_lockCast) {
            if (this._baseSpeed === undefined) this._baseSpeed = this.npc.speed || 0.26;
            this.T.speed = 0; try { this.vel[0] = 0; this.vel[2] = 0; } catch (e) { }
          } else if (this._baseSpeed !== undefined) { this.T.speed = this._baseSpeed; this._baseSpeed = undefined; }
          super.tick();
          // 施法前摇 + 蓄力特效 + HUD 进度条；前摇结束才真正放出技能
          try {
            if (this.castT > 0) {
              this.castT--;
              if (this.castT % 3 === 0) { var cc = this.npcId === 'herobrine' ? [255, 70, 90] : [200, 120, 255]; burst(this.game, this.pos[0], this.pos[1] + 1.6, this.pos[2], cc, 6, 0.22, 'portal'); }
              if (this.castT === 0) {
                var pt2 = this.game.player;
                if (pt2 && pt2.deathTime === 0) {
                  if (this.castKind === 'god') { avGodAbility(this.game, this, this.castIdx % 15, pt2); this.castIdx = (this.castIdx + 1) % 15; }
                  else avBossAbility(this.game, this, pt2);
                  this.swingT = 7; this.swingDur = 7;
                }
                this.castKind = null; this.castTotal = 0;
              }
            } else {
              if (this.castCd > 0) this.castCd--;
              var pt = this.game.player;
              var canGod = this.npcId === 'herobrine';
              var canBoss = ['swordsman', 'aegis', 'glaive', 'reaper', 'sledge', 'shadow', 'null', 'elite', 'armored', 'greg', 'transporter', 'herobrine7', 'colossus', 'watcher', 'warden'].indexOf(this.npcId) >= 0;
              if (this.castCd <= 0 && pt && this._target === pt && pt.deathTime === 0 && Math.hypot(pt.pos[0] - this.pos[0], pt.pos[2] - this.pos[2]) < 24) {
                if (canGod || canBoss) {
                  this.castKind = canGod ? 'god' : 'boss';
                  this.castTotal = this.castT = canGod ? 32 : 24;
                  this.castCd = canGod ? 140 : (this.npcId === 'reaper' ? 160 : 130);
                  sndHv('portal_summon.ogg', 0.55, canGod ? 0.8 : 1.1);
                }
              }
            }
          } catch (e) { }
          if (this.swingT > 0 && prev <= 0) {
            // 新一次攻击：按 Java RigCombatStyle 的五段连击推进
            var st = ANIM.STYLES[this.avStyle];
            if (st) {
              var idx = (this.avCombo || 0) % st.list.length;
              this.avIdx = idx; this.swingDur = st.dur[idx]; this.swingT = st.dur[idx]; this.avCombo = (this.avCombo || 0) + 1;
            }
          }
        }
        die(src) {
          if (!this._avDropped) {
            this._avDropped = true;
            try {
              var g = this.game, drops = this.npcId === 'villager' ? ['av_diamond_longsword'] : AV_NPC_DROPS[this.npcId] || [];
              for (var i = 0; i < drops.length; i++) { var k = 'annoyingvillagers_' + drops[i]; if (typeof ITEM_KEY !== 'undefined' && ITEM_KEY[k] !== undefined) g.dropItem(this.pos[0], this.pos[1] + 0.6, this.pos[2], makeStack(ITEM_KEY[k], 1)); }
              if (this.npcId !== 'villager') g.addXp ? g.addXp(40) : null;
            } catch (e) { }
          }
          super.die(src);
        }
      }
      AvNpc = AvNpcCls;
    }
    initNpcSystem();
    function spawnAvNpc(g, npcId, x, y, z) {
      if (!AvNpc) initNpcSystem();
      if (!AvNpc || !g) return null;
      var e = new AvNpc(g, npcId, x, y, z);
      g.addEntity(e);
      return e;
    }
    // 夜晚自然入侵：偶尔在玩家附近生成一队战斗村民 / Herobrine 战士（生存获取武器与材料的来源）
    var _avSpawnCd = 0;
    api.on('tick', function () {
      try {
        var g = live(); if (!g || !AvNpc) return;
        if (--_avSpawnCd > 0) return; _avSpawnCd = 200;
        var p = g.player; if (!p || g.mode === 'creative' && false) return;
        var t = (g.worldTime || 0) % 24000, night = t > 13000 && t < 23000;
        if (!night || Math.random() > 0.35) return;
        var near = 0; for (var i = 0; i < g.entities.length; i++) if (g.entities[i] && g.entities[i].isAvNpc) near++;
        if (near >= 4) return;
        var a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 10;
        var x = p.pos[0] + Math.cos(a) * r, z = p.pos[2] + Math.sin(a) * r;
        var sy; try { sy = api.world.surfaceY(x, z); } catch (e) { }
        if (sy === null || sy === undefined) sy = p.pos[1];
        var ids = ['swordsman', 'aegis', 'glaive', 'reaper', 'sledge', 'null', 'clone', 'shadow', 'infected', 'herobrine', 'elite', 'armored', 'greg', 'transporter', 'herobrine7', 'watcher', 'warden'];
        var who = ids[Math.floor(Math.random() * ids.length)];
        spawnAvNpc(g, who, x + 0.5, sy + 1, z + 0.5);
        // 随队 1~2 名战斗村民，会与入侵者互相交战
        var nv = 1 + Math.floor(Math.random() * 2);
        for (var k = 0; k < nv; k++) {
          var vx = x + 1.5 + k * 1.2, vz = z + 1.5;
          var vy; try { vy = api.world.surfaceY(vx, vz); } catch (e) { }
          if (vy === null || vy === undefined) vy = sy;
          spawnAvNpc(g, 'villager', vx + 0.5, vy + 1, vz + 0.5);
        }
      } catch (e) { }
    });
    // 攻击时的刀光/命中特效：与当前风格的连击段数对应（第一人称也看得到）
    function avSlashVfx(g, key, ent) {
      const p = g && g.player; if (!p) return;
      const info = avAtkInfo(p); if (!info) return;
      const col = styleOf(key), st = info.style, idx = info.idx, dir = idx % 2 ? -1 : 1;
      const heavy = /GREATAXE|OBSIDIAN_WEAPON|SLEDGEHAMMER|GREATSWORD|REAPER|GLAIVE/.test(st);
      if (st === 'STAFF' || st === 'LONGSWORD' || st === 'GLAIVE_HEROBRINE' || st === 'DIAMOND_BLASTER') {
        vfx({ type: 'thrust', col: col, dur: 300, dx: 0.04 * dir, dy: -0.05, len: idx === 1 || idx === 4 ? 0 : 0.88, w: 0.03 });
        if (st === 'STAFF' || idx === 1 || idx === 4) vfx({ type: 'slash', col: col, dur: 360, angle: -0.2, sweep: 2.9 * dir, size: 0.4, thick: 0.055 });
      } else if (st === 'UNARMED' || st === 'DUAL_SWORD' || st === 'DUAL_OBSIDIAN_SWORD') {
        vfx({ type: 'cross', col: col, dur: 330, angle: dir * 0.55, spread: 1.2, size: 0.32 });
      } else if (st === 'HOOKED_SWORD') {
        vfx({ type: 'slash', col: col, dur: 360, angle: dir * 0.9, sweep: 2.4, size: 0.32, thick: 0.05 });
        vfx({ type: 'thrust', col: col, dur: 280, dx: 0.25 * dir, dy: 0.1, len: 0.4, w: 0.025 });
      } else if (heavy) {
        const ang = st === 'GREATSWORD' || st === 'SLEDGEHAMMER_HEROBRINE' ? -1.45 + idx * 0.72 : (idx % 2 ? 0.5 : -0.55) + dir * 0.4;
        vfx({ type: 'slash', col: col, dur: 440, angle: ang, sweep: 3.1, size: 0.46, thick: 0.085 });
        if (idx === 2 || idx === 4) vfx({ type: 'ring', col: col, dur: 380, oy: 8, maxR: 0.42, ratio: 0.5, spikes: 18 });
      } else {
        const ang = [-0.75, 0.8, 0.25, -0.1, 0.55][idx % 5] * dir;
        vfx({ type: 'slash', col: col, dur: 340, angle: ang, sweep: idx === 3 ? 2.7 : 2.15, size: 0.34, thick: 0.055 });
        if (idx === 4) vfx({ type: 'slash', col: col, dur: 380, angle: -ang, sweep: 2.4, size: 0.38, thick: 0.05 });
      }
    }

    // ================= 技能表 =================
    // SK[key] = 右键技能；SP[key] = R 键特殊攻击（若与右键相同则指向同一个技能对象，共用冷却；不同则用 'R:'+key 独立冷却）
    const SK = {}, SP = {};
    const SELF = '__self__';

    // ---- AV：钻石吸引剑 ----
    SK.annoyingvillagers_av_diamond_attractor_sword = { name: '万象吸引', cd: 60, run: function (g) {
      sndAv('diamond_attractor.ogg', 1.0); vfx({ type: 'flash', col: COL.pink, dur: 500, a: 0.35 }); vfx({ type: 'vortex', col: COL.pink, dur: 1500 });
      const p = g.player.pos, list = nearby(g, p[0], p[1] + 1, p[2], 7.5, (e) => e.hurt);
      let n = 0;
      for (const o of list) {
        const e = o.e, dx = p[0] - e.pos[0], dz = p[2] - e.pos[2], d = Math.hypot(dx, dz) || 1;
        launch(g, e, dx / d * 0.95, 0.42, dz / d * 0.95); hurt(g, e, 2.5); n++;
        burst(g, e.pos[0], e.pos[1] + 1, e.pos[2], COL.pink, 6, 0.15);
        if (rnd() < 0.35) dropLoot(g, e.pos[0], e.pos[1] + 1, e.pos[2], rnd() < 0.5 ? 'iron_sword' : 'diamond_sword', 1);
      }
      ringP(g, p[0], p[1] + 0.2, p[2], 3.2, COL.pink, 42); ringP(g, p[0], p[1] + 0.2, p[2], 6.5, COL.cyan, 60);
      api.message('万象吸引：' + (n ? '拉近 ' + n + ' 个敌人并夺取武器' : '附近没有可吸引的目标'), '#FF8CD9');
    } };
    SP.annoyingvillagers_av_diamond_attractor_sword = SELF;

    // ---- AV：钻石爆破剑 ----
    SK.annoyingvillagers_av_diamond_blaster_sword = { name: '排斥冲击', cd: 60, run: function (g) {
      sndAv('heavy_hit.ogg', 1.0); sndAv('ground_slam1.ogg', 0.8); vfx({ type: 'ring', col: COL.orange, dur: 800, maxR: 0.7, ratio: 0.36, thick: 0.045, spikes: 34 });
      vfx({ type: 'flashLight', col: COL.gold, dur: 420, a: 0.5 });
      const p = g.player.pos, lk = look(g), list = nearby(g, p[0] + lk[0] * 2, p[1] + 1, p[2] + lk[2] * 2, 6, (e) => e.hurt);
      let n = 0;
      for (const o of list) {
        const e = o.e, dx = e.pos[0] - p[0], dz = e.pos[2] - p[2], d = Math.hypot(dx, dz) || 1;
        hurt(g, e, 10); launch(g, e, dx / d * 1.5, 0.7, dz / d * 1.5); n++;
        burst(g, e.pos[0], e.pos[1] + 1, e.pos[2], COL.gold, 16, 0.3, 'explosion');
      }
      burst(g, p[0] + lk[0] * 2, p[1] + 1, p[2] + lk[2] * 2, COL.orange, 36, 0.35, 'explosion'); ringP(g, p[0], p[1] + 0.2, p[2], 3.5, COL.gold, 38);
      api.message('排斥冲击：击飞 ' + n + ' 个敌人', '#FFD24A');
    } };
    SP.annoyingvillagers_av_diamond_blaster_sword = SELF;

    // ---- AV：钩剑 ----
    function hookSkill(cd, dmg, col) {
      return { name: '夺械钩索', cd: cd, run: function (g) {
        const p = g.player.pos, list = nearby(g, p[0], p[1] + 1, p[2], 14, (e) => e.hurt);
        vfx({ type: 'thrust', col: col, dur: 520, dx: 0.9, dy: -0.25, len: 0.9, w: 0.02 });
        sndAv('entity/hit/clash' + (1 + Math.floor(rnd() * 33)) + '.ogg', 0.9);
        if (!list.length) { api.message('夺械钩索：范围里没有目标（14 格内）', '#AAAAAA'); return; }
        const e = list[0].e, dx = p[0] - e.pos[0], dz = p[2] - e.pos[2], d = Math.hypot(dx, dz) || 1;
        hurt(g, e, dmg); launch(g, e, dx / d * 1.1, 0.45, dz / d * 1.1);
        burst(g, e.pos[0], e.pos[1] + 1.2, e.pos[2], col, 18, 0.25, 'critical');
        vfx({ type: 'burst', col: col, dur: 380, ox: 0, oy: 6 });
        if (rnd() < 0.6) dropLoot(g, e.pos[0], e.pos[1] + 1, e.pos[2], rnd() < 0.5 ? 'iron_sword' : 'diamond_sword', 1);
        if (e.addEffect) { try { e.addEffect('slowness', 0, 60); } catch (err) { } }
        api.message('夺械钩索：钩中目标，强制脱手！', '#7FE8FF');
      } };
    }
    SK.annoyingvillagers_av_hooked_diamond_sword = hookSkill(45, 6, COL.cyan); SP.annoyingvillagers_av_hooked_diamond_sword = SELF;
    SK.annoyingvillagers_av_hooked_iron_sword = hookSkill(30, 4, COL.gray); SP.annoyingvillagers_av_hooked_iron_sword = SELF;
    SK.annoyingvillagers_av_hooked_golden_sword = hookSkill(20, 4, COL.gold); SP.annoyingvillagers_av_hooked_golden_sword = SELF;

    // ---- AV：钻石爪净蚀 ----
    SK.annoyingvillagers_av_inventory_viewer = { name: '武器图鉴', cd: 1, run: function (g) { openSkillBook(); } };
    SP.annoyingvillagers_av_inventory_viewer = SELF;

    // ---- HV：蛇刃长枪 ----
    SK.annoyingvillagers_hv_ender_glaive = { name: '虚空弧光斩', cd: 30, run: function (g) {
      const p = g.player.pos, lk = look(g); sndAv('entity/weapon/sword_swing5.ogg', 0.9); sndHv('laser_blast_2.ogg', 0.8);
      vfx({ type: 'slash', col: COL.cyan, dur: 620, angle: 0.05, sweep: 2.9, size: 0.42, aspectY: 0.55 });
      vfx({ type: 'thrust', col: COL.purple, dur: 480, dx: 0.9, dy: -0.15, len: 0.95, w: 0.03 });
      vfx({ type: 'ring', col: COL.violet, dur: 600, oy: 30, maxR: 0.5, ratio: 0.2, spikes: 16 });
      let n = 0;
      for (let d = 1.5; d <= 13; d += 1.2) for (let side = -1; side <= 1; side += 2) {
        const x = p[0] + lk[0] * d - lk[2] * side * 0.8, z = p[2] + lk[2] * d + lk[0] * side * 0.8, y = p[1] + 1 + Math.sin(d) * 0.2;
        pc(g, 'effect', x, y, z, 0, 0.04, 0, COL.cyan); if (rnd() < 0.5) pc(g, 'effect', x, y, z, 0, 0.04, 0, COL.purple);
      }
      for (const o of nearby(g, p[0] + lk[0] * 6, p[1] + 1, p[2] + lk[2] * 6, 8, (e) => e.hurt)) {
        const e = o.e, ax = e.pos[0] - p[0], az = e.pos[2] - p[2], along = ax * lk[0] + az * lk[2];
        if (along < 0 || along > 14) continue;
        hurt(g, e, 14); launch(g, e, lk[0] * 0.5, 0.35, lk[2] * 0.5); n++;
        burst(g, e.pos[0], e.pos[1] + 1, e.pos[2], COL.cyan, 16, 0.25, 'critical');
      }
      api.message('虚空弧光斩：横扫前方 ' + n + ' 个敌人', '#7FE8FF');
    } };
    SP.annoyingvillagers_hv_ender_glaive = SELF;

    // ---- HV：末影屠戮者镰斧 ----
    SK.annoyingvillagers_hv_ender_slayer_scythe = { name: '龙之雷霆光束', cd: 10, run: function (g) {
      const p = g.player.pos, lk = look(g), list = nearby(g, p[0], p[1] + 1, p[2], 34, (e) => e.hurt);
      sndHv('entity/dragon/thunder_shoot.ogg', 1.0); sndHv('entity/dragon/thunder_breath.ogg', 0.7);
      let target = null, best = 1e9;
      for (const o of list) { const e = o.e, ax = e.pos[0] - p[0], az = e.pos[2] - p[2], along = ax * lk[0] + az * lk[2]; if (along < 0 || along > 32) continue; const ang = Math.abs(Math.atan2(ax * -lk[2] + az * lk[0], ax * lk[0] + az * lk[2])); if (ang < 0.5 && along < best) { best = along; target = e; } }
      if (!target && list.length) target = list[0].e;
      const tx = target ? target.pos[0] : p[0] + lk[0] * 22, ty2 = target ? target.pos[1] + 1 : p[1] + 1.5, tz = target ? target.pos[2] : p[2] + lk[2] * 22;
      // 光束从屏幕底部指向目标所在屏幕方向（按视线偏移做近似）
      const ax = tx - p[0], az = tz - p[2], along = Math.max(1, ax * lk[0] + az * lk[2]), right = ax * -lk[2] + az * lk[0];
      const bx = clamp(right / along * 0.8, -0.55, 0.55) * (uiRef ? uiRef.w : 300), by = -clamp((ty2 - (p[1] + 1.55)) / along * 0.8, -0.4, 0.4) * (uiRef ? uiRef.h : 200);
      vfx({ type: 'beam', col: COL.purple, dur: 800, x0: 0, y0: 0.86, x1: bx, y1: by, w: 0.11 });
      vfx({ type: 'bolt', col: COL.violet, dur: 600, x0: bx, y0: -10, x1: bx, y1: by });
      vfx({ type: 'flashLight', col: COL.violet, dur: 380, a: 0.4 });
      let n = 0;
      if (target) { hurt(g, target, 12); bolt(g, target.pos[0], target.pos[1], target.pos[2]); burst(g, target.pos[0], target.pos[1] + 1.2, target.pos[2], COL.violet, 30, 0.32, 'critical'); n++; }
      for (let d = 2; d < along - 1; d += 2) {
        const t = d / along, x = p[0] + ax * t, z = p[2] + az * t, y = p[1] + 1.2 + (ty2 - p[1] - 1.2) * t;
        pc(g, 'effect', x, y, z, 0, 0.03, 0, COL.violet); pc(g, 'effect', x, y, z, 0.03, 0.01, 0.03, COL.pink);
        for (const o of nearby(g, x, y, z, 1.8, (e) => e.hurt)) { if (o.e === target) continue; if (hurt(g, o.e, 8)) { n++; burst(g, o.e.pos[0], o.e.pos[1] + 1, o.e.pos[2], COL.violet, 10, 0.2, 'critical'); } }
      }
      api.message('龙之雷霆光束：贯穿 ' + (n || 0) + ' 个目标！', '#C58CFF');
    } };
    SP.annoyingvillagers_hv_ender_slayer_scythe = { name: '召唤末影龙', cd: 120, run: function (g) {
      const s = ST();
      if (isDragon()) { s.dragonUntil = 0; api.message('末影龙已召回（冷却仍在计时）', '#AAAAAA'); return; }
      s.dragonUntil = now() + 90000; s.dragonNext = now() + 600;
      sndHv('entity/dragon/death.ogg', 0.35, 1.3); sndHv('laser_blast_2.ogg', 0.9); sndHv('elite_phase_release.ogg', 0.7);
      vfx({ type: 'dragon', col: COL.violet, dur: 1700, y: 0.24, s: 1.15 }); vfx({ type: 'flash', col: [16, 6, 28], dur: 700, a: 0.55 }); vfx({ type: 'banner', col: COL.violet, dur: 2200, text: '末影龙 · 降临', sub: '90 秒内自动以龙之雷霆轰击敌人' });
      const p = g.player.pos; ringP(g, p[0], p[1] + 0.2, p[2], 4, COL.violet, 50); burst(g, p[0], p[1] + 3, p[2], COL.pink, 40, 0.4, 'portal');
      api.message('末影龙已被召唤，将自动轰击附近的敌人！', '#C58CFF');
    } };

    // ---- HV：暗影黑曜石剑 ----
    SK.annoyingvillagers_hv_shadow_obsidian_sword = { name: '暗影黑曜石猛击', cd: 30, run: function (g) {
      const p = g.player.pos, lk = look(g); sndHv('entity/elite_herobrine/sledge_hammer.ogg', 0.9); sndAv('ground_slam2.ogg', 0.9);
      vfx({ type: 'pillar', col: COL.dark, dur: 900, n: 5, jitter: true }); vfx({ type: 'crack', col: COL.purple, dur: 800 }); vfx({ type: 'flash', col: [16, 6, 28], dur: 500, a: 0.5 });
      const tx = p[0] + lk[0] * 3, tz = p[2] + lk[2] * 3; let n = 0;
      for (const o of nearby(g, tx, p[1] + 1, tz, 5.2, (e) => e.hurt)) { const e = o.e; hurt(g, e, 18); launch(g, e, (e.pos[0] - tx) / 3 * 0.6, 0.95, (e.pos[2] - tz) / 3 * 0.6); n++; burst(g, e.pos[0], e.pos[1] + 1, e.pos[2], COL.purple, 22, 0.3, 'explosion'); }
      burst(g, tx, p[1] + 0.5, tz, COL.dark, 46, 0.4, 'poof'); ringP(g, tx, p[1] + 0.15, tz, 3.4, COL.violet, 44);
      api.message('暗影黑曜石猛击：命中 ' + n + ' 个敌人', '#C58CFF');
    } };
    SP.annoyingvillagers_hv_shadow_obsidian_sword = { name: '投掷暗影黑曜石柱', cd: 10, run: function (g) {
      const p = g.player.pos, lk = look(g); sndHv('entity/shadow_herobrine/obsidian_machine_gun.ogg', 0.8); sndAv('ob_place1.ogg', 0.9);
      vfx({ type: 'pillar', col: COL.violet, dur: 800, n: 1, jitter: true }); sndAv('obsidian_place.ogg', 0.8);
      let hit = 0;
      for (let d = 2; d <= 14; d += 1.5) {
        const x = p[0] + lk[0] * d, z = p[2] + lk[2] * d, y = p[1] + 1.2 + lk[1] * d;
        pc(g, 'effect', x, y, z, 0, 0.02, 0, COL.violet); pc(g, 'effect', x, y, z, 0, 0.02, 0, COL.dark);
        for (const o of nearby(g, x, y, z, 1.7, (e) => e.hurt)) { if (hit++ > 12) break; hurt(g, o.e, 11); launch(g, o.e, lk[0] * 0.3, 0.8, lk[2] * 0.3); burst(g, o.e.pos[0], o.e.pos[1] + 1, o.e.pos[2], COL.violet, 14, 0.25, 'explosion'); }
      }
      api.message('投掷暗影黑曜石柱！', '#C58CFF');
    } };

    // ---- HV：暗影黑曜石柱 / 黑曜石 / 暗影黑曜石 ----
    // Java ObsidianWeaponItem / ShadowObsidianWeaponItem：右键在面前 2~4 格生成 3×3×3 黑曜石立方体；
    // 特殊（V 键 / 屏幕特殊）在准星目标或前方 4 格生成 12 格高黑曜石柱（均只替换可替换方块并保留 30 秒冷却）
    function avReplaceable(g, x, y, z) {
      try { const k = api.world.getBlock(x, y, z); if (k === 'air' || k === 'cave_air' || k === 'void_air' || /grass|fern|flower|sapling|dandelion|poppy|snow|water|tall_|dead_bush|vine|torch/.test(k || '')) return true; } catch (e) { }
      return false;
    }
    function avPlaceObsidian(g, x, y, z) { x = Math.floor(x); y = Math.floor(y); z = Math.floor(z); if (avReplaceable(g, x, y, z)) { try { api.world.setBlock(x, y, z, 'obsidian'); return true; } catch (e) { } } return false; }
    function obsidianCube(col) {
      return { name: '黑曜石立方', cd: 30, run: function (g) {
        const p = g.player.pos; let lk = look(g); let fx = lk[0], fz = lk[2]; const fl = Math.hypot(fx, fz);
        if (fl < 1e-4) { const yaw = g.player.yaw || 0; fx = -Math.sin(yaw); fz = -Math.cos(yaw); } else { fx /= fl; fz /= fl; }
        const rx = -fz, rz = fx; let n = 0;
        for (let depth = 0; depth < 3; depth++) for (let yy = 0; yy < 3; yy++) for (let side = -1; side <= 1; side++) {
          const x = p[0] + fx * (2 + depth) + rx * side, z = p[2] + fz * (2 + depth) + rz * side;
          if (avPlaceObsidian(g, x, p[1] + yy, z)) { n++; burst(g, x + 0.5, p[1] + yy + 0.5, z + 0.5, col, 4, 0.12, 'poof'); }
        }
        sndAv('ob_place' + (1 + Math.floor(rnd() * 3)) + '.ogg', 0.9); sndAv('ground_slam1.ogg', 0.7);
        vfx({ type: 'crack', col: col, dur: 800 }); vfx({ type: 'flash', col: [16, 6, 28], dur: 420, a: 0.4 });
        if (g.player && g.player.swing) g.player.swing();
      } };
    }
    function obsidianPillar(col) {
      return { name: '黑曜石柱', cd: 30, run: function (g) {
        const p = g.player.pos; let lk = look(g); let fx = lk[0], fz = lk[2]; const fl = Math.hypot(fx, fz);
        if (fl < 1e-4) { const yaw = g.player.yaw || 0; fx = -Math.sin(yaw); fz = -Math.cos(yaw); } else { fx /= fl; fz /= fl; }
        // 有目标实体：落在目标脚下；否则前方 4 格（与原版 HerobrineUtil.summonObsidianPillarAtTarget 一致）
        let tx = p[0] + fx * 4, tz = p[2] + fz * 4, ty = p[1];
        try { const list = nearby(g, p[0] + fx * 4, p[1], p[2] + fz * 4, 6, (e) => e.hurt); if (list.length) { tx = list[0].e.pos[0]; ty = list[0].e.pos[1]; tz = list[0].e.pos[2]; } } catch (e) { }
        sndAv('ob_place' + (1 + Math.floor(rnd() * 3)) + '.ogg', 0.9);
        vfx({ type: 'pillar', col: col, dur: 1000, n: 6, jitter: false }); vfx({ type: 'crack', col: col, dur: 900 });
        let n = 0;
        for (let dy = 0; dy < 12; dy++) { if (avPlaceObsidian(g, tx, ty + dy, tz)) { n++; if (dy % 3 === 0) burst(g, Math.floor(tx) + 0.5, ty + dy + 0.5, Math.floor(tz) + 0.5, col, 5, 0.16, 'poof'); } }
        if (g.player && g.player.swing) g.player.swing();
        api.message('黑曜石柱：生成 ' + n + ' 格', '#C58CFF');
      } };
    }
    SK.annoyingvillagers_hv_shadow_obsidian_pillar = obsidianCube(COL.violet); SP.annoyingvillagers_hv_shadow_obsidian_pillar = obsidianPillar(COL.purple);
    SK.annoyingvillagers_hv_shadow_obsidian_weapon = obsidianCube(COL.dark); SP.annoyingvillagers_hv_shadow_obsidian_weapon = obsidianPillar(COL.purple);
    SK.annoyingvillagers_hv_obsidian_weapon = obsidianCube(COL.purple); SP.annoyingvillagers_hv_obsidian_weapon = obsidianPillar(COL.gold);

    // ---- HV：基岩 ----
    SK.annoyingvillagers_hv_bedrock_weapon = { name: '基岩粉碎', cd: 15, run: function (g) {
      const p = g.player.pos, lk = look(g); sndAv('ground_slam2.ogg', 1.0); sndAv('heavy_hit.ogg', 0.9);
      vfx({ type: 'ring', col: COL.gray, dur: 760, ratio: 0.36, thick: 0.05, spikes: 30 }); vfx({ type: 'crack', col: COL.gray, dur: 800 }); vfx({ type: 'flash', col: [16, 6, 28], dur: 450, a: 0.35 });
      const tx = p[0] + lk[0] * 2.5, tz = p[2] + lk[2] * 2.5; let n = 0;
      for (const o of nearby(g, tx, p[1] + 1, tz, 5, (e) => e.hurt)) { const e = o.e; hurt(g, e, 15); launch(g, e, (e.pos[0] - tx) / 3 * 0.5, 0.7, (e.pos[2] - tz) / 3 * 0.5); n++; burst(g, e.pos[0], e.pos[1] + 1, e.pos[2], COL.gray, 18, 0.3, 'explosion'); }
      burst(g, tx, p[1] + 0.4, tz, COL.gray, 40, 0.35, 'poof'); ringP(g, tx, p[1] + 0.15, tz, 3.8, COL.gray, 40);
      api.message('基岩粉碎：震飞 ' + n + ' 个敌人', '#DDDDDD');
    } };
    SP.annoyingvillagers_hv_bedrock_weapon = { name: '基岩天崩', cd: 60, run: function (g) {
      const p = g.player.pos; sndAv('ground_slam1.ogg', 1.0); sndAv('ground_slam2.ogg', 1.0); sndHv('entity/dragon/step4.ogg', 0.8);
      vfx({ type: 'ring', col: COL.gray, dur: 900, maxR: 0.75, ratio: 0.38, thick: 0.055, spikes: 40 }); vfx({ type: 'pillar', col: COL.gray, dur: 1100, n: 7, jitter: true }); vfx({ type: 'flashLight', col: COL.white, dur: 600, a: 0.55 });
      let n = 0; for (const o of nearby(g, p[0], p[1] + 1, p[2], 10, (e) => e.hurt)) { hurt(g, o.e, 22); launch(g, o.e, 0, 1.1, 0); bolt(g, o.e.pos[0], o.e.pos[1], o.e.pos[2]); n++; }
      for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = p[0] + Math.cos(a) * 5.5, z = p[2] + Math.sin(a) * 5.5; burst(g, x, p[1] + 0.5, z, COL.gray, 26, 0.4, 'explosion'); ringP(g, x, p[1] + 0.15, z, 1.8, COL.white, 20); }
      api.message('基岩天崩：大地崩裂，命中 ' + n + ' 个敌人！', '#FFFFFF');
    } };

    // ---- HV：Null 武器 ----
    SK.annoyingvillagers_hv_null_weapon = { name: '释放 Null 武器', cd: 30, run: function (g) {
      const s = ST();
      if (s.nullCharge < 20) { api.message('Null 充能不足（' + Math.round(s.nullCharge) + '/20）：近战命中会积累充能', '#FF8CD9'); setCd('annoyingvillagers_hv_null_weapon', 1); return; }
      const blades = Math.min(5, Math.floor(s.nullCharge / 20));
      s.nullCharge = 0;
      sndHv('elite_phase_release.ogg', 0.9); sndAv('electric_shoot.ogg', 0.8);
      vfx({ type: 'vortex', col: COL.violet, dur: 900 }); vfx({ type: 'flash', col: [16, 6, 28], dur: 500, a: 0.5 });
      vfx({ type: 'banner', col: COL.violet, dur: 1500, text: 'Null · 武器释放', sub: blades + ' 件虚空武器' });
      const p = g.player.pos, list = nearby(g, p[0], p[1] + 1, p[2], 18, (e) => e.hurt);
      const names = ['Null的剑', 'Null的镐', 'Null的锄', 'Null的斧', 'Null的铲'];
      for (let i = 0; i < blades; i++) {
        const t = list.length ? list[i % list.length].e : null;
        if (t) { hurt(g, t, 7); burst(g, t.pos[0], t.pos[1] + 1.2, t.pos[2], COL.violet, 18, 0.28, 'critical'); launch(g, t, 0, 0.35, 0); }
        api.message('▶ 释放 ' + names[Math.min(4, i)], '#C58CFF');
      }
      for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; pc(g, 'effect', p[0] + Math.cos(a) * 1.4, p[1] + 1 + (rnd() - 0.5), p[2] + Math.sin(a) * 1.4, 0, 0.05, 0, i % 2 ? COL.violet : COL.pink); }
    } };
    SP.annoyingvillagers_hv_null_weapon = SELF;

    function nullSlash(cd, dmg) {
      return { name: '虚空裂斩', cd: cd, run: function (g) {
        const p = g.player.pos, lk = look(g); sndAv('electric_shoot.ogg', 0.7); vfx({ type: 'cross', col: COL.violet, dur: 480, angle: -0.9, spread: 1.5, size: 0.34 });
        let n = 0; for (let d = 1.5; d <= 9; d += 1.5) { const x = p[0] + lk[0] * d, z = p[2] + lk[2] * d, y = p[1] + 1.2 + lk[1] * d; pc(g, 'effect', x, y, z, 0, 0.03, 0, COL.violet); for (const o of nearby(g, x, y, z, 1.9, (e) => e.hurt)) { if (hurt(g, o.e, dmg)) { n++; burst(g, o.e.pos[0], o.e.pos[1] + 1, o.e.pos[2], COL.violet, 14, 0.25, 'critical'); launch(g, o.e, 0, 0.4, 0); } } }
        api.message('虚空裂斩：命中 ' + n + ' 个敌人', '#B58CFF');
      } };
    }

    // ---- HV：恶魔电压掠夺者之刃 ----
    SK.annoyingvillagers_hv_demoniac_voltage_reaver = { name: '恶魔电压斩', cd: 8, run: function (g) {
      if (isAwake()) {
        setCd('annoyingvillagers_hv_demoniac_voltage_reaver', 3);
        sndAv('entity/hit/clash' + (5 + Math.floor(rnd() * 10)) + '.ogg', 0.9); vfx({ type: 'shield', col: COL.crimson, dur: 800 }); vfx({ type: 'sparkle', col: COL.crimson, dur: 700 });
        try { g.player.addEffect('resistance', 0, 40); } catch (e) { }
        let n = 0; const p = g.player.pos; for (const o of nearby(g, p[0], p[1] + 1, p[2], 4.5, (e) => e.hurt)) { hurt(g, o.e, 9); launch(g, o.e, 0, 0.5, 0); n++; burst(g, o.e.pos[0], o.e.pos[1] + 1, o.e.pos[2], COL.crimson, 12, 0.25, 'critical'); }
        api.message('蛇刃防御：反击周围 ' + n + ' 个敌人', '#FF6B7A'); return;
      }
      const p = g.player.pos, lk = look(g); sndAv('electric_shoot.ogg', 0.9); sndAv('ender_shot.ogg', 0.7);
      vfx({ type: 'cross', col: COL.crimson, dur: 560, angle: -0.7, spread: 1.4, size: 0.4 }); vfx({ type: 'bolt', col: COL.crimson, dur: 420, x0: -40, y0: -10, x1: 60, y1: 10 });
      let n = 0;
      for (let d = 1.5; d <= 10; d += 1.4) {
        const x = p[0] + lk[0] * d, z = p[2] + lk[2] * d, y = p[1] + 1.2 + lk[1] * d;
        pc(g, 'effect', x, y, z, 0, 0.04, 0, COL.crimson); pc(g, 'effect', x, y, z, 0.04, 0, 0.04, COL.violet);
        if (rnd() < 0.35) pc(g, 'flame', x, y, z, 0, 0.03, 0);
        for (const o of nearby(g, x, y, z, 2.0, (e) => e.hurt)) { if (hurt(g, o.e, 12)) { n++; burst(g, o.e.pos[0], o.e.pos[1] + 1, o.e.pos[2], COL.crimson, 18, 0.3, 'critical'); if (rnd() < 0.4) bolt(g, o.e.pos[0], o.e.pos[1], o.e.pos[2]); } }
      }
      api.message('恶魔电压斩：命中 ' + n + ' 个敌人', '#FF5C70');
    } };
    SP.annoyingvillagers_hv_demoniac_voltage_reaver = { name: '第二形态 · 解放', cd: 60, run: function (g) {
      ST().awakenUntil = now() + 30000;
      sndHv('entity/elite_herobrine/second_form_release.ogg', 1.0); sndHv('elite_form_transform.ogg', 0.9); sndAv('electric_shoot.ogg', 0.9);
      vfx({ type: 'flash', col: COL.crimson, dur: 800, a: 0.6 }); vfx({ type: 'cross', col: COL.crimson, dur: 900, angle: -0.7, spread: 1.5, size: 0.5 }); vfx({ type: 'vortex', col: COL.crimson, dur: 1400 });
      vfx({ type: 'banner', col: COL.crimson, dur: 2400, text: '第二形态 · 恶魔电压掠夺者', sub: '30 秒内攻击附带蛇刃雷电；右键 = 蛇刃防御' });
      const p = g.player.pos; burst(g, p[0], p[1] + 1, p[2], COL.crimson, 46, 0.4, 'explosion'); ringP(g, p[0], p[1] + 0.2, p[2], 3.5, COL.crimson, 44);
      for (const o of nearby(g, p[0], p[1] + 1, p[2], 6, (e) => e.hurt)) { hurt(g, o.e, 6); launch(g, o.e, 0, 0.5, 0); }
      api.message('第二形态已解放！30 秒内攻击附带雷电伤害', '#FF5C70');
    } };

    // ---- HV：黑锤 ----
    SK.annoyingvillagers_hv_obsidian_sledgehammer = { name: '毁灭重击', cd: 15, run: function (g) {
      const p = g.player.pos, lk = look(g), tx = p[0] + lk[0] * 2.8, tz = p[2] + lk[2] * 2.8;
      sndHv('entity/elite_herobrine/sledge_hammer.ogg', 1.0); sndAv('ground_slam1.ogg', 0.9); sndAv('heavy_hit.ogg', 0.9);
      vfx({ type: 'crack', col: COL.purple, dur: 850 }); vfx({ type: 'ring', col: COL.violet, dur: 650, oy: 50, maxR: 0.52, ratio: 0.28, spikes: 26 }); vfx({ type: 'flash', col: [16, 6, 28], dur: 400, a: 0.4 });
      let n = 0;
      for (const o of nearby(g, tx, p[1] + 1, tz, 4.8, (e) => e.hurt)) {
        const e = o.e; hurt(g, e, 18); launch(g, e, 0, 0.85, 0); setTimeout(function () { try { if (!e.dead) launch(g, e, 0, -1.3, 0); } catch (err) { } }, 380); n++;
        burst(g, e.pos[0], e.pos[1] + 1, e.pos[2], COL.purple, 20, 0.3, 'explosion');
      }
      burst(g, tx, p[1] + 0.3, tz, COL.dark, 44, 0.38, 'poof'); ringP(g, tx, p[1] + 0.15, tz, 3.2, COL.violet, 40);
      api.message('毁灭重击：把 ' + n + ' 个敌人砸入地面', '#C58CFF');
    } };
    SP.annoyingvillagers_hv_obsidian_sledgehammer = { name: '重力冲击', cd: 60, run: function (g) {
      const p = g.player.pos; sndAv('heavy_attack_start.ogg', 0.9); sndAv('ground_slam2.ogg', 1.0); sndHv('entity/elite_herobrine/sledge_hammer.ogg', 0.8);
      vfx({ type: 'ring', col: COL.violet, dur: 1000, maxR: 0.8, ratio: 0.3, thick: 0.045, spikes: 36 }); vfx({ type: 'vortex', col: COL.dark, dur: 1300 }); vfx({ type: 'crack', col: COL.violet, dur: 1000 });
      vfx({ type: 'banner', col: COL.violet, dur: 1700, text: '重力冲击', sub: '万物坠地' });
      let n = 0;
      for (const o of nearby(g, p[0], p[1] + 1, p[2], 13, (e) => e.hurt)) {
        const e = o.e, dx = p[0] - e.pos[0], dz = p[2] - e.pos[2], d = Math.hypot(dx, dz) || 1;
        hurt(g, e, 9); launch(g, e, dx / d * 0.25, -1.35, dz / d * 0.25); n++;
        burst(g, e.pos[0], e.pos[1] + 1.5, e.pos[2], COL.violet, 16, 0.2, 'portal');
      }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ringP(g, p[0] + Math.cos(a) * 4, p[1] + 0.15, p[2] + Math.sin(a) * 4, 1.2, COL.violet, 12); }
      api.message('重力冲击：' + n + ' 个敌人被强行拉向地面', '#C58CFF');
    } };

    // ---- HV：末影之盾 ----
    SK.annoyingvillagers_hv_ender_aegis = { name: '格挡 / 集中冲击波', cd: 4, run: function (g) {
      const s = ST();
      if (isSecond()) {
        setCd('annoyingvillagers_hv_ender_aegis', 4);
        const p = g.player.pos, lk = look(g); sndHv('laser_blast_2.ogg', 0.8); vfx({ type: 'beam', col: COL.cyan, dur: 600, x0: 0, y0: 0.82, x1: 0, y1: -8, w: 0.075 });
        let n = 0; for (let d = 2; d <= 16; d += 1.6) { const x = p[0] + lk[0] * d, z = p[2] + lk[2] * d, y = p[1] + 1.2 + lk[1] * d; for (const o of nearby(g, x, y, z, 2, (e) => e.hurt)) { if (hurt(g, o.e, 14)) { n++; burst(g, o.e.pos[0], o.e.pos[1] + 1, o.e.pos[2], COL.cyan, 14, 0.25, 'critical'); } } }
        api.message('第二形态：集中冲击波贯穿 ' + n + ' 个敌人', '#7FE8FF'); return;
      }
      if (s.aegisCharge >= 100) {
        s.aegisCharge = 0; s.secondUntil = now() + 30000; s.guardUntil = now() + 30000;
        sndHv('elite_form_transform.ogg', 0.9); sndHv('elite_phase_release.ogg', 0.9);
        vfx({ type: 'shield', col: COL.cyan, dur: 1100 }); vfx({ type: 'flashLight', col: COL.cyan, dur: 700, a: 0.55 }); vfx({ type: 'banner', col: COL.cyan, dur: 2300, text: '末影之盾 · 第二形态', sub: '30 秒内格挡伤害 · 右键释放集中冲击波' });
        api.message('神盾充能已满：进入第二形态 30 秒！', '#7FE8FF'); return;
      }
      s.guardUntil = now() + 3500;
      vfx({ type: 'shield', col: COL.cyan, dur: 900 }); sndAv('entity/hit/clash' + (10 + Math.floor(rnd() * 10)) + '.ogg', 0.6);
      api.message('末影之盾格挡中（3.5 秒）：格挡伤害为护盾充能（' + Math.round(s.aegisCharge) + '/100）', '#7FE8FF');
    } };
    SP.annoyingvillagers_hv_ender_aegis = { name: '宙斯盾冲击', cd: 2, run: function (g) {
      const s = ST();
      if (s.aegisCharge < 40) { api.message('神盾充能不足（' + Math.round(s.aegisCharge) + '/40）：格挡伤害可充能', '#AAAAAA'); setCd('R:annoyingvillagers_hv_ender_aegis', 1); return; }
      s.aegisCharge -= 40;
      const p = g.player.pos; sndHv('entity/dragon/thunder_shoot.ogg', 0.7); sndHv('laser_blast_2.ogg', 0.8);
      vfx({ type: 'shield', col: COL.cyan, dur: 750 }); vfx({ type: 'ring', col: COL.cyan, dur: 700, oy: 30, maxR: 0.6, ratio: 0.35, spikes: 32 });
      let n = 0; for (const o of nearby(g, p[0], p[1] + 1, p[2], 8, (e) => e.hurt)) { const e = o.e, dx = e.pos[0] - p[0], dz = e.pos[2] - p[2], d = Math.hypot(dx, dz) || 1; hurt(g, e, 12); launch(g, e, dx / d * 0.9, 0.5, dz / d * 0.9); n++; burst(g, e.pos[0], e.pos[1] + 1, e.pos[2], COL.cyan, 16, 0.25, 'critical'); }
      api.message('宙斯盾冲击：震退 ' + n + ' 个敌人', '#7FE8FF');
    } };

    // ---- HV：Him 末影之眼 ----
    SK.annoyingvillagers_hv_herobrine_ender_eye = { name: '暗影黑曜石柱 · 三连', cd: 20, run: function (g) {
      const p = g.player.pos, lk = look(g), list = nearby(g, p[0] + lk[0] * 6, p[1] + 1, p[2] + lk[2] * 6, 18, (e) => e.hurt);
      sndHv('portal_summon.ogg', 0.7); sndAv('ob_place2.ogg', 0.8);
      vfx({ type: 'pillar', col: COL.violet, dur: 850, n: 3, jitter: true }); vfx({ type: 'flash', col: [16, 6, 28], dur: 400, a: 0.4 });
      for (let i = 0; i < 3; i++) {
        const t = list[i] ? list[i].e : null;
        if (t) { hurt(g, t, 10); launch(g, t, 0, 0.7, 0); burst(g, t.pos[0], t.pos[1] + 0.5, t.pos[2], COL.violet, 22, 0.3, 'poof'); ringP(g, t.pos[0], t.pos[1] + 0.2, t.pos[2], 1.8, COL.violet, 20); }
        else { const a = (i - 1) * 0.5, x = p[0] + lk[0] * 8 - lk[2] * a * 4, z = p[2] + lk[2] * 8 + lk[0] * a * 4; burst(g, x, p[1] + 0.5, z, COL.violet, 22, 0.3, 'poof'); ringP(g, x, p[1] + 0.2, z, 1.8, COL.violet, 20); }
      }
      api.message('发射 3 根暗影黑曜石柱！', '#C58CFF');
    } };
    SP.annoyingvillagers_hv_herobrine_ender_eye = SELF;

    // ---- HV：附魔末影珍珠 / 转运体片段 / Herobrine 披风 ----
    function tpForward(g, dist, col, withShield) {
      const p = g.player.pos, lk = look(g), tx = p[0] + lk[0] * dist, tz = p[2] + lk[2] * dist;
      const oy = (g.world && g.world.minY) || 0, pyApi = p[1] + oy;
      let ty = null;
      try { ty = api.world.surfaceY(Math.floor(tx), Math.floor(tz)); } catch (e) { ty = null; }
      if (typeof ty !== 'number' || !isFinite(ty) || Math.abs(ty - pyApi) > 80) ty = pyApi;
      burst(g, p[0], p[1] + 1, p[2], COL.purple, 26, 0.3, 'portal');
      try { api.player.teleport(tx, ty + 1, tz); } catch (e) { }
      try { g.player.addEffect('slow_falling', 0, 120); } catch (e) { }
      if (withShield) { try { g.player.addEffect('resistance', 0, 100); } catch (e) { } }
      burst(g, tx, ty - oy + 1, tz, col, 26, 0.3, 'portal');
    }
    SK.annoyingvillagers_hv_enchanted_ender_pearl = { name: '附魔传送', cd: 3, run: function (g) {
      sndHv('laser_blast_2.ogg', 0.3, 1.6); vfx({ type: 'flash', col: [16, 6, 28], dur: 300, a: 0.4 }); vfx({ type: 'sparkle', col: COL.purple, dur: 700 });
      tpForward(g, 12, COL.pink, false);
      api.message('附魔末影传送：忽略摔落伤害', '#C58CFF');
    } };
    SK.annoyingvillagers_hv_transporter_fragment = { name: '传送门', cd: 20, run: function (g) {
      sndHv('entity/portal_entity/portal_open_01.ogg', 0.9); sndHv('portal_transport.ogg', 0.9);
      vfx({ type: 'vortex', col: COL.gold, dur: 900 }); vfx({ type: 'flash', col: [16, 6, 28], dur: 500, a: 0.5 });
      tpForward(g, 14, COL.gold, true); ringP(g, g.player.pos[0], g.player.pos[1] + 0.2, g.player.pos[2], 2.2, COL.gold, 30);
      api.message('传送门：已传送到前方 14 格', '#FFD24A');
    } };
    // 右键与 R 共用同一技能的武器
    for (const k in SP) {
      if (SP[k] === SELF) SP[k] = SK[k];
      else if (typeof SP[k] === 'string' && SK[SP[k]]) SP[k] = SK[SP[k]];
    }

    // ---- 释放技能 ----
    function runSkill(id, sk) {
      const left = cdLeft(id);
      if (left > 0.05) { say('「' + sk.name + '」冷却中：' + left.toFixed(1) + ' 秒', '#AAAAAA'); return; }
      setCd(id, sk.cd || 1);
      const gg = live() || api.raw.game;
      try {
        if (gg && gg.player && gg.player.swing && String(id).indexOf('inventory_viewer') < 0) gg.player.swing();
        const act = id.indexOf('ender_aegis') >= 0 || id.indexOf('jessica_the_dark_shield') >= 0 ? 'guard' : id.indexOf('diamond_attractor') >= 0 ? 'pull' : id.indexOf('diamond_blaster') >= 0 ? 'push' : id.indexOf('obsidian_sledgehammer') >= 0 ? 'slam' : id.indexOf('ender_slayer_scythe') >= 0 ? (String(id).indexOf('R:') === 0 ? 'summon' : 'cleave') : id.indexOf('demoniac_voltage_reaver') >= 0 ? 'transform' : null;
        if (act && gg && gg.player) { gg.player.avAction = act; gg.player.avActionUntil = now() + (act === 'guard' ? 700 : 500); }
      } catch (e) { }
      try { sk.run(gg); } catch (e) { try { console.warn('[烦人的村民] 技能出错 ' + id, e); } catch (e2) { } }
    }
    // 注：api.message 只有两个参数（text,color），修正包装
    function say(text, color, icon) { try { api.message(text, color || '#FFFFFF'); } catch (e) { } }
    function cast(kind, key) {
      const g = live(); if (!g) return false;
      if (kind === 'R') {
        const sp = SP[key];
        if (sp) { runSkill(sp === SK[key] ? key : 'R:' + key, sp); return true; }
      }
      const sk = SK[key];
      if (sk) { runSkill(key, sk); return true; }
      return false;
    }

    api.on('use', function (ev) {
      const g = live(); if (!g) return;
      const key = ev.held && ev.held.item; if (!key || !SK[key]) return;
      ev.handled = true;
      if (g.ui && g.ui.screen) return;
      cast('use', key);
    });
    api.key('special', '烦人的村民：特殊攻击（R）', 'KeyR', function () {
      const g = live(); if (!g || (g.ui && g.ui.screen)) return;
      const key = heldKey(g); if (!key) { say('手里没有拿着烦人的村民武器', '#AAAAAA'); return; }
      if (!cast('R', key)) { if (SK[key]) cast('use', key); else say('这把武器没有特殊攻击', '#AAAAAA'); }
    });

    // ================= 普通攻击：刀光、命中音效、武器被动 =================
    const COLOR_BY = [
      [/attractor|ender_glaive|ender_aegis|herobrine/, COL.cyan], [/ruby|red_/, COL.red], [/jade/, COL.jade], [/golden/, COL.gold],
      [/shadow|obsidian|demon|ender_slayer|devil|null/, COL.violet], [/bedrock|iron|knife/, COL.gray], [/diamond/, COL.cyan]
    ];
    var AV_TRAIL = {"demoniac_voltage_reaver":[146,82,128],"diamond_armblade":[51,235,203],"diamond_attractor_sword":[51,235,203],"diamond_battleaxe":[51,235,203],"diamond_blaster_sword":[51,235,203],"diamond_chipped_longsword":[51,235,203],"diamond_claw":[51,235,203],"diamond_durandal":[51,235,203],"diamond_falchion":[51,235,203],"diamond_great_falchion":[51,235,203],"diamond_greataxe":[51,235,203],"diamond_greatsword":[51,235,203],"diamond_halberd":[51,235,203],"diamond_knife":[51,235,203],"diamond_knight_sword":[51,235,203],"diamond_laevateinn":[51,235,203],"diamond_longsword":[51,235,203],"diamond_moon_blade":[51,235,203],"diamond_sabre":[51,235,203],"diamond_sickle":[51,235,203],"diamond_warblade":[51,235,203],"double_diamond_glaive":[51,235,203],"ender_glaive":[146,82,128],"ender_slayer_scythe":[140,130,225],"golden_longsword":[253,255,118],"golden_moon_blade":[253,255,118],"hooked_diamond_sword":[51,235,203],"hooked_golden_sword":[253,255,118],"hooked_iron_sword":[216,216,216],"iron_cleaver":[216,216,216],"iron_longsword":[216,216,216],"iron_sickle":[216,216,216],"jade_sword":[102,470,406],"knife":[210,225,255],"null_axe":[0,0,0],"null_hoe":[0,0,0],"null_pickaxe":[0,0,0],"null_shovel":[0,0,0],"null_sword":[0,0,0],"red_diamond_sword":[146,82,128],"ruby_greatsword":[146,82,128],"ruby_longsword":[146,82,128],"twin_diamond_spear":[51,235,203],"warden_axe":[65,220,190]};
    function trailColorOf(key) { var n = key.replace(/^annoyingvillagers_(av|hv)_/, ''); var c = AV_TRAIL[n]; return (c && c.length >= 3) ? [c[0] | 0, c[1] | 0, c[2] | 0] : null; }
    function styleOf(key) { var tc = trailColorOf(key); if (tc) return tc; for (const p of COLOR_BY) if (p[0].test(key.replace(/^annoyingvillagers_(av|hv)_/, ''))) return p[1]; return COL.white; }
    function hasItem(g, key) {
      try { const inv = g.player.inv; for (const s of inv.slots) { if (s && ITEMS[s.id] && ITEMS[s.id].key === key) return true; } } catch (e) { }
      return false;
    }
    api.on('attack', function (ev) {
      const g = live(); if (!g) return;
      const key = heldKey(g); if (!key || (key.indexOf('annoyingvillagers_av_') !== 0 && key.indexOf('annoyingvillagers_hv_') !== 0)) return;
      const ent = ev.entity && ev.entity._e;
      const col = styleOf(key), heavy = /battleaxe|greataxe|mace|sledgehammer|bedrock|warblade|laevateinn|greatsword|glaive|scythe|reaver|cleaver/.test(key);
      const t = now();
      if (t - lastSwing > 130) {
        lastSwing = t; swingSnd(heavy);
        try { avSlashVfx(g, key, ent); } catch (e) { }
      }
      if (ent && t - lastHit > 75) { lastHit = t; hitSnd(heavy); vfx({ type: 'burst', col: col, dur: 260, ox: (rnd() - 0.5) * 40, oy: (rnd() - 0.5) * 30 }); }
      if (ent && ent.pos) burst(g, ent.pos[0], ent.pos[1] + 1.1, ent.pos[2], col, 9, 0.2, 'critical');
      const s = ST();
      if (isAwake() && key === 'annoyingvillagers_hv_demoniac_voltage_reaver' && ent) {
        const ex = ent, gx = g; bolt(g, ex.pos[0], ex.pos[1], ex.pos[2]); vfx({ type: 'bolt', col: COL.crimson, dur: 320, x0: (rnd() - 0.5) * 120, y0: -10, x1: (rnd() - 0.5) * 60, y1: 0 }); burst(g, ex.pos[0], ex.pos[1] + 1.2, ex.pos[2], COL.crimson, 16, 0.25, 'flame'); setTimeout(function () { if (!ex.dead) hurt(gx, ex, 4); }, 30);
      }
      if ((key === 'annoyingvillagers_hv_obsidian_weapon' || key === 'annoyingvillagers_hv_shadow_obsidian_weapon') && ent && rnd() < 0.25) {
        const ex = ent, gx = g; setTimeout(function () { if (!ex.dead) { hurt(gx, ex, 4); launch(gx, ex, 0, 0.35, 0); } }, 30);
        vfx({ type: 'pillar', col: key === 'annoyingvillagers_hv_obsidian_weapon' ? COL.purple : COL.violet, dur: 420, n: 1 }); sndAv('obsidian_hit.ogg', 0.7);
      }
      if (ent && hasItem(g, 'annoyingvillagers_hv_null_weapon') && s.nullCharge < 100) {
        s.nullCharge = Math.min(100, s.nullCharge + 8);
        if (s.nullCharge >= 20 && rnd() < 0.35) { const ex = ent, gx = g; burst(g, ex.pos[0], ex.pos[1] + 1.2, ex.pos[2], COL.violet, 8, 0.2, 'critical'); setTimeout(function () { if (!ex.dead) hurt(gx, ex, 2); }, 30); }
      }
    });
    let lastSwing = 0, lastHit = 0;

    // 玩家受伤：末影之盾格挡充能
    api.on('playerDamage', function (ev) {
      const g = live(); if (!g) return;
      const s = ST();
      if ((s.guardUntil > now() || isSecond()) && heldKey(g) === 'annoyingvillagers_hv_ender_aegis') {
        {
          const blocked = Math.max(0, +ev.amount || 0) * 0.7;
          if (blocked > 0) {
            ev.amount = (+ev.amount || 0) - blocked;
            if (!isSecond()) s.aegisCharge = Math.min(100, s.aegisCharge + blocked * 9);
            vfx({ type: 'shield', col: COL.cyan, dur: 360 }); try { g.player.avAction = 'guard'; g.player.avActionUntil = now() + 300; } catch (e) { }
            if (!isSecond() && s.aegisCharge >= 100) say('神盾充能已满！右键进入第二形态', '#7FE8FF');
          }
        }
      }
    });

    // ================= 每 tick：持续型终极技 =================
    let tickN = 0;
    api.on('tick', function () {
      const g = live(); if (!g) return;
      tickN++;
      const s = ST(), p = g.player.pos, t = now();
      if (isDragon()) {
        if (tickN % 3 === 0) {
          const a = tickN * 0.12, cx = p[0] + Math.cos(a) * 5, cz = p[2] + Math.sin(a) * 5, cy = p[1] + 5 + Math.sin(a * 1.7) * 1.2;
          for (let i = 0; i < 3; i++) pc(g, 'effect', cx + (rnd() - 0.5) * 2.5, cy + (rnd() - 0.5), cz + (rnd() - 0.5) * 2.5, 0, -0.02, 0, i % 2 ? COL.violet : COL.pink);
        }
        if (t >= s.dragonNext) {
          s.dragonNext = t + 1200;
          const list = nearby(g, p[0], p[1] + 1, p[2], 26, (e) => e.hurt && e.T && e.T.hostile);
          if (list.length) {
            const e = list[0].e; hurt(g, e, 10); bolt(g, e.pos[0], e.pos[1], e.pos[2]);
            burst(g, e.pos[0], e.pos[1] + 1.2, e.pos[2], COL.violet, 24, 0.32, 'critical'); ringP(g, e.pos[0], e.pos[1] + 0.2, e.pos[2], 2.2, COL.violet, 22);
            sndHv('entity/dragon/thunder_shoot.ogg', 0.55);
          }
        }
      } else if (s.dragonUntil) { s.dragonUntil = 0; say('末影龙已返回', '#AAAAAA'); }
      if (s.awakenUntil > t && tickN % 3 === 0) {
        for (let i = 0; i < 2; i++) { const a = rnd() * TAU, r = 1.2 + rnd() * 1.2; pc(g, 'effect', p[0] + Math.cos(a) * r, p[1] + rnd() * 2.2, p[2] + Math.sin(a) * r, 0, 0.03, 0, i ? COL.crimson : COL.violet); }
      }
      if (s.secondUntil > t && tickN % 3 === 0) {
        const a = tickN * 0.2; for (let i = 0; i < 2; i++) { const an = a + i * PI; pc(g, 'effect', p[0] + Math.cos(an) * 1.1, p[1] + 1 + Math.sin(a * 2) * 0.5, p[2] + Math.sin(an) * 1.1, 0, 0.03, 0, COL.cyan); }
      }
      if (tickN % 10 === 0 && s.cd) { for (const k in s.cd) if (s.cd[k] < t - 60000) delete s.cd[k]; }
    });

    // ================= HUD：技能条、充能条、终极技计时、屏幕特效、触屏按钮 =================
    let btnRects = [];
    let talkEnt = null;
    function fmtCd(sec) { return sec >= 10 ? Math.ceil(sec) + 's' : sec.toFixed(1) + 's'; }
    function drawAura(c, W, H, t, col, strength) {
      const S0 = Math.min(W, H), cx = W / 2, cy = H / 2; c.save(); c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const a = t / 700 + i * 2.1, rx = S0 * (0.34 + i * 0.035), ry = S0 * (0.3 + i * 0.02);
        c.beginPath(); c.ellipse(cx, cy + S0 * 0.02, rx, ry, 0.2, a, a + 1.1); c.lineWidth = Math.max(1.5, S0 * 0.014); c.strokeStyle = rgba(col, 0.28 * strength); glow(c, col, 22); c.stroke();
        c.beginPath(); c.ellipse(cx, cy + S0 * 0.02, rx * 0.97, ry * 0.97, 0.2, a + PI, a + PI + 0.8); c.lineWidth = Math.max(1, S0 * 0.008); c.strokeStyle = rgba([255, 255, 255], 0.2 * strength); c.stroke();
      }
      const g2 = c.createRadialGradient(cx, cy, S0 * 0.3, cx, cy, S0 * 0.8);
      g2.addColorStop(0, rgba(col, 0)); g2.addColorStop(1, rgba(col, (0.14 + 0.05 * Math.sin(t / 160)) * strength)); c.fillStyle = g2; c.fillRect(0, 0, W, H);
      c.restore(); noGlow(c);
    }
    function drawAuraTop(c, W, H, t, col) {
      c.save(); c.globalCompositeOperation = 'lighter';
      const g2 = c.createLinearGradient(0, 0, 0, H * 0.3); g2.addColorStop(0, rgba(col, 0.2 + 0.06 * Math.sin(t / 200))); g2.addColorStop(1, rgba(col, 0)); c.fillStyle = g2; c.fillRect(0, 0, W, H * 0.3);
      c.restore(); noGlow(c);
    }
    function drawBanner(c, ui, f, k) {
      const W = ui.width, H = ui.height, col = f.col || COL.cyan, e = Math.min(1, k * 5), al = k < 0.75 ? 1 : Math.max(0, (1 - k) * 4), cy = Math.round(H * (f.y === undefined ? 0.28 : f.y));
      c.save(); c.globalCompositeOperation = 'source-over';
      const gr = c.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.globalAlpha = al * 0.9; c.fillStyle = gr; c.fillRect(0, cy - 24, W, 48); c.globalAlpha = 1;
      c.globalCompositeOperation = 'lighter';
      for (const yy of [cy - 24, cy + 24]) { const g2 = c.createLinearGradient(0, 0, W, 0); g2.addColorStop(0, rgba(col, 0)); g2.addColorStop(0.5, rgba(col, al * 0.95)); g2.addColorStop(1, rgba(col, 0)); c.fillStyle = g2; c.fillRect(W * 0.08, yy, W * 0.84 * e, 1.5); }
      noGlow(c); c.restore();
      c.save(); const sc = 1.3 + (1 - e) * 0.6; c.translate(W / 2, cy - 12); c.scale(sc, sc); c.globalAlpha = al;
      c.shadowColor = 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')'; c.shadowBlur = 14;
      ui.centerText(f.text, 0, -5, '#FFFFFF');
      c.restore();
      if (f.sub) { c.save(); c.globalAlpha = al * 0.9; c.fillStyle = '#D8DCE8'; ui.centerText(f.sub, Math.round(W / 2), cy + 12, '#D8DCE8'); c.restore(); }
    }
    api.on('hud', function (ui) {
      uiRef = { w: ui.width, h: ui.height };
      const g = live();
      if (!g || !g.player || !g.world) { btnRects = []; return; }
      const c = ui.ctx, W = ui.width, H = ui.height, t = now(), s = ST();
      const screen = g.ui && g.ui.screen;
      const held = heldKey(g);
      const TC = g.ui && g.ui.touch; const touch = !!(TC && TC.on && TC.on());
      btnRects = [];
      talkEnt = (g.targetEntity && g.targetEntity.isAvNpc) ? g.targetEntity : null;
      if (!screen) {
        // Boss 施法前摇进度条（顶部居中）
        try {
          var cb = null, cbd = 40;
          for (var bi = 0; bi < g.entities.length; bi++) { var be = g.entities[bi]; if (be && be.isAvNpc && be.castT > 0 && be.castTotal > 0) { var bd2 = Math.hypot(be.pos[0] - g.player.pos[0], be.pos[2] - g.player.pos[2]); if (bd2 < cbd) { cbd = bd2; cb = be; } } }
          if (cb) {
            var bp = clamp(1 - cb.castT / cb.castTotal, 0, 1), bw = Math.min(340, W * 0.48), bx0 = (W - bw) / 2, by0 = 26, bcol = cb.npcId === 'herobrine' ? '#ff465a' : '#c878ff';
            c.save(); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(bx0 - 4, by0 - 4, bw + 8, 16);
            c.fillStyle = bcol; c.fillRect(bx0, by0, bw * bp, 8);
            c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1; c.strokeRect(bx0 - 0.5, by0 - 0.5, bw + 1, 9);
            c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.shadowColor = '#000'; c.shadowBlur = 4;
            var bnm = (cb.npc && cb.npc.cn) || 'Boss';
            c.fillText((cb.castKind === 'god' ? '神力蓄力 · ' : '技能蓄力 · ') + bnm + '  ' + Math.round(bp * 100) + '%', W / 2, by0 - 8);
            c.restore();
          }
        } catch (e) { }
        if (s.awakenUntil > t) drawAura(c, W, H, t, COL.crimson, 0.9);
        if (s.secondUntil > t) drawAura(c, W, H, t, COL.cyan, 0.8);
        if (s.dragonUntil > t) drawAuraTop(c, W, H, t, COL.violet);
        for (let i = fx.length - 1; i >= 0; i--) {
          const f = fx[i], k = (t - f.t0) / f.dur;
          if (k >= 1) { fx.splice(i, 1); continue; }
          if (k < 0) continue;
          if (f.type === 'banner') drawBanner(c, ui, f, k);
          else drawFx(c, ui, f, k);
        }
      }
      if (screen) return;
      // ---- 技能/充能面板（左侧）----
      const sk = held && SK[held], sp = held && SP[held], spDiff = sp && sp !== sk;
      let y = Math.round(H * (touch ? 0.2 : 0.5)), ringRatio = 0;
      const px = 6, pw = Math.min(150, Math.round(W * 0.46));
      const panel = (title, col, ratio, right) => {
        ringRatio = clamp(ratio, 0, 1);
        c.save(); c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(8,10,18,0.62)'; c.fillRect(px, y, pw, 26);
        c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(px, y + 25, pw, 1);
        c.fillStyle = col; c.fillRect(px, y, 2, 26);
        c.fillStyle = 'rgba(255,255,255,0.10)'; c.fillRect(px + 2, y + 20, pw - 2, 3);
        c.fillStyle = col; c.fillRect(px + 2, y + 20, (pw - 2) * ringRatio, 3);
        c.restore();
        ui.text(title, px + 6, y + 3, '#FFFFFF');
        if (right) ui.text(right, px + pw - 4 - ui.textWidth(right), y + 3, '#D8D8D8');
        y += 31;
      };
      if (held && sk) {
        const left = cdLeft(held), ok = left <= 0.05;
        panel((ok ? '◆ ' : '◇ ') + sk.name + (ok ? '' : '  ' + fmtCd(left)), ok ? 'rgb(120,220,255)' : 'rgb(110,120,140)', ok ? 1 : 1 - clamp(left / (sk.cd || 1), 0, 1), sp === sk ? '右键/R' : '右键');
      }
      if (held && spDiff) {
        const left = cdLeft('R:' + held), ok = left <= 0.05;
        panel((ok ? '★ ' : '☆ ') + sp.name + (ok ? '' : '  ' + fmtCd(left)), ok ? 'rgb(255,190,80)' : 'rgb(120,110,100)', ok ? 1 : 1 - clamp(left / (sp.cd || 1), 0, 1), 'R');
      }
      if (hasItem(g, 'annoyingvillagers_hv_null_weapon')) panel('Null充能 ' + Math.round(s.nullCharge) + ' / 100', s.nullCharge >= 20 ? 'rgb(190,120,255)' : 'rgb(110,90,140)', s.nullCharge / 100, s.nullCharge >= 20 ? '可释放' : '');
      if (hasItem(g, 'annoyingvillagers_hv_ender_aegis')) panel('神盾充能 ' + Math.round(s.aegisCharge) + ' / 100', isSecond() ? 'rgb(90,220,255)' : 'rgb(120,170,220)', s.aegisCharge / 100, isSecond() ? '第二形态 ' + Math.ceil((s.secondUntil - t) / 1000) + 's' : (s.aegisCharge >= 100 ? '可解放' : ''));
      // 终极技计时（左上）
      let ty = 8;
      if (s.awakenUntil > t) { const r = clamp((s.awakenUntil - t) / 30000, 0, 1); c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(60,8,16,0.65)'; c.fillRect(px, ty, pw, 16); c.fillStyle = 'rgba(255,70,90,0.9)'; c.fillRect(px, ty + 14, pw * r, 2); c.restore(); ui.text('恶魔电压 · 第二形态 ' + Math.ceil((s.awakenUntil - t) / 1000) + 's', px + 4, ty + 4, '#FFD0D6'); ty += 20; }
      if (s.dragonUntil > t) { const r = clamp((s.dragonUntil - t) / 90000, 0, 1); c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(30,10,50,0.65)'; c.fillRect(px, ty, pw, 16); c.fillStyle = 'rgba(190,120,255,0.9)'; c.fillRect(px, ty + 14, pw * r, 2); c.restore(); ui.text('末影龙 · 存在中 ' + Math.ceil((s.dragonUntil - t) / 1000) + 's', px + 4, ty + 4, '#E2C8FF'); ty += 20; }
      if (s.secondUntil > t) { const r = clamp((s.secondUntil - t) / 30000, 0, 1); c.save(); c.globalCompositeOperation = 'source-over'; c.fillStyle = 'rgba(8,36,50,0.65)'; c.fillRect(px, ty, pw, 16); c.fillStyle = 'rgba(90,220,255,0.9)'; c.fillRect(px, ty + 14, pw * r, 2); c.restore(); ui.text('末影之盾 · 第二形态 ' + Math.ceil((s.secondUntil - t) / 1000) + 's', px + 4, ty + 4, '#C8F4FF'); ty += 20; }
      // ---- 屏幕操作按钮：触屏常驻右侧【技能】【特殊】圆钮 + 右上角【模组】入口；桌面端也可点击 ----
      const L0 = touch && TC && TC.L ? TC.L : null;
      const bs = touch ? Math.max(40, Math.round(((L0 && L0.B) || 40) * 1.08)) : Math.round(Math.min(W, H) * 0.09);
      let byBottom;
      let bx = Math.round(W - bs - 10);
      if (touch) {
        // 放在引擎自带攻击/交互/跳跃按钮组的左侧空白处，避免重叠导致看不见/点不到
        const ax = L0 && ((L0.attack && L0.attack.x) || (L0.use && L0.use.x)) || (W - bs - 10);
        bx = Math.max(8, Math.round(ax - bs - 12));
        const jy = (L0 && L0.jump && L0.jump.y) || Math.round(H * 0.6);
        byBottom = Math.max(Math.round(H * 0.34), Math.round(jy - bs - 14));
      } else byBottom = Math.round(H * 0.58);
      const buttons = [];
      if (held && sk && sp && sp !== sk) {
        buttons.push({ action: 'R', r: { x: bx, y: byBottom - bs - 8, w: bs, h: bs }, cdId: 'R:' + held, sk: sp, text: '特殊', col: [255, 190, 80], icon: '★' });
        buttons.push({ action: 'use', r: { x: bx, y: byBottom, w: bs, h: bs }, cdId: held, sk: sk, text: '技能', col: [120, 220, 255], icon: '◆' });
      } else if (held && (sk || sp)) {
        const one = sp || sk;
        buttons.push({ action: sp ? 'R' : 'use', r: { x: bx, y: byBottom, w: bs, h: bs }, cdId: (sp === sk ? held : sp ? 'R:' + held : held), sk: one, text: sp === sk ? '技能' : (sp ? '特殊' : '技能'), col: sp === sk ? [120, 220, 255] : [255, 190, 80], icon: sp === sk ? '◆' : '★' });
      }
      if (touch && talkEnt && !screen) {
        const nmT = (talkEnt.npc && talkEnt.npc.cn) ? talkEnt.npc.cn : (talkEnt.npcId === 'villager' ? '战斗村民' : 'NPC');
        buttons.push({ action: 'talk', r: { x: bx, y: byBottom - buttons.length * (bs + 8), w: bs, h: bs }, cdId: '__talk', sk: { name: nmT.slice(0, 4), cd: 0 }, text: '交互', col: [110, 255, 160], icon: '❖' });
      }
      for (const b of buttons) {
        const r = b.r, cx0 = r.x + r.w / 2, cy0 = r.y + r.h / 2, rad = r.w / 2 - 2, left = cdLeft(b.cdId), ok = left <= 0.05, col = b.col;
        btnRects.push({ action: b.action, x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 8 });
        c.save(); c.globalCompositeOperation = 'source-over';
        c.beginPath(); c.arc(cx0, cy0, rad, 0, TAU);
        const gr = c.createRadialGradient(cx0, cy0 - rad * 0.3, 2, cx0, cy0, rad);
        gr.addColorStop(0, ok ? 'rgba(44,62,96,0.94)' : 'rgba(24,26,36,0.94)'); gr.addColorStop(1, 'rgba(6,8,14,0.95)'); c.fillStyle = gr; c.fill();
        c.lineWidth = Math.max(2, rad * 0.1); c.strokeStyle = ok ? 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.95)' : 'rgba(100,106,124,0.85)';
        c.shadowColor = ok ? 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',0.85)' : 'transparent'; c.shadowBlur = ok ? 12 : 0; c.stroke();
        c.shadowBlur = 0; c.shadowColor = 'transparent';
        if (!ok) {
          const frac = clamp(left / (b.sk.cd || 1), 0, 1);
          c.beginPath(); c.moveTo(cx0, cy0); c.arc(cx0, cy0, Math.max(2, rad - 3), -PI / 2, -PI / 2 + TAU * frac); c.closePath(); c.fillStyle = 'rgba(0,0,0,0.58)'; c.fill();
        }
        c.restore();
        const nm = b.sk.name.length > 4 ? b.sk.name.slice(0, 4) : b.sk.name;
        ui.centerText(ok ? nm : fmtCd(left), Math.round(cx0), Math.round(cy0 - 11), ok ? '#FFFFFF' : '#D0D4E0');
        ui.centerText(b.icon + ' ' + b.text, Math.round(cx0), Math.round(cy0 + 4), 'rgb(' + col[0] + ',' + col[1] + ',' + col[2] + ')');
      }
      // 右上角「模组」按钮（触屏常驻：不拿武器也能开菜单）
      if (touch || (typeof TouchDevice !== 'undefined' && TouchDevice && TouchDevice.touch)) {
        const ts = (L0 && L0.pause && L0.pause.h) || Math.round(Math.min(W, H) * 0.075);
        const gp = (L0 && L0.gp) || 4;
        const viewL = (L0 && L0.view && L0.view.x) || (W - 4 - 3 * ts - 2 * gp);
        const leftOf = (L0 && L0.f3 && L0.f3.x) || (L0 && L0.emote && L0.emote.x) || (viewL - 2 * ts - 2 * gp);
        const mw = Math.max(ts, ui.textWidth('模组') + 14), mh = ts, mx = Math.round(leftOf - gp - mw), my = 4;
        btnRects.push({ action: 'mod', x: mx - 3, y: my - 3, w: mw + 6, h: mh + 6 });
        c.save(); c.globalCompositeOperation = 'source-over';
        c.fillStyle = 'rgba(20,22,32,0.75)'; c.fillRect(mx, my, mw, mh);
        c.strokeStyle = 'rgba(255,205,90,0.92)'; c.lineWidth = 1.5; c.strokeRect(mx + 0.75, my + 0.75, mw - 1.5, mh - 1.5);
        c.restore();
        ui.centerText('模组', Math.round(mx + mw / 2), Math.round(my + (mh - 8) / 2), '#FFD46E');
      }
    });
    function openNpcMenu(e) {
      const nm = (e.npc && e.npc.cn) || (e.npcId === 'villager' ? '战斗村民' : 'Herobrine 战士');
      const hp = Math.max(0, Math.ceil(e.health || 0)) + ' / ' + Math.round(e.maxHealth || e.health || 0);
      const hostile = e.npcId !== 'villager';
      const lines = [
        '名称：' + nm,
        '生命：' + hp,
        '阵营：' + (hostile ? 'Herobrine 入侵者（敌对）' : '村民守卫（会攻击 Herobrine 阵营）'),
        '武器：' + ((e.npc && e.npc.weapon) ? e.npc.weapon.replace('annoyingvillagers_', '') : '钻石长剑'),
        '招式：原版 RigCombatStyle 五段连击' + (e.npcId === 'herobrine' ? ' + 15 种神之能力' : '')
      ];
      api.menu({ title: '查看 · ' + nm, lines: lines, buttons: [{ label: '关闭', onClick: function () { api.closeMenu(); } }] });
    }
    function openSkillBook() {
      api.menu({ title: '烦人的村民 · 武器图鉴', lines: [
        '右键 = 武器技能；R = 特殊攻击（相同或独立技能）',
        '钻石吸引剑：万象吸引 · 钻石爆破剑：排斥冲击',
        '钩剑：夺械钩索 · 钻石爪：净蚀 · 暗黑盾：暗黑壁垒',
        '蛇刃长枪/镰斧/黑曜石/Null/恶魔电压等各有独立技能',
        '部分终极技（如镰斧召龙）在屏幕左上显示剩余时间',
        '触屏：右侧【技能】= 右键技能，【特殊】= R 键终极技'
      ], buttons: [
        { label: '返回模组菜单', onClick: function () { openModMenu(); } },
        { label: '关闭', onClick: function () { api.closeMenu(); } }
      ] });
    }
    function openModMenu() {
      const g = live(); if (!g) return;
      const key = heldKey(g), sk = key && SK[key], sp = key && SP[key];
      const lines = [];
      if (key && sk) {
        lines.push('当前武器：' + itName(key));
        if (sp && sp !== sk) { lines.push('右键技能「' + sk.name + '」' + (sk.cd ? ' 冷却 ' + sk.cd + ' 秒' : '')); lines.push('R 键特殊「' + sp.name + '」' + (sp.cd ? ' 冷却 ' + sp.cd + ' 秒' : '')); }
        else { lines.push('技能「' + sk.name + '」' + (sk.cd ? ' 冷却 ' + sk.cd + ' 秒' : '') + '：右键 / R / 屏幕按钮'); }
      } else lines.push('手里没有拿烦人的村民武器（右侧圆钮只在持武器时出现）');
      lines.push('触屏：右侧【技能】= 右键技能，【特殊】= R 键终极技');
      lines.push('重置冷却 / 图鉴可以点下面按钮；武器装备需要自己合成或击败 Herobrine 掉落获得');
      api.menu({ title: '烦人的村民 · 模组菜单', lines: lines, buttons: [
        { label: '重置技能冷却与充能', onClick: function () { api.closeMenu(); say(resetCds(), '#7FE8FF'); } },
        { label: '武器图鉴 / 技能说明', onClick: function () { openSkillBook(); } },
        { label: '关闭', onClick: function () { api.closeMenu(); } }
      ] });
    }
    function pressBtnAt(action) {
      const g = live(); if (!g || (g.ui && g.ui.screen)) return false;
      if (action === 'mod') { openModMenu(); return true; }
      if (action === 'talk') { if (talkEnt && talkEnt.isAvNpc) openNpcMenu(talkEnt); return true; }
      const key = heldKey(g); if (!key) return false;
      if (action === 'use') return cast('use', key);
      if (action === 'R') return cast('R', key) || cast('use', key);
      return false;
    }
    // 触屏与桌面共用：屏幕坐标 → GUI 坐标（与内核 TouchControls.gui 相同）
    function hitBtnAt(clientX, clientY) {
      const g = api.raw.game; if (!g || !g.ui || !btnRects.length) return null;
      const ui = g.ui, r = ui.canvas.getBoundingClientRect(); if (!r.width) return null;
      const k = ui.dpr / ui.scale, x = (clientX - r.left) * k, y = (clientY - r.top) * k;
      for (const b of btnRects) if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
      return null;
    }
    if (typeof window !== 'undefined') {
      // 触屏：只拦截落在按钮上的手指，其他手指（摇杆/视角/跳跃）照常交给游戏
      window.addEventListener('touchstart', function (e) {
        const list = (e.changedTouches && e.changedTouches.length) ? e.changedTouches : e.touches;
        if (!list) return;
        for (let i = 0; i < list.length; i++) {
          const t = list[i], b = hitBtnAt(t.clientX, t.clientY);
          if (b) { e.preventDefault(); e.stopImmediatePropagation(); pressBtnAt(b.action); return; }
        }
      }, { capture: true, passive: false });
      window.addEventListener('mousedown', function (e) {
        if (e.button !== 0) return;
        const b = hitBtnAt(e.clientX, e.clientY);
        if (b) { e.preventDefault(); e.stopImmediatePropagation(); pressBtnAt(b.action); }
      }, true);
    }

    // ================= 命令 =================
    function itName(key) { for (const k in ITEMS) if (ITEMS[k].key === key) return ITEMS[k].cn || k; return key; }
    function resetCds() { const s = ST(); s.cd = {}; s.nullCharge = 0; s.aegisCharge = 0; s.awakenUntil = 0; s.secondUntil = 0; s.guardUntil = 0; return '所有技能冷却与充能已重置。'; }
    api.command('av', { usage: '/av <skills|cd|npc [类型]>', description: '烦人的村民：查看技能 / 重置冷却 / 生成 NPC' }, function (args) {
      const g = live(); if (!g) return '只能在单人世界里用。';
      const sub = String((args && args[0]) || 'skills').toLowerCase();
      if (sub === 'kit') return '已移除免费领取装备：武器和护甲需要在生存模式里按配方合成，或击败 Herobrine 相关怪物掉落获得。';
      if (sub === 'cd') return resetCds();
      if (sub === 'npc') {
        var who = String((args && args[1]) || 'swordsman').toLowerCase();
        if (who === 'villager') { var e0 = spawnAvNpc(g, 'villager', g.player.pos[0] + 2, g.player.pos[1], g.player.pos[2]); return e0 ? '已生成 1 名战斗村民（掉落钻石长剑）。' : '生成失败。'; }
        if (!AV_NPCS[who]) return '未知 NPC：' + who + '（可用：' + Object.keys(AV_NPCS).join(' / ') + ' / villager）';
        var e = spawnAvNpc(g, who, g.player.pos[0] + 2, g.player.pos[1], g.player.pos[2]);
        return e ? '已生成 ' + AV_NPCS[who].cn + '（击败后掉落 ' + AV_NPCS[who].weapon.replace('annoyingvillagers_', '') + '）。' : '生成失败。';
      }
      const names = [];
      for (const k in SK) names.push(itName(k) + '·' + SK[k].name);
      return '技能武器（' + names.length + ' 把）：' + names.join(' / ');
    });

    // 首次进入世界提示
    api.on('worldLoad', function () {
      try { const s = ST(); s.cd = {}; s.awakenUntil = 0; s.secondUntil = 0; s.dragonUntil = 0; s.dragonNext = 0; s.guardUntil = 0; } catch (e) { }
      setTimeout(function () { say('烦人的村民 模组已加载：右键或 R 放技能（触屏点右侧圆钮，右上角有「模组」按钮）；装备请按配方合成或击败怪物获得', '#FFD46E'); }, 2500);
    });
  
    // 调试/自检钩子（不参与游戏逻辑）
    try { if (typeof window !== 'undefined') window.__av = { SK: SK, SP: SP, cast: cast, ST: ST, fx: fx, heldKey: heldKey, spawnNpc: spawnAvNpc, shoot: avShoot, NPC: AV_NPCS, getRects: function () { return btnRects.slice(); }, openModMenu: openModMenu, anim: ANIM, atkInfo: function () { try { return avAtkInfo(api.raw.game && api.raw.game.player); } catch (e) { return null; } } }; } catch (e) { }
  });
})();
