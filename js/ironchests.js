'use strict';
// 更多箱子（Iron Chests）：准星对准箱子按 G 用原版材料升级容量（3→4→5→6 行），每次升级消耗对应材料；升级图标取自原版 Iron Chests jar
(function () {
  if (typeof Game === 'undefined' || typeof ChestScreen === 'undefined') return;
  const TIERS = [
    { mat: 'copper_ingot', key: 'copper', n: 8, label: '铜箱子' },
    { mat: 'iron_ingot', key: 'iron', n: 8, label: '铁箱子' },
    { mat: 'gold_ingot', key: 'gold', n: 8, label: '金箱子' },
    { mat: 'diamond', key: 'diamond', n: 8, label: '钻石箱子' }
  ];
  // 打开箱子界面时按 be.ironExtraRows 扩展行数（最多 6 行）
  if (typeof UI !== 'undefined' && UI.prototype.open && !UI.prototype.__ironOpen) {
    const _open = UI.prototype.open;
    UI.prototype.open = function (sc) {
      try {
        if (sc instanceof ChestScreen && sc.bes && sc.bes[0] && sc.bes[0].ironExtraRows) {
          const be = sc.bes[0], want = Math.min(6, 3 * sc.bes.length + be.ironExtraRows);
          if (!Array.isArray(be.slots)) be.slots = [];
          while (be.slots.length < want * 9) be.slots.push(null);
          if (want !== sc.rows) {
            sc.rows = want;
            sc.slots = [];
            for (let r = 0; r < want; r++) for (let c = 0; c < 9; c++) {
              const i = r * 9 + c;
              sc.slots.push({ x: 8 + c * 18, y: 18 + r * 18, get: () => be.slots[i], set: (x) => { be.slots[i] = x; }, group: 'container' });
            }
            sc.addPlayerSlots(31 + want * 18, 89 + want * 18);
            sc.h = 114 + want * 18;
          }
        }
      } catch (e) { }
      return _open.apply(this, arguments);
    };
    UI.prototype.__ironOpen = true;
  }
  // 升级逻辑
  function getBe(g, t) {
    if (!t || !t.pos) return null;
    const [x, y, z] = t.pos, id = g.world.getBlock(x, y, z);
    if (!BLOCKS[id] || BLOCKS[id].key !== 'chest') return null;
    return g.getBlockEntity(x, y, z, 'chest');
  }
  function countMat(g, key) {
    let n = 0; const inv = g.player.inv.slots;
    for (let i = 0; i < 41; i++) { const s = inv[i]; if (s && ITEMS[s.id] && ITEMS[s.id].key === key) n += s.count; }
    return n;
  }
  function takeMat(g, key, need) {
    const inv = g.player.inv.slots;
    for (let i = 0; i < 41 && need > 0; i++) {
      const s = inv[i]; if (!s || !ITEMS[s.id] || ITEMS[s.id].key !== key) continue;
      const mv = Math.min(s.count, need); s.count -= mv; need -= mv; if (s.count <= 0) inv[i] = null;
    }
  }
  window.addEventListener('keydown', function (e) {
    if (e.code !== 'KeyG' || e.repeat) return;
    const g = window.game; if (!g || g.state !== 'play' || g.ui.screen || g.net || !g.player) return;
    const be = getBe(g, g.target); if (!be) return;
    e.preventDefault();
    if (!Array.isArray(be.slots)) be.slots = [];
    while (be.slots.length < 27) be.slots.push(null);
    const extra = be.ironExtraRows || 0, tier = TIERS[extra];
    if (!tier) { g.ui.message('这个箱子已经是最高级（6 行）。', '#FFD46E'); return; }
    const have = countMat(g, tier.mat);
    if (have < tier.n) { g.ui.message('升级到' + tier.label + '需要 ' + tier.n + ' 个 ' + (ITEMS[ITEM_KEY[tier.mat]] && ITEMS[ITEM_KEY[tier.mat]].cn || tier.mat) + '（当前 ' + have + '）。', '#FF5555'); return; }
    takeMat(g, tier.mat, tier.n);
    be.ironExtraRows = extra + 1;
    for (let i = 0; i < 9; i++) be.slots.push(null);
    g.ui.message('箱子已升级为' + tier.label + '（容量 ' + (3 + extra + 1) + ' 行）。', '#55FF55');
    try { g.markBlockEntity(be); g.saveSoon && g.saveSoon(); } catch (err) { }
  });
  window.__ironChests = { TIERS };
})();
