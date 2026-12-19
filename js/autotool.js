'use strict';
// 自动选工具（Auto Tool 风格）：开始挖方块时自动从快捷栏选出最合适的工具，攻击生物时自动切到最合适的武器
(function () {
  if (typeof Game === 'undefined' || !Game.prototype.handleInteraction || Game.prototype.__autoToolMod) return;
  const _hi = Game.prototype.handleInteraction;
  function usable(st, def) {
    if (!st || !def) return false;
    if (def.durability && (st.dmg || 0) >= def.durability) return false;
    return true;
  }
  function rem(st, def) { return def.durability ? Math.max(0, 1 - (st.dmg || 0) / def.durability) : 1; }
  function toolScore(st, def, b) {
    if (!usable(st, def)) return -1;
    const key = b.key || '', need = b.tool || null, req = b.level || 0;
    const leafy = /leaves|wool|vine|cobweb|grass|fern|dead_bush|moss/.test(key);
    // 剪刀对树叶 / 羊毛 / 蜘蛛网 / 藤蔓有原版加速（breakSpeed 的 shears 分支）
    if (def.key === 'shears' && leafy) return 500000 + (b.tool === 'shears' ? 1000 : 0) + rem(st, def);
    const t = def.tool;
    if (t && t.type) {
      if (need) {
        if (t.type === need) {
          const harvest = (t.level || 0) >= req;
          return (harvest ? 300000 : 50000) + (t.speed || 1) * 1000 + (t.level || 0) * 20 + rem(st, def);
        }
        return -1;
      }
      if (/leaves|wool|vine|cobweb|grass|fern|dead_bush|moss/.test(key)) {
        if (t.type === 'shears') return 300000 + (t.speed || 1) * 1000;
        if (t.type === 'sword' || t.type === 'hoe') return 10000 + (t.speed || 1) * 100;
      }
      if (/bamboo|melon|pumpkin|cactus/.test(key) && (t.type === 'sword' || t.type === 'axe')) return 20000 + (t.speed || 1) * 100;
      return -1;
    }
    if (def.key === 'shears' && leafy) return 300000;
    return -1;
  }
  function weaponScore(st, def) {
    if (!usable(st, def)) return -1;
    if (def.key === 'bow' || def.key === 'crossbow' || def.key === 'trident') return -1;
    const atk = def.attack || 0;
    if (def.tool && def.tool.type === 'sword') return 200000 + atk * 1000;
    if (def.tool && def.tool.type === 'axe') return 100000 + atk * 1000;
    if (atk > 1) return 50000 + atk * 1000;
    return -1;
  }
  function bestInHotbar(g, scoreFn, arg) {
    const inv = g.player.inv, cur = inv.sel;
    let best = null, curScore = -1;
    for (let i = 0; i < 9; i++) {
      const st = inv.slots[i], def = st && ITEMS[st.id];
      if (!def) continue;
      const sc = scoreFn(st, def, arg);
      if (i === cur) curScore = sc;
      if (sc > 0 && (!best || sc > best.score)) best = { idx: i, score: sc };
    }
    return { best, curScore, cur };
  }
  Game.prototype.handleInteraction = function () {
    try {
      const p = this.player, g = this;
      if (p && g.state === 'play' && !g.ui.screen && !g.net && !g.p2pGuest && g.mode !== 'spectator' && p.deathTime <= 0 && !p.usingItem) {
        if ((g.mouseBtn[0] || g.mouseClicked0) && g.target && !g.targetEntity) {
          const t = g.target, b = t && t.id && typeof BLOCKS !== 'undefined' ? BLOCKS[t.id] : null;
          if (b && b.hardness > 0) {
            const r = bestInHotbar(g, toolScore, b);
            if (r.best && r.best.idx !== r.cur && r.best.score > r.curScore + 1) p.inv.sel = r.best.idx;
          }
        } else if (g.mouseClicked0 && g.targetEntity && g.attackCd <= 0) {
          const held = p.inv.held, hd = held && ITEMS[held.id];
          if (!(hd && (hd.key === 'bow' || hd.key === 'crossbow'))) {
            const r = bestInHotbar(g, weaponScore, null);
            if (r.best && r.best.idx !== r.cur && r.best.score > r.curScore + 1) p.inv.sel = r.best.idx;
          }
        }
      }
    } catch (e) { }
    return _hi.apply(this, arguments);
  };
  Game.prototype.__autoToolMod = true;
})();
