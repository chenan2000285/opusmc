'use strict';
// 耐久显示（Durability Viewer 风格）：左侧显示已装备护甲、手持工具/武器与副手物品的耐久条和剩余数值
// 图标直接使用游戏内原版物品贴图（itemIcon / drawItem），不新增自制贴图
(function () {
  if (typeof UI === 'undefined' || !UI.prototype.drawHUD || UI.prototype.__durabilityHud) return;
  const _draw = UI.prototype.drawHUD;
  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function graveShown(g) {
    try {
      const wk = String((g.worldMeta && (g.worldMeta.name || g.worldMeta.seed)) || g.seed || g.dim || 'world');
      const a = JSON.parse(localStorage.getItem('opusmc-graves-v1') || '[]');
      return Array.isArray(a) && a.some((x) => x && x.world === wk && x.dim === (g.dim || 'overworld'));
    } catch (e) { return false; }
  }
  UI.prototype.drawHUD = function () {
    const ret = _draw.apply(this, arguments);
    const g = this.game, p = g && g.player, c = this.ctx;
    if (!g || g.state !== 'play' || this.screen || g.hideHud || !p || p.deathTime > 0 || g.mode === 'spectator' || g.net) return ret;
    try {
      const rows = [];
      // 护甲槽 36..39：头盔、胸甲、护腿、靴子
      for (let i = 0; i < 4; i++) {
        const st = p.inv.slots[36 + i], d = st && ITEMS[st.id];
        if (st && d && d.durability) rows.push({ st, d });
      }
      const held = p.inv.held, hd = held && ITEMS[held.id];
      if (held && hd && hd.durability) rows.push({ st: held, d: hd });
      const off = p.inv.slots[40], od = off && ITEMS[off.id];
      if (off && od && od.durability && off !== held) rows.push({ st: off, d: od });
      if (!rows.length) return ret;

      const pad = 4, iconS = 16, g1 = 3, barW = 38, g2 = 4, rowH = 20, gap = 2;
      let maxLW = 0;
      for (const r of rows) {
        const remain = Math.max(0, r.d.durability - (r.st.dmg || 0));
        maxLW = Math.max(maxLW, Font.width(remain + '/' + r.d.durability));
      }
      const w = pad + iconS + g1 + barW + g2 + maxLW + pad;
      const total = rows.length * rowH + (rows.length - 1) * gap;
      const x = 6, y = graveShown(g) ? 72 : 44;
      c.save();
      c.fillStyle = 'rgba(12,9,20,0.66)'; rrect(c, x, y, w, total, 3); c.fill();
      c.strokeStyle = 'rgba(180,150,255,0.34)'; c.lineWidth = 1; rrect(c, x + 0.5, y + 0.5, w - 1, total - 1, 3); c.stroke();
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i], ry = y + i * (rowH + gap);
        if (i > 0) { c.fillStyle = 'rgba(255,255,255,0.07)'; c.fillRect(x + pad, ry - 1, w - pad * 2, 1); }
        try { this.drawItem(r.st, x + pad, ry + 2); } catch (e) { }
        const max = r.d.durability, dmg = Math.max(0, r.st.dmg || 0);
        const remain = Math.max(0, max - dmg), pct = Math.max(0, Math.min(1, 1 - dmg / max));
        const col = pct > 0.5 ? '#55FF55' : pct > 0.25 ? '#FFFF55' : pct > 0.1 ? '#FFAA00' : '#FF5555';
        const bx = x + pad + iconS + g1, by = ry + 9;
        c.fillStyle = 'rgba(0,0,0,0.88)'; c.fillRect(bx - 1, by - 1, barW + 2, 6);
        c.fillStyle = 'rgba(255,255,255,0.13)'; c.fillRect(bx, by, barW, 4);
        const fw = Math.max(1, Math.round(barW * pct));
        c.fillStyle = col; c.fillRect(bx, by, fw, 4);
        c.fillStyle = 'rgba(255,255,255,0.28)'; c.fillRect(bx, by, fw, 1);
        const label = remain + '/' + max;
        const tx = bx + barW + g2, ty = ry + 6;
        const low = pct <= 0.1;
        Font.draw(c, label, tx + 1, ty + 1, 'rgba(0,0,0,0.9)');
        Font.draw(c, label, tx, ty, low ? (Math.floor(performance.now() / 300) % 2 ? '#FF5555' : '#FFAAAA') : '#E8E8E8');
      }
      c.restore();
    } catch (e) { }
    return ret;
  };
  UI.prototype.__durabilityHud = true;
})();
