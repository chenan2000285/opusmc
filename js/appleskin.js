'use strict';
// 苹果皮 AppleSkin 风格 HUD：显示饱和度金边与食物恢复预估（仅用原版食物条位置，不新增自制贴图）
(function () {
  if (typeof UI === 'undefined' || !UI.prototype.drawHUD || UI.prototype.__appleskinHud) return;
  const _draw = UI.prototype.drawHUD;
  UI.prototype.drawHUD = function () {
    const ret = _draw.apply(this, arguments);
    const g = this.game, p = g && g.player, c = this.ctx;
    if (!g || g.state !== 'play' || this.screen || g.hideHud || g.mode === 'spectator' || !p || p.vehicle) return ret;
    try {
      const H = this.h, W = this.w, hx = Math.floor(W / 2 - 91), hy2 = H - 39;
      const sat = Math.max(0, Math.min(20, p.saturation || 0));
      const food = Math.max(0, Math.min(20, p.food || 0));
      // AppleSkin：在食物图标叠金色饱和度描边（每格 2 饱和度，最多覆盖当前食物格）
      for (let i = 0; i < 10; i++) {
        const v = sat - i * 2; if (v <= 0) break;
        const x = hx + 182 - 9 - i * 8, y = hy2;
        c.save(); c.globalAlpha = 0.9;
        c.fillStyle = '#FFD700';
        if (v >= 2) { c.fillRect(x, y, 9, 1); c.fillRect(x, y + 8, 9, 1); c.fillRect(x, y, 1, 8); c.fillRect(x + 8, y, 1, 9); }
        else { c.fillRect(x, y, Math.max(1, Math.round(9 * v / 2)), 1); c.fillRect(x, y + 8, Math.max(1, Math.round(9 * v / 2)), 1); }
        c.restore();
      }
      // 恢复预估文字：当前饥饿差 + 饱和度可回血量（原版规则：每 4 饱和恢复 1 点生命）
      const heal = Math.floor(sat / 4);
      const txt = '饱和度 ' + Math.round(sat) + ' / 20  ·  可回血 ' + heal;
      const tx = Math.floor(W / 2 - Font.width(txt) / 2), ty = hy2 - 12;
      Font.draw(c, txt, tx + 1, ty + 1, 'rgba(0,0,0,0.75)');
      Font.draw(c, txt, tx, ty, heal > 0 ? '#FFE066' : '#BDBDBD');
    } catch (e) { }
    return ret;
  };
  UI.prototype.__appleskinHud = true;
})();
