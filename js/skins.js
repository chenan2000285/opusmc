'use strict';
// ---------------------------------------------------------------------------
// 皮肤与披风
// 贴图在运行时用 canvas 画出来，不额外打包图片文件（体积小、可随时改）。
// 皮肤：史蒂夫 / 爱丽丝（Alex）
// 披风：Minecraft 官方自带的那几款（Mojang / Migrator / MineCon 系列 / Cobalt …）
// ---------------------------------------------------------------------------
window.SKINS = (function () {
  const SKINS = [
    { id: 'steve', name: '史蒂夫', model: 'steve' },
    { id: 'alex', name: '爱丽丝', model: 'alex' },
  ];

  const CAPES = [
    { id: 'none', name: '无', color: '#000' },
    { id: 'mojang', name: 'Mojang', base: '#d02f2f', accent: '#f2f2f2', emblem: 'm' },
    { id: 'migrator', name: 'Migrator', base: '#d02f2f', accent: '#e8822c', emblem: 'grad' },
    { id: 'minecon2011', name: 'MineCon 2011', base: '#214d99', accent: '#ffd83d', emblem: 'pick' },
    { id: 'minecon2012', name: 'MineCon 2012', base: '#3a3a3a', accent: '#f2f2f2', emblem: 'creeper' },
    { id: 'minecon2013', name: 'MineCon 2013', base: '#2e7d32', accent: '#a5d6a7', emblem: 'grad' },
    { id: 'minecon2015', name: 'MineCon 2015', base: '#d81b60', accent: '#f8bbd0', emblem: 'heart' },
    { id: 'minecon2016', name: 'MineCon 2016', base: '#1c1c1c', accent: '#ffd83d', emblem: 'border' },
    { id: 'cobalt', name: 'Cobalt', base: '#0aa7c9', accent: '#f77f00', emblem: 'stripes' },
    { id: 'mapmaker', name: 'Mapmaker', base: '#5b4636', accent: '#8bc34a', emblem: 'map' },
    { id: 'translator', name: 'Translator', base: '#f2f2f2', accent: '#3a3a3a', emblem: 'checker' },
    { id: 'mojangoffice', name: 'Mojang Office', base: '#1f2a44', accent: '#f2f2f2', emblem: 'm' },
    { id: 'realms', name: 'Realms Mapmaker', base: '#2f7d32', accent: '#ffffff', emblem: 'map' },
  ];

  function mk(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function fill(ctx, x, y, w, h, col) {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  }

  // ---- Alex 皮肤：64x64 标准布局 -------------------------------------------
  function buildAlex() {
    const c = mk(64, 64), x = c.getContext('2d');
    const SKIN = '#f9c9a4', SKIN_SH = '#e0a97f', HAIR = '#d97a26', HAIR_D = '#b85f1a',
      EYE = '#2f7d32', SHIRT = '#5fa84a', SHIRT_D = '#478237', PANTS = '#6b4a2b',
      PANTS_D = '#573a20', SHOE = '#3d3d3d';

    // 头：正面（8,8 8x8）
    fill(x, 8, 8, 8, 3, HAIR);            // 刘海
    fill(x, 8, 11, 8, 5, SKIN);           // 脸
    fill(x, 8, 12, 1, 3, HAIR_D);         // 左侧头发
    fill(x, 15, 12, 1, 3, HAIR_D);        // 右侧头发
    fill(x, 10, 12, 1, 1, EYE);           // 左眼
    fill(x, 13, 12, 1, 1, EYE);           // 右眼
    fill(x, 11, 14, 1, 1, SKIN_SH);       // 鼻子
    fill(x, 11, 15, 2, 1, '#c46a5a');     // 嘴
    // 头：其余面
    fill(x, 8, 0, 8, 8, HAIR);            // 顶
    fill(x, 16, 0, 8, 8, HAIR_D);         // 底
    fill(x, 0, 8, 8, 8, HAIR);            // 右
    fill(x, 16, 8, 8, 8, HAIR);           // 左
    fill(x, 24, 8, 8, 8, HAIR);           // 后
    // 身体
    fill(x, 20, 20, 8, 12, SHIRT);
    fill(x, 20, 20, 8, 2, SHIRT_D);       // 衣领
    fill(x, 16, 20, 4, 12, SHIRT_D);
    fill(x, 28, 20, 4, 12, SHIRT_D);
    fill(x, 32, 20, 8, 12, SHIRT_D);
    fill(x, 20, 16, 8, 4, SHIRT);
    fill(x, 28, 16, 8, 4, SHIRT_D);
    // 右臂（40..56, 16..32）：上 4px 袖子，其余皮肤
    for (const [bx, by] of [[44, 16], [48, 16], [40, 20], [44, 20], [48, 20], [52, 20]]) {
      fill(x, bx, by, 4, 4, SHIRT);
      fill(x, bx, by + 4, 4, 8, SKIN);
    }
    fill(x, 44, 28, 4, 4, SKIN_SH);       // 手
    // 左臂（32..48, 48..64）
    for (const [bx, by] of [[36, 48], [40, 48], [32, 48], [36, 48], [40, 48], [44, 48]]) {
      fill(x, bx, by, 4, 4, SHIRT_D);
      fill(x, bx, by + 4, 4, 8, SKIN);
    }
    fill(x, 36, 60, 4, 4, SKIN_SH);
    // 右腿（0..16, 16..32）
    for (const [bx, by] of [[4, 16], [8, 16], [0, 20], [4, 20], [8, 20], [12, 20]]) {
      fill(x, bx, by, 4, 4, PANTS);
      fill(x, bx, by + 4, 4, 6, PANTS);
      fill(x, bx, by + 10, 4, 2, SHOE);
    }
    fill(x, 4, 30, 4, 2, SHOE);
    // 左腿（16..32, 48..64）
    for (const [bx, by] of [[20, 48], [24, 48], [16, 48], [20, 48], [24, 48], [28, 48]]) {
      fill(x, bx, by, 4, 4, PANTS_D);
      fill(x, bx, by + 4, 4, 6, PANTS_D);
      fill(x, bx, by + 10, 4, 2, SHOE);
    }
    fill(x, 20, 62, 4, 2, SHOE);
    return c.toDataURL();
  }

  // ---- 披风贴图：64x32（外表面 0..10 x 0..16，内表面 11..21）---------------
  function buildCape(def) {
    const c = mk(64, 32), x = c.getContext('2d');
    x.clearRect(0, 0, 64, 32);
    const W = 10, H = 16;
    const draw = (ox) => {
      if (def.emblem === 'grad') {
        const g = x.createLinearGradient(ox, 0, ox, H);
        g.addColorStop(0, def.base); g.addColorStop(1, def.accent);
        x.fillStyle = g; x.fillRect(ox, 0, W, H);
      } else {
        fill(x, ox, 0, W, H, def.base);
      }
      const p = (px, py, w, h, col) => fill(x, ox + px, py, w, h, col);
      switch (def.emblem) {
        case 'm':
          p(2, 4, 1, 8, def.accent); p(1, 4, 1, 2, def.accent);
          p(4, 4, 1, 8, def.accent); p(5, 6, 1, 8, def.accent);
          p(2, 4, 1, 1, def.accent); p(3, 5, 1, 1, def.accent);
          break;
        case 'pick':
          p(1, 3, 8, 1, def.accent); p(3, 4, 4, 1, def.accent);
          p(2, 2, 1, 1, def.accent); p(7, 2, 1, 1, def.accent);
          p(4, 5, 2, 9, def.accent);
          break;
        case 'creeper':
          p(3, 6, 1, 1, def.accent); p(6, 6, 1, 1, def.accent);
          p(4, 8, 2, 4, def.accent); p(3, 9, 1, 2, def.accent); p(6, 9, 1, 2, def.accent);
          break;
        case 'heart':
          p(3, 5, 2, 1, def.accent); p(5, 5, 2, 1, def.accent);
          p(2, 6, 6, 2, def.accent); p(3, 8, 4, 1, def.accent); p(4, 9, 2, 1, def.accent);
          break;
        case 'border':
          p(0, 0, W, 1, def.accent); p(0, H - 1, W, 1, def.accent);
          p(0, 0, 1, H, def.accent); p(W - 1, 0, 1, H, def.accent);
          break;
        case 'stripes':
          p(0, 2, W, 2, def.accent); p(0, 9, W, 2, def.accent);
          break;
        case 'map':
          p(1, 3, 8, 10, '#d8c38a');
          p(2, 5, 2, 2, '#7cb342'); p(5, 8, 3, 2, '#7cb342');
          p(3, 10, 1, 1, '#5d4037'); p(6, 4, 1, 1, '#5d4037');
          break;
        case 'checker':
          for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) p(i * 2, j * 2, 2, 2, def.accent);
          break;
      }
      // 底部一点阴影，看起来不像纸片
      p(0, H - 2, W, 2, 'rgba(0,0,0,0.28)');
    };
    draw(0);
    fill(x, 52, 0, 1, 16, 'rgba(0,0,0,0.15)'); // 内面占位，防止采样到空白
    return c.toDataURL();
  }

  function install(images) {
    if (!images) return;
    images.alex = buildAlex();
    for (const cape of CAPES) if (cape.id !== 'none') images['cape_' + cape.id] = buildCape(cape);
  }

  function skinById(id) { return SKINS.find((s) => s.id === id) || SKINS[0]; }
  function capeById(id) { return CAPES.find((c) => c.id === id) || CAPES[0]; }

  try { install(window.ASSETS && window.ASSETS.images); } catch (e) { }

  return { SKINS, CAPES, install, skinById, capeById };
})();
