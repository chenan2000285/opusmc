'use strict';
// Xaero's World Map / Minimap 风格：角落小地图 + 按 M 或点小地图打开可拖拽缩放的全屏探索地图
// 贴图取自原版 Xaero's World Map / Minimap jar；手机支持点按、拖动、双指缩放和屏幕按钮
(function () {
  if (typeof UI === 'undefined' || !UI.prototype.drawHUD || UI.prototype.__xaeroMap) return;
  const KEY = 'opusmc-xaero-map-v2';
  const S = { open: false, zoom: 2, cx: 0, cz: 0, drag: null, pinch: null, pts: {}, dirty: false, waypoints: [], lastSave: 0, rect: null, buttons: [] };
  try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); if (d && d.pts) { S.pts = d.pts; S.waypoints = d.waypoints || []; } } catch (e) { }
  function save() { try { const keys = Object.keys(S.pts); if (keys.length > 60000) { const cut = keys.slice(0, keys.length - 60000); for (const k of cut) delete S.pts[k]; } localStorage.setItem(KEY, JSON.stringify({ pts: S.pts, waypoints: S.waypoints })); } catch (e) { } }
  const MAP_SCREEN = {
    isMap: true,
    draw() { },
    mouseDown() { }, mouseUp() { }, mouseMove() { }, wheel() { },
    key(ui, ev) {
      const g = (typeof game !== 'undefined') ? game : null, code = ev.code;
      if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
      if (S._openEv === ev) return true;
      if (code === 'KeyM' || code === 'Escape') { closeMap(g); return true; }
      if (code === 'Equal' || code === 'NumpadAdd') { S.zoom = Math.min(20, S.zoom * 1.25); return true; }
      if (code === 'Minus' || code === 'NumpadSubtract') { S.zoom = Math.max(0.35, S.zoom / 1.25); return true; }
      if (code === 'KeyR' && g && g.player) { S.cx = g.player.pos[0]; S.cz = g.player.pos[2]; S.zoom = 2.2; return true; }
      return true;
    },
    close() { }
  };
  function openMap(g) {
    if (!g || !g.player || (g.ui.screen && g.ui.screen !== MAP_SCREEN)) return;
    S.open = true; S.cx = g.player.pos[0]; S.cz = g.player.pos[2];
    S.prevNoLock = g.noLockPause; g.noLockPause = true;
    g.ui.screen = MAP_SCREEN;
    try { g.releasePointer && g.releasePointer(); } catch (e) { }
  }
  function closeMap(g) {
    S.open = false; S.drag = null; S.pinch = null;
    if (g) {
      if (g.ui.screen === MAP_SCREEN) g.ui.screen = null;
      const prev = S.prevNoLock, touch = (typeof touchOn === 'function') && touchOn(g);
      g.noLockPause = true;
      if (!touch) { try { g.capturePointer && g.capturePointer(); } catch (e) { } }
      clearTimeout(S._nlT); S._nlT = setTimeout(function () { if (!S.open && g.ui.screen !== MAP_SCREEN) g.noLockPause = prev; }, 1500);
    }
  }
  function miniHidden(g) { return !!(g && g.settings && g.settings.minimapHidden); }
  function setMiniHidden(g, ui, hidden) {
    if (!g.settings) g.settings = {};
    g.settings.minimapHidden = hidden;
    try { g.saveSettings && g.saveSettings(); } catch (e) { }
    if (ui) { ui.__mmRect = null; ui.__mmCloseRect = null; ui.actionBar = { text: hidden ? '小地图已隐藏（按 O 或 选项→辅助功能设置 重新打开）' : '小地图已显示', t: performance.now(), color: '#FFFF55' }; }
  }
  const wkey = (g) => { try { return String((g.worldMeta && (g.worldMeta.name || g.worldMeta.seed)) || g.seed || g.dim || 'w'); } catch (e) { return 'w'; } };
  function fullKey(g, x, z) { return wkey(g) + "|" + (g.dim || "overworld") + "|" + x + "," + z; }
  function blockColor(r, id, key) {
    const B = typeof BLOCKS !== 'undefined' ? BLOCKS[id] : null; if (!B) return '#707070';
    if (B.tint === 'grass') return '#6FA84A';
    if (/water/.test(key)) return '#3D6FD8';
    if (/lava/.test(key)) return '#E85A1A';
    if (B.tex && B.tex[0] !== undefined && r && r.tileData) {
      const l = B.tex[0]; if (l >= 0 && (l + 1) * 1024 <= r.tileData.length) {
        let R = 0, G = 0, Bb = 0, n = 0; const td = r.tileData, o = l * 1024;
        for (let i = 0; i < 256; i++) { const a = td[o + i * 4 + 3]; if (a > 40) { R += td[o + i * 4]; G += td[o + i * 4 + 1]; Bb += td[o + i * 4 + 2]; n++; } }
        if (n) return 'rgb(' + (R / n | 0) + ',' + (G / n | 0) + ',' + (Bb / n | 0) + ')';
      }
    }
    if (/leaves/.test(key)) return '#4C8B3A';
    if (/log|wood/.test(key)) return '#7A5A35';
    if (/sand/.test(key)) return '#D8CD9E';
    if (/snow|ice/.test(key)) return '#DDEAF2';
    if (/stone|ore|cobble/.test(key)) return '#8A8A8A';
    if (/dirt|mud/.test(key)) return '#8B5E3C';
    return '#808080';
  }
  const cacheCol = new Map();
  function surf(g, x, z, up, dn) {
    const w = g.world, p = g.player, y0 = Math.floor(p.pos[1]) + (up === undefined ? 24 : up), y1 = Math.max(-64, Math.floor(p.pos[1]) - (dn === undefined ? 20 : dn));
    for (let y = y0; y >= y1; y--) {
      const id = w.getBlock(x, y, z); if (!id) continue;
      const B = BLOCKS[id]; if (!B || !B.solid) continue;
      return { id, y, key: B.key || '', B };
    }
    return null;
  }
  function sample(g, x, z, step) {
    const k = fullKey(g, x, z); if (S.pts[k]) return S.pts[k];
    const s = surf(g, x, z); if (!s) return null;
    let col = cacheCol.get(s.id); if (!col) { col = blockColor(g.renderer, s.id, s.key); cacheCol.set(s.id, col); }
    // 高度阴影，使地形有拟真起伏
    S.pts[k] = [x, z, s.id, s.y]; S.dirty = true; return S.pts[k];
  }
  function hexToRgb(c) { if (c[0] === '#') return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; const m = c.match(/\d+/g); return m ? [+m[0], +m[1], +m[2]] : [128, 128, 128]; }
  const rgbCache = new Map();
  function rgbOf(c) { let v = rgbCache.get(c); if (!v) { v = hexToRgb(c); rgbCache.set(c, v); } return v; }
  // 用方块原版顶面贴图绘制地图（高度越暗/越亮的立体阴影）
  const tileCache = new Map();
  function tileCv(r, id, shade) {
    const B = BLOCKS[id]; if (!B || !B.tex) return null;
    const layer = B.tex.length >= 4 ? B.tex[3] : B.tex[0]; if (layer === undefined || layer < 0) return null;
    const tk = layer + '|' + shade + '|' + (B.tint || '');
    let cv = tileCache.get(tk); if (cv) return cv;
    if (!r || !r.tileData || (layer + 1) * 1024 > r.tileData.length) return null;
    cv = document.createElement('canvas'); cv.width = 16; cv.height = 16;
    const cx = cv.getContext('2d'), img = cx.createImageData(16, 16), d = img.data, td = r.tileData, o = layer * 1024;
    const mul = [0.72, 0.84, 1.0, 1.1, 0.92][shade % 5] || 1, tint = B.tint === 'grass';
    let aR = 0, aG = 0, aB = 0, an = 0;
    for (let i = 0; i < 256; i++) if (td[o + i * 4 + 3] >= 128) { aR += td[o + i * 4]; aG += td[o + i * 4 + 1]; aB += td[o + i * 4 + 2]; an++; }
    if (!an) return null;
    aR /= an; aG /= an; aB /= an;
    for (let i = 0; i < 256; i++) {
      const a = td[o + i * 4 + 3];
      let R, G, Bb;
      if (a >= 128) { R = td[o + i * 4]; G = td[o + i * 4 + 1]; Bb = td[o + i * 4 + 2]; }
      else { R = aR; G = aG; Bb = aB; }
      if (tint) { R *= 0.58; G *= 0.86; Bb *= 0.42; }
      d[i * 4] = Math.min(255, R * mul); d[i * 4 + 1] = Math.min(255, G * mul); d[i * 4 + 2] = Math.min(255, Bb * mul); d[i * 4 + 3] = 255;
    }
    cx.putImageData(img, 0, 0); tileCache.set(tk, cv); return cv;
  }
  // 小地图实时采样（32x32 格）
  let miniCv = null, miniT = 0;
  function drawMini(ui, g, p, c) {
    const now = performance.now(); const mmSize = 96, mx = ui.w - mmSize - 10, my = 54;
    ui.__mmRect = { x: mx, y: my, w: mmSize, h: mmSize };
    c.save();
    if (!miniCv) miniCv = document.createElement('canvas'); miniCv.width = 32; miniCv.height = 32;
    if (now - miniT > 120) {
      const x0 = Math.floor(p.pos[0]), z0 = Math.floor(p.pos[2]), cx2 = miniCv.getContext('2d'), img = cx2.createImageData(32, 32), d = img.data, step = 2;
      for (let jz = 0; jz < 32; jz++) for (let jx = 0; jx < 32; jx++) {
        const wx = x0 + (jx - 16) * step, wz = z0 + (jz - 16) * step, s = surf(g, wx, wz, 14, 10);
        let rgb = [40, 44, 52];
        if (s && s.id) { let col = cacheCol.get(s.id); if (!col) { col = blockColor(g.renderer, s.id, s.key); cacheCol.set(s.id, col); } rgb = rgbOf(col); const sh = 0.86 + ((s.y + 50) % 5) * 0.045; rgb = rgb.map((v) => Math.min(255, v * sh)); }
        const o = (jz * 32 + jx) * 4; d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255;
      }
      cx2.putImageData(img, 0, 0); miniT = now;
    }
    // 裁剪圆角方框，旋转地图使玩家朝向朝上
    c.save();
    c.beginPath(); c.roundRect ? c.roundRect(mx, my, mmSize, mmSize, 8) : c.rect(mx, my, mmSize, mmSize); c.clip();
    c.translate(mx + mmSize / 2, my + mmSize / 2); c.rotate(p.yaw || 0); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    c.globalAlpha = 0.94; c.drawImage(miniCv, -mmSize * 0.72, -mmSize * 0.72, mmSize * 1.44, mmSize * 1.44); c.globalAlpha = 1; c.restore();
    // 外框与高光
    c.strokeStyle = 'rgba(0,0,0,0.85)'; c.lineWidth = 4; c.beginPath(); c.roundRect ? c.roundRect(mx, my, mmSize, mmSize, 8) : c.rect(mx, my, mmSize, mmSize); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.beginPath(); c.roundRect ? c.roundRect(mx + 1.5, my + 1.5, mmSize - 3, mmSize - 3, 7) : c.rect(mx + 1.5, my + 1.5, mmSize - 3, mmSize - 3); c.stroke();
    // 玩家箭头
    c.fillStyle = '#FF3B30'; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(mx + mmSize / 2, my + mmSize / 2 - 7); c.lineTo(mx + mmSize / 2 - 5, my + mmSize / 2 + 5); c.lineTo(mx + mmSize / 2, my + mmSize / 2 + 2); c.lineTo(mx + mmSize / 2 + 5, my + mmSize / 2 + 5); c.closePath(); c.fill(); c.stroke();
    // N 指北
    const ang = -(p.yaw || 0), nx = mx + mmSize / 2 + Math.sin(ang) * (mmSize / 2 - 10), ny = my + mmSize / 2 - Math.cos(ang) * (mmSize / 2 - 10);
    c.fillStyle = 'rgba(0,0,0,0.75)'; c.beginPath(); c.arc(nx, ny, 8, 0, 6.3); c.fill(); Font.center(c, 'N', nx, ny - 4, '#FFD24A');
    // 坐标小条
    const coord = Math.floor(p.pos[0]) + ', ' + Math.floor(p.pos[1]) + ', ' + Math.floor(p.pos[2]);
    c.fillStyle = 'rgba(0,0,0,0.62)'; c.fillRect(mx, my + mmSize + 3, mmSize, 14);
    Font.center(c, coord, mx + mmSize / 2, my + mmSize + 6, '#FFFFFF');
    // 右上角小叉：点击隐藏小地图（之后可在 选项→辅助功能 或按 N 重新打开）
    const cbs = 14, cbx = mx + mmSize - cbs - 3, cby = my + 3;
    ui.__mmCloseRect = { x: cbx - 3, y: cby - 3, w: cbs + 6, h: cbs + 6 };
    c.fillStyle = 'rgba(0,0,0,0.62)'; c.beginPath(); c.roundRect ? c.roundRect(cbx, cby, cbs, cbs, 4) : c.rect(cbx, cby, cbs, cbs); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.beginPath(); c.roundRect ? c.roundRect(cbx + 0.5, cby + 0.5, cbs - 1, cbs - 1, 3.5) : c.rect(cbx + 0.5, cby + 0.5, cbs - 1, cbs - 1); c.stroke();
    c.strokeStyle = '#FFFFFF'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(cbx + 4, cby + 4); c.lineTo(cbx + cbs - 4, cby + cbs - 4); c.moveTo(cbx + cbs - 4, cby + 4); c.lineTo(cbx + 4, cby + cbs - 4); c.stroke();
    c.restore();
  }
  // 全屏地图
  function drawFull(ui, g, p, c) {
    const W = ui.w, H = ui.h;
    c.save(); c.fillStyle = 'rgba(8,10,18,0.92)'; c.fillRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, z = S.zoom;
    // 地块：只画视野内缓存的 4 格单元
    const spanX = Math.ceil(W / 2 / z) + 8, spanZ = Math.ceil(H / 2 / z) + 8;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
    const pxCell = Math.max(1, 2 * z);
    const x0 = S.cx - spanX, z0 = S.cz - spanZ, x1 = S.cx + spanX, z1 = S.cz + spanZ;
    const pref = wkey(g) + '|' + (g.dim || 'overworld') + '|', sz = Math.ceil(pxCell) + 1;
    for (const k of Object.keys(S.pts)) {
      if (k.indexOf(pref) !== 0) continue;
      const e = S.pts[k]; if (!e) continue;
      const wx = e[0], wz = e[1]; if (wx < x0 || wx > x1 || wz < z0 || wz > z1) continue;
      const sx = Math.floor(cx + (wx - S.cx) * z), sy = Math.floor(cy + (wz - S.cz) * z);
      const y = e[3] || 64, sh = ((y % 5) + 5) % 5;
      const tc = tileCv(g.renderer, e[2], sh);
      if (tc) c.drawImage(tc, sx, sy, sz, sz);
      else {
        const B = BLOCKS[e[2]], col = cacheCol.get(e[2]) || blockColor(g.renderer, e[2], B && B.key || '');
        const rgb = rgbOf(col); c.fillStyle = 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')'; c.fillRect(sx, sy, sz, sz);
      }
    }
    // 已探索区域的柔和边缘暗角
    c.fillStyle = 'rgba(0,0,0,0)'; c.fillRect(0, 0, 0, 0);
    // 网格暗纹（让地形更拟真）
    c.strokeStyle = 'rgba(0,0,0,0.08)'; c.lineWidth = 1;
    // 路径点（含死亡墓碑点）
    const wp = S.waypoints.concat((() => { try { return (JSON.parse(localStorage.getItem('opusmc-graves-v1') || '[]') || []).filter((x) => x.world === wkey(g)).map((x) => ({ x: x.pos[0], z: x.pos[2], name: '死亡点', death: true })); } catch (e) { return []; } })());
    for (const w of wp) {
      const sx = cx + (w.x - S.cx) * z, sy = cy + (w.z - S.cz) * z;
      if (sx < -30 || sy < -30 || sx > W + 30 || sy > H + 30) continue;
      c.fillStyle = w.death ? '#FF3B30' : '#FFD24A'; c.strokeStyle = '#000'; c.lineWidth = 2;
      c.beginPath(); c.arc(sx, sy, 5, 0, 6.3); c.fill(); c.stroke();
      Font.draw(c, w.name || '路径点', sx + 8, sy - 4, '#FFFFFF');
    }
    // 玩家箭头
    const px = cx + (p.pos[0] - S.cx) * z, py = cy + (p.pos[2] - S.cz) * z;
    c.save(); c.translate(px, py); c.rotate(p.yaw || 0);
    c.fillStyle = '#FF3B30'; c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -11); c.lineTo(-8, 8); c.lineTo(0, 4); c.lineTo(8, 8); c.closePath(); c.fill(); c.stroke(); c.restore();
    // 顶栏
    c.fillStyle = 'rgba(0,0,0,0.65)'; c.fillRect(0, 0, W, 30);
    const im = (UI.__xwmImg || (UI.__xwmImg = new Image())); if (!im.src) im.src = 'textures/xaero/worldmap_gui.png';
    if (im.complete && im.naturalWidth) c.drawImage(im, 8, 2, 26, 26);
    Font.draw(c, '世界地图  ·  ' + Math.floor(p.pos[0]) + ', ' + Math.floor(p.pos[1]) + ', ' + Math.floor(p.pos[2]) + '  ·  ' + (g.dim || 'overworld'), 42, 10, '#FFFFFF');
    // 手机触屏按钮
    S.buttons = [];
    const mkBtn = (label, bx, by, bw, bh, act) => { S.buttons.push({ x: bx, y: by, w: bw, h: bh, act }); c.fillStyle = 'rgba(20,26,40,0.88)'; c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1; c.beginPath(); c.roundRect ? c.roundRect(bx, by, bw, bh, 7) : c.rect(bx, by, bw, bh); c.fill(); c.stroke(); Font.center(c, label, bx + bw / 2, by + bh / 2 - 5, '#FFFFFF'); };
    const bs = 40, gap = 8, bx0 = W - bs - 10, by0 = 38;
    mkBtn('+', bx0, by0, bs, bs, () => { S.zoom = Math.min(20, S.zoom * 1.35); });
    mkBtn('−', bx0, by0 + (bs + gap), bs, bs, () => { S.zoom = Math.max(0.35, S.zoom / 1.35); });
    mkBtn('回中', bx0 - (bs + gap), by0 + bs + gap, bs + 8, bs, () => { S.cx = p.pos[0]; S.cz = p.pos[2]; S.zoom = 2.2; });
    mkBtn('标记', bx0 - (bs + gap) * 2 - 8, by0 + bs + gap, bs + 8, bs, () => { S.waypoints.push({ x: Math.round(S.cx), z: Math.round(S.cz), name: '路径点 ' + (S.waypoints.length + 1) }); save(); });
    mkBtn('关闭', 10, 38, 52, 34, () => { closeMap(g); });
    // 比例尺与缩放提示
    Font.draw(c, '缩放 ' + S.zoom.toFixed(1) + 'x  ·  拖动平移 / 双指缩放', 12, H - 18, '#B8C4D8');
    c.restore();
  }
  const _hud = UI.prototype.drawHUD;
  UI.prototype.drawHUD = function () {
    const ret = _hud.apply(this, arguments);
    const g = this.game, p = g && g.player, c = this.ctx;
    if (!g || g.state !== 'play' || !p || g.hideHud || g.net) return ret;
    try {
      if (!this.screen) { if (miniHidden(g) && !S.open) { this.__mmRect = null; this.__mmCloseRect = null; } else drawMini(this, g, p, c); }
      if (S.open) drawFull(this, g, p, c);
    } catch (e) { try { c.restore(); } catch (x) { } if (window.console) console.warn('xaero map err', e && e.message); }
    return ret;
  };
  // 输入：点小地图打开；全屏内拖动、滚轮、双指缩放、按钮
  const cv = () => { try { return (typeof game !== 'undefined' && game.ui && game.ui.canvas) || document.querySelector('canvas'); } catch (e) { return document.querySelector('canvas'); } };
  function guiPos(e, c) { const r = c.getBoundingClientRect(), ui = game.ui; return { x: (e.clientX - r.left) * ui.w / r.width, y: (e.clientY - r.top) * ui.h / r.height }; }
  window.addEventListener('pointerdown', function (e) {
    const g = typeof game !== 'undefined' ? game : null; if (!g || g.state !== 'play' || (g.ui.screen && g.ui.screen !== MAP_SCREEN) || g.net) return;
    const c = cv(), q = guiPos(e, c);
    if (!S.open) {
      if (miniHidden(g)) return;
      const cb = g.ui.__mmCloseRect;
      if (cb && q.x >= cb.x && q.x <= cb.x + cb.w && q.y >= cb.y && q.y <= cb.y + cb.h) { setMiniHidden(g, g.ui, true); e.preventDefault(); e.stopImmediatePropagation(); return; }
      const r = g.ui.__mmRect; if (r && q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h) { openMap(g); e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    for (const b of S.buttons) if (q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h) { b.act(); return; }
    S.drag = { x: q.x, y: q.y, cx: S.cx, cz: S.cz, id: e.pointerId };
  }, { capture: true, passive: false });
  window.addEventListener('pointermove', function (e) {
    const g = typeof game !== 'undefined' ? game : null; if (!g || !S.open || !S.drag) return;
    const c = cv(), q = guiPos(e, c), dx = q.x - S.drag.x, dy = q.y - S.drag.y;
    S.cx = S.drag.cx - dx / S.zoom; S.cz = S.drag.cz - dy / S.zoom;
    e.preventDefault(); e.stopImmediatePropagation();
  }, { capture: true, passive: false });
  window.addEventListener('pointerup', function (e) { if (S.drag) { S.drag = null; try { e.stopImmediatePropagation(); } catch (x) { } } }, { capture: true });
  window.addEventListener('wheel', function (e) {
    const g = typeof game !== 'undefined' ? game : null; if (!g || !S.open) return;
    S.zoom = Math.max(0.35, Math.min(20, S.zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
    e.preventDefault(); e.stopImmediatePropagation();
  }, { capture: true, passive: false });
  window.addEventListener('touchstart', function (e) {
    if (!S.open || !e.touches || e.touches.length < 2) return;
    const c = cv(), a = guiPos(e.touches[0], c), b = guiPos(e.touches[1], c);
    S.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: S.zoom }; e.preventDefault(); e.stopImmediatePropagation();
  }, { capture: true, passive: false });
  window.addEventListener('touchmove', function (e) {
    if (!S.open || !S.pinch || !e.touches || e.touches.length < 2) return;
    const c = cv(), a = guiPos(e.touches[0], c), b = guiPos(e.touches[1], c), d = Math.hypot(a.x - b.x, a.y - b.y);
    S.zoom = Math.max(0.35, Math.min(20, S.pinch.z * (d / Math.max(1, S.pinch.d)))); e.preventDefault(); e.stopImmediatePropagation();
  }, { capture: true, passive: false });
  window.addEventListener('touchend', function (e) { if (!e.touches || e.touches.length < 2) S.pinch = null; }, { capture: true });
  window.addEventListener('keydown', function (e) {
    const g = typeof game !== 'undefined' ? game : null;
    if (!g || g.state !== 'play' || g.ui.screen || g.net) return;
    if (e.code === 'KeyM' && !e.repeat) { S._openEv = e; openMap(g); e.preventDefault(); }
    else if (e.code === 'KeyO' && !e.repeat && !g.keys.F3 && !e.ctrlKey && !e.metaKey && !e.altKey) { setMiniHidden(g, g.ui, !miniHidden(g)); e.preventDefault(); }
  });
  // 探索记录
  let lastRec = 0;
  const _hudRec = UI.prototype.drawHUD;
  UI.prototype.drawHUD = function () {
    const g = this.game, p = g && g.player;
    if (g && g.state === 'play' && p && !g.net && !this.screen) {
      const now = performance.now();
      if (now - lastRec > 300) {
        lastRec = now; const x0 = Math.floor(p.pos[0]), z0 = Math.floor(p.pos[2]), R = 56, step = 2;
        for (let dz = -R; dz <= R; dz += step) for (let dx = -R; dx <= R; dx += step) sample(g, Math.floor((x0 + dx) / 2) * 2, Math.floor((z0 + dz) / 2) * 2, step);
        if (S.dirty && now - S.lastSave > 5000) { S.dirty = false; S.lastSave = now; save(); }
      }
    }
    return _hudRec.apply(this, arguments);
  };
  UI.prototype.__xaeroMap = true; window.__xaero = S;
})();
