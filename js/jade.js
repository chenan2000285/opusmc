'use strict';
// 方块信息显示（Jade / WAILA 风格）：准星指向方块时在屏幕顶部居中显示
// 原版风格深色半透明圆角框 + 方块图标 + 白色名称 + 蓝色斜体模组名 + 工具需求/红色叉
(function () {
  if (typeof UI === 'undefined' || !UI.prototype.drawHUD || UI.prototype.__jadeHud) return;
  const _draw = UI.prototype.drawHUD;
  function modName(key) {
    try {
      if (typeof Mods !== 'undefined' && Mods.index) {
        for (const m of (Mods.index.mods || [])) {
          if (m.id && key && (key === m.id || key.indexOf(m.id + '_') === 0 || key.indexOf(m.id + ':') === 0)) return m.name || m.id;
        }
      }
    } catch (e) { }
    return 'Minecraft';
  }
  function toolKeyOf(k) { return { pickaxe: 'wooden_pickaxe', axe: 'wooden_axe', shovel: 'wooden_shovel', spade: 'wooden_shovel', hoe: 'wooden_hoe', sword: 'wooden_sword' }[k] || null; }
  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  UI.prototype.drawHUD = function () {
    const ret = _draw.apply(this, arguments);
    const g = this.game, c = this.ctx;
    if (!g || g.state !== 'play' || this.screen || g.hideHud || g.mode === 'spectator' || !g.player) return ret;
    const t = g.target, ent = g.targetEntity;
    if (!t && !ent) return ret;
    try {
      c.save();
      c.imageSmoothingEnabled = false;
      let iconId = null, name = '', mod = 'Minecraft', tool = null, can = true, hard = null;
      if (t && t.id && typeof BLOCKS !== 'undefined' && BLOCKS[t.id]) {
        const b = BLOCKS[t.id], it = typeof ITEMS !== 'undefined' ? ITEMS[t.id] : null;
        iconId = t.id;
        name = (it && it.cn) || b.cn || (it && it.key) || b.key || '未知方块';
        mod = modName((it && it.key) || b.key);
        tool = b.tool || null; hard = b.hardness;
        if (tool || b.needsTool) {
          try { can = typeof g.canHarvest === 'function' ? g.canHarvest(t.id, g.player.inv.held) : true; } catch (e) { can = true; }
        }
      } else if (ent) {
        name = ent.cn || ent.name || (ent.type ? ent.type : '生物');
        mod = 'Minecraft';
      } else return ret;
      const h = 38, padL = 5, iconS = 26, textX = padL + iconS + 5;
      const nw = Font.width(name), mw = Font.width(mod);
      const rightW = (t && (tool || (hard !== null && hard >= 0))) ? 22 : 0;
      const w = Math.max(118, Math.min(this.w - 16, textX + Math.max(nw, mw) + rightW + 8));
      const x = Math.round((this.w - w) / 2), y = 4;
      // 背景：Jade 的深紫黑半透明底 + 淡紫外框
      c.fillStyle = 'rgba(16,12,24,0.82)'; rrect(c, x, y, w, h, 3); c.fill();
      c.strokeStyle = 'rgba(180,150,255,0.42)'; c.lineWidth = 1; rrect(c, x + 0.5, y + 0.5, w - 1, h - 1, 3); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.06)'; c.fillRect(x + 2, y + 1, w - 4, 1);
      // 方块图标（原版图集图标）
      if (iconId !== null) {
        try { const ic = this.itemIcon(iconId); c.drawImage(ic, x + padL, y + Math.round((h - iconS) / 2), iconS, iconS); } catch (e) { }
      }
      // 名称（白字带阴影）
      Font.draw(c, name, x + textX + 1, y + 7 + 1, 'rgba(0,0,0,0.85)');
      Font.draw(c, name, x + textX, y + 7, '#FFFFFF');
      // 模组名（蓝色斜体）
      c.save();
      c.translate(x + textX, y + 21); c.transform(1, 0, -0.18, 1, 0, 0);
      Font.draw(c, mod, 1, 1, 'rgba(0,0,0,0.8)');
      Font.draw(c, mod, 0, 0, '#5B9BFF');
      c.restore();
      // 采集工具：正确工具高亮，工具等级不够时叠红叉
      if (t && (tool || (hard !== null && hard >= 0))) {
        const tx = x + w - 21, ty = y + Math.round((h - 16) / 2);
        const tk = toolKeyOf(tool);
        if (tk && typeof ITEM_KEY !== 'undefined' && ITEM_KEY[tk] !== undefined) {
          try { c.drawImage(this.itemIcon(ITEM_KEY[tk]), tx, ty, 16, 16); } catch (e) { }
        }
        if ((tool || (t && BLOCKS[t.id] && BLOCKS[t.id].needsTool)) && !can) {
          c.strokeStyle = '#FF3B30'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(tx + 1, ty + 1); c.lineTo(tx + 15, ty + 15); c.moveTo(tx + 15, ty + 1); c.lineTo(tx + 1, ty + 15); c.stroke();
        }
      }
      c.restore();
    } catch (e) { try { c.restore(); } catch (x) { } }
    return ret;
  };
  UI.prototype.__jadeHud = true;
})();
